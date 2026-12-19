import { NextRequest, NextResponse } from "next/server";
import { extractClientIp } from "@/lib/security";
import { getIpRateLimitStatus } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  const ip = extractClientIp(request);
  const status = await getIpRateLimitStatus(ip);
  return NextResponse.json({ rateLimit: status });
}
