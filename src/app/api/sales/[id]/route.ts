import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
import { validateSameOrigin } from "@/lib/security";

const reviewSaleSchema = z.object({
  status: z.enum(["APROVADO", "REJEITADO", "PENDENTE"]),
  notes: z.string().trim().max(1000).optional().nullable(),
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
  const existing = await prisma.sale.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Lançamento de venda não encontrado." }, { status: 404 });
  }

  if (!userHasBrandAccess(auth.user.brandAccess, existing.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para revisar vendas desta marca." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = reviewSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const updated = await prisma.sale.update({
    where: { id },
    data: {
      status: parsed.data.status,
      ...(parsed.data.notes !== undefined ? { notes: parsed.data.notes } : {}),
      reviewedById: auth.user.id,
      reviewedAt: new Date(),
    },
    include: {
      lead: {
        select: { id: true, companyName: true, city: true, state: true, niche: true, phone: true },
      },
      seller: { select: { id: true, name: true, role: true } },
      reviewedBy: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ sale: updated });
}
