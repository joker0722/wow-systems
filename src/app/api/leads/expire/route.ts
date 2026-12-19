import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";
import { releaseExpiredUncontactedLeads } from "@/services/prospecting";

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const releasedCount = await releaseExpiredUncontactedLeads({ force: true });
  return NextResponse.json({ releasedCount });
}
