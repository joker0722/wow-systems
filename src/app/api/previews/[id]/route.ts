import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
import { SKETCH_STUDIO_ENABLED } from "@/lib/constants";
import { validateSameOrigin } from "@/lib/security";
import { getReviewProgress } from "@/lib/sketch-blueprint";
import {
  sanitizeValidatedBlueprint,
  sketchBlueprintSchema,
} from "@/lib/preview-validation";

const updatePreviewSchema = z.object({
  blueprint: sketchBlueprintSchema,
  leadId: z.string().optional().nullable(),
  requireHumanReview: z.boolean().optional().default(true),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!SKETCH_STUDIO_ENABLED) {
    return NextResponse.json(
      { error: "Gerenciamento de esboços temporariamente desativado." },
      { status: 503 }
    );
  }
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { id } = await context.params;
  const existing = await prisma.sitePreview.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Esboço não encontrado." }, { status: 404 });
  }
  if (!userHasBrandAccess(user.brandAccess, existing.brand)) {
    return NextResponse.json({ error: "Sem permissão para esta marca." }, { status: 403 });
  }
  if (user.role === "VENDEDOR" && existing.createdById !== user.id) {
    return NextResponse.json(
      { error: "Você só pode editar esboços criados por você." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = updatePreviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Dados inválidos para atualizar o esboço." },
      { status: 400 }
    );
  }

  const blueprint = sanitizeValidatedBlueprint(parsed.data.blueprint, user.name);
  if (parsed.data.requireHumanReview) {
    const review = getReviewProgress(blueprint.meta?.reviewChecklist);
    if (!review.allReviewed) {
      return NextResponse.json(
        {
          error: `Revisão humana obrigatória antes de atualizar o link (${review.completedCount}/${review.totalCount}).`,
        },
        { status: 400 }
      );
    }
  }

  const serializedBlueprint = JSON.stringify(blueprint);
  if (serializedBlueprint.length > 900_000) {
    return NextResponse.json(
      { error: "Conteúdo do esboço muito grande (reduza o tamanho das imagens)." },
      { status: 413 }
    );
  }

  const preview = await prisma.sitePreview.update({
    where: { id },
    data: {
      templateType: blueprint.demandType,
      companyName: blueprint.businessName,
      accentColor: blueprint.theme.primaryColor,
      city: blueprint.city,
      phone: blueprint.phone || null,
      tagline: blueprint.hero.subtitle || null,
      blueprintJson: serializedBlueprint,
      ...(parsed.data.leadId !== undefined ? { leadId: parsed.data.leadId || null } : {}),
    },
    include: {
      lead: { select: { id: true, companyName: true, city: true, state: true } },
    },
  });

  return NextResponse.json({
    preview,
    blueprint,
    publicUrl: `/preview/${preview.slug}`,
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!SKETCH_STUDIO_ENABLED) {
    return NextResponse.json(
      { error: "Gerenciamento de esboços temporariamente desativado." },
      { status: 503 }
    );
  }
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { id } = await context.params;
  const existing = await prisma.sitePreview.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Esboço não encontrado." }, { status: 404 });
  }
  if (!userHasBrandAccess(user.brandAccess, existing.brand)) {
    return NextResponse.json({ error: "Sem permissão para esta marca." }, { status: 403 });
  }
  if (user.role === "VENDEDOR" && existing.createdById !== user.id) {
    return NextResponse.json(
      { error: "Você só pode excluir esboços criados por você." },
      { status: 403 }
    );
  }

  await prisma.sitePreview.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
