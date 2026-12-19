import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import {
  normalizePhoneDigits,
  sanitizeOptionalUrl,
  validateSameOrigin,
} from "@/lib/security";
import {
  getExistingLeadDedupeSets,
  normalizeDedupeCompanyKey,
  normalizeDedupePhone,
} from "@/services/prospecting";

const candidateSchema = z.object({
  companyName: z.string().trim().min(2).max(140),
  niche: z.string().trim().min(2).max(80),
  phone: z.string().trim().max(25),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  address: z.string().trim().max(240).optional().nullable(),
  googleMapsUrl: z.string().trim().max(500).optional().nullable(),
  websiteUrl: z.string().trim().max(500).optional().nullable(),
  difficulties: z.array(z.string().trim().min(1).max(60)).max(6).default([]),
  notes: z.string().trim().max(600).optional().nullable(),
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
      { status: 400 }
    );
  }

  const brand = auth.user.activeBrand;
  const dedupe = await getExistingLeadDedupeSets(brand);
  let imported = 0;
  let skippedDuplicates = 0;

  for (const item of parsed.data.leads) {
    const phone = normalizePhoneDigits(item.phone) || "0000000000";
    const dedupePhone = normalizeDedupePhone(phone);
    const dedupeCompany = normalizeDedupeCompanyKey(item.companyName, item.city, item.state);

    if ((dedupePhone && dedupe.phones.has(dedupePhone)) || dedupe.companies.has(dedupeCompany)) {
      skippedDuplicates++;
      continue;
    }

    const websiteUrl = sanitizeOptionalUrl(item.websiteUrl);
    const googleMapsUrl =
      sanitizeOptionalUrl(item.googleMapsUrl) ??
      `https://maps.google.com/?q=${encodeURIComponent(`${item.companyName} ${item.city} ${item.state}`)}`;

    await prisma.lead.create({
      data: {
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
              : ["Não possui site"]
        ),
        notes: item.notes || "Descoberto via Prospecção Inteligente.",
        status: "DISPONIVEL",
      },
    });
    if (dedupePhone) dedupe.phones.add(dedupePhone);
    dedupe.companies.add(dedupeCompany);
    imported++;
  }

  return NextResponse.json({ imported, skippedDuplicates }, { status: 201 });
}
