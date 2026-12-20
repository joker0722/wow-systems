import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { head } from "@vercel/blob";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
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

  const brand = user.activeBrand;
  const where =
    user.role === "VENDEDOR"
      ? { brand, sellerId: user.id }
      : { brand };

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
    const selfUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { commissionPct: true, monthlyRevenueGoal: true },
    });
    const commissionPct = selfUser?.commissionPct ?? 15;
    const monthlyRevenueGoal = selfUser?.monthlyRevenueGoal ?? 5000;
    const myCommissionApproved = Number(
      ((monthRevenueApproved * commissionPct) / 100).toFixed(2)
    );
    const myGoalPct =
      monthlyRevenueGoal > 0
        ? Math.min(100, Math.round((monthRevenueApproved / monthlyRevenueGoal) * 100))
        : 0;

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
        commissionPct,
        myCommissionApproved,
        monthlyRevenueGoal,
        myGoalPct,
      },
    });
  }

  // Analytics completo + Funil + Comissões para ADMIN (filtrado pela marca ativa)
  const [statusCounts, lostReasonsRaw, sellers] = await Promise.all([
    prisma.lead.groupBy({
      by: ["status"],
      where: { brand },
      _count: { _all: true },
    }),
    prisma.lead.groupBy({
      by: ["lossReason"],
      where: { brand, status: "PERDIDO" },
      _count: { _all: true },
    }),
    prisma.user.findMany({
      where: {
        active: true,
        brandAccess: { in: [brand, "BOTH"] },
      },
      select: {
        id: true,
        name: true,
        role: true,
        commissionPct: true,
        monthlyRevenueGoal: true,
      },
    }),
  ]);

  const countByStatus = new Map<string, number>();
  let totalLeads = 0;
  for (const row of statusCounts) {
    countByStatus.set(row.status, row._count._all);
    totalLeads += row._count._all;
  }

  const availableCount = countByStatus.get("DISPONIVEL") ?? 0;
  const inProgressCount = countByStatus.get("EM_ATENDIMENTO") ?? 0;
  const contactedCount = countByStatus.get("CONTATADO") ?? 0;
  const negotiationCount = countByStatus.get("NEGOCIACAO") ?? 0;
  const closedCount = countByStatus.get("FECHADO") ?? 0;
  const lostCount = countByStatus.get("PERDIDO") ?? 0;

  const totalContactedOrBeyond = contactedCount + negotiationCount + closedCount + lostCount;
  const conversionRate =
    totalContactedOrBeyond > 0
      ? Number(((closedCount / totalContactedOrBeyond) * 100).toFixed(1))
      : 0;

  const lossBreakdown = lostReasonsRaw
    .map((r) => ({
      reason: r.lossReason || "OUTRO",
      count: r._count._all,
    }))
    .sort((a, b) => b.count - a.count);

  const rankingMap = new Map<
    string,
    {
      sellerId: string;
      sellerName: string;
      approvedTotal: number;
      monthApprovedTotal: number;
      pendingTotal: number;
      salesCount: number;
      commissionPct: number;
      monthlyRevenueGoal: number;
    }
  >();

  for (const seller of sellers) {
    rankingMap.set(seller.id, {
      sellerId: seller.id,
      sellerName: seller.name,
      approvedTotal: 0,
      monthApprovedTotal: 0,
      pendingTotal: 0,
      salesCount: 0,
      commissionPct: seller.commissionPct ?? 15,
      monthlyRevenueGoal: seller.monthlyRevenueGoal ?? 5000,
    });
  }

  for (const s of sales) {
    const entry = rankingMap.get(s.sellerId) ?? {
      sellerId: s.sellerId,
      sellerName: s.seller.name,
      approvedTotal: 0,
      monthApprovedTotal: 0,
      pendingTotal: 0,
      salesCount: 0,
      commissionPct: 15,
      monthlyRevenueGoal: 5000,
    };
    if (s.status === "APROVADO") {
      entry.approvedTotal += s.amount;
      entry.salesCount += 1;
      if (s.createdAt >= startOfMonth) {
        entry.monthApprovedTotal += s.amount;
      }
    } else if (s.status === "PENDENTE") {
      entry.pendingTotal += s.amount;
    }
    rankingMap.set(s.sellerId, entry);
  }

  const sellerRanking = Array.from(rankingMap.values())
    .map((row) => ({
      ...row,
      commissionAmount: Number(((row.monthApprovedTotal * row.commissionPct) / 100).toFixed(2)),
      goalPct:
        row.monthlyRevenueGoal > 0
          ? Math.min(100, Math.round((row.monthApprovedTotal / row.monthlyRevenueGoal) * 100))
          : 0,
    }))
    .sort((a, b) => b.approvedTotal - a.approvedTotal || b.pendingTotal - a.pendingTotal);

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
      funnel: {
        totalLeads,
        availableCount,
        inProgressCount,
        contactedCount,
        negotiationCount,
        closedCount,
        lostCount,
        lossBreakdown,
      },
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

  if (!userHasBrandAccess(user.brandAccess, lead.brand)) {
    return NextResponse.json(
      { error: "Sem permissão para registrar venda em leads desta marca." },
      { status: 403 }
    );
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

  // Impede reutilização do mesmo comprovante em múltiplas vendas
  const duplicateReceipt = await prisma.sale.findFirst({
    where: { receiptUrl: data.receiptUrl },
    select: { id: true },
  });
  if (duplicateReceipt) {
    return NextResponse.json(
      { error: "Este comprovante já foi utilizado em outra venda. Envie o comprovante específico desta venda." },
      { status: 409 }
    );
  }

  let sale;
  try {
    sale = await prisma.$transaction(async (tx) => {
      // Lock condicional atômico: garante que duas requisições simultâneas nunca fechem o mesmo lead 2x
      const locked = await tx.lead.updateMany({
        where: { id: lead.id, status: { not: "FECHADO" } },
        data: {
          status: "FECHADO",
          assignedToId: sellerId,
          assignedAt: lead.assignedAt ?? new Date(),
          contactedAt: lead.contactedAt ?? new Date(),
        },
      });

      if (locked.count === 0) {
        throw new Error("LEAD_ALREADY_CLOSED");
      }

      const created = await tx.sale.create({
        data: {
          brand: lead.brand,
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

      await tx.leadActivity.create({
        data: {
          leadId: lead.id,
          actorId: user.id,
          type: "SALE_CLOSED",
          description: `Venda registrada no valor de R$ ${data.amount.toFixed(2).replace(".", ",")} (${data.paymentMethod}) por ${user.name}`,
        },
      });

      return created;
    });
  } catch (err) {
    if (err instanceof Error && err.message === "LEAD_ALREADY_CLOSED") {
      return NextResponse.json(
        { error: "Este lead já possui fechamento registrado." },
        { status: 409 }
      );
    }
    throw err;
  }

  return NextResponse.json({ sale }, { status: 201 });
}
