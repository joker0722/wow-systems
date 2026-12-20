import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
import { SKETCH_STUDIO_ENABLED } from "@/lib/constants";
import { validateSameOrigin } from "@/lib/security";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;
  const existing = await prisma.previewReference.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Referência não encontrada." }, { status: 404 });
  }
  if (!userHasBrandAccess(auth.user.brandAccess, existing.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para remover referência de outra marca." },
      { status: 403 }
    );
  }

  await prisma.previewReference.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
