"use client";

import React, { useEffect, useState } from "react";
import { APPS_ENABLED } from "@/lib/constants";

type DesktopStatusBarProps = {
  brandName: string;
  lastSyncedAt: Date | null;
  leadsCount: number;
  canLock: boolean;
  onOpenCommandPalette: () => void;
};

type WowNativeInfo = {
  platform?: "desktop" | "android" | "ios";
  version?: string;
};

export function DesktopStatusBar({
  brandName,
  lastSyncedAt,
  leadsCount,
  canLock,
  onOpenCommandPalette,
}: DesktopStatusBarProps) {
  const [online, setOnline] = useState(true);
  const [nativeInfo, setNativeInfo] = useState<WowNativeInfo | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setOnline(navigator.onLine);

    if (APPS_ENABLED) {
      const w = window as Window & { wowNative?: WowNativeInfo; wowInstalled?: boolean };
      if (w.wowNative) {
        setNativeInfo(w.wowNative);
      } else if (w.wowInstalled) {
        setNativeInfo({ platform: "desktop", version: "1.1" });
      }
    }

    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const syncedLabel = lastSyncedAt
    ? `Sincronizado às ${lastSyncedAt.toLocaleTimeString("pt-BR", {
        hour: "2-digit",
        minute: "2-digit",
      })}`
    : "Sincronizado";

  const versionTag =
    nativeInfo?.platform === "desktop"
      ? `v${nativeInfo.version ?? "1.1"} Desktop`
      : `${brandName} Web`;

  return (
    <footer
      aria-label="Barra de status do aplicativo"
      className="wow-statusbar sticky bottom-0 z-20 hidden h-7 items-center justify-between border-t border-subtle px-5 text-[11px] text-ink-muted lg:flex"
    >
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
          <span
            aria-hidden="true"
            className={`h-1.5 w-1.5 rounded-full ${
              online ? "bg-emerald-brand" : "bg-amber-brand"
            }`}
          />
          {online ? "Conectado" : "Sem conexão"}
        </span>
        <span aria-hidden="true" className="text-strong">|</span>
        <span className="tabular-nums">{syncedLabel}</span>
        <span aria-hidden="true" className="text-strong">|</span>
        <span className="tabular-nums">{leadsCount} leads na vista</span>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-ink-muted transition-colors hover:bg-hover hover:text-ink"
        >
          <kbd className="font-mono text-[10px] text-ink-secondary">Ctrl+K</kbd>
          <span>Busca</span>
        </button>
        <span className="inline-flex items-center gap-1">
          <kbd className="font-mono text-[10px] text-ink-secondary">F5</kbd>
          <span>Atualizar</span>
        </span>
        {canLock && (
          <span className="inline-flex items-center gap-1">
            <kbd className="font-mono text-[10px] text-ink-secondary">Ctrl+L</kbd>
            <span>Bloquear</span>
          </span>
        )}
      </div>

      <div className="font-mono text-[10px] text-ink-muted tabular-nums">
        {versionTag}
      </div>
    </footer>
  );
}
