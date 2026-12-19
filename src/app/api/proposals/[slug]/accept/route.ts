import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logLeadActivity } from "@/lib/lead-activity";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const proposal = await prisma.proposal.findUnique({ where: { slug } });
  if (!proposal) {
    return NextResponse.json({ error: "Proposta não encontrada." }, { status: 404 });
  }

  const now = proposal.acceptedAt ?? new Date();
  if (!proposal.acceptedAt) {
    await prisma.proposal.update({
      where: { id: proposal.id },
      data: { acceptedAt: now },
    });

    if (proposal.leadId) {
      await logLeadActivity({
        leadId: proposal.leadId,
        type: "STATUS_CHANGED",
        description: `Cliente clicou em ACEITAR na proposta /proposta/${slug}!`,
      });
    }
  }

  return NextResponse.json({ ok: true, acceptedAt: now.toISOString() });
}
