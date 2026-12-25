export type SketchDemandType =
  | "DELIVERY"
  | "AGENDAMENTO"
  | "CATALOGO_ORCAMENTO"
  | "INSTITUCIONAL";

export type SketchThemeMode = "warm" | "clean" | "dark";

export type SketchOfferNiche =
  | "pizzaria"
  | "barbearia"
  | "restaurante"
  | "clinica"
  | "servicos"
  | "institucional";

export type SketchLayoutVariant =
  | "pizzaria_editorial"
  | "pizzaria_expresso"
  | "pizzaria_noite"
  | "barbearia_clube"
  | "barbearia_agenda"
  | "barbearia_studio"
  | "padrao_delivery"
  | "padrao_agendamento"
  | "padrao_catalogo"
  | "padrao_institucional";

export type SketchItemVariation = {
  id: string;
  name: string;
  priceDelta?: number;
  priceLabel?: string;
};

export type SketchCatalogItem = {
  id: string;
  category: string;
  name: string;
  description: string;
  priceLabel: string;
  priceValue: number;
  badge?: string;
  actionLabel: string;
  imageUrl?: string | null;
  variations?: SketchItemVariation[];
  durationLabel?: string;
  isExample?: boolean;
};

export type SketchBuilderOption = {
  name: string;
  detail: string;
  defaultQty: number;
  step: number;
};

export type SketchReviewChecklist = {
  pricesReviewed: boolean;
  productsReviewed: boolean;
  hoursReviewed: boolean;
  contactsReviewed: boolean;
  promisesReviewed: boolean;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
};

export type SketchBlueprintMeta = {
  catalogTemplateId?: string;
  nicheKey?: SketchOfferNiche;
  layoutVariant?: SketchLayoutVariant;
  businessHours?: string;
  isExampleContent?: boolean;
  reviewChecklist?: SketchReviewChecklist;
  demoNotice?: string;
};

export type SketchBlueprint = {
  businessName: string;
  niche: string;
  city: string;
  neighborhood?: string;
  phone: string;
  statusLabel: string;
  etaBadge: string;
  demandType: SketchDemandType;
  theme: {
    mode: SketchThemeMode;
    primaryColor: string;
    secondaryColor: string;
  };
  units?: string[];
  hero: {
    badge: string;
    headline: string;
    highlight: string;
    subtitle: string;
    ctaLabel: string;
  };
  categories: string[];
  catalogSectionEyebrow: string;
  catalogItems: SketchCatalogItem[];
  builder: {
    eyebrow: string;
    title: string;
    subtitle: string;
    summaryPriceLabel: string;
    summaryPriceValue: number;
    targetTotal: number;
    unitLabel: string;
    options: SketchBuilderOption[];
    bonusItem?: string;
    helperNote?: string;
    ctaLabel: string;
  };
  cart: {
    title: string;
    upsellTitle: string;
    upsellSubtitle: string;
    ctaLabel: string;
  };
  checkout: {
    eyebrow: string;
    title: string;
    modeOptions: [string, string];
    addressPlaceholder: string;
    days: Array<{ weekday: string; day: string }>;
    timeSlots: string[];
    paymentMethods: Array<{ name: string; detail: string }>;
    feeLabel: string;
    feeValue: number;
    ctaLabel: string;
  };
  tracking: {
    orderCode: string;
    etaTitle: string;
    etaValue: string;
    statusHeadline: string;
    steps: Array<{
      title: string;
      subtitle: string;
      state: "done" | "current" | "pending";
    }>;
    contactTitle: string;
    contactSubtitle: string;
  };
  ownerPanel: {
    eyebrow: string;
    title: string;
    metrics: Array<{ label: string; count: number }>;
    orders: Array<{
      code: string;
      customerName: string;
      addressLine: string;
      tag: string;
      timeInfo: string;
      summary: string;
      items: Array<{ qty: string; name: string }>;
      note?: string;
      totalLabel: string;
      primaryAction: string;
    }>;
  };
  meta?: SketchBlueprintMeta;
};

export const DEFAULT_REVIEW_CHECKLIST: SketchReviewChecklist = {
  pricesReviewed: false,
  productsReviewed: false,
  hoursReviewed: false,
  contactsReviewed: false,
  promisesReviewed: false,
  reviewedAt: null,
  reviewedBy: null,
};

export const REVIEW_CHECKLIST_ITEMS: Array<{
  key: keyof Pick<
    SketchReviewChecklist,
    | "pricesReviewed"
    | "productsReviewed"
    | "hoursReviewed"
    | "contactsReviewed"
    | "promisesReviewed"
  >;
  label: string;
  detail: string;
}> = [
  {
    key: "pricesReviewed",
    label: "Preços, variações e taxas conferidos",
    detail: "Confirme se os valores em R$, acréscimos de variações e taxa de entrega são reais ou claramente marcados como estimativa.",
  },
  {
    key: "productsReviewed",
    label: "Produtos, serviços, fotos e descrições revisados",
    detail: "Substitua nomes e descrições de exemplo pelos itens reais da empresa cliente.",
  },
  {
    key: "hoursReviewed",
    label: "Horários de funcionamento e prazos conferidos",
    detail: "Verifique o expediente, janelas de agendamento e tempo médio informado.",
  },
  {
    key: "contactsReviewed",
    label: "Contatos (WhatsApp, cidade e endereço) conferidos",
    detail: "O botão de WhatsApp da prévia é real: confira DDD e número antes de compartilhar.",
  },
  {
    key: "promisesReviewed",
    label: "Promessas, brindes e condições comerciais revisados",
    detail: "Remova descontos, garantias ou brindes fictícios que a empresa não confirmou.",
  },
];

export function getReviewProgress(
  checklist?: Partial<SketchReviewChecklist> | null
): {
  completedCount: number;
  totalCount: number;
  allReviewed: boolean;
  missingLabels: string[];
} {
  const missingLabels: string[] = [];
  let completedCount = 0;
  for (const item of REVIEW_CHECKLIST_ITEMS) {
    if (checklist?.[item.key]) {
      completedCount++;
    } else {
      missingLabels.push(item.label);
    }
  }
  return {
    completedCount,
    totalCount: REVIEW_CHECKLIST_ITEMS.length,
    allReviewed: completedCount === REVIEW_CHECKLIST_ITEMS.length,
    missingLabels,
  };
}

export function isSafePreviewImageUrl(raw: string | null | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (
    /^\/api\/uploads\/preview-image\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed.length <= 220_000;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function sanitizePreviewImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return isSafePreviewImageUrl(trimmed) ? trimmed : null;
}

export function formatCurrencyBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(safe);
}

export type BlueprintAuditWarning = {
  level: "warning" | "info";
  message: string;
};

export function getBlueprintAuditWarnings(bp: SketchBlueprint): BlueprintAuditWarning[] {
  const warnings: BlueprintAuditWarning[] = [];
  const exampleCount = bp.catalogItems.filter((item) => item.isExample).length;
  if (exampleCount > 0) {
    warnings.push({
      level: "warning",
      message: `${exampleCount} ${exampleCount === 1 ? "item ainda está marcado como exemplo" : "itens ainda estão marcados como exemplo"} — edite ou confirme os dados reais.`,
    });
  }
  const phoneDigits = (bp.phone || "").replace(/\D/g, "");
  if (phoneDigits.length < 10) {
    warnings.push({
      level: "warning",
      message: "WhatsApp incompleto (menos de 10 dígitos com DDD). O botão real de contato pode falhar.",
    });
  }
  if (!bp.meta?.businessHours?.trim()) {
    warnings.push({
      level: "info",
      message: "Horário de funcionamento não informado — vale preencher antes de enviar ao cliente.",
    });
  }
  if (bp.catalogItems.length === 0) {
    warnings.push({
      level: "warning",
      message: "O catálogo está sem itens. Adicione ao menos 1 produto ou serviço.",
    });
  }
  const zeroPriceItems = bp.catalogItems.filter(
    (item) => (!Number.isFinite(item.priceValue) || item.priceValue <= 0) && !/consulta/i.test(item.priceLabel)
  );
  if (zeroPriceItems.length > 0) {
    warnings.push({
      level: "info",
      message: `${zeroPriceItems.length} ${zeroPriceItems.length === 1 ? "item está sem preço definido" : "itens estão sem preço definido"}.`,
    });
  }
  return warnings;
}

export const SKETCH_DEMAND_META: Record<
  SketchDemandType,
  { label: string; shortLabel: string; description: string }
