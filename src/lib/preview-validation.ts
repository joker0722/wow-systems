import { z } from "zod";
import { isValidHexColor, normalizePhoneDigits, sanitizeControlChars } from "@/lib/security";
import {
  DEFAULT_REVIEW_CHECKLIST,
  formatCurrencyBRL,
  getReviewProgress,
  isSafePreviewImageUrl,
  sanitizePreviewImageUrl,
  type SketchBlueprint,
} from "@/lib/sketch-blueprint";

const variationSchema = z.object({
  id: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  priceDelta: z.number().finite().min(-100000).max(100000).optional(),
  priceLabel: z.string().trim().max(40).optional(),
});

const catalogItemSchema = z.object({
  id: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(320).default(""),
  priceLabel: z.string().trim().max(40).default("Sob consulta"),
  priceValue: z.number().finite().min(0).max(1_000_000).default(0),
  badge: z.string().trim().max(32).optional(),
  actionLabel: z.string().trim().min(1).max(32).default("+ Escolher"),
  imageUrl: z
    .string()
    .max(220_000)
    .refine((v) => isSafePreviewImageUrl(v), "Imagem inválida ou não permitida.")
    .optional()
    .nullable(),
  variations: z.array(variationSchema).max(12).optional(),
  durationLabel: z.string().trim().max(32).optional(),
  isExample: z.boolean().optional(),
});

const reviewChecklistSchema = z.object({
  pricesReviewed: z.boolean().default(false),
  productsReviewed: z.boolean().default(false),
  hoursReviewed: z.boolean().default(false),
  contactsReviewed: z.boolean().default(false),
  promisesReviewed: z.boolean().default(false),
  reviewedAt: z.string().max(40).optional().nullable(),
  reviewedBy: z.string().max(80).optional().nullable(),
});

export const sketchBlueprintSchema = z.object({
  businessName: z.string().trim().min(2, "Informe o nome da empresa.").max(120),
  niche: z.string().trim().min(2).max(80),
  city: z.string().trim().min(2).max(80),
  neighborhood: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(25),
  statusLabel: z.string().trim().max(40).default("ABERTO"),
  etaBadge: z.string().trim().max(40).default("Resposta rápida"),
  demandType: z.enum(["DELIVERY", "AGENDAMENTO", "CATALOGO_ORCAMENTO", "INSTITUCIONAL"]),
  theme: z.object({
    mode: z.enum(["warm", "clean", "dark"]),
    primaryColor: z.string().trim().refine(isValidHexColor, "Cor primária hexadecimal inválida."),
    secondaryColor: z
      .string()
      .trim()
      .refine(isValidHexColor, "Cor secundária hexadecimal inválida."),
  }),
  units: z.array(z.string().trim().min(1).max(60)).max(4).optional(),
  hero: z.object({
    badge: z.string().trim().max(60),
    headline: z.string().trim().max(80),
    highlight: z.string().trim().max(60),
    subtitle: z.string().trim().max(280),
    ctaLabel: z.string().trim().max(40),
  }),
  categories: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
  catalogSectionEyebrow: z.string().trim().max(80),
  catalogItems: z.array(catalogItemSchema).max(60),
  builder: z.object({
    eyebrow: z.string().trim().max(80),
    title: z.string().trim().max(80),
    subtitle: z.string().trim().max(240),
    summaryPriceLabel: z.string().trim().max(40),
    summaryPriceValue: z.number().finite().min(0).max(1_000_000),
    targetTotal: z.number().int().min(0).max(1000),
    unitLabel: z.string().trim().max(20),
    options: z
      .array(
        z.object({
          name: z.string().trim().min(1).max(80),
          detail: z.string().trim().max(120),
          defaultQty: z.number().int().min(0).max(500),
          step: z.number().int().min(1).max(100),
        })
      )
      .max(20),
    bonusItem: z.string().trim().max(140).optional(),
    helperNote: z.string().trim().max(200).optional(),
    ctaLabel: z.string().trim().max(50),
  }),
  cart: z.object({
    title: z.string().trim().max(60),
    upsellTitle: z.string().trim().max(120),
    upsellSubtitle: z.string().trim().max(160),
    ctaLabel: z.string().trim().max(50),
  }),
  checkout: z.object({
    eyebrow: z.string().trim().max(80),
    title: z.string().trim().max(60),
    modeOptions: z.tuple([z.string().trim().min(1).max(40), z.string().trim().min(1).max(40)]),
    addressPlaceholder: z.string().trim().max(160),
    days: z.array(z.object({ weekday: z.string().max(16), day: z.string().max(16) })).max(7),
    timeSlots: z.array(z.string().trim().min(1).max(32)).max(12),
    paymentMethods: z
      .array(z.object({ name: z.string().trim().min(1).max(40), detail: z.string().trim().max(120) }))
      .max(8),
    feeLabel: z.string().trim().max(40),
    feeValue: z.number().finite().min(0).max(10000),
    ctaLabel: z.string().trim().max(50),
  }),
  tracking: z.object({
    orderCode: z.string().trim().max(40),
    etaTitle: z.string().trim().max(60),
    etaValue: z.string().trim().max(40),
    statusHeadline: z.string().trim().max(120),
    steps: z
      .array(
        z.object({
          title: z.string().trim().max(60),
          subtitle: z.string().trim().max(140),
          state: z.enum(["done", "current", "pending"]),
        })
      )
      .max(6),
    contactTitle: z.string().trim().max(60),
    contactSubtitle: z.string().trim().max(120),
  }),
  ownerPanel: z.object({
    eyebrow: z.string().trim().max(80),
    title: z.string().trim().max(60),
    metrics: z.array(z.object({ label: z.string().max(30), count: z.number().int().min(0) })).max(6),
    orders: z
      .array(
        z.object({
          code: z.string().max(40),
          customerName: z.string().max(80),
          addressLine: z.string().max(140),
          tag: z.string().max(30),
          timeInfo: z.string().max(60),
          summary: z.string().max(140),
          items: z.array(z.object({ qty: z.string().max(16), name: z.string().max(80) })).max(15),
          note: z.string().max(240).optional(),
          totalLabel: z.string().max(40),
          primaryAction: z.string().max(50),
        })
      )
      .max(6),
  }),
  meta: z
    .object({
      catalogTemplateId: z.string().trim().max(80).optional(),
      nicheKey: z
        .enum(["pizzaria", "barbearia", "restaurante", "clinica", "servicos", "institucional"])
        .optional(),
      layoutVariant: z
        .enum([
          "pizzaria_editorial",
          "pizzaria_expresso",
          "pizzaria_noite",
          "barbearia_clube",
          "barbearia_agenda",
          "barbearia_studio",
          "padrao_delivery",
          "padrao_agendamento",
          "padrao_catalogo",
          "padrao_institucional",
        ])
        .optional(),
      businessHours: z.string().trim().max(140).optional(),
      isExampleContent: z.boolean().optional(),
      reviewChecklist: reviewChecklistSchema.optional(),
      demoNotice: z.string().trim().max(280).optional(),
    })
    .optional(),
});

