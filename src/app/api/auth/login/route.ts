import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  computePinLookup,
  extractClientIp,
  validateSameOrigin,
  verifyPinHash,
} from "@/lib/security";
import {
  getIpRateLimitStatus,
  registerFailedLoginAttempt,
  registerSuccessfulLogin,
} from "@/lib/rate-limit";
import {
  attachActiveBrandCookie,
  attachSessionCookie,
  signSessionToken,
} from "@/lib/auth";
import {
  ACTIVE_BRAND_COOKIE_NAME,
  normalizeBrandAccess,
  resolveActiveBrand,
} from "@/lib/brand";

const loginSchema = z.object({
  pin: z.string().regex(/^\d{6}$/, "O PIN deve conter exatamente 6 dígitos numéricos."),
  preferredBrand: z.enum(["WOW", "VENDRA"]).optional(),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const ip = extractClientIp(request);
  const userAgent = request.headers.get("user-agent");

  // 1. Verifica bloqueio ativo por IP antes de processar o PIN
  const currentLimit = await getIpRateLimitStatus(ip);
  if (currentLimit.blocked) {
    return NextResponse.json(
      {
        error: "Acesso temporariamente bloqueado por excesso de tentativas.",
        rateLimit: currentLimit,
      },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Corpo da requisição inválido." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "PIN inválido." },
      { status: 400 }
    );
  }

  const { pin } = parsed.data;
  const pinLookup = computePinLookup(pin);

  const user = await prisma.user.findUnique({
    where: { pinLookup },
    select: {
      id: true,
      name: true,
      role: true,
      brandAccess: true,
      pinHash: true,
      active: true,
      dailyGoal: true,
      tokenVersion: true,
    },
  });

  const pinMatches = await verifyPinHash(pin, user?.pinHash ?? null);

  if (!user || !pinMatches) {
    const nextLimit = await registerFailedLoginAttempt(ip, userAgent);
    const status = nextLimit.blocked ? 429 : 401;
    const message = nextLimit.blocked
      ? "Limite de tentativas excedido. IP bloqueado temporariamente."
      : `PIN incorreto. Restam ${nextLimit.remainingAttempts} tentativa${nextLimit.remainingAttempts === 1 ? "" : "s"} antes do bloqueio.`;

    return NextResponse.json(
      {
        error: message,
        rateLimit: nextLimit,
      },
      { status }
    );
  }

  if (!user.active) {
    const nextLimit = await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json(
      {
        error: "Este usuário está desativado. Contate o administrador.",
        rateLimit: nextLimit,
      },
      { status: nextLimit.blocked ? 429 : 403 }
    );
  }

  if (user.role !== "ADMIN" && user.role !== "VENDEDOR") {
    return NextResponse.json({ error: "Cargo de usuário inválido." }, { status: 403 });
  }

  await registerSuccessfulLogin(ip, user.id, userAgent);

  const token = await signSessionToken({
    sub: user.id,
    role: user.role,
    tv: user.tokenVersion,
    locked: false,
  });

  const brandAccess = normalizeBrandAccess(user.brandAccess);
  const existingBrandCookie = request.cookies.get(ACTIVE_BRAND_COOKIE_NAME)?.value;
  const activeBrand = resolveActiveBrand(
    brandAccess,
    parsed.data.preferredBrand || existingBrandCookie
  );

  const response = NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      brandAccess,
      activeBrand,
      dailyGoal: user.dailyGoal,
    },
  });

  attachSessionCookie(response, token, request);
  attachActiveBrandCookie(response, activeBrand, request);
  return response;
}
