"use client";

import React, { useEffect, useState } from "react";
import { getBrandMeta, readStoredBrand, type BrandKey } from "@/lib/brand";
import "./globals.css";

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [brand, setBrand] = useState<BrandKey>("WOW");

  useEffect(() => {
    setBrand(readStoredBrand());
    console.error("[CRM Global Error]", error);
  }, [error]);

  const meta = getBrandMeta(brand);

  return (
    <html lang="pt-BR" className="dark" data-brand={brand === "VENDRA" ? "vendra" : "wow"}>
      <body className="flex min-h-screen flex-col bg-canvas text-ink antialiased">
        <header className="border-b border-subtle bg-surface">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
            <a
              href="/"
              title="Voltar para a página inicial"
              className="inline-flex items-center gap-3 rounded-xl transition-opacity hover:opacity-90"
            >
              <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border border-strong/50 bg-elevated p-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={meta.logoDark}
                  alt={meta.name}
                  width={32}
                  height={32}
                  className="h-full w-full object-contain"
                />
              </span>
              <span className="text-base font-bold tracking-tight text-ink">
                {meta.titlePrimary}{" "}
                {meta.titleAccent && <span className="text-crimson">{meta.titleAccent}</span>}
              </span>
            </a>
          </div>
        </header>

        <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
          <section className="w-full max-w-lg rounded-2xl border border-subtle bg-surface p-6 sm:p-8">
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-danger-brand/35 bg-danger-brand/10 px-2.5 py-1 text-xs font-semibold text-danger-brand">
              Erro crítico <span className="font-mono tabular-nums">500</span>
            </div>

            <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Falha temporária no sistema
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
              Recarregue a tela ou volte para o início.
            </p>

            {error?.digest && (
              <div className="mt-4 rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-xs text-ink-muted">
                Referência:{" "}
                <span className="font-mono text-ink-secondary">{error.digest}</span>
              </div>
            )}

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={reset}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover"
              >
                Recarregar sistema
              </button>
              <a
                href="/"
                className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-subtle bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-strong"
              >
                Voltar para o início
              </a>
            </div>
          </section>
        </main>
      </body>
    </html>
  );
}
