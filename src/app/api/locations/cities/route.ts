import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { BR_STATES, normalizeText, type BrStateUf } from "@/lib/constants";
import { prisma } from "@/lib/prisma";

interface IbgeCityRaw {
  nome?: string;
  microrregiao?: {
    mesorregiao?: {
      UF?: {
        sigla?: string;
      };
    };
  };
  "regiao-imediata"?: {
    "regiao-intermediaria"?: {
      UF?: {
        sigla?: string;
      };
    };
  };
}

export interface BrazilCityOption {
  city: string;
  state: string;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
const DB_LOCATIONS_TTL_MS = 60 * 1000; // 1 minuto
const stateCitiesCache = new Map<string, { cities: string[]; cachedAt: number }>();
let allBrazilCache: { items: BrazilCityOption[]; cachedAt: number } | null = null;
const dbLocationsCacheByBrand = new Map<
  string,
  { items: BrazilCityOption[]; cachedAt: number }
>();

async function getCachedDbLocations(brand: string): Promise<BrazilCityOption[]> {
  const cached = dbLocationsCacheByBrand.get(brand);
  if (cached && Date.now() - cached.cachedAt < DB_LOCATIONS_TTL_MS) {
    return cached.items;
  }
  const rows = await prisma.lead.findMany({
    where: { brand },
    distinct: ["city", "state"],
    select: { city: true, state: true },
  });
  dbLocationsCacheByBrand.set(brand, { items: rows, cachedAt: Date.now() });
  return rows;
}

// Fallback imediato cobrindo todos os 27 estados (caso a API do IBGE oscile)
const FALLBACK_CITIES_BY_STATE: Record<BrStateUf, string[]> = {
  AC: ["Rio Branco", "Cruzeiro do Sul", "Sena Madureira", "Tarauacá"],
  AL: ["Maceió", "Arapiraca", "Rio Largo", "Palmeira dos Índios"],
  AP: ["Macapá", "Santana", "Laranjal do Jari", "Oiapoque"],
  AM: ["Manaus", "Parintins", "Itacoatiara", "Manacapuru"],
  BA: ["Salvador", "Feira de Santana", "Vitória da Conquista", "Camaçari", "Ilhéus", "Itabuna", "Juazeiro", "Lauro de Freitas"],
  CE: ["Fortaleza", "Caucaia", "Juazeiro do Norte", "Maracanaú", "Sobral", "Crato"],
  DF: ["Brasília", "Taguatinga", "Ceilândia", "Águas Claras", "Gama"],
  ES: ["Vitória", "Vila Velha", "Serra", "Cariacica", "Cachoeiro de Itapemirim", "Linhares"],
  GO: ["Goiânia", "Aparecida de Goiânia", "Anápolis", "Rio Verde", "Luziânia", "Águas Lindas de Goiás"],
  MA: ["São Luís", "Imperatriz", "São José de Ribamar", "Timon", "Caxias"],
  MT: ["Cuiabá", "Várzea Grande", "Rondonópolis", "Sinop", "Tangará da Serra", "Sorriso"],
  MS: ["Campo Grande", "Dourados", "Três Lagoas", "Corumbá", "Ponta Porã"],
  MG: ["Belo Horizonte", "Uberlândia", "Contagem", "Juiz de Fora", "Betim", "Montes Claros", "Uberaba", "Ribeirão das Neves", "Governador Valadares", "Ipatinga", "Poços de Caldas"],
  PA: ["Belém", "Ananindeua", "Santarém", "Marabá", "Parauapebas", "Castanhal"],
  PB: ["João Pessoa", "Campina Grande", "Santa Rita", "Patos", "Bayeux"],
  PR: ["Curitiba", "Londrina", "Maringá", "Ponta Grossa", "Cascavel", "São José dos Pinhais", "Foz do Iguaçu", "Colombo", "Guarapuava"],
  PE: ["Recife", "Jaboatão dos Guararapes", "Olinda", "Caruaru", "Petrolina", "Paulista", "Cabo de Santo Agostinho"],
  PI: ["Teresina", "Parnaíba", "Picos", "Piripiri", "Floriano"],
  RJ: ["Rio de Janeiro", "São Gonçalo", "Duque de Caxias", "Nova Iguaçu", "Niterói", "Belford Roxo", "Campos dos Goytacazes", "Petrópolis", "Volta Redonda", "Macaé", "Cabo Frio"],
  RN: ["Natal", "Mossoró", "Parnamirim", "São Gonçalo do Amarante", "Macaíba"],
  RS: ["Porto Alegre", "Caxias do Sul", "Canoas", "Pelotas", "Santa Maria", "Gravataí", "Novo Hamburgo", "Passo Fundo", "São Leopoldo"],
  RO: ["Porto Velho", "Ji-Paraná", "Ariquemes", "Vilhena", "Cacoal"],
  RR: ["Boa Vista", "Rorainópolis", "Caracaraí", "Cantá"],
  SC: ["Florianópolis", "Joinville", "Blumenau", "São José", "Chapecó", "Itajaí", "Criciúma", "Balneário Camboriú", "Jaraguá do Sul", "Lages"],
  SP: ["São Paulo", "Guarulhos", "Campinas", "São Bernardo do Campo", "Santo André", "Osasco", "Sorocaba", "Ribeirão Preto", "São José dos Campos", "Santos", "Piracicaba", "Americana", "Santa Bárbara d'Oeste", "Nova Odessa", "Sumaré", "Limeira", "Jundiaí", "Bauru", "São José do Rio Preto", "Mogi das Cruzes", "Indaiatuba", "Barueri"],
  SE: ["Aracaju", "Nossa Senhora do Socorro", "Lagarto", "Itabaiana", "São Cristóvão"],
  TO: ["Palmas", "Araguaína", "Gurupi", "Porto Nacional", "Paraíso do Tocantins"],
};

const VALID_UFS = new Set<string>(BR_STATES);

async function fetchIbgeCitiesByState(uf: BrStateUf): Promise<{ cities: string[]; source: "ibge" | "fallback" }> {
  const cached = stateCitiesCache.get(uf);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return { cities: cached.cities, source: "ibge" };
  }