> = {
  DELIVERY: {
    label: "Delivery & Cardápio Digital",
    shortLabel: "Delivery",
    description: "Cardápio com variações, montagem de combos, carrinho, agendamento e demonstração do painel.",
  },
  AGENDAMENTO: {
    label: "Agendamento & Serviços",
    shortLabel: "Agendamento",
    description: "Menu de serviços com duração, variações, escolha de horário e demonstração de agenda.",
  },
  CATALOGO_ORCAMENTO: {
    label: "Catálogo & Orçamento Rápido",
    shortLabel: "Orçamento",
    description: "Catálogo de serviços/produtos, montador de escopo, envio no WhatsApp e painel ilustrativo.",
  },
  INSTITUCIONAL: {
    label: "Site Comercial & Conversão",
    shortLabel: "Institucional",
    description: "Vitrine institucional, planos/pacotes, solicitação de contato e demonstração de gestão.",
  },
};

export const SKETCH_NICHE_META: Record<
  SketchOfferNiche,
  { label: string; highlight?: boolean }
> = {
  pizzaria: { label: "Pizzaria", highlight: true },
  barbearia: { label: "Barbearia", highlight: true },
  restaurante: { label: "Restaurante & Salgados" },
  clinica: { label: "Clínica & Saúde" },
  servicos: { label: "Serviços Locais" },
  institucional: { label: "Institucional" },
};

export type OfferCatalogTemplate = {
  id: string;
  name: string;
  nicheKey: SketchOfferNiche;
  nicheLabel: string;
  demandType: SketchDemandType;
  layoutVariant: SketchLayoutVariant;
  compositionBadge: string;
  summary: string;
  bestFor: string;
  theme: {
    mode: SketchThemeMode;
    primaryColor: string;
    secondaryColor: string;
  };
  businessHours: string;
  etaBadge: string;
  statusLabel: string;
};

export const OFFER_CATALOG_TEMPLATES: OfferCatalogTemplate[] = [
  // PIZZARIA — 3 composições visuais distintas
  {
    id: "pizzaria-forno-editorial",
    name: "Forno & Mesa Editorial",
    nicheKey: "pizzaria",
    nicheLabel: "Pizzaria Artesanal",
    demandType: "DELIVERY",
    layoutVariant: "pizzaria_editorial",
    compositionBadge: "Editorial artesanal",
    summary:
      "Hero editorial de destaque com foto larga, abas limpas por massa/categoria e tamanhos + bordas visíveis em cada pizza.",
    bestFor: "Pizzarias artesanais, forno à lenha e fermentação natural.",
    theme: {
      mode: "warm",
      primaryColor: "#D97706",
      secondaryColor: "#991B1B",
    },
    businessHours: "Ter a Dom • 18h00 às 23h30",
    etaBadge: "35 a 50 min",
    statusLabel: "FORNO ABERTO",
  },
  {
    id: "pizzaria-balcao-expresso",
    name: "Balcão Rápido & Combos",
    nicheKey: "pizzaria",
    nicheLabel: "Pizzaria Delivery",
    demandType: "DELIVERY",
    layoutVariant: "pizzaria_expresso",
    compositionBadge: "Combos & pedido rápido",
    summary:
      "Faixa de combos promocionais no topo, busca rápida no cardápio e lista densa estilo app para adicionar sabores em 2 toques.",
    bestFor: "Pizzarias de alto volume de entrega, esfiharias e combos família.",
    theme: {
      mode: "warm",
      primaryColor: "#FACC15",
      secondaryColor: "#DC2626",
    },
    businessHours: "Todos os dias • 18h00 às 23h45",
    etaBadge: "25 a 40 min",
    statusLabel: "DELIVERY ATIVO",
  },
  {
    id: "pizzaria-noturna-premium",
    name: "Pizzaria Noturna Premium",
    nicheKey: "pizzaria",
    nicheLabel: "Pizzaria & Wine",
    demandType: "DELIVERY",
    layoutVariant: "pizzaria_noite",
    compositionBadge: "Dark vitrine 2 colunas",
    summary:
      "Composição escura sofisticada com vitrine visual em grade 2 colunas, destaque para sabores autorais e harmonização de bebidas.",
    bestFor: "Pizzarias gourmet, pizzaria-bar e marcas com posicionamento premium.",
    theme: {
      mode: "dark",
      primaryColor: "#F59E0B",
      secondaryColor: "#E11D48",
    },
    businessHours: "Qua a Dom • 18h30 às 00h00",
    etaBadge: "30 a 45 min",
    statusLabel: "ABERTO HOJE",
  },

  // BARBEARIA — 3 composições visuais distintas
  {
    id: "barbearia-clube-classico",
    name: "Clube Clássico Dark",
    nicheKey: "barbearia",
    nicheLabel: "Barbearia Clássica",
    demandType: "AGENDAMENTO",
    layoutVariant: "barbearia_clube",
    compositionBadge: "Dark club & assinatura",
    summary:
      "Estética escura de alto contraste com menu tipográfico de serviços, duração, variações de combo e bloco de clube mensal.",
    bestFor: "Barbearias tradicionais, atendimento com cerveja/café e planos recorrentes.",
    theme: {
      mode: "dark",
      primaryColor: "#F59E0B",
      secondaryColor: "#18181B",
    },
    businessHours: "Ter a Sáb • 09h00 às 20h00",
    etaBadge: "Horários hoje",
    statusLabel: "AGENDA ABERTA",
  },
  {
    id: "barbearia-agenda-clean",
    name: "Agenda Expressa Clean",
    nicheKey: "barbearia",
    nicheLabel: "Barbearia Moderna",
    demandType: "AGENDAMENTO",
    layoutVariant: "barbearia_agenda",
    compositionBadge: "Clean & próximo horário",
    summary:
      "Visual claro minimalista focado em velocidade: faixa com próximos horários livres no topo e reserva em 1 clique por serviço.",
    bestFor: "Barbearias ágeis de bairro/shopping com foco em praticidade no celular.",
    theme: {
      mode: "clean",
      primaryColor: "#0F172A",
      secondaryColor: "#059669",
    },
    businessHours: "Seg a Sáb • 09h00 às 19h30",
    etaBadge: "Próximo: 14h30",
    statusLabel: "DISPONÍVEL HOJE",
  },
  {
    id: "barbearia-studio-lookbook",
    name: "Studio Urbano Editorial",
    nicheKey: "barbearia",
    nicheLabel: "Barbearia Studio",
    demandType: "AGENDAMENTO",
    layoutVariant: "barbearia_studio",
    compositionBadge: "Lookbook & galeria visual",
    summary:
      "Composição editorial com cartões visuais de cortes e estilos, destaques de combos visagismo/barba e estética urbana forte.",
    bestFor: "Barbearias autorais, estúdios masculinos e foco em portfólio de cortes.",
    theme: {
      mode: "dark",
      primaryColor: "#E11D48",
      secondaryColor: "#18181B",
    },
    businessHours: "Ter a Sáb • 10h00 às 21h00",
    etaBadge: "Atendimento com hora",
    statusLabel: "STUDIO ABERTO",
  },

  // OUTROS NICHOS EXISTENTES (preservados e integrados ao catálogo)
  {
    id: "restaurante-delivery-classico",
    name: "Restaurante & Salgados Express",
    nicheKey: "restaurante",
    nicheLabel: "Restaurante & Salgados",
    demandType: "DELIVERY",
    layoutVariant: "padrao_delivery",
    compositionBadge: "Cardápio & kit festa",
    summary:
      "Cardápio online com combos família, montador de sabores e acompanhamento ilustrativo de entrega.",
    bestFor: "Restaurantes locais, marmitarias, hamburguerias e salgadarias.",
    theme: {
      mode: "warm",
      primaryColor: "#FACC15",
      secondaryColor: "#DC2626",
    },
    businessHours: "Ter a Dom • 11h00 às 22h30",
    etaBadge: "25 a 45 min",
    statusLabel: "ABERTO",
  },
  {
    id: "clinica-agenda-clean",
    name: "Clínica & Saúde Clean",
    nicheKey: "clinica",
    nicheLabel: "Clínica & Especialidades",
    demandType: "AGENDAMENTO",
    layoutVariant: "padrao_agendamento",
    compositionBadge: "Saúde clean",
    summary:
      "Vitrine clara de procedimentos e especialidades com avaliação, pacotes e confirmação por WhatsApp.",
    bestFor: "Clínicas odontológicas, estética, fisioterapia e consultórios.",
    theme: {
      mode: "clean",
      primaryColor: "#0284C7",
      secondaryColor: "#0F172A",
    },
    businessHours: "Seg a Sex • 08h00 às 19h00 | Sáb • 08h00 às 13h00",
    etaBadge: "Horários na semana",
    statusLabel: "AGENDA ABERTA",
  },
  {
    id: "servicos-orcamento-rapido",
    name: "Serviços Locais & Orçamento",
    nicheKey: "servicos",
    nicheLabel: "Serviços Locais",
    demandType: "CATALOGO_ORCAMENTO",
    layoutVariant: "padrao_catalogo",
    compositionBadge: "Catálogo & orçamento",
    summary:
      "Lista clara de serviços técnicos, montador de escopo e solicitação rápida de visita ou orçamento.",
    bestFor: "Oficinas, climatização, elétrica, reformas e assistência técnica.",
    theme: {
      mode: "dark",
      primaryColor: "#E11D48",
      secondaryColor: "#18181B",
    },
    businessHours: "Seg a Sáb • 08h00 às 18h30",
    etaBadge: "Resposta rápida",
    statusLabel: "ORÇAMENTO ONLINE",
  },
  {
    id: "institucional-conversao",
    name: "Site Comercial & Conversão",
    nicheKey: "institucional",
    nicheLabel: "Empresa & Consultoria",
    demandType: "INSTITUCIONAL",
    layoutVariant: "padrao_institucional",
    compositionBadge: "Institucional direto",
    summary:
      "Apresentação institucional clara com planos, diferenciais e contato direto pelo WhatsApp.",
    bestFor: "Escritórios, prestadores B2B, lojas locais e empresas regionais.",
    theme: {
      mode: "clean",
      primaryColor: "#10B981",
      secondaryColor: "#111827",
    },
    businessHours: "Seg a Sex • 08h30 às 18h00",
    etaBadge: "Retorno comercial",
    statusLabel: "ATENDIMENTO ATIVO",
  },
];

