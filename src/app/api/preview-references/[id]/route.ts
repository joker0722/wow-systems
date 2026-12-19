import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";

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
  const existing = await prisma.previewReference.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Referência não encontrada." }, { status: 404 });
  }

  await prisma.previewReference.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
