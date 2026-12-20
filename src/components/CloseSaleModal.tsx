"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Upload,
  X,
} from "lucide-react";
import { useModalBehavior } from "@/lib/client-utils";
import { PAYMENT_METHOD_LABELS, PAYMENT_METHODS } from "@/lib/constants";
import type { PaymentMethod } from "@/lib/constants";
import type { LeadItem } from "@/types/crm";

type CloseSaleModalProps = {
  lead: LeadItem | null;
  onClose: () => void;
  onSuccess: () => void;
};

export function CloseSaleModal({ lead, onClose, onSuccess }: CloseSaleModalProps) {
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("PIX");
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadedReceipt, setUploadedReceipt] = useState<{
    receiptUrl: string;
    originalName: string;
    mimeType: string;
    localPreviewUrl: string | null;
  } | null>(null);
  const activeObjectUrlRef = useRef<string | null>(null);

  useModalBehavior(Boolean(lead), onClose);

  // Limpa completamente o formulário e revoga ObjectURL ao trocar de lead ou fechar o modal
  useEffect(() => {
    setAmount("");
    setPaymentMethod("PIX");
    setNotes("");
    setError(null);
    setUploading(false);
    setSubmitting(false);
    setUploadedReceipt(null);
    if (activeObjectUrlRef.current) {
      URL.revokeObjectURL(activeObjectUrlRef.current);
      activeObjectUrlRef.current = null;
    }
  }, [lead?.id]);

  useEffect(() => {
    return () => {
      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
    };
  }, []);

  if (!lead) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/uploads/receipt", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        error?: string;
        receiptUrl?: string;
        originalName?: string;
        mimeType?: string;
      };

      if (!res.ok || !data.receiptUrl) {
        setError(data.error || "Falha ao enviar comprovante.");
        setUploadedReceipt(null);
        return;
      }

      if (activeObjectUrlRef.current) {
        URL.revokeObjectURL(activeObjectUrlRef.current);
        activeObjectUrlRef.current = null;
      }
      const localPreviewUrl = data.mimeType?.startsWith("image/")
        ? URL.createObjectURL(file)
        : null;
      activeObjectUrlRef.current = localPreviewUrl;

      setUploadedReceipt({
        receiptUrl: data.receiptUrl,
        originalName: data.originalName || file.name,
        mimeType: data.mimeType || file.type,
        localPreviewUrl,
      });
    } catch {
      setError("Erro de rede ao enviar comprovante.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Informe um valor de venda válido maior que zero.");
      return;
    }

    if (!uploadedReceipt) {
      setError("O upload do comprovante (.png, .jpg, .jpeg ou .pdf) é obrigatório.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: lead.id,
          amount: parsedAmount,
          paymentMethod,
          receiptUrl: uploadedReceipt.receiptUrl,
          receiptOriginalName: uploadedReceipt.originalName,
          receiptMimeType: uploadedReceipt.mimeType,
          notes: notes.trim() || null,
        }),
      });

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Não foi possível registrar o fechamento.");
        return;
      }

      onSuccess();
      onClose();
    } catch {
      setError("Erro de conexão ao registrar a venda.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="close-sale-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl border border-subtle bg-surface sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-subtle px-5 py-4 sm:px-6">
          <div>
            <h2 id="close-sale-title" className="text-base font-semibold text-ink">
              Registrar fechamento de venda
            </h2>
            <p className="mt-0.5 text-xs text-ink-secondary">
              {lead.companyName} ({lead.city}/{lead.state})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="sale-amount"
                className="mb-1.5 block text-xs font-medium text-ink-secondary"
              >
                Valor da venda (R$) *
              </label>
              <input
                id="sale-amount"
                type="text"
                inputMode="decimal"
                required
                placeholder="Ex: 990,00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 font-mono text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:h-10 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="sale-method"
                className="mb-1.5 block text-xs font-medium text-ink-secondary"
              >
                Forma de pagamento *
              </label>
              <select
                id="sale-method"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="h-11 w-full rounded-lg border border-subtle bg-canvas px-3 text-base text-ink focus:border-crimson sm:h-10 sm:text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {PAYMENT_METHOD_LABELS[m]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">
              Comprovante obrigatório (.png, .jpg, .jpeg ou .pdf) *
            </span>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-strong bg-canvas px-4 py-5 text-center transition-colors hover:border-crimson/70 hover:bg-elevated">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf"
                onChange={handleFileChange}
                className="sr-only"
              />
              {uploading ? (
                <span className="text-xs font-medium text-ink-secondary">
                  Validando e enviando comprovante…
                </span>
              ) : uploadedReceipt ? (
                <div className="flex flex-col items-center gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium text-emerald-brand">
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="max-w-xs truncate">{uploadedReceipt.originalName}</span>
                  </div>
                  {uploadedReceipt.localPreviewUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={uploadedReceipt.localPreviewUrl}
                      alt="Prévia do comprovante"
                      className="mt-1 max-h-28 rounded-lg border border-subtle object-contain"
                    />
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                      <FileText className="h-4 w-4 text-crimson" />
                      Documento PDF validado
                    </span>
                  )}
                  <span className="text-[11px] text-ink-muted">
                    Toque para substituir o arquivo
                  </span>
                </div>
              ) : (
                <>
                  <Upload className="mb-2 h-5 w-5 text-ink-secondary" />
                  <span className="text-xs font-medium text-ink">
                    Selecionar comprovante
                  </span>
                  <span className="mt-1 text-[11px] text-ink-muted">
                    PNG, JPG ou PDF até 4 MB
                  </span>
                </>
              )}
            </label>
          </div>

          <div>
            <label
              htmlFor="sale-notes"
              className="mb-1.5 block text-xs font-medium text-ink-secondary"
            >
              Observações (opcional)
            </label>
            <textarea
              id="sale-notes"
              rows={2}
              placeholder="Detalhes do plano fechado, prazo ou sinal…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 text-base text-ink placeholder:text-ink-muted focus:border-crimson sm:text-sm"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-3 py-2.5 text-xs text-danger-brand"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-subtle pt-4 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="h-11 rounded-lg border border-subtle bg-canvas px-4 text-xs font-medium text-ink-secondary transition-colors hover:bg-hover hover:text-ink sm:h-10"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || uploading || !uploadedReceipt}
              className="h-11 rounded-lg bg-emerald-brand px-5 text-xs font-semibold text-on-status transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-45 sm:h-10"
            >
              {submitting ? "Registrando…" : "Confirmar fechamento"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
