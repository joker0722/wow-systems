"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Palette,
  Sparkles,
  Wand2,
  Zap,
} from "lucide-react";
import { copyToClipboardSafe } from "@/lib/client-utils";
import { buildWhatsAppUrl } from "@/lib/constants";
import {
  buildPresetSketchBlueprint,
  parseSketchBlueprint,
  SKETCH_DEMAND_META,
  SKETCH_DIRECTION_FEATURES,
  SKETCH_STYLE_PRESETS,
  SKETCH_TONE_META,
  type SketchBlueprint,
  type SketchDemandType,
  type SketchThemeMode,
  type SketchTone,
} from "@/lib/sketch-blueprint";
import { SketchShowcase } from "@/components/SketchShowcase";
import type {
  AiConfigStatus,
  CurrentUser,
  LeadItem,
  PreviewReferenceItem,
  SitePreviewItem,
} from "@/types/crm";

type PreviewGeneratorViewProps = {
  user: CurrentUser;
  aiStatus: AiConfigStatus | null;
  leads: LeadItem[];
  previews: SitePreviewItem[];
  references: PreviewReferenceItem[];
  initialLead?: LeadItem | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

export function PreviewGeneratorView({
  aiStatus,
  leads,
  previews,
  initialLead,
  onRefresh,
  onNotify,
}: PreviewGeneratorViewProps) {
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [demandType, setDemandType] = useState<SketchDemandType>("DELIVERY");
  const [themeMode, setThemeMode] = useState<SketchThemeMode>("warm");
  const [primaryColor, setPrimaryColor] = useState("#FACC15");
  const [secondaryColor, setSecondaryColor] = useState("#DC2626");
  const [tone, setTone] = useState<SketchTone>("POPULAR_VIBRANTE");
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([
    "Montagem de combo / sabores",
    "Entrega + Retirada",
    "Pagamento Pix + Cartão",
    "Rastreio em tempo real",
    "Painel de gestão do dono",
  ]);
  const [companyName, setCompanyName] = useState("Cantina Bella Massa");
  const [niche, setNiche] = useState("Restaurante & Salgados");
  const [city, setCity] = useState("Americana - SP");
  const [phone, setPhone] = useState("19991234501");
  const [featuredProducts, setFeaturedProducts] = useState("");
  const [mainOffer, setMainOffer] = useState("");
  const [instructions, setInstructions] = useState("");

  const [aiBlueprint, setAiBlueprint] = useState<SketchBlueprint | null>(null);
  const [savingMode, setSavingMode] = useState<"gemini" | "instant" | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  const suggestBriefingForNiche = (targetNiche: string, targetDemand: SketchDemandType) => {
    const lower = targetNiche.toLowerCase();
    if (targetDemand === "DELIVERY" || lower.includes("restaurante") || lower.includes("pizza") || lower.includes("salgad")) {
      setFeaturedProducts("Combo Família 50un, Massa Artesanal Especial, Porção da Casa, Bebida 2L");
      setMainOffer("Entrega rápida na região ou retirada sem fila, pedido pronto no WhatsApp.");
      setTone("POPULAR_VIBRANTE");
      setSelectedFeatures([
        "Montagem de combo / sabores",
        "Entrega + Retirada",
        "Pagamento Pix + Cartão",
        "Rastreio em tempo real",
        "Painel de gestão do dono",
      ]);
      return;
    }
    if (targetDemand === "AGENDAMENTO" || lower.includes("clínica") || lower.includes("odonto") || lower.includes("barbearia") || lower.includes("pet")) {
      setFeaturedProducts("Avaliação Personalizada, Atendimento Completo, Pacote Mensal, Retorno Programado");
      setMainOffer("Agendamento online 24h com confirmação e lembrete automático no WhatsApp.");
      setTone(lower.includes("barbearia") ? "SOFISTICADO_PREMIUM" : "MODERNO_CLEAN");
      setSelectedFeatures([
        "Calendário e horários",
        "Pagamento Pix + Cartão",
        "Rastreio em tempo real",
        "Painel de gestão do dono",
        "Botão direto WhatsApp",
      ]);
      return;
    }
    setFeaturedProducts("Visita Técnica e Diagnóstico, Manutenção Completa, Projeto Sob Medida, Garantia 90 dias");
    setMainOffer("Orçamento transparente em 1 minuto com atendimento especializado na sua cidade.");
    setTone("DIRETO_PROMOCIONAL");
    setSelectedFeatures([
      "Calendário e horários",
      "Pagamento Pix + Cartão",
      "Painel de gestão do dono",
      "Oferta em destaque",
      "Botão direto WhatsApp",
    ]);
  };

  useEffect(() => {
    if (!initialLead) return;
    setSelectedLeadId(initialLead.id);
    setCompanyName(initialLead.companyName);
    setNiche(initialLead.niche);
    setCity(`${initialLead.city} - ${initialLead.state}`);
    setPhone(initialLead.phone);
    setAiBlueprint(null);

    const lower = initialLead.niche.toLowerCase();
    if (lower.includes("restaurante") || lower.includes("pizza") || lower.includes("churras") || lower.includes("salgad")) {
      setDemandType("DELIVERY");
      setThemeMode("warm");
      setPrimaryColor("#FACC15");
      setSecondaryColor("#DC2626");
      suggestBriefingForNiche(initialLead.niche, "DELIVERY");
    } else if (lower.includes("clínica") || lower.includes("clinica") || lower.includes("odonto") || lower.includes("fisio") || lower.includes("barbearia") || lower.includes("pet")) {
      setDemandType("AGENDAMENTO");
      setThemeMode(lower.includes("barbearia") ? "dark" : "clean");
      setPrimaryColor(lower.includes("barbearia") ? "#F59E0B" : "#0284C7");
      setSecondaryColor(lower.includes("barbearia") ? "#18181B" : "#0F172A");
      suggestBriefingForNiche(initialLead.niche, "AGENDAMENTO");
    } else {
      setDemandType("CATALOGO_ORCAMENTO");
      setThemeMode("dark");
      setPrimaryColor("#E11D48");
      setSecondaryColor("#18181B");
      suggestBriefingForNiche(initialLead.niche, "CATALOGO_ORCAMENTO");
    }
  }, [initialLead]);

  const handleSelectLead = (leadId: string) => {
    setSelectedLeadId(leadId);
    const found = leads.find((l) => l.id === leadId);
    if (!found) return;
    setCompanyName(found.companyName);
    setNiche(found.niche);
    setCity(`${found.city} - ${found.state}`);
    setPhone(found.phone);
    setAiBlueprint(null);
  };

  const toggleFeature = (feat: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(feat) ? prev.filter((f) => f !== feat) : [...prev, feat]
    );
  };

  const applyStylePreset = (preset: (typeof SKETCH_STYLE_PRESETS)[number]) => {
    setThemeMode(preset.mode);
    setPrimaryColor(preset.primaryColor);
    setSecondaryColor(preset.secondaryColor);
    setAiBlueprint((prev) =>
      prev
        ? {
            ...prev,
            theme: {
              mode: preset.mode,
              primaryColor: preset.primaryColor,
              secondaryColor: preset.secondaryColor,
            },
          }
        : null
    );
  };

  const liveBlueprint = useMemo(() => {
    if (aiBlueprint) {
      return {
        ...aiBlueprint,
        businessName: companyName || aiBlueprint.businessName,
        city: city || aiBlueprint.city,
        phone: phone || aiBlueprint.phone,
        theme: {
          mode: themeMode,
          primaryColor,
          secondaryColor,
        },
      };
    }

    return buildPresetSketchBlueprint({
      businessName: companyName,
      niche,
      city,
      phone,
      demandType,
      themeMode,
      primaryColor,
      secondaryColor,
      featuredProducts,
      mainOffer,
      tone,
      selectedFeatures,
      tagline: instructions.trim() || undefined,
    });
  }, [
    aiBlueprint,
    city,
    companyName,
    demandType,
    featuredProducts,
    instructions,
    mainOffer,
    niche,
    phone,
    primaryColor,
    secondaryColor,
    selectedFeatures,
    themeMode,
    tone,
  ]);

  const handleGenerateWithGemini = async () => {
    setSavingMode("gemini");
    try {
      const res = await fetch("/api/ai/generate-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: selectedLeadId || null,
          demandType,
          themeMode,
          companyName,
          niche,
          city,
          phone,
          accentColor: primaryColor,
          secondaryColor,
          tone,
          featuredProducts: featuredProducts.trim() || undefined,
          mainOffer: mainOffer.trim() || undefined,
          selectedFeatures,
          instructions: instructions.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        preview?: SitePreviewItem;
        blueprint?: SketchBlueprint;
      };
      if (!res.ok || !data.preview) {
        onNotify(data.error || "Não foi possível gerar o esboço com o Gemini.", "error");
        return;
      }
      if (data.blueprint) {
        setAiBlueprint(data.blueprint);
      }
      const fullUrl = `${window.location.origin}/preview/${data.preview.slug}`;
      await navigator.clipboard.writeText(fullUrl).catch(() => {});
      onNotify("Esboço multi-telas gerado pelo Gemini AI e link copiado.");
      await onRefresh();
    } catch {
      onNotify("Erro de conexão ao gerar esboço com Gemini.", "error");
    } finally {
      setSavingMode(null);
    }
  };

  const handleSaveInstant = async () => {
    setSavingMode("instant");
    try {
      const res = await fetch("/api/previews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: selectedLeadId || null,
          templateType: demandType,
          themeMode,
          companyName,
          niche,
          accentColor: primaryColor,
          secondaryColor,
          city,
          phone,
          tone,
          featuredProducts: featuredProducts.trim() || null,
          mainOffer: mainOffer.trim() || null,
          selectedFeatures,
          tagline: instructions.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        preview?: SitePreviewItem;
        blueprint?: SketchBlueprint;
      };
      if (!res.ok || !data.preview) {
        onNotify(data.error || "Falha ao publicar link do esboço.", "error");
        return;
      }
      if (data.blueprint) {
        setAiBlueprint(data.blueprint);
      }
      const fullUrl = `${window.location.origin}/preview/${data.preview.slug}`;
      await copyToClipboardSafe(fullUrl);
      onNotify("Link interativo de 6 telas publicado e copiado.");
      await onRefresh();
    } catch {
      onNotify("Erro de conexão ao salvar esboço.", "error");
    } finally {
      setSavingMode(null);
    }
  };

  const copyLink = async (slug: string) => {
    const fullUrl = `${window.location.origin}/preview/${slug}`;
    const ok = await copyToClipboardSafe(fullUrl);
    if (ok) {
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(null), 1600);
    } else {
      onNotify("Não foi possível copiar o link.", "error");
    }
  };

  const sharePreviewOnWhatsApp = (item: SitePreviewItem) => {
    const fullUrl = `${window.location.origin}/preview/${item.slug}`;
    const msg = `Olá! Montei uma prévia interativa exclusiva de como o aplicativo/site da ${item.companyName} ficaria (já com vitrine, pedido/agendamento e painel da loja).\n\nVeja clicando aqui: ${fullUrl}`;
    const targetPhone = item.phone || phone || "";
    const url = targetPhone
      ? buildWhatsAppUrl(targetPhone, msg)
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const loadExistingPreview = (item: SitePreviewItem) => {
    const bp = parseSketchBlueprint(item.blueprintJson);
    setCompanyName(item.companyName);
    setCity(item.city || "Americana - SP");
    setPhone(item.phone || "");
    if (bp) {
      setDemandType(bp.demandType);
      setThemeMode(bp.theme.mode);
      setPrimaryColor(bp.theme.primaryColor);
      setSecondaryColor(bp.theme.secondaryColor);
      setNiche(bp.niche);
      setAiBlueprint(bp);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Gerador de Esboços Multi-Telas
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Direcione demanda, produtos, tom da marca, módulos e cores para gerar protótipos interativos de 6 telas.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            suggestBriefingForNiche(niche, demandType);
            onNotify("Briefing sugerido preenchido com base no nicho.");
          }}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-crimson/50"
        >
          <Wand2 className="h-3.5 w-3.5 text-crimson" />
          Sugerir briefing pelo nicho
        </button>
      </div>

      {/* Painel de Direcionamento Profissional */}
      <section className="space-y-5 rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
        {/* Passo 1: Tipo de Demanda */}
        <div>
          <span className="mb-2 block text-xs font-semibold text-ink">
            1. Tipo de demanda do cliente
          </span>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(SKETCH_DEMAND_META) as SketchDemandType[]).map((dt) => {
              const active = demandType === dt;
              return (
                <button
                  key={dt}
                  type="button"
                  onClick={() => {
                    setDemandType(dt);
                    setAiBlueprint(null);
                  }}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    active
                      ? "border-crimson bg-crimson/15 text-ink"
                      : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                  }`}
                >
                  <div className="text-xs font-semibold text-ink">
                    {SKETCH_DEMAND_META[dt].label}
                  </div>
                  <div className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                    {SKETCH_DEMAND_META[dt].description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Passo 2: Identificação do Negócio */}
        <div className="grid grid-cols-1 gap-3 border-t border-subtle pt-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Lead do CRM</label>
            <select
              value={selectedLeadId}
              onChange={(e) => handleSelectLead(e.target.value)}
              className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
            >
              <option value="">Preenchimento livre</option>
              {leads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.companyName} ({l.city})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Empresa *</label>
            <input
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Nicho *</label>
            <input
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              placeholder="Ex: Salgadinhos, Odontologia, Barbearia"
              className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-ink-secondary">Cidade / UF</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-ink-secondary">WhatsApp</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink sm:text-xs"
            />
          </div>
        </div>

        {/* Passo 3: Direcionamento Guiado (Tom + Módulos + Produtos + Oferta) */}
        <div className="space-y-4 border-t border-subtle pt-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <span className="mb-2 block text-xs font-semibold text-ink">
                2. Personalidade e tom visual
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(SKETCH_TONE_META) as SketchTone[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTone(t)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      tone === t
                        ? "border-crimson bg-crimson/15 text-ink"
                        : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                    }`}
                  >
                    <div className="font-semibold text-ink">{SKETCH_TONE_META[t].label}</div>
                    <div className="mt-0.5 text-[10px] text-ink-muted">
                      {SKETCH_TONE_META[t].hint}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7">
              <span className="mb-2 block text-xs font-semibold text-ink">
                3. Módulos e recursos para destacar no esboço
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SKETCH_DIRECTION_FEATURES.map((feat) => {
                  const active = selectedFeatures.includes(feat);
                  return (
                    <button
                      key={feat}
                      type="button"
                      onClick={() => toggleFeature(feat)}
                      className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors ${
                        active
                          ? "border-emerald-brand/50 bg-emerald-brand/15 text-emerald-brand"
                          : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                      }`}
                    >
                      {active && <Check className="h-3 w-3" />}
                      {feat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Principais produtos ou serviços (separe por vírgula — atualiza ao vivo!)
              </label>
              <input
                value={featuredProducts}
                onChange={(e) => {
                  setFeaturedProducts(e.target.value);
                  setAiBlueprint(null);
                }}
                placeholder="Ex: Coxinha de frango, Bolinha de queijo, Mini churros, Combo Festa 50un"
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-xs"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Oferta principal ou diferencial da empresa
              </label>
              <input
                value={mainOffer}
                onChange={(e) => {
                  setMainOffer(e.target.value);
                  setAiBlueprint(null);
                }}
                placeholder="Ex: Entrega em 30 min • Caixa com 50 salgados por R$ 42,90"
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-xs"
              />
            </div>
          </div>
        </div>

        {/* Passo 4: Paleta e Estilo Visual */}
        <div className="grid grid-cols-1 gap-4 border-t border-subtle pt-4 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-6">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <Palette className="h-3.5 w-3.5 text-crimson" />
              4. Estilo de fundo e cores da marca
            </span>
            <div className="flex flex-wrap gap-1.5">
              {SKETCH_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyStylePreset(preset)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors ${
                    themeMode === preset.mode &&
                    primaryColor.toUpperCase() === preset.primaryColor.toUpperCase()
                      ? "border-crimson bg-crimson/15 text-ink"
                      : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                  }`}
                >
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: preset.primaryColor }}
                  />
                  <span>{preset.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 lg:col-span-6">
            <div>
              <label className="mb-1 block text-xs text-ink-secondary">Fundo</label>
              <select
                value={themeMode}
                onChange={(e) => setThemeMode(e.target.value as SketchThemeMode)}
                className="h-10 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink sm:text-xs"
              >
                <option value="warm">Claro Quente</option>
                <option value="clean">Clean Branco</option>
                <option value="dark">Dark Premium</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-ink-secondary">Cor principal</label>
              <div className="flex h-10 items-center gap-2 rounded-lg border border-subtle bg-canvas px-2.5">
                <input
                  type="color"
                  aria-label="Cor principal"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-6 w-7 cursor-pointer border-0 bg-transparent"
                />
                <span className="font-mono text-[11px] text-ink-secondary">
                  {primaryColor}
                </span>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-ink-secondary">Cor de ação</label>
              <div className="flex h-10 items-center gap-2 rounded-lg border border-subtle bg-canvas px-2.5">
                <input
                  type="color"
                  aria-label="Cor secundária"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="h-6 w-7 cursor-pointer border-0 bg-transparent"
                />
                <span className="font-mono text-[11px] text-ink-secondary">
                  {secondaryColor}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Passo 5: Instruções extras + Ações */}
        <div className="flex flex-col gap-3 border-t border-subtle pt-4 lg:flex-row lg:items-end">
          <div className="flex-1">
            <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
              5. Direcionamento extra para o Gemini (regras, seções especiais, observações)
            </label>
            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Ex: Destacar 2 unidades (Centro e Bairro Alto), enfatizar retirada agendada sem fila e incluir opção de combo festa…"
              className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={savingMode !== null || !aiStatus?.configured}
              onClick={() => void handleGenerateWithGemini()}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover disabled:opacity-45 sm:h-10 sm:flex-none"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              {savingMode === "gemini" ? "Gemini criando 6 telas…" : "Gerar com Gemini AI"}
            </button>

            <button
              type="button"
              disabled={savingMode !== null}
              onClick={() => void handleSaveInstant()}
              className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-strong hover:bg-hover disabled:opacity-45 sm:h-10 sm:flex-none"
            >
              <Zap className="h-3.5 w-3.5 text-emerald-brand" />
              {savingMode === "instant" ? "Publicando…" : "Publicar link agora"}
            </button>
          </div>
        </div>
      </section>

      {/* VISUALIZADOR INTERATIVO DE 6 TELAS + GALERIA */}
      <section className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
        <SketchShowcase blueprint={liveBlueprint} defaultView="mobile" />
      </section>

      {/* ESBOÇOS SALVOS COM ENVIO DIRETO NO WHATSAPP */}
      <section className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-semibold text-ink">
          Links de esboços gerados ({previews.length})
        </h2>
        {previews.length === 0 ? (
          <p className="text-xs text-ink-secondary">Nenhum esboço publicado ainda.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {previews.map((p) => (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-xl bg-canvas p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => loadExistingPreview(p)}
                      className="truncate text-left text-sm font-semibold text-ink hover:text-crimson"
                    >
                      {p.companyName}
                    </button>
                    <span
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: p.accentColor }}
                    />
                  </div>
                  <p className="mt-1 text-xs text-ink-muted">
                    {p.templateType === "GEMINI_AI" ? "Gerado via Gemini AI" : p.templateType}
                    {p.city ? ` (${p.city})` : ""}
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-ink-secondary">
                    /preview/{p.slug}
                  </p>
                </div>

                <div className="mt-3 flex items-center gap-1.5 border-t border-subtle pt-3">
                  <button
                    type="button"
                    onClick={() => sharePreviewOnWhatsApp(p)}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-brand px-2.5 text-xs font-semibold text-ink transition-opacity hover:opacity-90"
                  >
                    <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyLink(p.slug)}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 text-xs font-medium text-ink hover:bg-hover"
                  >
                    {copiedSlug === p.slug ? (
                      <Check className="h-3.5 w-3.5 text-emerald-brand" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedSlug === p.slug ? "Copiado" : "Link"}
                  </button>
                  <a
                    href={`/preview/${p.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Abrir prévia de ${p.companyName}`}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-crimson/15 text-crimson hover:bg-crimson/25"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
