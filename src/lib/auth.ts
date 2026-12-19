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
};

type JwtPayload = {
  sub: string;
  role: "ADMIN" | "VENDEDOR";
};

function getAuthSecretBytes(): Uint8Array {
  const secret =
    process.env.AUTH_SECRET || "wow-systems-dev-jwt-secret-change-me-in-prod-32b";
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ role: payload.role })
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
      (payload.role !== "ADMIN" && payload.role !== "VENDEDOR")
    ) {
      return null;
    }
    return { sub: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}

export function shouldUseSecureCookie(request?: Request): boolean {
  if (process.env.FORCE_SECURE_COOKIE === "true") return true;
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
  return process.env.NODE_ENV === "production";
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

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const decoded = await verifySessionToken(token);
  if (!decoded) return null;

  const user = await prisma.user.findUnique({
    where: { id: decoded.sub },
    select: {
      id: true,
      name: true,
      role: true,
      brandAccess: true,
      active: true,
      dailyGoal: true,
    },
  });

  if (!user || !user.active) return null;
  if (user.role !== "ADMIN" && user.role !== "VENDEDOR") return null;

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
  };
}

export async function requireAuth(): Promise<
  { user: SessionUser; error: null } | { user: null; error: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { error: "Sessão inválida ou expirada. Faça login novamente." },
        { status: 401 }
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
