import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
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
  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, brandAccess: true },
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

  const deleted = await prisma.deviceCredential.deleteMany({
    where: { userId: target.id },
  });

  return NextResponse.json({
    ok: true,
    revokedCount: deleted.count,
  });
}
