import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getBrandMeta } from "@/lib/brand";

/**
 * Backup comercial completo em JSON (somente Admin).
 * Nunca inclui pinHash, pinLookup ou chaves de API criptografadas.
 */
export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const isMultiBrandAdmin = auth.user.brandAccess === "BOTH";
  const brandWhere = isMultiBrandAdmin ? {} : { brand: auth.user.activeBrand };
  const userWhere = isMultiBrandAdmin
    ? {}
    : { brandAccess: auth.user.activeBrand };

  const [users, leads, scripts, sales, proposals] = await Promise.all([
    prisma.user.findMany({
      where: userWhere,
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        role: true,
        brandAccess: true,
        active: true,
        dailyGoal: true,
        monthlyRevenueGoal: true,
        commissionPct: true,
        createdAt: true,
      },
    }),
    prisma.lead.findMany({
      where: brandWhere,
      orderBy: { createdAt: "desc" },
    }),
    prisma.scriptTemplate.findMany({
      where: brandWhere,
      orderBy: { createdAt: "asc" },
    }),
    prisma.sale.findMany({
      where: brandWhere,
      orderBy: { createdAt: "desc" },
    }),
    prisma.proposal.findMany({
      where: brandWhere,
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    exportedBy: auth.user.name,
    scope: isMultiBrandAdmin ? "ALL" : auth.user.activeBrand,
    version: "wow-vendra-backup-v2",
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
  const filePrefix = isMultiBrandAdmin
    ? "crm-completo-backup"
    : getBrandMeta(auth.user.activeBrand).backupPrefix;
  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filePrefix}-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
