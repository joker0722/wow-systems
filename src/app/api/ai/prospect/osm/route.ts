import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { searchOsmRealLeads } from "@/lib/osm-places";
import { validateSameOrigin } from "@/lib/security";

export const maxDuration = 60;

const osmProspectSchema = z.object({
  cities: z.array(z.string().trim().min(2).max(80)).min(1).max(4),
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  niche: z.string().trim().min(2).max(80),
  count: z.number().int().min(1).max(25).default(20),
  onlyWithoutSite: z.boolean().optional().default(false),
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

  const parsed = osmProspectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Parâmetros inválidos." },
      { status: 400 }
    );
  }

  try {
    const candidates = await searchOsmRealLeads(parsed.data);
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
        : "Não foi possível consultar o OpenStreetMap agora. Tente novamente em alguns segundos.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
