import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { logLeadActivity } from "@/lib/lead-activity";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";
import { extractClientIp, validateSameOrigin } from "@/lib/security";

const SLUG_PATTERN = /^[a-z0-9-]{3,80}$/;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const ip = extractClientIp(request);
  const bucket = await consumeDistributedRateLimit({
    key: `proposal-accept:${ip}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!bucket.allowed) {
    return NextResponse.json(
      { error: `Muitas requisições. Aguarde ${bucket.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const { slug } = await context.params;
  if (!SLUG_PATTERN.test(slug)) {
    return NextResponse.json({ error: "Proposta inválida." }, { status: 400 });
  }

  const proposal = await prisma.proposal.findUnique({ where: { slug } });
  if (!proposal) {
    return NextResponse.json({ error: "Proposta não encontrada." }, { status: 404 });
  }

  const now = proposal.acceptedAt ?? new Date();
  if (!proposal.acceptedAt) {
    const updated = await prisma.proposal.updateMany({
      where: { id: proposal.id, acceptedAt: null },
      data: { acceptedAt: now },
    });

    if (updated.count > 0 && proposal.leadId) {
      await logLeadActivity({
        leadId: proposal.leadId,
        type: "STATUS_CHANGED",
        description: `Cliente clicou em ACEITAR na proposta /proposta/${slug}!`,
      });
    }
  }

  return NextResponse.json({ ok: true, acceptedAt: now.toISOString() });
}
