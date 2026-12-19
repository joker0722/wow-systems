import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateSameOrigin } from "@/lib/security";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.deviceCredential.findFirst({
    where: { id, userId: auth.user.id },
    select: { id: true, credentialId: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Dispositivo não encontrado." }, { status: 404 });
  }

  await prisma.deviceCredential.delete({ where: { id: existing.id } });
  return NextResponse.json({ ok: true, deletedCredentialId: existing.credentialId });
}
