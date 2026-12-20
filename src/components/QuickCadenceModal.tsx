"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageCircle,
  Phone,
  X,
  Zap,
} from "lucide-react";
import { getBrandMeta } from "@/lib/brand";
import { useModalBehavior } from "@/lib/client-utils";
import {
  buildWhatsAppDeepLink,
  buildWhatsAppUrl,
  classifyBrazilianPhone,
  formatPhoneBR,
  getGreetingByTimezone,
  interpolateScript,
  LEAD_STATUS_META,
  LOSS_REASONS,
} from "@/lib/constants";
import type { LeadStatus } from "@/lib/constants";
import type { CurrentUser, LeadItem, ScriptItem } from "@/types/crm";

type QuickCadenceModalProps = {
  open: boolean;
  leads: LeadItem[];
  user: CurrentUser;
  timeZone: string;
  scripts: ScriptItem[];
  onClose: () => void;
  onOptimisticContact: (leadId: string, wasAvailable: boolean) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

export function QuickCadenceModal({
  open,
  leads,
  user,
  timeZone,
  scripts,
  onClose,
  onOptimisticContact,
  onRefresh,
  onNotify,
}: QuickCadenceModalProps) {
  const queue = useMemo(
    () => leads.filter((l) => l.status !== "FECHADO" && l.status !== "PERDIDO"),
    [leads]
  );

  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<"first" | "script">("first");
  const [selectedScriptId, setSelectedScriptId] = useState("");
  const [messageText, setMessageText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [showLoss, setShowLoss] = useState(false);
  const [lossReason, setLossReason] = useState("SEM_ORCAMENTO");

  const firstMessageScript = useMemo(
    () => scripts.find((s) => s.category === "PRIMEIRA_MENSAGEM") ?? null,
    [scripts]
  );
  const followUpScripts = useMemo(
    () => scripts.filter((s) => s.category !== "PRIMEIRA_MENSAGEM"),
    [scripts]
  );

  const safeIndex = queue.length > 0 ? Math.min(index, queue.length - 1) : 0;
  const currentLead = queue[safeIndex] ?? null;

  const buildMessage = (
    targetLead: LeadItem,
    targetStage: "first" | "script",
    scriptId?: string
  ) => {
    const greetingInfo = getGreetingByTimezone(timeZone);
    const vars = {
      empresa: targetLead.companyName,
      nicho: targetLead.niche,
      cidade: targetLead.city,
      vendedor: user.name,
      dificuldade: targetLead.difficultiesList[0] || "presença digital limitada",
      saudacao: greetingInfo.greeting,
    };

    if (targetStage === "first") {
      return firstMessageScript
        ? interpolateScript(firstMessageScript.content, vars)
        : greetingInfo.firstMessage;
    }

    const chosen =
      followUpScripts.find((s) => s.id === (scriptId || selectedScriptId)) ??
      followUpScripts[0];
    return chosen
      ? interpolateScript(chosen.content, vars)
      : `Me chamo ${user.name}, sou da ${getBrandMeta(user.activeBrand).name}!\n\nTemos uma solução sob medida para ${targetLead.niche} em ${targetLead.city}.\n\nPodemos conversar?`;
  };

  useModalBehavior(open, onClose);

  useEffect(() => {
    if (!open) {
      setIndex(0);
      setShowLoss(false);
      return;
    }
    if (!currentLead) return;
    setShowLoss(false);
    const defaultStage = currentLead.contactedAt ? "script" : "first";
    setStage(defaultStage);
    const validSelected = followUpScripts.some((s) => s.id === selectedScriptId)
      ? selectedScriptId
      : (followUpScripts[0]?.id ?? "");
    if (validSelected !== selectedScriptId) {
      setSelectedScriptId(validSelected);
    }
    setMessageText(buildMessage(currentLead, defaultStage, validSelected));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentLead?.id, user.activeBrand, followUpScripts.length]);

  if (!open) return null;

  if (!currentLead) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="wow-panel w-full max-w-md rounded-2xl border border-subtle bg-surface p-6 text-center"
          onClick={(e) => e.stopPropagation()}
        >
          <Zap className="mx-auto h-8 w-8 text-emerald-brand" />
          <h2 className="mt-3 font-display text-lg font-bold text-ink">
            Fila de disparo concluída!
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            Não há mais leads ativos neste recorte para disparar.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-5 h-10 w-full rounded-xl bg-crimson text-xs font-semibold text-on-accent"
          >
            Voltar ao painel
          </button>
        </div>
      </div>
    );
  }

  const isAvailable = currentLead.status === "DISPONIVEL" && !currentLead.assignedToId;
  const statusMeta =
    LEAD_STATUS_META[currentLead.status as LeadStatus] ?? LEAD_STATUS_META.DISPONIVEL;

  const openWhatsAppNow = () => {
    const isMobile =
      typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
    if (isMobile) {
      const a = document.createElement("a");
      a.href = buildWhatsAppDeepLink(currentLead.phone, messageText);
      a.rel = "noopener noreferrer";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }
    window.open(buildWhatsAppUrl(currentLead.phone, messageText), "_blank", "noopener,noreferrer");
  };

  const handleDispatchWhatsApp = async () => {
    openWhatsAppNow();
    onOptimisticContact(currentLead.id, isAvailable);
    setBusy("whatsapp");
    try {
      if (isAvailable) {
        await fetch(`/api/leads/${currentLead.id}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({ markContacted: true }),
        });
      } else {
        await fetch(`/api/leads/${currentLead.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({ markContacted: true }),
        });
      }
      onNotify(`WhatsApp aberto para ${currentLead.companyName}.`);
    } catch {
      // keepalive garante entrega em background
    } finally {
      setBusy(null);
    }
  };

  const handleQuickFollowUpTomorrow = async () => {
    setBusy("followup");
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(10, 0, 0, 0);
      const res = await fetch(`/api/leads/${currentLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nextFollowUpAt: tomorrow.toISOString(),
          followUpNote: "Retorno agendado via Modo Disparo",
        }),
      });
      if (res.ok) {
        onNotify("Retorno agendado para amanhã às 10h.");
        await onRefresh();
        if (safeIndex < queue.length - 1) setIndex(safeIndex + 1);
      } else {
        const d = (await res.json()) as { error?: string };
        onNotify(d.error || "Assuma o lead antes de agendar retorno.", "error");
      }
    } finally {
      setBusy(null);
    }
  };

  const handleMarkLost = async () => {
    setBusy("lost");
    try {
      const res = await fetch(`/api/leads/${currentLead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "PERDIDO", lossReason }),
      });
      if (res.ok) {
        onNotify(`${currentLead.companyName} marcado como perdido.`);
        setShowLoss(false);
        await onRefresh();
      } else {
        const d = (await res.json()) as { error?: string };
        onNotify(d.error || "Não foi possível marcar como perdido.", "error");
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas sm:items-center sm:justify-center sm:bg-black/75 sm:p-4 sm:backdrop-blur-xs">
      <div className="flex h-full w-full flex-col bg-surface sm:h-auto sm:max-h-[90vh] sm:max-w-lg sm:rounded-2xl sm:border sm:border-subtle">
        {/* Topo com safe-area para iPhone */}
        <div className="pt-safe-header flex items-center justify-between border-b border-subtle px-4 pb-3.5 sm:pt-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-crimson/15 text-crimson">
              <Zap className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-ink">Modo Disparo 1-a-1</h2>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                Lead {safeIndex + 1} de {queue.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Modo Disparo"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-subtle bg-canvas text-ink-secondary hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Conteúdo rolável */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          <div className="rounded-xl border border-subtle bg-canvas p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-crimson">
                  {currentLead.niche}
                </span>
                <h3 className="mt-0.5 font-display text-lg font-bold text-ink">
                  {currentLead.companyName}
                </h3>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  statusMeta.tone === "emerald"
                    ? "bg-emerald-brand/15 text-emerald-brand"
                    : statusMeta.tone === "amber"
                      ? "bg-amber-brand/15 text-amber-brand"
                      : statusMeta.tone === "crimson"
                        ? "bg-crimson/15 text-crimson"
                        : statusMeta.tone === "danger"
                          ? "bg-danger-brand/15 text-danger-brand"
                          : "bg-elevated text-ink-secondary"
                }`}
              >
                {statusMeta.label}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
              {(() => {
                const pInfo = classifyBrazilianPhone(currentLead.phone);
                return (
                  <span className="inline-flex items-center gap-1.5 font-mono text-ink">
                    <Phone
                      className={`h-3.5 w-3.5 ${
                        pInfo.type === "MOBILE" ? "text-emerald-brand" : "text-amber-brand"
                      }`}
                    />
                    {formatPhoneBR(currentLead.phone)}
                    <span
                      className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                        pInfo.type === "MOBILE"
                          ? "bg-emerald-brand/15 text-emerald-brand"
                          : pInfo.type === "LANDLINE"
                            ? "bg-amber-brand/15 text-amber-brand"
                            : "bg-elevated text-ink-muted"
                      }`}
                    >
                      {pInfo.shortLabel}
                    </span>
                  </span>
                );
              })()}
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-ink-muted" />
                {currentLead.city}/{currentLead.state}
              </span>
            </div>

            {currentLead.difficultiesList.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {currentLead.difficultiesList.map((diff) => (
                  <span
                    key={diff}
                    className="inline-flex items-center gap-1 rounded-md bg-amber-brand/15 px-2 py-0.5 text-[11px] font-medium text-amber-brand"
                  >
                    <AlertTriangle className="h-3 w-3" />
                    {diff}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Seletor 1ª / 2ª mensagem */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink">Mensagem pronta</span>
              <div className="flex items-center gap-1 rounded-lg border border-subtle bg-canvas p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setStage("first");
                    setMessageText(buildMessage(currentLead, "first"));
                  }}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-medium ${
                    stage === "first" ? "bg-crimson text-on-accent" : "text-ink-secondary"
                  }`}
                >
                  1ª Msg
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStage("script");
                    setMessageText(buildMessage(currentLead, "script"));
                  }}
                  className={`h-7 rounded-md px-2.5 text-[11px] font-medium ${
                    stage === "script" ? "bg-crimson text-on-accent" : "text-ink-secondary"
                  }`}
                >
                  2ª Msg (Script)
                </button>
              </div>
            </div>

            {stage === "script" && followUpScripts.length > 0 && (
              <select
                value={selectedScriptId}
                onChange={(e) => {
                  setSelectedScriptId(e.target.value);
                  setMessageText(buildMessage(currentLead, "script", e.target.value));
                }}
                className="h-9 w-full rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink sm:text-xs"
              >
                {followUpScripts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            )}

            <textarea
              rows={stage === "first" ? 2 : 5}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full rounded-xl border border-subtle bg-canvas px-3 py-2.5 text-base leading-relaxed text-ink focus:border-crimson sm:text-xs"
            />
          </div>

          {/* Ações rápidas pós-disparo */}
          {!isAvailable && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => void handleQuickFollowUpTomorrow()}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-amber-brand/35 bg-amber-brand/10 px-3 text-xs font-medium text-amber-brand hover:bg-amber-brand/20"
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Retorno amanhã 10h
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setShowLoss((v) => !v)}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-danger-brand/35 bg-danger-brand/10 px-3 text-xs font-medium text-danger-brand hover:bg-danger-brand/20"
                >
                  Marcar perdido
                </button>
              </div>

              {showLoss && (
                <div className="space-y-2 rounded-xl border border-danger-brand/30 bg-canvas p-3">
                  <select
                    value={lossReason}
                    onChange={(e) => setLossReason(e.target.value)}
                    className="h-9 w-full rounded-lg border border-subtle bg-surface px-2.5 text-base text-ink sm:text-xs"
                  >
                    {LOSS_REASONS.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={busy === "lost"}
                    onClick={() => void handleMarkLost()}
                    className="h-9 w-full rounded-lg bg-danger-brand text-xs font-semibold text-white"
                  >
                    Confirmar perda
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé fixo com CTA principal + navegação Anterior / Próximo */}
        <div className="space-y-2.5 border-t border-subtle bg-surface p-4 pb-safe">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleDispatchWhatsApp()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-brand px-4 text-xs font-bold tracking-wide text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <MessageCircle className="h-4 w-4" />
            {isAvailable ? "ASSUMIR & CHAMAR NO WHATSAPP" : "CHAMAR NO WHATSAPP"}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={safeIndex <= 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-subtle bg-canvas text-xs font-medium text-ink-secondary hover:text-ink disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              Anterior
            </button>
            <button
              type="button"
              disabled={safeIndex >= queue.length - 1}
              onClick={() => setIndex((i) => Math.min(queue.length - 1, i + 1))}
              className="inline-flex h-10 items-center justify-center gap-1 rounded-xl border border-crimson/40 bg-crimson/12 text-xs font-semibold text-ink hover:bg-crimson/20 disabled:opacity-40"
            >
              Próximo lead
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
