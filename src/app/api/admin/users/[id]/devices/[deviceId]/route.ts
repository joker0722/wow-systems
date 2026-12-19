import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateSameOrigin } from "@/lib/security";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; deviceId: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id, deviceId } = await context.params;
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, brandAccess: true },
  });

  if (!target) {
    return NextResponse.json({ error: "Usuário não encontrado." }, { status: 404 });
  }

  if (
    auth.user.brandAccess !== "BOTH" &&
    target.brandAccess !== auth.user.activeBrand
  ) {
    return NextResponse.json(
      { error: "Sem permissão para revogar dispositivos de usuários de outra marca." },
      { status: 403 }
    );
  }

  const cred = await prisma.deviceCredential.findFirst({
    where: { id: deviceId, userId: target.id },
    select: { id: true },
  });

  if (!cred) {
    return NextResponse.json({ error: "Dispositivo não encontrado." }, { status: 404 });
  }

  await prisma.deviceCredential.delete({ where: { id: cred.id } });
  return NextResponse.json({ ok: true });
}
