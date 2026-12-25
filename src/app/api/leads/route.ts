import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { classifyBrazilianPhone, parseDifficulties } from "@/lib/constants";
import {
  normalizePhoneDigits,
  sanitizeOptionalUrl,
  validateSameOrigin,
} from "@/lib/security";
import { releaseExpiredUncontactedLeads } from "@/services/prospecting";
import { attachOriginToNotes } from "@/lib/lead-quality";

const createLeadSchema = z.object({
  companyName: z.string().trim().min(2, "Informe o nome da empresa.").max(140),
  niche: z.string().trim().min(2, "Informe o nicho.").max(80),
  phone: z.string().trim().min(8, "Informe um telefone válido.").max(25),
  city: z.string().trim().min(2, "Informe a cidade.").max(80),
  state: z.string().trim().length(2, "UF deve ter 2 letras.").transform((s) => s.toUpperCase()),
  address: z.string().trim().max(240).optional().nullable(),
  googleMapsUrl: z.string().trim().max(500).optional().nullable(),
  difficulties: z.array(z.string().trim().min(1).max(60)).max(10).default([]),
  hasWebsite: z.boolean().optional().default(false),
  websiteUrl: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  // Expiração automática de leads sem contato há > 24h (com throttle de 5 min para máxima velocidade)
  await releaseExpiredUncontactedLeads({ brand: user.activeBrand });

  const { searchParams } = new URL(request.url);
  const scope = searchParams.get("scope") || "regional"; // regional | free | mine | all
  const state = searchParams.get("state")?.trim().toUpperCase() || "";
  const citiesParam = searchParams.get("cities")?.trim() || "";
  const selectedCities = citiesParam
    ? citiesParam
        .split(",")
        .map((c) => c.trim())
        .filter(Boolean)
    : [];
  const niche = searchParams.get("niche")?.trim() || "";
  const difficultyFilter = searchParams.get("difficulty") || "all"; // all | no_site | old_site | no_whatsapp
  const statusFilter = searchParams.get("status")?.trim() || "";
  const q = searchParams.get("q")?.trim() || "";

  // Monta filtro respeitando estritamente marca ativa, RBAC e trava de conflito
  const where: Record<string, unknown> = {
    brand: user.activeBrand,
  };

  if (user.role === "VENDEDOR") {
    if (scope === "mine") {
      where.assignedToId = user.id;
    } else if (scope === "free" || scope === "regional") {
      // Vendedor nunca vê leads assumidos por outro vendedor na fila regional/livre
      where.status = "DISPONIVEL";
      where.assignedToId = null;
    } else {
      where.OR = [
        { status: "DISPONIVEL", assignedToId: null },
        { assignedToId: user.id },
      ];
    }
  } else {
    // ADMIN vê tudo em regional/all, ou filtra livre/meus
    if (scope === "free") {
      where.status = "DISPONIVEL";
      where.assignedToId = null;
    } else if (scope === "mine") {
      where.assignedToId = user.id;
    }
  }

  if (state && state !== "TODOS") {
    where.state = state;
  }

  if (selectedCities.length > 0) {
    where.city = { in: selectedCities };
  }

  if (niche && niche !== "TODOS") {
    where.niche = niche;
  }

  if (statusFilter && statusFilter !== "TODOS") {
    if (user.role === "VENDEDOR" && (scope === "free" || scope === "regional")) {
      where.status = "DISPONIVEL";
    } else {
      where.status = statusFilter;
    }
  }

  if (q) {
    const qCondition = [
      { companyName: { contains: q, mode: "insensitive" } },
      { niche: { contains: q, mode: "insensitive" } },
      { phone: { contains: /^[+()\d.\s-]+$/.test(q) && /\d/.test(q)
        ? normalizePhoneDigits(q).replace(/^55(?=\d{10,11}$)/, "") : q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
    ];
    if (where.OR) {
      where.AND = [{ OR: where.OR }, { OR: qCondition }];
      delete where.OR;
    } else {
      where.OR = qCondition;
    }
  }

  // KPIs + Leads + Facets em 1 único Promise.all paralelo (elimina round-trips sequenciais)
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const [
    rawLeads,
    freeLeadsCount,
    myActiveCount,
    contactedTodayCount,
    followUpsDueCount,
    monthSales,
    distinctLocations,
    distinctNiches,
  ] = await Promise.all([
    prisma.lead.findMany({
      where,
      orderBy: [{ createdAt: "desc" }],
      include: {
        assignedTo: {
          select: { id: true, name: true, role: true },
        },
        previews: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            slug: true,
            templateType: true,
            accentColor: true,
            companyName: true,
            createdAt: true,
          },
        },
        sales: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            amount: true,
            status: true,
            paymentMethod: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.lead.count({
      where: { brand: user.activeBrand, status: "DISPONIVEL", assignedToId: null },
    }),
    prisma.lead.count({
      where: {
        brand: user.activeBrand,
        assignedToId: user.id,
        status: { in: ["EM_ATENDIMENTO", "CONTATADO", "NEGOCIACAO"] },
      },
    }),
    prisma.lead.count({
      where: {
        brand: user.activeBrand,
        assignedToId: user.id,
        contactedAt: { gte: startOfToday },
      },
    }),
    prisma.lead.count({
      where: {
        brand: user.activeBrand,
        assignedToId: user.id,
        status: { notIn: ["FECHADO", "PERDIDO"] },
        nextFollowUpAt: { lte: endOfToday },
      },
    }),
    prisma.sale.findMany({
      where: {
        brand: user.activeBrand,
        createdAt: { gte: startOfMonth },
        ...(user.role === "VENDEDOR" ? { sellerId: user.id } : {}),
      },
      select: { amount: true, status: true },
    }),
    prisma.lead.findMany({
      where: { brand: user.activeBrand },
      select: { state: true, city: true },
      distinct: ["state", "city"],
      orderBy: [{ state: "asc" }, { city: "asc" }],
    }),
    prisma.lead.findMany({
      where: { brand: user.activeBrand },
      select: { niche: true },
      distinct: ["niche"],
      orderBy: { niche: "asc" },
    }),
  ]);

  // Filtro de dificuldade em memória (JSON array)
  const filteredLeads = rawLeads
    .map((lead) => ({
      ...lead,
      difficultiesList: parseDifficulties(lead.difficulties),
    }))
    .filter((lead) => {
      if (difficultyFilter === "all") return true;
      const joined = lead.difficultiesList.join(" ").toLowerCase();
      if (difficultyFilter === "no_site") {
        return !lead.hasWebsite || joined.includes("não possui site") || joined.includes("sem site");
      }
      if (difficultyFilter === "old_site") {
        return joined.includes("antigo") || joined.includes("lento");
      }
      if (difficultyFilter === "no_whatsapp") {
        const phoneInfo = classifyBrazilianPhone(lead.phone);
        return (
          phoneInfo.type !== "MOBILE" ||
          joined.includes("whatsapp") ||
          joined.includes("fixo")
        );
      }
      if (difficultyFilter === "whatsapp_only") {
        return classifyBrazilianPhone(lead.phone).type === "MOBILE";
      }
      return true;
    });

  let monthRevenueApproved = 0;
  let monthRevenuePending = 0;
  for (const s of monthSales) {
    if (s.status === "APROVADO") monthRevenueApproved += s.amount;
    if (s.status === "PENDENTE") monthRevenuePending += s.amount;
  }

  return NextResponse.json({
    leads: filteredLeads,
    kpis: {
      freeLeadsCount,
      myActiveCount,
      contactedTodayCount,
      dailyGoal: user.dailyGoal,
      monthRevenueApproved,
      monthRevenuePending,
      followUpsDueCount,
    },
    facets: {
      locations: distinctLocations,
      niches: distinctNiches.map((n) => n.niche),
    },
  });
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados do lead inválidos." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const phone = normalizePhoneDigits(data.phone);
  if (phone.length < 8) {
    return NextResponse.json({ error: "Telefone deve conter ao menos 8 dígitos." }, { status: 400 });
  }

  const websiteUrl = sanitizeOptionalUrl(data.websiteUrl);
  if (data.websiteUrl && !websiteUrl) {
    return NextResponse.json(
      { error: "URL do site inválida. Use apenas http:// ou https://." },
      { status: 400 }
    );
  }

  const googleMapsUrl =
    sanitizeOptionalUrl(data.googleMapsUrl) ??
    `https://maps.google.com/?q=${encodeURIComponent(`${data.companyName} ${data.city} ${data.state}`)}`;
  if (data.googleMapsUrl && !sanitizeOptionalUrl(data.googleMapsUrl)) {
    return NextResponse.json(
      { error: "Link do Google Maps inválido. Use apenas http:// ou https://." },
      { status: 400 }
    );
  }

  const difficulties =
    data.difficulties.length > 0
      ? data.difficulties
      : websiteUrl
        ? ["Site Antigo / Lento"]
        : ["Não possui site"];

  const lead = await prisma.lead.create({
    data: {
      brand: auth.user.activeBrand,
      companyName: data.companyName,
      niche: data.niche,
      phone,
      city: data.city,
      state: data.state,
      address: data.address || null,
      googleMapsUrl,
      difficulties: JSON.stringify(difficulties),
      hasWebsite: data.hasWebsite || Boolean(websiteUrl),
      websiteUrl,
      notes: attachOriginToNotes(data.notes || null, "manual"),
      status: "DISPONIVEL",
    },
  });

  return NextResponse.json(
    {
      lead: {
        ...lead,
        difficultiesList: difficulties,
      },
    },
    { status: 201 }
  );
}

export async function DELETE(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const result = await prisma.lead.deleteMany({
    where: { brand: auth.user.activeBrand },
  });
  return NextResponse.json({
    ok: true,
    brand: auth.user.activeBrand,
    deletedCount: result.count,
  });
}
