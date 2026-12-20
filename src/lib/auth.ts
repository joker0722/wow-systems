import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  ACTIVE_BRAND_COOKIE_NAME,
  normalizeBrandAccess,
  resolveActiveBrand,
} from "@/lib/brand";
import type { BrandAccess, BrandKey } from "@/lib/brand";

export const SESSION_COOKIE_NAME = "wow_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 12; // 12 horas
const BRAND_COOKIE_DURATION_SECONDS = 60 * 60 * 24 * 90; // 90 dias

export type SessionUser = {
  id: string;
  name: string;
  role: "ADMIN" | "VENDEDOR";
  brandAccess: BrandAccess;
  activeBrand: BrandKey;
  active: boolean;
  dailyGoal: number;
  locked?: boolean;
};

type JwtPayload = {
  sub: string;
  role: "ADMIN" | "VENDEDOR";
  tv?: number;
  locked?: boolean;
};

function getAuthSecretBytes(): Uint8Array {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) {
    return new TextEncoder().encode(configured);
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET deve ser configurado em produção (mínimo 32 caracteres).");
  }
  return new TextEncoder().encode("wow-systems-dev-jwt-secret-change-me-in-prod-32b");
}

export async function signSessionToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({
    role: payload.role,
    tv: payload.tv ?? 1,
    locked: Boolean(payload.locked),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getAuthSecretBytes());
}

export async function verifySessionToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSecretBytes(), {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.sub !== "string" ||
      (payload.role !== "ADMIN" && payload.role !== "VENDEDOR") ||
      typeof payload.exp !== "number"
    ) {
      return null;
    }
    const tv = typeof payload.tv === "number" ? payload.tv : 1;
    const locked = payload.locked === true;
    return { sub: payload.sub, role: payload.role, tv, locked };
  } catch {
    return null;
  }
}

export function shouldUseSecureCookie(request?: Request): boolean {
  if (process.env.FORCE_SECURE_COOKIE === "true") return true;
  if (process.env.NODE_ENV === "production") {
    if (request) {
      const host = (request.headers.get("host") || "").toLowerCase();
      if (host.startsWith("localhost") || host.startsWith("127.0.0.1")) {
        return false;
      }
    }
    return true;
  }
  if (request) {
    const forwardedProto = request.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      return forwardedProto.split(",")[0]?.trim().toLowerCase() === "https";
    }
    try {
      return new URL(request.url).protocol === "https:";
    } catch {
      return false;
    }
  }
  return false;
}

export function attachSessionCookie(
  response: NextResponse,
  token: string,
  request?: Request
): void {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse, request?: Request): void {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: 0,
  });
}

export function attachActiveBrandCookie(
  response: NextResponse,
  brand: BrandKey,
  request?: Request
): void {
  response.cookies.set(ACTIVE_BRAND_COOKIE_NAME, brand, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(request),
    path: "/",
    maxAge: BRAND_COOKIE_DURATION_SECONDS,
  });
}

export async function getSessionUser(options?: {
  allowLocked?: boolean;
}): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  if (decoded.locked && !options?.allowLocked) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      name: true,
      role: true,
      brandAccess: true,
      active: true,
      dailyGoal: true,
      tokenVersion: true,
    },
  });

  if (!user || !user.active) return null;
  if (user.role !== "ADMIN" && user.role !== "VENDEDOR") return null;
  if ((decoded.tv ?? 1) !== user.tokenVersion) return null;

  const brandAccess = normalizeBrandAccess(user.brandAccess);
  const requestedBrand = cookieStore.get(ACTIVE_BRAND_COOKIE_NAME)?.value;
  const activeBrand = resolveActiveBrand(brandAccess, requestedBrand);

  return {
    id: user.id,
    name: user.name,
    role: user.role,
    brandAccess,
    activeBrand,
    active: user.active,
    dailyGoal: user.dailyGoal,
    locked: Boolean(decoded.locked),
  };
}

export async function revokeAllUserSessions(userId: string): Promise<number> {
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { tokenVersion: { increment: 1 } },
    select: { tokenVersion: true },
  });
  return updated.tokenVersion;
}

export async function requireAuth(): Promise<
  { user: SessionUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getSessionUser({ allowLocked: true });
  if (!user) {
    const res = NextResponse.json(
      { error: "Sessão inválida ou expirada. Faça login novamente." },
      { status: 401 }
    );
    clearSessionCookie(res);
    return { user: null, error: res };
  }
  if (user.locked) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Sessão bloqueada. Desbloqueie com biometria ou PIN.", locked: true },
        { status: 423 }
      ),
    };
  }
  return { user, error: null };
}

export async function requireAdmin(): Promise<
  { user: SessionUser; error: null } | { user: null; error: NextResponse }
> {
  const result = await requireAuth();
  if (result.error) return result;

  if (result.user.role !== "ADMIN") {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Acesso restrito a administradores." },
        { status: 403 }
      ),
    };
  }
  return result;
}