export function findOfferCatalogTemplate(templateId?: string | null): OfferCatalogTemplate | null {
  if (!templateId) return null;
  return OFFER_CATALOG_TEMPLATES.find((t) => t.id === templateId) ?? null;
}

export function inferCatalogTemplateFromNiche(
  niche: string,
  demandType?: SketchDemandType
): OfferCatalogTemplate {
  const lower = niche
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (/pizza|pizzaria|forneria|esfiha/.test(lower)) {
    return OFFER_CATALOG_TEMPLATES[0];
  }
  if (/barbear|barber|corte masculino/.test(lower)) {
    return OFFER_CATALOG_TEMPLATES[3];
  }
  if (/restaurante|salgad|hamburg|lanche|delivery|padaria|acai|churras|sushi|doceria/.test(lower)) {
    return OFFER_CATALOG_TEMPLATES.find((t) => t.id === "restaurante-delivery-classico")!;
  }
  if (/clinic|odonto|dentista|fisio|estetic|saude|pet|salao|beleza/.test(lower)) {
    return OFFER_CATALOG_TEMPLATES.find((t) => t.id === "clinica-agenda-clean")!;
  }
  if (demandType === "DELIVERY") {
    return OFFER_CATALOG_TEMPLATES.find((t) => t.id === "restaurante-delivery-classico")!;
  }
  if (demandType === "AGENDAMENTO") {
    return OFFER_CATALOG_TEMPLATES.find((t) => t.id === "clinica-agenda-clean")!;
  }
  if (demandType === "INSTITUCIONAL") {
    return OFFER_CATALOG_TEMPLATES.find((t) => t.id === "institucional-conversao")!;
  }
  return OFFER_CATALOG_TEMPLATES.find((t) => t.id === "servicos-orcamento-rapido")!;
}

export const SKETCH_STYLE_PRESETS: Array<{
  id: string;
  label: string;
  mode: SketchThemeMode;
  primaryColor: string;
  secondaryColor: string;
}> = [
  {
    id: "forno-amber",
    label: "Forno Âmbar & Vinho (Pizzaria)",
    mode: "warm",
    primaryColor: "#D97706",
    secondaryColor: "#991B1B",
  },
  {
    id: "vibrant-yellow",
    label: "Amarelo & Vermelho (Food / Delivery)",
    mode: "warm",
    primaryColor: "#FACC15",
    secondaryColor: "#DC2626",
  },
  {
    id: "dark-gold",
    label: "Dark Ouro (Barbearia / Premium)",
    mode: "dark",
    primaryColor: "#F59E0B",
    secondaryColor: "#18181B",
  },
  {
    id: "clean-slate",
    label: "Clean Grafite & Esmeralda (Agenda)",
    mode: "clean",
    primaryColor: "#0F172A",
    secondaryColor: "#059669",
  },
  {
    id: "clean-sky",
    label: "Azul Clean (Clínica / Saúde)",
    mode: "clean",
    primaryColor: "#0284C7",
    secondaryColor: "#0F172A",
  },
  {
    id: "dark-crimson",
    label: "Dark Carmesim (Studio / Automotivo)",
    mode: "dark",
    primaryColor: "#E11D48",
    secondaryColor: "#18181B",
  },
];

export function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62;
}

export type SketchTone =
  | "POPULAR_VIBRANTE"
  | "MODERNO_CLEAN"
  | "SOFISTICADO_PREMIUM"
  | "DIRETO_PROMOCIONAL";

export const SKETCH_TONE_META: Record<SketchTone, { label: string; hint: string }> = {
  POPULAR_VIBRANTE: {
    label: "Popular & Vibrante",
    hint: "Chamadas fortes, energia comercial e foco em pedido rápido",
  },
  MODERNO_CLEAN: {
    label: "Moderno & Clean",
    hint: "Clareza visual, confiança e leitura leve",
  },
  SOFISTICADO_PREMIUM: {
    label: "Sofisticado & Premium",
    hint: "Elegância, alto valor percebido e exclusividade",
  },
  DIRETO_PROMOCIONAL: {
    label: "Direto & Promocional",
    hint: "Preços em destaque, combos e urgência de conversão",
  },
};

export const SKETCH_DIRECTION_FEATURES = [
  "Montagem de combo / sabores",
  "Entrega + Retirada",
  "Calendário e horários",
  "Pagamento Pix + Cartão",
  "Rastreio em tempo real",
  "Painel de gestão do dono",
  "Múltiplas unidades / bairros",
  "Oferta em destaque",
  "Botão direto WhatsApp",
] as const;

