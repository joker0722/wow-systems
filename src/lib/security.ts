import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import type { NextRequest } from "next/server";

const PIN_REGEX = /^\d{6}$/;
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

// Dummy hash pré-computado para mitigar timing attack quando PIN não existe
const DUMMY_BCRYPT_HASH =
  "$2b$10$CwTycUXWue0Thq9StjUM0uJ8hL8V9f1A3J5nK8J5q5mQ8K5xP9g2K";

function getPinPepper(): string {
  const configured = process.env.PIN_PEPPER?.trim() || process.env.AUTH_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("PIN_PEPPER ou AUTH_SECRET deve ser configurado em produção.");
  }
  return "wow-systems-fallback-pepper-change-in-prod";
}

export function timingSafeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isValidPinFormat(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

export function computePinLookup(pin: string): string {
  return crypto.createHmac("sha256", getPinPepper()).update(pin).digest("hex");
}

export async function hashPin(pin: string): Promise<{ pinHash: string; pinLookup: string }> {
  if (!isValidPinFormat(pin)) {
    throw new Error("PIN deve conter exatamente 6 dígitos numéricos.");
  }
  const pinHash = await bcrypt.hash(pin, 10);
  const pinLookup = computePinLookup(pin);
  return { pinHash, pinLookup };
}

export async function verifyPinHash(pin: string, pinHash: string | null): Promise<boolean> {
  if (!pinHash) {
    // Executa comparação dummy para manter latência próxima a um usuário válido
    await bcrypt.compare(pin, DUMMY_BCRYPT_HASH);
    return false;
  }
  return bcrypt.compare(pin, pinHash);
}

export function generateRandomSixDigitPin(): string {
  const num = crypto.randomInt(0, 1_000_000);
  return String(num).padStart(6, "0");
}

const IP_PATTERN = /^[0-9a-fA-F:.]+$/;

function isValidIpToken(value: string | undefined | null): value is string {
  return Boolean(value && IP_PATTERN.test(value) && value.length <= 64);
}

export function extractClientIp(request: NextRequest | Request): string {
  const headers = request.headers;

  // Em Vercel / Cloudflare, prioriza headers sobrescritos pela borda (não falsificáveis pelo cliente)
  const vercelIp = headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (isValidIpToken(vercelIp)) return vercelIp;

  const cfIp = headers.get("cf-connecting-ip")?.trim();
  if (isValidIpToken(cfIp)) return cfIp;

  const realIp = headers.get("x-real-ip")?.trim();
  if (isValidIpToken(realIp)) return realIp;

  // Em proxies reversos tradicionais, o IP confiável é o último hop adicionado pelo proxy (não o primeiro, que é controlável pelo cliente)
  const xff = headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff
      .split(",")
      .map((part) => part.trim())
      .filter((part) => isValidIpToken(part));
    if (parts.length > 0) {
      const trustedHops = Math.max(1, Number(process.env.TRUSTED_PROXY_HOPS || "1") || 1);
      const idx = Math.max(0, parts.length - trustedHops);
      return parts[idx];
    }
  }

  return "127.0.0.1";
}

export function validateSameOrigin(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    // Requisições server-to-server ou curl sem Origin são aceitas; browsers sempre enviam Origin em mutações cross-site
    return true;
  }

  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (allowedOrigins && allowedOrigins.length > 0) {
    if (allowedOrigins.includes(origin)) return true;
  }

  const host = process.env.VERCEL
    ? request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host")
    : request.headers.get("host");
  if (!host) return false;
  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function sanitizeOptionalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!isSafeHttpUrl(trimmed)) return null;
  return trimmed;
}

export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_REGEX.test(color);
}

export function sanitizeControlChars(value: string): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}

export function sanitizeCsvText(value: string): string {
  // Remove caracteres de controle invisíveis e previne CSV formula injection na exportação
  const cleaned = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t\r]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "").slice(0, 15);
}

export type DetectedReceiptFile = {
  ext: ".png" | ".jpg" | ".pdf";
  mime: "image/png" | "image/jpeg" | "application/pdf";
};

/**
 * Valida o tipo real de arquivo inspecionando os magic bytes (não confia apenas na extensão ou Content-Type).
 */
export function detectReceiptMagicBytes(buffer: Buffer): DetectedReceiptFile | null {
  if (buffer.length < 8) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: ".png", mime: "image/png" };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: ".jpg", mime: "image/jpeg" };
  }

  // PDF: %PDF- (25 50 44 46 2D)
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return { ext: ".pdf", mime: "application/pdf" };
  }

  return null;
}

export type DetectedPreviewImageFile = {
  ext: ".png" | ".jpg" | ".webp";
  mime: "image/png" | "image/jpeg" | "image/webp";
};

/**
 * Valida magic bytes reais para imagens de prévia (PNG, JPEG ou WebP). Rejeita SVG, HTML, PDF etc.
 */
export function detectPreviewImageMagicBytes(
  buffer: Buffer
): DetectedPreviewImageFile | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: ".png", mime: "image/png" };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: ".jpg", mime: "image/jpeg" };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ext: ".webp", mime: "image/webp" };
  }

  return null;
}

export function createSafeSlug(input: string): string {
  const base = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = crypto.randomBytes(3).toString("hex");
  return `${base || "esboco"}-${suffix}`;
}
