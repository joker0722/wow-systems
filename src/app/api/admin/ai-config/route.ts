import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { encryptSettingValue, getGeminiConfig, maskApiKey } from "@/lib/gemini";
import { getGooglePlacesConfig } from "@/lib/google-places";
import { validateSameOrigin } from "@/lib/security";

const configSchema = z.object({
  apiKey: z.string().trim().max(200).optional(),
  model: z
    .enum([
      "auto",
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "gemini-3.5-pro",
    ])
    .optional(),
  clearKey: z.boolean().optional(),
  googlePlacesApiKey: z.string().trim().max(200).optional(),
  clearPlacesKey: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  if (auth.user.brandAccess !== "BOTH") {
    return NextResponse.json(
      { error: "Somente administradores com acesso multi-marca (WOW + Vendra) podem alterar chaves globais de IA." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = configSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Configuração inválida." },
      { status: 400 }
    );
  }

  if (parsed.data.clearKey) {
    await prisma.appSetting
      .delete({ where: { key: "GEMINI_API_KEY" } })
      .catch(() => {});
  } else if (parsed.data.apiKey && parsed.data.apiKey.length >= 10) {
    const encrypted = encryptSettingValue(parsed.data.apiKey);
    await prisma.appSetting.upsert({
      where: { key: "GEMINI_API_KEY" },
      update: { value: encrypted },
      create: { key: "GEMINI_API_KEY", value: encrypted },
    });
  }

  if (parsed.data.model) {
    await prisma.appSetting.upsert({
      where: { key: "GEMINI_MODEL" },
      update: { value: parsed.data.model },
      create: { key: "GEMINI_MODEL", value: parsed.data.model },
    });
  }

  if (parsed.data.clearPlacesKey) {
    await prisma.appSetting
      .delete({ where: { key: "GOOGLE_PLACES_API_KEY" } })
      .catch(() => {});
  } else if (
    parsed.data.googlePlacesApiKey &&
    parsed.data.googlePlacesApiKey.length >= 10
  ) {
    const encryptedPlaces = encryptSettingValue(parsed.data.googlePlacesApiKey);
    await prisma.appSetting.upsert({
      where: { key: "GOOGLE_PLACES_API_KEY" },
      update: { value: encryptedPlaces },
      create: { key: "GOOGLE_PLACES_API_KEY", value: encryptedPlaces },
    });
  }

  const [updated, places] = await Promise.all([
    getGeminiConfig(),
    getGooglePlacesConfig(),
  ]);
  return NextResponse.json({
    configured: Boolean(updated.apiKey),
    model: updated.model,
    source: updated.source,
    maskedKey: maskApiKey(updated.apiKey),
    placesConfigured: Boolean(places.apiKey),
    placesMaskedKey: places.maskedKey,
  });
}
