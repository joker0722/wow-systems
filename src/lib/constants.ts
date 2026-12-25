export const SKETCH_STUDIO_ENABLED = true;

// Modo somente Web (aplicativos nativos e instalação PWA desativados).
// Alterar para `true` para reativar PWA / camada de aplicativo no futuro.
export const APPS_ENABLED = false;

export const LEAD_STATUSES = [
  "DISPONIVEL",
  "EM_ATENDIMENTO",
  "CONTATADO",
  "NEGOCIACAO",
  "FECHADO",
  "PERDIDO",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_META: Record<
  LeadStatus,
  { label: string; tone: "emerald" | "amber" | "crimson" | "neutral" | "danger" }
> = {
  DISPONIVEL: { label: "Disponível", tone: "emerald" },
  EM_ATENDIMENTO: { label: "Em atendimento", tone: "amber" },
  CONTATADO: { label: "Contatado", tone: "neutral" },
  NEGOCIACAO: { label: "Negociação", tone: "crimson" },
  FECHADO: { label: "Fechado", tone: "emerald" },
  PERDIDO: { label: "Perdido", tone: "danger" },
};

export const PAYMENT_METHODS = ["PIX", "CARTAO", "BOLETO", "DINHEIRO"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  PIX: "Pix",
  CARTAO: "Cartão",
  BOLETO: "Boleto",
  DINHEIRO: "Dinheiro",
};

export const SALE_STATUSES = ["PENDENTE", "APROVADO", "REJEITADO"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export const PREVIEW_TEMPLATES = [
  "RESTAURANTE",
  "CLINICA",
  "SERVICOS_LOCAIS",
] as const;
export type PreviewTemplateType = (typeof PREVIEW_TEMPLATES)[number];

export const PREVIEW_TEMPLATE_META: Record<
  PreviewTemplateType,
  { label: string; subtitle: string; defaultTagline: string }
> = {
  RESTAURANTE: {
    label: "Restaurante & Gastronomia",
    subtitle: "Cardápio destaque, reservas rápidas e botão de pedido no WhatsApp",
    defaultTagline: "Sabor artesanal, ingredientes selecionados e atendimento rápido.",
  },
  CLINICA: {
    label: "Clínica & Saúde",
    subtitle: "Especialidades, credenciais, mapa da unidade e agendamento direto",
    defaultTagline: "Cuidado humanizado com tecnologia moderna para o seu bem-estar.",
  },
  SERVICOS_LOCAIS: {
    label: "Serviços Locais & Comércio",
    subtitle: "Orçamento em 1 clique, diferenciais técnicos e área de atendimento",
    defaultTagline: "Serviço ágil, garantia real e atendimento especializado na sua região.",
  },
};

export const STANDARD_DIFFICULTIES = [
  "Não possui site",
  "Site Antigo / Lento",
  "Sem Presença no Google",
  "Sem WhatsApp",
] as const;

export const SCRIPT_CATEGORIES = [
  { value: "PRIMEIRA_MENSAGEM", label: "1ª Mensagem (Saudação)" },
  { value: "SEM_SITE", label: "Empresa sem site" },
  { value: "SITE_ANTIGO", label: "Site antigo / lento" },
  { value: "VALORES", label: "Tabela de valores" },
  { value: "FOLLOW_UP", label: "Follow-up" },
  { value: "GERAL", label: "Abordagem principal" },
] as const;

export const BR_STATES_META = [
  { uf: "AC", name: "Acre" },
  { uf: "AL", name: "Alagoas" },
  { uf: "AP", name: "Amapá" },
  { uf: "AM", name: "Amazonas" },
  { uf: "BA", name: "Bahia" },
  { uf: "CE", name: "Ceará" },
  { uf: "DF", name: "Distrito Federal" },
  { uf: "ES", name: "Espírito Santo" },
  { uf: "GO", name: "Goiás" },
  { uf: "MA", name: "Maranhão" },
  { uf: "MT", name: "Mato Grosso" },
  { uf: "MS", name: "Mato Grosso do Sul" },
  { uf: "MG", name: "Minas Gerais" },
  { uf: "PA", name: "Pará" },
  { uf: "PB", name: "Paraíba" },
  { uf: "PR", name: "Paraná" },
  { uf: "PE", name: "Pernambuco" },
  { uf: "PI", name: "Piauí" },
  { uf: "RJ", name: "Rio de Janeiro" },
  { uf: "RN", name: "Rio Grande do Norte" },
  { uf: "RS", name: "Rio Grande do Sul" },
  { uf: "RO", name: "Rondônia" },
  { uf: "RR", name: "Roraima" },
  { uf: "SC", name: "Santa Catarina" },
  { uf: "SP", name: "São Paulo" },
  { uf: "SE", name: "Sergipe" },
  { uf: "TO", name: "Tocantins" },
] as const;

export type BrStateUf = (typeof BR_STATES_META)[number]["uf"];

export const BR_STATES: readonly BrStateUf[] = BR_STATES_META.map((item) => item.uf);

export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function parseDifficulties(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    }
    return [];
  } catch {
    return raw
      .split(/[,;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
}

export function interpolateScript(
  template: string,
  vars: {
    empresa: string;
    cidade: string;
    vendedor: string;
    dificuldade: string;
    saudacao?: string;
    nicho?: string;
  }
): string {
  const greeting = vars.saudacao || getGreetingByTimezone().greeting;
  return template
    .replace(/\{\{\s*saudacao\s*\}\}/gi, greeting)
    .replace(/\{\{\s*nicho\s*\}\}/gi, vars.nicho || "negócios locais")
    .replace(/\{\{\s*empresa\s*\}\}/gi, vars.empresa)
    .replace(/\{\{\s*cidade\s*\}\}/gi, vars.cidade)
    .replace(/\{\{\s*vendedor\s*\}\}/gi, vars.vendedor)
    .replace(/\{\{\s*dificuldade\s*\}\}/gi, vars.dificuldade || "oportunidade de presença digital");
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppDeepLink(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("55") && digits.length >= 12 ? digits : `55${digits}`;
  return `whatsapp://send?phone=${normalized}&text=${encodeURIComponent(message)}`;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(value);
}

export function formatPhoneBR(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  if (local.length === 9) {
    return `${local.slice(0, 5)}-${local.slice(5)}`;
  }
  if (local.length === 8) {
    return `${local.slice(0, 4)}-${local.slice(4)}`;
  }
  return phone;
}

export type PhoneLineType = "MOBILE" | "LANDLINE" | "NONE";

/**
 * Classifica telefone brasileiro segundo padrão ANATEL:
 * - Celular / WhatsApp: 11 dígitos com 3º dígito 9 (ex: 19 99233-4455) ou 9 dígitos começando com 9 (ex: 99233-4455)
 * - Telefone Fixo: 10 dígitos (ex: 19 3467-4433), 8 dígitos começando com 2-5 (ex: 3467-4433), ou 0800/0300/400x
 */
export function classifyBrazilianPhone(phone: string | null | undefined): {
  type: PhoneLineType;
  label: string;
  shortLabel: string;
  isWhatsAppLikely: boolean;
} {
  const rawDigits = (phone || "").replace(/\D/g, "");
  if (!rawDigits || rawDigits.length < 8 || /^0+$/.test(rawDigits)) {
    return {
      type: "NONE",
      label: "Sem telefone",
      shortLabel: "Sem tel.",
      isWhatsAppLikely: false,
    };
  }

  // 0800 / 0300 / 4003 / 4004 são centrais/fixos
  if (/^(0800|0300|400\d)/.test(rawDigits)) {
    return {
      type: "LANDLINE",
      label: "Telefone Fixo / Central",
      shortLabel: "Fixo",
      isWhatsAppLikely: false,
    };
  }

  const local =
    rawDigits.startsWith("55") && rawDigits.length >= 12 ? rawDigits.slice(2) : rawDigits;

  // 11 dígitos (DDD + 9xxxx-xxxx) ou 9 dígitos (9xxxx-xxxx)
  if ((local.length === 11 && local[2] === "9") || (local.length === 9 && local[0] === "9")) {
    return {
      type: "MOBILE",
      label: "Celular / WhatsApp",
      shortLabel: "WhatsApp",
      isWhatsAppLikely: true,
    };
  }

  // 10 dígitos (DDD + xxxx-xxxx) ou 8 dígitos (xxxx-xxxx)
  if (local.length === 10 || local.length === 8) {
    // Se 8 dígitos e começa com 2, 3, 4 ou 5 (ou 10 dígitos com 3º dígito 2-5) -> fixo garantido
    const firstSubscriberDigit = local.length === 10 ? local[2] : local[0];
    if (/[2-5]/.test(firstSubscriberDigit)) {
      return {
        type: "LANDLINE",
        label: "Telefone Fixo",
        shortLabel: "Fixo",
        isWhatsAppLikely: false,
      };
    }
    // 8/10 dígitos começando com 6-9 (formato antigo pré-9º dígito) — trata como fixo/incerto para evitar falso positivo
    return {
      type: "LANDLINE",
      label: "Telefone Fixo",
      shortLabel: "Fixo",
      isWhatsAppLikely: false,
    };
  }

  return {
    type: "LANDLINE",
    label: "Telefone Fixo",
    shortLabel: "Fixo",
    isWhatsAppLikely: false,
  };
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(s / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const seconds = s % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":");
}

export const SUPPORTED_TIMEZONES = [
  { value: "America/Sao_Paulo", label: "Brasília (UTC-3)" },
  { value: "America/Manaus", label: "Manaus / AM (UTC-4)" },
  { value: "America/Rio_Branco", label: "Acre / AC (UTC-5)" },
  { value: "America/Noronha", label: "Noronha (UTC-2)" },
  { value: "Europe/Lisbon", label: "Lisboa (UTC+0)" },
] as const;

export const DEFAULT_TIMEZONE = "America/Sao_Paulo";

export function getGreetingByTimezone(
  timeZone: string = DEFAULT_TIMEZONE,
  now: Date = new Date()
): { greeting: string; firstMessage: string; formattedTime: string; hour: number } {
  let hour = now.getHours();
  let formattedTime = `${String(hour).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

  try {
    const parts = new Intl.DateTimeFormat("pt-BR", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const hourPart = parts.find((p) => p.type === "hour")?.value;
    const minPart = parts.find((p) => p.type === "minute")?.value;
    if (hourPart !== undefined && minPart !== undefined) {
      hour = Number(hourPart) % 24;
      formattedTime = `${String(hour).padStart(2, "0")}:${minPart}`;
    }
  } catch {
    // fallback para horário local se timezone inválido
  }

  let greeting = "Boa noite";
  if (hour >= 5 && hour < 12) {
    greeting = "Bom dia";
  } else if (hour >= 12 && hour < 18) {
    greeting = "Boa tarde";
  }

  return {
    greeting,
    firstMessage: `${greeting}, tudo bem?`,
    formattedTime,
    hour,
  };
}

export const LOSS_REASONS = [
  { value: "SEM_ORCAMENTO", label: "Sem orçamento no momento" },
  { value: "JA_TEM_AGENCIA", label: "Já tem agência / fornecedor" },
  { value: "NAO_RESPONDEU", label: "Não respondeu após tentativas" },
  { value: "NUMERO_INVALIDO", label: "Número inválido / sem WhatsApp" },
  { value: "SEM_INTERESSE", label: "Sem interesse agora" },
  { value: "OUTRO", label: "Outro motivo" },
] as const;

export type LossReasonValue = (typeof LOSS_REASONS)[number]["value"];

export function getLossReasonLabel(value: string | null | undefined): string {
  if (!value) return "Não informado";
  return LOSS_REASONS.find((r) => r.value === value)?.label ?? value;
}

export function getFollowUpState(
  nextFollowUpAt: string | null | undefined,
  status?: string
): "overdue" | "today" | "upcoming" | null {
  if (!nextFollowUpAt) return null;
  if (status === "FECHADO" || status === "PERDIDO") return null;
  const target = new Date(nextFollowUpAt);
  if (Number.isNaN(target.getTime())) return null;

  const now = new Date();
  if (target.getTime() < now.getTime()) return "overdue";

  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);
  if (target.getTime() <= endOfToday.getTime()) return "today";
  return "upcoming";
}

export function formatFollowUpShort(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export type LeadTemperature = "QUENTE" | "MORNO" | "FRIO";

export function computeLeadScore(lead: {
  hasWebsite: boolean;
  difficultiesList: string[];
  phone?: string | null;
}): { score: number; tier: LeadTemperature; label: string } {
  let score = 30;
  const joined = lead.difficultiesList.join(" ").toLowerCase();

  if (!lead.hasWebsite || joined.includes("não possui site") || joined.includes("sem site")) {
    score += 35;
  } else if (joined.includes("antigo") || joined.includes("lento")) {
    score += 20;
  }

  if (joined.includes("whatsapp")) {
    score += 20;
  }
  if (
    joined.includes("google") ||
    joined.includes("cardápio") ||
    joined.includes("agendamento") ||
    joined.includes("delivery")
  ) {
    score += 10;
  }

  const digits = (lead.phone || "").replace(/\D/g, "");
  if (digits.length >= 10 && !/^0+$/.test(digits)) {
    score += 10;
  }

  score = Math.min(100, Math.max(10, score));
  if (score >= 75) return { score, tier: "QUENTE", label: "Quente" };
  if (score >= 50) return { score, tier: "MORNO", label: "Morno" };
  return { score, tier: "FRIO", label: "Frio" };
}
