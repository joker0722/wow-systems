import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
import {
  formatFollowUpShort,
  getLossReasonLabel,
  LEAD_STATUS_META,
  parseDifficulties,
} from "@/lib/constants";
import type { LeadStatus } from "@/lib/constants";
import { logLeadActivity } from "@/lib/lead-activity";
import { validateSameOrigin } from "@/lib/security";

const updateLeadSchema = z.object({
  status: z
    .enum(["EM_ATENDIMENTO", "CONTATADO", "NEGOCIACAO", "PERDIDO", "FECHADO"])
    .optional(),
  notes: z.string().max(1500).optional().nullable(),
  markContacted: z.boolean().optional(),
  nextFollowUpAt: z.string().datetime().optional().nullable(),
  followUpNote: z.string().max(240).optional().nullable(),
  lossReason: z.string().max(80).optional().nullable(),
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

  if (!userHasBrandAccess(user.brandAccess, lead.brand)) {
    return NextResponse.json(
      { error: "Você não tem permissão para acessar leads desta marca." },
      { status: 403 }
    );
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

  if (!userHasBrandAccess(user.brandAccess, existing.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para alterar leads desta marca." },
      { status: 403 }
    );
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

  const { status, notes, markContacted, nextFollowUpAt, followUpNote, lossReason } =
    parsed.data;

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

  // Impede vendedor de reabrir/alterar o status de um lead já FECHADO
  if (
    existing.status === "FECHADO" &&
    status !== undefined &&
    user.role !== "ADMIN"
  ) {
    return NextResponse.json(
      { error: "Leads fechados só podem ter o status alterado por um administrador." },
      { status: 403 }
    );
  }

  const updateData: Record<string, unknown> = {};
  const activityLogs: Array<{
    type: "CONTACTED" | "STATUS_CHANGED" | "FOLLOW_UP_SET" | "NOTE_SAVED";
    description: string;
  }> = [];

  if (notes !== undefined) {
    updateData.notes = notes;
    if ((notes || "").trim() !== (existing.notes || "").trim()) {
      activityLogs.push({
        type: "NOTE_SAVED",
        description: notes?.trim()
          ? `Anotação atualizada por ${user.name}`
          : `Anotação limpa por ${user.name}`,
      });
    }
  }

  if (nextFollowUpAt !== undefined) {
    updateData.nextFollowUpAt = nextFollowUpAt ? new Date(nextFollowUpAt) : null;
    if (followUpNote !== undefined) {
      updateData.followUpNote = followUpNote?.trim() || null;
    } else if (!nextFollowUpAt) {
      updateData.followUpNote = null;
    }
    activityLogs.push({
      type: "FOLLOW_UP_SET",
      description: nextFollowUpAt
        ? `Retorno agendado para ${formatFollowUpShort(nextFollowUpAt)}${
            followUpNote?.trim() ? ` — ${followUpNote.trim()}` : ""
          }`
        : `Agenda de retorno removida por ${user.name}`,
    });
  } else if (followUpNote !== undefined) {
    updateData.followUpNote = followUpNote?.trim() || null;
  }

  if (markContacted) {
    updateData.contactedAt = existing.contactedAt ?? new Date();
    if (existing.status === "EM_ATENDIMENTO") {
      updateData.status = "CONTATADO";
    }
    activityLogs.push({
      type: "CONTACTED",
      description: `Contato via WhatsApp registrado por ${user.name}`,
    });
  }

  if (status) {
    updateData.status = status;
    if (
      (status === "CONTATADO" || status === "NEGOCIACAO") &&
      !existing.contactedAt
    ) {
      updateData.contactedAt = new Date();
    }
    if (status === "PERDIDO") {
      updateData.lossReason = lossReason?.trim() || existing.lossReason || "OUTRO";
      updateData.nextFollowUpAt = null;
      updateData.followUpNote = null;
      activityLogs.push({
        type: "STATUS_CHANGED",
        description: `Marcado como Perdido (${getLossReasonLabel(
          String(updateData.lossReason)
        )}) por ${user.name}`,
      });
    } else {
      if (existing.lossReason) {
        updateData.lossReason = null;
      }
      if (status !== existing.status) {
        const label = LEAD_STATUS_META[status as LeadStatus]?.label ?? status;
        activityLogs.push({
          type: "STATUS_CHANGED",
          description: `Status alterado para ${label} por ${user.name}`,
        });
      }
    }
  }

  const updated = await prisma.lead.update({
    where: { id },
    data: updateData,
    include: {
      assignedTo: { select: { id: true, name: true, role: true } },
    },
  });

  for (const log of activityLogs) {
    await logLeadActivity({
      leadId: id,
      actorId: user.id,
      type: log.type,
      description: log.description,
    });
  }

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

  if (!userHasBrandAccess(auth.user.brandAccess, existing.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para excluir leads desta marca." },
      { status: 403 }
    );
  }

  await prisma.lead.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
