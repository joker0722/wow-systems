import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { normalizeBrandKey, userHasBrandAccess } from "@/lib/brand";
import { SKETCH_STUDIO_ENABLED } from "@/lib/constants";
import {
  createSafeSlug,
  isValidHexColor,
  normalizePhoneDigits,
  validateSameOrigin,
} from "@/lib/security";
import {
  buildPresetSketchBlueprint,
  getReviewProgress,
  type SketchDemandType,
  type SketchThemeMode,
} from "@/lib/sketch-blueprint";
import {
  sanitizeValidatedBlueprint,
  sketchBlueprintSchema,
} from "@/lib/preview-validation";

const createPreviewSchema = z.object({
  leadId: z.string().optional().nullable(),
  templateType: z
    .enum([
      "RESTAURANTE",
      "CLINICA",
      "SERVICOS_LOCAIS",
      "DELIVERY",
      "AGENDAMENTO",
      "CATALOGO_ORCAMENTO",
      "INSTITUCIONAL",
    ])
    .default("DELIVERY"),
  themeMode: z.enum(["warm", "clean", "dark"]).optional(),
  companyName: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  niche: z.string().trim().max(80).optional().nullable(),
  accentColor: z
    .string()
    .trim()
    .refine(isValidHexColor, "Cor hexadecimal inválida (ex: #E11D48)."),
  secondaryColor: z
    .string()
    .trim()
    .refine(isValidHexColor, "Cor secundária hexadecimal inválida.")
    .optional(),
  city: z.string().trim().max(80).optional().nullable(),
  phone: z.string().trim().max(25).optional().nullable(),
  tagline: z.string().trim().max(240).optional().nullable(),
  featuredProducts: z.string().trim().max(500).optional().nullable(),
  mainOffer: z.string().trim().max(240).optional().nullable(),
  tone: z
    .enum(["POPULAR_VIBRANTE", "MODERNO_CLEAN", "SOFISTICADO_PREMIUM", "DIRETO_PROMOCIONAL"])
    .optional(),
  selectedFeatures: z.array(z.string().max(60)).max(12).optional(),
  blueprint: sketchBlueprintSchema.optional(),
  requireHumanReview: z.boolean().optional().default(false),
});

function mapToDemandType(tpl: string): SketchDemandType {
  if (tpl === "RESTAURANTE" || tpl === "DELIVERY") return "DELIVERY";
  if (tpl === "CLINICA" || tpl === "AGENDAMENTO") return "AGENDAMENTO";
  if (tpl === "INSTITUCIONAL") return "INSTITUCIONAL";
  return "CATALOGO_ORCAMENTO";
}

export async function GET(request: NextRequest) {
  if (!SKETCH_STUDIO_ENABLED) {
    return NextResponse.json(
      { error: "Gerenciamento de esboços temporariamente desativado.", previews: [] },
      { status: 503 }
    );
  }
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { searchParams } = new URL(request.url);
  const leadId = searchParams.get("leadId")?.trim() || undefined;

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
        { error: "Sem permissão para visualizar esboços deste lead." },
        { status: 403 }
      );
    }
  }

  const previews = await prisma.sitePreview.findMany({
    where: {
      brand: user.activeBrand,
      ...(leadId ? { leadId } : {}),
      ...(user.role === "VENDEDOR" ? { createdById: user.id } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      lead: {
        select: { id: true, companyName: true, city: true, state: true },
      },
      createdBy: {
        select: { id: true, name: true },
      },
    },
  });

  return NextResponse.json({ previews });
}

export async function POST(request: NextRequest) {
  if (!SKETCH_STUDIO_ENABLED) {
    return NextResponse.json(
      { error: "Gerenciamento de esboços temporariamente desativado." },
      { status: 503 }
    );
  }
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

  const parsed = createPreviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados do esboço inválidos." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  let resolvedCity = data.city || null;
  let resolvedPhone = data.phone ? normalizePhoneDigits(data.phone) : null;
  let resolvedNiche = data.niche || "Negócio Local";
  let targetBrand = user.activeBrand;

  if (data.leadId) {
    const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
    if (!lead) {
      return NextResponse.json({ error: "Lead vinculado não encontrado." }, { status: 404 });
    }
    if (!userHasBrandAccess(user.brandAccess, lead.brand)) {
      return NextResponse.json(
        { error: "Sem permissão para criar esboço para lead de outra marca." },
        { status: 403 }
      );
    }
    if (
      user.role === "VENDEDOR" &&
      lead.status !== "DISPONIVEL" &&
      lead.assignedToId !== user.id
    ) {
      return NextResponse.json(
        { error: "Sem permissão para criar esboço para este lead." },
        { status: 403 }
      );
    }
    targetBrand = normalizeBrandKey(lead.brand);
    resolvedCity = resolvedCity || `${lead.city} - ${lead.state}`;
    resolvedPhone = resolvedPhone || lead.phone;
    resolvedNiche = data.niche || lead.niche;
  }

  let blueprint;
  let demandType: SketchDemandType;

  if (data.blueprint) {
    blueprint = sanitizeValidatedBlueprint(data.blueprint, user.name);
    demandType = blueprint.demandType;
    resolvedCity = blueprint.city;
    resolvedPhone = blueprint.phone || resolvedPhone;

    if (data.requireHumanReview) {
      const review = getReviewProgress(blueprint.meta?.reviewChecklist);
      if (!review.allReviewed) {
        return NextResponse.json(
          {
            error: `Revisão humana obrigatória antes de publicar (${review.completedCount}/${review.totalCount}). Pendências: ${review.missingLabels.join(", ")}.`,
          },
          { status: 400 }
        );
      }
    }
  } else {
    demandType = mapToDemandType(data.templateType);
    const themeMode: SketchThemeMode =
      data.themeMode ||
      (demandType === "DELIVERY" ? "warm" : demandType === "AGENDAMENTO" ? "clean" : "dark");
    const secondaryColor =
      data.secondaryColor || (themeMode === "warm" ? "#DC2626" : "#111114");

    blueprint = buildPresetSketchBlueprint({
      businessName: data.companyName,
      niche: resolvedNiche,
      city: resolvedCity || "Americana - SP",
      phone: resolvedPhone || "19991234500",
      demandType,
      themeMode,
      primaryColor: data.accentColor,
      secondaryColor,
      tagline: data.tagline || undefined,
      featuredProducts: data.featuredProducts || undefined,
      mainOffer: data.mainOffer || undefined,
      tone: data.tone,
      selectedFeatures: data.selectedFeatures,
    });
  }

  const serializedBlueprint = JSON.stringify(blueprint);
  if (serializedBlueprint.length > 900_000) {
    return NextResponse.json(
      { error: "Conteúdo do esboço muito grande (reduza a quantidade ou tamanho das imagens)." },
      { status: 413 }
    );
  }

  const slug = createSafeSlug(blueprint.businessName || data.companyName);

  const preview = await prisma.sitePreview.create({
    data: {
      brand: targetBrand,
      slug,
      leadId: data.leadId || null,
      templateType: demandType,
      companyName: blueprint.businessName || data.companyName,
      accentColor: blueprint.theme.primaryColor || data.accentColor,
      city: resolvedCity,
      phone: resolvedPhone,
      tagline: blueprint.hero.subtitle || data.tagline || null,
      blueprintJson: serializedBlueprint,
      createdById: user.id,
    },
    include: {
      lead: { select: { id: true, companyName: true, city: true, state: true } },
    },
  });

  return NextResponse.json(
    {
      preview,
      blueprint,
      publicUrl: `/preview/${preview.slug}`,
    },
    { status: 201 }
  );
}
