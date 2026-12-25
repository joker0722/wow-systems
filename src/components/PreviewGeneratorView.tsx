"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  ExternalLink,
  Layers,
  ListChecks,
  MessageCircle,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { copyToClipboardSafe } from "@/lib/client-utils";
import { buildWhatsAppUrl } from "@/lib/constants";
import {
  buildPresetSketchBlueprint,
  DEFAULT_REVIEW_CHECKLIST,
  getBlueprintAuditWarnings,
  getReviewProgress,
  inferCatalogTemplateFromNiche,
  OFFER_CATALOG_TEMPLATES,
  parseSketchBlueprint,
  REVIEW_CHECKLIST_ITEMS,
  SKETCH_STYLE_PRESETS,
  switchBlueprintTemplate,
  type OfferCatalogTemplate,
  type SketchBlueprint,
  type SketchReviewChecklist,
  type SketchThemeMode,
} from "@/lib/sketch-blueprint";
import { SketchShowcase } from "@/components/SketchShowcase";
import { OfferTemplateCatalog } from "@/components/preview-editor/OfferTemplateCatalog";
import { CatalogItemsEditor } from "@/components/preview-editor/CatalogItemsEditor";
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

type EditorTab = "models" | "identity" | "catalog" | "review";

type StoredEditorDraft = {
  version: 2;
  savedAt: string;
  selectedLeadId: string;
  editingPreviewId: string | null;
  editingPreviewSlug: string | null;
  blueprint: SketchBlueprint;
  aiInstructions: string;
  hasUnpublishedChanges: boolean;
};

function createInitialBlueprint(): SketchBlueprint {
  const defaultTemplate = OFFER_CATALOG_TEMPLATES[0]; // Pizzaria: Forno & Mesa Editorial
  return buildPresetSketchBlueprint({
    businessName: "Pizzaria Forno da Praça",
    niche: "Pizzaria Artesanal",
    city: "Americana - SP",
    phone: "19991234501",
    demandType: defaultTemplate.demandType,
    themeMode: defaultTemplate.theme.mode,
    primaryColor: defaultTemplate.theme.primaryColor,
    secondaryColor: defaultTemplate.theme.secondaryColor,
    catalogTemplateId: defaultTemplate.id,
    layoutVariant: defaultTemplate.layoutVariant,
    businessHours: defaultTemplate.businessHours,
  });
}

