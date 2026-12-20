"use client";

import React from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { SketchShowcase } from "@/components/SketchShowcase";
import { getBrandMeta, type BrandKey } from "@/lib/brand";
import type { SketchBlueprint } from "@/lib/sketch-blueprint";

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

  return (
    <div
      data-brand={brand === "VENDRA" ? "vendra" : "wow"}
      className="min-h-dvh bg-canvas text-ink"
    >
      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-subtle bg-surface px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo compact brand={brand} />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-ink">
              Esboço Interativo: {companyName}
            </div>
            <div className="text-[11px] text-ink-muted">
              Protótipo navegável criado pela {brandMeta.name}
            </div>
          </div>
        </div>
        <span className="hidden rounded-lg bg-crimson/15 px-2.5 py-1 text-[11px] font-semibold text-crimson sm:inline-block">
          6 telas interativas
        </span>
      </header>

      <main className="mx-auto max-w-7xl p-3 sm:p-6">
        <SketchShowcase blueprint={blueprint} defaultView="mobile" />
      </main>
    </div>
  );
}
