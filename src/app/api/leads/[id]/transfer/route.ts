import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { normalizeBrandAccess, userHasBrandAccess } from "@/lib/brand";
import { parseDifficulties } from "@/lib/constants";
import { logLeadActivity } from "@/lib/lead-activity";
import { validateSameOrigin } from "@/lib/security";

const transferSchema = z.object({
  targetUserId: z.string().min(1, "Selecione o vendedor de destino."),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = transferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const [lead, targetUser] = await Promise.all([
    prisma.lead.findUnique({ where: { id } }),
    prisma.user.findUnique({
      where: { id: parsed.data.targetUserId },
      select: { id: true, name: true, brandAccess: true, active: true },
    }),
  ]);

  if (!lead) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  if (!userHasBrandAccess(auth.user.brandAccess, lead.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para transferir leads desta marca." },
      { status: 403 }
    );
  }

  if (!targetUser || !targetUser.active) {
    return NextResponse.json(
      { error: "Usuário de destino não encontrado ou inativo." },
      { status: 400 }
    );
  }

  if (!userHasBrandAccess(normalizeBrandAccess(targetUser.brandAccess), lead.brand)) {
    return NextResponse.json(
      {
        error: `${targetUser.name} não tem acesso à marca deste lead. Altere o acesso na aba Equipe antes de transferir.`,
      },
      { status: 400 }
    );
  }

  const updated = await prisma.lead.update({
    where: { id },
    data: {
      assignedToId: targetUser.id,
      assignedAt: new Date(),
      status: lead.status === "DISPONIVEL" ? "EM_ATENDIMENTO" : lead.status,
    },
    include: {
      assignedTo: { select: { id: true, name: true, role: true } },
    },
  });

  await logLeadActivity({
    leadId: id,
    actorId: auth.user.id,
    type: "TRANSFERRED",
    description: `Lead transferido para ${targetUser.name} por ${auth.user.name}`,
  });

  return NextResponse.json({
    lead: {
      ...updated,
      difficultiesList: parseDifficulties(updated.difficulties),
    },
  });
}
