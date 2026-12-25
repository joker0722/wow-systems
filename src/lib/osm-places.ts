import { classifyBrazilianPhone } from "@/lib/constants";
import { normalizePhoneDigits, sanitizeOptionalUrl } from "@/lib/security";
import type { DiscoveredLeadCandidate } from "@/types/crm";

type OsmTagFilter = {
  key: string;
  valueRegex: string;
};

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

const cityBboxCache = new Map<
  string,
  { south: number; west: number; north: number; east: number }
>();
let lastNominatimCallAt = 0;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mapNicheToOsmFilters(niche: string): OsmTagFilter[] {
  const n = niche
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

  if (/(adega|bebida|distribuidora|cervej|vinho|conveni)/.test(n)) {
    return [
      { key: "shop", valueRegex: "alcohol|beverages|wine|convenience" },
      { key: "amenity", valueRegex: "bar|pub" },
    ];
  }
  if (/(restaurante|pizza|hamburg|lanche|delivery|salgado|churras|sushi|comida|cafe|padaria|acai|doceria|confeitaria)/.test(n)) {
    return [
      { key: "amenity", valueRegex: "restaurant|fast_food|cafe|ice_cream|food_court" },
      { key: "shop", valueRegex: "bakery|pastry|confectionery" },
    ];
  }
  if (/(barbearia|salao|estetica|beleza|cabelereir|manicure|spa)/.test(n)) {
    return [
      { key: "shop", valueRegex: "hairdresser|beauty|cosmetics|massage" },
    ];
  }
  if (/(odonto|dentista)/.test(n)) {
    return [
      { key: "amenity", valueRegex: "dentist|clinic" },
      { key: "healthcare", valueRegex: "dentist|clinic" },
    ];
  }
  if (/(clinica|fisio|medic|saude|laboratorio|psicolog|nutri)/.test(n)) {
    return [
      { key: "amenity", valueRegex: "clinic|doctors|hospital|pharmacy" },
      { key: "healthcare", valueRegex: "clinic|doctor|physiotherapist|laboratory|optometrist" },
    ];
  }
  if (/(oficina|mecanica|auto|funilaria|borracharia|estetica automotiva|lava)/.test(n)) {
    return [
      { key: "shop", valueRegex: "car_repair|car_parts|tyres|motorcycle_repair" },
      { key: "amenity", valueRegex: "car_wash" },
    ];
  }
  if (/(pet|veterin|racao)/.test(n)) {
    return [
      { key: "shop", valueRegex: "pet|pet_grooming" },
      { key: "amenity", valueRegex: "veterinary" },
    ];
  }
  if (/(academia|fitness|crossfit|pilates|personal)/.test(n)) {
    return [
      { key: "leisure", valueRegex: "fitness_centre|sports_centre" },
    ];
  }
  if (/(mercado|supermercado|acougue|hortifruti|mercearia)/.test(n)) {
    return [
      { key: "shop", valueRegex: "supermarket|greengrocer|butcher|convenience|general" },
    ];
  }
  if (/(farmacia|drogaria)/.test(n)) {
    return [{ key: "amenity", valueRegex: "pharmacy" }];
  }
  if (/(hotel|pousada|hospedagem)/.test(n)) {
    return [{ key: "tourism", valueRegex: "hotel|guest_house|hostel|motel" }];
  }
  if (/(imobiliaria|advocacia|contabilidade|escritorio|seguro)/.test(n)) {
    return [{ key: "office", valueRegex: "estate_agent|lawyer|accountant|insurance|company" }];
  }
  if (/(loja|roupa|calcado|otica|joalheria|movel|eletronico|celular|informatica|material)/.test(n)) {
    return [
      {
        key: "shop",
        valueRegex:
          "clothes|shoes|optician|jewelry|furniture|electronics|mobile_phone|computer|hardware|doityourself",
      },
    ];
  }

  // Fallback abrangente para qualquer nicho local
  return [
    { key: "shop", valueRegex: ".+" },
    { key: "amenity", valueRegex: "restaurant|fast_food|cafe|clinic|dentist|veterinary|pharmacy" },
  ];
}

type NominatimResult = {
  boundingbox?: [string, string, string, string]; // [south, north, west, east]
};

