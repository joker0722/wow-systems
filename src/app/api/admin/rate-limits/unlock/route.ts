import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { unlockIpByAdmin } from "@/lib/rate-limit";
import { validateSameOrigin } from "@/lib/security";

const unlockSchema = z.object({
  ip: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[0-9a-fA-F:.]+$/, "Endereço IP inválido."),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  if (auth.user.brandAccess !== "BOTH") {
    return NextResponse.json(
      { error: "Somente administradores multi-marca podem desbloquear IPs globais." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = unlockSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "IP inválido." },
      { status: 400 }
    );
  }

  await unlockIpByAdmin(parsed.data.ip);
  return NextResponse.json({ ok: true, ip: parsed.data.ip });
}
