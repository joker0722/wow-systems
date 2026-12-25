import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mobile, dispatch } from "../src/lib/whatsapp";
import { GET, POST } from "../src/app/api/whatsapp/webhook/route";
import { prisma } from "../src/lib/prisma";

async function main() {
  assert.equal(mobile("(11) 91234-5678"), "5511912345678");
  assert.equal(mobile("1133334444"), "");
  Object.assign(process.env, {
    WA_BRAND: "WOW",
    WA_PHONE_ID: "123",
    WA_SECRET: "test",
    WA_VERIFY: "challenge",
    WA_TOKEN: "fake",
    WA_TEMPLATE: "ola",
    WA_SITE_TEMPLATE: "",
    WA_CONSENTS: '{"5511912345678":"teste"}',
  });
  const url = "https://example.org/?hub.mode=subscribe&hub.verify_token=challenge&hub.challenge=42";
  assert.equal(await GET(new Request(url)).text(), "42");
  assert.equal((await POST(new Request(url))).status, 403);
  const lead = { id: "l", phone: "11912345678", brand: "WOW" };
  let sends = 0,
    replies = 0,
    claimed = false,
    received = false;
  global.fetch = async () => {
    sends++;
    return Response.json({ messages: [{ id: "m" }] });
  };
  const tx = {
    whatsAppDispatch: { updateMany: () => ({ count: 1 }) },
    whatsAppEvent: { createMany: () => ({ count: received ? 0 : Number((received = true)) }) },
    lead: { findFirst: () => lead },
    leadActivity: { create: () => replies++ },
  };
  Object.assign(prisma, {
    cloudMessage: { create: () => null, count: () => 0 },
    appSetting: { findUnique: () => null },
    $transaction: async (arg: unknown) => (typeof arg === "function" ? arg(tx) : null),
    lead: { findMany: () => [lead, { ...lead, phone: "11999999999" }], count: () => 1 },
    whatsAppDispatch: {
      createMany: ({ data }: { data: unknown[] }) => {
        assert.equal(data.length, 1);
        return { count: 1 };
      },
      findMany: () => (claimed ? [] : ((claimed = true), [{ id: "d", phone: "5511912345678", leadId: "l" }])),
      updateMany: () => ({ count: 1 }),
      findUnique: () => ({ leadId: "l" }),
    },
    leadActivity: { create: () => null },
  });
  await dispatch(["l"]);
  await dispatch(["l"]);
  assert.equal(sends, 1);
  const value = {
    metadata: { phone_number_id: "123" },
    messages: [{ id: "r", from: "5511912345678", text: { body: "Olá" } }],
  };
  const body = JSON.stringify({ entry: [{ changes: [{ value }] }] });
  const headers = {
    "x-hub-signature-256": "sha256=" + createHmac("sha256", "test").update(body).digest("hex"),
  };
  for (let i = 0; i < 2; i++) await POST(new Request(url, { method: "POST", headers, body }));
  assert.equal(replies, 1);
  console.log("WhatsApp OK");
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
