import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getActiveGeminiModelsPreview, getGeminiConfig, maskApiKey } from "@/lib/gemini";
import { getGooglePlacesConfig } from "@/lib/google-places";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const [config, places] = await Promise.all([
    getGeminiConfig(),
    getGooglePlacesConfig(),
  ]);
  const activeModels =
    auth.user.role === "ADMIN" && config.apiKey
      ? await getActiveGeminiModelsPreview(config.apiKey)
      : undefined;

  return NextResponse.json({
    configured: Boolean(config.apiKey),
    model: config.model,
    source: config.source,
    maskedKey: auth.user.role === "ADMIN" ? maskApiKey(config.apiKey) : null,
    placesConfigured: Boolean(places.apiKey),
    placesMaskedKey: auth.user.role === "ADMIN" ? places.maskedKey : null,
    ...(activeModels ? { activeModels } : {}),
  });
}
