"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRightLeft,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Save,
  Sparkles,
  Wand2,
  X,
} from "lucide-react";
import {
  buildWhatsAppDeepLink,
  buildWhatsAppUrl,
  formatPhoneBR,
  getGreetingByTimezone,
  interpolateScript,
  LEAD_STATUS_META,
  SKETCH_STUDIO_ENABLED,
} from "@/lib/constants";
import type { LeadStatus } from "@/lib/constants";
import type { AdminUserItem, CurrentUser, LeadItem, ScriptItem } from "@/types/crm";

type LeadDetailDrawerProps = {
  lead: LeadItem | null;
  user: CurrentUser;
  timeZone: string;
  scripts: ScriptItem[];
  sellers: AdminUserItem[];
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOptimisticContact?: (leadId: string, wasAvailable: boolean) => void;
  onOpenCloseSale: (lead: LeadItem) => void;
  onOpenSketchStudio: (lead: LeadItem) => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

export function LeadDetailDrawer({
  lead,
  user,
  timeZone,
  scripts,
  sellers,
  onClose,
  onRefresh,
  onOptimisticContact,
  onOpenCloseSale,
  onOpenSketchStudio,
  onNotify,
}: LeadDetailDrawerProps) {
  const [messageStage, setMessageStage] = useState<"first" | "script">("first");
  const [selectedScriptId, setSelectedScriptId] = useState<string>("");
  const [messageText, setMessageText] = useState<string>(() =>
    getGreetingByTimezone(timeZone).firstMessage
  );
  const [notes, setNotes] = useState<string>("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [transferUserId, setTransferUserId] = useState<string>("");
  const lastInitializedLeadIdRef = useRef<string | null>(null);
  const lastTimeZoneRef = useRef<string>(timeZone);

  const firstMessageScript = useMemo(
    () => scripts.find((s) => s.category === "PRIMEIRA_MENSAGEM") ?? null,
    [scripts]
  );

  const followUpScripts = useMemo(
    () => scripts.filter((s) => s.category !== "PRIMEIRA_MENSAGEM"),
    [scripts]
  );

  const pickBestSecondMessageScript = (
    targetLead: LeadItem,
    available: ScriptItem[]
  ): ScriptItem | undefined => {
    const nicheLower = targetLead.niche.toLowerCase();
    const byTitle = (needle: string) =>
      available.find((s) => s.title.toLowerCase().includes(needle));

    if (/(adega|bebida|distribuidora|conveni|cervej|vinho)/.test(nicheLower)) {
      const match = byTitle("adegas");
      if (match) return match;
    }
    if (/(restaurante|pizza|hamburg|lanche|delivery|salgado|padaria|acai|açaí|churras|sushi|doceria|confeitaria)/.test(nicheLower)) {
      const match = byTitle("restaurantes");
      if (match) return match;
    }
    if (/(clínica|clinica|odonto|fisio|estética|estetica|barbearia|salão|salao|pet|veterin|saúde|saude|médic)/.test(nicheLower)) {
      const match = byTitle("clínicas");
      if (match) return match;
    }
    if (targetLead.hasWebsite) {
      const match = byTitle("modernização") ?? available.find((s) => s.category === "SITE_ANTIGO");
      if (match) return match;
    }
    return (
      byTitle("abordagem principal") ??
      available.find((s) => s.category === "GERAL") ??
      available[0]
    );
  };

  useEffect(() => {
    if (!lead) {
      lastInitializedLeadIdRef.current = null;
      return;
    }

    const leadChanged = lastInitializedLeadIdRef.current !== lead.id;
    const tzChanged = lastTimeZoneRef.current !== timeZone;

    // Só reinicializa o formulário quando abrir OUTRO lead (evita perder estado/re-renderizar ao voltar do WhatsApp)
    if (!leadChanged) {
      if (tzChanged) {
        lastTimeZoneRef.current = timeZone;
        if (messageStage === "first") {
          const greetingInfo = getGreetingByTimezone(timeZone);
          if (firstMessageScript) {
            setMessageText(
              interpolateScript(firstMessageScript.content, {
                empresa: lead.companyName,
                nicho: lead.niche,
                cidade: lead.city,
                vendedor: user.name,
                dificuldade: lead.difficultiesList[0] || "presença digital limitada",
                saudacao: greetingInfo.greeting,
              })
            );
          } else {
            setMessageText(greetingInfo.firstMessage);
          }
        }
      }
      return;
    }

    lastInitializedLeadIdRef.current = lead.id;
    lastTimeZoneRef.current = timeZone;

    setNotes(lead.notes || "");
    setTransferUserId(lead.assignedToId || "");

    const greetingInfo = getGreetingByTimezone(timeZone);
    const defaultScript = pickBestSecondMessageScript(lead, followUpScripts);

    if (defaultScript) {
      setSelectedScriptId(defaultScript.id);
    } else {
      setSelectedScriptId("");
    }

    // 1ª mensagem puxa o script de abertura (Bom dia / Boa tarde / Boa noite conforme fuso horário);
    // leads já contatados abrem direto na 2ª mensagem (Scripts).
    if (!lead.contactedAt) {
      setMessageStage("first");
      if (firstMessageScript) {
        setMessageText(
          interpolateScript(firstMessageScript.content, {
            empresa: lead.companyName,
            nicho: lead.niche,
            cidade: lead.city,
            vendedor: user.name,
            dificuldade: lead.difficultiesList[0] || "presença digital limitada",
            saudacao: greetingInfo.greeting,
          })
        );
      } else {
        setMessageText(greetingInfo.firstMessage);
      }
    } else {
      setMessageStage("script");
      if (defaultScript) {
        setMessageText(
          interpolateScript(defaultScript.content, {
            empresa: lead.companyName,
            nicho: lead.niche,
            cidade: lead.city,
            vendedor: user.name,
            dificuldade: lead.difficultiesList[0] || "presença digital limitada",
            saudacao: greetingInfo.greeting,
          })
        );
      } else {
        setMessageText(
          `Me chamo ${user.name}, sou da WOW Systems!\n\nTemos uma solução sob medida para ${lead.niche} em ${lead.city}, fácil de utilizar e sem mensalidade obrigatória.\n\nPodemos conversar?`
        );
      }
    }
  }, [firstMessageScript, followUpScripts, lead, messageStage, timeZone, user.name]);

  const hoursLeftBeforeExpire = useMemo(() => {
    if (!lead || lead.status !== "EM_ATENDIMENTO" || lead.contactedAt || !lead.assignedAt) {
      return null;
    }
    const elapsedMs = Date.now() - new Date(lead.assignedAt).getTime();
    const remainingHours = Math.max(0, 24 - elapsedMs / (1000 * 60 * 60));
    return Math.ceil(remainingHours);
  }, [lead]);

  if (!lead) return null;

  const isOwner = lead.assignedToId === user.id;
  const isAvailable = lead.status === "DISPONIVEL" && !lead.assignedToId;
  const canManage = isOwner || user.role === "ADMIN";
  const statusMeta = LEAD_STATUS_META[lead.status as LeadStatus] ?? LEAD_STATUS_META.DISPONIVEL;
  const latestPreview = lead.previews?.[0] ?? null;

  const handleSelectStage = (stage: "first" | "script") => {
    setMessageStage(stage);
    const greetingInfo = getGreetingByTimezone(timeZone);
    if (stage === "first") {
      if (firstMessageScript) {
        setMessageText(
          interpolateScript(firstMessageScript.content, {
            empresa: lead.companyName,
            nicho: lead.niche,
            cidade: lead.city,
            vendedor: user.name,
            dificuldade: lead.difficultiesList[0] || "presença digital limitada",
            saudacao: greetingInfo.greeting,
          })
        );
      } else {
        setMessageText(greetingInfo.firstMessage);
      }
      return;
    }
    const chosen =
      followUpScripts.find((s) => s.id === selectedScriptId) ??
      pickBestSecondMessageScript(lead, followUpScripts);
    if (chosen) {
      setSelectedScriptId(chosen.id);
      setMessageText(
        interpolateScript(chosen.content, {
          empresa: lead.companyName,
          nicho: lead.niche,
          cidade: lead.city,
          vendedor: user.name,
          dificuldade: lead.difficultiesList[0] || "presença digital limitada",
          saudacao: greetingInfo.greeting,
        })
      );
    }
  };

  const handleSelectScript = (scriptId: string) => {
    setMessageStage("script");
    setSelectedScriptId(scriptId);
    const chosen = scripts.find((s) => s.id === scriptId);
    if (!chosen) return;
    setMessageText(
      interpolateScript(chosen.content, {
        empresa: lead.companyName,
        nicho: lead.niche,
        cidade: lead.city,
        vendedor: user.name,
        dificuldade: lead.difficultiesList[0] || "presença digital limitada",
        saudacao: getGreetingByTimezone(timeZone).greeting,
      })
    );
  };

  const handlePersonalizeWithAi = async () => {
    setBusyAction("ai-pitch");
    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "whatsapp",
          leadId: lead.id,
          prompt: `Crie uma abordagem personalizada no WhatsApp para ${lead.companyName} (${lead.niche} em ${lead.city}), destacando como um novo site profissional resolve ${lead.difficultiesList.join(" e ") || "a captação de clientes"}.`,
        }),
      });
      const data = (await res.json()) as { content?: string; error?: string };
      if (!res.ok || !data.content) {
        onNotify(data.error || "Não foi possível gerar mensagem com IA.", "error");
        return;
      }
      setMessageText(data.content);
      onNotify("Mensagem personalizada gerada com Gemini.");
    } catch {
      onNotify("Erro de conexão com o serviço de IA.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const openWhatsAppSynchronously = (phone: string, text: string) => {
    const isMobile =
      typeof navigator !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

    if (isMobile) {
      // No celular / PWA (iPhone e Android), abre diretamente o app nativo do WhatsApp
      // sem abrir overlay do Safari e sem descarregar/recarregar a aba do aplicativo.
      const deepLink = buildWhatsAppDeepLink(phone, text);
      const anchor = document.createElement("a");
      anchor.href = deepLink;
      anchor.rel = "noopener noreferrer";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      return;
    }

    const webUrl = buildWhatsAppUrl(phone, text);
    window.open(webUrl, "_blank", "noopener,noreferrer");
  };

  const handleClaimAndWhatsApp = async () => {
    // 1. Abre o WhatsApp de forma síncrona (mantém o gesto do usuário no iOS/Android e evita bloqueio/reload)
    openWhatsAppSynchronously(lead.phone, messageText);

    // 2. Atualiza o estado localmente sem recarregar a lista inteira nem fechar a gaveta
    if (isAvailable || canManage) {
      onOptimisticContact?.(lead.id, isAvailable);
    }

    setBusyAction("whatsapp");
    try {
      if (isAvailable) {
        const res = await fetch(`/api/leads/${lead.id}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({ markContacted: true }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          onNotify(data.error || "Não foi possível assumir o lead.", "error");
          await onRefresh();
          return;
        }
      } else if (canManage) {
        const res = await fetch(`/api/leads/${lead.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({ markContacted: true }),
        });
        if (!res.ok) {
          const data = (await res.json()) as { error?: string };
          onNotify(data.error || "Falha ao registrar contato.", "error");
          return;
        }
      }

      onNotify("Lead marcado como CONTATADO e WhatsApp aberto.");
    } catch {
      // Silencioso se o navegador pausou a rede ao trocar para o WhatsApp (keepalive garante envio)
    } finally {
      setBusyAction(null);
    }
  };

  const handleStatusChange = async (nextStatus: LeadStatus) => {
    if (nextStatus === "FECHADO") {
      onOpenCloseSale(lead);
      return;
    }
    setBusyAction(`status-${nextStatus}`);
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível atualizar status.", "error");
        return;
      }
      onNotify(`Status atualizado para ${LEAD_STATUS_META[nextStatus].label}.`);
      await onRefresh();
    } catch {
      onNotify("Erro ao atualizar status.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveNotes = async () => {
    setBusyAction("notes");
    try {
      const res = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notes }),
      });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        onNotify(data.error || "Erro ao salvar anotações.", "error");
        return;
      }
      onNotify("Anotações salvas.");
      await onRefresh();
    } catch {
      onNotify("Erro de conexão ao salvar anotações.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleReleaseLead = async () => {
    setBusyAction("release");
    try {
      const res = await fetch(`/api/leads/${lead.id}/release`, { method: "POST" });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível liberar o lead.", "error");
        return;
      }
      onNotify("Lead devolvido à fila livre.");
      await onRefresh();
      onClose();
    } catch {
      onNotify("Erro de rede ao liberar lead.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleTransferLead = async () => {
    if (!transferUserId) return;
    setBusyAction("transfer");
    try {
      const res = await fetch(`/api/leads/${lead.id}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: transferUserId }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível transferir o lead.", "error");
        return;
      }
      onNotify("Lead transferido com sucesso.");
      await onRefresh();
    } catch {
      onNotify("Erro ao transferir lead.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <aside
      aria-label="Ficha detalhada do lead"
      className="pt-safe-header fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-subtle bg-surface sm:max-w-xl sm:pt-0"
    >
      {/* Cabeçalho fixo */}
      <div className="flex items-start justify-between gap-4 border-b border-subtle px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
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
            <span className="text-xs text-ink-secondary">{lead.niche}</span>
          </div>
          <h2 className="mt-1.5 truncate text-lg font-semibold text-ink">
            {lead.companyName}
          </h2>
          {lead.assignedTo && (
            <p className="mt-0.5 text-xs text-ink-muted">
              Responsável: <span className="text-ink-secondary">{lead.assignedTo.name}</span>
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar ficha do lead"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Corpo com divisórias limpas (sem card-inside-card) */}
      <div className="flex-1 divide-y divide-subtle overflow-y-auto px-5">
        {hoursLeftBeforeExpire !== null && (
          <div className="py-4">
            <div className="flex items-center gap-2.5 rounded-xl bg-amber-brand/10 px-3.5 py-2.5 text-xs text-amber-brand">
              <Clock className="h-4 w-4 shrink-0" />
              <span>
                Sem contato registrado ainda. Volta para a fila livre em{" "}
                <strong>{hoursLeftBeforeExpire}h</strong>.
              </span>
            </div>
          </div>
        )}

        {/* Contato & Endereço */}
        <div className="space-y-3 py-4 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-ink">
              <Phone className="h-4 w-4 text-emerald-brand" />
              <span className="font-mono text-sm font-medium tabular-nums">
                {formatPhoneBR(lead.phone)}
              </span>
            </div>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(lead.phone);
                setCopiedPhone(true);
                setTimeout(() => setCopiedPhone(false), 1500);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs text-ink-secondary transition-colors hover:text-ink"
            >
              {copiedPhone ? (
                <Check className="h-3.5 w-3.5 text-emerald-brand" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedPhone ? "Copiado" : "Copiar"}
            </button>
          </div>

          <div className="flex items-start gap-2 text-ink-secondary">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-ink-muted" />
            <span>{lead.address || `${lead.city} - ${lead.state}`}</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {lead.googleMapsUrl && (
              <a
                href={lead.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Google Maps
              </a>
            )}
            {lead.websiteUrl && (
              <a
                href={lead.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
              >
                <Globe className="h-3.5 w-3.5" />
                Site atual
              </a>
            )}
          </div>
        </div>

        {/* Dificuldades */}
        <div className="py-4">
          <h3 className="mb-2.5 text-xs font-medium text-ink-secondary">
            Dificuldades detectadas
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {lead.difficultiesList.map((diff) => (
              <span
                key={diff}
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-brand/15 px-2.5 py-1 text-xs font-medium text-amber-brand"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {diff}
              </span>
            ))}
          </div>
        </div>

        {/* Script + Alternador 1ª Mensagem / 2ª Mensagem (Scripts) + IA */}
        <div className="space-y-3 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="drawer-script" className="text-xs font-semibold text-ink">
              Mensagem de WhatsApp
            </label>
            <div className="flex items-center gap-1 rounded-lg border border-subtle bg-canvas p-0.5">
              <button
                type="button"
                onClick={() => handleSelectStage("first")}
                className={`h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                  messageStage === "first"
                    ? "bg-crimson text-ink"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                1ª Mensagem
              </button>
              <button
                type="button"
                onClick={() => handleSelectStage("script")}
                className={`h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors ${
                  messageStage === "script"
                    ? "bg-crimson text-ink"
                    : "text-ink-secondary hover:text-ink"
                }`}
              >
                2ª Mensagem (Scripts)
              </button>
            </div>
          </div>

          {messageStage === "script" && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <select
                id="drawer-script"
                value={selectedScriptId}
                onChange={(e) => handleSelectScript(e.target.value)}
                className="h-9 flex-1 rounded-lg border border-subtle bg-canvas px-2.5 text-base text-ink focus:border-crimson sm:text-xs"
              >
                {followUpScripts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busyAction === "ai-pitch"}
                onClick={() => void handlePersonalizeWithAi()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-crimson/40 bg-crimson/15 px-3 text-xs font-medium text-ink transition-colors hover:bg-crimson/25 disabled:opacity-50"
              >
                <Wand2 className="h-3.5 w-3.5 text-crimson" />
                {busyAction === "ai-pitch" ? "Gerando…" : "Gerar com IA"}
              </button>
            </div>
          )}

          <textarea
            rows={messageStage === "first" ? 2 : 5}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            aria-label="Mensagem para WhatsApp"
            className="w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-base leading-relaxed text-ink focus:border-crimson sm:text-xs"
          />
        </div>

        {/* Funil de status */}
        {canManage && !isAvailable && (
          <div className="space-y-2.5 py-4">
            <h3 className="text-xs font-semibold text-ink">Etapa do funil</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                ["EM_ATENDIMENTO", "CONTATADO", "NEGOCIACAO", "FECHADO", "PERDIDO"] as LeadStatus[]
              ).map((st) => {
                const active = lead.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={
                      busyAction !== null ||
                      (lead.status === "FECHADO" && user.role !== "ADMIN")
                    }
                    onClick={() => void handleStatusChange(st)}
                    className={`h-10 rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                      active
                        ? st === "FECHADO"
                          ? "border-emerald-brand bg-emerald-brand/20 text-emerald-brand"
                          : "border-crimson bg-crimson/15 text-ink"
                        : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                    }`}
                  >
                    {LEAD_STATUS_META[st].label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Anotações */}
        {canManage && !isAvailable && (
          <div className="space-y-2 py-4">
            <div className="flex items-center justify-between">
              <label htmlFor="drawer-notes" className="text-xs font-semibold text-ink">
                Anotações internas
              </label>
              <button
                type="button"
                disabled={busyAction === "notes"}
                onClick={() => void handleSaveNotes()}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-subtle bg-canvas px-2.5 text-xs font-medium text-ink-secondary hover:text-ink"
              >
                <Save className="h-3.5 w-3.5" />
                {busyAction === "notes" ? "Salvando…" : "Salvar"}
              </button>
            </div>
            <textarea
              id="drawer-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Registre objeções, retorno ou detalhes combinados…"
              className="w-full rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-xs"
            />
          </div>
        )}

        {/* Atalho para o Gerador de Esboços (desativado enquanto SKETCH_STUDIO_ENABLED = false) */}
        {SKETCH_STUDIO_ENABLED && (
          <div className="space-y-3 py-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-ink">
                  Esboço do site (Gemini AI)
                </h3>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Crie um esboço personalizado usando seus modelos-base de clientes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSketchStudio(lead)}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-crimson/40 bg-crimson/15 px-3 text-xs font-semibold text-ink transition-colors hover:bg-crimson/25"
              >
                <Sparkles className="h-3.5 w-3.5 text-crimson" />
                Abrir gerador
              </button>
            </div>

            {latestPreview && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas px-3.5 py-2.5 text-xs">
                <span className="truncate font-mono text-ink-secondary">
                  /preview/{latestPreview.slug}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const fullUrl = `${window.location.origin}/preview/${latestPreview.slug}`;
                      setMessageText((prev) => `${prev}\n\nPrévia do site: ${fullUrl}`);
                      onNotify("Link inserido na mensagem.");
                    }}
                    className="text-xs font-medium text-crimson hover:underline"
                  >
                    Inserir no texto
                  </button>
                  <a
                    href={`/preview/${latestPreview.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Gestão Admin / Devolução */}
        {!isAvailable && (isOwner || user.role === "ADMIN") && (
          <div className="space-y-3 py-4">
            <h3 className="text-xs font-medium text-ink-secondary">Gestão do lead</h3>

            {user.role === "ADMIN" && sellers.length > 0 && (
              <div className="flex items-center gap-2">
                <select
                  aria-label="Transferir lead para vendedor"
                  value={transferUserId}
                  onChange={(e) => setTransferUserId(e.target.value)}
                  className="h-10 flex-1 rounded-lg border border-subtle bg-canvas px-3 text-base text-ink sm:text-xs"
                >
                  <option value="">Selecionar responsável…</option>
                  {sellers
                    .filter((s) => s.active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.role})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  disabled={!transferUserId || busyAction === "transfer"}
                  onClick={() => void handleTransferLead()}
                  className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink hover:bg-hover disabled:opacity-45"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Transferir
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={busyAction === "release"}
              onClick={() => void handleReleaseLead()}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-amber-brand/50 hover:text-amber-brand disabled:opacity-45"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Devolver à fila livre
            </button>
          </div>
        )}
      </div>

      {/* Rodapé fixo da gaveta: CTA WhatsApp sempre ao alcance do polegar */}
      <div className="border-t border-subtle bg-surface p-4 pb-safe">
        <button
          type="button"
          disabled={busyAction !== null || (!isAvailable && !canManage)}
          onClick={() => void handleClaimAndWhatsApp()}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-brand px-4 text-xs font-bold tracking-wide text-ink transition-opacity hover:opacity-90 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45"
        >
          <MessageCircle className="h-4 w-4 shrink-0" />
          {busyAction === "whatsapp"
            ? "Processando…"
            : isAvailable
              ? "ASSUMIR LEAD & CHAMAR NO WHATSAPP"
              : "CHAMAR NO WHATSAPP"}
        </button>
      </div>
    </aside>
  );
}
