import { prisma } from "@/lib/prisma";
import type { BrandKey } from "@/lib/brand";
import {
  normalizePhoneDigits,
  sanitizeControlChars,
  sanitizeOptionalUrl,
} from "@/lib/security";
import { BR_STATES } from "@/lib/constants";
import { attachOriginToNotes } from "@/lib/lead-quality";

export const LEAD_EXPIRATION_HOURS = 24;

export interface RawProspectInput {
  companyName: string;
  niche: string;
  phone: string;
  city: string;
  state: string;
  address?: string | null;
  googleMapsUrl?: string | null;
  difficulties?: string[];
  hasWebsite?: boolean;
  websiteUrl?: string | null;
  notes?: string | null;
}

export interface ProspectingProvider {
  readonly name: string;
  searchRegion(params: {
    state: string;
    cities: string[];
    niche?: string;
  }): Promise<RawProspectInput[]>;
}

/**
 * Stub modular preparado para futura integração com Google Places API (New).
 * Basta configurar GOOGLE_PLACES_API_KEY e implementar o mapeamento de resposta.
 */
export class GooglePlacesProspectingProvider implements ProspectingProvider {
  readonly name = "google-places";

  async searchRegion(params: {
    state: string;
    cities: string[];
    niche?: string;
  }): Promise<RawProspectInput[]> {
    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) {
      throw new Error(
        `Integração Google Places API não configurada para ${params.state} (${params.cities.join(", ")}). Defina GOOGLE_PLACES_API_KEY no ambiente.`
      );
    }
    // Ponto de extensão pronto para chamada HTTP a https://places.googleapis.com/v1/places:searchText
    return [];
  }
}

const lastExpirationCheckByScope = new Map<string, number>();
const EXPIRATION_CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutos

/**
 * Devolve automaticamente para a fila livre (DISPONIVEL) qualquer lead que foi
 * assumido há mais de 24 horas e ainda não recebeu registro de contato.
 */
export async function releaseExpiredUncontactedLeads(options?: {
  force?: boolean;
  brand?: BrandKey;
}): Promise<number> {
  const scopeKey = options?.brand ?? "ALL";
  const now = Date.now();
  const lastCheck = lastExpirationCheckByScope.get(scopeKey) ?? 0;
  if (!options?.force && now - lastCheck < EXPIRATION_CHECK_INTERVAL_MS) {
    return 0;
  }
  const cutoff = new Date(now - LEAD_EXPIRATION_HOURS * 60 * 60 * 1000);
  const result = await prisma.lead.updateMany({
    where: {
      ...(options?.brand ? { brand: options.brand } : {}),
      status: "EM_ATENDIMENTO",
      contactedAt: null,
      assignedAt: {
        lt: cutoff,
      },
    },
    data: {
      status: "DISPONIVEL",
      assignedToId: null,
      assignedAt: null,
      nextFollowUpAt: null,
      followUpNote: null,
    },
  });
  lastExpirationCheckByScope.set(scopeKey, now);
  return result.count;
}

/**
 * Parser RFC4180 simples e seguro para importação CSV (suporta vírgula ou ponto-e-vírgula e aspas).
 */
export function parseCsvRows(csvText: string): string[][] {
  const clean = csvText.replace(/^\uFEFF/, "").trim();
  if (!clean) return [];

  const firstLine = clean.split(/\r?\n/)[0] || "";
  const delimiter =
    (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0)
      ? ";"
      : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field.trim());
        field = "";
      } else if (ch === "\n") {
        row.push(field.trim());
        if (row.some((cell) => cell.length > 0)) {
          rows.push(row);
        }
        row = [];
        field = "";
      } else if (ch === "\r") {
        // ignora CR
      } else {
        field += ch;
      }
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

export function normalizeDedupePhone(phone: string): string | null {
  const digits = normalizePhoneDigits(phone);
  if (digits.length < 8 || /^0+$/.test(digits)) return null;
  // Remove código do país 55 para comparar DDD + número de forma uniforme
  const local = digits.startsWith("55") && digits.length >= 12 ? digits.slice(2) : digits;
  return local.slice(-11);
}

export function normalizeDedupeCompanyKey(
  companyName: string,
  city: string,
  state: string
): string {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  return `${norm(companyName)}|${norm(city)}|${norm(state)}`;
}

export async function getExistingLeadDedupeSets(brand?: BrandKey): Promise<{
  phones: Set<string>;
  companies: Set<string>;
}> {
  const existing = await prisma.lead.findMany({
    where: brand ? { brand } : undefined,
    select: { phone: true, companyName: true, city: true, state: true },
  });
  const phones = new Set<string>();
  const companies = new Set<string>();
  for (const row of existing) {
    const p = normalizeDedupePhone(row.phone);
    if (p) phones.add(p);
    companies.add(normalizeDedupeCompanyKey(row.companyName, row.city, row.state));
  }
  return { phones, companies };
}

export async function filterOutExistingLeads<
  T extends { companyName: string; phone: string; city: string; state: string },
>(
  candidates: T[],
  brand?: BrandKey
): Promise<{ fresh: T[]; filteredExistingCount: number }> {
  if (candidates.length === 0) return { fresh: [], filteredExistingCount: 0 };
  const dedupe = await getExistingLeadDedupeSets(brand);
  const fresh: T[] = [];
  let filteredExistingCount = 0;

  for (const item of candidates) {
    const p = normalizeDedupePhone(item.phone);
    const c = normalizeDedupeCompanyKey(item.companyName, item.city, item.state);
    if ((p && dedupe.phones.has(p)) || dedupe.companies.has(c)) {
      filteredExistingCount++;
      continue;
    }
    if (p) dedupe.phones.add(p);
    dedupe.companies.add(c);
    fresh.push(item);
  }
  return { fresh, filteredExistingCount };
}

