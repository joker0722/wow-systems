import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { parseDifficulties } from "@/lib/constants";
import { logLeadActivity } from "@/lib/lead-activity";
import { validateSameOrigin } from "@/lib/security";
import { releaseExpiredUncontactedLeads } from "@/services/prospecting";

/**
 * Trava Atômica ("Assumir Lead") — previne race condition entre vendedores simultâneos.
 */
export async function POST(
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

  // Garante devolução de leads expirados (>24h sem contato) antes da trava
  await releaseExpiredUncontactedLeads();

  let markContacted = false;
  try {
    const body = (await request.json()) as { markContacted?: unknown };
    markContacted = body?.markContacted === true;
  } catch {
    // body opcional
  }

  const now = new Date();

  // Atualização atômica condicional: só sucede se AINDA estiver DISPONIVEL e sem dono
  const result = await prisma.lead.updateMany({
    where: {
      id,
      status: "DISPONIVEL",
      assignedToId: null,
    },
    data: {
      status: markContacted ? "CONTATADO" : "EM_ATENDIMENTO",
      assignedToId: user.id,
      assignedAt: now,
      ...(markContacted ? { contactedAt: now } : {}),
    },
  });

  if (result.count === 0) {
    const exists = await prisma.lead.findUnique({
      where: { id },
      select: { id: true, status: true, assignedToId: true },
    });

    if (!exists) {
      return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
    }

    if (exists.assignedToId === user.id) {
      // Já pertence ao próprio vendedor
      if (markContacted) {
        const updated = await prisma.lead.update({
          where: { id },
          data: {
            status: exists.status === "EM_ATENDIMENTO" ? "CONTATADO" : exists.status,
            contactedAt: now,
          },
          include: { assignedTo: { select: { id: true, name: true, role: true } } },
        });
        return NextResponse.json({
          lead: {
            ...updated,
            difficultiesList: parseDifficulties(updated.difficulties),
          },
        });
      }
      return NextResponse.json(
        { error: "Este lead já está em seus atendimentos." },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: "Conflito: este lead acabou de ser assumido por outro vendedor." },
      { status: 409 }
    );
  }

  const claimed = await prisma.lead.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true, role: true } },
    },
  });

  await logLeadActivity({
    leadId: id,
    actorId: user.id,
    type: markContacted ? "CONTACTED" : "CLAIMED",
    description: markContacted
      ? `Lead assumido e contatado no WhatsApp por ${user.name}`
      : `Lead assumido por ${user.name}`,
  });

  return NextResponse.json({
    lead: claimed
      ? {
          ...claimed,
          difficultiesList: parseDifficulties(claimed.difficulties),
        }
      : null,
  });
}
