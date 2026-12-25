import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pix } from "@/lib/operations";
import { ClientActions } from "@/components/ClientActions";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default async function Portal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) notFound();
  const p = await prisma.customerProject.findFirst({
    where: { token, expires: { gt: new Date() } },
    include: {
      lead: { select: { companyName: true, brand: true } },
      tickets: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!p) notFound();
  const prefix = p.lead.brand + "_PIX_";
  const code =
    p.accepted && p.due <= p.end
      ? pix(
          process.env[prefix + "KEY"] || "",
          process.env[prefix + "NAME"] || "",
          process.env[prefix + "CITY"] || "",
          p.monthly,
          p.id + p.due.getTime(),
        )
      : "";
  const date = (d: Date) => d.toLocaleDateString("pt-BR", { timeZone: "UTC" });
  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6 text-ink">
      <p className="text-sm font-semibold text-crimson">{p.lead.brand} / Área do cliente</p>
      <h1 className="text-3xl font-bold">{p.lead.companyName}</h1>
      <div className="rounded-2xl border border-subtle p-5">
        Projeto em {p.stage} · Vigência até {date(p.end)}
      </div>
      <h2 className="text-xl font-bold">Contrato de serviços</h2>
      <p className="whitespace-pre-wrap break-words">{p.terms}</p>
      <p>
        Mensalidade de {(p.monthly / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} ·{" "}
        {p.due <= p.end ? "Vencimento em " + date(p.due) : "Sem parcelas restantes"}
      </p>
      {p.accepted && (
        <p>
          Aceito por {p.signer} em {date(p.accepted)}
        </p>
      )}
      <ClientActions token={token} accepted={!!p.accepted} code={code} />
      {p.tickets.map((t) => (
        <article key={t.id} className="break-words rounded-xl border border-subtle p-4">
          {t.closed ? "Resolvido" : "Aberto"} · {date(t.createdAt)}
          <p>{t.body}</p>
        </article>
      ))}
    </main>
  );
}
