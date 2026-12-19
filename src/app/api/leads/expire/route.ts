import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";
import { releaseExpiredUncontactedLeads } from "@/services/prospecting";

export async function GET(request: NextRequest) {
  const cronHeader = request.headers.get("x-vercel-cron");
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET?.trim();

  const authorizedByCron =
    Boolean(cronHeader) ||
    (Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`);

  let brandFilter: "WOW" | "VENDRA" | undefined;
  if (!authorizedByCron) {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    brandFilter = auth.user.activeBrand;
  }

  const releasedCount = await releaseExpiredUncontactedLeads({
    force: true,
    brand: brandFilter,
  });
  return NextResponse.json({ ok: true, releasedCount });
}

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const releasedCount = await releaseExpiredUncontactedLeads({
    force: true,
    brand: auth.user.activeBrand,
  });
  return NextResponse.json({ releasedCount });
}
