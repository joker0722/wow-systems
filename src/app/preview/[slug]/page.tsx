import { PreviewEvents } from "@/components/PreviewEvents";
import React from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { normalizeBrandKey } from "@/lib/brand";
import { SKETCH_STUDIO_ENABLED } from "@/lib/constants";
import { PublicPreviewShell } from "@/components/PublicPreviewShell";
import {
  buildPresetSketchBlueprint,
  parseSketchBlueprint,
  type SketchDemandType,
} from "@/lib/sketch-blueprint";

export const dynamic = "force-dynamic";

function inferDemand(templateType: string): SketchDemandType {
  if (templateType === "RESTAURANTE" || templateType === "DELIVERY") return "DELIVERY";
  if (templateType === "CLINICA" || templateType === "AGENDAMENTO") return "AGENDAMENTO";
  if (templateType === "INSTITUCIONAL") return "INSTITUCIONAL";
  return "CATALOGO_ORCAMENTO";
}

export default async function PublicPreviewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if (!SKETCH_STUDIO_ENABLED) {
    notFound();
  }

  const { slug } = await params;

  if (!/^[a-z0-9-]{3,80}$/.test(slug)) {
    notFound();
  }

  const preview = await prisma.sitePreview.findUnique({
    where: { slug },
  });

  if (!preview) {
    notFound();
  }

  const demandType = inferDemand(preview.templateType);
  const parsed = parseSketchBlueprint(preview.blueprintJson);
  const blueprint =
    parsed ??
    buildPresetSketchBlueprint({
      businessName: preview.companyName,
      niche: demandType === "DELIVERY" ? "Restaurante & Delivery" : "Negócio Local",
      city: preview.city || "Americana - SP",
      phone: preview.phone || "19991234500",
      demandType,
      themeMode: demandType === "DELIVERY" ? "warm" : demandType === "AGENDAMENTO" ? "clean" : "dark",
      primaryColor: demandType === "DELIVERY" && preview.accentColor === "#E11D48" ? "#FACC15" : preview.accentColor,
      secondaryColor: demandType === "DELIVERY" ? "#DC2626" : "#111114",
      tagline: preview.tagline || undefined,
    });

  return (
    <><PreviewEvents slug={slug} /><PublicPreviewShell
      brand={normalizeBrandKey(preview.brand)}
      companyName={preview.companyName}
      blueprint={blueprint}
    /></>
  );
}
