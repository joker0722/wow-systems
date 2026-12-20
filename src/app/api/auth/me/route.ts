import { NextRequest, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { extractClientIp } from "@/lib/security";
import { getIpRateLimitStatus } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const user = await getSessionUser({ allowLocked: true });
  if (!user) {
    return NextResponse.json(
      { error: "Sessão inválida ou expirada. Faça login novamente." },
      { status: 401 }
    );
  }

  const ip = extractClientIp(request);
  const rateLimit = await getIpRateLimitStatus(ip);

  return NextResponse.json({
    user,
    locked: Boolean(user.locked),
    rateLimit,
  });
}
