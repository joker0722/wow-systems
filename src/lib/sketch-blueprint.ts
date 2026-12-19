export type SketchDemandType =
  | "DELIVERY"
  | "AGENDAMENTO"
  | "CATALOGO_ORCAMENTO"
  | "INSTITUCIONAL";

export type SketchThemeMode = "warm" | "clean" | "dark";

export type SketchCatalogItem = {
  id: string;
  category: string;
  name: string;
  description: string;
  priceLabel: string;
  priceValue: number;
  badge?: string;
  actionLabel: string;
};

export type SketchBuilderOption = {
  name: string;
  detail: string;
  defaultQty: number;
  step: number;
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
};

export const SKETCH_DEMAND_META: Record<
  SketchDemandType,
  { label: string; description: string }
> = {
  DELIVERY: {
    label: "Delivery & Cardápio Digital",
    description: "Cardápio, montagem de combos, carrinho, agendamento, rastreio e painel da cozinha.",
  },
  AGENDAMENTO: {
    label: "Agendamento & Serviços",
    description: "Vitrine de procedimentos/serviços, escolha de combo, data/horário, confirmação e agenda da loja.",
  },
  CATALOGO_ORCAMENTO: {
    label: "Catálogo & Orçamento Rápido",
    description: "Catálogo de serviços/produtos, montador de orçamento, envio no WhatsApp e painel de OS.",
  },
  INSTITUCIONAL: {
    label: "Site Comercial & Conversão",
    description: "Vitrine institucional, planos/pacotes, solicitação de contato, acompanhamento e painel de leads.",
  },
};

