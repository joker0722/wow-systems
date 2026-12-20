"use client";

import React, { useEffect, useState } from "react";

const SPLASH_SESSION_KEY = "wow_splash_seen";

export function AppSplashScreen() {
  const [fading, setFading] = useState(false);
  const [unmounted, setUnmounted] = useState(false);

  useEffect(() => {
    // Nunca exibe splash screen do CRM em links públicos enviados para clientes (/proposta e /preview)
    const pathname = window.location.pathname || "";
    if (pathname.startsWith("/proposta/") || pathname.startsWith("/preview/")) {
      setUnmounted(true);
      document.documentElement.classList.add("wow-splash-skip");
      return;
    }

    let alreadySeen = false;
    try {
      alreadySeen = window.sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
      window.sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {
      // ignora em contextos restritos
    }

    if (alreadySeen) {
      setUnmounted(true);
      return;
    }

    // Mantém a tela de abertura visível brevemente para transição suave de app nativo
    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, 480);

    const unmountTimer = window.setTimeout(() => {
      setUnmounted(true);
      document.documentElement.classList.add("wow-splash-skip");
    }, 800);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(unmountTimer);
    };
  }, []);

  if (unmounted) return null;

  return (
    <div
      id="wow-boot-splash"
      role="status"
      aria-live="polite"
      aria-label="Carregando CRM"
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-canvas px-6 pt-safe-header pb-safe transition-opacity duration-300 ${
        fading ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <div className="relative flex flex-col items-center">
        {/* Halo suave de marca */}
        <div
          aria-hidden="true"
          className="wow-splash-glow pointer-events-none absolute -inset-8 rounded-full bg-crimson/20 blur-2xl"
        />

        {/* Cartão da logo (alterna automaticamente entre marca e tema claro/escuro) */}
        <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl border border-subtle bg-surface shadow-2xl sm:h-24 sm:w-24 sm:rounded-3xl">
          <span className="brand-wow-only flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/wow-logo.png"
              alt="WOW Systems"
              className="block h-12 w-12 object-contain dark:hidden sm:h-14 sm:w-14"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/wow-logo-dark.png"
              alt="WOW Systems"
              className="hidden h-12 w-12 object-contain dark:block sm:h-14 sm:w-14"
            />
          </span>
          <span className="brand-vendra-only flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/vendra-logo.svg"
              alt="Vendra"
              className="block h-12 w-12 object-contain dark:hidden sm:h-14 sm:w-14"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/vendra-logo-dark.svg"
              alt="Vendra"
              className="hidden h-12 w-12 object-contain dark:block sm:h-14 sm:w-14"
            />
          </span>
        </div>

        {/* Nome e subtítulo */}
        <div className="relative mt-5 text-center">
          <div className="brand-wow-only font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            WOW <span className="text-crimson">Systems</span>
          </div>
          <div className="brand-vendra-only font-display text-2xl font-bold tracking-[0.16em] text-ink sm:text-3xl">
            VENDRA
          </div>
          <p className="mt-1 font-mono text-[11px] font-medium tracking-[0.22em] text-ink-muted uppercase">
            Prospecção &amp; Vendas
          </p>
        </div>

        {/* Barra de progresso animada */}
        <div className="relative mt-7 h-1 w-44 overflow-hidden rounded-full bg-elevated sm:w-52">
          <div className="wow-splash-bar-fill h-full w-1/2 rounded-full bg-crimson" />
        </div>

        <p className="relative mt-3 text-xs text-ink-secondary">
          Iniciando aplicativo…
        </p>
      </div>
    </div>
  );
}
