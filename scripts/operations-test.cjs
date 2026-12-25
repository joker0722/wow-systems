const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createRequire } = require("node:module");
const { qualify, pix, nextMonth } = require("../src/lib/operations.ts");
const folder = process.argv[2];
const tools = createRequire(join(folder, "package.json"));
const { PGlite } = tools("@electric-sql/pglite");
const { PGLiteSocketServer } = tools("@electric-sql/pglite-socket");
async function main() {
  const score = qualify(
    {
      phone: "+55 11 91234-5678",
      hasWebsite: false,
      notes: "Google Maps: 4.7★ (71 avaliações)",
      difficulties: "[]",
      niche: "Academia",
      websiteUrl: null,
    },
    ["academia"],
  );
  assert.equal(score.score, 90);
  assert.equal(
    nextMonth(new Date("2028-01-31")).toISOString().slice(0, 10),
    "2028-02-29",
  );
  assert.equal(pix("", "", "", 100, "abc"), "");
  assert.match(
    pix("test@example.com", "WOW", "Sao Paulo", 100, "abc"),
    /54041\.00.*6304[0-9A-F]{4}$/,
  );
  const db = await PGlite.create();
  await db.exec(readFileSync(join(folder, "test.sql"), "utf8"));
  const server = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 55479 });
  await server.start();
  process.env.DATABASE_URL =
    "postgresql://postgres:postgres@127.0.0.1:55479/postgres?connection_limit=1&pool_timeout=60";
  delete process.env.POSTGRES_PRISMA_URL;
  delete process.env.DATABASE_URL_POOLED;
  const { prisma } = require("../src/lib/prisma.ts");
  try {
    const actor = { id: "u", role: "ADMIN", activeBrand: "WOW" };
    const auth = require.resolve("../src/lib/auth.ts");
    require.cache[auth] = {
      exports: { requireAuth: async () => ({ user: actor, error: null }) },
      loaded: true,
    };
    const api = require("../src/app/api/operations/route.ts");
    const portal = require("../src/app/api/cliente/route.ts");
    const post = (route, data) =>
      route.POST(
        new Request("https://example.org/api", {
          method: "POST",
          headers: { host: "example.org", origin: "https://example.org" },
          body: JSON.stringify(data),
        }),
      );
    const get = async () => await (await api.GET()).json();
    const l = await prisma.lead.create({
      data: {
        companyName: "A",
        phone: "11912345678",
        city: "SP",
        niche: "Academia",
        status: "FECHADO",
      },
    });
    await prisma.lead.create({
      data: {
        companyName: "B",
        phone: "11912345679",
        city: "SP",
        niche: "Academia",
        brand: "VENDRA",
      },
    });
    assert.equal((await get()).leads.length, 1);
    const id = l.id,
      due = "2027-01-10T00:00:00.000Z";
    assert.equal(
      (
        await post(api, {
          action: "contract",
          id,
          monthly: 9900,
          terms: "Teste de contrato",
          due,
          end: "2027-11-10T00:00:00.000Z",
        })
      ).status,
      200,
    );
    const token = (await get()).leads[0].project.token;
    assert.equal(
      (await post(portal, { action: "accept", token, body: "Teste Usuário" }))
        .status,
      204,
    );
    assert.equal(
      (await post(portal, { action: "accept", token, body: "Outro nome" }))
        .status,
      400,
    );
    assert.equal(
      (await post(portal, { action: "ticket", token, body: "Revisar layout" }))
        .status,
      204,
    );
    assert.equal((await post(api, { id, action: "paid", due })).status, 200);
    assert.notEqual((await post(api, { id, action: "paid", due })).status, 200);
    assert.equal((await get()).leads[0].project.payments.length, 1);
    assert.equal((await post(api, { id, action: "rotate" })).status, 200);
    assert.equal(
      (await post(portal, { action: "ticket", token, body: "Outro pedido" }))
        .status,
      400,
    );
    actor.role = "VENDEDOR";
    assert.equal((await get()).leads.length, 0);
    assert.equal((await post(api, { id, action: "rotate" })).status, 403);
    const seller = await prisma.user.create({
      data: { name: "Teste", pinHash: "test", pinLookup: "test" },
    });
    actor.id = seller.id;
    const trial = await prisma.lead.create({
      data: {
        companyName: "C",
        phone: "11999887766",
        city: "SP",
        niche: "Teste",
      },
    });
    const cfg = await require("../src/services/automation.ts").config("WOW");
    await prisma.appSetting.create({
      data: {
        key: "operations_WOW",
        value: JSON.stringify({ ...cfg, assign: true }),
      },
    });
    Object.assign(process.env, {
      WA_SECRET: "test",
      WA_TOKEN: "fake",
      WA_BRAND: "WOW",
      WA_PHONE_ID: "123",
      WA_VERIFY: "test",
      WA_TEMPLATE: "approved",
      WA_SITE_TEMPLATE: "",
      WA_CONSENTS: '{"5511999887766":"teste"}',
      WA_DAILY_LIMIT: "5",
    });
    let sends = 0;
    global.fetch = async () =>
      Response.json({ messages: [{ id: "m" + ++sends }] });
    const wa = require("../src/lib/whatsapp.ts");
    await wa.dispatch([trial.id]);
    await wa.dispatch([trial.id]);
    assert.equal(sends, 1);
    const hook = require("../src/app/api/whatsapp/webhook/route.ts");
    async function receive(id, text) {
      const value = {
        metadata: { phone_number_id: "123" },
        statuses: [
          { id: "m1", status: "read" },
          { id: "m1", status: "sent" },
        ],
        messages: [
          {
            from: "5511999887766",
            id,
            text: { body: text },
            timestamp: String(Math.floor(Date.now() / 1000)),
          },
        ],
      };
      const body = JSON.stringify({ entry: [{ changes: [{ value }] }] });
      const signature = require("node:crypto")
        .createHmac("sha256", "test")
        .update(body)
        .digest("hex");
      assert.equal(
        (
          await hook.POST(
            new Request("https://example.org", {
              method: "POST",
              body,
              headers: { "x-hub-signature-256": "sha256=" + signature },
            }),
          )
        ).status,
        200,
      );
    }
    await receive("r1", "Quero saber mais");
    const owned = (await get()).leads[0];
    assert.equal(owned.assignedToId, seller.id);
    assert.equal(owned.thread[0].state, "READ");
    assert.equal(
      (await post(api, { action: "reply", id: trial.id, body: "Olá" })).status,
      200,
    );
    await receive("r2", "SAIR");
    assert.equal(
      (await post(api, { action: "reply", id: trial.id, body: "Olá" })).status,
      400,
    );
    assert.equal(sends, 2);
    console.log("Operações OK");
  } finally {
    await prisma.$disconnect();
    await server.stop();
    await db.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
