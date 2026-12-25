import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { classifyBrazilianPhone } from "@/lib/constants";
import {
  isValidHexColor,
  normalizePhoneDigits,
  sanitizeOptionalUrl,
} from "@/lib/security";
import {
  buildPresetSketchBlueprint,
  type SketchBlueprint,
  type SketchDemandType,
  type SketchThemeMode,
} from "@/lib/sketch-blueprint";

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || "auto";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

const ACTIVE_MODEL_FALLBACK = [
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3-flash-preview",
  "gemini-3-flash",
] as const;

// Cache em memória dos modelos ativos descobertos e do último modelo que respondeu com sucesso
const discoveredModelsCache = new Map<
  string,
  { models: string[]; cachedAt: number }
>();
const lastWorkingModelCache = new Map<string, string>();
const DISCOVERY_TTL_MS = 15 * 60 * 1000;

function getKeyHash(apiKey: string): string {
  return crypto.createHash("sha256").update(apiKey).digest("hex").slice(0, 12);
}

function scoreDiscoveredModel(name: string): number {
  const lower = name.toLowerCase();
  if (!lower.startsWith("gemini-")) return -1000;
  // Exclui modelos não-texto, legados 1.x/2.x descontinuados para novos usuários e especializados
  if (
    /(embedding|imagen|veo|tts|aqa|audio|robotics|computer-use|deep-research|lyria|live|exp-image|image-generation|bisociative|customtools|thinking-exp)/.test(
      lower
    )
  ) {
    return -1000;
  }

  let score = 0;
  const verMatch = lower.match(/^gemini-(\d+)(?:\.(\d+))?/);
  if (verMatch) {
    const major = Number(verMatch[1]) || 0;
    const minor = Number(verMatch[2]) || 0;
    if (major < 3) {
      // Modelos 1.x e 2.x estão descontinuados para novas chaves; ignora-os se houver 3.x+
      return -500;
    }
    score += major * 100 + minor * 10;
  } else {
    return -1000;
  }

  // Prioriza flash-lite acima de tudo (responde em ~3s no texto e ~10s para 20 leads)
  if (lower.includes("flash-lite")) {
    score += 300;
  } else if (lower.includes("flash")) {
    score += 45;
  } else if (lower.includes("pro")) {
    score += 15;
  }

  // Prefere versões estáveis (sem preview/exp/latest-date) sobre previews
  if (!lower.includes("preview") && !lower.includes("exp")) {
    score += 10;
  }
  return score;
}

