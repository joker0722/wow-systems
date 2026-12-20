import { NextResponse } from "next/server";
import {
  attachSessionCookie,
  getSessionUser,
  signSessionToken,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateSameOrigin } from "@/lib/security";

export async function POST(request: Request) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const session = await getSessionUser({ allowLocked: true });
  if (!session) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, role: true, tokenVersion: true, active: true },
  });

  if (!dbUser || !dbUser.active) {
    return NextResponse.json({ error: "Sessão inválida." }, { status: 401 });
  }

  const lockedToken = await signSessionToken({
    sub: dbUser.id,
    role: dbUser.role === "ADMIN" ? "ADMIN" : "VENDEDOR",
    tv: dbUser.tokenVersion,
    locked: true,
  });

  const response = NextResponse.json({ ok: true, locked: true });
  attachSessionCookie(response, lockedToken, request);
  return response;
}