  try {
    const res = await fetch(
      `https://servicodados.ibge.gov.br/api/v1/localidades/estados/${uf}/municipios?orderBy=nome`,
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(7000),
      }
    );

    if (!res.ok) {
      throw new Error(`IBGE HTTP ${res.status}`);
    }

    const raw = (await res.json()) as IbgeCityRaw[];
    const cities = Array.from(
      new Set(
        raw
          .map((item) => item.nome?.trim())
          .filter((name): name is string => Boolean(name && name.length >= 2))
      )
    ).sort((a, b) => a.localeCompare(b, "pt-BR"));

    if (cities.length > 0) {
      stateCitiesCache.set(uf, { cities, cachedAt: Date.now() });
      return { cities, source: "ibge" };
    }
  } catch {
    // fallback silencioso abaixo
  }

  return {
    cities: [...(FALLBACK_CITIES_BY_STATE[uf] || [])].sort((a, b) => a.localeCompare(b, "pt-BR")),
    source: "fallback",
  };
}

async function fetchAllIbgeCities(): Promise<{ items: BrazilCityOption[]; source: "ibge" | "fallback" }> {
  if (allBrazilCache && Date.now() - allBrazilCache.cachedAt < CACHE_TTL_MS) {
    return { items: allBrazilCache.items, source: "ibge" };
  }

  try {
    const res = await fetch(
      "https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome",
      {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(9000),
      }
    );

    if (!res.ok) {
      throw new Error(`IBGE HTTP ${res.status}`);
    }

    const raw = (await res.json()) as IbgeCityRaw[];
    const items: BrazilCityOption[] = [];
    for (const item of raw) {
      const city = item.nome?.trim();
      const uf =
        item.microrregiao?.mesorregiao?.UF?.sigla ||
        item["regiao-imediata"]?.["regiao-intermediaria"]?.UF?.sigla;
      if (city && uf && VALID_UFS.has(uf)) {
        items.push({ city, state: uf });
      }
    }

    if (items.length > 0) {
      allBrazilCache = { items, cachedAt: Date.now() };
      return { items, source: "ibge" };
    }
  } catch {
    // fallback abaixo
  }

  const fallbackItems: BrazilCityOption[] = [];
  for (const uf of BR_STATES) {
    for (const city of FALLBACK_CITIES_BY_STATE[uf] || []) {
      fallbackItems.push({ city, state: uf });
    }
  }
  fallbackItems.sort((a, b) => a.city.localeCompare(b.city, "pt-BR"));
  return { items: fallbackItems, source: "fallback" };
}

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const { searchParams } = new URL(request.url);
  const rawState = (searchParams.get("state") || "TODOS").trim().toUpperCase();
  const q = (searchParams.get("q") || "").trim();
  const normalizedQ = normalizeText(q);

  // Busca cidades já existentes no banco para a marca ativa (cache de 60s)
  const dbLocations = await getCachedDbLocations(auth.user.activeBrand);
  const cacheHeaders = { "Cache-Control": "private, max-age=300" };

  // Caso 1: Estado específico (UF válida entre os 27 estados)
  if (rawState !== "TODOS" && VALID_UFS.has(rawState)) {
    const uf = rawState as BrStateUf;
    const { cities: ibgeCities, source } = await fetchIbgeCitiesByState(uf);
    const dbCitiesForUf = dbLocations
      .filter((loc) => loc.state.toUpperCase() === uf)
      .map((loc) => loc.city);

    const merged = Array.from(new Set([...ibgeCities, ...dbCitiesForUf])).sort((a, b) =>
      a.localeCompare(b, "pt-BR")
    );

    const filtered = normalizedQ
      ? merged.filter((city) => normalizeText(city).includes(normalizedQ))
      : merged;

    return NextResponse.json(
      {
        state: uf,
        source,
        total: merged.length,
        items: filtered.map((city) => ({ city, state: uf })),
      },
      { headers: cacheHeaders }
    );
  }

  // Caso 2: Brasil inteiro (TODOS) com termo de busca -> pesquisa nos 5.570 municípios do IBGE
  if (normalizedQ.length >= 2) {
    const { items: allCities, source } = await fetchAllIbgeCities();
    const keySet = new Set<string>();
    const matches: BrazilCityOption[] = [];

    const pushIfMatches = (item: BrazilCityOption) => {
      const key = `${normalizeText(item.city)}|${item.state}`;
      if (keySet.has(key)) return;
      if (
        normalizeText(item.city).includes(normalizedQ) ||
        item.state.toLowerCase() === normalizedQ
      ) {
        keySet.add(key);
        matches.push(item);
      }
    };

    // Prioriza cidades que já têm leads no banco e depois completa com os 5.570 municípios do Brasil
    for (const loc of dbLocations) {
      pushIfMatches({ city: loc.city, state: loc.state.toUpperCase() });
    }
    for (const item of allCities) {
      pushIfMatches(item);
      if (matches.length >= 80) break;
    }

    return NextResponse.json(
      {
        state: "TODOS",
        source,
        total: allCities.length,
        items: matches,
      },
      { headers: cacheHeaders }
    );
  }

  // Caso 3: Brasil inteiro (TODOS) sem busca -> cidades do banco + capitais de todos os 27 estados
  const capitals: BrazilCityOption[] = BR_STATES.map((uf) => ({
    city: FALLBACK_CITIES_BY_STATE[uf][0],
    state: uf,
  }));

  const uniqueMap = new Map<string, BrazilCityOption>();
  for (const loc of dbLocations) {
    const state = loc.state.toUpperCase();
    uniqueMap.set(`${normalizeText(loc.city)}|${state}`, { city: loc.city, state });
  }
  for (const cap of capitals) {
    const key = `${normalizeText(cap.city)}|${cap.state}`;
    if (!uniqueMap.has(key)) {
      uniqueMap.set(key, cap);
    }
  }

  const items = Array.from(uniqueMap.values()).sort((a, b) =>
    a.city.localeCompare(b.city, "pt-BR")
  );

  return NextResponse.json(
    {
      state: "TODOS",
      source: "capitals_and_crm",
      total: 5570,
      items,
    },
    { headers: cacheHeaders }
  );
}
