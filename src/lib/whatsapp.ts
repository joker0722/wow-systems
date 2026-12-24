import { prisma } from "@/lib/prisma";
import { runSalesCopilotWithGemini } from "@/lib/gemini";

export function mobile(input: string) {
  const digits = input.replace(/\D/g, "");
  return /^(55)?[1-9]\d9\d{8}$/.test(digits) ? "55" + digits.slice(-11) : "";
}

function consent(phone: string) {
  const list: unknown = JSON.parse(process.env.WA_CONSENTS || "{}");
  if (!list || typeof list !== "object") return;
  const proof = (list as Record<string, unknown>)[phone];
  return typeof proof === "string" && proof.trim() ? proof : undefined;
}

export async function dispatch(ids: string[]) {
  const { WA_TOKEN, WA_PHONE_ID, WA_TEMPLATE, WA_BRAND, WA_SITE_TEMPLATE, WA_SECRET, WA_VERIFY } = process.env;
  if (!WA_BRAND || !WA_SECRET || !WA_VERIFY || !WA_TOKEN || !WA_PHONE_ID || !WA_TEMPLATE) return;
  const leads = await prisma.lead.findMany({
    where: { id: { in: ids }, brand: WA_BRAND, status: "DISPONIVEL", assignedToId: null },
  });
  for (const lead of leads) {
    const phone = mobile(lead.phone);
    const proof = phone && consent(phone);
    if (!proof) continue;
    const data = { brand: lead.brand, phone, leadId: lead.id, consent: proof };
    const inserted = await prisma.whatsAppDispatch.createMany({ data: [data], skipDuplicates: true });
    if (!inserted.count) continue;
    const where = { leadId: lead.id, phone };
    let name = WA_TEMPLATE;
    if (WA_SITE_TEMPLATE) {
      const choice = await runSalesCopilotWithGemini({
        mode: "custom", sellerName: "Equipe", brandName: lead.brand,
        prompt: "Escolha SITE ou GERAL para o primeiro contato. Responda apenas com uma palavra. Dados: " +
          JSON.stringify({ nicho: lead.niche, site: lead.hasWebsite }),
      }).catch(() => "");
      if (choice.trim() === "SITE") name = WA_SITE_TEMPLATE;
    }
    const valid = await prisma.lead.count({ where: {
      id: lead.id, brand: lead.brand, phone: lead.phone, assignedToId: null, status: "DISPONIVEL",
    }});
    if (!valid) {
      await prisma.whatsAppDispatch.updateMany({ where, data: { state: "CANCELLED" } });
      continue;
    }
    const claimed = await prisma.whatsAppDispatch.updateMany({
      where: { ...where, state: "PENDING" }, data: { state: "SENDING" },
    });
    if (!claimed.count) continue;
    let state = "UNKNOWN";
    let messageId: string | undefined;
    try {
      const response = await fetch("https://graph.facebook.com/v25.0/" + WA_PHONE_ID + "/messages", {
        method: "POST", signal: AbortSignal.timeout(8000),
        headers: { Authorization: "Bearer " + WA_TOKEN, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: phone, type: "template",
          template: { name, language: { code: "pt_BR" } } }),
      });
      if (response.ok) {
        messageId = (await response.json()).messages?.[0]?.id;
        if (messageId) state = "ACCEPTED";
      } else if (response.status < 500) state = "FAILED";
    } catch { /* A Meta pode ter aceitado antes do timeout. */ }
    await prisma.$transaction([
      prisma.whatsAppDispatch.updateMany({ where: { ...where, state: "SENDING" }, data: { state, messageId } }),
      prisma.leadActivity.create({ data: { leadId: lead.id, type: "WA_SEND",
        description: "WhatsApp · " + name + " · " + ({ ACCEPTED: "aceito pela Meta", FAILED: "recusado pela Meta" }[state] || "verificar envio na Meta") } }),
    ]);
  }
}
