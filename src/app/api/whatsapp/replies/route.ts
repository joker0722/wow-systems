import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;
  if (user.activeBrand !== process.env.WA_BRAND) return Response.json([]);
  return Response.json(await prisma.leadActivity.findMany({
    where: { type: "WA_REPLY", lead: { brand: user.activeBrand,
      ...(user.role === "ADMIN" ? {} : { assignedToId: user.id }) } },
    select: { id: true, description: true, lead: { select: { companyName: true } } },
    orderBy: { createdAt: "desc" }, take: 10,
  }), { headers: { "Cache-Control": "private, no-store" } });
}
