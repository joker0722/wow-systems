import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireAuth } from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";

const scriptSchema = z.object({
  title: z.string().trim().min(2, "Informe o título do script.").max(120),
  category: z.enum(["PRIMEIRA_MENSAGEM", "SEM_SITE", "SITE_ANTIGO", "VALORES", "FOLLOW_UP", "GERAL"]),
  content: z.string().trim().min(5, "Informe o conteúdo da mensagem.").max(4000),
  priceInfo: z.string().trim().max(300).optional().nullable(),
});

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const scripts = await prisma.scriptTemplate.findMany({
    where: { brand: auth.user.activeBrand },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ scripts });
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = scriptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos." },
      { status: 400 }
    );
  }

  const script = await prisma.scriptTemplate.create({
    data: {
      brand: auth.user.activeBrand,
      title: parsed.data.title,
      category: parsed.data.category,
      content: parsed.data.content,
      priceInfo: parsed.data.priceInfo || null,
    },
  });

  return NextResponse.json({ script }, { status: 201 });
}
