import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

/**
 * Backup comercial completo em JSON (somente Admin).
 * Nunca inclui pinHash, pinLookup ou chaves de API criptografadas.
 */
export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const [users, leads, scripts, sales, proposals] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        role: true,
        active: true,
        dailyGoal: true,
        monthlyRevenueGoal: true,
        commissionPct: true,
        createdAt: true,
      },
    }),
    prisma.lead.findMany({
      orderBy: { createdAt: "desc" },
    }),
    prisma.scriptTemplate.findMany({
      orderBy: { createdAt: "asc" },
    }),
    prisma.sale.findMany({
      orderBy: { createdAt: "desc" },
    }),
    prisma.proposal.findMany({
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    exportedBy: auth.user.name,
    version: "wow-systems-backup-v1",
    counts: {
      users: users.length,
      leads: leads.length,
      scripts: scripts.length,
      sales: sales.length,
      proposals: proposals.length,
    },
    data: {
      users,
      leads,
      scripts,
      sales,
      proposals,
    },
  };

  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="wow-systems-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
