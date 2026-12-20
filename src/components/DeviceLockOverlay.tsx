"use client";

import React, { useState } from "react";
import { startAuthentication } from "@simplewebauthn/browser";
import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import {
  AlertTriangle,
  Fingerprint,
  KeyRound,
  Lock,
  LogOut,
  Smartphone,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  clearSavedDeviceHint,
  formatWebAuthnError,
  touchLastActivity,
  writeAppLockedState,
} from "@/lib/device-auth-client";
import type { SavedDeviceHint } from "@/lib/device-auth-client";
import type { CurrentUser } from "@/types/crm";

type DeviceLockOverlayProps = {
  reason: "manual" | "inactivity";
  user: CurrentUser;
  savedDevice: SavedDeviceHint | null;
  onUnlock: () => void;
  onRevokedOrLogout: () => Promise<void>;
};

export function DeviceLockOverlay({
  reason,
  user,
  savedDevice,
  onUnlock,
  onRevokedOrLogout,
}: DeviceLockOverlayProps) {
  const [busy, setBusy] = useState(false);
  const [showPinFallback, setShowPinFallback] = useState(!savedDevice);
  const [pinInput, setPinInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleBiometricUnlock = async () => {
    if (busy || !savedDevice) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const optRes = await fetch("/api/auth/webauthn/login/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credentialId: savedDevice.credentialId }),
      });

      const optData = (await optRes.json()) as {
        options?: PublicKeyCredentialRequestOptionsJSON;
        challengeId?: string;
        revoked?: boolean;
        error?: string;
      };

      if (!optRes.ok || !optData.options || !optData.challengeId) {
        if (optData.revoked || optRes.status === 410) {
          clearSavedDeviceHint();
          await onRevokedOrLogout();
          return;
        }
        setErrorMsg(optData.error || "Não foi possível iniciar o desbloqueio.");
        return;
      }

      const assertion = await startAuthentication({ optionsJSON: optData.options });

      const verifyRes = await fetch("/api/auth/webauthn/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: optData.challengeId,
          response: assertion,
        }),
      });

      const verifyData = (await verifyRes.json()) as {
        error?: string;
        revoked?: boolean;
        user?: { id: string };
      };

      if (!verifyRes.ok || !verifyData.user) {
        if (verifyData.revoked || verifyRes.status === 410) {
          clearSavedDeviceHint();
          await onRevokedOrLogout();
          return;
        }
        setErrorMsg(verifyData.error || "Falha ao validar o desbloqueio.");
        return;
      }

      writeAppLockedState(null);
      touchLastActivity();
      onUnlock();
    } catch (err) {
      setErrorMsg(formatWebAuthnError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || pinInput.length !== 6) return;
    setBusy(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = (await res.json()) as {
        error?: string;
        user?: { id: string };
      };

      if (!res.ok || !data.user) {
        setErrorMsg(data.error || "PIN incorreto.");
        setPinInput("");
        return;
      }

      writeAppLockedState(null);
      touchLastActivity();
      if (data.user.id !== user.id) {
        clearSavedDeviceHint();
        try {
          window.sessionStorage.clear();
        } catch {
          // ignora
        }
        window.location.reload();
        return;
      }
      onUnlock();
    } catch {
      setErrorMsg("Erro de conexão ao validar o PIN.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tela bloqueada"
      className="wow-grid-bg pt-safe-header pb-safe fixed inset-0 z-[70] flex flex-col items-center justify-center bg-canvas/98 px-4 backdrop-blur-xl"
    >
      <div className="w-full max-w-[420px]">
        <div className="mb-6 flex justify-center">
          <BrandLogo brand={user.activeBrand} />
        </div>

        <section className="wow-panel relative overflow-hidden rounded-2xl border border-subtle bg-surface p-6 sm:p-7">
          <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[2px] bg-crimson" />

          <div className="flex flex-col items-center text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-crimson/30 bg-crimson/15 text-crimson">
              <Lock className="h-5 w-5" />
            </span>

            <h2 className="mt-4 font-display text-xl font-bold tracking-tight text-ink">
              {reason === "inactivity" ? "Sessão bloqueada por inatividade" : "Painel bloqueado"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              {reason === "inactivity"
                ? "Ficou mais de 15 minutos sem atividade. Desbloqueie para continuar de onde parou."
                : "Confirme sua identidade no aparelho para voltar ao atendimento."}
            </p>
          </div>

          <div className="mt-5 flex items-center gap-3 rounded-xl border border-subtle bg-canvas px-3.5 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-crimson/15 font-display text-sm font-bold text-crimson">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-ink">{user.name}</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink-muted">
                <Smartphone className="h-3 w-3 shrink-0 text-emerald-brand" />
                <span className="truncate">{savedDevice?.deviceName || "Sessão protegida"}</span>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-danger-brand/35 bg-danger-brand/10 px-3.5 py-2.5 text-xs text-danger-brand"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!showPinFallback && savedDevice ? (
            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleBiometricUnlock()}
                className="wow-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-sm font-semibold text-ink transition-colors hover:bg-crimson-hover disabled:opacity-50"
              >
                <Fingerprint className="h-5 w-5" />
                {busy ? "Aguardando desbloqueio…" : "Desbloquear com Biometria / Senha"}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setErrorMsg(null);
                    setShowPinFallback(true);
                  }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-canvas px-3 text-xs font-medium text-ink hover:border-strong hover:bg-hover"
                >
                  <KeyRound className="h-3.5 w-3.5 text-crimson" />
                  Usar PIN
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void onRevokedOrLogout()}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary hover:border-danger-brand/40 hover:text-danger-brand"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sair
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handlePinUnlock} className="mt-5 space-y-3">
              <div>
                <label
                  htmlFor="unlock-pin-input"
                  className="mb-1.5 block text-xs font-medium text-ink-secondary"
                >
                  Digite seu PIN de 6 dígitos
                </label>
                <input
                  id="unlock-pin-input"
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={6}
                  autoFocus
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••••"
                  className="h-12 w-full rounded-xl border border-subtle bg-canvas px-4 text-center font-mono text-xl tracking-[0.4em] text-ink focus:border-crimson"
                />
              </div>

              <button
                type="submit"
                disabled={busy || pinInput.length !== 6}
                className="wow-cta flex h-11 w-full items-center justify-center rounded-xl bg-crimson px-4 text-xs font-semibold text-ink hover:bg-crimson-hover disabled:opacity-45"
              >
                {busy ? "Validando…" : "Desbloquear com PIN"}
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setErrorMsg(null);
                  setPinInput("");
                  setShowPinFallback(false);
                }}
                className="flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-subtle bg-canvas text-xs font-medium text-ink-secondary hover:text-ink"
              >
                <Fingerprint className="h-3.5 w-3.5 text-crimson" />
                Voltar para Biometria / Senha do aparelho
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
