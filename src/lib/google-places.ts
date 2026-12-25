import { prisma } from "@/lib/prisma";
import { classifyBrazilianPhone } from "@/lib/constants";
import { decryptSettingValue, maskApiKey } from "@/lib/gemini";
import { normalizePhoneDigits, sanitizeOptionalUrl } from "@/lib/security";
import type { DiscoveredLeadCandidate } from "@/types/crm";

export async function getGooglePlacesConfig(): Promise<{
  apiKey: string | null;
  source: "db" | "env" | "none";
  maskedKey: string | null;
}> {
  const row = await prisma.appSetting
    .findUnique({ where: { key: "GOOGLE_PLACES_API_KEY" } })
    .catch(() => null);

  if (row?.value) {
    const decrypted = decryptSettingValue(row.value);
    if (decrypted && decrypted.length >= 10) {
      return { apiKey: decrypted, source: "db", maskedKey: maskApiKey(decrypted) };
    }
  }

  const envKey = process.env.GOOGLE_PLACES_API_KEY?.trim();
  if (envKey && envKey.length >= 10) {
    return { apiKey: envKey, source: "env", maskedKey: maskApiKey(envKey) };
  }

  return { apiKey: null, source: "none", maskedKey: null };
}

type GooglePlaceItem = {
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  rating?: number;
  userRatingCount?: number;
};

export async function searchGooglePlacesLeads(params: {
  cities: string[];
  state: string;
  niche: string;
  count: number;
  onlyWithoutSite?: boolean;
  onlyWhatsApp?: boolean;
}): Promise<DiscoveredLeadCandidate[]> {
  const { apiKey } = await getGooglePlacesConfig();
  if (!apiKey) {
    throw new Error(
      "Chave da Google Places API não configurada. O Admin pode adicioná-la em Configurações → IA & Integrações."
    );
  }

  const targetCount = Math.min(25, Math.max(1, params.count));
  const citiesList = params.cities.slice(0, 6);
  const perCity = Math.max(5, Math.ceil((targetCount * 1.4) / Math.max(1, citiesList.length)));

  const results: DiscoveredLeadCandidate[] = [];
  const seenKeys = new Set<string>();

  for (const city of citiesList) {
    if (results.length >= targetCount) break;

    const textQuery = `${params.niche} em ${city}, ${params.state}, Brasil`;
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.googleMapsUri,places.rating,places.userRatingCount",
      },
      body: JSON.stringify({
        textQuery,
        languageCode: "pt-BR",
        regionCode: "BR",
        maxResultCount: Math.min(20, perCity),
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Google Places API retornou erro ${res.status}. Verifique se a Places API (New) está ativada e com faturamento/crédito ativo no Google Cloud. ${errText.slice(0, 140)}`
      );
    }

    const data = (await res.json()) as { places?: GooglePlaceItem[] };
    for (const place of data.places ?? []) {
      if (results.length >= targetCount) break;
      const companyName = place.displayName?.text?.trim();
      if (!companyName) continue;

      const rawPhone = place.nationalPhoneNumber || place.internationalPhoneNumber || "";
      const phone = normalizePhoneDigits(rawPhone);
      if (!phone || phone.length < 8) continue;

      const websiteUrl = sanitizeOptionalUrl(place.websiteUri);
      const hasWebsite = Boolean(websiteUrl);
      if (params.onlyWithoutSite && hasWebsite) continue;

      const dedupeKey = `${phone.slice(-10)}|${companyName.toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const difficulties: string[] = [];
      if (!hasWebsite) {
        difficulties.push("Não possui site");
      } else {
        difficulties.push("Site Antigo / Lento");
      }
      const phoneInfo = classifyBrazilianPhone(phone);
      if (params.onlyWhatsApp && phoneInfo.type !== "MOBILE") continue;
      if (phoneInfo.type === "LANDLINE") {
        difficulties.push("Telefone Fixo (Sem WhatsApp)");
      } else if (phoneInfo.type === "NONE") {
        difficulties.push("Sem WhatsApp");
      }
      if (typeof place.rating === "number" && place.rating < 4.3) {
        difficulties.push(`Nota ${place.rating.toFixed(1)} no Google`);
      }
      if (typeof place.userRatingCount === "number" && place.userRatingCount < 25) {
        difficulties.push("Pouca presença no Google");
      }

      const ratingNote =
        typeof place.rating === "number"
          ? `Google Maps: ${place.rating.toFixed(1)}★ (${place.userRatingCount ?? 0} avaliações).`
          : "Verificado via Google Places API.";

      results.push({
        companyName: companyName.slice(0, 140),
        niche: params.niche.slice(0, 80),
        phone,
        city,
        state: params.state.toUpperCase(),
        address: place.formattedAddress?.slice(0, 240) || null,
        googleMapsUrl:
          sanitizeOptionalUrl(place.googleMapsUri) ??
          `https://maps.google.com/?q=${encodeURIComponent(`${companyName} ${city} ${params.state}`)}`,
        websiteUrl,
        hasWebsite,
        difficulties,
        notes: ratingNote,
        source: "google_places",
        grounded: true,
      });
    }
  }

  results.sort((a, b) => {
    const rank = (p: string) => {
      const t = classifyBrazilianPhone(p).type;
      return t === "MOBILE" ? 2 : t === "LANDLINE" ? 1 : 0;
    };
    return rank(b.phone) - rank(a.phone);
  });

  return results;
}
