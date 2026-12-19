import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { head } from "@vercel/blob";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";

function shouldUseVercelBlob(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
}

const RECEIPT_URL_REGEX =
  /^\/api\/uploads\/receipt\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|pdf))$/i;

const createSaleSchema = z.object({
  leadId: z.string().min(1, "Lead obrigatório."),
  amount: z.number().positive("Valor da venda deve ser maior que zero.").max(1_000_000),
  paymentMethod: z.enum(["PIX", "CARTAO", "BOLETO", "DINHEIRO"]),
  receiptUrl: z
    .string()
    .regex(RECEIPT_URL_REGEX, "Faça o upload de um comprovante válido antes de fechar a venda."),
  receiptOriginalName: z.string().max(120).optional().nullable(),
  receiptMimeType: z.enum(["image/png", "image/jpeg", "application/pdf"]).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const where = user.role === "VENDEDOR" ? { sellerId: user.id } : {};

  const sales = await prisma.sale.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      lead: {
        select: {
          id: true,
          companyName: true,
          city: true,
          state: true,
          niche: true,
          phone: true,
        },
      },
      seller: {
        select: { id: true, name: true, role: true },
      },
      reviewedBy: {
        select: { id: true, name: true },
      },
    },
  });

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  let monthRevenueApproved = 0;
  let monthRevenuePending = 0;
  let totalApprovedAllTime = 0;
  let approvedCount = 0;

  for (const s of sales) {
    if (s.status === "APROVADO") {
      totalApprovedAllTime += s.amount;
      approvedCount++;
      if (s.createdAt >= startOfMonth) {
        monthRevenueApproved += s.amount;
      }
    } else if (s.status === "PENDENTE" && s.createdAt >= startOfMonth) {
      monthRevenuePending += s.amount;
    }
  }

  const averageTicket = approvedCount > 0 ? totalApprovedAllTime / approvedCount : 0;

  if (user.role === "VENDEDOR") {
    return NextResponse.json({
      sales,
      summary: {
        monthRevenueApproved,
        monthRevenuePending,
        totalApprovedAllTime,
        approvedCount,
        pendingCount: sales.filter((s) => s.status === "PENDENTE").length,
        rejectedCount: sales.filter((s) => s.status === "REJEITADO").length,
        averageTicket,
      },
    });
  }

  // Analytics completo para ADMIN
  const [totalContactedOrBeyond, closedLeadsCount, sellers] = await Promise.all([
    prisma.lead.count({
      where: {
        status: { in: ["CONTATADO", "NEGOCIACAO", "FECHADO", "PERDIDO"] },
      },
    }),
    prisma.lead.count({ where: { status: "FECHADO" } }),
    prisma.user.findMany({
      where: { active: true },
      select: { id: true, name: true, role: true },
    }),
  ]);

  const conversionRate =
    totalContactedOrBeyond > 0
      ? Number(((closedLeadsCount / totalContactedOrBeyond) * 100).toFixed(1))
      : 0;

  const rankingMap = new Map<
    string,
    { sellerId: string; sellerName: string; approvedTotal: number; pendingTotal: number; salesCount: number }
  >();

  for (const seller of sellers) {
    rankingMap.set(seller.id, {
      sellerId: seller.id,
      sellerName: seller.name,
      approvedTotal: 0,
      pendingTotal: 0,
      salesCount: 0,
    });
  }

  for (const s of sales) {
    const entry = rankingMap.get(s.sellerId) ?? {
      sellerId: s.sellerId,
      sellerName: s.seller.name,
      approvedTotal: 0,
      pendingTotal: 0,
      salesCount: 0,
    };
    if (s.status === "APROVADO") {
      entry.approvedTotal += s.amount;
      entry.salesCount += 1;
    } else if (s.status === "PENDENTE") {
      entry.pendingTotal += s.amount;
    }
    rankingMap.set(s.sellerId, entry);
  }

  const sellerRanking = Array.from(rankingMap.values()).sort(
    (a, b) => b.approvedTotal - a.approvedTotal || b.pendingTotal - a.pendingTotal
  );

  return NextResponse.json({
    sales,
    summary: {
      monthRevenueApproved,
      monthRevenuePending,
      totalApprovedAllTime,
      approvedCount,
      pendingCount: sales.filter((s) => s.status === "PENDENTE").length,
      rejectedCount: sales.filter((s) => s.status === "REJEITADO").length,
      averageTicket,
      conversionRate,
      sellerRanking,
    },
  });
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createSaleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados da venda inválidos." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const match = data.receiptUrl.match(RECEIPT_URL_REGEX);
  if (!match) {
    return NextResponse.json({ error: "URL do comprovante inválida." }, { status: 400 });
  }

  const filename = match[1];
  if (shouldUseVercelBlob()) {
    try {
      await head(`comprovantes/${filename}`);
    } catch {
      return NextResponse.json(
        { error: "Arquivo de comprovante não encontrado no Vercel Blob. Envie novamente." },
        { status: 400 }
      );
    }
  } else {
    const filePath = path.join(process.cwd(), "public", "uploads", "comprovantes", filename);
    try {
      await fs.access(filePath);
    } catch {
      return NextResponse.json(
        { error: "Arquivo de comprovante não encontrado no servidor. Envie novamente." },
        { status: 400 }
      );
    }
  }

  const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
  if (!lead) {
    return NextResponse.json({ error: "Lead não encontrado." }, { status: 404 });
  }

  // Vendedor só pode fechar lead que esteja sob sua responsabilidade
  if (user.role !== "ADMIN" && lead.assignedToId !== user.id) {
    return NextResponse.json(
      { error: "Você precisa assumir este lead antes de registrar uma venda." },
      { status: 403 }
    );
  }

  if (lead.status === "FECHADO") {
    return NextResponse.json(
      { error: "Este lead já possui fechamento registrado." },
      { status: 409 }
    );
  }

  const sellerId = lead.assignedToId ?? user.id;

  const sale = await prisma.$transaction(async (tx) => {
    const created = await tx.sale.create({
      data: {
        leadId: lead.id,
        sellerId,
        amount: data.amount,
        paymentMethod: data.paymentMethod,
        receiptUrl: data.receiptUrl,
        receiptOriginalName: data.receiptOriginalName || filename,
        receiptMimeType: data.receiptMimeType || null,
        status: "PENDENTE",
        notes: data.notes || null,
      },
      include: {
        lead: {
          select: { id: true, companyName: true, city: true, state: true, niche: true, phone: true },
        },
        seller: { select: { id: true, name: true, role: true } },
      },
    });

    await tx.lead.update({
      where: { id: lead.id },
      data: {
        status: "FECHADO",
        assignedToId: sellerId,
        assignedAt: lead.assignedAt ?? new Date(),
        contactedAt: lead.contactedAt ?? new Date(),
      },
    });

    return created;
  });

  return NextResponse.json({ sale }, { status: 201 });
}
