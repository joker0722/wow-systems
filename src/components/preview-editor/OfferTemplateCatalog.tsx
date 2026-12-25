"use client";

import React, { useMemo, useState } from "react";
import { Check, Layers, RefreshCw, Sparkles } from "lucide-react";
import {
  OFFER_CATALOG_TEMPLATES,
  SKETCH_DEMAND_META,
  SKETCH_NICHE_META,
  type OfferCatalogTemplate,
  type SketchDemandType,
  type SketchOfferNiche,
} from "@/lib/sketch-blueprint";

type OfferTemplateCatalogProps = {
  activeTemplateId?: string;
  onSelectKeepContent: (template: OfferCatalogTemplate) => void;
  onSelectWithExampleContent: (template: OfferCatalogTemplate) => void;
};

function CompositionWireframe({ template }: { template: OfferCatalogTemplate }) {
  const isDark = template.theme.mode === "dark";
  const bg = isDark ? "#0F1016" : template.theme.mode === "clean" ? "#F8FAFC" : "#FFFBF0";
  const card = isDark ? "#1B1C25" : "#FFFFFF";
  const border = isDark ? "#2D2F3D" : "#E2E8F0";

  return (
    <div
      className="h-24 w-full overflow-hidden rounded-xl border p-2"
      style={{ backgroundColor: bg, borderColor: border }}
      aria-hidden="true"
    >
      {/* Miniatura fiel a cada composição visual */}
      {template.layoutVariant === "pizzaria_editorial" && (
        <div className="flex h-full flex-col gap-1.5">
          <div
            className="h-6 rounded-md px-2 py-1"
            style={{ backgroundColor: template.theme.primaryColor }}
          >
            <div className="h-1.5 w-14 rounded-full bg-white/90" />
            <div className="mt-1 h-1 w-20 rounded-full bg-white/60" />
          </div>
          <div className="grid flex-1 grid-cols-1 gap-1.5">
            <div
              className="rounded-md border p-1.5"
              style={{ backgroundColor: card, borderColor: border }}
            >
              <div className="h-4 w-full rounded bg-amber-500/20" />
              <div className="mt-1 flex items-center justify-between">
                <span className="h-1.5 w-16 rounded-full bg-current opacity-40" />
                <span
                  className="h-2 w-7 rounded-full"
                  style={{ backgroundColor: template.theme.secondaryColor }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {template.layoutVariant === "pizzaria_expresso" && (
        <div className="flex h-full flex-col gap-1.5">
          <div className="flex gap-1">
            <div
              className="h-5 flex-1 rounded-md"
              style={{ backgroundColor: template.theme.primaryColor }}
            />
            <div
              className="h-5 flex-1 rounded-md"
              style={{ backgroundColor: template.theme.secondaryColor }}
            />
          </div>
          <div className="space-y-1">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-md border px-1.5 py-1"
                style={{ backgroundColor: card, borderColor: border }}
              >
                <div className="space-y-0.5">
                  <div className="h-1.5 w-16 rounded-full bg-current opacity-45" />
                  <div className="h-1 w-10 rounded-full bg-current opacity-25" />
                </div>
                <div className="h-4 w-4 rounded bg-amber-500/30" />
              </div>
            ))}
          </div>
        </div>
      )}

      {template.layoutVariant === "pizzaria_noite" && (
        <div className="flex h-full flex-col gap-1.5">
          <div
            className="h-5 rounded-md border px-1.5 py-1"
            style={{ backgroundColor: card, borderColor: template.theme.primaryColor }}
          >
            <div
              className="h-1.5 w-14 rounded-full"
              style={{ backgroundColor: template.theme.primaryColor }}
            />
          </div>
          <div className="grid flex-1 grid-cols-2 gap-1.5">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="rounded-md border p-1"
                style={{ backgroundColor: card, borderColor: border }}
              >
                <div className="h-5 w-full rounded bg-white/10" />
                <div
                  className="mt-1 h-1.5 w-10 rounded-full"
                  style={{ backgroundColor: template.theme.primaryColor }}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {template.layoutVariant === "barbearia_clube" && (
        <div className="flex h-full flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <div
              className="h-2 w-16 rounded-full"
              style={{ backgroundColor: template.theme.primaryColor }}
            />
            <div className="h-2 w-6 rounded-full bg-white/25" />
          </div>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between rounded border-l-2 px-1.5 py-1"
              style={{
                backgroundColor: card,
                borderLeftColor: template.theme.primaryColor,
              }}
            >
              <div className="h-1.5 w-16 rounded-full bg-white/55" />
              <div
                className="h-1.5 w-6 rounded-full"
                style={{ backgroundColor: template.theme.primaryColor }}
              />
            </div>
          ))}
        </div>
      )}

      {template.layoutVariant === "barbearia_agenda" && (
        <div className="flex h-full flex-col gap-1.5">
          <div className="flex gap-1">
            {["09:30", "11:00", "14:30"].map((slot) => (
              <span
                key={slot}
                className="rounded border px-1 py-0.5 font-mono text-[8px] font-bold"
                style={{
                  borderColor: template.theme.secondaryColor,
                  color: template.theme.secondaryColor,
                  backgroundColor: card,
                }}
              >
                {slot}
              </span>
            ))}
          </div>
          {[1, 2].map((i) => (
            <div
              key={i}
              className="flex items-center justify-between rounded-md border px-1.5 py-1"
              style={{ backgroundColor: card, borderColor: border }}
            >
              <div className="h-1.5 w-16 rounded-full bg-slate-600/50" />
              <div
                className="h-3 w-9 rounded"
                style={{ backgroundColor: template.theme.secondaryColor }}
              />
            </div>
          ))}
        </div>
      )}

      {template.layoutVariant === "barbearia_studio" && (
        <div className="flex h-full flex-col gap-1.5">
          <div
            className="flex h-6 items-center rounded-md border-l-4 px-2"
            style={{
              backgroundColor: card,
              borderLeftColor: template.theme.primaryColor,
            }}
          >
            <div className="h-2 w-16 rounded-full bg-white/80" />
          </div>
          <div
            className="flex-1 rounded-md border p-1.5"
            style={{ backgroundColor: card, borderColor: border }}
          >
            <div className="h-6 w-full rounded bg-rose-500/20" />
            <div className="mt-1 h-1.5 w-14 rounded-full bg-white/60" />
          </div>
        </div>
      )}

      {template.layoutVariant.startsWith("padrao_") && (
        <div className="flex h-full flex-col gap-1.5">
          <div
            className="h-6 rounded-md px-2 py-1"
            style={{ backgroundColor: template.theme.primaryColor }}
          >
            <div className="h-1.5 w-16 rounded-full bg-white/80" />
          </div>
          <div className="grid flex-1 grid-cols-2 gap-1.5">
            <div
              className="rounded-md border p-1.5"
              style={{ backgroundColor: card, borderColor: border }}
            />
            <div
              className="rounded-md border p-1.5"
              style={{ backgroundColor: card, borderColor: border }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function OfferTemplateCatalog({
  activeTemplateId,
  onSelectKeepContent,
  onSelectWithExampleContent,
}: OfferTemplateCatalogProps) {
  const [demandFilter, setDemandFilter] = useState<"ALL" | SketchDemandType>("ALL");
  const [nicheFilter, setNicheFilter] = useState<"ALL" | SketchOfferNiche>("ALL");
  const [confirmReplaceId, setConfirmReplaceId] = useState<string | null>(null);

  const filteredTemplates = useMemo(() => {
    return OFFER_CATALOG_TEMPLATES.filter((t) => {
      if (demandFilter !== "ALL" && t.demandType !== demandFilter) return false;
      if (nicheFilter !== "ALL" && t.nicheKey !== nicheFilter) return false;
      return true;
    });
  }, [demandFilter, nicheFilter]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-subtle bg-canvas p-3 text-xs text-ink-secondary">
        <span className="font-semibold text-ink">Troca de modelo sem perda:</span> ao clicar em{" "}
        <strong className="text-ink">Aplicar visual</strong>, o sistema troca a composição e as cores preservando todos os seus produtos, fotos, descrições, preços e contatos já preenchidos.
      </div>

      {/* Filtro 1: Tipo de oferta */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Tipo de oferta
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setDemandFilter("ALL")}
            className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              demandFilter === "ALL"
                ? "border-crimson bg-crimson text-on-accent"
                : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
            }`}
          >
            Todas ({OFFER_CATALOG_TEMPLATES.length})
          </button>
          {(Object.keys(SKETCH_DEMAND_META) as SketchDemandType[]).map((dt) => (
            <button
              key={dt}
              type="button"
              onClick={() => setDemandFilter(dt)}
              className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                demandFilter === dt
                  ? "border-crimson bg-crimson text-on-accent"
                  : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
              }`}
            >
              {SKETCH_DEMAND_META[dt].shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Filtro 2: Nicho (Pizzaria e Barbearia em destaque) */}
      <div className="space-y-1.5">
        <span className="block text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
          Nicho (destaque: Pizzaria &amp; Barbearia com 3 composições cada)
        </span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setNicheFilter("ALL")}
            className={`h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
              nicheFilter === "ALL"
                ? "border-crimson bg-crimson/15 text-ink"
                : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
            }`}
          >
            Todos os nichos
          </button>
          {(Object.keys(SKETCH_NICHE_META) as SketchOfferNiche[]).map((nk) => {
            const meta = SKETCH_NICHE_META[nk];
            const active = nicheFilter === nk;
            const count = OFFER_CATALOG_TEMPLATES.filter((t) => t.nicheKey === nk).length;
            return (
              <button
                key={nk}
                type="button"
                onClick={() => setNicheFilter(nk)}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-crimson bg-crimson/15 text-ink"
                    : meta.highlight
                      ? "border-amber-brand/40 bg-amber-brand/10 text-ink hover:border-amber-brand"
                      : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                {meta.highlight && <Sparkles className="h-3 w-3 text-amber-brand" />}
                <span>{meta.label}</span>
                <span className="font-mono text-[10px] opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grade de Modelos */}
      {filteredTemplates.length === 0 ? (
        <div className="rounded-xl border border-subtle bg-canvas p-6 text-center text-xs text-ink-secondary">
          Nenhum modelo nesta combinação de oferta e nicho.{" "}
          <button
            type="button"
            onClick={() => {
              setDemandFilter("ALL");
              setNicheFilter("ALL");
            }}
            className="font-semibold text-crimson hover:underline"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {filteredTemplates.map((tpl) => {
            const isActive = activeTemplateId === tpl.id;
            const askingConfirm = confirmReplaceId === tpl.id;

            return (
              <article
                key={tpl.id}
                className={`flex flex-col justify-between rounded-2xl border p-3.5 transition-colors ${
                  isActive
                    ? "border-crimson bg-crimson/8"
                    : "border-subtle bg-canvas hover:border-strong"
                }`}
              >
                <div className="space-y-2.5">
                  <CompositionWireframe template={tpl} />

                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-md bg-elevated px-2 py-0.5 text-[10px] font-semibold text-ink-secondary">
                      <Layers className="h-3 w-3 text-crimson" />
                      {tpl.compositionBadge}
                    </span>
                    <span className="text-[10px] font-medium text-ink-muted">
                      {SKETCH_NICHE_META[tpl.nicheKey].label} ·{" "}
                      {SKETCH_DEMAND_META[tpl.demandType].shortLabel}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-ink">{tpl.name}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                      {tpl.summary}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-muted">
                      Indicado para: {tpl.bestFor}
                    </p>
                  </div>
                </div>

                <div className="mt-3 space-y-2 border-t border-subtle pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmReplaceId(null);
                        onSelectKeepContent(tpl);
                      }}
                      className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                        isActive
                          ? "bg-emerald-brand text-on-status"
                          : "bg-crimson text-on-accent hover:bg-crimson-hover"
                      }`}
                    >
                      {isActive && <Check className="h-3.5 w-3.5" />}
                      {isActive ? "Composição ativa" : "Aplicar visual"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmReplaceId(askingConfirm ? null : tpl.id)}
                      title="Substituir o catálogo atual pelos exemplos deste modelo"
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 text-[11px] font-medium text-ink-secondary hover:border-strong hover:text-ink"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Exemplos
                    </button>
                  </div>

                  {askingConfirm && (
                    <div className="rounded-lg border border-amber-brand/40 bg-amber-brand/10 p-2.5 text-[11px] text-ink">
                      <p className="font-medium">
                        Substituir os itens atuais pelos exemplos de <strong>{tpl.name}</strong>?
                        (Nome, cidade e WhatsApp serão preservados.)
                      </p>
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectWithExampleContent(tpl);
                            setConfirmReplaceId(null);
                          }}
                          className="h-7 rounded-md bg-amber-brand px-2.5 text-[11px] font-bold text-neutral-950"
                        >
                          Sim, carregar exemplos
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmReplaceId(null)}
                          className="h-7 rounded-md border border-subtle bg-canvas px-2.5 text-[11px] text-ink-secondary"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
