import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { searchOsmRealLeads } from "@/lib/osm-places";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";
import { validateSameOrigin } from "@/lib/security";
import { filterOutExistingLeads } from "@/services/prospecting";

export const maxDuration = 60;

const osmProspectSchema = z.object({
  cities: z.array(z.string().trim().min(2).max(80)).min(1).max(6),
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  niche: z.string().trim().min(2).max(80),
  count: z.number().int().min(1).max(100).default(20),
  onlyWithoutSite: z.boolean().optional().default(false),
  onlyWhatsApp: z.boolean().optional().default(false),
  excludeNames: z.array(z.string().trim().max(140)).max(150).optional().default([]),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const bucket = await consumeDistributedRateLimit({
    key: `osm:${auth.user.id}`,
    limit: 15,
    windowMs: 60_000,
  });
  if (!bucket.allowed) {
    return NextResponse.json(
      { error: `Limite de buscas no mapa atingido. Aguarde ${bucket.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = osmProspectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Parâmetros inválidos." },
      { status: 400 }
    );
  }

  try {
    const rawCandidates = await searchOsmRealLeads(parsed.data);
    const { fresh: candidates } = await filterOutExistingLeads(
      rawCandidates,
      auth.user.activeBrand
    );
    if (candidates.length === 0) {
      return NextResponse.json(
        {
          error:
            "Nenhuma empresa encontrada nesse nicho/cidade no OpenStreetMap. Tente um nicho mais amplo (ex: Restaurante, Barbearia, Oficina) ou selecione outra cidade.",
        },
        { status: 404 }
      );
    }
    return NextResponse.json({
      candidates,
      source: "osm-real",
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Servidores de mapa ocupados no momento.";
    if (message.includes("429") || message.includes("504")) {
      return NextResponse.json(
        { error: message, retryAfterSeconds: 8 },
        { status: 429 }
      );
    }
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
