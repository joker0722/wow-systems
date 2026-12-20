"use client";

import React, { useEffect, useState } from "react";
import { startRegistration } from "@simplewebauthn/browser";
import type { PublicKeyCredentialCreationOptionsJSON } from "@simplewebauthn/browser";
import {
  CheckCircle2,
  Clock,
  Fingerprint,
  Lock,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from "lucide-react";
import {
  clearSavedDeviceHint,
  detectFriendlyDeviceLabel,
  formatWebAuthnError,
  saveDeviceHint,
} from "@/lib/device-auth-client";
import { useModalBehavior } from "@/lib/client-utils";
import type { SavedDeviceHint } from "@/lib/device-auth-client";
import type { CurrentUser, DeviceCredentialItem } from "@/types/crm";

type DeviceSecurityModalProps = {
  open: boolean;
  user: CurrentUser;
  platformSupported: boolean;
  devices: DeviceCredentialItem[];
  savedDevice: SavedDeviceHint | null;
  loadingDevices: boolean;
  onClose: () => void;
  onRefreshDevices: () => Promise<void>;
  onSavedDeviceChange: (hint: SavedDeviceHint | null) => void;
  onLockNow: () => void;
  onNotify: (msg: string, tone?: "success" | "error") => void;
};

export function DeviceSecurityModal({
  open,
  user,
  platformSupported,
  devices,
  savedDevice,
  loadingDevices,
  onClose,
  onRefreshDevices,
  onSavedDeviceChange,
  onLockNow,
  onNotify,
}: DeviceSecurityModalProps) {
  const [deviceLabel, setDeviceLabel] = useState("");
  const [registering, setRegistering] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [revokingSessions, setRevokingSessions] = useState(false);

  useModalBehavior(open, onClose);

  useEffect(() => {
    if (open) {
      setDeviceLabel(detectFriendlyDeviceLabel());
    }
  }, [open]);

  if (!open) return null;

  const currentDeviceRecord =
    savedDevice && savedDevice.userId === user.id
      ? devices.find((d) => d.credentialId === savedDevice.credentialId) ?? null
      : null;

  const handleRegisterCurrentDevice = async () => {
    if (registering || !platformSupported) return;
    setRegistering(true);
    try {
      const optRes = await fetch("/api/auth/webauthn/register/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const optData = (await optRes.json()) as {
        options?: PublicKeyCredentialCreationOptionsJSON;
        challengeId?: string;
        suggestedDeviceName?: string;
        error?: string;
      };

      if (!optRes.ok || !optData.options || !optData.challengeId) {
        onNotify(
          optData.error || "Não foi possível preparar o cadastro deste aparelho.",
          "error"
        );
        return;
      }

      const attestation = await startRegistration({ optionsJSON: optData.options });

      const verifyRes = await fetch("/api/auth/webauthn/register/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: optData.challengeId,
          deviceName: deviceLabel.trim() || optData.suggestedDeviceName || detectFriendlyDeviceLabel(),
          response: attestation,
        }),
      });

      const verifyData = (await verifyRes.json()) as {
        error?: string;
        savedDeviceHint?: SavedDeviceHint;
      };

      if (!verifyRes.ok || !verifyData.savedDeviceHint) {
        onNotify(
          verifyData.error || "Não foi possível salvar o desbloqueio neste aparelho.",
          "error"
        );
        return;
      }

      saveDeviceHint(verifyData.savedDeviceHint);
      onSavedDeviceChange(verifyData.savedDeviceHint);
      await onRefreshDevices();
      onNotify("Desbloqueio do dispositivo ativado com sucesso!");
    } catch (err) {
      onNotify(formatWebAuthnError(err), "error");
    } finally {
      setRegistering(false);
    }
  };

  const handleRemoveDevice = async (device: DeviceCredentialItem) => {
    setRemovingId(device.id);
    try {
      const res = await fetch(`/api/auth/webauthn/devices/${device.id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível remover este dispositivo.", "error");
        return;
      }

      if (savedDevice?.credentialId === device.credentialId) {
        clearSavedDeviceHint();
        onSavedDeviceChange(null);
      }

      await onRefreshDevices();
      onNotify(`Dispositivo "${device.deviceName}" removido.`);
    } catch {
      onNotify("Erro de conexão ao remover dispositivo.", "error");
    } finally {
      setRemovingId(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setRevokingSessions(true);
    try {
      const res = await fetch("/api/auth/sessions/revoke", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keepCurrent: true }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onNotify(data.error || "Não foi possível desconectar outras sessões.", "error");
        return;
      }
      onNotify("Todas as outras sessões foram desconectadas imediatamente.");
    } catch {
      onNotify("Erro de conexão ao encerrar sessões.", "error");
    } finally {
      setRevokingSessions(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-security-title"
      onClick={onClose}
    >
      <div
        className="wow-panel flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-subtle bg-surface"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-subtle px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-crimson/15 text-crimson">
              <Fingerprint className="h-5 w-5" />
            </span>
            <div>
              <h2 id="device-security-title" className="font-display text-base font-bold text-ink">
                Login salvo &amp; Desbloqueio do dispositivo
              </h2>
              <p className="text-xs text-ink-secondary">
                Biometria, Face ID ou senha de bloqueio do celular/computador.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-hover hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Status deste aparelho */}
          <div className="rounded-xl border border-subtle bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-crimson" />
                <span className="text-xs font-semibold text-ink">Este dispositivo</span>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  currentDeviceRecord
                    ? "bg-emerald-brand/15 text-emerald-brand"
                    : "bg-elevated text-ink-muted"
                }`}
              >
                {currentDeviceRecord ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Ativo
                  </>
                ) : (
                  "Não ativado"
                )}
              </span>
            </div>

            {currentDeviceRecord ? (
              <div className="mt-3 space-y-3">
                <p className="text-xs leading-relaxed text-ink-secondary">
                  Salvo como <strong className="text-ink">{currentDeviceRecord.deviceName}</strong>.
                  Você pode desbloquear o CRM na tela de login, pelo botão de bloqueio manual ou após{" "}
                  <strong className="text-ink">15 minutos</strong> de inatividade.
                </p>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLockNow();
                    }}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-crimson px-3 text-xs font-semibold text-ink hover:bg-crimson-hover"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Bloquear tela agora
                  </button>
                  <button
                    type="button"
                    disabled={removingId === currentDeviceRecord.id}
                    onClick={() => void handleRemoveDevice(currentDeviceRecord)}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-3 text-xs font-medium text-danger-brand hover:bg-danger-brand/20 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Desativar aqui
                  </button>
                </div>
              </div>
            ) : platformSupported ? (
              <div className="mt-3 space-y-3">
                <div>
                  <label
                    htmlFor="device-friendly-name"
                    className="mb-1 block text-[11px] font-medium text-ink-secondary"
                  >
                    Nome deste aparelho (ex: iPhone do Pedro, Celular Comercial)
                  </label>
                  <input
                    id="device-friendly-name"
                    type="text"
                    maxLength={80}
                    value={deviceLabel}
                    onChange={(e) => setDeviceLabel(e.target.value)}
                    placeholder="Ex: iPhone (Safari)"
                    className="h-10 w-full rounded-lg border border-subtle bg-surface px-3 text-base text-ink focus:border-crimson sm:text-xs"
                  />
                </div>

                <button
                  type="button"
                  disabled={registering}
                  onClick={() => void handleRegisterCurrentDevice()}
                  className="wow-cta flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-crimson px-4 text-xs font-semibold text-ink hover:bg-crimson-hover disabled:opacity-50"
                >
                  <Fingerprint className="h-4 w-4" />
                  {registering
                    ? "Confirme no seu dispositivo…"
                    : "Ativar desbloqueio (Biometria / Face ID / Senha)"}
                </button>
              </div>
            ) : (
              <p className="mt-2.5 text-xs leading-relaxed text-ink-muted">
                Este navegador ou aparelho não possui autenticador biométrico/bloqueio nativo compatível com WebAuthn. Use Safari no iPhone/iPad, Chrome no Android ou Windows Hello / Touch ID.
              </p>
            )}
          </div>

          {/* Como funciona */}
          <div className="grid grid-cols-1 gap-2 text-xs text-ink-secondary sm:grid-cols-3">
            <div className="rounded-xl border border-subtle bg-canvas p-3">
              <Fingerprint className="h-4 w-4 text-crimson" />
              <div className="mt-1.5 font-semibold text-ink">1 toque no login</div>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Usa a digital, Face ID ou a senha de tela do próprio aparelho.
              </p>
            </div>
            <div className="rounded-xl border border-subtle bg-canvas p-3">
              <Clock className="h-4 w-4 text-crimson" />
              <div className="mt-1.5 font-semibold text-ink">Trava após 15 min</div>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Não interrompe quando você sai rápido para o WhatsApp e volta.
              </p>
            </div>
            <div className="rounded-xl border border-subtle bg-canvas p-3">
              <ShieldCheck className="h-4 w-4 text-emerald-brand" />
              <div className="mt-1.5 font-semibold text-ink">PIN sempre reserva</div>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                Revogado automaticamente se o Admin desativar a conta ou trocar o PIN.
              </p>
            </div>
          </div>

          {/* Lista de dispositivos da conta */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-ink">
                Aparelhos salvos na sua conta ({devices.length})
              </h3>
            </div>

            {loadingDevices ? (
              <div className="rounded-xl border border-subtle bg-canvas p-4 text-center text-xs text-ink-muted">
                Carregando dispositivos…
              </div>
            ) : devices.length === 0 ? (
              <div className="rounded-xl border border-subtle bg-canvas p-4 text-center text-xs text-ink-muted">
                Nenhum dispositivo salvo ainda. Ative acima para entrar sem redigitar o PIN.
              </div>
            ) : (
              <div className="divide-y divide-subtle overflow-hidden rounded-xl border border-subtle bg-canvas">
                {devices.map((d) => {
                  const isThisDevice = savedDevice?.credentialId === d.credentialId;
                  return (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-xs font-semibold text-ink">
                            {d.deviceName}
                          </span>
                          {isThisDevice && (
                            <span className="rounded bg-emerald-brand/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-brand">
                              Este aparelho
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          Salvo em {new Date(d.createdAt).toLocaleDateString("pt-BR")}
                          {d.lastUsedAt
                            ? ` · Último uso: ${new Date(d.lastUsedAt).toLocaleString("pt-BR", {
                                day: "2-digit",
                                month: "2-digit",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`
                            : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={removingId === d.id}
                        onClick={() => void handleRemoveDevice(d)}
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-danger-brand/35 bg-danger-brand/10 px-2.5 text-xs font-medium text-danger-brand hover:bg-danger-brand/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remover
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-subtle bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-ink">
                  Sessões ativas em outros navegadores
                </h3>
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  Invalida imediatamente qualquer cookie de sessão antigo mantendo apenas este aparelho conectado.
                </p>
              </div>
              <button
                type="button"
                disabled={revokingSessions}
                onClick={() => void handleRevokeOtherSessions()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-danger-brand/40 bg-danger-brand/10 px-3 text-xs font-semibold text-danger-brand transition-colors hover:bg-danger-brand/20 disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {revokingSessions ? "Encerrando…" : "Desconectar outros aparelhos"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
