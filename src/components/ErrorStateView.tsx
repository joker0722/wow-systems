"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Home,
  Lock,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

type ErrorTone = "crimson" | "amber" | "danger";

type ErrorStateViewProps = {
  code: string;
  badge: string;
  title: string;
  description: string;
  icon: "not-found" | "server" | "forbidden" | "unauthorized";
  tone?: ErrorTone;
  digest?: string;
  onRetry?: () => void;
  showLoginAction?: boolean;
};

export function ErrorStateView({
  code,
  badge,
  title,
  description,
  icon,
  tone = "crimson",
  digest,
  onRetry,
  showLoginAction = false,
}: ErrorStateViewProps) {
  const Icon =
    icon === "not-found"
      ? Compass
      : icon === "forbidden"
        ? ShieldAlert
        : icon === "unauthorized"
          ? Lock
          : AlertTriangle;

  const badgeToneClass =
    tone === "amber"
      ? "border-amber-brand/35 bg-amber-brand/10 text-amber-brand"
      : tone === "danger"
        ? "border-danger-brand/35 bg-danger-brand/10 text-danger-brand"
        : "border-crimson/35 bg-crimson/10 text-crimson";

  return (
    <div className="wow-grid-bg flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-subtle bg-surface/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <BrandLogo href="/" title="Voltar para o início" />
          <div className="flex items-center gap-2">
            <ThemeToggle variant="icon" />
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-strong hover:text-ink"
            >
              <Home className="h-3.5 w-3.5" />
              Início
            </Link>
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <section className="wow-card w-full max-w-lg rounded-2xl border border-subtle bg-surface p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${badgeToneClass}`}
            >
              <Icon className="h-3.5 w-3.5" />
              Erro <span className="font-mono tabular-nums">{code}</span>
            </span>
            <span className="text-[11px] font-medium text-ink-muted">{badge}</span>
          </div>

          <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-ink-secondary">
            {description}
          </p>

          {digest && (
            <div className="mt-4 rounded-xl border border-subtle bg-canvas px-3.5 py-2.5 text-xs text-ink-muted">
              Referência técnica:{" "}
              <span className="font-mono text-ink-secondary">{digest}</span>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover"
              >
                <RefreshCw className="h-4 w-4" />
                Tentar novamente
              </button>
            ) : (
              <Link
                href="/"
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-xs font-semibold text-ink transition-colors hover:bg-crimson-hover"
              >
                <Home className="h-4 w-4" />
                Voltar para o início
              </Link>
            )}

            {onRetry ? (
              <Link
                href="/"
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-subtle bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-strong"
              >
                <Home className="h-4 w-4" />
                Voltar para o início
              </Link>
            ) : showLoginAction ? (
              <Link
                href="/login"
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-subtle bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-strong"
              >
                <Lock className="h-4 w-4" />
                Ir para o login
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined") {
                    window.history.back();
                  }
                }}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-subtle bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-strong"
              >
                <ArrowLeft className="h-4 w-4" />
                Página anterior
              </button>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-subtle py-4 text-center text-[11px] text-ink-muted">
        <span className="brand-wow-only">WOW Systems. </span>
        <span className="brand-vendra-only">Vendra. </span>
        Clique na logo a qualquer momento para retornar ao início.
      </footer>
    </div>
  );
}
