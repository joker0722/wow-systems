import { NextRequest, NextResponse } from "next/server";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  consumeDistributedRateLimit,
  getIpRateLimitStatus,
} from "@/lib/rate-limit";
import { extractClientIp, validateSameOrigin } from "@/lib/security";
import {
  createWebAuthnChallenge,
  parseCredentialTransports,
  resolveWebAuthnRpConfig,
} from "@/lib/webauthn";

const optionsBodySchema = z.object({
  credentialId: z.string().trim().min(1).max(512).optional(),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const ip = extractClientIp(request);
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

  const bucket = await consumeDistributedRateLimit({
    key: `webauthn-opt:${ip}`,
    limit: 20,
    windowMs: 60_000,
  });
  if (!bucket.allowed) {
    return NextResponse.json(
      { error: `Muitas solicitações de desbloqueio. Aguarde ${bucket.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = optionsBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  const { rpID } = resolveWebAuthnRpConfig(request);
  let allowCredentials:
    | Array<{ id: string; transports?: ReturnType<typeof parseCredentialTransports> }>
    | undefined;
  let boundUserId: string | null = null;

  if (parsed.data.credentialId) {
    const cred = await prisma.deviceCredential.findUnique({
      where: { credentialId: parsed.data.credentialId },
      include: {
        user: {
          select: { id: true, active: true },
        },
      },
    });

    if (!cred || !cred.user || !cred.user.active) {
      return NextResponse.json(
        {
          revoked: true,
          error:
            "Este acesso salvo foi revogado ou a conta está desativada. Entre usando seu PIN de 6 dígitos.",
        },
        { status: 410 }
      );
    }

    boundUserId = cred.userId;
    allowCredentials = [
      {
        id: cred.credentialId,
        transports: parseCredentialTransports(cred.transports),
      },
    ];
  }

  const options = await generateAuthenticationOptions({
    rpID,
    timeout: 60_000,
    userVerification: "required",
    ...(allowCredentials ? { allowCredentials } : {}),
  });

  const challengeId = await createWebAuthnChallenge({
    challenge: options.challenge,
    type: "AUTHENTICATION",
    userId: boundUserId,
    ip,
  });

  return NextResponse.json({
    options,
    challengeId,
  });
}