async function geocodeCityBbox(
  city: string,
  state: string
): Promise<{ south: number; west: number; north: number; east: number } | null> {
  const cacheKey = `${city.toLowerCase()}|${state.toUpperCase()}`;
  const cached = cityBboxCache.get(cacheKey);
  if (cached) return cached;

  // Respeita limite de 1 requisição por segundo do Nominatim (evita erro 429)
  const elapsed = Date.now() - lastNominatimCallAt;
  if (elapsed < 1100) {
    await sleepMs(1100 - elapsed);
  }
  lastNominatimCallAt = Date.now();

  const url = `https://nominatim.openstreetmap.org/search?city=${encodeURIComponent(
    city
  )}&state=${encodeURIComponent(state)}&country=Brazil&format=jsonv2&limit=1`;

  const res = await fetch(url, {
    headers: {
      "User-Agent": "WOW-Systems-CRM/1.0 (https://wowsystems.vercel.app)",
      "Accept-Language": "pt-BR,pt;q=0.9",
    },
    signal: AbortSignal.timeout(10_000),
  });

  if (!res.ok) return null;
  const data = (await res.json()) as NominatimResult[];
  const bb = data[0]?.boundingbox;
  if (!bb || bb.length !== 4) return null;

  const south = Number(bb[0]);
  const north = Number(bb[1]);
  const west = Number(bb[2]);
  const east = Number(bb[3]);
  if ([south, north, west, east].some((v) => Number.isNaN(v))) return null;

  // Limita bounding box gigante (ex: municípios enormes da Amazônia) para consulta rápida (~25km ao redor do centro)
  const centerLat = (south + north) / 2;
  const centerLon = (west + east) / 2;
  const maxSpan = 0.28;
  const resolved = {
    south: Math.max(south, centerLat - maxSpan),
    north: Math.min(north, centerLat + maxSpan),
    west: Math.max(west, centerLon - maxSpan),
    east: Math.min(east, centerLon + maxSpan),
  };
  cityBboxCache.set(cacheKey, resolved);
  return resolved;
}

type OverpassElement = {
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

async function runOverpassQuery(query: string): Promise<OverpassElement[]> {
  let lastError: Error | null = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          "User-Agent": "WOW-Systems-CRM/1.0 (https://wowsystems.vercel.app)",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(22_000),
      });
      if (!res.ok) {
        lastError = new Error(`Overpass ${res.status}`);
        continue;
      }
      const data = (await res.json()) as { elements?: OverpassElement[] };
      return data.elements ?? [];
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Erro Overpass");
    }
  }
  throw lastError ?? new Error("Servidores do OpenStreetMap indisponíveis no momento.");
}

