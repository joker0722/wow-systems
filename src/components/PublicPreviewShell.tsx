"use client";

import React from "react";
import { ShieldCheck, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { SketchShowcase } from "@/components/SketchShowcase";
import { getBrandMeta, type BrandKey } from "@/lib/brand";
import { getReviewProgress, type SketchBlueprint } from "@/lib/sketch-blueprint";

type PublicPreviewShellProps = {
  brand?: BrandKey;
  companyName: string;
  blueprint: SketchBlueprint;
};

export function PublicPreviewShell({
  brand = "WOW",
  companyName,
  blueprint,
}: PublicPreviewShellProps) {
  const brandMeta = getBrandMeta(brand);
  const review = getReviewProgress(blueprint.meta?.reviewChecklist);
  const hasExamples = blueprint.catalogItems.some((item) => item.isExample);

  return (
    <div
      data-brand={brand === "VENDRA" ? "vendra" : "wow"}
      className="min-h-dvh bg-canvas text-ink"
    >
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-subtle bg-surface px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo compact brand={brand} />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-ink">
              Demonstração Interativa: {companyName}
            </div>
            <div className="text-[11px] text-ink-muted">
              Protótipo navegável preparado pela {brandMeta.name}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {review.allReviewed && !hasExamples ? (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-brand/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-brand">
              <ShieldCheck className="h-3.5 w-3.5" />
              Conteúdo revisado
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-brand/15 px-2.5 py-1 text-[11px] font-semibold text-amber-brand">
              <Sparkles className="h-3.5 w-3.5" />
              Contém dados ilustrativos
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 p-3 sm:p-6">
        <SketchShowcase blueprint={blueprint} defaultView="mobile" context="public" />
      </main>
    </div>
  );
}
