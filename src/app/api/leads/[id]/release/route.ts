import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
import { parseDifficulties } from "@/lib/constants";
import { logLeadActivity } from "@/lib/lead-activity";
import { validateSameOrigin } from "@/lib/security";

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
  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  if (!userHasBrandAccess(user.brandAccess, existing.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para liberar leads desta marca." },
      { status: 403 }
    );
  }

  if (user.role !== "ADMIN" && existing.assignedToId !== user.id) {
    return NextResponse.json(
      { error: "Sem permissão para liberar este lead." },
      { status: 403 }
    );
  }

  if (existing.status === "FECHADO" && user.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Leads fechados só podem ser alterados por um administrador." },
      { status: 403 }
    );
  }

  const updated = await prisma.lead.update({
    where: { id },
    data: {
      status: "DISPONIVEL",
      assignedToId: null,
      assignedAt: null,
      contactedAt: null,
      nextFollowUpAt: null,
      followUpNote: null,
    },
  });

  await logLeadActivity({
    leadId: id,
    actorId: user.id,
    type: "RELEASED",
    description: `Lead devolvido à fila livre por ${user.name}`,
  });

  return NextResponse.json({
    lead: {
      ...updated,
      difficultiesList: parseDifficulties(updated.difficulties),
    },
  });
}
