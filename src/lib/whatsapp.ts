import { prisma } from "@/lib/prisma";
import { runSalesCopilotWithGemini } from "@/lib/gemini";

export function mobile(input: string) {
  const digits = input.replace(/\D/g, "");
  return /^(55)?[1-9]\d9\d{8}$/.test(digits) ? "55" + digits.slice(-11) : "";
}

export function consent(phone: string) {
  let list: unknown;
  try {
    list = JSON.parse(process.env.WA_CONSENTS || "{}");
  } catch {
    return undefined;
  }
  if (!list || typeof list !== "object") return;
  const proof = (list as Record<string, unknown>)[phone];
  return typeof proof === "string" && proof.trim() ? proof : undefined;
}

export async function enqueue(ids: string[]) {
  if (!process.env.WA_BRAND || !process.env.WA_TOKEN || !process.env.WA_TEMPLATE) return;
  const leads = await prisma.lead.findMany({
    where: { brand: process.env.WA_BRAND, id: { in: ids }, status: "DISPONIVEL", assignedToId: null },
  });
  const data = leads.flatMap((l) => {
    const phone = mobile(l.phone);
    const proof = phone && consent(phone);
    return proof ? [{ brand: l.brand, leadId: l.id, phone, consent: proof }] : [];
  });
  if (data.length) await prisma.whatsAppDispatch.createMany({ data, skipDuplicates: true });
}

export async function dispatch(ids: string[]) {
  await enqueue(ids);
  await drain();
}

export async function drain() {
  const { WA_TOKEN, WA_PHONE_ID, WA_TEMPLATE, WA_BRAND, WA_SITE_TEMPLATE, WA_SECRET, WA_VERIFY } =
    process.env;
  if (!WA_BRAND || !WA_SECRET || !WA_VERIFY || !WA_TOKEN || !WA_PHONE_ID || !WA_TEMPLATE) return;
  const max = Number(process.env.WA_DAILY_LIMIT || 25);
  if (!Number.isInteger(max) || max < 1) return;
  const since = new Date();
  since.setUTCHours(0, 0, 0, 0);
  const sent = await prisma.cloudMessage.count({
    where: { brand: WA_BRAND, createdAt: { gte: since }, body: { startsWith: "Modelo · " } },
  });
  if (sent >= max) return;
  const pending = await prisma.whatsAppDispatch.findMany({
    where: { brand: WA_BRAND, state: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: Math.min(5, max - sent),
  });
  const leads = await prisma.lead.findMany({
    where: { id: { in: pending.map((p) => p.leadId) }, brand: WA_BRAND },
  });
  for (const p of pending) {
    if (!consent(p.phone) || !leads.some((l) => l.id === p.leadId && mobile(l.phone) === p.phone))
      await prisma.whatsAppDispatch.updateMany({
        where: { id: p.id, state: "PENDING" },
        data: { state: "CANCELLED" },
      });
  }
  for (const lead of leads) {
    const phone = mobile(lead.phone);
    const proof = phone && consent(phone);
    if (!proof) continue;
    if (!pending.some((p) => p.leadId === lead.id && p.phone === phone)) continue;
    const where = { leadId: lead.id, phone };
    let name = WA_TEMPLATE;
    if (WA_SITE_TEMPLATE) {
      const choice = await runSalesCopilotWithGemini({
        mode: "custom",
        sellerName: "Equipe",
        brandName: lead.brand,
        prompt:
          "Escolha SITE ou GERAL para o primeiro contato. Responda apenas com uma palavra. Dados: " +
          JSON.stringify({ nicho: lead.niche, site: lead.hasWebsite }),
      }).catch(() => "");
      if (choice.trim() === "SITE") name = WA_SITE_TEMPLATE;
    }
    const valid = await prisma.lead.count({
      where: {
        id: lead.id,
        brand: lead.brand,
        phone: lead.phone,
        assignedToId: null,
        status: "DISPONIVEL",
      },
    });
    if (!valid) {
      await prisma.whatsAppDispatch.updateMany({
        where: { ...where, state: "PENDING" },
        data: { state: "CANCELLED" },
      });
      continue;
    }
    const claimed = await prisma.whatsAppDispatch.updateMany({
      where: { ...where, state: "PENDING" },
      data: { state: "SENDING" },
    });
    if (!claimed.count) continue;
    let state = "UNKNOWN";
    let messageId: string | undefined;
    try {
      const response = await fetch("https://graph.facebook.com/v25.0/" + WA_PHONE_ID + "/messages", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: { Authorization: "Bearer " + WA_TOKEN, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: phone,
          type: "template",
          template: { name, language: { code: "pt_BR" } },
        }),
      });
      if (response.ok) {
        messageId = (await response.json()).messages?.[0]?.id;
        if (messageId) state = "ACCEPTED";
      } else if (response.status < 500) state = "FAILED";
    } catch {
      /* A Meta pode ter aceitado antes do timeout. */
    }
    await prisma.$transaction([
      ...(messageId
        ? [
            prisma.cloudMessage.create({
              data: { id: messageId, brand: lead.brand, leadId: lead.id, state, body: "Modelo · " + name },
            }),
          ]
        : []),
      prisma.whatsAppDispatch.updateMany({
        where: { ...where, state: "SENDING" },
        data: { state, messageId },
      }),
      prisma.leadActivity.create({
        data: {
          leadId: lead.id,
          type: "WA_SEND",
          description:
            "WhatsApp · " +
            name +
            " · " +
            ({ ACCEPTED: "aceito pela Meta", FAILED: "recusado pela Meta" }[state] ||
              "verificar envio na Meta"),
        },
      }),
    ]);
  }
}
