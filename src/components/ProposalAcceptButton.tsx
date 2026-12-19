"use client";

import React, { useState } from "react";
import { CheckCircle2, MessageCircle } from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/constants";

type ProposalAcceptButtonProps = {
  slug: string;
  companyName: string;
  title: string;
  priceFormatted: string;
  sellerWhatsApp: string | null;
  alreadyAccepted: boolean;
};

export function ProposalAcceptButton({
  slug,
  companyName,
  title,
  priceFormatted,
  sellerWhatsApp,
  alreadyAccepted,
}: ProposalAcceptButtonProps) {
  const [accepted, setAccepted] = useState(alreadyAccepted);
  const [busy, setBusy] = useState(false);

  const handleAccept = async () => {
    setBusy(true);
    try {
      await fetch(`/api/proposals/${encodeURIComponent(slug)}/accept`, {
        method: "POST",
        keepalive: true,
      });
      setAccepted(true);
    } catch {
      // ignora erro de rede antes de redirecionar
    } finally {
      setBusy(false);
    }

    if (sellerWhatsApp) {
      const msg = `Olá! Acabei de aprovar a proposta "${title}" (${priceFormatted}) para ${companyName}. Podemos dar andamento!`;
      window.open(buildWhatsAppUrl(sellerWhatsApp, msg), "_blank", "noopener,noreferrer");
    }
  };

  return (
    <div className="space-y-3">
      {accepted && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-brand/40 bg-emerald-brand/15 px-4 py-3 text-xs font-medium text-emerald-brand">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Proposta aceita! Nossa equipe já foi notificada para iniciar seu projeto.
        </div>
      )}

      <button
        type="button"
        disabled={busy}
        onClick={() => void handleAccept()}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-brand px-5 text-sm font-bold text-white shadow-lg transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        <MessageCircle className="h-4 w-4" />
        {busy
          ? "Confirmando…"
          : accepted
            ? "Falar no WhatsApp sobre o início"
            : "Aceitar proposta e chamar no WhatsApp"}
      </button>
    </div>
  );
}
