import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { getActiveGeminiModelsPreview, getGeminiConfig, maskApiKey } from "@/lib/gemini";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const config = await getGeminiConfig();
  const activeModels =
    auth.user.role === "ADMIN" && config.apiKey
      ? await getActiveGeminiModelsPreview(config.apiKey)
      : undefined;

  return NextResponse.json({
    configured: Boolean(config.apiKey),
    model: config.model,
    source: config.source,
    maskedKey: auth.user.role === "ADMIN" ? maskApiKey(config.apiKey) : null,
    ...(activeModels ? { activeModels } : {}),
  });
}
