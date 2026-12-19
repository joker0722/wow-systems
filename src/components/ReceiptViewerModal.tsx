"use client";

import React from "react";
import { CheckCircle2, ExternalLink, X, XCircle } from "lucide-react";
import { formatBRL, PAYMENT_METHOD_LABELS } from "@/lib/constants";
import type { SaleItem } from "@/types/crm";

type ReceiptViewerModalProps = {
  sale: SaleItem | null;
  isAdmin: boolean;
  onClose: () => void;
  onReview?: (saleId: string, status: "APROVADO" | "REJEITADO") => Promise<void>;
  reviewingId?: string | null;
};

export function ReceiptViewerModal({
  sale,
  isAdmin,
  onClose,
  onReview,
  reviewingId,
}: ReceiptViewerModalProps) {
  if (!sale) return null;

  const isPdf =
    sale.receiptMimeType === "application/pdf" ||
    sale.receiptUrl.toLowerCase().endsWith(".pdf");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col rounded-2xl border border-subtle bg-surface">
        <div className="flex items-center justify-between gap-2 border-b border-subtle px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="receipt-modal-title" className="truncate text-base font-semibold text-ink">
              Comprovante: {sale.lead.companyName}
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {sale.seller.name} ({formatBRL(sale.amount)}, {PAYMENT_METHOD_LABELS[sale.paymentMethod]})
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={sale.receiptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Abrir</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar comprovante"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-canvas p-4 sm:p-5">
          {isPdf ? (
            <iframe
              src={sale.receiptUrl}
              title="Comprovante PDF"
              className="h-[58dvh] w-full rounded-xl border border-subtle bg-surface"
            />
          ) : (
            <div className="flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={sale.receiptUrl}
                alt={`Comprovante de ${sale.lead.companyName}`}
                className="max-h-[58dvh] rounded-xl border border-subtle object-contain"
              />
            </div>
          )}

          {sale.notes && (
            <div className="mt-4 rounded-xl bg-surface px-4 py-3 text-xs text-ink-secondary">
              <span className="font-semibold text-ink">Observações: </span>
              {sale.notes}
            </div>
          )}
        </div>

        {isAdmin && onReview && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle px-5 py-4 sm:px-6">
            <span className="text-xs text-ink-secondary">
              Status atual: <strong className="text-ink">{sale.status}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={reviewingId === sale.id}
                onClick={() => void onReview(sale.id, "REJEITADO")}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-danger-brand/40 bg-danger-brand/15 px-4 text-xs font-semibold text-danger-brand transition-colors hover:bg-danger-brand/25 disabled:opacity-50"
              >
                <XCircle className="h-4 w-4" />
                Reprovar
              </button>
              <button
                type="button"
                disabled={reviewingId === sale.id}
                onClick={() => void onReview(sale.id, "APROVADO")}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-brand px-4 text-xs font-semibold text-ink transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Aprovar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
