"use client";

import React from "react";
import {
  Briefcase,
  DollarSign,
  Globe2,
  LayoutTemplate,
  Sparkles,
} from "lucide-react";
import { APPS_ENABLED } from "@/lib/constants";
import type { NavSection } from "@/types/crm";

type MobileFloatingDockProps = {
  activeNav: NavSection;
  myActiveCount: number;
  onSelect: (nav: NavSection) => void;
};

type WowNativeBridge = {
  platform?: "desktop" | "android" | "ios";
  version?: string;
  haptic?: () => void;
};

function triggerNativeHaptic(): void {
  if (!APPS_ENABLED || typeof window === "undefined") return;
  const bridge = (window as Window & { wowNative?: WowNativeBridge }).wowNative;
  try {
    bridge?.haptic?.();
  } catch {
    // ignora se indisponível
  }
}

export function MobileFloatingDock({
  activeNav,
  myActiveCount,
  onSelect,
}: MobileFloatingDockProps) {
  const isProspeccaoActive = activeNav === "regional" || activeNav === "free";

  const handleTap = (target: NavSection) => {
    triggerNativeHaptic();
    onSelect(target);
  };

  return (
    <nav
      aria-label="Navegação rápida do aplicativo"
      style={{ bottom: "max(12px, calc(env(safe-area-inset-bottom, 0px) + 6px))" }}
      className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-3 lg:hidden"
    >
      <div className="wow-dock pointer-events-auto grid w-full max-w-md grid-cols-5 items-center gap-1 rounded-[24px] px-2 py-1.5">
        {/* 1. Prospecção */}
        <button
          type="button"
          onClick={() => handleTap("regional")}
          aria-current={isProspeccaoActive ? "page" : undefined}
          className={`relative flex h-13 flex-col items-center justify-center gap-1 rounded-[18px] px-1 transition-[transform,background-color,border-color,color] duration-150 active:scale-95 ${
            isProspeccaoActive
              ? "wow-dock-active text-ink"
              : "border border-transparent text-ink-muted hover:text-ink-secondary"
          }`}
        >
          {isProspeccaoActive && (
            <span
              aria-hidden="true"
              className="absolute top-0 left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-crimson"
            />
          )}
          <Globe2
            className={`h-[18px] w-[18px] shrink-0 ${
              isProspeccaoActive ? "text-crimson" : ""
            }`}
          />
          <span
            className={`truncate text-[10px] leading-none ${
              isProspeccaoActive ? "font-semibold text-ink" : "font-medium"
            }`}
          >
            Prospecção
          </span>
        </button>

        {/* 2. Meus Leads */}
        <button
          type="button"
          onClick={() => handleTap("mine")}
          aria-current={activeNav === "mine" ? "page" : undefined}
          className={`relative flex h-13 flex-col items-center justify-center gap-1 rounded-[18px] px-1 transition-[transform,background-color,border-color,color] duration-150 active:scale-95 ${
            activeNav === "mine"
              ? "wow-dock-active text-ink"
              : "border border-transparent text-ink-muted hover:text-ink-secondary"
          }`}
        >
          {activeNav === "mine" && (
            <span
              aria-hidden="true"
              className="absolute top-0 left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-crimson"
            />
          )}
          <span className="relative flex items-center justify-center">
            <Briefcase
              className={`h-[18px] w-[18px] shrink-0 ${
                activeNav === "mine" ? "text-crimson" : ""
              }`}
            />
            {myActiveCount > 0 && (
              <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-crimson px-1 font-mono text-[9px] font-bold leading-none text-on-accent tabular-nums">
                {myActiveCount > 99 ? "99+" : myActiveCount}
              </span>
            )}
          </span>
          <span
            className={`truncate text-[10px] leading-none ${
              activeNav === "mine" ? "font-semibold text-ink" : "font-medium"
            }`}
          >
            Meus Leads
          </span>
        </button>

        {/* 3. Medalhão Central: IA */}
        <button
          type="button"
          onClick={() => handleTap("ai")}
          aria-label="Central IA"
          aria-current={activeNav === "ai" ? "page" : undefined}
          className="group flex h-13 flex-col items-center justify-center gap-0.5 rounded-[18px] transition-[transform] duration-150 active:scale-95"
        >
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-[background-color,border-color,color] duration-150 ${
              activeNav === "ai"
                ? "border-crimson bg-crimson text-on-accent shadow-xs"
                : "border-strong bg-elevated text-crimson group-hover:border-crimson/60"
            }`}
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <span
            className={`text-[10px] leading-none ${
              activeNav === "ai" ? "font-semibold text-ink" : "font-medium text-ink-muted"
            }`}
          >
            IA
          </span>
        </button>

        {/* 4. Operações */}
        <button
          type="button"
          onClick={() => handleTap("operations")}
          aria-current={activeNav === "operations" ? "page" : undefined}
          className={`relative flex h-13 flex-col items-center justify-center gap-1 rounded-[18px] px-1 transition-[transform,background-color,border-color,color] duration-150 active:scale-95 ${
            activeNav === "operations"
              ? "wow-dock-active text-ink"
              : "border border-transparent text-ink-muted hover:text-ink-secondary"
          }`}
        >
          {activeNav === "operations" && (
            <span
              aria-hidden="true"
              className="absolute top-0 left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-crimson"
            />
          )}
          <LayoutTemplate
            className={`h-[18px] w-[18px] shrink-0 ${
              activeNav === "operations" ? "text-crimson" : ""
            }`}
          />
          <span
            className={`truncate text-[10px] leading-none ${
              activeNav === "operations" ? "font-semibold text-ink" : "font-medium"
            }`}
          >
            Operações
          </span>
        </button>

        {/* 5. Faturamento */}
        <button
          type="button"
          onClick={() => handleTap("billing")}
          aria-current={activeNav === "billing" ? "page" : undefined}
          className={`relative flex h-13 flex-col items-center justify-center gap-1 rounded-[18px] px-1 transition-[transform,background-color,border-color,color] duration-150 active:scale-95 ${
            activeNav === "billing"
              ? "wow-dock-active text-ink"
              : "border border-transparent text-ink-muted hover:text-ink-secondary"
          }`}
        >
          {activeNav === "billing" && (
            <span
              aria-hidden="true"
              className="absolute top-0 left-1/2 h-[2px] w-5 -translate-x-1/2 rounded-full bg-crimson"
            />
          )}
          <DollarSign
            className={`h-[18px] w-[18px] shrink-0 ${
              activeNav === "billing" ? "text-crimson" : ""
            }`}
          />
          <span
            className={`truncate text-[10px] leading-none ${
              activeNav === "billing" ? "font-semibold text-ink" : "font-medium"
            }`}
          >
            Vendas
          </span>
        </button>
      </div>
    </nav>
  );
}
