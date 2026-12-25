import { classifyBrazilianPhone } from "@/lib/constants";
import type { LeadOriginSource } from "@/types/crm";

export type LeadQualityTier = "PRONTO" | "CONFERIR" | "INCOMPLETO";

export type LeadQualityAssessment = {
  origin: LeadOriginSource;
  originLabel: string;
  originTone: "emerald" | "amber" | "danger" | "neutral";
  tier: LeadQualityTier;
  tierLabel: string;
  needsReview: boolean;
  isPhoneSuspicious: boolean;
  issues: string[];
};

const ORIGIN_META: Record<
  LeadOriginSource,
  { label: string; tag: string; tone: "emerald" | "amber" | "danger" | "neutral" }
> = {
  osm: { label: "Mapa Real (OSM)", tag: "[Origem: Mapa Real]", tone: "emerald" },
  google_places: { label: "Google Places", tag: "[Origem: Google Places]", tone: "emerald" },
  gemini_web: { label: "IA + Busca Web", tag: "[Origem: IA + Web]", tone: "amber" },
  gemini_fallback: {
    label: "IA sem busca web",
    tag: "[Origem: IA — conferir]",
    tone: "danger",
  },
  csv: { label: "Importação CSV", tag: "[Origem: CSV]", tone: "neutral" },
  manual: { label: "Cadastro manual", tag: "[Origem: Manual]", tone: "neutral" },
  unknown: { label: "Origem não marcada", tag: "", tone: "neutral" },
};

export function getOriginTag(source?: LeadOriginSource | null): string {
  if (!source || source === "unknown") return "";
  return ORIGIN_META[source]?.tag || "";
}

export function attachOriginToNotes(
  notes: string | null | undefined,
  source?: LeadOriginSource | null
): string | null {
  const tag = getOriginTag(source);
  const cleanNotes = (notes || "").trim();
  if (!tag) return cleanNotes || null;
  if (cleanNotes.includes("[Origem:")) return cleanNotes;
  return cleanNotes ? `${tag} ${cleanNotes}`.slice(0, 600) : tag;
}

export function detectLeadOrigin(input: {
  source?: LeadOriginSource | null;
  notes?: string | null;
  grounded?: boolean;
}): LeadOriginSource {
  if (input.source && input.source !== "unknown") {
    return input.source;
  }
  const n = (input.notes || "").toLowerCase();
  if (n.includes("[origem: google places]") || n.includes("google places") || /google maps:\s*\d/.test(n)) {
    return "google_places";
  }
  if (n.includes("[origem: mapa real]") || n.includes("openstreetmap") || n.includes("mapa real")) {
    return "osm";
  }
  if (n.includes("[origem: ia — conferir]") || n.includes("sem busca web")) {
    return "gemini_fallback";
  }
  if (n.includes("[origem: ia + web]") || n.includes("prospecção inteligente") || n.includes("gemini")) {
    return input.grounded === false ? "gemini_fallback" : "gemini_web";
  }
  if (n.includes("[origem: csv]")) {
    return "csv";
  }
  if (n.includes("[origem: manual]")) {
    return "manual";
  }
  return "unknown";
}

export function isSuspiciousBrazilianPhone(phone: string | null | undefined): boolean {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits || digits.length < 8) return false;
  const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  const subscriber = local.length >= 10 ? local.slice(2) : local;

  // Todos dígitos iguais (ex: 999999999, 00000000) ou sequências óbvias de exemplo
  if (/^(\d)\1{6,}$/.test(subscriber)) return true;
  if (/^(12345678|912345678|999998888|999999999|988887777|911112222)$/.test(subscriber)) {
    return true;
  }
  if (local.length >= 10 && /^(00|01|10|20|30|40|50|60|70|80|90)$/.test(local.slice(0, 2))) {
    return true;
  }
  return false;
}

export function assessLeadQuality(input: {
  phone?: string | null;
  address?: string | null;
  googleMapsUrl?: string | null;
  notes?: string | null;
  source?: LeadOriginSource | null;
  grounded?: boolean;
}): LeadQualityAssessment {
  const origin = detectLeadOrigin({
    source: input.source,
    notes: input.notes,
    grounded: input.grounded,
  });
  const meta = ORIGIN_META[origin];
  const phoneInfo = classifyBrazilianPhone(input.phone);
  const suspiciousPhone = isSuspiciousBrazilianPhone(input.phone);

  const issues: string[] = [];

  if (origin === "gemini_fallback") {
    issues.push("Gerado por IA sem busca web — confirme existência e telefone no Maps antes de abordar.");
  } else if (origin === "gemini_web") {
    issues.push("Encontrado por IA + web — valide o telefone antes de disparar em massa.");
  }

  if (phoneInfo.type === "NONE") {
    issues.push("Sem telefone cadastrado.");
  } else if (suspiciousPhone) {
    issues.push("Telefone parece fictício ou de exemplo — conferir antes de chamar.");
  } else if (phoneInfo.type === "LANDLINE") {
    issues.push("Telefone fixo — pode não ter WhatsApp Business.");
  }

  if (!input.address?.trim() && !input.googleMapsUrl?.trim()) {
    issues.push("Sem endereço nem link do Maps.");
  }

  let tier: LeadQualityTier = "PRONTO";
  if (
    phoneInfo.type === "NONE" ||
    suspiciousPhone ||
    origin === "gemini_fallback"
  ) {
    tier = "INCOMPLETO";
  } else if (
    phoneInfo.type === "LANDLINE" ||
    origin === "gemini_web" ||
    !input.address?.trim()
  ) {
    tier = "CONFERIR";
  }

  const tierLabel =
    tier === "PRONTO"
      ? "Pronto"
      : tier === "CONFERIR"
        ? "Conferir"
        : "Revisar";

  return {
    origin,
    originLabel: meta.label,
    originTone: meta.tone,
    tier,
    tierLabel,
    needsReview: tier !== "PRONTO",
    isPhoneSuspicious: suspiciousPhone,
    issues,
  };
}
