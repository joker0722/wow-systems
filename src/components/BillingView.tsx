"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { getBrandMeta } from "@/lib/brand";
import { copyToClipboardSafe } from "@/lib/client-utils";
import { formatBRL, getLossReasonLabel, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import { ReceiptViewerModal } from "@/components/ReceiptViewerModal";
import type { CurrentUser, ProposalItem, SaleItem, SalesSummary } from "@/types/crm";

type BillingViewProps = {
  user: CurrentUser;
  sales: SaleItem[];
  summary: SalesSummary | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

export function BillingView({
  user,
  sales,
  summary,
  loading,
  onRefresh,
  onNotify,
}: BillingViewProps) {
  const isAdmin = user.role === "ADMIN";
  const [selectedSale, setSelectedSale] = useState<SaleItem | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "PENDENTE" | "APROVADO" | "REJEITADO"
  >("ALL");
  const [proposals, setProposals] = useState<ProposalItem[]>([]);
  const [proposalsLoading, setProposalsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setProposalsLoading(true);
    fetch("/api/proposals", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { proposals?: ProposalItem[] } | null) => {
        if (!cancelled && Array.isArray(data?.proposals)) {
          setProposals(data.proposals);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setProposalsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sales.length, user.activeBrand]);

  const handleReview = async (saleId: string, status: "APROVADO" | "REJEITADO") => {
    setReviewingId(saleId);
    try {
      const res = await fetch(`/api/sales/${saleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Falha ao atualizar status da venda.", "error");
        return;
      }
      onNotify(
        status === "APROVADO"
          ? "Comprovante aprovado e somado ao faturamento."
          : "Lançamento marcado como rejeitado."
      );
      setSelectedSale(null);
      await onRefresh();
    } catch {
      onNotify("Erro de conexão ao revisar venda.", "error");
    } finally {
      setReviewingId(null);
    }
  };

  const filteredSales =
    statusFilter === "ALL" ? sales : sales.filter((s) => s.status === statusFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {isAdmin ? "Faturamento & Comprovantes" : "Minhas Vendas & Comprovantes"}
            {user.brandAccess === "BOTH" && (
              <span className="ml-2.5 inline-flex align-middle rounded-lg border border-subtle bg-surface px-2.5 py-0.5 font-sans text-xs font-semibold text-ink-secondary">
                {getBrandMeta(user.activeBrand).name}
              </span>
            )}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {isAdmin
              ? "Receita mensal, funil de conversão, comissões da equipe e conferência de comprovantes."
              : "Acompanhe suas vendas fechadas, meta mensal, comissão e aprovação dos comprovantes."}
          </p>
        </div>

        <a
          href="/api/sales/export"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-subtle bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-crimson/50 hover:text-crimson"
        >
          <Download className="h-4 w-4" />
          Exportar CSV (Excel)
        </a>
      </div>

      {/* Faixa unificada de métricas financeiras */}
      {loading && !summary ? (
        <section
          aria-label="Carregando métricas financeiras"
          className="grid grid-cols-2 divide-x divide-y divide-subtle rounded-2xl border border-subtle bg-surface lg:grid-cols-4 lg:divide-y-0"
        >
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="space-y-2.5 p-4 sm:p-5">
              <div className="h-3.5 w-24 animate-pulse rounded bg-elevated" />
              <div className="h-7 w-32 animate-pulse rounded bg-elevated" />
              <div className="h-3 w-20 animate-pulse rounded bg-elevated" />
            </div>
          ))}
        </section>
      ) : (
      <section className="grid grid-cols-2 divide-x divide-y divide-subtle rounded-2xl border border-subtle bg-surface lg:grid-cols-4 lg:divide-y-0">
        <div className="p-4 sm:p-5">
          <span className="text-xs font-medium text-ink-secondary">
            {isAdmin ? "Faturamento do mês" : "Minhas vendas no mês"}
          </span>
          <div className="mt-2 font-mono text-xl font-semibold text-ink tabular-nums sm:text-2xl">
            {formatBRL(summary?.monthRevenueApproved ?? 0)}
          </div>
          <p className="mt-1 text-xs text-emerald-brand">
            {summary?.approvedCount ?? 0} aprovada{(summary?.approvedCount ?? 0) === 1 ? "" : "s"}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <span className="text-xs font-medium text-ink-secondary">Em conferência</span>
          <div className="mt-2 font-mono text-xl font-semibold text-ink tabular-nums sm:text-2xl">
            {formatBRL(summary?.monthRevenuePending ?? 0)}
          </div>
          <p className="mt-1 text-xs text-amber-brand">
            {summary?.pendingCount ?? 0} pendente{(summary?.pendingCount ?? 0) === 1 ? "" : "s"}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <span className="text-xs font-medium text-ink-secondary">
            {isAdmin ? "Ticket médio" : "Meu ticket médio"}
          </span>
          <div className="mt-2 font-mono text-xl font-semibold text-ink tabular-nums sm:text-2xl">
            {formatBRL(summary?.averageTicket ?? 0)}
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {isAdmin ? "Vendas aprovadas" : "Suas vendas aprovadas"}
          </p>
        </div>

        <div className="p-4 sm:p-5">
          <span className="text-xs font-medium text-ink-secondary">
            {isAdmin ? "Conversão" : "Meu acumulado"}
          </span>
          <div className="mt-2 font-mono text-xl font-semibold text-ink tabular-nums sm:text-2xl">
            {isAdmin
              ? `${summary?.conversionRate ?? 0}%`
              : formatBRL(summary?.totalApprovedAllTime ?? 0)}
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            {isAdmin ? "Sobre leads contatados" : "Histórico aprovado"}
          </p>
        </div>
      </section>
      )}

      {/* Meta Mensal & Comissão do Vendedor (isolado) */}
      {!isAdmin && summary && (
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-secondary">Minha meta mensal</span>
              <span className="font-mono text-xs font-semibold text-crimson tabular-nums">
                {summary.myGoalPct ?? 0}%
              </span>
            </div>
            <div className="mt-1.5 font-mono text-lg font-bold text-ink tabular-nums">
              {formatBRL(summary.monthRevenueApproved)}{" "}
              <span className="text-xs font-normal text-ink-muted">
                / {formatBRL(summary.monthlyRevenueGoal ?? 5000)}
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full rounded-full bg-crimson"
                style={{ width: `${summary.myGoalPct ?? 0}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
            <span className="text-xs font-medium text-ink-secondary">
              Minha comissão estimada ({summary.commissionPct ?? 15}%)
            </span>
            <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-brand tabular-nums">
              {formatBRL(summary.myCommissionApproved ?? 0)}
            </div>
            <p className="mt-1 text-xs text-ink-muted">
              Calculada sobre suas vendas aprovadas no mês atual
            </p>
          </div>
        </section>
      )}

      {/* Funil de Conversão & Motivos de Perda (Admin) */}
      {isAdmin && summary?.funnel && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5 lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <TrendingUp className="h-4 w-4 text-crimson" />
                Funil comercial ({summary.funnel.totalLeads} leads na base)
              </h2>
              <span className="font-mono text-xs font-semibold text-emerald-brand">
                Conversão: {summary.conversionRate ?? 0}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {[
                { label: "Livres", value: summary.funnel.availableCount, tone: "text-ink" },
                { label: "Assumidos", value: summary.funnel.inProgressCount, tone: "text-ink" },
                { label: "Contatados", value: summary.funnel.contactedCount, tone: "text-amber-brand" },
                { label: "Negociação", value: summary.funnel.negotiationCount, tone: "text-crimson" },
                { label: "Fechados", value: summary.funnel.closedCount, tone: "text-emerald-brand" },
                { label: "Perdidos", value: summary.funnel.lostCount, tone: "text-danger-brand" },
              ].map((step) => (
                <div key={step.label} className="rounded-xl bg-canvas p-3 text-center">
                  <div className={`font-mono text-lg font-bold tabular-nums ${step.tone}`}>
                    {step.value}
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">{step.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-semibold text-ink">Motivos de perda</h2>
            {summary.funnel.lossBreakdown.length === 0 ? (
              <p className="text-xs text-ink-muted">Nenhum lead perdido registrado ainda.</p>
            ) : (
              <ul className="space-y-2">
                {summary.funnel.lossBreakdown.slice(0, 5).map((item) => (
                  <li
                    key={item.reason}
                    className="flex items-center justify-between rounded-lg bg-canvas px-3 py-2 text-xs"
                  >
                    <span className="truncate text-ink-secondary">
                      {getLossReasonLabel(item.reason)}
                    </span>
                    <span className="ml-2 font-mono font-semibold text-danger-brand tabular-nums">
                      {item.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Ranking com Comissões & Metas (Admin) */}
      {isAdmin && summary?.sellerRanking && summary.sellerRanking.length > 0 && (
        <section className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">
            Ranking, comissões & metas mensais
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {summary.sellerRanking.map((row, idx) => (
              <div
                key={row.sellerId}
                className="space-y-2 rounded-xl bg-canvas px-4 py-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-crimson">
                        #{idx + 1}
                      </span>
                      <span className="truncate text-xs font-semibold text-ink">
                        {row.sellerName}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {row.salesCount} aprovada{row.salesCount === 1 ? "" : "s"}
                      {row.pendingTotal > 0 ? ` (+ ${formatBRL(row.pendingTotal)} pend.)` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-sm font-semibold text-emerald-brand tabular-nums">
                      {formatBRL(row.approvedTotal)}
                    </div>
                    <div className="font-mono text-[10px] text-ink-muted tabular-nums">
                      Comissão ({row.commissionPct}%): {formatBRL(row.commissionAmount)}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-[10px] text-ink-muted">
                    <span>Meta mês: {formatBRL(row.monthlyRevenueGoal)}</span>
                    <span className="font-mono font-semibold text-ink">{row.goalPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                    <div
                      className="h-full rounded-full bg-crimson"
                      style={{ width: `${row.goalPct}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Painel de Propostas Enviadas & Visualizações */}
      <section className="overflow-hidden rounded-2xl border border-subtle bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-emerald-brand" />
            <h2 className="text-sm font-semibold text-ink">
              Propostas enviadas ({proposals.length})
            </h2>
          </div>
          {proposals.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {(() => {
                const acceptedCount = proposals.filter((p) => Boolean(p.acceptedAt)).length;
                const totalViews = proposals.reduce((acc, p) => acc + p.viewsCount, 0);
                const convPct = Math.round((acceptedCount / proposals.length) * 100);
                return (
                  <>
                    <span className="rounded-md bg-emerald-brand/15 px-2 py-0.5 font-semibold text-emerald-brand tabular-nums">
                      {acceptedCount} aceita{acceptedCount === 1 ? "" : "s"} ({convPct}%)
                    </span>
                    <span className="rounded-md bg-elevated px-2 py-0.5 font-mono text-ink-secondary tabular-nums">
                      {totalViews} views
                    </span>
                  </>
                );
              })()}
            </div>
          ) : (
            <span className="text-xs text-ink-muted">
              Acompanhe visualizações e aceites em tempo real
            </span>
          )}
        </div>

        {proposalsLoading ? (
          <div className="divide-y divide-subtle">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-16 animate-pulse bg-surface/60 px-5 py-4" />
            ))}
          </div>
        ) : proposals.length === 0 ? (
          <div className="p-6 text-center text-xs text-ink-secondary">
            Nenhuma proposta enviada ainda. Abra a ficha de um lead e clique em{" "}
            <strong className="text-ink">Gerar proposta comercial (Link)</strong>.
          </div>
        ) : (
          <div className="divide-y divide-subtle">
            {proposals.map((prop) => (
              <div
                key={prop.id}
                className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-xs font-semibold text-ink">
                      {prop.companyName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                        prop.acceptedAt
                          ? "bg-emerald-brand/15 text-emerald-brand"
                          : "bg-amber-brand/15 text-amber-brand"
                      }`}
                    >
                      {prop.acceptedAt ? (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Aceita
                        </>
                      ) : (
                        <>
                          <Clock className="h-3 w-3" />
                          Aguardando
                        </>
                      )}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                        prop.viewsCount > 0
                          ? "bg-crimson/15 text-crimson"
                          : "bg-elevated text-ink-muted"
                      }`}
                    >
                      <Eye className="h-3 w-3" />
                      {prop.viewsCount} visualizaç{prop.viewsCount === 1 ? "ão" : "ões"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-secondary">
                    {prop.title} ·{" "}
                    <strong className="font-mono text-ink">{formatBRL(prop.price)}</strong> ·{" "}
                    {prop.deliveryDays} dias · {prop.sellerName}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const url = `${window.location.origin}/proposta/${prop.slug}`;
                      const ok = await copyToClipboardSafe(url);
                      onNotify(
                        ok ? "Link da proposta copiado!" : "Não foi possível copiar o link.",
                        ok ? "success" : "error"
                      );
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 text-xs font-medium text-ink-secondary hover:text-ink"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copiar link
                  </button>
                  <a
                    href={`/proposta/${prop.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-brand/40 bg-emerald-brand/10 px-2.5 text-xs font-semibold text-emerald-brand hover:bg-emerald-brand/20"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Abrir
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Lançamentos */}
      <section className="overflow-hidden rounded-2xl border border-subtle bg-surface">
        <div className="flex flex-col gap-3 border-b border-subtle px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <h2 className="text-sm font-semibold text-ink">
            Lançamentos ({filteredSales.length})
          </h2>
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {(["ALL", "PENDENTE", "APROVADO", "REJEITADO"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`h-8 shrink-0 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  statusFilter === st
                    ? "border-crimson bg-crimson/15 text-ink"
                    : "border-subtle bg-canvas text-ink-secondary hover:text-ink"
                }`}
              >
                {st === "ALL"
                  ? "Todos"
                  : st === "PENDENTE"
                    ? "Pendentes"
                    : st === "APROVADO"
                      ? "Aprovados"
                      : "Rejeitados"}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-subtle">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-16 animate-pulse bg-surface/60 px-5 py-4" />
            ))}
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="p-10 text-center text-xs text-ink-secondary">
            Nenhuma venda registrada neste filtro ainda. Ao marcar um lead como{" "}
            <strong className="text-ink">Fechado</strong>, o comprovante aparece aqui.
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="divide-y divide-subtle md:hidden">
              {filteredSales.map((sale) => (
                <article key={sale.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-ink">
                        {sale.lead.companyName}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {isAdmin ? `${sale.seller.name} • ` : ""}
                        {PAYMENT_METHOD_LABELS[sale.paymentMethod]} •{" "}
                        {new Date(sale.createdAt).toLocaleDateString("pt-BR")}
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-ink tabular-nums">
                      {formatBRL(sale.amount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        sale.status === "APROVADO"
                          ? "bg-emerald-brand/15 text-emerald-brand"
                          : sale.status === "REJEITADO"
                            ? "bg-danger-brand/15 text-danger-brand"
                            : "bg-amber-brand/15 text-amber-brand"
                      }`}
                    >
                      {sale.status}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSale(sale)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Comprovante
                      </button>
                      {isAdmin && sale.status === "PENDENTE" && (
                        <button
                          type="button"
                          disabled={reviewingId === sale.id}
                          onClick={() => void handleReview(sale.id, "APROVADO")}
                          className="inline-flex h-9 items-center rounded-lg bg-emerald-brand px-3 text-xs font-semibold text-ink"
                        >
                          Aprovar
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-subtle text-ink-secondary">
                    <th className="px-5 py-3 font-medium">Cliente</th>
                    {isAdmin && <th className="px-4 py-3 font-medium">Vendedor</th>}
                    <th className="px-4 py-3 font-medium">Valor</th>
                    <th className="px-4 py-3 font-medium">Pagamento</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Data</th>
                    <th className="px-5 py-3 text-right font-medium">Comprovante</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {filteredSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-hover">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-ink">{sale.lead.companyName}</div>
                        <div className="text-[11px] text-ink-muted">
                          {sale.lead.city}/{sale.lead.state}
                        </div>
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3.5 text-ink-secondary">{sale.seller.name}</td>
                      )}
                      <td className="px-4 py-3.5 font-mono font-semibold text-ink tabular-nums">
                        {formatBRL(sale.amount)}
                      </td>
                      <td className="px-4 py-3.5 text-ink-secondary">
                        {PAYMENT_METHOD_LABELS[sale.paymentMethod]}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                            sale.status === "APROVADO"
                              ? "bg-emerald-brand/15 text-emerald-brand"
                              : sale.status === "REJEITADO"
                                ? "bg-danger-brand/15 text-danger-brand"
                                : "bg-amber-brand/15 text-amber-brand"
                          }`}
                        >
                          {sale.status === "APROVADO" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : sale.status === "REJEITADO" ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {sale.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-ink-muted tabular-nums">
                        {new Date(sale.createdAt).toLocaleDateString("pt-BR")}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedSale(sale)}
                            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-strong hover:bg-elevated"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Ver comprovante
                          </button>
                          {isAdmin && sale.status === "PENDENTE" && (
                            <>
                              <button
                                type="button"
                                disabled={reviewingId === sale.id}
                                onClick={() => void handleReview(sale.id, "APROVADO")}
                                className="inline-flex h-8 items-center whitespace-nowrap rounded-lg bg-emerald-brand px-2.5 text-xs font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
                              >
                                Aprovar
                              </button>
                              <button
                                type="button"
                                disabled={reviewingId === sale.id}
                                onClick={() => void handleReview(sale.id, "REJEITADO")}
                                className="inline-flex h-8 items-center whitespace-nowrap rounded-lg border border-danger-brand/40 bg-danger-brand/15 px-2.5 text-xs font-semibold text-danger-brand transition-colors hover:bg-danger-brand/25 disabled:opacity-50"
                              >
                                Reprovar
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <ReceiptViewerModal
        sale={selectedSale}
        isAdmin={isAdmin}
        onClose={() => setSelectedSale(null)}
        onReview={handleReview}
        reviewingId={reviewingId}
      />
    </div>
  );
}
