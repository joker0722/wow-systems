"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { startAuthentication } from "@simplewebauthn/browser";
import type { PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import {
  AlertTriangle,
  ArrowRight,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  applyBrandToDocument,
  BRAND_KEYS,
  BRAND_META,
  normalizeBrandKey,
  readStoredBrand,
} from "@/lib/brand";
import type { BrandKey } from "@/lib/brand";
import { formatCountdown } from "@/lib/constants";
import {
  clearSavedDeviceHint,
  formatWebAuthnError,
  isPlatformBiometricSupported,
  readSavedDeviceHint,
  saveDeviceHint,
  touchLastActivity,
  writeAppLockedState,
} from "@/lib/device-auth-client";
import type { SavedDeviceHint } from "@/lib/device-auth-client";
import type { RateLimitInfo, UserRole } from "@/types/crm";

export default function LoginPage() {
  const router = useRouter();
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [deviceLoading, setDeviceLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [countdown, setCountdown] = useState(0);

  const [savedDevice, setSavedDevice] = useState<SavedDeviceHint | null>(null);
  const [platformBioSupported, setPlatformBioSupported] = useState(false);
  const [authMode, setAuthMode] = useState<"device" | "pin">("pin");
  const [loginBrand, setLoginBrand] = useState<BrandKey>("WOW");

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    let active = true;

    const hint = readSavedDeviceHint();
    if (hint) {
      setSavedDevice(hint);
    }

    // Resolve marca inicial do Login: query (?marca=vendra ou ?brand=vendra) > dispositivo salvo > preferência salva
    let resolvedBrand: BrandKey = readStoredBrand();
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("expired") === "1") {
        clearSavedDeviceHint();
        setSavedDevice(null);
        setAuthMode("pin");
        setErrorMsg("Sua sessão foi encerrada ou o usuário não está mais ativo. Faça login novamente.");
      }
      const queryBrand = params.get("marca") || params.get("brand");
      if (queryBrand) {
        resolvedBrand = normalizeBrandKey(queryBrand);
      } else if (hint?.activeBrand && params.get("expired") !== "1") {
        resolvedBrand = normalizeBrandKey(hint.activeBrand);
      }
    } catch {
      // ignora
    }
    setLoginBrand(resolvedBrand);
    applyBrandToDocument(resolvedBrand);

    void isPlatformBiometricSupported().then((supported) => {
      if (!active) return;
      setPlatformBioSupported(supported);
      if (supported && hint) {
        setAuthMode("device");
      }
    });

    fetch("/api/auth/status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { rateLimit?: RateLimitInfo } | null) => {
        if (!active || !data?.rateLimit) return;
        setRateLimit(data.rateLimit);
        if (data.rateLimit.blocked) {
          setCountdown(data.rateLimit.remainingSeconds);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setRateLimit((curr) =>
            curr ? { ...curr, blocked: false, remainingSeconds: 0, remainingAttempts: 10 } : curr
          );
          setErrorMsg(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    if (!rateLimit?.blocked && authMode === "pin") {
      inputRefs.current[0]?.focus();
    }
  }, [authMode, rateLimit?.blocked]);

  const isBlocked = Boolean(rateLimit?.blocked && countdown > 0);

  const handleDeviceUnlock = useCallback(async () => {
    if (deviceLoading || loading || isBlocked || !savedDevice) return;
    setDeviceLoading(true);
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
        rateLimit?: RateLimitInfo;
        error?: string;
      };

      if (!optRes.ok || !optData.options || !optData.challengeId) {
        if (optData.rateLimit) {
          setRateLimit(optData.rateLimit);
          if (optData.rateLimit.blocked) {
            setCountdown(optData.rateLimit.remainingSeconds);
          }
        }
        if (optData.revoked || optRes.status === 410) {
          clearSavedDeviceHint();
          setSavedDevice(null);
          setAuthMode("pin");
        }
        setErrorMsg(
          optData.error || "Não foi possível iniciar o desbloqueio neste dispositivo."
        );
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
        rateLimit?: RateLimitInfo;
        deviceName?: string;
        credentialId?: string;
        user?: {
          id: string;
          name: string;
          role: UserRole;
          activeBrand?: BrandKey;
        };
      };

      if (!verifyRes.ok || !verifyData.user) {
        if (verifyData.rateLimit) {
          setRateLimit(verifyData.rateLimit);
          if (verifyData.rateLimit.blocked) {
            setCountdown(verifyData.rateLimit.remainingSeconds);
          }
        }
        if (verifyData.revoked || verifyRes.status === 410) {
          clearSavedDeviceHint();
          setSavedDevice(null);
          setAuthMode("pin");
        }
        setErrorMsg(verifyData.error || "Falha ao validar o desbloqueio do dispositivo.");
        return;
      }

      const activeBrand: BrandKey = verifyData.user.activeBrand ?? "WOW";
      saveDeviceHint({
        ...savedDevice,
        userId: verifyData.user.id,
        userName: verifyData.user.name,
        role: verifyData.user.role,
        activeBrand,
        deviceName: verifyData.deviceName || savedDevice.deviceName,
        credentialId: verifyData.credentialId || savedDevice.credentialId,
      });

      writeAppLockedState(null);
      touchLastActivity();
      applyBrandToDocument(activeBrand);

      router.replace("/");
      router.refresh();
    } catch (err) {
      setErrorMsg(formatWebAuthnError(err));
    } finally {
      setDeviceLoading(false);
    }
  }, [deviceLoading, isBlocked, loading, router, savedDevice]);

  const handleForgetDevice = () => {
    clearSavedDeviceHint();
    setSavedDevice(null);
    setErrorMsg(null);
    setAuthMode("pin");
  };

  const submitPin = useCallback(
    async (pinValue: string) => {
      if (loading || isBlocked || pinValue.length !== 6) return;
      setLoading(true);
      setErrorMsg(null);

      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: pinValue, preferredBrand: loginBrand }),
        });

        const data = (await res.json()) as {
          error?: string;
          rateLimit?: RateLimitInfo;
          user?: { id?: string; activeBrand?: BrandKey };
        };

        if (!res.ok) {
          if (data.rateLimit) {
            setRateLimit(data.rateLimit);
            if (data.rateLimit.blocked) {
              setCountdown(data.rateLimit.remainingSeconds);
            }
          }
          setErrorMsg(data.error || "PIN inválido.");
          setShakeKey((k) => k + 1);
          setDigits(["", "", "", "", "", ""]);
          setActiveIndex(0);
          setTimeout(() => {
            inputRefs.current[0]?.focus();
          }, 40);
          return;
        }

        writeAppLockedState(null);
        touchLastActivity();
        if (savedDevice && data.user?.id && savedDevice.userId !== data.user.id) {
          clearSavedDeviceHint();
          setSavedDevice(null);
        }
        if (data.user?.activeBrand) {
          applyBrandToDocument(data.user.activeBrand);
        }

        router.replace("/");
        router.refresh();
      } catch {
        setErrorMsg("Falha de conexão com o servidor. Tente novamente.");
        setShakeKey((k) => k + 1);
      } finally {
        setLoading(false);
      }
    },
    [isBlocked, loading, loginBrand, router, savedDevice]
  );

  const handleDigitChange = (index: number, rawValue: string) => {
    if (isBlocked || loading) return;
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const slice = cleaned.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      slice.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setDigits(next);
      setErrorMsg(null);
      const focusIdx = Math.min(slice.length, 5);
      setActiveIndex(focusIdx);
      inputRefs.current[focusIdx]?.focus();
      if (slice.length === 6) {
        void submitPin(next.join(""));
      }
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    setErrorMsg(null);

    if (index < 5) {
      setActiveIndex(index + 1);
      inputRefs.current[index + 1]?.focus();
    } else {
      const fullPin = next.join("");
      if (fullPin.length === 6) {
        void submitPin(fullPin);
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (isBlocked || loading) return;

    if (e.key === "Backspace") {
      if (digits[index]) {
        const next = [...digits];
        next[index] = "";
        setDigits(next);
      } else if (index > 0) {
        const next = [...digits];
        next[index - 1] = "";
        setDigits(next);
        setActiveIndex(index - 1);
        inputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === "ArrowLeft" && index > 0) {
      setActiveIndex(index - 1);
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      setActiveIndex(index + 1);
      inputRefs.current[index + 1]?.focus();
    } else if (e.key === "Enter") {
      const fullPin = digits.join("");
      if (fullPin.length === 6) {
        void submitPin(fullPin);
      }
    }
  };

  const filledCount = digits.filter(Boolean).length;
  const showDeviceMode = Boolean(savedDevice && platformBioSupported && authMode === "device");
  const isVendraLogin = loginBrand === "VENDRA";
  const loginBrandMeta = BRAND_META[loginBrand];

  const handleSelectLoginBrand = (nextBrand: BrandKey) => {
    setLoginBrand(nextBrand);
    applyBrandToDocument(nextBrand);
  };

  return (
    <main className="wow-grid-bg pt-safe-header flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-8 sm:py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-5 flex items-center justify-between gap-3">
          <BrandLogo brand={loginBrand} />
          <ThemeToggle variant="pill" />
        </div>

        {/* Seletor elegante de ambiente (WOW Systems ↔ Vendra) direto no Login */}
        <div
          role="group"
          aria-label="Escolher ambiente de acesso"
          className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl border border-subtle bg-surface/90 p-1.5"
        >
          {BRAND_KEYS.map((key) => {
            const active = loginBrand === key;
            const meta = BRAND_META[key];
            const isVendraItem = key === "VENDRA";
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectLoginBrand(key)}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold transition-all ${
                  active
                    ? "bg-crimson text-on-accent shadow-xs"
                    : "text-ink-secondary hover:bg-hover hover:text-ink"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md p-0.5 ${
                    active ? "bg-white/95" : "bg-elevated"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={isVendraItem ? "/brand/vendra-logo.svg" : "/brand/wow-logo.png"}
                    alt=""
                    className="h-full w-full object-contain"
                  />
                </span>
                <span className={isVendraItem ? "tracking-[0.1em]" : ""}>
                  {isVendraItem ? "VENDRA" : meta.name}
                </span>
              </button>
            );
          })}
        </div>

        <section
          aria-label={showDeviceMode ? "Desbloqueio do dispositivo" : "Autenticação por PIN"}
          className="wow-panel relative overflow-hidden rounded-2xl border border-subtle bg-surface p-5 sm:p-8"
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-crimson"
          />

          {isBlocked ? (
            <div
              role="alert"
              className="rounded-xl border border-danger-brand/40 bg-danger-brand/10 p-5 text-center"
            >
              <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-danger-brand/40 bg-danger-brand/15 text-danger-brand">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <h2 className="text-sm font-semibold text-ink">
                Acesso bloqueado temporariamente
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Limite de tentativas excedido neste IP (infração{" "}
                <span className="font-mono text-ink">{rateLimit?.strikeCount ?? 1}</span>).
                Liberação automática em:
              </p>
              <div className="mt-4 font-mono text-3xl font-semibold tracking-wider text-danger-brand tabular-nums">
                {formatCountdown(countdown)}
              </div>
              <p className="mt-3 text-xs text-ink-muted">
                Um administrador pode liberar seu IP imediatamente em Configurações.
              </p>
            </div>
          ) : showDeviceMode && savedDevice ? (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                  Desbloquear acesso
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  Use a biometria, Face ID ou a senha de desbloqueio deste aparelho.
                </p>
              </div>

              {/* Cartão do usuário salvo neste aparelho */}
              <div className="flex items-center gap-3.5 rounded-xl border border-subtle bg-canvas p-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-crimson/15 font-display text-lg font-bold text-crimson">
                  {savedDevice.userName.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-ink">
                    {savedDevice.userName}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                    <Smartphone className="h-3.5 w-3.5 shrink-0 text-emerald-brand" />
                    <span className="truncate">{savedDevice.deviceName}</span>
                  </div>
                </div>
                <span className="rounded-md bg-emerald-brand/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-brand">
                  Salvo
                </span>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-danger-brand/35 bg-danger-brand/10 px-3.5 py-2.5 text-xs text-danger-brand"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={deviceLoading}
                onClick={() => void handleDeviceUnlock()}
                className="wow-cta flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-crimson px-4 text-sm font-semibold text-ink transition-colors hover:bg-crimson-hover active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Fingerprint className="h-5 w-5" />
                <span>
                  {deviceLoading
                    ? "Aguardando desbloqueio…"
                    : "Desbloquear com Biometria / Senha"}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={deviceLoading}
                  onClick={() => {
                    setErrorMsg(null);
                    setAuthMode("pin");
                  }}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-strong hover:bg-hover"
                >
                  <KeyRound className="h-3.5 w-3.5 text-crimson" />
                  Entrar com PIN
                </button>
                <button
                  type="button"
                  disabled={deviceLoading}
                  onClick={handleForgetDevice}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-subtle bg-canvas px-3 text-xs font-medium text-ink-secondary transition-colors hover:border-danger-brand/40 hover:text-danger-brand"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Esquecer aparelho
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <span
                  className={`mb-2 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest ${
                    isVendraLogin
                      ? "border-strong bg-canvas text-ink"
                      : "border-crimson/30 bg-crimson/10 text-crimson"
                  }`}
                >
                  {isVendraLogin ? "Portal Vendra · P&B" : "Portal WOW Systems"}
                </span>
                <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
                  {isVendraLogin ? "Bem-vindo à Vendra" : "Acesso ao painel"}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                  {isVendraLogin
                    ? "Ambiente comercial Vendra. Informe seu PIN individual de 6 dígitos."
                    : "Informe seu PIN individual de 6 dígitos para abrir sua sessão."}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitPin(digits.join(""));
                }}
                className="space-y-5"
              >
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label
                      htmlFor="pin-digit-0"
                      className="text-xs font-medium text-ink-secondary"
                    >
                      PIN de acesso
                    </label>
                    <span className="font-mono text-xs text-ink-muted tabular-nums">
                      {filledCount}/6
                    </span>
                  </div>

                  <div
                    key={shakeKey}
                    className={`grid grid-cols-6 gap-2 sm:gap-2.5 ${
                      shakeKey > 0 ? "animate-pin-shake" : ""
                    }`}
                  >
                    {digits.map((digit, index) => (
                      <input
                        key={index}
                        id={`pin-digit-${index}`}
                        ref={(el) => {
                          inputRefs.current[index] = el;
                        }}
                        type="password"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={6}
                        autoComplete="one-time-code"
                        aria-label={`Dígito ${index + 1} do PIN`}
                        disabled={isBlocked || loading}
                        value={digit}
                        onFocus={() => setActiveIndex(index)}
                        onChange={(e) => handleDigitChange(index, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(index, e)}
                        className={`h-14 w-full rounded-xl border bg-canvas text-center font-mono text-xl font-semibold text-ink transition-colors ${
                          errorMsg
                            ? "border-danger-brand/80"
                            : activeIndex === index
                              ? "border-crimson"
                              : digit
                                ? "border-strong"
                                : "border-subtle hover:border-strong"
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="min-h-5" aria-live="polite">
                  {errorMsg && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-danger-brand/35 bg-danger-brand/10 px-3.5 py-2.5 text-xs text-danger-brand"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={loading || isBlocked || filledCount !== 6}
                  className="wow-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-sm font-semibold text-on-accent transition-colors hover:bg-crimson-hover active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <span>
                    {loading
                      ? "Validando acesso…"
                      : `Acessar ${loginBrandMeta.shortName}`}
                  </span>
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>

                {savedDevice && platformBioSupported && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      setAuthMode("device");
                    }}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-subtle bg-canvas px-4 text-xs font-medium text-ink transition-colors hover:border-strong hover:bg-hover"
                  >
                    <Fingerprint className="h-4 w-4 text-crimson" />
                    Voltar para desbloqueio de {savedDevice.userName}
                  </button>
                )}

                {!savedDevice && platformBioSupported && (
                  <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-ink-muted">
                    <Fingerprint className="h-3.5 w-3.5 shrink-0 text-crimson" />
                    Após entrar, ative o desbloqueio por biometria, Face ID ou senha do aparelho.
                  </p>
                )}
              </form>
            </>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-subtle pt-4 text-xs text-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              {isBlocked ? (
                <Lock className="h-3.5 w-3.5 text-danger-brand" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-brand" />
              )}
              Proteção por IP ativa
            </span>
            <span className="font-mono text-ink-secondary tabular-nums">
              {rateLimit ? `${rateLimit.remainingAttempts}/10` : "10/10"}
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
