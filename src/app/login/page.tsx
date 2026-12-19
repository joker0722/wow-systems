"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { applyBrandToDocument } from "@/lib/brand";
import type { BrandKey } from "@/lib/brand";
import { formatCountdown } from "@/lib/constants";
import type { RateLimitInfo } from "@/types/crm";

export default function LoginPage() {
  const router = useRouter();
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [rateLimit, setRateLimit] = useState<RateLimitInfo | null>(null);
  const [countdown, setCountdown] = useState(0);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    let active = true;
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
    if (!rateLimit?.blocked) {
      inputRefs.current[0]?.focus();
    }
  }, [rateLimit?.blocked]);

  const isBlocked = Boolean(rateLimit?.blocked && countdown > 0);

  const submitPin = useCallback(
    async (pinValue: string) => {
      if (loading || isBlocked || pinValue.length !== 6) return;
      setLoading(true);
      setErrorMsg(null);

      try {
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ pin: pinValue }),
        });

        const data = (await res.json()) as {
          error?: string;
          rateLimit?: RateLimitInfo;
          user?: { activeBrand?: BrandKey };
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
    [isBlocked, loading, router]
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

  return (
    <main className="wow-grid-bg pt-safe-header flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-[440px]">
        <div className="mb-7 flex items-center justify-between gap-3">
          <BrandLogo />
          <ThemeToggle variant="pill" />
        </div>

        <section
          aria-label="Autenticação por PIN"
          className="wow-panel relative overflow-hidden rounded-2xl border border-subtle bg-surface p-6 sm:p-8"
        >
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-[2px] bg-crimson"
          />
          <div className="mb-6">
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
              Acesso ao painel
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
              Informe seu PIN individual de 6 dígitos para abrir sua sessão.
            </p>
          </div>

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
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPin(digits.join(""));
              }}
              className="space-y-5"
            >
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label htmlFor="pin-digit-0" className="text-xs font-medium text-ink-secondary">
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
                className="wow-cta flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-sm font-semibold text-ink transition-colors hover:bg-crimson-hover active:translate-y-px disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>{loading ? "Validando acesso…" : "Acessar CRM"}</span>
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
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
