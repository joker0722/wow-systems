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

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(["ADMIN", "VENDEDOR"]).optional(),
  brandAccess: z.enum(["WOW", "VENDRA", "BOTH"]).optional(),
  active: z.boolean().optional(),
  dailyGoal: z.number().int().min(1).max(500).optional(),
  monthlyRevenueGoal: z.number().min(0).max(1_000_000).optional(),
  commissionPct: z.number().min(0).max(100).optional(),
  pin: z.string().regex(/^\d{6}$/, "O PIN deve ter exatamente 6 dígitos numéricos.").optional(),
  generateNewPin: z.boolean().optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, brandAccess: true, active: true },
  });

  if (!target) {
    return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
  }

  if (
    auth.user.brandAccess !== "BOTH" &&
    target.brandAccess !== auth.user.activeBrand
  ) {
    return NextResponse.json(
      { error: "Sem permissão para editar usuários de outra marca." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = updateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const data = parsed.data;

  if (
    data.brandAccess !== undefined &&
    auth.user.brandAccess !== "BOTH" &&
    data.brandAccess !== auth.user.activeBrand
  ) {
    return NextResponse.json(
      { error: "Você não tem permissão para alterar a marca deste usuário." },
      { status: 403 }
    );
  }

  // Impede desativar ou rebaixar o único Admin ativo (considerando cobertura por marca)
  const removingAdminAccess =
    target.role === "ADMIN" &&
    (data.active === false ||
      data.role === "VENDEDOR" ||
      (data.brandAccess !== undefined && data.brandAccess !== target.brandAccess));

  if (removingAdminAccess) {
    const affectedBrands: Array<"WOW" | "VENDRA"> =
      target.brandAccess === "BOTH"
        ? ["WOW", "VENDRA"]
        : [target.brandAccess === "VENDRA" ? "VENDRA" : "WOW"];

    for (const brand of affectedBrands) {
      const stillCoversBrand =
        data.active !== false &&
        data.role !== "VENDEDOR" &&
        (data.brandAccess === undefined
          ? true
          : data.brandAccess === "BOTH" || data.brandAccess === brand);
      if (stillCoversBrand) continue;

      const otherBrandAdmins = await prisma.user.count({
        where: {
          role: "ADMIN",
          active: true,
          id: { not: target.id },
          brandAccess: { in: ["BOTH", brand] },
        },
      });
      if (otherBrandAdmins === 0) {
        return NextResponse.json(
          {
            error: `Não é possível remover o único administrador ativo com acesso à marca ${brand}.`,
          },
          { status: 400 }
        );
      }
    }
  }

  const updatePayload: Record<string, unknown> = {};
  if (data.name !== undefined) updatePayload.name = data.name;
  if (data.role !== undefined) updatePayload.role = data.role;
  if (data.brandAccess !== undefined) updatePayload.brandAccess = data.brandAccess;
  if (data.active !== undefined) updatePayload.active = data.active;
  if (data.dailyGoal !== undefined) updatePayload.dailyGoal = data.dailyGoal;
  if (data.monthlyRevenueGoal !== undefined) {
    updatePayload.monthlyRevenueGoal = data.monthlyRevenueGoal;
  }
  if (data.commissionPct !== undefined) updatePayload.commissionPct = data.commissionPct;

  let generatedPin: string | undefined;

  if (data.pin || data.generateNewPin) {
    let nextPin = data.pin;
    if (!nextPin) {
      for (let attempt = 0; attempt < 25; attempt++) {
        const candidate = generateRandomSixDigitPin();
        const lookup = computePinLookup(candidate);
        const conflict = await prisma.user.findUnique({
          where: { pinLookup: lookup },
          select: { id: true },
        });
        if (!conflict) {
          nextPin = candidate;
          break;
        }
      }
    } else {
      const lookup = computePinLookup(nextPin);
      const conflict = await prisma.user.findUnique({
        where: { pinLookup: lookup },
        select: { id: true },
      });
      if (conflict && conflict.id !== target.id) {
        return NextResponse.json(
          { error: "Este PIN já está em uso por outro colaborador." },
          { status: 409 }
        );
      }
    }

    if (!nextPin) {
      return NextResponse.json(
        { error: "Não foi possível gerar um PIN único." },
        { status: 500 }
      );
    }

    const hashed = await hashPin(nextPin);
    updatePayload.pinHash = hashed.pinHash;
    updatePayload.pinLookup = hashed.pinLookup;
    generatedPin = nextPin;
  }

  // Invalida sessões JWT ativas imediatamente ao desativar, trocar PIN ou rebaixar cargo
  if (
    data.active === false ||
    Boolean(generatedPin) ||
    (data.role !== undefined && data.role !== target.role)
  ) {
    updatePayload.tokenVersion = { increment: 1 };
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Se desativar a conta ou redefinir o PIN, revoga todos os acessos salvos em dispositivos por segurança
    if (data.active === false || Boolean(generatedPin)) {
      await tx.deviceCredential.deleteMany({
        where: { userId: target.id },
      });
    }

    // Se perdeu acesso a alguma marca, devolve leads abertos da marca removida para a fila livre
    if (data.brandAccess !== undefined && data.brandAccess !== "BOTH") {
      const lostBrand = data.brandAccess === "WOW" ? "VENDRA" : "WOW";
      await tx.lead.updateMany({
        where: {
          assignedToId: target.id,
          brand: lostBrand,
          status: { in: ["EM_ATENDIMENTO", "CONTATADO", "NEGOCIACAO"] },
        },
        data: {
          status: "DISPONIVEL",
          assignedToId: null,
          assignedAt: null,
        },
      });
    }

    return tx.user.update({
      where: { id },
      data: updatePayload,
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
  });

  return NextResponse.json(
    {
      user: updated,
      ...(generatedPin ? { generatedPin } : {}),
    },
    {
      headers: generatedPin ? { "Cache-Control": "no-store" } : undefined,
    }
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;

  if (id === auth.user.id) {
    return NextResponse.json(
      { error: "Você não pode excluir a sua própria conta de administrador." },
      { status: 400 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, role: true, brandAccess: true, active: true },
  });

  if (!target) {
    return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
  }

  if (
    auth.user.brandAccess !== "BOTH" &&
    target.brandAccess !== auth.user.activeBrand
  ) {
    return NextResponse.json(
      { error: "Sem permissão para excluir usuários de outra marca." },
      { status: 403 }
    );
  }

  if (target.role === "ADMIN" && target.active) {
    const coveredBrands: Array<"WOW" | "VENDRA"> =
      target.brandAccess === "BOTH"
        ? ["WOW", "VENDRA"]
        : [target.brandAccess === "VENDRA" ? "VENDRA" : "WOW"];

    for (const brand of coveredBrands) {
      const otherAdmins = await prisma.user.count({
        where: {
          role: "ADMIN",
          active: true,
          id: { not: target.id },
          brandAccess: { in: ["BOTH", brand] },
        },
      });
      if (otherAdmins === 0) {
        return NextResponse.json(
          { error: `Não é possível excluir o único administrador ativo da marca ${brand}.` },
          { status: 400 }
        );
      }
    }
  }

  await prisma.$transaction(async (tx) => {
    // Devolve leads em aberto desse usuário para a fila livre antes da exclusão
    await tx.lead.updateMany({
      where: {
        assignedToId: target.id,
        status: { in: ["EM_ATENDIMENTO", "CONTATADO", "NEGOCIACAO"] },
      },
      data: {
        status: "DISPONIVEL",
        assignedToId: null,
        assignedAt: null,
      },
    });

    await tx.user.delete({ where: { id: target.id } });
  });

  return NextResponse.json({ ok: true, deletedUserId: target.id });
}
