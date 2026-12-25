import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { validateSameOrigin } from "@/lib/security";
import { mobile, drain } from "@/lib/whatsapp";
import { config, configSchema, demo, prospect, sendCloud } from "@/services/automation";
import { settingsKey, nextMonth, qualify, stages } from "@/lib/operations";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { consumeDistributedRateLimit } from "@/lib/rate-limit";

export const maxDuration = 60;
const error = (message: string, status = 400) => Response.json({ error: message }, { status });
export async function GET() {
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth,
    brand = user.activeBrand,
    admin = user.role === "ADMIN";
  const scope = admin
    ? { brand }
    : { brand, OR: [{ assignedToId: user.id }, { assignedToId: null, status: "DISPONIVEL" }] };
  const [leads, c, runs, sales] = await Promise.all([
    prisma.lead.findMany({
      where: scope,
      orderBy: { updatedAt: "desc" },
      take: 1000,
      include: {
        assignedTo: { select: { name: true, id: true, role: true } },
        proposals: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { slug: true, viewsCount: true, acceptedAt: true },
        },
        previews: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { slug: true, views: true, clicks: true },
        },
        project: admin
          ? {
              include: {
                tickets: { orderBy: { createdAt: "desc" } },
                payments: { orderBy: { createdAt: "desc" }, take: 1 },
              },
            }
          : false,
      },
    }),
    config(brand),
    admin ? prisma.prospectRun.findMany({ where: { brand }, orderBy: { createdAt: "desc" }, take: 20 }) : [],
    prisma.sale.findMany({
      where: { brand, status: "APROVADO", ...(!admin ? { sellerId: user.id } : {}) },
      select: {
        amount: true,
        createdAt: true,
        seller: { select: { id: true, name: true, monthlyRevenueGoal: true, commissionPct: true } },
      },
    }),
  ]);
  const ids = leads.filter((l) => admin || l.assignedToId === user.id).map((l) => l.id);
  const [dispatches, messages, replies] = await Promise.all([
    prisma.whatsAppDispatch.findMany({
      where: { brand, leadId: { in: ids } },
      select: { leadId: true, state: true, lastInbound: true, phone: true },
    }),
    prisma.cloudMessage.findMany({
      where: { brand, leadId: { in: ids } },
      orderBy: { createdAt: "desc" },
      take: 2000,
    }),
    prisma.leadActivity.findMany({
      where: { leadId: { in: ids }, type: { in: ["WA_REPLY", "WA_ERROR"] } },
      orderBy: { createdAt: "desc" },
      take: 2000,
    }),
  ]);
  return Response.json(
    {
      admin,
      config: admin ? c : null,
      prices: c.prices,
      runs,
      sales,
      leads: leads.map((l) => {
        const dispatch = dispatches.find((d) => d.leadId === l.id && d.phone === mobile(l.phone));
        const thread = dispatch
          ? [
              ...messages.filter((m) => m.leadId === l.id),
              ...replies
                .filter((r) => r.leadId === l.id)
                .map((r) => ({
                  id: r.id,
                  body: r.description,
                  state: r.type,
                  createdAt: r.createdAt,
                })),
            ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          : [];
        const owned = admin || l.assignedToId === user.id;
        return {
          ...l,
          project: admin ? l.project : null,
          proposals: owned ? l.proposals : [],
          previews: owned ? l.previews : [],
          ...qualify(l, c.priority.split(",")),
          dispatch,
          thread,
        };
      }),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

const token = () => randomBytes(32).toString("hex");
const expiry = () => new Date(Date.now() + 90 * 86400000);
const contract = z.object({
  terms: z.string().trim().min(10).max(6000),
  monthly: z.number().int().positive().max(100000000),
  due: z.string().datetime(),
  end: z.string().datetime(),
});
export async function POST(req: NextRequest) {
  if (!validateSameOrigin(req)) return error("Origem inválida", 403);
  const auth = await requireAuth();
  if (auth.error) return auth.error;
  const { user } = auth,
    brand = user.activeBrand,
    admin = user.role === "ADMIN";
  const b = await req.json().catch(() => null);
  if (!b || typeof b.action !== "string") return error("Dados inválidos");
  const limit = await consumeDistributedRateLimit({ key: "ops:" + user.id, limit: 30, windowMs: 60000 });
  if (!limit.allowed) return error("Aguarde um minuto", 429);
  if (!admin && !["demo", "reply", "audit"].includes(b.action)) return error("Acesso restrito", 403);
  try {
    if (b.action === "settings") {
      const parsed = configSchema.safeParse(b.config);
      if (!parsed.success || (parsed.data.daily && (!parsed.data.niche || !parsed.data.city)))
        return error("Verifique cidade, UF, nicho e limite de 1 a 20");
      const key = settingsKey(brand),
        value = JSON.stringify(parsed.data);
      await prisma.appSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
      return Response.json({ ok: true });
    }
    if (b.action === "search") {
      const result = await prospect(brand, await config(brand));
      return Response.json({ result });
    }
    if (b.action === "queue") {
      if (brand !== process.env.WA_BRAND) return error("Canal não configurado para esta marca");
      await drain();
      return Response.json({ ok: true });
    }
    if (typeof b.id !== "string") return error("Selecione o lead");
    const l = await prisma.lead.findFirst({
      where: { brand, id: b.id, ...(!admin ? { assignedToId: user.id } : {}) },
      include: { project: true },
    });
    if (!l) return error("Assuma o lead antes de continuar", 403);
    const p = l.project;
    if (b.action === "audit") {
      if (!l.websiteUrl || !process.env.PAGESPEED_API_KEY)
        return error("Cadastre o site e configure PAGESPEED_API_KEY no servidor.");
      const site = new URL(l.websiteUrl);
      if (
        !["http:", "https:"].includes(site.protocol) ||
        !site.hostname.includes(".") ||
        site.username ||
        site.password
      )
        return error("Site inválido");
      const params = new URLSearchParams({
        url: site.origin,
        strategy: "mobile",
        key: process.env.PAGESPEED_API_KEY,
      });
      const res = await fetch("https://www.googleapis.com/pagespeedonline/v5/runPagespeed?" + params, {
        signal: AbortSignal.timeout(45000),
      });
      const score = res.ok ? (await res.json()).lighthouseResult?.categories?.performance?.score : null;
      if (typeof score !== "number") return error("Auditoria indisponível para este domínio.");
      const tags = z
        .array(z.string())
        .catch([])
        .parse(JSON.parse(l.difficulties))
        .filter((s) => !s.includes("PageSpeed"));
      const result =
        (score < 0.5 ? "Problema técnico · " : "") + "PageSpeed móvel " + Math.round(score * 100) + "/100";
      await prisma.lead.update({
        where: { id: l.id, brand },
        data: { difficulties: JSON.stringify([...tags, result]) },
      });
      return Response.json({ result });
    }
    if (b.action === "demo") await demo(l);
    else if (b.action === "reply") {
      const body = z.string().trim().min(1).max(3000).parse(b.body);
      await sendCloud(brand, l.id, mobile(l.phone), body);
    } else if (b.action === "contract" && l.status === "FECHADO" && !p) {
      const data = contract.parse(b);
      if (data.due > data.end) return error("Vencimento posterior ao fim");
      await prisma.customerProject.create({
        data: { ...data, leadId: l.id, token: token(), expires: expiry() },
      });
    } else if (p && b.action === "rotate")
      await prisma.customerProject.update({
        where: { id: p.id },
        data: { token: token(), expires: expiry() },
      });
    else if (p && b.action === "stage")
      await prisma.customerProject.update({
        where: { id: p.id },
        data: { stage: z.enum(stages).parse(b.stage) },
      });
    else if (p && b.action === "resolve" && typeof b.ticket === "string")
      await prisma.supportTicket.updateMany({
        where: { id: b.ticket, projectId: p.id },
        data: { closed: true },
      });
    else if (p && b.action === "paid" && p.accepted && p.due <= p.end && b.due === p.due.toISOString()) {
      await prisma.customerProject.update({
        where: { id: p.id, due: p.due },
        data: {
          payments: { create: { amount: p.monthly, due: p.due } },
          due: nextMonth(p.due),
        },
      });
    } else return error("Operação não disponível. Atualize os dados.");
    return Response.json({ ok: true });
  } catch (e) {
    if (
      b.action === "reply" &&
      e instanceof Error &&
      ["Canal indisponível", "Contato não autorizado", "Janela de atendimento encerrada"].includes(e.message)
    )
      return error(e.message);
    return error(
      b.action === "reply"
        ? "Sem confirmação. Confira a Meta antes de reenviar."
        : "Não foi possível concluir. Confira os dados e atualize a página.",
      422,
    );
  }
}
