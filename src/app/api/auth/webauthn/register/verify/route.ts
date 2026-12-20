import { NextRequest, NextResponse } from "next/server";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
import type { RegistrationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateSameOrigin } from "@/lib/security";
import {
  consumeWebAuthnChallenge,
  detectServerDeviceName,
  publicKeyToBase64Url,
  resolveWebAuthnRpConfig,
} from "@/lib/webauthn";

const verifyBodySchema = z.object({
  challengeId: z.string().min(1),
  deviceName: z.string().trim().min(1).max(80).optional(),
  response: z.record(z.unknown()),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = verifyBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Dados de cadastro do dispositivo inválidos." },
      { status: 400 }
    );
  }

  const consumed = await consumeWebAuthnChallenge({
    challengeId: parsed.data.challengeId,
    type: "REGISTRATION",
    userId: user.id,
  });

  if (!consumed) {
    return NextResponse.json(
      { error: "Solicitação expirada. Tente ativar o desbloqueio novamente." },
      { status: 400 }
    );
  }

  const { rpID, origin } = resolveWebAuthnRpConfig(request);
  const regResponse = parsed.data.response as unknown as RegistrationResponseJSON;

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: regResponse,
      expectedChallenge: consumed.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
  } catch {
    return NextResponse.json(
      { error: "Falha ao validar a credencial do dispositivo. Tente novamente." },
      { status: 400 }
    );
  }

  if (!verification.verified || !verification.registrationInfo) {
    return NextResponse.json(
      { error: "Não foi possível confirmar a verificação do dispositivo." },
      { status: 400 }
    );
  }

  const { credential, credentialDeviceType, credentialBackedUp } =
    verification.registrationInfo;

  // W3C WebAuthn §7.1: nunca sobrescrever credencial já existente (previne Credential Hijacking)
  const existingCred = await prisma.deviceCredential.findUnique({
    where: { credentialId: credential.id },
    select: { id: true, userId: true },
  });
  if (existingCred) {
    return NextResponse.json(
      { error: "Esta credencial já está registrada. Remova o dispositivo anterior antes de cadastrar novamente." },
      { status: 409 }
    );
  }

  const currentDeviceCount = await prisma.deviceCredential.count({
    where: { userId: user.id },
  });
  if (currentDeviceCount >= 10) {
    return NextResponse.json(
      { error: "Limite máximo de 10 dispositivos salvos atingido. Remova um aparelho antigo antes de adicionar outro." },
      { status: 400 }
    );
  }

  const deviceName =
    parsed.data.deviceName?.trim() ||
    detectServerDeviceName(request.headers.get("user-agent"));
  const transports = Array.isArray(credential.transports)
    ? credential.transports
    : ["internal"];

  const saved = await prisma.deviceCredential.create({
    data: {
      credentialId: credential.id,
      userId: user.id,
      publicKey: publicKeyToBase64Url(credential.publicKey),
      counter: credential.counter,
      transports: JSON.stringify(transports),
      deviceName,
      deviceType: credentialDeviceType,
      backedUp: credentialBackedUp,
      lastUsedAt: new Date(),
    },
    select: {
      id: true,
      credentialId: true,
      deviceName: true,
      deviceType: true,
      backedUp: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      device: saved,
      savedDeviceHint: {
        credentialId: saved.credentialId,
        userId: user.id,
        userName: user.name,
        role: user.role,
        activeBrand: user.activeBrand,
        deviceName: saved.deviceName,
        savedAt: saved.createdAt.toISOString(),
      },
    },
    { status: 201 }
  );
}
