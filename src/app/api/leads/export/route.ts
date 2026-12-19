import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { getBrandMeta } from "@/lib/brand";
import { parseDifficulties } from "@/lib/constants";
import { sanitizeCsvText } from "@/lib/security";

function csvCell(value: string | null | undefined): string {
  const safe = sanitizeCsvText(value || "");
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const brand = auth.user.activeBrand;
  const leads = await prisma.lead.findMany({
    where: { brand },
    orderBy: { createdAt: "desc" },
    include: {
      assignedTo: { select: { name: true } },
    },
  });

  const header = [
    "empresa",
    "nicho",
    "telefone",
    "cidade",
    "estado",
    "status",
    "responsavel",
    "dificuldades",
    "websiteUrl",
    "endereco",
    "notes",
  ].join(",");

  const rows = leads.map((l) =>
    [
      csvCell(l.companyName),
      csvCell(l.niche),
      csvCell(l.phone),
      csvCell(l.city),
      csvCell(l.state),
      csvCell(l.status),
      csvCell(l.assignedTo?.name || ""),
      csvCell(parseDifficulties(l.difficulties).join(" | ")),
      csvCell(l.websiteUrl || ""),
      csvCell(l.address || ""),
      csvCell(l.notes || ""),
    ].join(",")
  );

  const csvBody = `\uFEFF${[header, ...rows].join("\r\n")}`;

  const filename = getBrandMeta(brand).leadsExportFilename;
  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
