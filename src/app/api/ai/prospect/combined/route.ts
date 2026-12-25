import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { getBrandMeta } from "@/lib/brand";
import { classifyBrazilianPhone } from "@/lib/constants";
import { checkUserAiRateLimit, prospectLeadsWithGemini } from "@/lib/gemini";
import { searchOsmRealLeads } from "@/lib/osm-places";
import { normalizePhoneDigits, validateSameOrigin } from "@/lib/security";
import { filterOutExistingLeads, normalizeDedupePhone } from "@/services/prospecting";
import type { DiscoveredLeadCandidate } from "@/types/crm";

export const maxDuration = 60;

const combinedSchema = z.object({
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  cities: z.array(z.string().trim().min(2).max(80)).min(1).max(12),
  niche: z.string().trim().min(2).max(80),
  count: z.number().int().min(1).max(25).default(20),
  criteria: z.string().trim().max(300).optional(),
  onlyWithoutSite: z.boolean().optional().default(false),
  onlyWhatsApp: z.boolean().optional().default(false),
  excludeNames: z.array(z.string().trim().max(140)).max(150).optional().default([]),
});

function normalizeNameKey(companyName: string, city: string): string {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  return `${norm(companyName)}|${norm(city)}`;
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const limit = checkUserAiRateLimit(auth.user.id);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Cooldown de proteção ativo. Retomando em ${limit.retryAfterSeconds}s.`,
        retryAfterSeconds: limit.retryAfterSeconds,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = combinedSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Parâmetros inválidos." },
      { status: 400 }
    );
  }

  const {
    state,
    cities,
    niche,
    count,
    criteria,
    onlyWithoutSite,
    onlyWhatsApp,
    excludeNames,
  } = parsed.data;
  const perSourceTarget = Math.min(25, Math.max(8, Math.ceil(count * 0.7)));
  const excludeHint =
    excludeNames.length > 0
      ? ` NÃO repita nenhuma destas empresas já listadas: ${excludeNames.slice(-30).join(", ")}.`
      : "";

  // Executa OpenStreetMap (Mapa Real) e Gemini IA em paralelo priorizando WhatsApp
  const [osmRes, geminiRes] = await Promise.allSettled([
    searchOsmRealLeads({
      state,
      cities: cities.slice(0, 6),
      niche,
      count: perSourceTarget,
      onlyWithoutSite,
      onlyWhatsApp,
      excludeNames,
    }),
    prospectLeadsWithGemini({
      state,
      cities,
      niche,
      count: perSourceTarget,
      onlyWhatsApp,
      brandName: getBrandMeta(auth.user.activeBrand).name,
      criteria: `${
        onlyWithoutSite
          ? `${criteria ? `${criteria}. ` : ""}Priorizar empresas sem site próprio.`
          : criteria || ""
      }${excludeHint}`.trim() || undefined,
    }),
  ]);

  const osmLeads = osmRes.status === "fulfilled" ? osmRes.value : [];
  const geminiRaw = geminiRes.status === "fulfilled" ? geminiRes.value : [];
  const geminiLeads = onlyWithoutSite
    ? geminiRaw.filter((l) => !l.hasWebsite)
    : geminiRaw;

  const merged: Array<{
    item: DiscoveredLeadCandidate;
    source: "osm" | "gemini";
    phoneRank: number;
  }> = [];
  const seenNames = new Set<string>(
    excludeNames.map((n) => n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, ""))
  );
  const seenPhones = new Set<string>();

  const pushUnique = (list: DiscoveredLeadCandidate[], source: "osm" | "gemini") => {
    for (const item of list) {
      const nameKey = normalizeNameKey(item.companyName, item.city);
      const pureNameKey = item.companyName
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "");
      const digits = normalizePhoneDigits(item.phone);
      const phoneInfo = classifyBrazilianPhone(digits);
      if (onlyWhatsApp && phoneInfo.type !== "MOBILE") continue;
      const phoneKey = phoneInfo.type !== "NONE" ? normalizeDedupePhone(digits) : null;
      const phoneRank =
        phoneInfo.type === "MOBILE" ? 2 : phoneInfo.type === "LANDLINE" ? 1 : 0;

      if (seenNames.has(nameKey) || seenNames.has(pureNameKey)) continue;
      if (phoneKey && seenPhones.has(phoneKey)) continue;

      seenNames.add(nameKey);
      seenNames.add(pureNameKey);
      if (phoneKey) seenPhones.add(phoneKey);

      // Garante tag correta de Fixo vs WhatsApp também nos leads vindos da IA
      const cleanDiffs = item.difficulties.filter(
        (d) =>
          !(
            phoneInfo.type === "MOBILE" &&
            /fixo|sem whatsapp/i.test(d)
          )
      );
      if (
        phoneInfo.type === "LANDLINE" &&
        !cleanDiffs.some((d) => /fixo|whatsapp/i.test(d))
      ) {
        cleanDiffs.push("Telefone Fixo (Sem WhatsApp)");
      }

      merged.push({
        item: {
          ...item,
          difficulties: cleanDiffs,
          source: item.source ?? (source === "osm" ? "osm" : "gemini_web"),
          grounded: item.grounded ?? (source === "osm"),
        },
        source,
        phoneRank,
      });
    }
  };

  // Intercala resultados priorizando empresas com Celular/WhatsApp real + sem site
  pushUnique(osmLeads, "osm");
  pushUnique(geminiLeads, "gemini");

  merged.sort((a, b) => {
    if (a.phoneRank !== b.phoneRank) return b.phoneRank - a.phoneRank;
    if (a.item.hasWebsite !== b.item.hasWebsite) return a.item.hasWebsite ? 1 : -1;
    return 0;
  });

  const { fresh: freshMerged } = await filterOutExistingLeads(
    merged.map((x) => x.item),
    auth.user.activeBrand
  );
  const freshSet = new Set(freshMerged);
  const finalItems = merged.filter((x) => freshSet.has(x.item)).slice(0, count);
  if (finalItems.length === 0) {
    const errDetail =
      geminiRes.status === "rejected"
        ? geminiRes.reason instanceof Error
          ? geminiRes.reason.message
          : ""
        : "";
    return NextResponse.json(
      {
        error:
          errDetail ||
          "Nenhuma empresa encontrada nessa combinação. Tente outro nicho ou cidade.",
      },
      { status: 404 }
    );
  }

  const osmCount = finalItems.filter((x) => x.source === "osm").length;
  const geminiCount = finalItems.filter((x) => x.source === "gemini").length;

  return NextResponse.json({
    candidates: finalItems.map((x) => x.item),
    stats: { osmCount, geminiCount, total: finalItems.length },
  });
}
