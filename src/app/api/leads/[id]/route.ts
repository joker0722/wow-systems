import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { parseDifficulties } from "@/lib/constants";
import { validateSameOrigin } from "@/lib/security";

const updateLeadSchema = z.object({
  status: z
    .enum(["EM_ATENDIMENTO", "CONTATADO", "NEGOCIACAO", "PERDIDO", "FECHADO"])
    .optional(),
  notes: z.string().max(1500).optional().nullable(),
  markContacted: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { id } = await context.params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true, role: true } },
      previews: { orderBy: { createdAt: "desc" } },
      sales: {
        orderBy: { createdAt: "desc" },
        include: { seller: { select: { id: true, name: true } } },
      },
    },
  });

  if (!lead) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  // Proteção IDOR: Vendedor só pode visualizar lead disponível ou assumido por ele mesmo
  if (
    user.role === "VENDEDOR" &&
    lead.status !== "DISPONIVEL" &&
    lead.assignedToId !== user.id
  ) {
    return NextResponse.json(
      { error: "Você não tem permissão para acessar este lead." },
      { status: 403 }
    );
  }

  return NextResponse.json({
    lead: {
      ...lead,
      difficultiesList: parseDifficulties(lead.difficulties),
    },
  });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { id } = await context.params;
  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  // Apenas o dono do lead ou Admin pode alterar
  if (user.role !== "ADMIN" && existing.assignedToId !== user.id) {
    return NextResponse.json(
      { error: "Você só pode editar leads assumidos por você." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = updateLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const { status, notes, markContacted } = parsed.data;

  // Regra de negócio obrigatória: FECHADO exige comprovante via /api/sales
  if (status === "FECHADO") {
    return NextResponse.json(
      {
        error:
          "Para marcar um lead como FECHADO, registre a venda com comprovante obrigatório.",
      },
      { status: 400 }
    );
  }

  const updateData: Record<string, unknown> = {};
  if (notes !== undefined) {
    updateData.notes = notes;
  }

  if (markContacted) {
    updateData.contactedAt = existing.contactedAt ?? new Date();
    if (existing.status === "EM_ATENDIMENTO") {
      updateData.status = "CONTATADO";
    }
  }

  if (status) {
    updateData.status = status;
    if (
      (status === "CONTATADO" || status === "NEGOCIACAO") &&
      !existing.contactedAt
    ) {
      updateData.contactedAt = new Date();
    }
  }

  const updated = await prisma.lead.update({
    where: { id },
    data: updateData,
    include: {
      assignedTo: { select: { id: true, name: true, role: true } },
    },
  });

  return NextResponse.json({
    lead: {
      ...updated,
      difficultiesList: parseDifficulties(updated.difficulties),
    },
  });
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
  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  await prisma.lead.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
