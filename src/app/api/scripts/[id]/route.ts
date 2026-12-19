import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
import { validateSameOrigin } from "@/lib/security";

const updateScriptSchema = z.object({
  title: z.string().trim().min(2).max(120).optional(),
  category: z.enum(["PRIMEIRA_MENSAGEM", "SEM_SITE", "SITE_ANTIGO", "VALORES", "FOLLOW_UP", "GERAL"]).optional(),
  content: z.string().trim().min(5).max(4000).optional(),
  priceInfo: z.string().trim().max(300).optional().nullable(),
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
  const existing = await prisma.scriptTemplate.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Script não encontrado." }, { status: 404 });
  }

  if (!userHasBrandAccess(auth.user.brandAccess, existing.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para editar scripts desta marca." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = updateScriptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const script = await prisma.scriptTemplate.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json({ script });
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
  const existing = await prisma.scriptTemplate.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Script não encontrado." }, { status: 404 });
  }

  if (!userHasBrandAccess(auth.user.brandAccess, existing.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para excluir scripts desta marca." },
      { status: 403 }
    );
  }

  await prisma.scriptTemplate.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