export async function importLeadsFromCsv(
  csvContent: string,
  brand: BrandKey = "WOW"
): Promise<{
  imported: number;
  skipped: number;
  skippedDuplicates: number;
  errors: string[];
}> {
  const rows = parseCsvRows(csvContent);
  if (rows.length < 2) {
    return {
      imported: 0,
      skipped: 0,
      skippedDuplicates: 0,
      errors: ["CSV vazio ou sem linhas de dados além do cabeçalho."],
    };
  }

  const MAX_ROWS = 500;
  const header = rows[0].map((h) =>
    h
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
  );

  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = header.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const idxCompany = colIndex(["empresa", "companyname", "nome", "razaosocial"]);
  const idxNiche = colIndex(["nicho", "niche", "segmento", "categoria"]);
  const idxPhone = colIndex(["telefone", "phone", "whatsapp", "celular"]);
  const idxCity = colIndex(["cidade", "city"]);
  const idxState = colIndex(["estado", "uf", "state"]);
  const idxAddress = colIndex(["endereco", "address"]);
  const idxMaps = colIndex(["googlemaps", "googlemapsurl", "maps", "linkmaps"]);
  const idxDiffs = colIndex(["dificuldades", "difficulties", "dores", "tags"]);
  const idxWebsite = colIndex(["site", "website", "websiteurl", "url"]);
  const idxNotes = colIndex(["observacoes", "notas", "notes"]);

  if (idxCompany === -1 || idxPhone === -1 || idxCity === -1) {
    return {
      imported: 0,
      skipped: 0,
      skippedDuplicates: 0,
      errors: [
        "Cabeçalho inválido. Inclua ao menos as colunas: empresa, telefone, cidade (opcionais: nicho, estado, endereco, googleMapsUrl, dificuldades, websiteUrl, notes).",
      ],
    };
  }

  const dedupe = await getExistingLeadDedupeSets(brand);
  const dataRows = rows.slice(1, MAX_ROWS + 1);
  let imported = 0;
  let skipped = 0;
  let skippedDuplicates = 0;
  const errors: string[] = [];

  const validUfSet = new Set<string>(BR_STATES);
  const rowsToInsert: Array<{
    brand: BrandKey;
    companyName: string;
    niche: string;
    phone: string;
    city: string;
    state: string;
    address: string | null;
    googleMapsUrl: string;
    difficulties: string;
    hasWebsite: boolean;
    websiteUrl: string | null;
    notes: string | null;
    status: string;
  }> = [];

  for (let i = 0; i < dataRows.length; i++) {
    const r = dataRows[i];
    const lineNo = i + 2;
    const companyName = sanitizeControlChars(r[idxCompany] || "");
    const phone = normalizePhoneDigits(r[idxPhone] || "");
    const city = sanitizeControlChars(r[idxCity] || "");
    const rawState = (sanitizeControlChars(idxState >= 0 ? r[idxState] || "SP" : "SP") || "SP")
      .toUpperCase()
      .slice(0, 2);
    const state = validUfSet.has(rawState) ? rawState : "SP";
    const niche =
      sanitizeControlChars(idxNiche >= 0 ? r[idxNiche] || "Serviços Locais" : "Serviços Locais") ||
      "Serviços Locais";

    if (!companyName || phone.length < 8 || !city) {
      skipped++;
      errors.push(`Linha ${lineNo}: empresa, telefone válido ou cidade ausente.`);
      continue;
    }

    const dedupePhone = normalizeDedupePhone(phone);
    const dedupeCompany = normalizeDedupeCompanyKey(companyName, city, state);
    if ((dedupePhone && dedupe.phones.has(dedupePhone)) || dedupe.companies.has(dedupeCompany)) {
      skipped++;
      skippedDuplicates++;
      continue;
    }

    const websiteUrl = sanitizeOptionalUrl(idxWebsite >= 0 ? r[idxWebsite] : null);
    const googleMapsUrl =
      sanitizeOptionalUrl(idxMaps >= 0 ? r[idxMaps] : null) ??
      `https://maps.google.com/?q=${encodeURIComponent(`${companyName} ${city} ${state}`)}`;
    const address = idxAddress >= 0 ? sanitizeControlChars(r[idxAddress] || "") || null : null;
    const notes = idxNotes >= 0 ? sanitizeControlChars(r[idxNotes] || "") || null : null;

    const rawDiffs = idxDiffs >= 0 ? r[idxDiffs] || "" : "";
    const parsedDiffs = rawDiffs
      .split(/[|,]/)
      .map((d) => sanitizeControlChars(d))
      .filter(Boolean);

    const difficulties =
      parsedDiffs.length > 0
        ? parsedDiffs
        : websiteUrl
          ? ["Site Antigo / Lento"]
          : ["Não possui site"];

    rowsToInsert.push({
      brand,
      companyName: companyName.slice(0, 140),
      niche: niche.slice(0, 80),
      phone,
      city: city.slice(0, 80),
      state,
      address: address?.slice(0, 240) ?? null,
      googleMapsUrl,
      difficulties: JSON.stringify(difficulties),
      hasWebsite: Boolean(websiteUrl),
      websiteUrl,
      notes: attachOriginToNotes(notes?.slice(0, 950) ?? null, "csv"),
      status: "DISPONIVEL",
    });
    if (dedupePhone) dedupe.phones.add(dedupePhone);
    dedupe.companies.add(dedupeCompany);
    imported++;
  }

  if (rowsToInsert.length > 0) {
    await prisma.lead.createMany({ data: rowsToInsert });
  }

  return { imported, skipped, skippedDuplicates, errors };
}
