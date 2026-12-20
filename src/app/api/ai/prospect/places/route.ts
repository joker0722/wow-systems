import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { searchGooglePlacesLeads } from "@/lib/google-places";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";
import { validateSameOrigin } from "@/lib/security";
import { filterOutExistingLeads } from "@/services/prospecting";

export const maxDuration = 60;

const placesProspectSchema = z.object({
  cities: z.array(z.string().trim().min(2).max(80)).min(1).max(6),
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  niche: z.string().trim().min(2).max(80),
  count: z.number().int().min(1).max(25).default(20),
  onlyWithoutSite: z.boolean().optional().default(false),
  onlyWhatsApp: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const bucket = await consumeDistributedRateLimit({
    key: `places:${auth.user.id}`,
    limit: 12,
    windowMs: 60_000,
  });
  if (!bucket.allowed) {
    return NextResponse.json(
      { error: `Limite de buscas no Google Places atingido. Aguarde ${bucket.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = placesProspectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Parâmetros inválidos." },
      { status: 400 }
    );
  }

  try {
    const rawCandidates = await searchGooglePlacesLeads(parsed.data);
    const { fresh: candidates } = await filterOutExistingLeads(
      rawCandidates,
      auth.user.activeBrand
    );
    return NextResponse.json({
      candidates,
      source: "google-places",
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao consultar Google Places API.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
