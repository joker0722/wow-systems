import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { getBrandMeta } from "@/lib/brand";
import { checkUserAiRateLimit, prospectLeadsWithGemini } from "@/lib/gemini";
import { validateSameOrigin } from "@/lib/security";
import { filterOutExistingLeads } from "@/services/prospecting";

export const maxDuration = 60;

const prospectSchema = z
  .object({
    state: z
      .string()
      .trim()
      .length(2, "Informe a UF com 2 letras.")
      .transform((s) => s.toUpperCase()),
    city: z.string().trim().min(2).max(80).optional(),
    cities: z.array(z.string().trim().min(2).max(80)).min(1).max(12).optional(),
    niche: z.string().trim().min(2, "Informe o nicho.").max(80),
    count: z.number().int().min(1).max(25).default(20),
    criteria: z.string().trim().max(300).optional(),
    onlyWhatsApp: z.boolean().optional().default(false),
    excludeNames: z.array(z.string().trim().max(140)).max(150).optional().default([]),
  })
  .refine((data) => Boolean(data.city || (data.cities && data.cities.length > 0)), {
    message: "Selecione pelo menos uma cidade.",
  });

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

  const parsed = prospectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Parâmetros de busca inválidos." },
      { status: 400 }
    );
  }

  try {
    const excludeHint =
      parsed.data.excludeNames.length > 0
        ? ` NÃO repita nenhuma destas empresas já listadas: ${parsed.data.excludeNames.slice(-30).join(", ")}.`
        : "";
    const rawCandidates = await prospectLeadsWithGemini({
      ...parsed.data,
      brandName: getBrandMeta(auth.user.activeBrand).name,
      criteria: `${parsed.data.criteria || ""}${excludeHint}`.trim() || undefined,
    });
    const { fresh: candidates } = await filterOutExistingLeads(
      rawCandidates,
      auth.user.activeBrand
    );
    return NextResponse.json({ candidates });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao consultar Gemini AI.";
    if (msg.includes("429") || /quota|rate|limit/i.test(msg)) {
      return NextResponse.json(
        { error: msg, retryAfterSeconds: 12 },
        { status: 429 }
      );
    }
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
