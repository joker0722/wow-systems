import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { SKETCH_STUDIO_ENABLED } from "@/lib/constants";
import { validateSameOrigin } from "@/lib/security";

const createRefSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome do esboço de referência.").max(120),
  niche: z.string().trim().min(2, "Informe o nicho.").max(80),
  description: z.string().trim().max(400).optional().nullable(),
  sourceHtml: z.string().trim().min(20, "Cole o código HTML/estrutura de referência.").max(80_000),
});

export async function GET() {
  if (!SKETCH_STUDIO_ENABLED) {
    return NextResponse.json(
      { error: "Gerenciamento de esboços temporariamente desativado.", references: [] },
      { status: 503 }
    );
  }
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const references = await prisma.previewReference.findMany({
    where: { brand: auth.user.activeBrand },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      brand: true,
      name: true,
      niche: true,
      description: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ references });
}

export async function POST(request: NextRequest) {
  if (!SKETCH_STUDIO_ENABLED) {
    return NextResponse.json(
      { error: "Gerenciamento de esboços temporariamente desativado." },
      { status: 503 }
    );
  }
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

  const parsed = createRefSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados de referência inválidos." },
      { status: 400 }
    );
  }

  const ref = await prisma.previewReference.create({
    data: {
      brand: auth.user.activeBrand,
      name: parsed.data.name,
      niche: parsed.data.niche,
      description: parsed.data.description || null,
      sourceHtml: parsed.data.sourceHtml,
    },
    select: {
      id: true,
      brand: true,
      name: true,
      niche: true,
      description: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ reference: ref }, { status: 201 });
}
