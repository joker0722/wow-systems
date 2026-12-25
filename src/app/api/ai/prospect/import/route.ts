import { config, demo } from "@/services/automation";
import { enqueue, drain } from "@/lib/whatsapp";
import { after } from "next/server";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";
import { normalizePhoneDigits, sanitizeOptionalUrl, validateSameOrigin } from "@/lib/security";
import {
  getExistingLeadDedupeSets,
  normalizeDedupeCompanyKey,
  normalizeDedupePhone,
} from "@/services/prospecting";
import { attachOriginToNotes } from "@/lib/lead-quality";

const candidateSchema = z.object({
  companyName: z.string().trim().min(2).max(140),
  niche: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(25),
  city: z.string().trim().min(2).max(80),
  state: z
    .string()
    .trim()
    .length(2)
    .transform((s) => s.toUpperCase()),
  address: z.string().trim().max(240).optional().nullable(),
  googleMapsUrl: z.string().trim().max(500).optional().nullable(),
  websiteUrl: z.string().trim().max(500).optional().nullable(),
  difficulties: z.array(z.string().trim().min(1).max(60)).max(6).default([]),
  notes: z.string().trim().max(600).optional().nullable(),
  source: z
    .enum(["osm", "google_places", "gemini_web", "gemini_fallback", "csv", "manual", "unknown"])
    .optional(),
});

const importSchema = z.object({
  leads: z.array(candidateSchema).min(1).max(100),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const bucket = await consumeDistributedRateLimit({
    key: `prospect-import:${auth.user.id}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!bucket.allowed) {
    return NextResponse.json(
      { error: `Muitas importações em sequência. Aguarde ${bucket.retryAfterSeconds}s.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = importSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Selecione ao menos 1 lead válido." },
      { status: 400 },
    );
  }

  const brand = auth.user.activeBrand;
  const dedupe = await getExistingLeadDedupeSets(brand);
  let imported = 0;
  let skippedDuplicates = 0;

  const rowsToInsert = [];

  for (const item of parsed.data.leads) {
    const phone = normalizePhoneDigits(item.phone);
    const dedupePhone = phone.length >= 8 ? normalizeDedupePhone(phone) : "";
    const dedupeCompany = normalizeDedupeCompanyKey(item.companyName, item.city, item.state);

    if ((dedupePhone && dedupe.phones.has(dedupePhone)) || dedupe.companies.has(dedupeCompany)) {
      skippedDuplicates++;
      continue;
    }

    const websiteUrl = sanitizeOptionalUrl(item.websiteUrl);
    const googleMapsUrl =
      sanitizeOptionalUrl(item.googleMapsUrl) ??
      `https://maps.google.com/?q=${encodeURIComponent(`${item.companyName} ${item.city} ${item.state}`)}`;

    rowsToInsert.push({
      brand,
      companyName: item.companyName,
      niche: item.niche,
      phone,
      city: item.city,
      state: item.state,
      address: item.address || null,
      googleMapsUrl,
      websiteUrl,
      hasWebsite: Boolean(websiteUrl),
      difficulties: JSON.stringify(
        item.difficulties.length > 0
          ? item.difficulties
          : websiteUrl
            ? ["Site Antigo / Lento"]
            : ["Não possui site"],
      ),
      notes: attachOriginToNotes(
        item.notes || "Descoberto via Prospecção Inteligente.",
        item.source
      ),
      status: "DISPONIVEL",
    });
    if (dedupePhone) dedupe.phones.add(dedupePhone);
    dedupe.companies.add(dedupeCompany);
    imported++;
  }

  if (rowsToInsert.length > 0) {
    const created = await prisma.lead.createManyAndReturn({ data: rowsToInsert });
    if (auth.user.role === "ADMIN") {
      const automatic = (await config(brand)).demos;
      if (brand === process.env.WA_BRAND) await enqueue(created.map((row) => row.id));
      after(async () => {
        if (automatic) {
          const target = created.filter((l) => !l.hasWebsite);
          for (let i = 0; i < target.length; i += 5) await Promise.all(target.slice(i, i + 5).map(demo));
        }
        if (brand === process.env.WA_BRAND) await drain();
      });
    }
  }

  return NextResponse.json({ imported, skippedDuplicates }, { status: 201 });
}
