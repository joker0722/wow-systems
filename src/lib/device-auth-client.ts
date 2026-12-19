import type { BrandKey, UserRole } from "@/types/crm";

export const SAVED_DEVICE_STORAGE_KEY = "crm_saved_device_v1";
export const APP_LOCKED_STORAGE_KEY = "crm_app_locked_v1";
export const LAST_ACTIVITY_STORAGE_KEY = "crm_last_activity_v1";
export const BIOMETRIC_PROMPT_DISMISSED_PREFIX = "crm_bio_prompt_dismissed_v1:";

// 15 minutos de inatividade (não interrompe idas rápidas ao WhatsApp)
export const INACTIVITY_LOCK_MS = 15 * 60 * 1000;

export type SavedDeviceHint = {
  credentialId: string;
  userId: string;
  userName: string;
  role: UserRole;
  activeBrand: BrandKey;
  deviceName: string;
  savedAt: string;
};

export function readSavedDeviceHint(): SavedDeviceHint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SAVED_DEVICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDeviceHint>;
    if (
      !parsed ||
      typeof parsed.credentialId !== "string" ||
      typeof parsed.userId !== "string" ||
      typeof parsed.userName !== "string"
    ) {
      return null;
    }
    return {
      credentialId: parsed.credentialId,
      userId: parsed.userId,
      userName: parsed.userName,
      role: parsed.role === "ADMIN" ? "ADMIN" : "VENDEDOR",
      activeBrand: parsed.activeBrand === "VENDRA" ? "VENDRA" : "WOW",
      deviceName:
        typeof parsed.deviceName === "string" && parsed.deviceName.trim()
          ? parsed.deviceName
          : "Este dispositivo",
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveDeviceHint(hint: SavedDeviceHint): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SAVED_DEVICE_STORAGE_KEY, JSON.stringify(hint));
  } catch {
    // ignora em contextos restritos
  }
}

export function updateSavedDeviceBrand(userId: string, activeBrand: BrandKey): void {
  const existing = readSavedDeviceHint();
  if (!existing || existing.userId !== userId) return;
  saveDeviceHint({ ...existing, activeBrand });
}

export function clearSavedDeviceHint(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SAVED_DEVICE_STORAGE_KEY);
    window.localStorage.removeItem(APP_LOCKED_STORAGE_KEY);
  } catch {
    // ignora
  }
}

export function readAppLockedState(): "manual" | "inactivity" | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(APP_LOCKED_STORAGE_KEY);
    if (val === "manual" || val === "inactivity") return val;
    return null;
  } catch {
    return null;
  }
}

export function writeAppLockedState(reason: "manual" | "inactivity" | null): void {
  if (typeof window === "undefined") return;
  try {
    if (reason) {
      window.localStorage.setItem(APP_LOCKED_STORAGE_KEY, reason);
    } else {
      window.localStorage.removeItem(APP_LOCKED_STORAGE_KEY);
    }
  } catch {
    // ignora
  }
}

export function touchLastActivity(nowMs: number = Date.now()): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(nowMs));
  } catch {
    // ignora
  }
}

export function readLastActivity(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function isBiometricPromptDismissed(userId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(`${BIOMETRIC_PROMPT_DISMISSED_PREFIX}${userId}`) === "1";
  } catch {
    return false;
  }
}

export function dismissBiometricPrompt(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${BIOMETRIC_PROMPT_DISMISSED_PREFIX}${userId}`, "1");
  } catch {
    // ignora
  }
}

export async function isPlatformBiometricSupported(): Promise<boolean> {
  if (typeof window === "undefined" || typeof window.PublicKeyCredential === "undefined") {
    return false;
  }
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== "function") {
      return false;
    }
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function detectFriendlyDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Este dispositivo";
  const ua = navigator.userAgent || "";
  let os = "Dispositivo";
  if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "Mac";
  else if (/Linux/i.test(ua)) os = "Linux";

  let browser = "";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/CriOS|Chrome/i.test(ua)) browser = "Chrome";
  else if (/FxiOS|Firefox/i.test(ua)) browser = "Firefox";
  else if (/Safari/i.test(ua)) browser = "Safari";

  return browser ? `${os} (${browser})` : os;
}

export function formatWebAuthnError(err: unknown): string {
  if (err && typeof err === "object") {
    const name = "name" in err ? String((err as { name?: unknown }).name) : "";
    const message = "message" in err ? String((err as { message?: unknown }).message) : "";
    if (name === "NotAllowedError") {
      return "Desbloqueio cancelado ou tempo esgotado. Tente novamente ou use seu PIN.";
    }
    if (name === "InvalidStateError") {
      return "Este aparelho já está cadastrado para sua conta.";
    }
    if (name === "NotSupportedError" || name === "SecurityError") {
      return "Este navegador não suporta desbloqueio nativo neste endereço.";
    }
    if (message) return message;
  }
  return "Não foi possível validar o desbloqueio do dispositivo.";
}
