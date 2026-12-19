"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  XCircle,
} from "lucide-react";
import { formatBRL, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import { ReceiptViewerModal } from "@/components/ReceiptViewerModal";
import type { CurrentUser, SaleItem, SalesSummary } from "@/types/crm";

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
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          {isAdmin ? "Faturamento & Comprovantes" : "Minhas Vendas & Comprovantes"}
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          {isAdmin
            ? "Receita mensal, ticket médio, ranking da equipe e conferência de comprovantes."
            : "Acompanhe suas vendas fechadas e o status de aprovação dos comprovantes."}
        </p>
      </div>

      {/* Faixa unificada de métricas financeiras */}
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

      {/* Ranking (Admin) */}
      {isAdmin && summary?.sellerRanking && summary.sellerRanking.length > 0 && (
        <section className="rounded-2xl border border-subtle bg-surface p-4 sm:p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Ranking de vendedores</h2>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {summary.sellerRanking.map((row, idx) => (
              <div
                key={row.sellerId}
                className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3"
              >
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
                <span className="font-mono text-sm font-semibold text-emerald-brand tabular-nums">
                  {formatBRL(row.approvedTotal)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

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
          <div className="p-6 text-center text-xs text-ink-secondary">
            Carregando lançamentos…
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
