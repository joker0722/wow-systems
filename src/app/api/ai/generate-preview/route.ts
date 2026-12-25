import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { normalizeBrandKey, userHasBrandAccess } from "@/lib/brand";
import { SKETCH_STUDIO_ENABLED } from "@/lib/constants";
import {
  checkUserAiRateLimit,
  generateMultiScreenSketchWithGemini,
} from "@/lib/gemini";
import {
  createSafeSlug,
  isValidHexColor,
  normalizePhoneDigits,
  validateSameOrigin,
} from "@/lib/security";
import {
  DEFAULT_REVIEW_CHECKLIST,
  findOfferCatalogTemplate,
  inferCatalogTemplateFromNiche,
} from "@/lib/sketch-blueprint";

export const maxDuration = 60;

const generatePreviewSchema = z.object({
  leadId: z.string().optional().nullable(),
  referenceId: z.string().optional().nullable(),
  demandType: z
    .enum(["DELIVERY", "AGENDAMENTO", "CATALOGO_ORCAMENTO", "INSTITUCIONAL"])
    .default("DELIVERY"),
  themeMode: z.enum(["warm", "clean", "dark"]).default("warm"),
  companyName: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  niche: z.string().trim().min(2, "Informe o nicho.").max(80).default("Negócio Local"),
  city: z.string().trim().max(80).default("Americana - SP"),
  phone: z.string().trim().max(25).default(""),
  accentColor: z.string().trim().refine(isValidHexColor, "Cor primária hexadecimal inválida."),
  secondaryColor: z
    .string()
    .trim()
    .refine(isValidHexColor, "Cor secundária hexadecimal inválida.")
    .default("#DC2626"),
  tone: z
    .enum(["POPULAR_VIBRANTE", "MODERNO_CLEAN", "SOFISTICADO_PREMIUM", "DIRETO_PROMOCIONAL"])
    .optional(),
  featuredProducts: z.string().trim().max(500).optional(),
  mainOffer: z.string().trim().max(240).optional(),
  selectedFeatures: z.array(z.string().max(60)).max(12).optional(),
  instructions: z.string().trim().max(1500).optional(),
  catalogTemplateId: z.string().trim().max(80).optional(),
  draftOnly: z.boolean().optional().default(false),
});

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

  const limit = checkUserAiRateLimit(auth.user.id);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `Limite de requisições de IA atingido. Aguarde ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = generatePreviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos para geração do esboço." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  let targetBrand = auth.user.activeBrand;

  if (data.leadId) {
    const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
    if (!lead) {
      return NextResponse.json({ error: "Lead vinculado não encontrado." }, { status: 404 });
    }
    if (!userHasBrandAccess(auth.user.brandAccess, lead.brand)) {
      return NextResponse.json(
        { error: "Sem permissão para gerar esboço para lead de outra marca." },
        { status: 403 }
      );
    }
    if (
      auth.user.role === "VENDEDOR" &&
      lead.status !== "DISPONIVEL" &&
      lead.assignedToId !== auth.user.id
    ) {
      return NextResponse.json(
        { error: "Sem permissão para gerar esboço para este lead." },
        { status: 403 }
      );
    }
    targetBrand = normalizeBrandKey(lead.brand);
  }

  let referenceNotes: string | null = null;
  if (data.referenceId) {
    const ref = await prisma.previewReference.findUnique({
      where: { id: data.referenceId },
    });
    if (ref && userHasBrandAccess(auth.user.brandAccess, ref.brand)) {
      referenceNotes = `${ref.name} (${ref.niche}): ${ref.description || ""} ${ref.sourceHtml.slice(0, 800)}`;
    }
  }

  try {
    const rawBlueprint = await generateMultiScreenSketchWithGemini({
      businessName: data.companyName,
      niche: data.niche,
      city: data.city,
      phone: data.phone,
      demandType: data.demandType,
      themeMode: data.themeMode,
      primaryColor: data.accentColor,
      secondaryColor: data.secondaryColor,
      tone: data.tone,
      featuredProducts: data.featuredProducts,
      mainOffer: data.mainOffer,
      selectedFeatures: data.selectedFeatures,
      instructions: data.instructions,
      referenceNotes,
    });

    const matchedTpl =
      findOfferCatalogTemplate(data.catalogTemplateId) ??
      inferCatalogTemplateFromNiche(data.niche, data.demandType);

    // Todo conteúdo gerado por IA nasce marcado como exemplo até revisão humana
    const blueprint = {
      ...rawBlueprint,
      catalogItems: rawBlueprint.catalogItems.map((item) => ({
        ...item,
        isExample: true,
      })),
      meta: {
        ...rawBlueprint.meta,
        catalogTemplateId: matchedTpl.id,
        nicheKey: matchedTpl.nicheKey,
        layoutVariant: matchedTpl.layoutVariant,
        businessHours: rawBlueprint.meta?.businessHours || matchedTpl.businessHours,
        isExampleContent: true,
        reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST },
      },
    };

    if (data.draftOnly) {
      return NextResponse.json(
        {
          draftOnly: true,
          blueprint,
        },
        { status: 200 }
      );
    }

    const slug = createSafeSlug(data.companyName);
    const preview = await prisma.sitePreview.create({
      data: {
        brand: targetBrand,
        slug,
        leadId: data.leadId || null,
        referenceId: data.referenceId || null,
        templateType: "GEMINI_AI",
        companyName: data.companyName,
        accentColor: blueprint.theme.primaryColor,
        city: data.city || null,
        phone: data.phone ? normalizePhoneDigits(data.phone) : null,
        tagline: blueprint.hero.subtitle,
        blueprintJson: JSON.stringify(blueprint),
        createdById: auth.user.id,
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
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao gerar esboço com Gemini AI.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