export const SKETCH_STYLE_PRESETS: Array<{
  id: string;
  label: string;
  mode: SketchThemeMode;
  primaryColor: string;
  secondaryColor: string;
}> = [
  {
    id: "vibrant-yellow",
    label: "Amarelo & Vermelho (Food / Varejo)",
    mode: "warm",
    primaryColor: "#FACC15",
    secondaryColor: "#DC2626",
  },
  {
    id: "clean-sky",
    label: "Azul Clean (Clínica / Saúde)",
    mode: "clean",
    primaryColor: "#0284C7",
    secondaryColor: "#0F172A",
  },
  {
    id: "emerald-fresh",
    label: "Esmeralda Clean (Serviços / Estética)",
    mode: "clean",
    primaryColor: "#10B981",
    secondaryColor: "#111827",
  },
  {
    id: "dark-gold",
    label: "Dark Ouro (Barbearia / Premium)",
    mode: "dark",
    primaryColor: "#F59E0B",
    secondaryColor: "#18181B",
  },
  {
    id: "dark-crimson",
    label: "Dark Carmesim (Automotivo / Tech)",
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
  POPULAR_VIBRANTE: { label: "Popular & Vibrante", hint: "Chamadas fortes, energia comercial e foco em pedido rápido" },
  MODERNO_CLEAN: { label: "Moderno & Clean", hint: "Clareza visual, confiança e leitura leve" },
  SOFISTICADO_PREMIUM: { label: "Sofisticado & Premium", hint: "Elegância, alto valor percebido e exclusividade" },
  DIRETO_PROMOCIONAL: { label: "Direto & Promocional", hint: "Preços em destaque, combos e urgência de conversão" },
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

  const customProducts = (input.featuredProducts || "")
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2)
    .slice(0, 4);

  const customOffer = input.mainOffer?.trim() || "";
  const heroSubtitleCustom = customOffer || input.tagline?.trim() || "";

  const applyCustomProducts = (bp: SketchBlueprint): SketchBlueprint => {
    if (customProducts.length === 0 && !customOffer) return bp;

    const updatedCatalog =
      customProducts.length > 0
        ? customProducts.map((prod, idx) => ({
            id: `custom-${idx + 1}`,
            category:
              bp.categories[Math.min(idx, bp.categories.length - 1)] || bp.categories[0],
            name: prod,
            description:
              idx === 0 && customOffer
                ? customOffer
                : `${prod} preparado sob medida pela ${bp.businessName}.`,
            priceLabel: bp.catalogItems[idx]?.priceLabel || "Sob consulta",
            priceValue: bp.catalogItems[idx]?.priceValue || 89.9,
            badge: idx === 0 ? "DESTAQUE" : undefined,
            actionLabel: bp.catalogItems[0]?.actionLabel || "+ Escolher",
          }))
        : bp.catalogItems;

    const updatedOptions =
      customProducts.length > 0
        ? customProducts.map((prod, idx) => ({
            name: prod,
            detail: idx === 0 ? "Mais procurado pelos clientes" : "Opção disponível",
            defaultQty:
              bp.builder.options[idx]?.defaultQty ??
              (bp.demandType === "DELIVERY" ? 10 : 1),
            step: bp.demandType === "DELIVERY" ? 5 : 1,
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
    };
  };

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
        badge: "ENTREGA E RETIRADA",
        headline: "MONTE SEU",
        highlight: "COMBO!",
        subtitle:
          input.tagline?.trim() ||
          `Cardápio online da ${name} com pedido rápido e acompanhamento ao vivo.`,
        ctaLabel: "Ver cardápio",
      },
      categories: ["Destaques", "Combos", "Porções", "Bebidas"],
      catalogSectionEyebrow: "CARDÁPIO ONLINE",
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
        },
        {
          id: "c2",
          category: "Combos",
          name: "Kit Festa 50 Unidades",
          description: "Escolha seus sabores favoritos e agende a retirada ou entrega.",
          priceLabel: "R$ 54,90",
          priceValue: 54.9,
          actionLabel: "+ Montar",
        },
        {
          id: "c3",
          category: "Porções",
          name: "Porção Especial da Casa",
          description: "Preparada na hora com ingredientes selecionados.",
          priceLabel: "R$ 34,90",
          priceValue: 34.9,
          actionLabel: "+ Escolher",
        },
        {
          id: "c4",
          category: "Bebidas",
          name: "Refrigerante 2 Litros",
          description: "Bem gelado para acompanhar seu pedido.",
          priceLabel: "R$ 12,00",
          priceValue: 12.0,
          actionLabel: "+ Escolher",
        },
      ],
      builder: {
        eyebrow: "MONTE SEU PEDIDO",
        title: "Personalize seu Combo",
        subtitle: "Escolha as quantidades de cada sabor. Total de 50 unidades.",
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
        bonusItem: "1 Refrigerante 2L incluso no combo",
        helperNote: "Com a caixa cheia, ajuste as quantidades conforme preferir.",
        ctaLabel: "Adicionar ao carrinho",
      },
      cart: {
        title: "MEU CARRINHO",
        upsellTitle: "Quer incluir uma bebida ou sobremesa?",
        upsellSubtitle: "Confira os adicionais disponíveis para acompanhar.",
        ctaLabel: "Continuar pedido",
      },
      checkout: {
        eyebrow: "ENTREGA E PAGAMENTO",
        title: "FINALIZAR PEDIDO",
        modeOptions: ["Entrega", "Retirada"],
        addressPlaceholder: `Rua das Flores, 120 - ${city}`,
        days: [
          { weekday: "Qui", day: "17" },
          { weekday: "Sex", day: "18" },
          { weekday: "Sáb", day: "19" },
          { weekday: "Dom", day: "20" },
        ],
        timeSlots: ["Agora", "18:30", "19:00", "19:30", "20:00", "20:30"],
        paymentMethods: [
          { name: "Pix", detail: "Confirmação instantânea na entrega ou antecipado." },
          { name: "Cartão na entrega", detail: "Crédito, débito ou vale-refeição na maquininha." },
          { name: "Dinheiro", detail: "Informe se precisa de troco." },
        ],
        feeLabel: "Entrega",
        feeValue: 6.0,
        ctaLabel: "Confirmar pedido",
      },
      tracking: {
        orderCode: "PEDIDO #1042",
        etaTitle: "PREVISÃO DE CHEGADA",
        etaValue: "19h30",
        statusHeadline: "Seu pedido está em preparo!",
        steps: [
          { title: "Pedido confirmado", subtitle: "A loja recebeu seu pedido.", state: "done" },
          { title: "Em preparo", subtitle: "A cozinha está montando seus itens.", state: "current" },
          { title: "Saiu para entrega", subtitle: "Avisaremos assim que sair.", state: "pending" },
          { title: "Pedido entregue", subtitle: "Bom apetite!", state: "pending" },
        ],
        contactTitle: "Falar com a loja",
        contactSubtitle: `WhatsApp direto da ${name}`,
      },
      ownerPanel: {
        eyebrow: "PAINEL DA LOJA",
        title: "GESTÃO DE PEDIDOS",
        metrics: [
          { label: "Novos", count: 2 },
          { label: "Em preparo", count: 3 },
          { label: "Prontos", count: 1 },
        ],
        orders: [
          {
            code: "PEDIDO #1042",
            customerName: "Mariana Silva",
            addressLine: `Centro, ${city}`,
            tag: "ENTREGA",
            timeInfo: "Agendado para 19h30",
            summary: "1x Combo Família Completo",
            items: [
              { qty: "20x", name: "Sabor Clássico da Casa" },
              { qty: "15x", name: "Especial Quatro Queijos" },
              { qty: "10x", name: "Carne Temperada" },
              { qty: "5x", name: "Opção Doce" },
            ],
            note: "Enviar guardanapos e molho extra, por favor.",
            totalLabel: "R$ 95,90",
            primaryAction: "Aceitar e iniciar preparo",
          },
          {
            code: "PEDIDO #1043",
            customerName: "Carlos Eduardo",
            addressLine: `Retirada no balcão`,
            tag: "RETIRADA",
            timeInfo: "Retirada às 20h00",
            summary: "1x Kit Festa 50 Unidades",
            items: [
              { qty: "30x", name: "Sabor Clássico da Casa" },
              { qty: "20x", name: "Especial Quatro Queijos" },
            ],
            totalLabel: "R$ 54,90",
            primaryAction: "Aceitar pedido",
          },
        ],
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
      units: ["Unidade Centro", "Atendimento VIP"],
      hero: {
        badge: "AGENDAMENTO ONLINE 24H",
        headline: "RESERVE SEU",
        highlight: "HORÁRIO",
        subtitle:
          input.tagline?.trim() ||
          `Escolha o serviço, o dia e o horário na ${name} sem esperar resposta.`,
        ctaLabel: "Ver serviços",
      },
      categories: ["Mais pedidos", "Pacotes", "Avaliação", "Especiais"],
      catalogSectionEyebrow: "SERVIÇOS DISPONÍVEIS",
      catalogItems: [
        {
          id: "s1",
          category: "Mais pedidos",
          name: "Atendimento Completo Premium",
          description: "Sessão completa com avaliação detalhada e acompanhamento.",
          priceLabel: "R$ 140,00",
          priceValue: 140,
          badge: "DESTAQUE",
          actionLabel: "+ Agendar",
        },
        {
          id: "s2",
          category: "Pacotes",
          name: "Pacote Mensal (4 Sessões)",
          description: "Condição especial para recorrência com prioridade na agenda.",
          priceLabel: "R$ 420,00",
          priceValue: 420,
          actionLabel: "+ Escolher",
        },
        {
          id: "s3",
          category: "Avaliação",
          name: "Avaliação Personalizada",
          description: "Diagnóstico completo para definir o melhor plano para você.",
          priceLabel: "R$ 70,00",
          priceValue: 70,
          actionLabel: "+ Escolher",
        },
      ],
      builder: {
        eyebrow: "PERSONALIZE SEU ATENDIMENTO",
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
        bonusItem: "Lembrete automático no WhatsApp 2h antes",
        ctaLabel: "Escolher data e horário",
      },
      cart: {
        title: "RESUMO DA RESERVA",
        upsellTitle: "Deseja incluir algum adicional?",
        upsellSubtitle: "Aproveite o mesmo horário com desconto no combo.",
        ctaLabel: "Ir para agenda",
      },
      checkout: {
        eyebrow: "DATA E HORÁRIO",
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
          { name: "Pix antecipado", detail: "Garante confirmação prioritária." },
        ],
        feeLabel: "Taxa de reserva",
        feeValue: 0,
        ctaLabel: "Confirmar agendamento",
      },
      tracking: {
        orderCode: "RESERVA #408",
        etaTitle: "HORÁRIO CONFIRMADO",
        etaValue: "Sáb, 15h30",
        statusHeadline: "Seu horário está reservado!",
        steps: [
          { title: "Solicitação recebida", subtitle: "Dados registrados na agenda.", state: "done" },
          { title: "Horário confirmado", subtitle: "Profissional alocado para você.", state: "current" },
          { title: "Lembrete no WhatsApp", subtitle: "Enviaremos 2 horas antes.", state: "pending" },
          { title: "Atendimento concluído", subtitle: "Obrigado pela preferência.", state: "pending" },
        ],
        contactTitle: "Falar com a recepção",
        contactSubtitle: `Tirar dúvidas ou reagendar na ${name}`,
      },
      ownerPanel: {
        eyebrow: "PAINEL DA RECEPÇÃO",
        title: "AGENDA DE HOJE",
        metrics: [
          { label: "Pendentes", count: 2 },
          { label: "Confirmados", count: 6 },
          { label: "Concluídos", count: 4 },
        ],
        orders: [
          {
            code: "RESERVA #408",
            customerName: "Fernanda Costa",
            addressLine: `Atendimento presencial • ${city}`,
            tag: "CONFIRMADO",
            timeInfo: "Hoje às 15h30",
            summary: "Atendimento Completo Premium",
            items: [
              { qty: "1x", name: "Atendimento Principal (45 min)" },
              { qty: "1x", name: "Procedimento Complementar" },
            ],
            note: "Primeira visita — enviar localização no WhatsApp.",
            totalLabel: "R$ 140,00",
            primaryAction: "Confirmar check-in",
          },
        ],
      },
    });
  }

  // CATALOGO_ORCAMENTO ou INSTITUCIONAL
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
      badge: isInst ? "SOLUÇÃO PROFISSIONAL" : "ORÇAMENTO EM 1 MINUTO",
      headline: isInst ? "QUALIDADE E" : "MONTE SEU",
      highlight: isInst ? "CONFIANÇA" : "ORÇAMENTO",
      subtitle:
        input.tagline?.trim() ||
        `Atendimento especializado da ${name} em ${city} com garantia e resposta direta no WhatsApp.`,
      ctaLabel: isInst ? "Conhecer serviços" : "Montar orçamento",
    },
    categories: ["Destaques", "Manutenção", "Projetos", "Planos"],
    catalogSectionEyebrow: isInst ? "SOLUÇÕES & SERVIÇOS" : "CATÁLOGO DE SERVIÇOS",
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
      },
      {
        id: "o2",
        category: "Manutenção",
        name: "Serviço Completo com Garantia",
        description: "Execução rápida com peças certificadas e nota fiscal.",
        priceLabel: "A partir de R$ 290",
        priceValue: 290,
        actionLabel: "+ Escolher",
      },
      {
        id: "o3",
        category: "Projetos",
        name: "Projeto Sob Medida",
        description: "Planejamento personalizado para residências e empresas.",
        priceLabel: "A partir de R$ 650",
        priceValue: 650,
        actionLabel: "+ Escolher",
      },
    ],
    builder: {
      eyebrow: "ESCOPO DO SERVIÇO",
      title: "Itens do Orçamento",
      subtitle: "Selecione os serviços necessários para receber uma estimativa imediata.",
      summaryPriceLabel: "A partir de R$ 290",
      summaryPriceValue: 290,
      targetTotal: 0,
      unitLabel: "itens",
      options: [
        { name: "Mão de obra especializada", detail: "Equipe técnica própria", defaultQty: 1, step: 1 },
        { name: "Revisão preventiva", detail: "Checklist completo de segurança", defaultQty: 1, step: 1 },
        { name: "Atendimento prioritário", detail: "Agendamento no mesmo dia", defaultQty: 0, step: 1 },
      ],
      bonusItem: "Garantia de 90 dias em todos os serviços",
      ctaLabel: "Avançar para envio",
    },
    cart: {
      title: "ITENS DO ORÇAMENTO",
      upsellTitle: "Precisa incluir atendimento em outro endereço?",
      upsellSubtitle: "Condição especial para empresas e condomínios.",
      ctaLabel: "Continuar solicitação",
    },
    checkout: {
      eyebrow: "AGENDAR VISITA OU CONTATO",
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
        { name: "Pix (5% off)", detail: "Desconto especial no pagamento à vista." },
        { name: "Cartão até 6x", detail: "Parcelamento facilitado na conclusão." },
        { name: "Boleto / NF empresa", detail: "Faturamento para CNPJ." },
      ],
      feeLabel: "Deslocamento",
      feeValue: 0,
      ctaLabel: "Solicitar orçamento",
    },
    tracking: {
      orderCode: "CHAMADO #219",
      etaTitle: "PREVISÃO DE RETORNO",
      etaValue: "Em até 15 min",
      statusHeadline: "Orçamento em análise pela equipe!",
      steps: [
        { title: "Solicitação enviada", subtitle: "Recebemos os detalhes do seu pedido.", state: "done" },
        { title: "Análise técnica", subtitle: "Especialista calculando o melhor valor.", state: "current" },
        { title: "Proposta no WhatsApp", subtitle: "Envio do valor e prazo exato.", state: "pending" },
        { title: "Execução concluída", subtitle: "Serviço entregue com garantia.", state: "pending" },
      ],
      contactTitle: "Falar direto no WhatsApp",
      contactSubtitle: `Atendimento comercial ${name}`,
    },
    ownerPanel: {
      eyebrow: "PAINEL COMERCIAL",
      title: "ORÇAMENTOS & OS",
      metrics: [
        { label: "Novos", count: 3 },
        { label: "Em execução", count: 2 },
        { label: "Finalizados", count: 5 },
      ],
      orders: [
        {
          code: "CHAMADO #219",
          customerName: "Roberto Almeida",
          addressLine: `Bairro Centro • ${city}`,
          tag: "ORÇAMENTO",
          timeInfo: "Solicitado há 5 min",
          summary: "Serviço Completo com Garantia",
          items: [
            { qty: "1x", name: "Mão de obra especializada" },
            { qty: "1x", name: "Revisão preventiva" },
          ],
          note: "Prefere visita no período da tarde.",
          totalLabel: "R$ 290,00",
          primaryAction: "Enviar proposta no WhatsApp",
        },
      ],
    },
  });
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
