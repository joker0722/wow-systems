import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { normalizeBrandKey, userHasBrandAccess } from "@/lib/brand";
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
  const { user } = auth;

  const { searchParams } = new URL(request.url);
  const leadId = searchParams.get("leadId")?.trim() || "";

  if (leadId) {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: { id: true, brand: true, status: true, assignedToId: true },
    });
    if (!lead) {
      return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
    }
    if (!userHasBrandAccess(user.brandAccess, lead.brand)) {
      return NextResponse.json({ error: "Sem permissão para esta marca." }, { status: 403 });
    }
    if (
      user.role === "VENDEDOR" &&
      lead.status !== "DISPONIVEL" &&
      lead.assignedToId !== user.id
    ) {
      return NextResponse.json(
        { error: "Sem permissão para visualizar propostas deste lead." },
        { status: 403 }
      );
    }

    const proposals = await prisma.proposal.findMany({
      where: {
        leadId,
        brand: normalizeBrandKey(lead.brand),
        ...(user.role === "VENDEDOR" ? { createdById: user.id } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
    return NextResponse.json({ proposals });
  }

  const proposals = await prisma.proposal.findMany({
    where: {
      brand: user.activeBrand,
      ...(user.role === "ADMIN" ? {} : { createdById: user.id }),
    },
    orderBy: { createdAt: "desc" },
    take: 30,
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
  let targetBrand = auth.user.activeBrand;

  if (data.leadId) {
    const lead = await prisma.lead.findUnique({
      where: { id: data.leadId },
      select: { id: true, brand: true, status: true, assignedToId: true },
    });
    if (!lead) {
      return NextResponse.json({ error: "Lead vinculado não encontrado." }, { status: 404 });
    }
    if (!userHasBrandAccess(auth.user.brandAccess, lead.brand)) {
      return NextResponse.json({ error: "Sem permissão para esta marca." }, { status: 403 });
    }
    if (
      auth.user.role === "VENDEDOR" &&
      lead.status !== "DISPONIVEL" &&
      lead.assignedToId !== auth.user.id
    ) {
      return NextResponse.json(
        { error: "Sem permissão para gerar proposta para este lead." },
        { status: 403 }
      );
    }
    targetBrand = normalizeBrandKey(lead.brand);
  }

  const slug = buildSlug(data.companyName);
  const sellerWhatsApp = data.sellerWhatsApp
    ? normalizePhoneDigits(data.sellerWhatsApp) || null
    : null;

  const proposal = await prisma.proposal.create({
    data: {
      brand: targetBrand,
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