export function PreviewGeneratorView({
  user,
  aiStatus,
  leads,
  previews,
  initialLead,
  onRefresh,
  onNotify,
}: PreviewGeneratorViewProps) {
  const draftStorageKey = `wow_preview_editor_draft_v2:${user.id}:${user.activeBrand}`;

  const [activeTab, setActiveTab] = useState<EditorTab>("models");
  const [mobilePane, setMobilePane] = useState<"editor" | "preview">("editor");
  const [selectedLeadId, setSelectedLeadId] = useState("");
  const [editingPreviewId, setEditingPreviewId] = useState<string | null>(null);
  const [editingPreviewSlug, setEditingPreviewSlug] = useState<string | null>(null);
  const [blueprint, setBlueprint] = useState<SketchBlueprint>(() => createInitialBlueprint());
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const [aiInstructions, setAiInstructions] = useState("");

  // Status de salvamento, rascunho e erros
  const [draftReady, setDraftReady] = useState(false);
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<string | null>(null);
  const [hasUnpublishedChanges, setHasUnpublishedChanges] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [lastPublishedAt, setLastPublishedAt] = useState<string | null>(null);
  const [aiDraftLoading, setAiDraftLoading] = useState(false);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  // Confirmações seguras para ações destrutivas
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [deletePreviewTarget, setDeletePreviewTarget] = useState<SitePreviewItem | null>(null);
  const [deletingPreview, setDeletingPreview] = useState(false);

  const initialLeadAppliedRef = useRef<string | null>(null);

  // 1. Restaura rascunho persistido ao recarregar (suporta F5, WebView2, Android e pull-to-refresh iOS)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(draftStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<StoredEditorDraft>;
        if (parsed && parsed.version === 2 && parsed.blueprint?.businessName) {
          setBlueprint(parsed.blueprint);
          setSelectedLeadId(parsed.selectedLeadId || "");
          setEditingPreviewId(parsed.editingPreviewId || null);
          setEditingPreviewSlug(parsed.editingPreviewSlug || null);
          setAiInstructions(parsed.aiInstructions || "");
          setHasUnpublishedChanges(Boolean(parsed.hasUnpublishedChanges));
          setLastDraftSavedAt(parsed.savedAt || null);
          setDraftRestoredAt(parsed.savedAt || new Date().toISOString());
        }
      }
    } catch {
      // ignora em contextos restritos
    } finally {
      setDraftReady(true);
    }
  }, [draftStorageKey]);

  // 2. Auto-save contínuo de rascunho no localStorage com proteção contra QuotaExceededError
  useEffect(() => {
    if (!draftReady) return;
    const timer = window.setTimeout(() => {
      const nowIso = new Date().toISOString();
      const payload: StoredEditorDraft = {
        version: 2,
        savedAt: nowIso,
        selectedLeadId,
        editingPreviewId,
        editingPreviewSlug,
        blueprint,
        aiInstructions,
        hasUnpublishedChanges,
      };
      try {
        window.localStorage.setItem(draftStorageKey, JSON.stringify(payload));
        setLastDraftSavedAt(nowIso);
      } catch {
        // Fallback seguro: preserva textos, preços, variações e URLs do servidor removendo apenas data URLs inline pesadas
        try {
          const slimPayload: StoredEditorDraft = {
            ...payload,
            blueprint: {
              ...blueprint,
              catalogItems: blueprint.catalogItems.map((it) => ({
                ...it,
                imageUrl:
                  it.imageUrl && it.imageUrl.startsWith("data:") ? null : it.imageUrl,
              })),
            },
          };
          window.localStorage.setItem(draftStorageKey, JSON.stringify(slimPayload));
          setLastDraftSavedAt(nowIso);
          setSaveError(
            "Armazenamento local próximo do limite: textos, preços e variações foram preservados, mas fotos locais em base64 não couberam no rascunho. Envie fotos conectadas ao servidor ou publique."
          );
        } catch {
          setSaveError(
            "Armazenamento local cheio para o rascunho. Publique no servidor para não perder as edições."
          );
        }
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    aiInstructions,
    blueprint,
    draftReady,
    draftStorageKey,
    editingPreviewId,
    editingPreviewSlug,
    hasUnpublishedChanges,
    selectedLeadId,
  ]);

  // 3. Reaproveita lead vindo da ficha detalhada (initialLead)
  useEffect(() => {
    if (!draftReady || !initialLead) return;
    if (initialLeadAppliedRef.current === initialLead.id) return;
    initialLeadAppliedRef.current = initialLead.id;

    const matchedTpl = inferCatalogTemplateFromNiche(initialLead.niche);
    const nextBp = buildPresetSketchBlueprint({
      businessName: initialLead.companyName,
      niche: initialLead.niche,
      city: `${initialLead.city} - ${initialLead.state}`,
      phone: initialLead.phone,
      demandType: matchedTpl.demandType,
      themeMode: matchedTpl.theme.mode,
      primaryColor: matchedTpl.theme.primaryColor,
      secondaryColor: matchedTpl.theme.secondaryColor,
      catalogTemplateId: matchedTpl.id,
      layoutVariant: matchedTpl.layoutVariant,
      businessHours: matchedTpl.businessHours,
    });
    setSelectedLeadId(initialLead.id);
    setEditingPreviewId(null);
    setEditingPreviewSlug(null);
    setBlueprint(nextBp);
    setHasUnpublishedChanges(true);
    setSaveState("idle");
    setSaveError(null);
  }, [draftReady, initialLead]);

  // Suporte a Escape e botão Voltar do Android (wow:back) nos modais internos
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (deletePreviewTarget) setDeletePreviewTarget(null);
        else if (confirmDiscardOpen) setConfirmDiscardOpen(false);
      }
    };
    const onNativeBack = (e: Event) => {
      if (deletePreviewTarget) {
        e.preventDefault();
        setDeletePreviewTarget(null);
      } else if (confirmDiscardOpen) {
        e.preventDefault();
        setConfirmDiscardOpen(false);
      } else if (mobilePane === "preview") {
        e.preventDefault();
        setMobilePane("editor");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wow:back", onNativeBack);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wow:back", onNativeBack);
    };
  }, [confirmDiscardOpen, deletePreviewTarget, mobilePane]);

  const mutateBlueprint = (updater: (prev: SketchBlueprint) => SketchBlueprint) => {
    setBlueprint((prev) => updater(prev));
    setHasUnpublishedChanges(true);
    setSaveState("idle");
    setSaveError(null);
  };

  const reviewChecklist: SketchReviewChecklist = blueprint.meta?.reviewChecklist ?? {
    ...DEFAULT_REVIEW_CHECKLIST,
  };
  const reviewProgress = useMemo(
    () => getReviewProgress(reviewChecklist),
    [reviewChecklist]
  );
  const auditWarnings = useMemo(() => getBlueprintAuditWarnings(blueprint), [blueprint]);

  const toggleReviewItem = (
    key: keyof Pick<
      SketchReviewChecklist,
      | "pricesReviewed"
      | "productsReviewed"
      | "hoursReviewed"
      | "contactsReviewed"
      | "promisesReviewed"
    >
  ) => {
    mutateBlueprint((prev) => {
      const current = prev.meta?.reviewChecklist ?? { ...DEFAULT_REVIEW_CHECKLIST };
      return {
        ...prev,
        meta: {
          ...prev.meta,
          reviewChecklist: {
            ...current,
            [key]: !current[key],
          },
        },
      };
    });
  };

  const handleSelectLead = (leadId: string) => {
    setSelectedLeadId(leadId);
    const found = leads.find((l) => l.id === leadId);
    if (!found) return;

    mutateBlueprint((prev) => ({
      ...prev,
      businessName: found.companyName,
      niche: found.niche,
      city: `${found.city} - ${found.state}`,
      phone: found.phone,
      neighborhood: found.address || prev.neighborhood,
      checkout: {
        ...prev.checkout,
        addressPlaceholder: found.address || `${found.city} - ${found.state}`,
      },
      meta: {
        ...prev.meta,
        reviewChecklist: {
          ...(prev.meta?.reviewChecklist ?? DEFAULT_REVIEW_CHECKLIST),
          contactsReviewed: false,
        },
      },
    }));
    onNotify(`Dados de ${found.companyName} aplicados sem perder seu catálogo atual.`);
  };

  const handleSwitchTemplateKeepContent = (tpl: OfferCatalogTemplate) => {
    mutateBlueprint((prev) => switchBlueprintTemplate(prev, tpl.id, { replaceContent: false }));
    onNotify(`Composição "${tpl.name}" aplicada mantendo 100% do seu conteúdo.`);
  };

  const handleSwitchTemplateWithExamples = (tpl: OfferCatalogTemplate) => {
    mutateBlueprint((prev) => switchBlueprintTemplate(prev, tpl.id, { replaceContent: true }));
    setFocusedItemId(null);
    onNotify(
      `Modelo "${tpl.name}" carregado com dados de exemplo (revise antes de publicar).`
    );
  };

  const handleGenerateAiDraft = async () => {
    setAiDraftLoading(true);
    setSaveError(null);
    try {
      const res = await fetch("/api/ai/generate-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: selectedLeadId || null,
          demandType: blueprint.demandType,
          themeMode: blueprint.theme.mode,
          companyName: blueprint.businessName,
          niche: blueprint.niche,
          city: blueprint.city,
          phone: blueprint.phone,
          accentColor: blueprint.theme.primaryColor,
          secondaryColor: blueprint.theme.secondaryColor,
          catalogTemplateId: blueprint.meta?.catalogTemplateId,
          instructions: aiInstructions.trim() || undefined,
          draftOnly: true,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        blueprint?: SketchBlueprint;
      };
      if (!res.ok || !data.blueprint) {
        const msg = data.error || "Não foi possível gerar sugestões com o Gemini.";
        setSaveError(msg);
        onNotify(msg, "error");
        return;
      }
      setBlueprint(data.blueprint);
      setHasUnpublishedChanges(true);
      setActiveTab("catalog");
      onNotify(
        "Rascunho gerado pelo Gemini! Todos os itens foram marcados como EXEMPLO para sua revisão."
      );
    } catch {
      const msg = "Erro de conexão ao consultar o Gemini AI.";
      setSaveError(msg);
      onNotify(msg, "error");
    } finally {
      setAiDraftLoading(false);
    }
  };

  const handlePublishOrUpdate = async (mode: "update" | "new") => {
    if (!reviewProgress.allReviewed) {
      setActiveTab("review");
      const msg = `Complete a revisão humana obrigatória (${reviewProgress.completedCount}/${reviewProgress.totalCount}) antes de gerar ou atualizar o link.`;
      setSaveError(msg);
      onNotify(msg, "error");
      return;
    }

    setSaveState("saving");
    setSaveError(null);
    try {
      const isUpdate = mode === "update" && Boolean(editingPreviewId);
      const url = isUpdate ? `/api/previews/${editingPreviewId}` : "/api/previews";
      const method = isUpdate ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isUpdate
            ? {
                leadId: selectedLeadId || null,
                blueprint,
                requireHumanReview: true,
              }
            : {
                leadId: selectedLeadId || null,
                templateType: blueprint.demandType,
                themeMode: blueprint.theme.mode,
                companyName: blueprint.businessName,
                niche: blueprint.niche,
                accentColor: blueprint.theme.primaryColor,
                secondaryColor: blueprint.theme.secondaryColor,
                city: blueprint.city,
                phone: blueprint.phone,
                tagline: blueprint.hero.subtitle,
                blueprint,
                requireHumanReview: true,
              }
        ),
      });

      const data = (await res.json()) as {
        error?: string;
        preview?: SitePreviewItem;
        blueprint?: SketchBlueprint;
      };

      if (!res.ok || !data.preview) {
        const msg = data.error || "Falha ao salvar esboço no servidor.";
        setSaveState("error");
        setSaveError(msg);
        onNotify(msg, "error");
        return;
      }

      if (data.blueprint) {
        setBlueprint(data.blueprint);
      }
      setEditingPreviewId(data.preview.id);
      setEditingPreviewSlug(data.preview.slug);
      setHasUnpublishedChanges(false);
      setSaveState("saved");
      setLastPublishedAt(new Date().toISOString());

      const fullUrl = `${window.location.origin}/preview/${data.preview.slug}`;
      await copyToClipboardSafe(fullUrl);
      onNotify(
        isUpdate
          ? "Link existente atualizado e copiado!"
          : "Novo link de demonstração publicado e copiado!"
      );
      await onRefresh();
    } catch {
      const msg = "Erro de conexão ao salvar no servidor. Seu rascunho local foi preservado.";
      setSaveState("error");
      setSaveError(msg);
      onNotify(msg, "error");
    }
  };

  const handleDiscardDraft = () => {
    try {
      window.localStorage.removeItem(draftStorageKey);
    } catch {
      // ignora
    }
    setBlueprint(createInitialBlueprint());
    setSelectedLeadId("");
    setEditingPreviewId(null);
    setEditingPreviewSlug(null);
    setFocusedItemId(null);
    setAiInstructions("");
    setHasUnpublishedChanges(false);
    setDraftRestoredAt(null);
    setLastDraftSavedAt(null);
    setSaveState("idle");
    setSaveError(null);
    setConfirmDiscardOpen(false);
    onNotify("Rascunho descartado e editor reiniciado.");
  };

  const loadExistingPreview = (item: SitePreviewItem) => {
    const bp = parseSketchBlueprint(item.blueprintJson);
    setEditingPreviewId(item.id);
    setEditingPreviewSlug(item.slug);
    setSelectedLeadId(item.leadId || "");
    if (bp) {
      setBlueprint(bp);
    } else {
      const fallbackTpl = inferCatalogTemplateFromNiche(item.templateType);
      setBlueprint(
        buildPresetSketchBlueprint({
          businessName: item.companyName,
          niche: fallbackTpl.nicheLabel,
          city: item.city || "Americana - SP",
          phone: item.phone || "",
          demandType: fallbackTpl.demandType,
          themeMode: fallbackTpl.theme.mode,
          primaryColor: item.accentColor || fallbackTpl.theme.primaryColor,
          secondaryColor: fallbackTpl.theme.secondaryColor,
          tagline: item.tagline || undefined,
          catalogTemplateId: fallbackTpl.id,
          layoutVariant: fallbackTpl.layoutVariant,
        })
      );
    }
    setHasUnpublishedChanges(false);
    setSaveState("idle");
    setSaveError(null);
    setActiveTab("catalog");
    onNotify(`Esboço "${item.companyName}" carregado no editor.`);
  };

  const handleDeletePreview = async () => {
    if (!deletePreviewTarget) return;
    setDeletingPreview(true);
    try {
      const res = await fetch(`/api/previews/${deletePreviewTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível excluir o esboço.", "error");
        return;
      }
      if (editingPreviewId === deletePreviewTarget.id) {
        setEditingPreviewId(null);
        setEditingPreviewSlug(null);
      }
      onNotify(`Esboço "${deletePreviewTarget.companyName}" excluído.`);
      setDeletePreviewTarget(null);
      await onRefresh();
    } catch {
      onNotify("Erro de conexão ao excluir esboço.", "error");
    } finally {
      setDeletingPreview(false);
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
    const msg = `Olá! Preparei uma demonstração interativa sob medida para a ${item.companyName} (cardápio/vitrine e experiência no celular).\n\nVeja clicando aqui: ${fullUrl}`;
    const targetPhone = item.phone || blueprint.phone || "";
    const url = targetPhone
      ? buildWhatsAppUrl(targetPhone, msg)
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const formatShortTime = (iso: string | null) => {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho + Status de Rascunho & Salvamento */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Ofertas, Modelos &amp; Editor
            </h1>
            {editingPreviewSlug ? (
              <span className="rounded-lg border border-emerald-brand/35 bg-emerald-brand/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-brand">
                Editando /preview/{editingPreviewSlug}
              </span>
            ) : (
              <span className="rounded-lg border border-subtle bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-ink-secondary">
                Rascunho de prévia
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            Escolha a oferta e composição visual, edite categorias, itens, fotos, preços e variações, e revise tudo antes de gerar o link.
          </p>
        </div>

        {/* Barra de status de salvamento + descartar */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div
            role="status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 ${
              saveState === "error"
                ? "border-danger-brand/45 bg-danger-brand/10 text-danger-brand"
                : saveState === "saving"
                  ? "border-crimson/40 bg-crimson/10 text-crimson"
                  : hasUnpublishedChanges
                    ? "border-amber-brand/40 bg-amber-brand/10 text-amber-brand"
                    : "border-emerald-brand/35 bg-emerald-brand/10 text-emerald-brand"
            }`}
          >
            {saveState === "saving" ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>Salvando no servidor…</span>
              </>
            ) : saveState === "error" ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Falha ao salvar (rascunho preservado)</span>
              </>
            ) : hasUnpublishedChanges ? (
              <>
                <Clock className="h-3.5 w-3.5" />
                <span>
                  Rascunho salvo localmente
                  {lastDraftSavedAt ? ` às ${formatShortTime(lastDraftSavedAt)}` : ""}
                </span>
              </>
            ) : lastPublishedAt ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Publicado às {formatShortTime(lastPublishedAt)}</span>
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                <span>Rascunho protegido ao recarregar</span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setConfirmDiscardOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-subtle bg-surface px-3 text-xs font-medium text-ink-secondary hover:border-danger-brand/40 hover:text-danger-brand"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reiniciar
          </button>
        </div>
      </div>

      {/* Banner de rascunho restaurado após reload */}
      {draftRestoredAt && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-4 py-2.5 text-xs text-ink-secondary">
          <span>
            Rascunho restaurado automaticamente do aparelho (salvo às{" "}
            <strong className="font-mono text-ink">{formatShortTime(draftRestoredAt)}</strong>).
          </span>
          <button
            type="button"
            onClick={() => setDraftRestoredAt(null)}
            className="font-semibold text-ink hover:underline"
          >
            Entendi
          </button>
        </div>
      )}

      {/* Banner de erro claro com retry */}
      {saveError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-brand/45 bg-danger-brand/10 px-4 py-3 text-xs text-danger-brand"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{saveError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSaveError(null)}
            className="rounded-lg border border-danger-brand/35 px-2.5 py-1 text-[11px] font-semibold"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Alternador Sticky Mobile (< xl): Editor vs Prévia ao Vivo */}
      <div className="sticky top-[56px] z-10 flex items-center gap-1.5 rounded-xl border border-subtle bg-surface/95 p-1.5 backdrop-blur-md xl:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("editor")}
          className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
            mobilePane === "editor"
              ? "bg-crimson text-on-accent"
              : "text-ink-secondary hover:text-ink"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Editor ({reviewProgress.completedCount}/{reviewProgress.totalCount})
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("preview")}
          className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors ${
            mobilePane === "preview"
              ? "bg-crimson text-on-accent"
              : "text-ink-secondary hover:text-ink"
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          Prévia ao vivo
        </button>
      </div>

      {/* ÁREA PRINCIPAL SPLIT-SCREEN (Desktop: Editor esquerda + Prévia fixa direita) */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* COLUNA ESQUERDA: EDITOR ESTRUTURADO */}
        <section
          className={`space-y-4 rounded-2xl border border-subtle bg-surface p-4 sm:p-5 xl:col-span-6 ${
            mobilePane === "preview" ? "hidden xl:block" : "block"
          }`}
        >
          {/* Abas do Editor */}
          <div
            role="tablist"
            aria-label="Etapas do editor de ofertas"
            className="grid grid-cols-2 gap-1.5 sm:grid-cols-4"
          >
            {(
              [
                { id: "models", label: "1. Modelos", icon: Layers },
                { id: "identity", label: "2. Dados & Capa", icon: Palette },
                {
                  id: "catalog",
                  label: `3. Itens (${blueprint.catalogItems.length})`,
                  icon: SlidersHorizontal,
                },
                {
                  id: "review",
                  label: `4. Revisar (${reviewProgress.completedCount}/${reviewProgress.totalCount})`,
                  icon: ListChecks,
                },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-crimson bg-crimson text-on-accent"
                      : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* ABA 1: CATÁLOGO DE OFERTAS E COMPOSIÇÕES VISUAIS */}
          {activeTab === "models" && (
            <OfferTemplateCatalog
              activeTemplateId={blueprint.meta?.catalogTemplateId}
              onSelectKeepContent={handleSwitchTemplateKeepContent}
              onSelectWithExampleContent={handleSwitchTemplateWithExamples}
            />
          )}

          {/* ABA 2: IDENTIDADE, CAPA, CORES, HORÁRIOS E IA EM RASCUNHO */}
          {activeTab === "identity" && (
            <div className="space-y-5">
              {/* Reaproveitar Lead do CRM */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Puxar dados de um Lead do CRM
                  </label>
                  <select
                    value={selectedLeadId}
                    onChange={(e) => handleSelectLead(e.target.value)}
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:text-xs"
                  >
                    <option value="">Preenchimento livre</option>
                    {leads.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.companyName} ({l.city}/{l.state})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Nome da empresa *
                  </label>
                  <input
                    type="text"
                    value={blueprint.businessName}
                    onChange={(e) =>
                      mutateBlueprint((p) => ({ ...p, businessName: e.target.value }))
                    }
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Nicho / Especialidade
                  </label>
                  <input
                    type="text"
                    value={blueprint.niche}
                    onChange={(e) => mutateBlueprint((p) => ({ ...p, niche: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    WhatsApp real (com DDD) *
                  </label>
                  <input
                    type="tel"
                    value={blueprint.phone}
                    onChange={(e) => mutateBlueprint((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="19991234567"
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink focus:border-crimson sm:text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Cidade / UF
                  </label>
                  <input
                    type="text"
                    value={blueprint.city}
                    onChange={(e) => mutateBlueprint((p) => ({ ...p, city: e.target.value }))}
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Bairro / Endereço
                  </label>
                  <input
                    type="text"
                    value={blueprint.neighborhood || ""}
                    onChange={(e) =>
                      mutateBlueprint((p) => ({
                        ...p,
                        neighborhood: e.target.value,
                        checkout: { ...p.checkout, addressPlaceholder: e.target.value || p.city },
                      }))
                    }
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:text-xs"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-ink-secondary">
                    Horário de funcionamento *
                  </label>
                  <input
                    type="text"
                    value={blueprint.meta?.businessHours || ""}
                    onChange={(e) =>
                      mutateBlueprint((p) => ({
                        ...p,
                        meta: { ...p.meta, businessHours: e.target.value },
                      }))
                    }
                    placeholder="Ex: Ter a Dom • 18h00 às 23h30"
                    className="h-10 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:text-xs"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      Status no topo
                    </label>
                    <input
                      type="text"
                      value={blueprint.statusLabel}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({ ...p, statusLabel: e.target.value }))
                      }
                      className="h-10 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink focus:border-crimson sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      Prazo / Tempo
                    </label>
                    <input
                      type="text"
                      value={blueprint.etaBadge}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({ ...p, etaBadge: e.target.value }))
                      }
                      className="h-10 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink focus:border-crimson sm:text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Capa / Hero */}
              <div className="space-y-3 border-t border-subtle pt-4">
                <h3 className="text-xs font-semibold text-ink">Capa e Chamada Principal</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">Selo superior</label>
                    <input
                      type="text"
                      value={blueprint.hero.badge}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({
                          ...p,
                          hero: { ...p.hero, badge: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">Título</label>
                    <input
                      type="text"
                      value={blueprint.hero.headline}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({
                          ...p,
                          hero: { ...p.hero, headline: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">Destaque</label>
                    <input
                      type="text"
                      value={blueprint.hero.highlight}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({
                          ...p,
                          hero: { ...p.hero, highlight: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink sm:text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-ink-secondary">
                    Subtítulo / Oferta principal
                  </label>
                  <textarea
                    rows={2}
                    value={blueprint.hero.subtitle}
                    onChange={(e) =>
                      mutateBlueprint((p) => ({
                        ...p,
                        hero: { ...p.hero, subtitle: e.target.value },
                      }))
                    }
                    className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-base text-ink sm:text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">
                      Botão principal da capa
                    </label>
                    <input
                      type="text"
                      value={blueprint.hero.ctaLabel}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({
                          ...p,
                          hero: { ...p.hero, ctaLabel: e.target.value },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink sm:text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">
                      Taxa de entrega / reserva (R$)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min={0}
                      value={blueprint.checkout.feeValue}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({
                          ...p,
                          checkout: {
                            ...p.checkout,
                            feeValue: Math.max(0, Number(e.target.value) || 0),
                          },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-subtle bg-canvas px-2.5 font-mono text-base text-ink sm:text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Paleta e Estilo */}
              <div className="space-y-3 border-t border-subtle pt-4">
                <h3 className="text-xs font-semibold text-ink">Paleta e Tema Visual</h3>
                <div className="flex flex-wrap gap-1.5">
                  {SKETCH_STYLE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() =>
                        mutateBlueprint((p) => ({
                          ...p,
                          theme: {
                            mode: preset.mode,
                            primaryColor: preset.primaryColor,
                            secondaryColor: preset.secondaryColor,
                          },
                        }))
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 text-xs text-ink-secondary hover:border-strong hover:text-ink"
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: preset.primaryColor }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">Fundo</label>
                    <select
                      value={blueprint.theme.mode}
                      onChange={(e) =>
                        mutateBlueprint((p) => ({
                          ...p,
                          theme: { ...p.theme, mode: e.target.value as SketchThemeMode },
                        }))
                      }
                      className="h-9 w-full rounded-lg border border-subtle bg-canvas px-2 text-base text-ink sm:text-xs"
                    >
                      <option value="warm">Claro Quente</option>
                      <option value="clean">Clean Branco</option>
                      <option value="dark">Dark Premium</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">Principal</label>
                    <div className="flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2">
                      <input
                        type="color"
                        aria-label="Cor principal"
                        value={blueprint.theme.primaryColor}
                        onChange={(e) =>
                          mutateBlueprint((p) => ({
                            ...p,
                            theme: { ...p.theme, primaryColor: e.target.value },
                          }))
                        }
                        className="h-6 w-6 cursor-pointer border-0 bg-transparent"
                      />
                      <span className="font-mono text-[10px] text-ink-secondary">
                        {blueprint.theme.primaryColor}
                      </span>
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-ink-secondary">Ação</label>
                    <div className="flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2">
                      <input
                        type="color"
                        aria-label="Cor de ação"
                        value={blueprint.theme.secondaryColor}
                        onChange={(e) =>
                          mutateBlueprint((p) => ({
                            ...p,
                            theme: { ...p.theme, secondaryColor: e.target.value },
                          }))
                        }
                        className="h-6 w-6 cursor-pointer border-0 bg-transparent"
                      />
                      <span className="font-mono text-[10px] text-ink-secondary">
                        {blueprint.theme.secondaryColor}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Assistente Gemini em modo Rascunho (sem publicar sem revisão) */}
              <div className="space-y-2.5 rounded-xl border border-subtle bg-canvas p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <Sparkles className="h-3.5 w-3.5 text-crimson" />
                    Gerar sugestões com Gemini AI (apenas rascunho)
                  </span>
                  <span className="text-[10px] text-ink-muted">
                    {aiStatus?.configured ? "Gemini ativo" : "Chave pendente"}
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={aiInstructions}
                  onChange={(e) => setAiInstructions(e.target.value)}
                  placeholder="Opcional: descreva especialidades reais da empresa para o Gemini sugerir o rascunho (tudo será marcado como exemplo para sua revisão)…"
                  className="w-full rounded-lg border border-subtle bg-surface px-3 py-2 text-base text-ink placeholder:text-ink-muted sm:text-xs"
                />
                <button
                  type="button"
                  disabled={aiDraftLoading || !aiStatus?.configured}
                  onClick={() => void handleGenerateAiDraft()}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-crimson/40 bg-crimson/15 px-3 text-xs font-semibold text-ink hover:bg-crimson/25 disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5 text-crimson" />
                  {aiDraftLoading ? "Gerando rascunho…" : "Preencher rascunho com IA"}
                </button>
              </div>
            </div>
          )}

          {/* ABA 3: CATEGORIAS, ITENS, FOTOS, PREÇOS E VARIAÇÕES */}
          {activeTab === "catalog" && (
            <CatalogItemsEditor
              categories={blueprint.categories}
              items={blueprint.catalogItems}
              focusedItemId={focusedItemId}
              onFocusItem={setFocusedItemId}
              onChangeCategories={(nextCategories, nextItems) =>
                mutateBlueprint((prev) => ({
                  ...prev,
                  categories: nextCategories,
                  ...(nextItems ? { catalogItems: nextItems } : {}),
                }))
              }
              onChangeItems={(nextItems) =>
                mutateBlueprint((prev) => ({
                  ...prev,
                  catalogItems: nextItems,
                  meta: {
                    ...prev.meta,
                    isExampleContent: nextItems.some((i) => Boolean(i.isExample)),
                  },
                }))
              }
              onNotify={onNotify}
            />
          )}

          {/* ABA 4: REVISÃO HUMANA OBRIGATÓRIA & PUBLICAR */}
          {activeTab === "review" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-brand/40 bg-amber-brand/10 p-3.5 text-xs text-ink">
                <div className="flex items-center gap-2 font-bold text-amber-brand">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Revisão humana obrigatória antes de gerar ou atualizar link
                </div>
                <p className="mt-1 leading-relaxed text-ink-secondary">
                  Dados inventados ou de exemplo nunca devem chegar ao cliente como se fossem reais. Confirme os 5 pontos abaixo para liberar o link compartilhável.
                </p>
              </div>

              {/* Alertas automáticos do blueprint */}
              {auditWarnings.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-subtle bg-canvas p-3.5">
                  <div className="text-xs font-semibold text-ink">
                    Pontos detectados para conferir ({auditWarnings.length})
                  </div>
                  <ul className="space-y-1 text-xs">
                    {auditWarnings.map((w, idx) => (
                      <li
                        key={idx}
                        className={`flex items-start gap-2 ${
                          w.level === "warning" ? "text-amber-brand" : "text-ink-secondary"
                        }`}
                      >
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{w.message}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Checklist de 5 itens */}
              <div className="space-y-2">
                {REVIEW_CHECKLIST_ITEMS.map((item) => {
                  const checked = Boolean(reviewChecklist[item.key]);
                  return (
                    <label
                      key={item.key}
                      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                        checked
                          ? "border-emerald-brand/45 bg-emerald-brand/10"
                          : "border-subtle bg-canvas hover:border-strong"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleReviewItem(item.key)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-emerald-brand"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-ink">{item.label}</div>
                        <p className="mt-0.5 text-[11px] leading-snug text-ink-secondary">
                          {item.detail}
                        </p>
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Botões de publicação */}
              <div className="flex flex-col gap-2 border-t border-subtle pt-4 sm:flex-row">
                {editingPreviewId && (
                  <button
                    type="button"
                    disabled={saveState === "saving" || !reviewProgress.allReviewed}
                    onClick={() => void handlePublishOrUpdate("update")}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-brand px-4 text-xs font-bold text-on-status transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Save className="h-4 w-4" />
                    {saveState === "saving"
                      ? "Atualizando link…"
                      : "Salvar alterações no link existente"}
                  </button>
                )}

                <button
                  type="button"
                  disabled={saveState === "saving" || !reviewProgress.allReviewed}
                  onClick={() => void handlePublishOrUpdate("new")}
                  className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-xs font-bold text-on-accent transition-colors hover:bg-crimson-hover disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <ExternalLink className="h-4 w-4" />
                  {saveState === "saving"
                    ? "Publicando…"
                    : editingPreviewId
                      ? "Publicar como novo link"
                      : "Publicar link de demonstração"}
                </button>
              </div>

              {!reviewProgress.allReviewed && (
                <p className="text-center text-[11px] text-amber-brand">
                  Faltam {reviewProgress.totalCount - reviewProgress.completedCount} item(ns) na revisão humana para liberar a publicação.
                </p>
              )}
            </div>
          )}
        </section>

        {/* COLUNA DIREITA: PRÉVIA AO VIVO (CELULAR, DESKTOP E 6 TELAS) */}
        <section
          className={`rounded-2xl border border-subtle bg-surface p-4 sm:p-5 xl:sticky xl:top-20 xl:col-span-6 xl:self-start ${
            mobilePane === "editor" ? "hidden xl:block" : "block"
          }`}
        >
          <SketchShowcase
            blueprint={blueprint}
            defaultView="mobile"
            context="editor"
            selectedItemId={focusedItemId}
            onEditItem={(itemId) => {
              setFocusedItemId(itemId);
              setActiveTab("catalog");
              setMobilePane("editor");
            }}
            onEditSection={(sec) => {
              setActiveTab(sec === "catalog" ? "catalog" : "identity");
              setMobilePane("editor");
            }}
          />
        </section>
      </div>

      {/* LINKS DE ESBOÇOS PUBLICADOS */}
      <section className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Links de demonstração publicados ({previews.length})
            </h2>
            <p className="text-xs text-ink-muted">
              Clique em um esboço para reabrir no editor sem perder o link já enviado.
            </p>
          </div>
        </div>

        {previews.length === 0 ? (
          <p className="text-xs text-ink-secondary">
            Nenhum esboço publicado ainda. Conclua a revisão humana na aba 4 para gerar o primeiro link.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {previews.map((p) => {
              const parsedBp = parseSketchBlueprint(p.blueprintJson);
              const rev = getReviewProgress(parsedBp?.meta?.reviewChecklist);
              const isEditingThis = editingPreviewId === p.id;
              return (
                <div
                  key={p.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 ${
                    isEditingThis
                      ? "border-crimson bg-crimson/5"
                      : "border-subtle bg-canvas"
                  }`}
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
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                      <span>{p.templateType}</span>
                      {p.city && <span>· {p.city}</span>}
                      {rev.allReviewed ? (
                        <span className="rounded bg-emerald-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-brand">
                          Revisado
                        </span>
                      ) : (
                        <span className="rounded bg-amber-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-brand">
                          Legado / revisar
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] text-ink-secondary">
                      /preview/{p.slug}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5 border-t border-subtle pt-3">
                    <button
                      type="button"
                      onClick={() => loadExistingPreview(p)}
                      className="inline-flex h-9 items-center justify-center rounded-lg border border-subtle bg-surface px-2.5 text-xs font-medium text-ink hover:border-crimson/50"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => sharePreviewOnWhatsApp(p)}
                      className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-brand px-2.5 text-xs font-semibold text-on-status transition-opacity hover:opacity-90"
                    >
                      <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyLink(p.slug)}
                      aria-label={`Copiar link de ${p.companyName}`}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 text-xs font-medium text-ink hover:bg-hover"
                    >
                      {copiedSlug === p.slug ? (
                        <Check className="h-3.5 w-3.5 text-emerald-brand" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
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
                    <button
                      type="button"
                      onClick={() => setDeletePreviewTarget(p)}
                      aria-label={`Excluir esboço ${p.companyName}`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-danger-brand/35 bg-danger-brand/10 text-danger-brand hover:bg-danger-brand/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* MODAL CONFIRMAR DESCARTE DE RASCUNHO */}
      {confirmDiscardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="discard-draft-title"
          onClick={() => setConfirmDiscardOpen(false)}
        >
          <div
            className="wow-panel w-full max-w-md space-y-4 rounded-2xl border border-danger-brand/40 bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="discard-draft-title" className="text-base font-bold text-ink">
                  Descartar rascunho atual?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  As alterações não publicadas no editor serão apagadas deste aparelho. Links já publicados no servidor não são afetados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="h-9 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="h-9 rounded-lg bg-danger-brand px-4 text-xs font-semibold text-white"
              >
                Descartar rascunho
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRMAR EXCLUSÃO DE ESBOÇO PUBLICADO */}
      {deletePreviewTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-preview-title"
          onClick={() => !deletingPreview && setDeletePreviewTarget(null)}
        >
          <div
            className="wow-panel w-full max-w-md space-y-4 rounded-2xl border border-danger-brand/40 bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="delete-preview-title" className="text-base font-bold text-ink">
                  Excluir link de demonstração?
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  O link <code className="font-mono text-ink">/preview/{deletePreviewTarget.slug}</code> de{" "}
                  <strong className="text-ink">{deletePreviewTarget.companyName}</strong> deixará de abrir imediatamente para quem já recebeu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeletePreviewTarget(null)}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deletingPreview}
                onClick={() => setDeletePreviewTarget(null)}
                className="h-9 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingPreview}
                onClick={() => void handleDeletePreview()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-danger-brand px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {deletingPreview ? "Excluindo…" : "Confirmar exclusão"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