function buildPizzariaBlueprint(input: {
  name: string;
  niche: string;
  city: string;
  phone: string;
  template: OfferCatalogTemplate;
  theme: { mode: SketchThemeMode; primaryColor: string; secondaryColor: string };
  tagline?: string;
}): SketchBlueprint {
  const isNoite = input.template.layoutVariant === "pizzaria_noite";
  const isExpresso = input.template.layoutVariant === "pizzaria_expresso";

  return {
    businessName: input.name,
    niche: input.niche || input.template.nicheLabel,
    city: input.city,
    neighborhood: "Centro",
    phone: input.phone,
    statusLabel: input.template.statusLabel,
    etaBadge: input.template.etaBadge,
    demandType: "DELIVERY",
    theme: input.theme,
    units: ["Entrega na região", "Retirada no balcão"],
    hero: {
      badge: isNoite
        ? "FORNO ARTESANAL • EXEMPLO"
        : isExpresso
          ? "COMBOS DE HOJE • EXEMPLO"
          : "MASSA DE FERMENTAÇÃO LONGA • EXEMPLO",
      headline: isNoite ? "SABORES DO" : isExpresso ? "PEÇA SUA PIZZA" : "FORNO QUENTE,",
      highlight: isNoite ? "FORNO" : isExpresso ? "EM MINUTOS" : "BORDA CROCANTE",
      subtitle:
        input.tagline?.trim() ||
        `Cardápio digital de demonstração para ${input.name} com escolha de tamanho, borda e contato direto no WhatsApp.`,
      ctaLabel: isExpresso ? "Montar combo" : "Ver cardápio",
    },
    categories: ["Pizzas Tradicionais", "Especiais", "Combos", "Bebidas"],
    catalogSectionEyebrow: "CARDÁPIO DE EXEMPLO (REVISAR PREÇOS)",
    catalogItems: [
      {
        id: "pz-1",
        category: "Pizzas Tradicionais",
        name: "Calabresa Artesanal com Cebola Roxa",
        description: "Molho de tomate pelati, mussarela, calabresa fatiada e orégano fresco.",
        priceLabel: "R$ 58,90",
        priceValue: 58.9,
        badge: "MAIS PEDIDA",
        actionLabel: "+ Escolher",
        isExample: true,
        variations: [
          { id: "v-broto", name: "Broto (4 fatias)", priceDelta: -16, priceLabel: "R$ 42,90" },
          { id: "v-grande", name: "Grande (8 fatias)", priceDelta: 0, priceLabel: "R$ 58,90" },
          { id: "v-familia", name: "Família (12 fatias)", priceDelta: 18, priceLabel: "R$ 76,90" },
          { id: "v-borda", name: "+ Borda recheada Catupiry", priceDelta: 12, priceLabel: "+ R$ 12,00" },
        ],
      },
      {
        id: "pz-2",
        category: "Especiais",
        name: "Margherita Especial do Forno",
        description: "Mussarela de búfala, tomate cereja assado, manjericão fresco e azeite extravirgem.",
        priceLabel: "R$ 66,90",
        priceValue: 66.9,
        badge: "ASSINATURA",
        actionLabel: "+ Escolher",
        isExample: true,
        variations: [
          { id: "v-m-grande", name: "Grande (8 fatias)", priceDelta: 0, priceLabel: "R$ 66,90" },
          { id: "v-m-familia", name: "Família (12 fatias)", priceDelta: 19, priceLabel: "R$ 85,90" },
        ],
      },
      {
        id: "pz-3",
        category: "Combos",
        name: "Combo Noite da Pizza (2 Grandes + Refri 2L)",
        description: "Escolha até 2 sabores por pizza + refrigerante 2L gelado. Valores ilustrativos para revisão.",
        priceLabel: "R$ 109,90",
        priceValue: 109.9,
        badge: "COMBO",
        actionLabel: "+ Montar",
        isExample: true,
        variations: [
          { id: "v-c-trad", name: "2 Tradicionais + Refri 2L", priceDelta: 0, priceLabel: "R$ 109,90" },
          { id: "v-c-esp", name: "1 Especial + 1 Tradicional + Refri 2L", priceDelta: 14, priceLabel: "R$ 123,90" },
        ],
      },
      {
        id: "pz-4",
        category: "Bebidas",
        name: "Refrigerante 2 Litros",
        description: "Opções geladas para acompanhar seu pedido.",
        priceLabel: "R$ 14,00",
        priceValue: 14.0,
        actionLabel: "+ Adicionar",
        isExample: true,
        variations: [
          { id: "v-b-cola", name: "Cola 2L", priceDelta: 0, priceLabel: "R$ 14,00" },
          { id: "v-b-guarana", name: "Guaraná 2L", priceDelta: -1, priceLabel: "R$ 13,00" },
        ],
      },
    ],
    builder: {
      eyebrow: "MONTE SUA PIZZA • SIMULAÇÃO",
      title: "Escolha Sabores e Borda",
      subtitle: "Exemplo interativo: defina a divisão da pizza (até 2 sabores) e borda.",
      summaryPriceLabel: "R$ 64,90",
      summaryPriceValue: 64.9,
      targetTotal: 2,
      unitLabel: "metades",
      options: [
        { name: "Meia Calabresa Artesanal", detail: "Tradicional mais pedida", defaultQty: 1, step: 1 },
        { name: "Meia Frango com Catupiry", detail: "Recheio cremoso original", defaultQty: 1, step: 1 },
        { name: "Meia Quatro Queijos", detail: "Mussarela, provolone, gorgonzola e parmesão", defaultQty: 0, step: 1 },
        { name: "Borda Recheada Catupiry", detail: "Adicional opcional", defaultQty: 0, step: 1 },
      ],
      bonusItem: "Confirme se haverá brinde ou cupom real antes de publicar",
      helperNote: "Fluxo demonstrativo para o cliente visualizar a experiência de pedido.",
      ctaLabel: "Simular adição ao carrinho",
    },
    cart: {
      title: "CARRINHO (DEMONSTRAÇÃO)",
      upsellTitle: "Incluir borda recheada ou bebida?",
      upsellSubtitle: "Sugestão demonstrativa para aumentar o ticket médio.",
      ctaLabel: "Avançar na demonstração",
    },
    checkout: {
      eyebrow: "ENTREGA E PAGAMENTO • SIMULADO",
      title: "RESUMO DO PEDIDO",
      modeOptions: ["Entrega", "Retirada"],
      addressPlaceholder: `Endereço de exemplo em ${input.city}`,
      days: [
        { weekday: "Hoje", day: "Agora" },
        { weekday: "Sex", day: "18" },
        { weekday: "Sáb", day: "19" },
        { weekday: "Dom", day: "20" },
      ],
      timeSlots: ["Agora", "19:00", "19:30", "20:00", "20:30", "21:00"],
      paymentMethods: [
        { name: "Pix", detail: "Confirmação rápida (fluxo demonstrativo)." },
        { name: "Cartão na entrega", detail: "Crédito ou débito na maquininha." },
        { name: "Dinheiro", detail: "Informe se precisa de troco." },
      ],
      feeLabel: "Taxa de entrega (exemplo)",
      feeValue: 7.0,
      ctaLabel: "Simular confirmação",
    },
    tracking: {
      orderCode: "EXEMPLO #1042",
      etaTitle: "PREVISÃO ILUSTRATIVA",
      etaValue: input.template.etaBadge,
      statusHeadline: "Exemplo de acompanhamento em tempo real",
      steps: [
        { title: "Pedido recebido", subtitle: "Exemplo ilustrativo de confirmação.", state: "done" },
        { title: "No forno", subtitle: "Simulação de preparo na cozinha.", state: "current" },
        { title: "Saiu para entrega", subtitle: "Aviso automático ilustrativo.", state: "pending" },
        { title: "Entregue", subtitle: "Conclusão do fluxo demonstrativo.", state: "pending" },
      ],
      contactTitle: "Falar no WhatsApp real",
      contactSubtitle: `Abre conversa real com ${input.name}`,
    },
    ownerPanel: {
      eyebrow: "PAINEL DA PIZZARIA • DADOS FICTÍCIOS",
      title: "COZINHA & ENTREGAS",
      metrics: [
        { label: "Novos", count: 2 },
        { label: "No forno", count: 3 },
        { label: "Prontos", count: 1 },
      ],
      orders: [
        {
          code: "EXEMPLO #1042",
          customerName: "Cliente Exemplo (Ilustrativo)",
          addressLine: `Bairro Centro • ${input.city}`,
          tag: "ENTREGA",
          timeInfo: "Horário ilustrativo 19h40",
          summary: "1x Pizza Grande 2 Sabores + Refri 2L",
          items: [
            { qty: "1/2", name: "Calabresa Artesanal" },
            { qty: "1/2", name: "Frango com Catupiry" },
            { qty: "1x", name: "Refrigerante 2L" },
          ],
          note: "Observação fictícia de demonstração: sem cebola na metade frango.",
          totalLabel: "R$ 79,90",
          primaryAction: "Simular início de preparo",
        },
      ],
    },
    meta: {
      catalogTemplateId: input.template.id,
      nicheKey: "pizzaria",
      layoutVariant: input.template.layoutVariant,
      businessHours: input.template.businessHours,
      isExampleContent: true,
      reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST },
      demoNotice:
        "Prévia demonstrativa: itens, preços, prazos e painel de pedidos são exemplos até revisão humana. Apenas o botão de WhatsApp abre contato real.",
    },
  };
}

