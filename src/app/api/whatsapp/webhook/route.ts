import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { config } from "@/services/automation";
import { mobile } from "@/lib/whatsapp";

export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  if (
    !process.env.WA_VERIFY ||
    q.get("hub.mode") !== "subscribe" ||
    q.get("hub.verify_token") !== process.env.WA_VERIFY
  )
    return new Response(null, { status: 403 });
  return new Response(q.get("hub.challenge"), { headers: { "Content-Type": "text/plain" } });
}

export async function POST(req: Request) {
  const { WA_SECRET, WA_PHONE_ID, WA_BRAND } = process.env;
  if (!WA_SECRET || !WA_PHONE_ID || !WA_BRAND) return new Response(null, { status: 503 });
  const raw = Buffer.from(await req.arrayBuffer());
  const expected = Buffer.from("sha256=" + createHmac("sha256", WA_SECRET).update(raw).digest("hex"));
  const signature = Buffer.from(req.headers.get("x-hub-signature-256") || "");
  if (signature.length !== expected.length || !timingSafeEqual(signature, expected))
    return new Response(null, { status: 403 });
  for (const entry of JSON.parse(raw.toString()).entry ?? []) {
    for (const { value } of entry.changes ?? []) {
      if (value?.metadata?.phone_number_id !== WA_PHONE_ID) continue;
      for (const status of value.statuses ?? []) {
        const states: Record<string, string[]> = {
          sent: ["ACCEPTED"],
          delivered: ["ACCEPTED", "SENT"],
          read: ["ACCEPTED", "SENT", "DELIVERED"],
          failed: ["ACCEPTED", "SENT"],
        };
        if (!status.id || !Object.hasOwn(states, status.status)) continue;
        await prisma.cloudMessage.updateMany({
          where: { brand: WA_BRAND, id: status.id, state: { in: states[status.status] } },
          data: { state: status.status.toUpperCase() },
        });
        if (status.status === "failed")
          await prisma.whatsAppDispatch.updateMany({
            where: { brand: WA_BRAND, messageId: status.id, state: "ACCEPTED" },
            data: { state: "FAILED" },
          });
      }
      for (const msg of value.messages ?? []) {
        const phone = mobile(msg.from || "");
        if (!phone || !msg.id) continue;
        const where = { brand_phone: { brand: WA_BRAND, phone } };
        const sent = await prisma.whatsAppDispatch.findUnique({ where });
        if (!sent) continue;
        const body = String(
          msg.text?.body || msg.button?.text || msg.interactive?.button_reply?.title || "[" + msg.type + "]",
        ).trim();
        const auto = (await config(WA_BRAND)).assign;
        const timestamp = Number(msg.timestamp) * 1000;
        const at = new Date(Number.isFinite(timestamp) ? Math.min(timestamp, Date.now()) : 0);
        await prisma.$transaction(async (tx) => {
          const event = await tx.whatsAppEvent.createMany({ data: [{ id: msg.id }], skipDuplicates: true });
          if (!event.count) return;
          await tx.whatsAppDispatch.updateMany({
            where: { id: sent.id, OR: [{ lastInbound: null }, { lastInbound: { lt: at } }] },
            data: { lastInbound: at },
          });
          const stop = /^(sair|stop|cancelar|pare|parar|remover|não quero receber|descadastrar)\b/i.test(
            body,
          );
          if (stop) await tx.whatsAppDispatch.update({ where, data: { state: "STOPPED" } });
          const lead = await tx.lead.findFirst({ where: { id: sent.leadId, brand: WA_BRAND } });
          if (!lead || mobile(lead.phone) !== phone) return;
          if (
            auto &&
            !stop &&
            sent.state !== "STOPPED" &&
            lead.status === "DISPONIVEL" &&
            !lead.assignedToId
          ) {
            const sellers = await tx.user.findMany({
              where: { active: true, role: "VENDEDOR", brandAccess: { in: [WA_BRAND, "BOTH"] } },
              select: {
                id: true,
                _count: {
                  select: {
                    leads: { where: { brand: WA_BRAND, status: { notIn: ["PERDIDO", "FECHADO"] } } },
                  },
                },
              },
            });
            const seller = sellers.sort((a, b) => a._count.leads - b._count.leads)[0];
            if (seller)
              await tx.lead.updateMany({
                where: { id: lead.id, assignedToId: null, status: "DISPONIVEL" },
                data: {
                  assignedToId: seller.id,
                  assignedAt: new Date(),
                  contactedAt: new Date(),
                  status: "CONTATADO",
                  nextFollowUpAt: new Date(),
                  followUpNote: "Responder WhatsApp",
                },
              });
          }
          await tx.leadActivity.create({
            data: { leadId: lead.id, type: "WA_REPLY", description: "WhatsApp · " + body.slice(0, 4096) },
          });
        });
      }
    }
  }
  return new Response("OK");
}
