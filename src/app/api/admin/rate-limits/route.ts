import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const isMultiBrandAdmin = auth.user.brandAccess === "BOTH";

  const [rateLimits, recentAttempts] = await Promise.all([
    prisma.ipRateLimit.findMany({
      where: {
        NOT: { ip: { startsWith: "bucket:" } },
      },
      orderBy: [{ lockedUntil: "desc" }, { updatedAt: "desc" }],
      take: 100,
    }),
    prisma.loginAttempt.findMany({
      where: isMultiBrandAdmin
        ? {}
        : {
            OR: [
              { userId: null },
              { user: { brandAccess: auth.user.activeBrand } },
            ],
          },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        user: { select: { id: true, name: true, role: true } },
      },
    }),
  ]);

  const now = new Date();
  const formattedRateLimits = rateLimits.map((rl) => ({
    ...rl,
    isBlocked: Boolean(rl.lockedUntil && rl.lockedUntil > now),
    remainingSeconds:
      rl.lockedUntil && rl.lockedUntil > now
        ? Math.max(1, Math.ceil((rl.lockedUntil.getTime() - now.getTime()) / 1000))
        : 0,
  }));

  return NextResponse.json({
    rateLimits: formattedRateLimits,
    recentAttempts,
  });
}