function buildBarbeariaBlueprint(input: {
  name: string;
  niche: string;
  city: string;
  phone: string;
  template: OfferCatalogTemplate;
  theme: { mode: SketchThemeMode; primaryColor: string; secondaryColor: string };
  tagline?: string;
}): SketchBlueprint {
  const isClean = input.template.layoutVariant === "barbearia_agenda";
  const isStudio = input.template.layoutVariant === "barbearia_studio";

  return {
    businessName: input.name,
    niche: input.niche || input.template.nicheLabel,
    city: input.city,
    neighborhood: "Unidade Principal",
    phone: input.phone,
    statusLabel: input.template.statusLabel,
    etaBadge: input.template.etaBadge,
    demandType: "AGENDAMENTO",
    theme: input.theme,
    units: ["Unidade Centro", "Atendimento com hora marcada"],
    hero: {
      badge: isClean
        ? "RESERVA RÁPIDA • EXEMPLO"
        : isStudio
          ? "STUDIO & VISAGISMO • EXEMPLO"
          : "CLUBE & AGENDA ONLINE • EXEMPLO",
      headline: isClean ? "AGENDE EM" : isStudio ? "ESTILO E" : "CORTE, BARBA",
      highlight: isClean ? "30 SEGUNDOS" : isStudio ? "PRECISÃO" : "& RESENHA",
      subtitle:
        input.tagline?.trim() ||
        `Demonstração de agendamento para ${input.name} com tabela de serviços, duração e confirmação pelo WhatsApp.`,
      ctaLabel: isClean ? "Escolher horário" : "Ver serviços",
    },
    categories: ["Cortes", "Barba", "Combos", "Clube Mensal"],
    catalogSectionEyebrow: "SERVIÇOS DE EXEMPLO (REVISAR VALORES)",
    catalogItems: [
      {
        id: "bb-1",
        category: "Cortes",
        name: "Corte Degradê / Social",
        description: "Acabamento na navalha, lavagem e finalização com pomada modeladora.",
        priceLabel: "R$ 45,00",
        priceValue: 45.0,
        badge: "MAIS AGENDADO",
        durationLabel: "35 min",
        actionLabel: "+ Agendar",
        isExample: true,
        variations: [
          { id: "v-corte-padrao", name: "Corte completo (35 min)", priceDelta: 0, priceLabel: "R$ 45,00" },
          { id: "v-corte-sobr", name: "Corte + Sobrancelha (45 min)", priceDelta: 12, priceLabel: "R$ 57,00" },
        ],
      },
      {
        id: "bb-2",
        category: "Barba",
        name: "Barba Terapia com Toalha Quente",
        description: "Modelagem com navalha, vapor/toalha quente e óleo hidratante pós-barba.",
        priceLabel: "R$ 35,00",
        priceValue: 35.0,
        durationLabel: "25 min",
        actionLabel: "+ Agendar",
        isExample: true,
        variations: [
          { id: "v-barba-express", name: "Barba alinhamento (20 min)", priceDelta: -5, priceLabel: "R$ 30,00" },
          { id: "v-barba-terapia", name: "Barba terapia completa (30 min)", priceDelta: 0, priceLabel: "R$ 35,00" },
        ],
      },
      {
        id: "bb-3",
        category: "Combos",
        name: "Combo Corte + Barba + Acabamento",
        description: "Atendimento completo em um único horário com valor promocional de exemplo.",
        priceLabel: "R$ 72,00",
        priceValue: 72.0,
        badge: "COMBO VIP",
        durationLabel: "60 min",
        actionLabel: "+ Reservar",
        isExample: true,
        variations: [
          { id: "v-vip-padrao", name: "Corte + Barba (60 min)", priceDelta: 0, priceLabel: "R$ 72,00" },
          { id: "v-vip-total", name: "Corte + Barba + Sobrancelha + Hidratação", priceDelta: 18, priceLabel: "R$ 90,00" },
        ],
      },
      {
        id: "bb-4",
        category: "Clube Mensal",
        name: "Assinatura Clube Mensal (Cortes Ilimitados)",
        description: "Plano recorrente de exemplo — confirme regras e preço real com o dono.",
        priceLabel: "R$ 139,90/mês",
        priceValue: 139.9,
        badge: "RECORRÊNCIA",
        durationLabel: "Mensal",
        actionLabel: "+ Detalhes",
        isExample: true,
      },
    ],
    builder: {
      eyebrow: "MONTE SEU ATENDIMENTO • SIMULAÇÃO",
      title: "Personalize sua Reserva",
      subtitle: "Selecione os serviços desejados para estimar duração e valor.",
      summaryPriceLabel: "R$ 72,00",
      summaryPriceValue: 72.0,
      targetTotal: 0,
      unitLabel: "serv.",
      options: [
        { name: "Corte Degradê / Social", detail: "Duração média 35 min", defaultQty: 1, step: 1 },
        { name: "Barba Terapia", detail: "Toalha quente (+25 min)", defaultQty: 1, step: 1 },
        { name: "Sobrancelha na navalha", detail: "Acabamento rápido (+10 min)", defaultQty: 0, step: 1 },
      ],
      bonusItem: "Lembrete ilustrativo no WhatsApp antes do horário",
      helperNote: "Fluxo demonstrativo — não grava agenda real ainda.",
      ctaLabel: "Escolher data e horário",
    },
    cart: {
      title: "RESUMO DA RESERVA (DEMO)",
      upsellTitle: "Deseja incluir sobrancelha ou acabamento?",
      upsellSubtitle: "Exemplo de adicional rápido no mesmo horário.",
      ctaLabel: "Ir para horários",
    },
    checkout: {
      eyebrow: "DATA E HORÁRIO • SIMULAÇÃO",
      title: "RESERVAR HORÁRIO",
      modeOptions: ["Na barbearia", "Atendimento VIP"],
      addressPlaceholder: `Endereço da unidade em ${input.city}`,
      days: [
        { weekday: "Qui", day: "17" },
        { weekday: "Sex", day: "18" },
        { weekday: "Sáb", day: "19" },
        { weekday: "Ter", day: "22" },
      ],
      timeSlots: ["09:30", "11:00", "14:30", "16:00", "17:30", "19:00"],
      paymentMethods: [
        { name: "Pagar na barbearia", detail: "Pix, cartão ou dinheiro após o atendimento." },
        { name: "Pix antecipado", detail: "Opcional conforme regra da barbearia." },
      ],
      feeLabel: "Taxa de reserva",
      feeValue: 0,
      ctaLabel: "Simular agendamento",
    },
    tracking: {
      orderCode: "EXEMPLO #408",
      etaTitle: "HORÁRIO ILUSTRATIVO",
      etaValue: "Sáb, 16h00",
      statusHeadline: "Exemplo de reserva confirmada!",
      steps: [
        { title: "Solicitação registrada", subtitle: "Simulação de envio de horário.", state: "done" },
        { title: "Barbeiro alocado", subtitle: "Confirmação ilustrativa na agenda.", state: "current" },
        { title: "Lembrete WhatsApp", subtitle: "Exemplo de aviso automático.", state: "pending" },
        { title: "Atendimento concluído", subtitle: "Fim do fluxo demonstrativo.", state: "pending" },
      ],
      contactTitle: "Falar no WhatsApp real",
      contactSubtitle: `Abre conversa real com ${input.name}`,
    },
    ownerPanel: {
      eyebrow: "PAINEL DA BARBEARIA • DADOS FICTÍCIOS",
      title: "AGENDA DO DIA",
      metrics: [
        { label: "Aguardando", count: 2 },
        { label: "Confirmados", count: 7 },
        { label: "Concluídos", count: 5 },
      ],
      orders: [
        {
          code: "EXEMPLO #408",
          customerName: "Cliente Exemplo (Ilustrativo)",
          addressLine: `Unidade Centro • ${input.city}`,
          tag: "CONFIRMADO",
          timeInfo: "Horário ilustrativo 16h00",
          summary: "Combo Corte + Barba",
          items: [
            { qty: "1x", name: "Corte Degradê (35 min)" },
            { qty: "1x", name: "Barba Terapia (25 min)" },
          ],
          note: "Exemplo ilustrativo: prefere atendimento com barbeiro principal.",
          totalLabel: "R$ 72,00",
          primaryAction: "Simular check-in",
        },
      ],
    },
    meta: {
      catalogTemplateId: input.template.id,
      nicheKey: "barbearia",
      layoutVariant: input.template.layoutVariant,
      businessHours: input.template.businessHours,
      isExampleContent: true,
      reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST },
      demoNotice:
        "Prévia demonstrativa: serviços, preços, horários e agenda são exemplos até revisão humana. Apenas o botão de WhatsApp abre contato real.",
    },
  };
}

