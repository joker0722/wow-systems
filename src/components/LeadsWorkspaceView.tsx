"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Columns3,
  DollarSign,
  Flame,
  Hand,
  LayoutList,
  MapPin,
  Sparkles,
  Target,
  Users,
  Zap,
} from "lucide-react";
import { getBrandMeta } from "@/lib/brand";
import {
  classifyBrazilianPhone,
  computeLeadScore,
  formatBRL,
  formatFollowUpShort,
  formatPhoneBR,
  getFollowUpState,
  getLossReasonLabel,
  LEAD_STATUS_META,
} from "@/lib/constants";
import type { LeadStatus } from "@/lib/constants";
import type { CurrentUser, LeadItem, WorkspaceKpis } from "@/types/crm";

type LeadsWorkspaceViewProps = {
  mode: "regional" | "free" | "mine";
  user: CurrentUser;
  leads: LeadItem[];
  kpis: WorkspaceKpis;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  searchQuery?: string;
  difficultyTab: "all" | "no_site" | "old_site" | "no_whatsapp" | "whatsapp_only";
  onChangeDifficultyTab: (
    tab: "all" | "no_site" | "old_site" | "no_whatsapp" | "whatsapp_only"
  ) => void;
  mineFilter:
    | "all"
    | "follow_ups"
    | "pending_contact"
    | "contacted"
    | "negotiation"
    | "closed_lost";
  onChangeMineFilter: (
    f:
      | "all"
      | "follow_ups"
      | "pending_contact"
      | "contacted"
      | "negotiation"
      | "closed_lost"
  ) => void;
  niches: string[];
  selectedNiche: string;
  onChangeNiche: (niche: string) => void;
  selectedState: string;
  selectedCities: string[];
  onClearAllFilters?: () => void;
  selectedLeadId: string | null;
  claimingId: string | null;
  onSelectLead: (lead: LeadItem) => void;
  onClaimLead: (lead: LeadItem) => Promise<void>;
  onOpenCloseSale: (lead: LeadItem) => void;
  onOpenAiProspecting: () => void;
  onOpenQuickCadence: () => void;
};

