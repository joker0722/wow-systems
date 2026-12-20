import React from "react";
import { notFound } from "next/navigation";
import { CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getBrandMeta, normalizeBrandKey } from "@/lib/brand";
import { formatBRL } from "@/lib/constants";
import { BrandLogo } from "@/components/BrandLogo";
import { ProposalAcceptButton } from "@/components/ProposalAcceptButton";

export const dynamic = "force-dynamic";

export default async function PublicProposalPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  const proposal = await prisma.proposal.findUnique({ where: { slug } });

  if (!proposal) {
    notFound();
  }

  // Incrementa visualizações de forma assíncrona segura
  await prisma.proposal
    .update({
      where: { id: proposal.id },
      data: { viewsCount: { increment: 1 } },
    })
    .catch(() => {});

  let scopeItems: string[] = [];
  try {
    const parsed = JSON.parse(proposal.scopeItems);
    if (Array.isArray(parsed)) {
      scopeItems = parsed.filter((x): x is string => typeof x === "string");
    }
  } catch {
    scopeItems = [];
  }

  const priceFormatted = formatBRL(proposal.price);
  const brand = normalizeBrandKey(proposal.brand);
  const brandMeta = getBrandMeta(brand);

  return (
    <main
      data-brand={brand === "VENDRA" ? "vendra" : "wow"}
      className="min-h-dvh bg-canvas px-4 py-8 text-ink sm:py-12"
    >
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <BrandLogo brand={brand} />
          <span className="rounded-lg border border-subtle bg-surface px-3 py-1 font-mono text-xs text-ink-secondary">
            #{proposal.slug.slice(-6).toUpperCase()}
          </span>
        </div>

        <section className="wow-panel space-y-6 rounded-2xl border border-subtle bg-surface p-6 sm:p-8">
          <div className="space-y-2 border-b border-subtle pb-5">
            <span className="inline-flex rounded-md bg-crimson/15 px-2.5 py-0.5 text-xs font-semibold text-crimson">
              Proposta exclusiva para {proposal.companyName}
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              {proposal.title}
            </h1>
            <p className="text-xs text-ink-secondary">
              Segmento: <strong className="text-ink">{proposal.niche}</strong> · Preparada por{" "}
              <strong className="text-ink">{proposal.sellerName}</strong>
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              O que está incluso na entrega
            </h2>
            <ul className="space-y-2.5">
              {scopeItems.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-brand" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-subtle bg-canvas p-4">
              <div className="text-xs text-ink-secondary">Investimento total</div>
              <div className="mt-1 font-display text-3xl font-bold text-ink tabular-nums">
                {priceFormatted}
              </div>
              <p className="mt-1 text-xs text-ink-muted">{proposal.paymentTerms}</p>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-subtle bg-canvas p-4">
              <div className="flex items-center gap-2 text-xs text-ink-secondary">
                <Clock className="h-4 w-4 text-crimson" />
                Prazo de entrega
              </div>
              <div className="mt-1 font-display text-2xl font-bold text-ink">
                {proposal.deliveryDays} dia{proposal.deliveryDays === 1 ? "" : "s"} úteis
              </div>
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-brand">
                <ShieldCheck className="h-3.5 w-3.5" />
                Suporte na publicação incluso
              </p>
            </div>
          </div>

          <ProposalAcceptButton
            slug={proposal.slug}
            companyName={proposal.companyName}
            title={proposal.title}
            priceFormatted={priceFormatted}
            sellerWhatsApp={proposal.sellerWhatsApp}
            alreadyAccepted={Boolean(proposal.acceptedAt)}
          />
        </section>

        <p className="text-center text-xs text-ink-muted">
          {brandMeta.name} — Soluções digitais sob medida para negócios locais.
        </p>
      </div>
    </main>
  );
}
