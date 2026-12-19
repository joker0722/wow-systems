import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;

  if (!/^[a-z0-9-]{3,80}$/.test(slug)) {
    return NextResponse.json({ error: "Esboço não encontrado." }, { status: 404 });
  }

  const preview = await prisma.sitePreview.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      templateType: true,
      companyName: true,
      accentColor: true,
      city: true,
      phone: true,
      tagline: true,
      createdAt: true,
    },
  });

  if (!preview) {
    return NextResponse.json({ error: "Esboço não encontrado." }, { status: 404 });
  }

  return NextResponse.json({ preview });
}
