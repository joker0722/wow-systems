import type { NextRequest } from "next/server";
import type { AuthenticatorTransport } from "@simplewebauthn/server";
import { prisma } from "@/lib/prisma";

const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutos

export type WebAuthnRpConfig = {
  rpID: string;
  origin: string;
};

/**
 * Resolve rpID e origin de forma segura (priorizando WEBAUTHN_RP_ID/WEBAUTHN_ORIGINS em produção).
 */
export function resolveWebAuthnRpConfig(request: NextRequest): WebAuthnRpConfig {
  const configuredRpId = process.env.WEBAUTHN_RP_ID?.trim();
  const configuredOrigins = process.env.WEBAUTHN_ORIGINS?.split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const originHeader = request.headers.get("origin")?.trim();

  if (configuredOrigins && configuredOrigins.length > 0) {
    const matchedOrigin =
      originHeader && configuredOrigins.includes(originHeader)
        ? originHeader
        : configuredOrigins[0];
    try {
      const parsed = new URL(matchedOrigin);
      return {
        rpID: configuredRpId || parsed.hostname,
        origin: parsed.origin,
      };
    } catch {
      // segue para fallback controlado pelo host
    }
  }

  const forwardedHost = process.env.VERCEL
    ? request.headers.get("x-forwarded-host")?.split(",")[0]?.trim()
    : undefined;
  const host = forwardedHost || request.headers.get("host")?.trim() || "localhost:3000";
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const isLocal = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const proto = isLocal
    ? "http"
    : process.env.NODE_ENV === "production"
      ? "https"
      : forwardedProto || "https";
  const hostname = host.split(":")[0] || "localhost";

  return {
    rpID: configuredRpId || hostname,
    origin: `${proto}://${host}`,
  };
}

export function detectServerDeviceName(userAgent: string | null): string {
  const ua = userAgent || "";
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

const VALID_TRANSPORTS = new Set<string>([
  "ble",
  "cable",
  "hybrid",
  "internal",
  "nfc",
  "smart-card",
  "usb",
]);

export function parseCredentialTransports(raw: string | null | undefined): AuthenticatorTransport[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is AuthenticatorTransport =>
        typeof item === "string" && VALID_TRANSPORTS.has(item)
    );
  } catch {
    return [];
  }
}

export function publicKeyToBase64Url(publicKey: Uint8Array): string {
  return Buffer.from(publicKey).toString("base64url");
}

export function base64UrlToPublicKey(encoded: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(encoded, "base64url");
  const copy = new Uint8Array(new ArrayBuffer(buf.length));
  copy.set(buf);
  return copy;
}

export async function createWebAuthnChallenge(input: {
  challenge: string;
  type: "REGISTRATION" | "AUTHENTICATION";
  userId?: string | null;
  ip?: string | null;
}): Promise<string> {
  const now = new Date();
  // Limpeza oportunista de desafios expirados
  await prisma.webAuthnChallenge
    .deleteMany({ where: { expiresAt: { lt: now } } })
    .catch(() => {});

  const created = await prisma.webAuthnChallenge.create({
    data: {
      challenge: input.challenge,
      type: input.type,
      userId: input.userId ?? null,
      ip: input.ip ?? null,
      expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS),
    },
    select: { id: true },
  });

  return created.id;
}

export async function consumeWebAuthnChallenge(input: {
  challengeId: string;
  type: "REGISTRATION" | "AUTHENTICATION";
  userId?: string;
}): Promise<{ challenge: string; userId: string | null } | null> {
  // Uso único atômico: delete direto garante que apenas uma requisição consiga consumir o challenge
  let record: {
    id: string;
    challenge: string;
    type: string;
    userId: string | null;
    expiresAt: Date;
  };
  try {
    record = await prisma.webAuthnChallenge.delete({
      where: { id: input.challengeId },
    });
  } catch {
    return null;
  }

  if (record.type !== input.type) return null;
  if (record.expiresAt < new Date()) return null;
  if (input.userId && record.userId !== input.userId) return null;

  return {
    challenge: record.challenge,
    userId: record.userId,
  };
}
