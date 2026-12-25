"use client";

import React, { useEffect, useState } from "react";
import { MonitorDown, Share, Smartphone, X } from "lucide-react";
import { APPS_ENABLED } from "@/lib/constants";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type PlatformKind = "ios" | "android" | "mac" | "windows" | "linux";

let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;
const INSTALL_EVENT_NAME = "wow-pwa-installable";

function detectPlatform(): PlatformKind {
  if (typeof navigator === "undefined") return "windows";
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Macintosh|Mac OS X/i.test(ua)) return "mac";
  if (/Linux/i.test(ua)) return "linux";
  return "windows";
}

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (!APPS_ENABLED) {
      // Modo somente Web: desregistra Service Workers antigos de PWA para evitar cache/instalação residual
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => {});
      }
      return;
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // registro silencioso
      });
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPromptGlobal = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event(INSTALL_EVENT_NAME));
    };

    const onAppInstalled = () => {
      deferredPromptGlobal = null;
      window.dispatchEvent(new Event(INSTALL_EVENT_NAME));
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  return null;
}

export function InstallAppButton() {
  const [isStandalone, setIsStandalone] = useState(true);
  const [platform, setPlatform] = useState<PlatformKind>("windows");
  const [canNativePrompt, setCanNativePrompt] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("wowInstalled" in window || navigator.userAgent.includes("WOWSystems/")) {
      setIsStandalone(true);
      return;
    }

    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setIsStandalone(standalone);
    setPlatform(detectPlatform());
    setCanNativePrompt(Boolean(deferredPromptGlobal));

    const syncPrompt = () => {
      setCanNativePrompt(Boolean(deferredPromptGlobal));
      const nowStandalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
      setIsStandalone(nowStandalone);
    };

    window.addEventListener(INSTALL_EVENT_NAME, syncPrompt);
    return () => window.removeEventListener(INSTALL_EVENT_NAME, syncPrompt);
  }, []);

  // Oculta quando os aplicativos estão desativados (modo somente Web) ou já instalados
  if (!APPS_ENABLED || isStandalone) {
    return null;
  }

  const isMobile = platform === "ios" || platform === "android";

  const handleInstall = async () => {
    if (deferredPromptGlobal) {
      await deferredPromptGlobal.prompt();
      await deferredPromptGlobal.userChoice;
      deferredPromptGlobal = null;
      setCanNativePrompt(false);
      return;
    }
    setShowGuide(true);
  };

  const buttonLabel = canNativePrompt
    ? isMobile
      ? "Instalar aplicativo"
      : "Instalar app no computador"
    : isMobile
      ? "Instalar no celular"
      : "Instalar app (PC / Mac / Linux)";

  return (
    <>
      <button
        type="button"
        onClick={() => void handleInstall()}
        className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-crimson/35 bg-crimson/12 px-3 text-xs font-semibold text-crimson transition-colors hover:bg-crimson hover:text-on-accent"
      >
        {isMobile ? (
          <Smartphone className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <MonitorDown className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="truncate">{buttonLabel}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="wow-panel w-full max-w-sm rounded-2xl border border-subtle bg-surface p-5 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-ink">
                {platform === "ios"
                  ? "Instalar no iPhone"
                  : platform === "android"
                    ? "Instalar no Android"
                    : platform === "mac"
                      ? "Instalar no Mac"
                      : platform === "linux"
                        ? "Instalar no Linux"
                        : "Instalar no Windows"}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar instruções"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {platform === "ios" ? (
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-ink-secondary">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crimson/15 font-mono text-[11px] font-bold text-crimson">
                    1
                  </span>
                  <span>
                    No Safari, toque em{" "}
                    <strong className="inline-flex items-center gap-1 text-ink">
                      <Share className="h-3.5 w-3.5 text-crimson" /> Compartilhar
                    </strong>{" "}
                    na barra inferior.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crimson/15 font-mono text-[11px] font-bold text-crimson">
                    2
                  </span>
                  <span>
                    Toque em <strong className="text-ink">Adicionar à Tela de Início</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crimson/15 font-mono text-[11px] font-bold text-crimson">
                    3
                  </span>
                  <span>
                    Toque em <strong className="text-ink">Adicionar</strong> para abrir como app nativo em tela cheia.
                  </span>
                </li>
              </ol>
            ) : platform === "android" ? (
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-ink-secondary">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crimson/15 font-mono text-[11px] font-bold text-crimson">
                    1
                  </span>
                  <span>
                    Abra o menu do navegador (<strong className="text-ink">⋮</strong> no Chrome ou Brave).
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crimson/15 font-mono text-[11px] font-bold text-crimson">
                    2
                  </span>
                  <span>
                    Toque em <strong className="text-ink">Instalar aplicativo</strong> ou{" "}
                    <strong className="text-ink">Adicionar à tela inicial</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-ink-secondary">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crimson/15 font-mono text-[11px] font-bold text-crimson">
                    1
                  </span>
                  <span>
                    No <strong className="text-ink">Chrome, Edge ou Brave</strong>, clique no ícone de{" "}
                    <strong className="text-ink">Instalar (monitor com seta)</strong> no canto direito da barra de endereço.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-crimson/15 font-mono text-[11px] font-bold text-crimson">
                    2
                  </span>
                  <span>
                    {platform === "mac"
                      ? "No Safari do Mac, vá em Arquivo → Adicionar ao Dock."
                      : "Confirme em Instalar para criar o atalho de aplicativo no menu Iniciar / área de trabalho."}
                  </span>
                </li>
              </ol>
            )}
          </div>
        </div>
      )}
    </>
  );
}