export function buildPresetSketchBlueprint(input: {
  businessName: string;
  niche: string;
  city: string;
  phone: string;
  demandType: SketchDemandType;
  themeMode: SketchThemeMode;
  primaryColor: string;
  secondaryColor: string;
  tagline?: string;
  featuredProducts?: string;
  mainOffer?: string;
  tone?: SketchTone;
  selectedFeatures?: string[];
  catalogTemplateId?: string;
  layoutVariant?: SketchLayoutVariant;
  businessHours?: string;
}): SketchBlueprint {
  const name = input.businessName.trim() || "Sua Empresa";
  const city = input.city.trim() || "Americana - SP";
  const niche = input.niche.trim() || "Negócio Local";
  const phone = input.phone.trim() || "19991234500";
  const primaryColor = /^#[0-9A-Fa-f]{6}$/.test(input.primaryColor)
    ? input.primaryColor
    : "#FACC15";
  const secondaryColor = /^#[0-9A-Fa-f]{6}$/.test(input.secondaryColor)
    ? input.secondaryColor
    : "#DC2626";

  const theme = {
    mode: input.themeMode,
    primaryColor,
    secondaryColor,
  };

  const matchedTemplate =
    findOfferCatalogTemplate(input.catalogTemplateId) ??
    inferCatalogTemplateFromNiche(niche, input.demandType);

  const customProducts = (input.featuredProducts || "")
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 6);

  const customOffer = input.mainOffer?.trim() || "";
  const heroSubtitleCustom = customOffer || input.tagline?.trim() || "";

  const applyCustomProducts = (bp: SketchBlueprint): SketchBlueprint => {
    const resolvedMeta: SketchBlueprintMeta = {
      ...bp.meta,
      catalogTemplateId: input.catalogTemplateId || bp.meta?.catalogTemplateId || matchedTemplate.id,
      layoutVariant: input.layoutVariant || bp.meta?.layoutVariant || matchedTemplate.layoutVariant,
      nicheKey: bp.meta?.nicheKey || matchedTemplate.nicheKey,
      businessHours: input.businessHours || bp.meta?.businessHours || matchedTemplate.businessHours,
      reviewChecklist: bp.meta?.reviewChecklist || { ...DEFAULT_REVIEW_CHECKLIST },
    };

    if (customProducts.length === 0 && !customOffer) {
      return { ...bp, meta: resolvedMeta };
    }

    const updatedCatalog: SketchCatalogItem[] =
      customProducts.length > 0
        ? customProducts.map((prod, idx) => ({
            id: `custom-${idx + 1}`,
            category:
              bp.categories[Math.min(idx, bp.categories.length - 1)] || bp.categories[0],
            name: prod,
            description:
              idx === 0 && customOffer
                ? customOffer
                : `${prod} oferecido pela ${bp.businessName}.`,
            priceLabel: bp.catalogItems[idx]?.priceLabel || "Sob consulta",
            priceValue: bp.catalogItems[idx]?.priceValue || 89.9,
            badge: idx === 0 ? "DESTAQUE" : undefined,
            actionLabel: bp.catalogItems[0]?.actionLabel || "+ Escolher",
            variations: bp.catalogItems[idx]?.variations,
            isExample: false,
          }))
        : bp.catalogItems;

    const updatedOptions =
      customProducts.length > 0
        ? customProducts.map((prod, idx) => ({
            name: prod,
            detail: idx === 0 ? "Mais procurado pelos clientes" : "Opção disponível",
            defaultQty:
              bp.builder.options[idx]?.defaultQty ??
              (bp.demandType === "DELIVERY" ? 1 : 1),
            step: 1,
          }))
        : bp.builder.options;

    return {
      ...bp,
      hero: {
        ...bp.hero,
        subtitle: heroSubtitleCustom || bp.hero.subtitle,
      },
      catalogItems: updatedCatalog,
      builder: {
        ...bp.builder,
        options: updatedOptions,
      },
      meta: {
        ...resolvedMeta,
        isExampleContent: customProducts.length === 0,
      },
    };
  };

  // Modelos dedicados para Pizzaria e Barbearia
  if (
    matchedTemplate.nicheKey === "pizzaria" &&
    (input.catalogTemplateId?.startsWith("pizzaria-") ||
      /pizza|pizzaria|forneria|esfiha/i.test(niche))
  ) {
    return applyCustomProducts(
      buildPizzariaBlueprint({
        name,
        niche,
        city,
        phone,
        template: matchedTemplate,
        theme,
        tagline: input.tagline,
      })
    );
  }

  if (
    matchedTemplate.nicheKey === "barbearia" &&
    (input.catalogTemplateId?.startsWith("barbearia-") ||
      /barbear|barber/i.test(niche))
  ) {
    return applyCustomProducts(
      buildBarbeariaBlueprint({
        name,
        niche,
        city,
        phone,
        template: matchedTemplate,
        theme,
        tagline: input.tagline,
      })
    );
  }

  if (input.demandType === "DELIVERY") {
    return applyCustomProducts({
      businessName: name,
      niche,
      city,
      neighborhood: "Centro",
      phone,
      statusLabel: "ABERTO",
      etaBadge: "25 a 45 min",
      demandType: "DELIVERY",
      theme,
      units: ["Unidade Centro", "Delivery Express"],
      hero: {
        badge: "ENTREGA E RETIRADA • EXEMPLO",
        headline: "MONTE SEU",
        highlight: "COMBO!",
        subtitle:
          input.tagline?.trim() ||
          `Cardápio online demonstrativo da ${name} com pedido rápido e contato direto no WhatsApp.`,
        ctaLabel: "Ver cardápio",
      },
      categories: ["Destaques", "Combos", "Porções", "Bebidas"],
      catalogSectionEyebrow: "CARDÁPIO DE EXEMPLO",
      catalogItems: [
        {
          id: "c1",
          category: "Destaques",
          name: "Combo Família Completo",
          description: "Seleção especial da casa com acompanhamentos e molhos artesanais.",
          priceLabel: "R$ 89,90",
          priceValue: 89.9,
          badge: "DESTAQUE",
          actionLabel: "+ Montar",
          isExample: true,
          variations: [
            { id: "v-d1", name: "Para 2 pessoas", priceDelta: -25, priceLabel: "R$ 64,90" },
            { id: "v-d2", name: "Família (4 pessoas)", priceDelta: 0, priceLabel: "R$ 89,90" },
          ],
        },
        {
          id: "c2",
          category: "Combos",
          name: "Kit Festa 50 Unidades",
          description: "Escolha seus sabores favoritos e agende a retirada ou entrega.",
          priceLabel: "R$ 54,90",
          priceValue: 54.9,
          actionLabel: "+ Montar",
          isExample: true,
        },
        {
          id: "c3",
          category: "Porções",
          name: "Porção Especial da Casa",
          description: "Preparada na hora com ingredientes selecionados.",
          priceLabel: "R$ 34,90",
          priceValue: 34.9,
          actionLabel: "+ Escolher",
          isExample: true,
        },
        {
          id: "c4",
          category: "Bebidas",
          name: "Refrigerante 2 Litros",
          description: "Bem gelado para acompanhar seu pedido.",
          priceLabel: "R$ 12,00",
          priceValue: 12.0,
          actionLabel: "+ Escolher",
          isExample: true,
        },
      ],
      builder: {
        eyebrow: "MONTE SEU PEDIDO • SIMULAÇÃO",
        title: "Personalize seu Combo",
        subtitle: "Escolha as quantidades de cada sabor. Exemplo de 50 unidades.",
        summaryPriceLabel: "R$ 89,90",
        summaryPriceValue: 89.9,
        targetTotal: 50,
        unitLabel: "un.",
        options: [
          { name: "Sabor Clássico da Casa", detail: "Mais pedido pelos clientes", defaultQty: 20, step: 5 },
          { name: "Especial Quatro Queijos", detail: "Cremoso e bem recheado", defaultQty: 15, step: 5 },
          { name: "Carne Temperada", detail: "Receita artesanal", defaultQty: 10, step: 5 },
          { name: "Opção Doce / Sobremesa", detail: "Finalização crocante", defaultQty: 5, step: 5 },
        ],
        bonusItem: "Revise se há brinde real antes de publicar",
        helperNote: "Fluxo demonstrativo para visualização do cliente.",
        ctaLabel: "Simular adição ao carrinho",
      },
      cart: {
        title: "CARRINHO (DEMONSTRAÇÃO)",
        upsellTitle: "Quer incluir uma bebida ou sobremesa?",
        upsellSubtitle: "Confira os adicionais ilustrativos disponíveis.",
        ctaLabel: "Avançar na demonstração",
      },
      checkout: {
        eyebrow: "ENTREGA E PAGAMENTO • SIMULADO",
        title: "FINALIZAR PEDIDO",
        modeOptions: ["Entrega", "Retirada"],
        addressPlaceholder: `Endereço de exemplo - ${city}`,
        days: [
          { weekday: "Qui", day: "17" },
          { weekday: "Sex", day: "18" },
          { weekday: "Sáb", day: "19" },
          { weekday: "Dom", day: "20" },
        ],
        timeSlots: ["Agora", "18:30", "19:00", "19:30", "20:00", "20:30"],
        paymentMethods: [
          { name: "Pix", detail: "Confirmação rápida (fluxo demonstrativo)." },
          { name: "Cartão na entrega", detail: "Crédito, débito ou vale-refeição na maquininha." },
          { name: "Dinheiro", detail: "Informe se precisa de troco." },
        ],
        feeLabel: "Entrega (exemplo)",
        feeValue: 6.0,
        ctaLabel: "Simular confirmação",
      },
      tracking: {
        orderCode: "EXEMPLO #1042",
        etaTitle: "PREVISÃO ILUSTRATIVA",
        etaValue: "19h30",
        statusHeadline: "Exemplo de acompanhamento em preparo",
        steps: [
          { title: "Pedido confirmado", subtitle: "Exemplo ilustrativo de recebimento.", state: "done" },
          { title: "Em preparo", subtitle: "Simulação da cozinha montando os itens.", state: "current" },
          { title: "Saiu para entrega", subtitle: "Aviso ilustrativo de envio.", state: "pending" },
          { title: "Pedido entregue", subtitle: "Fim do fluxo demonstrativo.", state: "pending" },
        ],
        contactTitle: "Falar no WhatsApp real",
        contactSubtitle: `WhatsApp direto da ${name}`,
      },
      ownerPanel: {
        eyebrow: "PAINEL DA LOJA • DADOS FICTÍCIOS",
        title: "GESTÃO DE PEDIDOS",
        metrics: [
          { label: "Novos", count: 2 },
          { label: "Em preparo", count: 3 },
          { label: "Prontos", count: 1 },
        ],
        orders: [
          {
            code: "EXEMPLO #1042",
            customerName: "Cliente Exemplo (Ilustrativo)",
            addressLine: `Centro, ${city}`,
            tag: "ENTREGA",
            timeInfo: "Horário ilustrativo 19h30",
            summary: "1x Combo Família Completo",
            items: [
              { qty: "20x", name: "Sabor Clássico da Casa" },
              { qty: "15x", name: "Especial Quatro Queijos" },
              { qty: "10x", name: "Carne Temperada" },
              { qty: "5x", name: "Opção Doce" },
            ],
            note: "Observação fictícia de demonstração.",
            totalLabel: "R$ 95,90",
            primaryAction: "Simular início de preparo",
          },
        ],
      },
      meta: {
        catalogTemplateId: "restaurante-delivery-classico",
        nicheKey: "restaurante",
        layoutVariant: "padrao_delivery",
        businessHours: "Ter a Dom • 11h00 às 22h30",
        isExampleContent: true,
        reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST },
      },
    });
  }

  if (input.demandType === "AGENDAMENTO") {
    return applyCustomProducts({
      businessName: name,
      niche,
      city,
      neighborhood: "Unidade Principal",
      phone,
      statusLabel: "AGENDA ABERTA",
      etaBadge: "Horários hoje",
      demandType: "AGENDAMENTO",
      theme,
      units: ["Unidade Centro", "Atendimento com hora"],
      hero: {
        badge: "AGENDAMENTO ONLINE • EXEMPLO",
        headline: "RESERVE SEU",
        highlight: "HORÁRIO",
        subtitle:
          input.tagline?.trim() ||
          `Escolha o serviço, o dia e o horário na ${name} sem esperar resposta.`,
        ctaLabel: "Ver serviços",
      },
      categories: ["Mais pedidos", "Pacotes", "Avaliação", "Especiais"],
      catalogSectionEyebrow: "SERVIÇOS DE EXEMPLO",
      catalogItems: [
        {
          id: "s1",
          category: "Mais pedidos",
          name: "Atendimento Completo Premium",
          description: "Sessão completa com avaliação detalhada e acompanhamento.",
          priceLabel: "R$ 140,00",
          priceValue: 140,
          badge: "DESTAQUE",
          durationLabel: "45 min",
          actionLabel: "+ Agendar",
          isExample: true,
        },
        {
          id: "s2",
          category: "Pacotes",
          name: "Pacote Mensal (4 Sessões)",
          description: "Condição especial ilustrativa para recorrência na agenda.",
          priceLabel: "R$ 420,00",
          priceValue: 420,
          durationLabel: "4 sessões",
          actionLabel: "+ Escolher",
          isExample: true,
        },
        {
          id: "s3",
          category: "Avaliação",
          name: "Avaliação Personalizada",
          description: "Diagnóstico completo para definir o melhor plano.",
          priceLabel: "R$ 70,00",
          priceValue: 70,
          durationLabel: "30 min",
          actionLabel: "+ Escolher",
          isExample: true,
        },
      ],
      builder: {
        eyebrow: "PERSONALIZE SEU ATENDIMENTO • SIMULAÇÃO",
        title: "Monte seu Pacote",
        subtitle: "Adicione serviços complementares para otimizar sua visita.",
        summaryPriceLabel: "R$ 140,00",
        summaryPriceValue: 140,
        targetTotal: 0,
        unitLabel: "serv.",
        options: [
          { name: "Atendimento Principal", detail: "Duração média 45 min", defaultQty: 1, step: 1 },
          { name: "Procedimento Complementar", detail: "Acabamento especial (+20 min)", defaultQty: 1, step: 1 },
          { name: "Retorno Programado", detail: "Revisão em 15 dias", defaultQty: 0, step: 1 },
        ],
        bonusItem: "Lembrete ilustrativo no WhatsApp antes do atendimento",
        ctaLabel: "Escolher data e horário",
      },
      cart: {
        title: "RESUMO DA RESERVA (DEMO)",
        upsellTitle: "Deseja incluir algum adicional?",
        upsellSubtitle: "Exemplo de adicional no mesmo horário.",
        ctaLabel: "Ir para agenda",
      },
      checkout: {
        eyebrow: "DATA E HORÁRIO • SIMULADO",
        title: "CONFIRMAR AGENDAMENTO",
        modeOptions: ["Na unidade", "Domicílio / Online"],
        addressPlaceholder: `Unidade Centro - ${city}`,
        days: [
          { weekday: "Qui", day: "17" },
          { weekday: "Sex", day: "18" },
          { weekday: "Sáb", day: "19" },
          { weekday: "Seg", day: "21" },
        ],
        timeSlots: ["09:00", "10:30", "14:00", "15:30", "17:00", "18:30"],
        paymentMethods: [
          { name: "Pagar no local", detail: "Pix, cartão ou dinheiro após o atendimento." },
          { name: "Pix antecipado", detail: "Opcional conforme política da unidade." },
        ],
        feeLabel: "Taxa de reserva",
        feeValue: 0,
        ctaLabel: "Simular agendamento",
      },
      tracking: {
        orderCode: "EXEMPLO #408",
        etaTitle: "HORÁRIO ILUSTRATIVO",
        etaValue: "Sáb, 15h30",
        statusHeadline: "Exemplo de reserva confirmada!",
        steps: [
          { title: "Solicitação recebida", subtitle: "Simulação de registro na agenda.", state: "done" },
          { title: "Horário confirmado", subtitle: "Exemplo de alocação.", state: "current" },
          { title: "Lembrete no WhatsApp", subtitle: "Aviso ilustrativo.", state: "pending" },
          { title: "Atendimento concluído", subtitle: "Fim do fluxo demonstrativo.", state: "pending" },
        ],
        contactTitle: "Falar no WhatsApp real",
        contactSubtitle: `Tirar dúvidas ou reagendar na ${name}`,
      },
      ownerPanel: {
        eyebrow: "PAINEL DA RECEPÇÃO • DADOS FICTÍCIOS",
        title: "AGENDA DE HOJE",
        metrics: [
          { label: "Pendentes", count: 2 },
          { label: "Confirmados", count: 6 },
          { label: "Concluídos", count: 4 },
        ],
        orders: [
          {
            code: "EXEMPLO #408",
            customerName: "Cliente Exemplo (Ilustrativo)",
            addressLine: `Atendimento presencial • ${city}`,
            tag: "CONFIRMADO",
            timeInfo: "Horário ilustrativo 15h30",
            summary: "Atendimento Completo Premium",
            items: [
              { qty: "1x", name: "Atendimento Principal (45 min)" },
              { qty: "1x", name: "Procedimento Complementar" },
            ],
            note: "Observação fictícia de demonstração.",
            totalLabel: "R$ 140,00",
            primaryAction: "Simular check-in",
          },
        ],
      },
      meta: {
        catalogTemplateId: "clinica-agenda-clean",
        nicheKey: "clinica",
        layoutVariant: "padrao_agendamento",
        businessHours: "Seg a Sex • 08h00 às 19h00 | Sáb • 08h00 às 13h00",
        isExampleContent: true,
        reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST },
      },
    });
  }

  const isInst = input.demandType === "INSTITUCIONAL";
  return applyCustomProducts({
    businessName: name,
    niche,
    city,
    neighborhood: "Atendimento Regional",
    phone,
    statusLabel: "ORÇAMENTO ONLINE",
    etaBadge: "Resposta rápida",
    demandType: input.demandType,
    theme,
    hero: {
      badge: isInst ? "SOLUÇÃO PROFISSIONAL • EXEMPLO" : "ORÇAMENTO RÁPIDO • EXEMPLO",
      headline: isInst ? "QUALIDADE E" : "MONTE SEU",
      highlight: isInst ? "CONFIANÇA" : "ORÇAMENTO",
      subtitle:
        input.tagline?.trim() ||
        `Atendimento especializado da ${name} em ${city} com resposta direta no WhatsApp.`,
      ctaLabel: isInst ? "Conhecer serviços" : "Montar orçamento",
    },
    categories: ["Destaques", "Manutenção", "Projetos", "Planos"],
    catalogSectionEyebrow: isInst ? "SOLUÇÕES DE EXEMPLO" : "CATÁLOGO DE EXEMPLO",
    catalogItems: [
      {
        id: "o1",
        category: "Destaques",
        name: "Visita Técnica & Diagnóstico",
        description: "Avaliação no local com laudo claro e orçamento transparente.",
        priceLabel: "Sob consulta",
        priceValue: 180,
        badge: "MAIS PEDIDO",
        actionLabel: "+ Solicitar",
        isExample: true,
      },
      {
        id: "o2",
        category: "Manutenção",
        name: "Serviço Completo Especializado",
        description: "Execução com materiais selecionados e condições claras.",
        priceLabel: "A partir de R$ 290",
        priceValue: 290,
        actionLabel: "+ Escolher",
        isExample: true,
      },
      {
        id: "o3",
        category: "Projetos",
        name: "Projeto Sob Medida",
        description: "Planejamento personalizado para residências e empresas.",
        priceLabel: "A partir de R$ 650",
        priceValue: 650,
        actionLabel: "+ Escolher",
        isExample: true,
      },
    ],
    builder: {
      eyebrow: "ESCOPO DO SERVIÇO • SIMULAÇÃO",
      title: "Itens do Orçamento",
      subtitle: "Selecione os serviços necessários para simular uma solicitação.",
      summaryPriceLabel: "A partir de R$ 290",
      summaryPriceValue: 290,
      targetTotal: 0,
      unitLabel: "itens",
      options: [
        { name: "Mão de obra especializada", detail: "Equipe técnica própria", defaultQty: 1, step: 1 },
        { name: "Revisão preventiva", detail: "Checklist completo", defaultQty: 1, step: 1 },
        { name: "Atendimento prioritário", detail: "Conforme disponibilidade", defaultQty: 0, step: 1 },
      ],
      bonusItem: "Confirme prazo de garantia real antes de publicar",
      ctaLabel: "Avançar na demonstração",
    },
    cart: {
      title: "ITENS DO ORÇAMENTO (DEMO)",
      upsellTitle: "Precisa incluir atendimento em outro endereço?",
      upsellSubtitle: "Exemplo de condição para empresas e condomínios.",
      ctaLabel: "Continuar demonstração",
    },
    checkout: {
      eyebrow: "AGENDAR VISITA OU CONTATO • SIMULADO",
      title: "ENVIAR SOLICITAÇÃO",
      modeOptions: ["Visita no local", "Orçamento WhatsApp"],
      addressPlaceholder: `Endereço ou bairro em ${city}`,
      days: [
        { weekday: "Qui", day: "17" },
        { weekday: "Sex", day: "18" },
        { weekday: "Sáb", day: "19" },
        { weekday: "Seg", day: "21" },
      ],
      timeSlots: ["Manhã (08h-12h)", "Tarde (13h-17h)", "Horário comercial"],
      paymentMethods: [
        { name: "Pix", detail: "Condição à vista conforme combinado." },
        { name: "Cartão", detail: "Parcelamento facilitado na conclusão." },
        { name: "Boleto / NF empresa", detail: "Faturamento para CNPJ." },
      ],
      feeLabel: "Deslocamento",
      feeValue: 0,
      ctaLabel: "Simular solicitação",
    },
    tracking: {
      orderCode: "EXEMPLO #219",
      etaTitle: "RETORNO ILUSTRATIVO",
      etaValue: "Em até 15 min",
      statusHeadline: "Exemplo de orçamento em análise",
      steps: [
        { title: "Solicitação enviada", subtitle: "Simulação de envio dos detalhes.", state: "done" },
        { title: "Análise técnica", subtitle: "Exemplo de etapa interna.", state: "current" },
        { title: "Proposta no WhatsApp", subtitle: "Envio ilustrativo de valor e prazo.", state: "pending" },
        { title: "Execução concluída", subtitle: "Fim do fluxo demonstrativo.", state: "pending" },
      ],
      contactTitle: "Falar no WhatsApp real",
      contactSubtitle: `Atendimento comercial ${name}`,
    },
    ownerPanel: {
      eyebrow: "PAINEL COMERCIAL • DADOS FICTÍCIOS",
      title: "ORÇAMENTOS & OS",
      metrics: [
        { label: "Novos", count: 3 },
        { label: "Em execução", count: 2 },
        { label: "Finalizados", count: 5 },
      ],
      orders: [
        {
          code: "EXEMPLO #219",
          customerName: "Cliente Exemplo (Ilustrativo)",
          addressLine: `Bairro Centro • ${city}`,
          tag: "ORÇAMENTO",
          timeInfo: "Horário ilustrativo",
          summary: "Serviço Completo Especializado",
          items: [
            { qty: "1x", name: "Mão de obra especializada" },
            { qty: "1x", name: "Revisão preventiva" },
          ],
          note: "Observação fictícia de demonstração.",
          totalLabel: "R$ 290,00",
          primaryAction: "Simular envio de proposta",
        },
      ],
    },
    meta: {
      catalogTemplateId: isInst ? "institucional-conversao" : "servicos-orcamento-rapido",
      nicheKey: isInst ? "institucional" : "servicos",
      layoutVariant: isInst ? "padrao_institucional" : "padrao_catalogo",
      businessHours: "Seg a Sáb • 08h00 às 18h30",
      isExampleContent: true,
      reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST },
    },
  });
}

