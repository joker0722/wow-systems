import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getBrandMeta, userHasBrandAccess } from "@/lib/brand";
import { parseDifficulties } from "@/lib/constants";
import { checkUserAiRateLimit, runSalesCopilotWithGemini } from "@/lib/gemini";
import { validateSameOrigin } from "@/lib/security";

export const maxDuration = 60;

const assistantSchema = z.object({
  mode: z.enum(["whatsapp", "objection", "proposal", "audit", "custom"]).default("custom"),
  prompt: z.string().trim().min(3, "Escreva o que deseja gerar.").max(2000),
  leadId: z.string().optional().nullable(),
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
      { error: `Limite de requisições de IA atingido. Aguarde ${limit.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = assistantSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Pedido inválido." },
      { status: 400 }
    );
  }

  let leadContext: {
    companyName: string;
    niche: string;
    city: string;
    state: string;
    difficulties: string[];
    websiteUrl: string | null;
    notes: string | null;
  } | null = null;

  if (parsed.data.leadId) {
    const lead = await prisma.lead.findUnique({ where: { id: parsed.data.leadId } });
    if (lead) {
      if (!userHasBrandAccess(auth.user.brandAccess, lead.brand)) {
        return NextResponse.json(
          { error: "Sem permissão para usar dados de leads desta marca." },
          { status: 403 }
        );
      }
      if (
        auth.user.role === "VENDEDOR" &&
        lead.status !== "DISPONIVEL" &&
        lead.assignedToId !== auth.user.id
      ) {
        return NextResponse.json(
          { error: "Sem permissão para usar dados deste lead." },
          { status: 403 }
        );
      }
      leadContext = {
        companyName: lead.companyName,
        niche: lead.niche,
        city: lead.city,
        state: lead.state,
        difficulties: parseDifficulties(lead.difficulties),
        websiteUrl: lead.websiteUrl,
        notes: lead.notes,
      };
    }
  }

  try {
    const content = await runSalesCopilotWithGemini({
      mode: parsed.data.mode,
      prompt: parsed.data.prompt,
      sellerName: auth.user.name,
      brandName: getBrandMeta(auth.user.activeBrand).name,
      lead: leadContext,
    });
    return NextResponse.json({ content });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro ao consultar Gemini AI.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
