import { NextRequest, NextResponse } from "next/server";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { requireAuth } from "@/lib/auth";
import { getBrandMeta } from "@/lib/brand";
import { prisma } from "@/lib/prisma";
import { extractClientIp, validateSameOrigin } from "@/lib/security";
import {
  createWebAuthnChallenge,
  detectServerDeviceName,
  parseCredentialTransports,
  resolveWebAuthnRpConfig,
} from "@/lib/webauthn";

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const { rpID } = resolveWebAuthnRpConfig(request);
  const rpName = getBrandMeta(user.activeBrand).name;

  const existingCredentials = await prisma.deviceCredential.findMany({
    where: { userId: user.id },
    select: { credentialId: true, transports: true },
  });

  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: `${user.name} (${user.role})`,
    userDisplayName: user.name,
    userID: new TextEncoder().encode(user.id),
    attestationType: "none",
    timeout: 60_000,
    excludeCredentials: existingCredentials.map((cred) => ({
      id: cred.credentialId,
      transports: parseCredentialTransports(cred.transports),
    })),
    authenticatorSelection: {
      authenticatorAttachment: "platform",
      userVerification: "required",
      residentKey: "preferred",
    },
    preferredAuthenticatorType: "localDevice",
  });

  const challengeId = await createWebAuthnChallenge({
    challenge: options.challenge,
    type: "REGISTRATION",
    userId: user.id,
    ip: extractClientIp(request),
  });

  const suggestedDeviceName = detectServerDeviceName(request.headers.get("user-agent"));

  return NextResponse.json({
    options,
    challengeId,
    suggestedDeviceName,
  });
}