/**
 * Troca de modelo/composição preservando 100% do conteúdo já editado pelo usuário
 * (categorias, itens, fotos, descrições, preços, variações, textos e contatos).
 * Apenas quando `replaceContent: true` substitui os itens pelos exemplos do modelo escolhido.
 */
export function switchBlueprintTemplate(
  current: SketchBlueprint,
  templateId: string,
  options?: { replaceContent?: boolean }
): SketchBlueprint {
  const target = findOfferCatalogTemplate(templateId);
  if (!target) return current;

  if (options?.replaceContent) {
    const fresh = buildPresetSketchBlueprint({
      businessName: current.businessName,
      niche: current.niche || target.nicheLabel,
      city: current.city,
      phone: current.phone,
      demandType: target.demandType,
      themeMode: target.theme.mode,
      primaryColor: target.theme.primaryColor,
      secondaryColor: target.theme.secondaryColor,
      catalogTemplateId: target.id,
      layoutVariant: target.layoutVariant,
      businessHours: current.meta?.businessHours || target.businessHours,
    });
    return {
      ...fresh,
      neighborhood: current.neighborhood || fresh.neighborhood,
      meta: {
        ...fresh.meta,
        reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST },
      },
    };
  }

  return {
    ...current,
    demandType: target.demandType,
    theme: {
      mode: target.theme.mode,
      primaryColor: target.theme.primaryColor,
      secondaryColor: target.theme.secondaryColor,
    },
    meta: {
      ...current.meta,
      catalogTemplateId: target.id,
      nicheKey: target.nicheKey,
      layoutVariant: target.layoutVariant,
      businessHours: current.meta?.businessHours || target.businessHours,
      reviewChecklist: current.meta?.reviewChecklist || { ...DEFAULT_REVIEW_CHECKLIST },
    },
  };
}

export function parseSketchBlueprint(raw: string | null | undefined): SketchBlueprint | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SketchBlueprint;
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.businessName === "string" &&
      Array.isArray(parsed.catalogItems) &&
      parsed.builder &&
      parsed.checkout &&
      parsed.tracking &&
      parsed.ownerPanel
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
