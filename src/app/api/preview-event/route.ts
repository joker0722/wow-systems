import { prisma } from "@/lib/prisma";
import { validateSameOrigin } from "@/lib/security";
import { NextRequest } from "next/server";
export async function POST(req: NextRequest) {
  if (!validateSameOrigin(req)) return new Response(null, { status: 403 });
  const input = await req.json().catch(() => null);
  if (
    typeof input?.slug !== "string" ||
    !/^[a-z0-9-]{3,80}$/.test(input.slug) ||
    !["view", "click"].includes(input.event)
  )
    return new Response(null, { status: 400 });
  await prisma.sitePreview.updateMany({
    where: { slug: input.slug },
    data: input.event === "click" ? { clicks: { increment: 1 } } : { views: { increment: 1 } },
  });
  return new Response(null, { status: 204 });
}