export async function searchOsmRealLeads(params: {
  cities: string[];
  state: string;
  niche: string;
  count: number;
  onlyWithoutSite?: boolean;
  onlyWhatsApp?: boolean;
  excludeNames?: string[];
}): Promise<DiscoveredLeadCandidate[]> {
  const targetCount = Math.min(100, Math.max(1, params.count));
  const citiesList = params.cities.slice(0, 6);
  const filters = mapNicheToOsmFilters(params.niche);

  const collected: Array<{
    candidate: DiscoveredLeadCandidate;
    phoneRank: number;
  }> = [];
  const seen = new Set<string>(
    (params.excludeNames ?? []).map((n) => n.trim().toLowerCase())
  );

  for (const city of citiesList) {
    const bbox = await geocodeCityBbox(city, params.state);
    if (!bbox) continue;

    const bboxStr = `${bbox.south.toFixed(5)},${bbox.west.toFixed(5)},${bbox.north.toFixed(5)},${bbox.east.toFixed(5)}`;
    const clauses = filters
      .map(
        (f) =>
          `node["name"]["${f.key}"~"${f.valueRegex}"](${bboxStr});way["name"]["${f.key}"~"${f.valueRegex}"](${bboxStr});`
      )
      .join("");

    const query = `[out:json][timeout:18];(${clauses});out center tags 260;`;
    let elements: OverpassElement[] = [];
    try {
      elements = await runOverpassQuery(query);
    } catch (err) {
      if (collected.length > 0) {
        // Preserva os leads já coletados das cidades anteriores em caso de timeout parcial
        continue;
      }
      throw err;
    }

    for (const el of elements) {
      const tags = el.tags ?? {};
      const companyName = tags.name?.trim();
      if (!companyName || companyName.length < 2) continue;
      if (seen.has(companyName.toLowerCase())) continue;

      const rawWebsite = (tags.website || tags["contact:website"] || tags.url || "").trim();
      const candidateWebsite = rawWebsite
        ? /^https?:\/\//i.test(rawWebsite)
          ? rawWebsite.slice(0, 500)
          : `https://${rawWebsite}`.slice(0, 500)
        : null;
      const websiteUrl = sanitizeOptionalUrl(candidateWebsite);
      const hasWebsite = Boolean(websiteUrl);

      if (params.onlyWithoutSite && hasWebsite) continue;

      const rawPhone =
        tags["contact:whatsapp"] ||
        tags.phone ||
        tags["contact:phone"] ||
        tags["phone:mobile"] ||
        "";
      const digits = normalizePhoneDigits(rawPhone);
      const phoneInfo = classifyBrazilianPhone(digits);
      const hasExplicitWhatsApp = Boolean(tags["contact:whatsapp"]);
      const isWhatsAppMobile = phoneInfo.type === "MOBILE" || hasExplicitWhatsApp;
      if (params.onlyWhatsApp && !isWhatsAppMobile) continue;

      const hasPhone = phoneInfo.type !== "NONE";
      const phoneRank = isWhatsAppMobile ? 2 : phoneInfo.type === "LANDLINE" ? 1 : 0;

      const dedupeKey = `${companyName.toLowerCase()}|${city.toLowerCase()}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const street = tags["addr:street"]?.trim();
      const houseNum = tags["addr:housenumber"]?.trim();
      const suburb = tags["addr:suburb"]?.trim() || tags["addr:neighbourhood"]?.trim();
      const addressParts = [
        street ? (houseNum ? `${street}, ${houseNum}` : street) : null,
        suburb || null,
      ].filter(Boolean);
      const address = addressParts.length > 0 ? addressParts.join(" — ").slice(0, 240) : null;

      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      const googleMapsUrl =
        typeof lat === "number" && typeof lon === "number"
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${companyName} ${city} ${params.state}`
            )}&center=${lat.toFixed(6)},${lon.toFixed(6)}`
          : `https://maps.google.com/?q=${encodeURIComponent(
              `${companyName} ${city} ${params.state}`
            )}`;

      const difficulties: string[] = [];
      if (!hasWebsite) {
        difficulties.push("Não possui site");
      } else {
        difficulties.push("Site Antigo / Lento");
      }
      if (phoneInfo.type === "LANDLINE") {
        difficulties.push("Telefone Fixo (Sem WhatsApp)");
      } else if (phoneInfo.type === "NONE") {
        difficulties.push("Sem WhatsApp");
      }

      const extraNotes = [
        "Verificado via Mapa Real (OpenStreetMap).",
        tags["contact:instagram"] ? `Instagram: ${tags["contact:instagram"]}` : null,
        tags.opening_hours ? `Horário: ${tags.opening_hours}` : null,
        phoneInfo.type === "LANDLINE"
          ? "Número cadastrado é telefone fixo (verifique se possui WhatsApp Business ou ligue)."
          : !hasPhone
            ? "Telefone não cadastrado no mapa — clique no Google Maps para ver o número."
            : null,
      ]
        .filter(Boolean)
        .join(" ");

      collected.push({
        phoneRank,
        candidate: {
          companyName: companyName.slice(0, 140),
          niche: params.niche.slice(0, 80),
          phone: hasPhone ? digits : "",
          city,
          state: params.state.toUpperCase(),
          address,
          googleMapsUrl,
          websiteUrl,
          hasWebsite,
          difficulties,
          notes: extraNotes.slice(0, 600),
          source: "osm",
          grounded: true,
        },
      });
    }
  }

  // Prioriza celulares/WhatsApp primeiro, depois fixos, depois sem telefone; e sem site acima de com site
  collected.sort((a, b) => {
    if (a.phoneRank !== b.phoneRank) return b.phoneRank - a.phoneRank;
    if (a.candidate.hasWebsite !== b.candidate.hasWebsite) {
      return a.candidate.hasWebsite ? 1 : -1;
    }
    return a.candidate.companyName.localeCompare(b.candidate.companyName, "pt-BR");
  });

  return collected.slice(0, targetCount).map((item) => item.candidate);
}
