import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { extractClientIp } from "@/lib/security";
import { getIpRateLimitStatus } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const ip = extractClientIp(request);
  const rateLimit = await getIpRateLimitStatus(ip);

  return NextResponse.json({
    user: auth.user,
    rateLimit,
  });
}