export function LeadsWorkspaceView({
  mode,
  user,
  leads,
  kpis,
  loading,
  error,
  onRetry,
  searchQuery = "",
  difficultyTab,
  onChangeDifficultyTab,
  mineFilter,
  onChangeMineFilter,
  niches,
  selectedNiche,
  onChangeNiche,
  selectedState,
  selectedCities,
  onClearAllFilters,
  selectedLeadId,
  claimingId,
  onSelectLead,
  onClaimLead,
  onOpenCloseSale,
  onOpenAiProspecting,
  onOpenQuickCadence,
}: LeadsWorkspaceViewProps) {
  const [sortBy, setSortBy] = useState<"recent" | "score">("recent");
  const [viewMode, setViewMode] = useState<"list" | "kanban">("list");

  const goalPct =
    kpis.dailyGoal > 0
      ? Math.min(100, Math.round((kpis.contactedTodayCount / kpis.dailyGoal) * 100))
      : 0;
  const remainingToday = Math.max(0, kpis.dailyGoal - kpis.contactedTodayCount);

  const displayedLeads = useMemo(() => {
    const base =
      mode === "mine"
        ? leads.filter((l) => {
            if (mineFilter === "follow_ups") {
              const st = getFollowUpState(l.nextFollowUpAt, l.status);
              return st === "overdue" || st === "today" || st === "upcoming";
            }
            if (mineFilter === "pending_contact") {
              return l.status === "EM_ATENDIMENTO" && !l.contactedAt;
            }
            if (mineFilter === "contacted") {
              return (
                l.status === "CONTATADO" ||
                Boolean(l.contactedAt && l.status === "EM_ATENDIMENTO")
              );
            }
            if (mineFilter === "negotiation") {
              return l.status === "NEGOCIACAO";
            }
            if (mineFilter === "closed_lost") {
              return l.status === "FECHADO" || l.status === "PERDIDO";
            }
            return true;
          })
        : leads;

    if (sortBy === "score") {
      return [...base].sort((a, b) => computeLeadScore(b).score - computeLeadScore(a).score);
    }
    return base;
  }, [leads, mineFilter, mode, sortBy]);

  const followUpsDueLocalCount =
    mode === "mine"
      ? leads.filter((l) => {
          const st = getFollowUpState(l.nextFollowUpAt, l.status);
          return st === "overdue" || st === "today";
        }).length
      : kpis.followUpsDueCount ?? 0;

  const activeQueueCount = displayedLeads.filter(
    (l) => l.status !== "FECHADO" && l.status !== "PERDIDO"
  ).length;

  const uncontactedCount =
    mode === "mine"
      ? leads.filter((l) => l.status === "EM_ATENDIMENTO" && !l.contactedAt).length
      : 0;

  const screenTitle =
    mode === "regional"
      ? "Prospecção Regional"
      : mode === "free"
        ? "Fila de Leads Livres"
        : "Meus Atendimentos";

  const activeRegionLabel =
    selectedCities.length > 0
      ? selectedCities.length <= 2
        ? selectedCities.join(", ")
        : `${selectedCities.slice(0, 2).join(", ")} (+${selectedCities.length - 2})`
      : selectedState !== "TODOS"
        ? `Estado de ${selectedState}`
        : "Brasil inteiro";

  return (
    <div className="space-y-6">
      {/* Cabeçalho de Comando Executivo */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-xl font-bold tracking-tight text-ink sm:text-3xl">
              {screenTitle}
            </h1>
            {user.brandAccess === "BOTH" && (
              <span className="inline-flex rounded-lg border border-subtle bg-surface px-2.5 py-0.5 font-sans text-[11px] font-semibold text-ink-secondary">
                {getBrandMeta(user.activeBrand).name}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary sm:text-sm">
            {activeRegionLabel}: {displayedLeads.length} empresa
            {displayedLeads.length === 1 ? "" : "s"} no recorte atual.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {activeQueueCount > 0 && (
            <button
              type="button"
              onClick={onOpenQuickCadence}
              className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-emerald-brand/40 bg-emerald-brand/15 px-4 text-xs font-semibold text-emerald-brand transition-colors hover:bg-emerald-brand hover:text-white active:translate-y-px sm:h-11 sm:w-auto"
            >
              <Zap className="h-4 w-4" />
              Modo Disparo ({activeQueueCount})
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAiProspecting}
            className="wow-cta inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-crimson px-5 text-xs font-semibold text-on-accent transition-colors hover:bg-crimson-hover active:translate-y-px sm:h-11 sm:w-auto"
          >
            <Sparkles className="h-4 w-4" />
            Buscar 20 leads com IA
          </button>
        </div>
      </div>

      {/* 3 Cards KPI Executivos (com skeletons no carregamento e escopo explícito) */}
      <section
        aria-label="Indicadores principais"
        className="grid grid-cols-1 gap-3 sm:gap-4 md:grid-cols-3"
      >
        {loading && leads.length === 0 ? (
          [1, 2, 3].map((n) => (
            <div
              key={n}
              className="wow-panel space-y-3 rounded-2xl border border-subtle bg-surface p-4 sm:p-5"
            >
              <div className="flex items-center justify-between">
                <div className="h-9 w-9 animate-pulse rounded-xl bg-elevated" />
                <div className="h-5 w-20 animate-pulse rounded-lg bg-elevated" />
              </div>
              <div className="h-3.5 w-28 animate-pulse rounded bg-elevated" />
              <div className="h-8 w-24 animate-pulse rounded bg-elevated" />
              <div className="h-3 w-44 animate-pulse rounded bg-elevated" />
            </div>
          ))
        ) : (
          <>
            <div className="wow-panel relative overflow-hidden rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-brand/25 bg-emerald-brand/12 text-emerald-brand">
                  <Users className="h-4 w-4" />
                </span>
                <span className="rounded-lg bg-emerald-brand/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-brand">
                  Total na marca
                </span>
              </div>
              <div className="mt-3 text-xs font-medium text-ink-secondary sm:mt-4">Leads livres</div>
              <div className="mt-1 font-display text-2xl font-bold tracking-tight text-ink tabular-nums sm:text-3xl lg:text-4xl">
                {kpis.freeLeadsCount}
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                Disponíveis para assumir na base ativa ({displayedLeads.length} no filtro atual)
              </p>
            </div>

            <div className="wow-panel relative overflow-hidden rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-crimson/25 bg-crimson/12 text-crimson">
                  <Target className="h-4 w-4" />
                </span>
                <span className="font-mono text-xs font-semibold text-ink-secondary tabular-nums">
                  {kpis.contactedTodayCount}/{kpis.dailyGoal} hoje
                </span>
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2 sm:mt-4">
                <span className="text-xs font-medium text-ink-secondary">Seus leads ativos</span>
                <span className="font-mono text-xs font-semibold text-crimson tabular-nums">
                  {goalPct}%
                </span>
              </div>
              <div className="mt-1 font-display text-2xl font-bold tracking-tight text-ink tabular-nums sm:text-3xl lg:text-4xl">
                {kpis.myActiveCount}
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full rounded-full bg-crimson"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                {remainingToday === 0
                  ? "Meta diária concluída"
                  : `Faltam ${remainingToday} contatos hoje`}
              </p>
            </div>

            <div className="wow-panel relative overflow-hidden rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
              <div className="flex items-center justify-between gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-brand/25 bg-amber-brand/12 text-amber-brand">
                  <DollarSign className="h-4 w-4" />
                </span>
                <span className="rounded-lg bg-amber-brand/12 px-2 py-0.5 text-[11px] font-semibold text-amber-brand">
                  {kpis.monthRevenuePending > 0 ? "Com pendências" : "Conferido"}
                </span>
              </div>
              <div className="mt-3 text-xs font-medium text-ink-secondary sm:mt-4">
                {user.role === "ADMIN" ? "Faturamento do mês" : "Minhas vendas no mês"}
              </div>
              <div className="mt-1 break-words font-display text-2xl font-bold tracking-tight text-ink tabular-nums sm:text-3xl lg:text-4xl">
                {formatBRL(kpis.monthRevenueApproved)}
              </div>
              <p className="mt-1.5 text-xs text-ink-muted">
                {kpis.monthRevenuePending > 0
                  ? `${formatBRL(kpis.monthRevenuePending)} aguardando aprovação`
                  : user.role === "ADMIN"
                    ? "Total aprovado no mês corrente"
                    : "Total aprovado das suas vendas"}
              </p>
            </div>
          </>
        )}
      </section>

      {/* Erro de carregamento com botão Tentar novamente */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-danger-brand/45 bg-danger-brand/10 px-4 py-3 text-xs text-danger-brand"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="h-8 rounded-lg border border-danger-brand/40 bg-canvas px-3 text-xs font-semibold text-ink hover:border-danger-brand"
            >
              Tentar novamente
            </button>
          )}
        </div>
      )}

      {/* Resumo de filtros ativos com limpeza rápida */}
      {(() => {
        const activeFilterChips: string[] = [];
        if (selectedState !== "TODOS") activeFilterChips.push(`UF: ${selectedState}`);
        if (selectedCities.length > 0) {
          activeFilterChips.push(
            selectedCities.length <= 2
              ? `Cidades: ${selectedCities.join(", ")}`
              : `${selectedCities.length} cidades`
          );
        }
        if (selectedNiche !== "TODOS") activeFilterChips.push(`Nicho: ${selectedNiche}`);
        if (mode !== "mine" && difficultyTab !== "all") {
          const diffLabels: Record<typeof difficultyTab, string> = {
            whatsapp_only: "Só WhatsApp (celular)",
            no_site: "Sem Site",
            old_site: "Site Antigo",
            no_whatsapp: "Fixo / Sem WhatsApp",
          };
          activeFilterChips.push(`Filtro: ${diffLabels[difficultyTab]}`);
        }
        if (mode === "mine" && mineFilter !== "all") {
          activeFilterChips.push(`Etapa: ${mineFilter}`);
        }
        if (searchQuery.trim()) activeFilterChips.push(`Busca: "${searchQuery.trim()}"`);

        if (activeFilterChips.length === 0) return null;
        return (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-subtle bg-surface px-3.5 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-ink-muted">Filtros ativos:</span>
              {activeFilterChips.map((chip) => (
                <span
                  key={chip}
                  className="rounded-md border border-crimson/30 bg-crimson/10 px-2 py-0.5 text-[11px] font-medium text-ink"
                >
                  {chip}
                </span>
              ))}
            </div>
            {onClearAllFilters && (
              <button
                type="button"
                onClick={onClearAllFilters}
                className="text-xs font-semibold text-crimson hover:underline"
              >
                Limpar filtros
              </button>
            )}
          </div>
        );
      })()}

      {/* Banner de progresso exclusivo da aba Meus Atendimentos */}
      {mode === "mine" && (
        <section className="rounded-2xl border border-subtle bg-surface p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Meta de hoje: {kpis.contactedTodayCount} de {kpis.dailyGoal} contatados
                {remainingToday > 0 ? ` (faltam ${remainingToday})` : " (concluída)"}
              </h2>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {uncontactedCount > 0
                  ? `${uncontactedCount} lead${uncontactedCount > 1 ? "s" : ""} aguardando o primeiro disparo no WhatsApp (expiram em 24h).`
                  : "Todos os seus leads já receberam contato."}
              </p>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1 lg:pb-0">
              {(
                [
                  { id: "all", label: "Todos" },
                  {
                    id: "follow_ups",
                    label:
                      followUpsDueLocalCount > 0
                        ? `Retornos (${followUpsDueLocalCount})`
                        : "Retornos",
                  },
                  { id: "pending_contact", label: `Falta chamar (${uncontactedCount})` },
                  { id: "contacted", label: "Contatados" },
                  { id: "negotiation", label: "Negociação" },
                  { id: "closed_lost", label: "Fechados / Perdidos" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeMineFilter(tab.id)}
                  className={`inline-flex h-9 shrink-0 items-center justify-center rounded-lg border px-3 text-center text-xs font-medium transition-colors ${
                    mineFilter === tab.id
                      ? "border-crimson bg-crimson/15 text-ink"
                      : "border-subtle bg-canvas text-ink-secondary hover:border-strong hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Barra de filtros rápidos + Nicho + CTA Buscar Leads IA */}
      {mode !== "mine" && (
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
            role="tablist"
            aria-label="Filtro rápido por dificuldade"
          >
            {(
              [
                { id: "all", label: "Todos" },
                { id: "whatsapp_only", label: "Só WhatsApp" },
                { id: "no_site", label: "Sem Site" },
                { id: "old_site", label: "Site Antigo" },
                { id: "no_whatsapp", label: "Fixo / Sem WhatsApp" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={difficultyTab === tab.id}
                type="button"
                onClick={() => onChangeDifficultyTab(tab.id)}
                className={`inline-flex h-9 shrink-0 items-center justify-center rounded-lg border px-3.5 text-center text-xs font-medium transition-colors ${
                  difficultyTab === tab.id
                    ? "border-crimson bg-crimson text-on-accent"
                    : "border-subtle bg-surface text-ink-secondary hover:border-strong hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Ordenar leads"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "recent" | "score")}
              className="h-9 rounded-xl border border-subtle bg-surface px-3 text-base text-ink focus:border-crimson sm:text-xs"
            >
              <option value="recent">Mais recentes</option>
              <option value="score">Mais quentes primeiro</option>
            </select>

            <select
              id="niche-filter"
              aria-label="Filtrar por nicho"
              value={selectedNiche}
              onChange={(e) => onChangeNiche(e.target.value)}
              className="h-9 flex-1 rounded-xl border border-subtle bg-surface px-3 text-base text-ink focus:border-crimson sm:flex-none sm:text-xs"
            >
              <option value="TODOS">Todos os nichos</option>
              {niches.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </section>
      )}

      {/* Alerta de Central de Retornos do Dia (Follow-ups vencidos ou para hoje) */}
      {mode === "mine" && followUpsDueLocalCount > 0 && mineFilter !== "follow_ups" && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-brand/40 bg-amber-brand/10 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-4 w-4 shrink-0 text-amber-brand" />
            <p className="text-xs font-medium text-ink">
              Você tem{" "}
              <strong className="font-mono font-bold text-amber-brand">
                {followUpsDueLocalCount}
              </strong>{" "}
              retorno{followUpsDueLocalCount === 1 ? "" : "s"} agendado
              {followUpsDueLocalCount === 1 ? "" : "s"} para hoje ou atrasado
              {followUpsDueLocalCount === 1 ? "" : "s"}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeMineFilter("follow_ups")}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-brand px-3 text-xs font-semibold text-neutral-950 transition-opacity hover:opacity-90"
            >
              Ver agenda de retornos
            </button>
          </div>
        </section>
      )}

      {/* Lista de Leads: Cards empilhados no Mobile + Tabela limpa no Desktop + Visão Kanban */}
      <section className="wow-panel overflow-hidden rounded-2xl border border-subtle bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle px-4 py-3.5 sm:px-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-ink">
              Carteira de empresas
            </h2>
            <p className="text-xs text-ink-muted">
              {displayedLeads.length} empresa{displayedLeads.length === 1 ? "" : "s"}. Toque em qualquer item para abrir a ficha completa.
            </p>
          </div>

          <div
            role="group"
            aria-label="Modo de visualização"
            className="inline-flex items-center rounded-lg border border-subtle bg-canvas p-0.5"
          >
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                viewMode === "list"
                  ? "bg-crimson text-on-accent"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" />
              Lista
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[11px] font-semibold transition-colors ${
                viewMode === "kanban"
                  ? "bg-crimson text-on-accent"
                  : "text-ink-secondary hover:text-ink"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Funil Kanban
            </button>
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-subtle" aria-label="Carregando empresas">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="space-y-2">
                  <div className="h-4 w-48 animate-pulse rounded bg-elevated" />
                  <div className="h-3 w-32 animate-pulse rounded bg-elevated" />
                </div>
                <div className="h-8 w-24 animate-pulse rounded-lg bg-elevated" />
              </div>
            ))}
          </div>
        ) : displayedLeads.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Building2 className="h-8 w-8 text-ink-muted" />
            <h3 className="mt-3 text-sm font-semibold text-ink">
              {selectedCities.length > 0
                ? `Nenhum lead na base para ${selectedCities.slice(0, 2).join(", ")}${selectedCities.length > 2 ? ` (+${selectedCities.length - 2})` : ""}`
                : selectedState !== "TODOS"
                  ? `Nenhum lead na base em ${selectedState} ainda`
                  : "Nenhum lead encontrado neste filtro"}
            </h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-ink-secondary">
              {mode === "mine"
                ? "Assuma empresas na fila livre ou peça para a IA buscar novos leads na região escolhida."
                : "Você pode prospectar em qualquer cidade do Brasil usando a busca por IA ou cadastrando/importando leads."}
            </p>
            <button
              type="button"
              onClick={onOpenAiProspecting}
              className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-lg bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover"
            >
              <Sparkles className="h-4 w-4" />
              {selectedCities.length > 0
                ? `Buscar leads em ${selectedCities[0]} com IA`
                : selectedState !== "TODOS"
                  ? `Buscar leads em ${selectedState} com IA`
                  : "Buscar mais leads com IA"}
            </button>
          </div>
        ) : viewMode === "kanban" ? (
          <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-4">
            {(
              [
                {
                  id: "open",
                  title: "Novos / Em Atendimento",
                  accent: "border-subtle",
                  items: displayedLeads.filter(
                    (l) => l.status === "DISPONIVEL" || l.status === "EM_ATENDIMENTO"
                  ),
                },
                {
                  id: "contacted",
                  title: "Contatados",
                  accent: "border-amber-brand/40",
                  items: displayedLeads.filter((l) => l.status === "CONTATADO"),
                },
                {
                  id: "negotiation",
                  title: "Em Negociação",
                  accent: "border-crimson/40",
                  items: displayedLeads.filter((l) => l.status === "NEGOCIACAO"),
                },
                {
                  id: "done",
                  title: "Fechados / Perdidos",
                  accent: "border-emerald-brand/40",
                  items: displayedLeads.filter(
                    (l) => l.status === "FECHADO" || l.status === "PERDIDO"
                  ),
                },
              ] as const
            ).map((col) => (
              <div
                key={col.id}
                className={`flex flex-col rounded-xl border ${col.accent} bg-canvas/70`}
              >
                <div className="flex items-center justify-between border-b border-subtle px-3 py-2.5">
                  <span className="text-xs font-semibold text-ink">{col.title}</span>
                  <span className="rounded-md bg-elevated px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-secondary tabular-nums">
                    {col.items.length}
                  </span>
                </div>
                <div className="max-h-[62dvh] space-y-2 overflow-y-auto p-2.5">
                  {col.items.length === 0 ? (
                    <p className="py-6 text-center text-[11px] text-ink-muted">
                      Sem leads nesta etapa
                    </p>
                  ) : (
                    col.items.map((lead) => {
                      const scoreInfo = computeLeadScore(lead);
                      const followState = getFollowUpState(lead.nextFollowUpAt, lead.status);
                      const isMine = lead.assignedToId === user.id;
                      const isFree = lead.status === "DISPONIVEL";
                      const phoneInfo = classifyBrazilianPhone(lead.phone);
                      return (
                        <div
                          key={lead.id}
                          onClick={() => onSelectLead(lead)}
                          className={`cursor-pointer space-y-2 rounded-xl border bg-surface p-3 transition-colors hover:border-strong ${
                            selectedLeadId === lead.id
                              ? "border-crimson"
                              : "border-subtle"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="line-clamp-2 text-xs font-semibold text-ink">
                              {lead.companyName}
                            </span>
                            <span className="shrink-0 rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] font-semibold text-ink-secondary tabular-nums">
                              {scoreInfo.score}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
                            <span className="truncate">{lead.niche}</span>
                            <span>·</span>
                            <span>
                              {lead.city}/{lead.state}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                                phoneInfo.type === "MOBILE"
                                  ? "bg-emerald-brand/15 text-emerald-brand"
                                  : "bg-elevated text-ink-muted"
                              }`}
                            >
                              {phoneInfo.type === "MOBILE" ? "WhatsApp" : "Fixo"}
                            </span>
                            {followState && (
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  followState === "overdue"
                                    ? "bg-danger-brand/15 text-danger-brand"
                                    : followState === "today"
                                      ? "bg-amber-brand/15 text-amber-brand"
                                      : "bg-elevated text-ink-secondary"
                                }`}
                              >
                                {formatFollowUpShort(lead.nextFollowUpAt)}
                              </span>
                            )}
                          </div>
                          <div
                            className="flex items-center gap-1.5 pt-1"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {isFree ? (
                              <button
                                type="button"
                                disabled={claimingId === lead.id}
                                onClick={() => void onClaimLead(lead)}
                                className="h-7 flex-1 rounded-lg bg-crimson px-2 text-[11px] font-semibold text-on-accent hover:bg-crimson-hover disabled:opacity-50"
                              >
                                {claimingId === lead.id ? "Assumindo…" : "Assumir"}
                              </button>
                            ) : (isMine || user.role === "ADMIN") &&
                              lead.status !== "FECHADO" ? (
                              <button
                                type="button"
                                onClick={() => onOpenCloseSale(lead)}
                                className="h-7 flex-1 rounded-lg bg-emerald-brand/20 px-2 text-[11px] font-semibold text-emerald-brand hover:bg-emerald-brand/30"
                              >
                                Fechar venda
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onSelectLead(lead)}
                              className="h-7 rounded-lg border border-subtle bg-canvas px-2 text-[11px] font-medium text-ink-secondary hover:text-ink"
                            >
                              Ficha
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* MOBILE VIEW (< md): Cards táteis sem rolagem horizontal */}
            <div className="divide-y divide-subtle md:hidden">
              {displayedLeads.map((lead) => {
                const statusMeta =
                  LEAD_STATUS_META[lead.status as LeadStatus] ??
                  LEAD_STATUS_META.DISPONIVEL;
                const isAvailable = lead.status === "DISPONIVEL" && !lead.assignedToId;
                const isSelected = selectedLeadId === lead.id;

                return (
                  <article
                    key={lead.id}
                    onClick={() => onSelectLead(lead)}
                    className={`cursor-pointer space-y-3 p-4 transition-colors ${
                      isSelected ? "bg-crimson/10" : "active:bg-hover"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <h3 className="line-clamp-2 break-words text-sm font-semibold leading-snug text-ink">
                          {lead.companyName}
                        </h3>
                        <p className="mt-0.5 break-words text-xs text-ink-secondary">
                          {lead.niche} ({lead.city}/{lead.state})
                        </p>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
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

                    <div className="flex flex-wrap gap-1.5">
                      {lead.difficultiesList.map((diff) => {
                        const isSevere = diff.toLowerCase().includes("não possui");
                        return (
                          <span
                            key={diff}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                              isSevere
                                ? "bg-crimson/15 text-crimson"
                                : "bg-amber-brand/15 text-amber-brand"
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            {diff}
                          </span>
                        );
                      })}
                    </div>

                    <div
                      className="flex items-center justify-between gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs text-ink-muted tabular-nums">
                          {formatPhoneBR(lead.phone)}
                        </span>
                        {(() => {
                          const pInfo = classifyBrazilianPhone(lead.phone);
                          return (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                pInfo.type === "MOBILE"
                                  ? "bg-emerald-brand/15 text-emerald-brand"
                                  : pInfo.type === "LANDLINE"
                                    ? "bg-amber-brand/15 text-amber-brand"
                                    : "bg-elevated text-ink-muted"
                              }`}
                            >
                              {pInfo.shortLabel}
                            </span>
                          );
                        })()}
                      </div>

                      {isAvailable ? (
                        <button
                          type="button"
                          disabled={claimingId === lead.id}
                          onClick={() => void onClaimLead(lead)}
                          className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-brand px-4 text-xs font-semibold text-ink active:translate-y-px disabled:opacity-50"
                        >
                          <Hand className="h-3.5 w-3.5" />
                          {claimingId === lead.id ? "Assumindo…" : "Assumir Lead"}
                        </button>
                      ) : lead.assignedToId === user.id &&
                        lead.status !== "FECHADO" &&
                        lead.status !== "PERDIDO" ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectLead(lead)}
                            className="inline-flex h-10 items-center rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink"
                          >
                            Ficha
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenCloseSale(lead)}
                            className="inline-flex h-10 items-center rounded-lg bg-emerald-brand/20 px-3 text-xs font-semibold text-emerald-brand"
                          >
                            Fechar
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead)}
                          className="inline-flex h-10 items-center rounded-lg border border-subtle bg-canvas px-3.5 text-xs font-medium text-ink-secondary"
                        >
                          Ver ficha
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            {/* DESKTOP VIEW (md+): Tabela limpa com divisórias horizontais */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-subtle text-ink-secondary">
                    <th className="whitespace-nowrap px-5 py-3 font-medium">Empresa</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Dificuldades</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Cidade</th>
                    <th className="whitespace-nowrap px-4 py-3 font-medium">Status</th>
                    <th className="whitespace-nowrap px-5 py-3 text-right font-medium">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {displayedLeads.map((lead) => {
                    const statusMeta =
                      LEAD_STATUS_META[lead.status as LeadStatus] ??
                      LEAD_STATUS_META.DISPONIVEL;
                    const isAvailable = lead.status === "DISPONIVEL" && !lead.assignedToId;
                    const isSelected = selectedLeadId === lead.id;

                    return (
                      <tr
                        key={lead.id}
                        onClick={() => onSelectLead(lead)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-crimson/10" : "hover:bg-hover"
                        }`}
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-subtle bg-elevated font-display text-xs font-bold text-ink">
                              {lead.companyName
                                .split(/\s+/)
                                .slice(0, 2)
                                .map((w) => w[0])
                                .join("")
                                .toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-semibold text-ink">
                                  {lead.companyName}
                                </span>
                                {(() => {
                                  const sc = computeLeadScore(lead);
                                  return (
                                    <span
                                      title={`Temperatura do lead: ${sc.score}/100`}
                                      className={`inline-flex shrink-0 items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                        sc.tier === "QUENTE"
                                          ? "bg-crimson/15 text-crimson"
                                          : sc.tier === "MORNO"
                                            ? "bg-amber-brand/15 text-amber-brand"
                                            : "bg-elevated text-ink-muted"
                                      }`}
                                    >
                                      {sc.tier === "QUENTE" && <Flame className="h-2.5 w-2.5" />}
                                      {sc.label}
                                    </span>
                                  );
                                })()}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-ink-secondary">
                                <span>{lead.niche}</span>
                                <span className="whitespace-nowrap font-mono text-ink-muted tabular-nums">
                                  {formatPhoneBR(lead.phone)}
                                </span>
                                {(() => {
                                  const pInfo = classifyBrazilianPhone(lead.phone);
                                  return (
                                    <span
                                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                        pInfo.type === "MOBILE"
                                          ? "bg-emerald-brand/15 text-emerald-brand"
                                          : pInfo.type === "LANDLINE"
                                            ? "bg-amber-brand/15 text-amber-brand"
                                            : "bg-elevated text-ink-muted"
                                      }`}
                                    >
                                      {pInfo.shortLabel}
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {lead.difficultiesList.map((diff) => {
                              const isSevere = diff.toLowerCase().includes("não possui");
                              return (
                                <span
                                  key={diff}
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                                    isSevere
                                      ? "bg-crimson/15 text-crimson"
                                      : "bg-amber-brand/15 text-amber-brand"
                                  }`}
                                >
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                  {diff}
                                </span>
                              );
                            })}
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 text-ink-secondary">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-ink-muted" />
                            {lead.city}/{lead.state}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-col gap-0.5">
                            <span
                              className={`inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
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
                              {lead.contactedAt ? (
                                <CheckCircle2 className="h-3 w-3" />
                              ) : lead.status === "EM_ATENDIMENTO" ? (
                                <Clock className="h-3 w-3" />
                              ) : null}
                              {statusMeta.label}
                            </span>
                            {lead.nextFollowUpAt &&
                              getFollowUpState(lead.nextFollowUpAt, lead.status) && (
                                <span
                                  className={`mt-0.5 inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                    getFollowUpState(lead.nextFollowUpAt, lead.status) ===
                                    "overdue"
                                      ? "bg-danger-brand/15 text-danger-brand"
                                      : getFollowUpState(lead.nextFollowUpAt, lead.status) ===
                                          "today"
                                        ? "bg-amber-brand/15 text-amber-brand"
                                        : "bg-elevated text-ink-secondary"
                                  }`}
                                >
                                  <CalendarClock className="h-2.5 w-2.5" />
                                  {formatFollowUpShort(lead.nextFollowUpAt)}
                                </span>
                              )}
                            {lead.status === "PERDIDO" && lead.lossReason && (
                              <span className="text-[10px] text-danger-brand">
                                {getLossReasonLabel(lead.lossReason)}
                              </span>
                            )}
                            {user.role === "ADMIN" && lead.assignedTo && (
                              <span className="text-[11px] text-ink-muted">
                                {lead.assignedTo.name}
                              </span>
                            )}
                          </div>
                        </td>

                        <td
                          className="px-5 py-3.5 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isAvailable ? (
                            <button
                              type="button"
                              disabled={claimingId === lead.id}
                              onClick={() => void onClaimLead(lead)}
                              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-brand/35 bg-emerald-brand/12 px-3.5 text-xs font-semibold text-emerald-brand transition-colors hover:border-emerald-brand hover:bg-emerald-brand hover:text-on-accent active:translate-y-px disabled:opacity-50"
                            >
                              <Hand className="h-3.5 w-3.5 shrink-0" />
                              {claimingId === lead.id ? "Assumindo…" : "Assumir Lead"}
                            </button>
                          ) : lead.assignedToId === user.id &&
                            lead.status !== "FECHADO" &&
                            lead.status !== "PERDIDO" ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onSelectLead(lead)}
                                className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-strong hover:bg-elevated"
                              >
                                Abrir ficha
                              </button>
                              <button
                                type="button"
                                onClick={() => onOpenCloseSale(lead)}
                                className="inline-flex h-9 items-center whitespace-nowrap rounded-lg bg-emerald-brand/20 px-3 text-xs font-semibold text-emerald-brand transition-colors hover:bg-emerald-brand/30"
                              >
                                Fechar venda
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectLead(lead)}
                              className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
                            >
                              Ver ficha
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
