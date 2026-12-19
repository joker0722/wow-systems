import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getBrandMeta } from "@/lib/brand";
import { PAYMENT_METHOD_LABELS } from "@/lib/constants";

function csvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "").replace(/\r?\n/g, " ");
  // Protege contra CSV Formula Injection (=, +, -, @)
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth;

  const brand = user.activeBrand;
  const where =
    user.role === "VENDEDOR"
      ? { brand, sellerId: user.id }
      : { brand };

  const sales = await prisma.sale.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      lead: {
        select: { companyName: true, niche: true, city: true, state: true, phone: true },
      },
      seller: {
        select: { name: true, commissionPct: true },
      },
    },
  });

  const header = [
    "Data",
    "Empresa",
    "Nicho",
    "Cidade/UF",
    "Vendedor",
    "Pagamento",
    "Valor (R$)",
    "Comissao (%)",
    "Comissao (R$)",
    "Status",
    "Observacoes",
  ];

  const rows = sales.map((s) => {
    const pct = s.seller.commissionPct ?? 15;
    const commVal = s.status === "APROVADO" ? (s.amount * pct) / 100 : 0;
    return [
      new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(s.createdAt),
      s.lead.companyName,
      s.lead.niche,
      `${s.lead.city}/${s.lead.state}`,
      s.seller.name,
      PAYMENT_METHOD_LABELS[s.paymentMethod as keyof typeof PAYMENT_METHOD_LABELS] ??
        s.paymentMethod,
      s.amount.toFixed(2).replace(".", ","),
      `${pct}%`,
      commVal.toFixed(2).replace(".", ","),
      s.status,
      s.notes || "",
    ]
      .map(csvCell)
      .join(";");
  });

  const csv = "\uFEFF" + [header.map(csvCell).join(";"), ...rows].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);
  const filePrefix = getBrandMeta(brand).salesExportPrefix;

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filePrefix}-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
