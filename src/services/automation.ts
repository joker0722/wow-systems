import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { searchOsmRealLeads } from "@/lib/osm-places";
import { searchGooglePlacesLeads } from "@/lib/google-places";
import { filterOutExistingLeads } from "./prospecting";
import { mobile, consent, enqueue, drain } from "@/lib/whatsapp";
import { settingsKey } from "@/lib/operations";
import { randomUUID } from "node:crypto";
import type { BrandKey } from "@/lib/brand";
import { sanitizeOptionalUrl } from "@/lib/security";
import { runSalesCopilotWithGemini } from "@/lib/gemini";

export const configSchema = z.object({
  city: z.string().trim().max(80),
  state: z.string().regex(/^[A-Z]{2}$/),
  niche: z.string().trim().max(80),
  source: z.enum(["OSM", "Google"]),
  count: z.number().int().min(1).max(20),
  daily: z.boolean(),
  demos: z.boolean(),
  assign: z.boolean(),
  summary: z.boolean(),
  priority: z.string().max(400),
  prices: z.string().max(700),
});
export type Config = z.infer<typeof configSchema>;
export async function config(brand: string): Promise<Config> {
  const row = await prisma.appSetting.findUnique({ where: { key: settingsKey(brand) } });
  return row
    ? configSchema.parse(JSON.parse(row.value))
    : {
        city: "",
        state: "SP",
        niche: "",
        source: "OSM",
        count: 5,
        daily: false,
        demos: false,
        assign: false,
        summary: false,
        priority: "",
        prices: "",
      };
}
export async function demo(lead: {
  id: string;
  brand: string;
  companyName: string;
  niche: string;
  city: string;
  phone: string;
}) {
  const templateType = /restaurante|pizza|lanche|comida/i.test(lead.niche)
    ? "DELIVERY"
    : /clínica|barbear|salão|dentista|estética/i.test(lead.niche)
      ? "AGENDAMENTO"
      : "CATALOGO_ORCAMENTO";
  return prisma.sitePreview.create({
    data: {
      brand: lead.brand,
      leadId: lead.id,
      slug: randomUUID(),
      companyName: lead.companyName,
      templateType,
      city: lead.city,
      phone: lead.phone,
      tagline: lead.niche + " em " + lead.city,
    },
  });
}
export async function prospect(brand: BrandKey, c: Config) {
  if (!c.city || !c.niche) throw Error("Informe cidade e nicho");
  const data = { brand, region: [c.city, c.state, c.niche, c.source].join(" · "), result: "Em execução" };
  const run = await prisma.prospectRun.create({ data });
  try {
    const search = c.source === "Google" ? searchGooglePlacesLeads : searchOsmRealLeads;
    const candidates = await search({ ...c, cities: [c.city], onlyWhatsApp: true });
    const { fresh } = await filterOutExistingLeads(candidates, brand);
    const unique = new Map(fresh.filter((l) => mobile(l.phone)).map((l) => [mobile(l.phone), l]));
    const rows = Array.from(unique.values())
      .slice(0, c.count)
      .map((l) => ({
        brand,
        companyName: l.companyName,
        phone: mobile(l.phone),
        city: l.city,
        state: l.state,
        niche: l.niche,
        websiteUrl: sanitizeOptionalUrl(l.websiteUrl),
        hasWebsite: l.hasWebsite,
        notes: l.notes,
        address: l.address,
        googleMapsUrl: sanitizeOptionalUrl(l.googleMapsUrl),
        difficulties: JSON.stringify(l.difficulties),
      }));
    const created = rows.length ? await prisma.lead.createManyAndReturn({ data: rows }) : [];
    if (c.demos) await Promise.all(created.filter((l) => !l.hasWebsite).map(demo));
    await enqueue(created.map((l) => l.id));
    const result = created.length + " novos de " + candidates.length + " encontrados";
    await prisma.prospectRun.update({ where: { id: run.id }, data: { result } });
    return result;
  } catch (e) {
    await prisma.prospectRun.update({
      where: { id: run.id },
      data: { result: "Falha • confira fonte, credenciais e importações parciais" },
    });
    throw e;
  }
}
export async function sendCloud(
  brand: string,
  leadId: string,
  phone: string,
  body: string,
  template = false,
) {
  const { WA_BRAND, WA_TOKEN, WA_PHONE_ID } = process.env;
  if (brand !== WA_BRAND || !WA_TOKEN || !WA_PHONE_ID) throw Error("Canal indisponível");
  const row = await prisma.whatsAppDispatch.findUnique({ where: { brand_phone: { brand, phone } } });
  if (!row || row.leadId !== leadId || row.state === "STOPPED" || !consent(phone))
    throw Error("Contato não autorizado");
  if (!template && (!row.lastInbound || Date.now() - row.lastInbound.getTime() >= 86400000))
    throw Error("Janela de atendimento encerrada");
  if (template && (!process.env.WA_FOLLOWUP_TEMPLATE || body !== process.env.WA_FOLLOWUP_TEMPLATE))
    throw Error("Modelo inválido");
  const payload = template
    ? { type: "template", template: { name: body, language: { code: "pt_BR" } } }
    : { type: "text", text: { body } };
  const response = await fetch("https://graph.facebook.com/v25.0/" + WA_PHONE_ID + "/messages", {
    method: "POST",
    headers: { Authorization: "Bearer " + WA_TOKEN, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: phone, ...payload }),
    signal: AbortSignal.timeout(9000),
  });
  const id = response.ok ? (await response.json()).messages?.[0]?.id : null;
  if (!id) throw Error("Envio sem confirmação. Verifique a Meta antes de repetir.");
  await prisma.$transaction([
    prisma.cloudMessage.create({ data: { id, brand, leadId, state: "ACCEPTED", body } }),
    prisma.leadActivity.create({ data: { leadId, type: "WA_SEND", description: "WhatsApp · " + body } }),
  ]);
}
export async function daily() {
  for (const brand of ["WOW", "VENDRA"] as const) {
    const c = await config(brand);
    if (c.daily) await prospect(brand, c).catch(() => console.error("Falha na busca", brand));
    if (c.summary) {
      const now = new Date();
      const [late, negotiating, replies] = await Promise.all([
        prisma.lead.count({
          where: { brand, nextFollowUpAt: { lte: now }, status: { notIn: ["PERDIDO", "FECHADO"] } },
        }),
        prisma.lead.count({ where: { brand, status: "NEGOCIACAO" } }),
        prisma.leadActivity.count({
          where: { lead: { brand }, type: "WA_REPLY", createdAt: { gte: new Date(Date.now() - 86400000) } },
        }),
      ]);
      const result = await runSalesCopilotWithGemini({
        mode: "custom",
        brandName: brand,
        sellerName: "Gestão",
        prompt:
          "Resuma o dia em até 3 linhas e sugira prioridades. Retornos vencidos: " +
          late +
          ", negociações: " +
          negotiating +
          ", respostas em 24h: " +
          replies,
      }).catch(() => "Gemini indisponível");
      await prisma.prospectRun.create({ data: { brand, region: "Resumo diário", result } });
    }
  }
  await drain();
  const { WA_BRAND: brand, WA_FOLLOWUP_TEMPLATE: template } = process.env;
  if (!brand || !template || process.env.WA_AUTO_FOLLOWUP !== "true") return;
  const rows = await prisma.whatsAppDispatch.findMany({
    where: {
      brand,
      state: "ACCEPTED",
      followUpSent: null,
      lastInbound: null,
      createdAt: { lte: new Date(Date.now() - 3 * 86400000), gte: new Date(Date.now() - 7 * 86400000) },
    },
    take: 5,
  });
  for (const r of rows) {
    const l = await prisma.lead.findFirst({
      where: { brand, id: r.leadId, status: "DISPONIVEL", assignedToId: null },
    });
    if (!l || mobile(l.phone) !== r.phone || !consent(r.phone)) continue;
    const delivered = await prisma.cloudMessage.count({
      where: { leadId: l.id, brand, state: { in: ["DELIVERED", "READ"] } },
    });
    if (!delivered) continue;
    const claim = await prisma.whatsAppDispatch.updateMany({
      where: { id: r.id, state: "ACCEPTED", lastInbound: null, followUpSent: null },
      data: { followUpSent: new Date() },
    });
    if (claim.count)
      await sendCloud(brand, l.id, r.phone, template, true).catch(() =>
        prisma.leadActivity.create({
          data: {
            leadId: l.id,
            type: "WA_ERROR",
            description: "Retorno sem confirmação. Verificar na Meta.",
          },
        }),
      );
  }
}
