import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  clearSessionCookie,
  requireAuth,
  revokeAllUserSessions,
  signSessionToken,
} from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;

  const body = await request.json().catch(() => ({}));
  const keepCurrent = Boolean(body && typeof body === "object" && body.keepCurrent === true);

  const nextTokenVersion = await revokeAllUserSessions(auth.user.id);

  const response = NextResponse.json({
    ok: true,
    revokedAll: true,
    keptCurrent: keepCurrent,
  });

  if (keepCurrent) {
    const freshToken = await signSessionToken({
      sub: auth.user.id,
      role: auth.user.role,
      tv: nextTokenVersion,
      locked: false,
    });
    attachSessionCookie(response, freshToken, request);
  } else {
    clearSessionCookie(response, request);
  }

  return response;
}