async function discoverAvailableGeminiModels(apiKey: string): Promise<string[]> {
  const keyHash = getKeyHash(apiKey);
  const cached = discoveredModelsCache.get(keyHash);
  let rawModels: string[] | null = null;

  if (cached && Date.now() - cached.cachedAt < DISCOVERY_TTL_MS) {
    rawModels = cached.models;
  } else {
    try {
      const res = await fetch(`${GEMINI_API_BASE}?pageSize=100`, {
        headers: { "x-goog-api-key": apiKey },
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
        };
        const names = (data.models || [])
          .filter((m) =>
            Array.isArray(m.supportedGenerationMethods)
              ? m.supportedGenerationMethods.includes("generateContent")
              : false
          )
          .map((m) => String(m.name || "").replace(/^models\//, "").trim())
          .filter(Boolean);
        if (names.length > 0) {
          discoveredModelsCache.set(keyHash, { models: names, cachedAt: Date.now() });
          rawModels = names;
        }
      }
    } catch {
      // fallback estático abaixo
    }
  }

  const staticFallback = [...ACTIVE_MODEL_FALLBACK];
  if (!rawModels || rawModels.length === 0) {
    return staticFallback;
  }

  const ranked = rawModels
    .map((m) => ({ name: m, score: scoreDiscoveredModel(m) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.name);

  if (ranked.length === 0) {
    return staticFallback;
  }

  // Usa os modelos 3.x+ realmente ativos na chave do usuário (garantindo gemini-3.5-flash-lite na lista)
  const seen = new Set<string>();
  const combined: string[] = [];
  for (const m of [...ranked.slice(0, 4), "gemini-3.5-flash-lite"]) {
    if (!seen.has(m)) {
      seen.add(m);
      combined.push(m);
    }
  }
  return combined;
}

export async function getActiveGeminiModelsPreview(apiKey: string | null): Promise<string[]> {
  if (!apiKey) return [];
  return discoverAvailableGeminiModels(apiKey);
}

async function resolveModelChain(
  apiKey: string,
  configuredModel: string
): Promise<string[]> {
  const discovered = await discoverAvailableGeminiModels(apiKey);
  const lastWorking = lastWorkingModelCache.get(getKeyHash(apiKey));

  // Ignora modelos legados 2.x eventualmente salvos antes desta atualização
  const safeConfigured =
    configuredModel &&
    configuredModel !== "auto" &&
    !/^gemini-[12]\./i.test(configuredModel)
      ? configuredModel
      : "";

  const ordered: string[] = [];
  const pushUnique = (m?: string) => {
    if (m && !ordered.includes(m)) ordered.push(m);
  };

  pushUnique(safeConfigured);
  pushUnique(lastWorking);
  for (const m of discovered) pushUnique(m);
  return ordered;
}

// Rate limit simples em memória por usuário (20 requisições / minuto)
const userAiBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkUserAiRateLimit(userId: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const bucket = userAiBuckets.get(userId);
  if (!bucket || now >= bucket.resetAt) {
    userAiBuckets.set(userId, { count: 1, resetAt: now + 60_000 });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (bucket.count >= 20) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

function deriveEncryptionKey(): Buffer {
  const configured = process.env.AUTH_SECRET?.trim();
  if (!configured && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET deve ser configurado em produção para criptografia de chaves.");
  }
  const secret = configured || "wow-systems-dev-jwt-secret-change-me-in-prod-32b";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSettingValue(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSettingValue(stored: string): string {
  if (!stored.startsWith("enc:v1:")) return stored;
  const parts = stored.split(":");
  if (parts.length !== 5) return "";
  try {
    const iv = Buffer.from(parts[2], "hex");
    const tag = Buffer.from(parts[3], "hex");
    const ciphertext = Buffer.from(parts[4], "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", deriveEncryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export async function getGeminiConfig(): Promise<{
  apiKey: string | null;
  model: string;
  source: "db" | "env" | "none";
}> {
  const settings = await prisma.appSetting.findMany({
    where: { key: { in: ["GEMINI_API_KEY", "GEMINI_MODEL"] } },
  });

  const dbKeyRaw = settings.find((s) => s.key === "GEMINI_API_KEY")?.value;
  const dbModel = settings.find((s) => s.key === "GEMINI_MODEL")?.value;

  const dbKey = dbKeyRaw ? decryptSettingValue(dbKeyRaw).trim() : "";
  const envKey = (process.env.GEMINI_API_KEY || "").trim();

  const apiKey = dbKey || envKey || null;
  const source: "db" | "env" | "none" = dbKey ? "db" : envKey ? "env" : "none";
  const model = (dbModel && dbModel.trim()) || DEFAULT_GEMINI_MODEL;

  return { apiKey, model, source };
}

export function maskApiKey(key: string | null): string | null {
  if (!key || key.length < 8) return null;
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

type GeminiResponse = {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  error?: { message?: string; code?: number };
};

async function invokeGeminiCandidates(
  apiKey: string,
  candidateModels: string[],
  params: {
    systemInstruction: string;
    userPrompt: string;
    useGoogleSearch?: boolean;
    responseMimeType?: "application/json" | "text/plain";
    temperature?: number;
    maxOutputTokens?: number;
  }
): Promise<{ text: string | null; lastError: string }> {
  let lastError = "Erro ao consultar Gemini AI.";
  const timeoutMs = params.useGoogleSearch ? 45_000 : 18_000;
  const keyHash = getKeyHash(apiKey);

  for (const candidateModel of candidateModels) {
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(candidateModel)}:generateContent`;

    const buildPayload = (withFastThinking: boolean): Record<string, unknown> => {
      const generationConfig: Record<string, unknown> = {
        temperature: params.temperature ?? 0.5,
        ...(params.maxOutputTokens ? { maxOutputTokens: params.maxOutputTokens } : {}),
        ...(params.responseMimeType && !params.useGoogleSearch
          ? { responseMimeType: params.responseMimeType }
          : {}),
      };

      // Reduz thinking overhead em Gemini 3.x para respostas 5x-10x mais rápidas
      if (withFastThinking && candidateModel.startsWith("gemini-3")) {
        generationConfig.thinkingConfig = { thinkingLevel: "minimal" };
      }

      const body: Record<string, unknown> = {
        systemInstruction: {
          parts: [{ text: params.systemInstruction }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: params.userPrompt }],
          },
        ],
        generationConfig,
      };

      if (params.useGoogleSearch) {
        body.tools = [{ google_search: {} }];
      }
      return body;
    };

    try {
      let res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(buildPayload(true)),
        signal: AbortSignal.timeout(timeoutMs),
      });

      let data = (await res.json()) as GeminiResponse;

      // Se o modelo não aceitar thinkingLevel="minimal", tenta imediatamente sem thinkingConfig
      if (
        !res.ok &&
        res.status === 400 &&
        /thinking/i.test(data.error?.message || "")
      ) {
        res = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(buildPayload(false)),
          signal: AbortSignal.timeout(timeoutMs),
        });
        data = (await res.json()) as GeminiResponse;
      }

      if (!res.ok) {
        const msg = data.error?.message || `Erro HTTP ${res.status} (${candidateModel})`;
        lastError = msg;
        if (
          res.status === 401 ||
          (res.status === 403 && /api key|permission denied/i.test(msg))
        ) {
          throw new Error(msg);
        }
        continue;
      }

      const parts = data.candidates?.[0]?.content?.parts || [];
      const text = parts
        .map((p) => p.text || "")
        .join("\n")
        .trim();

      if (text) {
        lastWorkingModelCache.set(keyHash, candidateModel);
        return { text, lastError: "" };
      }
      lastError = `Resposta vazia do modelo ${candidateModel}.`;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/api key not valid|invalid api key|permission denied/i.test(msg)) {
        throw err;
      }
      lastError = msg;
    }
  }

  return { text: null, lastError };
}

async function callGeminiApiWithMeta(params: {
  systemInstruction: string;
  userPrompt: string;
  useGoogleSearch?: boolean;
  responseMimeType?: "application/json" | "text/plain";
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<{ text: string; usedGoogleSearch: boolean }> {
  const { apiKey, model: configuredModel } = await getGeminiConfig();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY não configurada. Adicione sua chave do Google AI Studio em Configurações / Equipe > Gemini AI (ou no arquivo .env)."
    );
  }

  const candidateModels = await resolveModelChain(apiKey, configuredModel);

  const primary = await invokeGeminiCandidates(apiKey, candidateModels, params);
  if (primary.text) {
    return { text: primary.text, usedGoogleSearch: Boolean(params.useGoogleSearch) };
  }

  // Se Google Search grounding falhou por limitação do plano/modelo, tenta novamente sem a tool
  // e sinaliza usedGoogleSearch = false para o app alertar que exige conferência humana.
  if (params.useGoogleSearch) {
    const fallback = await invokeGeminiCandidates(apiKey, candidateModels.slice(0, 3), {
      ...params,
      useGoogleSearch: false,
      responseMimeType: "application/json",
    });
    if (fallback.text) {
      return { text: fallback.text, usedGoogleSearch: false };
    }
  }

  throw new Error(primary.lastError);
}

async function callGeminiApi(params: {
  systemInstruction: string;
  userPrompt: string;
  useGoogleSearch?: boolean;
  responseMimeType?: "application/json" | "text/plain";
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<string> {
  const res = await callGeminiApiWithMeta(params);
  return res.text;
}

export type DiscoveredLeadCandidate = {
  companyName: string;
  niche: string;
  phone: string;
  city: string;
  state: string;
  address: string | null;
  googleMapsUrl: string | null;
  websiteUrl: string | null;
  hasWebsite: boolean;
  difficulties: string[];
  notes: string | null;
  source?: "osm" | "google_places" | "gemini_web" | "gemini_fallback";
  grounded?: boolean;
};

function extractJsonArray(rawText: string): unknown[] {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("[");
  const end = candidate.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("A resposta da IA não continha uma lista JSON válida de leads.");
  }
  const parsed = JSON.parse(candidate.slice(start, end + 1));
  if (!Array.isArray(parsed)) {
    throw new Error("Formato de lista inválido retornado pela IA.");
  }
  return parsed;
}

export async function prospectLeadsWithGemini(input: {
  state: string;
  city?: string;
  cities?: string[];
  niche: string;
  count: number;
  criteria?: string;
  onlyWhatsApp?: boolean;
  brandName?: string;
}): Promise<DiscoveredLeadCandidate[]> {
  const safeCount = Math.min(25, Math.max(1, Math.floor(input.count)));
  const normalizedCities = Array.from(
    new Set(
      [...(input.cities || []), ...(input.city ? [input.city] : [])]
        .map((c) => c.trim())
        .filter((c) => c.length >= 2)
    )
  ).slice(0, 12);

  const primaryCity = normalizedCities[0] || "São Paulo";
  const citiesLabel =
    normalizedCities.length > 1
      ? `nas cidades de ${normalizedCities.join(", ")} (${input.state})`
      : `em ${primaryCity} - ${input.state}`;

  const whatsappRule = input.onlyWhatsApp
    ? "OBRIGATÓRIO: retorne APENAS empresas que possuam número público de CELULAR / WHATSAPP (11 dígitos com DDD + 9 na frente, ex: 19992334455). NÃO retorne telefones fixos de 8 dígitos (como 3467-4433)."
    : "PRIORIDADE MÁXIMA DE TELEFONE: priorize fortemente empresas que tenham número público de CELULAR / WHATSAPP (11 dígitos com DDD + 9 na frente, ex: 19992334455). Evite telefones fixos (8 dígitos, ex: 3467-4433) sempre que existir número de celular/WhatsApp público no Google, Instagram ou Maps.";

  const brandName = input.brandName || "WOW Systems";
  const systemInstruction = `Você é um pesquisador comercial B2B da agência ${brandName} especializado em prospecção regional no Brasil.
Sua tarefa é buscar empresas reais ${citiesLabel} do nicho "${input.niche}" que sejam boas candidatas para criação ou modernização de sites.
${whatsappRule}
Retorne EXCLUSIVAMENTE um array JSON válido (sem comentários, sem texto extra) com até ${safeCount} objetos neste formato exato:
[
  {
    "companyName": "Nome da empresa",
    "niche": "${input.niche}",
    "phone": "apenas dígitos com DDD, priorizando celular/WhatsApp 11 dígitos ex: 19991234567",
    "city": "Nome exato de uma das cidades pesquisadas",
    "state": "${input.state}",
    "address": "Endereço completo ou null",
    "googleMapsUrl": "https://maps.google.com/?q=...",
    "websiteUrl": "https://... ou null se não possuir site",
    "difficulties": ["Não possui site", "Site Antigo / Lento"],
    "notes": "Breve diagnóstico comercial de 1 frase"
  }
]
Use dificuldades dentre: "Não possui site", "Site Antigo / Lento", "Sem Presença no Google", "Telefone Fixo (Sem WhatsApp)", "Sem WhatsApp".
Distribua os resultados entre as cidades solicitadas quando houver mais de uma cidade.
Nunca invente telefones falsos se encontrar o telefone público real na busca; se não encontrar telefone público, use "" (string vazia) para o usuário revisar.`;

  const userPrompt = `Pesquise empresas do segmento "${input.niche}" localizadas ${citiesLabel} (Brasil), PRIORIZANDO contatos com WhatsApp / celular (9 dígitos após DDD).
Quantidade desejada: ${safeCount}.
Critério adicional do vendedor: ${input.criteria?.trim() || "Priorizar empresas locais com número de WhatsApp/celular ativo e sem site próprio ou com site desatualizado."}.
Retorne somente o JSON array.`;

  const { text: rawText, usedGoogleSearch } = await callGeminiApiWithMeta({
    systemInstruction,
    userPrompt,
    useGoogleSearch: true,
    temperature: 0.3,
    maxOutputTokens: 6500,
  });

  const items = extractJsonArray(rawText);
  const results: DiscoveredLeadCandidate[] = [];
  const geminiSource = usedGoogleSearch ? "gemini_web" : "gemini_fallback";

  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const companyName = String(obj.companyName || "").trim().slice(0, 140);
    if (companyName.length < 2) continue;

    const city = String(obj.city || primaryCity).trim().slice(0, 80) || primaryCity;
    const state = String(obj.state || input.state)
      .trim()
      .toUpperCase()
      .slice(0, 2) || input.state;
    const niche = String(obj.niche || input.niche).trim().slice(0, 80) || input.niche;
    const phone = normalizePhoneDigits(String(obj.phone || ""));
    const address = obj.address ? String(obj.address).trim().slice(0, 240) : null;
    const websiteUrl = sanitizeOptionalUrl(
      typeof obj.websiteUrl === "string" ? obj.websiteUrl : null
    );
    const googleMapsUrl =
      sanitizeOptionalUrl(
        typeof obj.googleMapsUrl === "string" ? obj.googleMapsUrl : null
      ) ??
      `https://maps.google.com/?q=${encodeURIComponent(`${companyName} ${city} ${state}`)}`;

    const rawDiffs = Array.isArray(obj.difficulties)
      ? obj.difficulties
          .map((d) => String(d).trim())
          .filter((d) => d.length > 0 && d.length <= 60)
          .slice(0, 5)
      : [];

    const phoneInfo = classifyBrazilianPhone(phone);
    if (input.onlyWhatsApp && phoneInfo.type !== "MOBILE") {
      continue;
    }

    const cleanedDiffs = rawDiffs.filter(
      (d) => !(phoneInfo.type === "MOBILE" && /fixo|sem whatsapp/i.test(d))
    );
    if (phoneInfo.type === "LANDLINE" && !cleanedDiffs.some((d) => /fixo|whatsapp/i.test(d))) {
      cleanedDiffs.push("Telefone Fixo (Sem WhatsApp)");
    }

    const difficulties =
      cleanedDiffs.length > 0
        ? cleanedDiffs
        : websiteUrl
          ? ["Site Antigo / Lento"]
          : ["Não possui site"];

    const baseNote = obj.notes ? String(obj.notes).trim().slice(0, 440) : null;
    const notes = usedGoogleSearch
      ? baseNote
      : `${baseNote ? `${baseNote} ` : ""}(Sugestão IA sem busca web — conferir no Maps.)`.slice(0, 500);

    results.push({
      companyName,
      niche,
      phone,
      city,
      state,
      address,
      googleMapsUrl,
      websiteUrl,
      hasWebsite: Boolean(websiteUrl),
      difficulties,
      notes,
      source: geminiSource,
      grounded: usedGoogleSearch,
    });
  }

  // Ordena sempre celulares/WhatsApp no topo, depois fixos, depois sem telefone
  results.sort((a, b) => {
    const rank = (p: string) => {
      const t = classifyBrazilianPhone(p).type;
      return t === "MOBILE" ? 2 : t === "LANDLINE" ? 1 : 0;
    };
    return rank(b.phone) - rank(a.phone);
  });

  return results;
}

export async function runSalesCopilotWithGemini(input: {
  mode: "whatsapp" | "objection" | "proposal" | "audit" | "custom";
  prompt: string;
  sellerName: string;
  brandName?: string;
  lead?: {
    companyName: string;
    niche: string;
    city: string;
    state: string;
    difficulties: string[];
    websiteUrl: string | null;
    notes: string | null;
  } | null;
}): Promise<string> {
  const brandName = input.brandName || "WOW Systems";
  const modeGuidance: Record<typeof input.mode, string> = {
    whatsapp:
      `Escreva a 2ª mensagem de WhatsApp seguindo EXATAMENTE esta estrutura direta em 4 parágrafos curtos (sem markdown, sem emojis exagerados, pronta para enviar agora):
1) "Me chamo ${input.sellerName}, sou da ${brandName}!"
2) "Temos um sistema/site desenvolvido especialmente para [nicho do cliente], com [4 a 5 recursos concretos e reais desse nicho]."
3) "Nossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória."
4) "Podemos conversar?"`,
    objection:
      "Crie 2 respostas práticas e empáticas para quebrar objeções comuns (preço, falta de tempo, já uso Instagram) voltadas para fechar o site.",
    proposal:
      "Redija uma proposta comercial clara e direta com escopo, entregáveis, prazo sugerido e chamada para fechamento no WhatsApp.",
    audit:
      "Faça um diagnóstico comercial objetivo destacando as oportunidades perdidas pelo cliente e 3 argumentos concretos de venda.",
    custom:
      `Atenda diretamente ao pedido do vendedor ou gestor de forma prática, estruturada e pronta para uso na agência ${brandName}.`,
  };

  const leadBlock = input.lead
    ? `Dados do Lead selecionado:
- Empresa: ${input.lead.companyName}
- Nicho: ${input.lead.niche}
- Cidade/UF: ${input.lead.city}/${input.lead.state}
- Dificuldades detectadas: ${input.lead.difficulties.join(", ") || "Não informadas"}
- Site atual: ${input.lead.websiteUrl || "Não possui site"}
- Observações internas: ${input.lead.notes || "Nenhuma"}`
    : "Nenhum lead específico vinculado (pedido geral da agência).";

  const systemInstruction = `Você é o Copiloto Comercial de IA da ${brandName} (agência especializada em sites de alta conversão para negócios locais no Brasil).
Vendedor ativo: ${input.sellerName}.
Tom: profissional, direto, natural em português do Brasil, sem exageros nem markdown desnecessário quando for texto de WhatsApp.
Diretriz do modo selecionado: ${modeGuidance[input.mode]}`;

  const userPrompt = `${leadBlock}

Pedido do usuário:
${input.prompt}`;

  return callGeminiApi({
    systemInstruction,
    userPrompt,
    temperature: 0.65,
    maxOutputTokens: 900,
  });
}

/**
 * Remove qualquer script executável ou handler inline como defesa em profundidade
 * (além do sandbox do iframe sem allow-scripts).
 */
export function sanitizeGeneratedPreviewHtml(html: string): string {
  const fenced = html.match(/```(?:html)?\s*([\s\S]*?)```/i);
  const raw = (fenced ? fenced[1] : html).trim();
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

export async function generateSketchHtmlWithGemini(input: {
  companyName: string;
  niche: string;
  city: string;
  phone: string;
  accentColor: string;
  tagline?: string;
  instructions?: string;
  referenceHtml?: string | null;
}): Promise<string> {
  const safeColor = isValidHexColor(input.accentColor) ? input.accentColor : "#E11D48";

  const systemInstruction = `Você é um Web Designer Sênior da WOW Systems.
Crie um documento HTML5 completo, autocontido (com CSS moderno em <style> no <head>, responsivo mobile-first, sem JavaScript) para um esboço de site profissional de alta conversão.
Regras obrigatórias:
1. Retorne APENAS o código HTML completo começando por <!DOCTYPE html> (sem explicações).
2. Design limpo, tipografia moderna (system-ui / Google Fonts), alto contraste, sem texto placeholder em latim (use português do Brasil autêntico para o nicho).
3. Não use tags <script> nem atributos onclick/onload.
4. Destaque a cor primária ${safeColor} com equilíbrio e inclua botão claro de WhatsApp apontando para https://wa.me/55${normalizePhoneDigits(input.phone) || "19999999999"}.
5. Se um esboço de referência de cliente for fornecido, siga fielmente a estrutura visual, ritmo de seções e linguagem estética dele, adaptando 100% do conteúdo e identidade para a nova empresa.`;

  const referenceSection = input.referenceHtml
    ? `\n\nESBOÇO DE REFERÊNCIA BASE (use esta estrutura e estilo como base principal):\n${input.referenceHtml.slice(0, 24_000)}`
    : "";

  const userPrompt = `Crie o esboço completo para:
- Empresa: ${input.companyName}
- Nicho: ${input.niche}
- Cidade: ${input.city}
- Telefone/WhatsApp: ${input.phone}
- Cor de destaque: ${safeColor}
- Subtítulo / Proposta: ${input.tagline || "Adaptar ao nicho com proposta forte de conversão"}
- Instruções adicionais: ${input.instructions || "Foco em conversão rápida via WhatsApp, visual premium e leitura perfeita no celular."}${referenceSection}`;

  const rawHtml = await callGeminiApi({
    systemInstruction,
    userPrompt,
    temperature: 0.55,
  });

  return sanitizeGeneratedPreviewHtml(rawHtml);
}

/**
 * Gera um esboço interativo completo de 6 telas (Vitrine/Cardápio, Configurador, Carrinho,
 * Agendamento/Checkout, Acompanhamento em tempo real e Painel da Loja) via Gemini AI,
 * baseado no padrão de apresentação da WOW Systems e totalmente adaptado em cores, estilo e demanda.
 */
export async function generateMultiScreenSketchWithGemini(input: {
  businessName: string;
  niche: string;
  city: string;
  phone: string;
  demandType: SketchDemandType;
  themeMode: SketchThemeMode;
  primaryColor: string;
  secondaryColor: string;
  tone?: string;
  featuredProducts?: string;
  mainOffer?: string;
  selectedFeatures?: string[];
  instructions?: string;
  referenceNotes?: string | null;
}): Promise<SketchBlueprint> {
  const fallback = buildPresetSketchBlueprint({
    businessName: input.businessName,
    niche: input.niche,
    city: input.city,
    phone: input.phone,
    demandType: input.demandType,
    themeMode: input.themeMode,
    primaryColor: input.primaryColor,
    secondaryColor: input.secondaryColor,
    featuredProducts: input.featuredProducts,
    mainOffer: input.mainOffer,
    tagline: input.instructions?.slice(0, 140),
  });

  const systemInstruction = `Você é o Diretor de Produto e UI/UX Designer da agência WOW Systems.
Sua tarefa é gerar o JSON completo de um protótipo interativo de 6 telas para apresentar ao cliente no WhatsApp, inspirado em apps comerciais brasileiros modernos (Vitrine/Cardápio -> Configurador/Monte seu Pedido -> Carrinho/Resumo -> Agendar/Finalizar -> Acompanhar em Tempo Real -> Painel da Loja).
IMPORTANTE:
- Adapte 100% do conteúdo, produtos/serviços, preços realistas em BRL, sabores/opções, horários, termos e painel do dono ao nicho "${input.niche}", cidade "${input.city}" e demanda "${input.demandType}".
- NÃO copie textos genéricos: crie itens autênticos e específicos para "${input.businessName}" respeitando fielmente o tom de marca, produtos/serviços listados, oferta principal e recursos selecionados no briefing.
- Mantenha rigorosamente a estrutura JSON do modelo abaixo (mesmas chaves e tipos) para renderização imediata.
- Retorne APENAS o objeto JSON válido (sem markdown, sem comentários).

ESTRUTURA JSON OBRIGATÓRIA (mesmas chaves e tipos, compacto):
${JSON.stringify(fallback)}`;

  const userPrompt = `Crie o protótipo multi-telas personalizado para:
- Empresa: ${input.businessName}
- Nicho: ${input.niche}
- Cidade: ${input.city}
- Telefone: ${input.phone}
- Tipo de demanda: ${input.demandType}
- Personalidade / Tom da marca: ${input.tone || "Moderno & Clean"}
- Estilo visual (theme.mode): ${input.themeMode} ("warm" = claro quente vibrante, "clean" = branco minimalista editorial, "dark" = escuro premium)
- Cor primária (theme.primaryColor): ${input.primaryColor}
- Cor secundária (theme.secondaryColor): ${input.secondaryColor}
- Produtos / Serviços principais a destacar: ${input.featuredProducts || "Definir itens autênticos para o nicho"}
- Oferta / Diferencial principal: ${input.mainOffer || "Proposta forte de conversão e agilidade"}
- Recursos obrigatórios selecionados: ${input.selectedFeatures?.length ? input.selectedFeatures.join(", ") : "Fluxo completo de 6 telas"}
- Direcionamento adicional: ${input.instructions || "Criar experiência completa de alta conversão com cara de produto real pronto para lançar."}
${input.referenceNotes ? `- Referência base escolhida: ${input.referenceNotes.slice(0, 1200)}` : ""}

Retorne SOMENTE o JSON válido com todas as chaves preenchidas em português do Brasil.`;

  const rawText = await callGeminiApi({
    systemInstruction,
    userPrompt,
    responseMimeType: "application/json",
    temperature: 0.6,
    maxOutputTokens: 2400,
  });

  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const clean = (fenced ? fenced[1] : rawText).trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("O Gemini não retornou um JSON estruturado válido para o esboço.");
  }

  const parsed = JSON.parse(clean.slice(start, end + 1)) as Partial<SketchBlueprint>;

  const merged: SketchBlueprint = {
    ...fallback,
    ...parsed,
    businessName: String(parsed.businessName || fallback.businessName).slice(0, 120),
    niche: String(parsed.niche || fallback.niche).slice(0, 80),
    city: String(parsed.city || fallback.city).slice(0, 80),
    phone: normalizePhoneDigits(String(parsed.phone || fallback.phone)) || fallback.phone,
    demandType: input.demandType,
    theme: {
      mode:
        parsed.theme?.mode === "warm" ||
        parsed.theme?.mode === "clean" ||
        parsed.theme?.mode === "dark"
          ? parsed.theme.mode
          : input.themeMode,
      primaryColor:
        parsed.theme?.primaryColor && isValidHexColor(parsed.theme.primaryColor)
          ? parsed.theme.primaryColor
          : input.primaryColor,
      secondaryColor:
        parsed.theme?.secondaryColor && isValidHexColor(parsed.theme.secondaryColor)
          ? parsed.theme.secondaryColor
          : input.secondaryColor,
    },
    hero: { ...fallback.hero, ...(parsed.hero || {}) },
    categories:
      Array.isArray(parsed.categories) && parsed.categories.length > 0
        ? parsed.categories.map((c) => String(c).slice(0, 40)).slice(0, 6)
        : fallback.categories,
    catalogItems:
      Array.isArray(parsed.catalogItems) && parsed.catalogItems.length > 0
        ? parsed.catalogItems.slice(0, 8)
        : fallback.catalogItems,
    builder: {
      ...fallback.builder,
      ...(parsed.builder || {}),
      options:
        Array.isArray(parsed.builder?.options) && parsed.builder.options.length > 0
          ? parsed.builder.options.slice(0, 6)
          : fallback.builder.options,
    },
    cart: { ...fallback.cart, ...(parsed.cart || {}) },
    checkout: {
      ...fallback.checkout,
      ...(parsed.checkout || {}),
      modeOptions:
        Array.isArray(parsed.checkout?.modeOptions) &&
        parsed.checkout.modeOptions.length === 2
          ? [String(parsed.checkout.modeOptions[0]), String(parsed.checkout.modeOptions[1])]
          : fallback.checkout.modeOptions,
      days:
        Array.isArray(parsed.checkout?.days) && parsed.checkout.days.length > 0
          ? parsed.checkout.days.slice(0, 5)
          : fallback.checkout.days,
      timeSlots:
        Array.isArray(parsed.checkout?.timeSlots) && parsed.checkout.timeSlots.length > 0
          ? parsed.checkout.timeSlots.slice(0, 6)
          : fallback.checkout.timeSlots,
      paymentMethods:
        Array.isArray(parsed.checkout?.paymentMethods) &&
        parsed.checkout.paymentMethods.length > 0
          ? parsed.checkout.paymentMethods.slice(0, 4)
          : fallback.checkout.paymentMethods,
    },
    tracking: {
      ...fallback.tracking,
      ...(parsed.tracking || {}),
      steps:
        Array.isArray(parsed.tracking?.steps) && parsed.tracking.steps.length > 0
          ? parsed.tracking.steps.slice(0, 5)
          : fallback.tracking.steps,
    },
    ownerPanel: {
      ...fallback.ownerPanel,
      ...(parsed.ownerPanel || {}),
      metrics:
        Array.isArray(parsed.ownerPanel?.metrics) && parsed.ownerPanel.metrics.length > 0
          ? parsed.ownerPanel.metrics.slice(0, 3)
          : fallback.ownerPanel.metrics,
      orders:
        Array.isArray(parsed.ownerPanel?.orders) && parsed.ownerPanel.orders.length > 0
          ? parsed.ownerPanel.orders.slice(0, 3)
          : fallback.ownerPanel.orders,
    },
  };

  return merged;
}