export function sanitizeValidatedBlueprint(
  raw: z.infer<typeof sketchBlueprintSchema>,
  reviewerName: string
): SketchBlueprint {
  const cleanCategories = Array.from(
    new Set(raw.categories.map((c) => sanitizeControlChars(c)).filter(Boolean))
  );
  const fallbackCategory = cleanCategories[0] || "Destaques";

  const cleanItems = raw.catalogItems.map((item) => {
    const priceVal = Number.isFinite(item.priceValue) ? Math.max(0, item.priceValue) : 0;
    return {
      ...item,
      category: cleanCategories.includes(item.category) ? item.category : fallbackCategory,
      name: sanitizeControlChars(item.name),
      description: sanitizeControlChars(item.description),
      priceValue: priceVal,
      priceLabel: sanitizeControlChars(item.priceLabel) || formatCurrencyBRL(priceVal),
      imageUrl: sanitizePreviewImageUrl(item.imageUrl),
      variations: item.variations?.map((v) => ({
        ...v,
        name: sanitizeControlChars(v.name),
        priceLabel: v.priceLabel ? sanitizeControlChars(v.priceLabel) : undefined,
      })),
    };
  });

  const checklist = raw.meta?.reviewChecklist ?? { ...DEFAULT_REVIEW_CHECKLIST };
  const progress = getReviewProgress(checklist);

  return {
    ...raw,
    businessName: sanitizeControlChars(raw.businessName),
    niche: sanitizeControlChars(raw.niche),
    city: sanitizeControlChars(raw.city),
    neighborhood: raw.neighborhood ? sanitizeControlChars(raw.neighborhood) : undefined,
    phone: normalizePhoneDigits(raw.phone),
    categories: cleanCategories.length > 0 ? cleanCategories : [fallbackCategory],
    catalogItems: cleanItems,
    meta: {
      ...raw.meta,
      businessHours: raw.meta?.businessHours
        ? sanitizeControlChars(raw.meta.businessHours)
        : undefined,
      isExampleContent: cleanItems.some((item) => Boolean(item.isExample)),
      reviewChecklist: {
        ...checklist,
        reviewedAt: progress.allReviewed
          ? checklist.reviewedAt || new Date().toISOString()
          : null,
        reviewedBy: progress.allReviewed ? checklist.reviewedBy || reviewerName : null,
      },
    },
  };
}
