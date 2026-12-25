import { NextRequest } from "next/server";
import { validateSameOrigin } from "@/lib/security";
import { prisma } from "@/lib/prisma";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";
import { z } from "zod";
export async function POST(req: NextRequest) {
  const bad = () => new Response(null, { status: 400 });
  if (!validateSameOrigin(req)) return bad();
  const data = z
    .object({
      token: z.string().regex(/^[a-f0-9]{64}$/),
      action: z.enum(["accept", "ticket"]),
      body: z.string().trim().min(4).max(1200),
    })
    .safeParse(await req.json().catch(() => null));
  if (!data.success) return bad();
  const { token, action, body } = data.data;
  const where = { token, expires: { gt: new Date() } };
  const p = await prisma.customerProject.findFirst({ where });
  if (!p) return bad();
  const limit = await consumeDistributedRateLimit({ key: "portal:" + p.id, limit: 5, windowMs: 60000 });
  if (!limit.allowed) return new Response(null, { status: 429 });
  if (action === "accept" && body.length <= 120 && !p.accepted) {
    const updated = await prisma.customerProject.updateMany({
      where: { ...where, accepted: null },
      data: { accepted: new Date(), signer: body },
    });
    if (!updated.count) return bad();
  } else if (action === "ticket" && p.accepted) {
    await prisma.customerProject.update({
      where: { ...where, id: p.id },
      data: { tickets: { create: { body } } },
    });
  } else return bad();
  return new Response(null, { status: 204 });
}
