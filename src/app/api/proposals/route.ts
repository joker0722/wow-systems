import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { logLeadActivity } from "@/lib/lead-activity";
import { normalizePhoneDigits, validateSameOrigin } from "@/lib/security";

const createProposalSchema = z.object({
  leadId: z.string().optional().nullable(),
  companyName: z.string().trim().min(2).max(140),
  niche: z.string().trim().min(2).max(80),
  title: z.string().trim().min(3).max(160),
  scopeItems: z.array(z.string().trim().min(2).max(200)).min(1).max(12),
  price: z.number().positive().max(1_000_000),
  deliveryDays: z.number().int().min(1).max(180).default(7),
  paymentTerms: z
    .string()
    .trim()
    .min(3)
    .max(300)
    .default("50% na aprovação + 50% na entrega (Pix ou Cartão) — sem mensalidade obrigatória"),
  sellerWhatsApp: z.string().trim().max(25).optional().nullable(),
});

function buildSlug(companyName: string): string {
  const base = companyName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 28);
  const rand = crypto.randomBytes(3).toString("hex");
  return `${base || "proposta"}-${rand}`;
}

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const leadId = searchParams.get("leadId")?.trim() || "";

  const proposals = await prisma.proposal.findMany({
    where: leadId ? { leadId } : auth.user.role === "ADMIN" ? {} : { createdById: auth.user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ proposals });
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createProposalSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados da proposta inválidos." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const slug = buildSlug(data.companyName);
  const sellerWhatsApp = data.sellerWhatsApp
    ? normalizePhoneDigits(data.sellerWhatsApp) || null
    : null;

  const proposal = await prisma.proposal.create({
    data: {
      slug,
      leadId: data.leadId || null,
      createdById: auth.user.id,
      companyName: data.companyName,
      niche: data.niche,
      title: data.title,
      scopeItems: JSON.stringify(data.scopeItems),
      price: data.price,
      deliveryDays: data.deliveryDays,
      paymentTerms: data.paymentTerms,
      sellerName: auth.user.name,
      sellerWhatsApp,
    },
  });

  if (data.leadId) {
    await logLeadActivity({
      leadId: data.leadId,
      actorId: auth.user.id,
      type: "STATUS_CHANGED",
      description: `Proposta comercial gerada (/proposta/${slug}) por ${auth.user.name}`,
    });
  }

  return NextResponse.json(
    {
      proposal,
      url: `/proposta/${slug}`,
    },
    { status: 201 }
  );
}
