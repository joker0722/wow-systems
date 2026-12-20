import { NextRequest, NextResponse } from "next/server";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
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
import { prisma } from "@/lib/prisma";
import {
  getIpRateLimitStatus,
  registerFailedLoginAttempt,
  registerSuccessfulLogin,
} from "@/lib/rate-limit";
import { extractClientIp, validateSameOrigin } from "@/lib/security";
import {
  base64UrlToPublicKey,
  consumeWebAuthnChallenge,
  parseCredentialTransports,
  resolveWebAuthnRpConfig,
} from "@/lib/webauthn";

const verifyLoginSchema = z.object({
  challengeId: z.string().min(1),
  response: z.record(z.unknown()),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const ip = extractClientIp(request);
  const userAgent = request.headers.get("user-agent");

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
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = verifyLoginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Dados de verificação inválidos." }, { status: 400 });
  }

  const consumed = await consumeWebAuthnChallenge({
    challengeId: parsed.data.challengeId,
    type: "AUTHENTICATION",
  });

  if (!consumed) {
    const nextLimit = await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json(
      {
        error: "Solicitação expirada. Tente desbloquear novamente.",
        rateLimit: nextLimit,
      },
      { status: nextLimit.blocked ? 429 : 400 }
    );
  }

  const authResponse = parsed.data.response as unknown as AuthenticationResponseJSON;
  const credentialId = typeof authResponse?.id === "string" ? authResponse.id : "";

  if (!credentialId) {
    await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json({ error: "Credencial do dispositivo ausente." }, { status: 400 });
  }

  const storedCred = await prisma.deviceCredential.findUnique({
    where: { credentialId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          brandAccess: true,
          active: true,
          dailyGoal: true,
          tokenVersion: true,
        },
      },
    },
  });

  if (!storedCred || !storedCred.user) {
    const nextLimit = await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json(
      {
        revoked: true,
        error: "Este dispositivo não está mais cadastrado. Entre com seu PIN de 6 dígitos.",
        rateLimit: nextLimit,
      },
      { status: nextLimit.blocked ? 429 : 410 }
    );
  }

  if (consumed.userId && consumed.userId !== storedCred.userId) {
    await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json(
      { error: "Credencial não corresponde ao usuário esperado." },
      { status: 403 }
    );
  }

  if (!storedCred.user.active) {
    const nextLimit = await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json(
      {
        revoked: true,
        error: "Este usuário está desativado. Contate o administrador.",
        rateLimit: nextLimit,
      },
      { status: nextLimit.blocked ? 429 : 403 }
    );
  }

  if (storedCred.user.role !== "ADMIN" && storedCred.user.role !== "VENDEDOR") {
    return NextResponse.json({ error: "Cargo de usuário inválido." }, { status: 403 });
  }
  const userRole: "ADMIN" | "VENDEDOR" = storedCred.user.role;

  const { rpID, origin } = resolveWebAuthnRpConfig(request);

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: authResponse,
      expectedChallenge: consumed.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: {
        id: storedCred.credentialId,
        publicKey: base64UrlToPublicKey(storedCred.publicKey),
        counter: storedCred.counter,
        transports: parseCredentialTransports(storedCred.transports),
      },
    });
  } catch {
    const nextLimit = await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json(
      {
        error: "Não foi possível validar o desbloqueio do dispositivo. Tente novamente ou use seu PIN.",
        rateLimit: nextLimit,
      },
      { status: nextLimit.blocked ? 429 : 401 }
    );
  }

  if (!verification.verified) {
    const nextLimit = await registerFailedLoginAttempt(ip, userAgent);
    return NextResponse.json(
      {
        error: "Desbloqueio não autorizado. Tente novamente ou entre com seu PIN.",
        rateLimit: nextLimit,
      },
      { status: nextLimit.blocked ? 429 : 401 }
    );
  }

  const user = storedCred.user;

  await Promise.all([
    prisma.deviceCredential.update({
      where: { id: storedCred.id },
      data: {
        counter: verification.authenticationInfo.newCounter,
        deviceType: verification.authenticationInfo.credentialDeviceType,
        backedUp: verification.authenticationInfo.credentialBackedUp,
        lastUsedAt: new Date(),
      },
    }),
    registerSuccessfulLogin(ip, user.id, userAgent),
  ]);

  const token = await signSessionToken({
    sub: user.id,
    role: userRole,
    tv: user.tokenVersion,
    locked: false,
  });

  const brandAccess = normalizeBrandAccess(user.brandAccess);
  const existingBrandCookie = request.cookies.get(ACTIVE_BRAND_COOKIE_NAME)?.value;
  const activeBrand = resolveActiveBrand(brandAccess, existingBrandCookie);

  const response = NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      role: userRole,
      brandAccess,
      activeBrand,
      dailyGoal: user.dailyGoal,
    },
    deviceName: storedCred.deviceName,
    credentialId: storedCred.credentialId,
  });

  attachSessionCookie(response, token, request);
  attachActiveBrandCookie(response, activeBrand, request);
  return response;
}
