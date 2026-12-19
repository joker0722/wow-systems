import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { attachActiveBrandCookie, requireAuth } from "@/lib/auth";
import { userHasBrandAccess } from "@/lib/brand";
import { validateSameOrigin } from "@/lib/security";

const switchBrandSchema = z.object({
  brand: z.enum(["WOW", "VENDRA"]),
});

export async function POST(request: NextRequest) {
  if (!validateSameOrigin(request)) {
    return NextResponse.json({ error: "Origem inválida." }, { status: 403 });
  }

  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const parsed = switchBrandSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Marca inválida." }, { status: 400 });
  }

  const nextBrand = parsed.data.brand;
  if (!userHasBrandAccess(user.brandAccess, nextBrand)) {
    return NextResponse.json(
      { error: "Seu usuário não possui permissão para acessar esta marca." },
      { status: 403 }
    );
  }

  const response = NextResponse.json({
    activeBrand: nextBrand,
    brandAccess: user.brandAccess,
  });
  attachActiveBrandCookie(response, nextBrand, request);
  return response;
}
