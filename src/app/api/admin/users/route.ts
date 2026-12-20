import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import {
  computePinLookup,
  generateRandomSixDigitPin,
  hashPin,
  validateSameOrigin,
} from "@/lib/security";

const createUserSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do colaborador.").max(80),
  role: z.enum(["ADMIN", "VENDEDOR"]),
  brandAccess: z.enum(["WOW", "VENDRA", "BOTH"]).optional(),
  dailyGoal: z.number().int().min(1).max(500).default(25),
  monthlyRevenueGoal: z.number().min(0).max(1_000_000).default(5000),
  commissionPct: z.number().min(0).max(100).default(15),
  pin: z
    .string()
    .regex(/^\d{6}$/, "O PIN deve ter exatamente 6 dígitos numéricos.")
    .optional(),
});

async function allocateUniquePin(customPin?: string): Promise<string | null> {
  if (customPin) {
    const lookup = computePinLookup(customPin);
    const exists = await prisma.user.findUnique({
      where: { pinLookup: lookup },
      select: { id: true },
    });
    if (exists) return null;
    return customPin;
  }

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = generateRandomSixDigitPin();
    const lookup = computePinLookup(candidate);
    const exists = await prisma.user.findUnique({
      where: { pinLookup: lookup },
      select: { id: true },
    });
    if (!exists) return candidate;
  }
  return null;
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const where =
    auth.user.brandAccess === "BOTH"
      ? {}
      : { brandAccess: auth.user.activeBrand };

  const users = await prisma.user.findMany({
    where,
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      name: true,
      role: true,
      brandAccess: true,
      active: true,
      dailyGoal: true,
      monthlyRevenueGoal: true,
      commissionPct: true,
      createdAt: true,
      deviceCredentials: {
        orderBy: [{ lastUsedAt: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          deviceName: true,
          lastUsedAt: true,
          createdAt: true,
        },
      },
      _count: {
        select: {
          leads: true,
          sales: true,
          deviceCredentials: true,
        },
      },
    },
  });

  return NextResponse.json({ users });
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados do usuário inválidos." },
      { status: 400 }
    );
  }

  const targetBrandAccess = parsed.data.brandAccess ?? auth.user.activeBrand;
  if (
    auth.user.brandAccess !== "BOTH" &&
    targetBrandAccess !== auth.user.activeBrand
  ) {
    return NextResponse.json(
      { error: "Você só pode cadastrar colaboradores para a sua própria marca." },
      { status: 403 }
    );
  }

  const uniquePin = await allocateUniquePin(parsed.data.pin);
  if (!uniquePin) {
    return NextResponse.json(
      {
        error: parsed.data.pin
          ? "Este PIN já está em uso por outro usuário. Escolha outro PIN de 6 dígitos."
          : "Não foi possível gerar um PIN único. Tente novamente.",
      },
      { status: 409 }
    );
  }

  const { pinHash, pinLookup } = await hashPin(uniquePin);

  let created;
  try {
    created = await prisma.user.create({
      data: {
        name: parsed.data.name,
        role: parsed.data.role,
        brandAccess: targetBrandAccess,
        dailyGoal: parsed.data.dailyGoal,
        monthlyRevenueGoal: parsed.data.monthlyRevenueGoal,
        commissionPct: parsed.data.commissionPct,
        pinHash,
        pinLookup,
        active: true,
      },
      select: {
        id: true,
        name: true,
        role: true,
        brandAccess: true,
        active: true,
        dailyGoal: true,
        monthlyRevenueGoal: true,
        commissionPct: true,
        createdAt: true,
      },
    });
  } catch (err) {
    if (
      typeof err === "object" &&
      err !== null &&
      "code" in err &&
      (err as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Conflito de PIN gerado simultaneamente. Tente novamente." },
        { status: 409 }
      );
    }
    throw err;
  }

  // Retorna o PIN gerado apenas uma vez na resposta da criação para o Admin entregar ao colaborador
  return NextResponse.json(
    {
      user: created,
      generatedPin: uniquePin,
    },
    {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
