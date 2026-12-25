import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/prisma";
import {
  buildPresetSketchBlueprint,
  DEFAULT_REVIEW_CHECKLIST,
  OFFER_CATALOG_TEMPLATES,
  switchBlueprintTemplate,
} from "../src/lib/sketch-blueprint";

async function main() {
  console.log("\n=== WOW Systems — Testes Isolados das APIs de Esboço & Origem de Leads ===\n");

  // Simula usuário autenticado sem tocar no banco real
  let mockUser: {
    id: string;
    name: string;
    role: "ADMIN" | "VENDEDOR";
    brandAccess: "WOW" | "VENDRA" | "BOTH";
    activeBrand: "WOW" | "VENDRA";
    dailyGoal: number;
  } = {
    id: "seller-fake-1",
    name: "Vendedor Fictício",
    role: "VENDEDOR",
    brandAccess: "WOW",
    activeBrand: "WOW",
    dailyGoal: 25,
  };

  // Armazenamento em memória 100% isolado
  const previewStore = new Map<string, Record<string, unknown>>();
  const leadStore: Array<Record<string, unknown>> = [];

  // Mock de prisma em memória (padrão já usado em scripts/whatsapp-test.ts)
  Object.assign(prisma, {
    user: {
      findUnique: async () => ({
        ...mockUser,
        active: true,
        tokenVersion: 1,
      }),
    },
    sitePreview: {
      findMany: async () => Array.from(previewStore.values()),
      findUnique: async ({ where }: { where: { id?: string; slug?: string } }) => {
        if (where.id) return previewStore.get(where.id) ?? null;
        if (where.slug) {
          return Array.from(previewStore.values()).find((p) => p.slug === where.slug) ?? null;
        }
        return null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = {
          id: `prev-${previewStore.size + 1}`,
          createdAt: new Date().toISOString(),
          views: 0,
          clicks: 0,
          lead: null,
          ...data,
        };
        previewStore.set(String(row.id), row);
        return row;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const curr = previewStore.get(where.id);
        if (!curr) throw new Error("Not found");
        const updated = { ...curr, ...data };
        previewStore.set(where.id, updated);
        return updated;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const curr = previewStore.get(where.id);
        previewStore.delete(where.id);
        return curr;
      },
    },
    lead: {
      findUnique: async () => null,
      findMany: async () => leadStore,
      createManyAndReturn: async ({ data }: { data: Array<Record<string, unknown>> }) => {
        const created = data.map((row, idx) => ({
          id: `lead-fake-${leadStore.length + idx + 1}`,
          ...row,
        }));
        leadStore.push(...created);
        return created;
      },
    },
    appSetting: {
      findUnique: async () => null,
    },
    ipRateLimit: {
      findUnique: async () => null,
      upsert: async () => null,
    },
  });

  // Injeta mock leve de requireAuth/requireAdmin no cache de módulo (padrão usado em scripts/operations-test.cjs)
  const authPath = require.resolve("../src/lib/auth.ts");
  require.cache[authPath] = {
    id: authPath,
    filename: authPath,
    loaded: true,
    exports: {
      requireAuth: async () => ({ user: mockUser, error: null }),
      requireAdmin: async () =>
        mockUser.role === "ADMIN"
          ? { user: mockUser, error: null }
          : { user: null, error: new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 }) },
    },
  } as NodeJS.Module;

  const previewsRoute = require("../src/app/api/previews/route.ts") as typeof import("../src/app/api/previews/route");
  const previewByIdRoute = require("../src/app/api/previews/[id]/route.ts") as typeof import("../src/app/api/previews/[id]/route");
  const importRoute = require("../src/app/api/ai/prospect/import/route.ts") as typeof import("../src/app/api/ai/prospect/import/route");

  const makeReq = (
    url: string,
    method: string,
    body?: unknown,
    origin = "https://wowsystems.vercel.app"
  ) =>
    new NextRequest(url, {
      method,
      headers: {
        host: "wowsystems.vercel.app",
        origin,
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

  let passed = 0;
  async function test(name: string, fn: () => Promise<void>) {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  }

  // 1. Bloqueio de publicação sem revisão humana 5/5 quando requireHumanReview: true
  const pizzariaBp = buildPresetSketchBlueprint({
    businessName: "Pizzaria Forno Fictício",
    niche: "Pizzaria Artesanal",
    city: "Americana - SP",
    phone: "19991234567",
    demandType: "DELIVERY",
    themeMode: "warm",
    primaryColor: "#D97706",
    secondaryColor: "#991B1B",
    catalogTemplateId: OFFER_CATALOG_TEMPLATES[0].id,
  });

  await test("1. POST /api/previews bloqueia publicação (400) quando revisão humana está incompleta", async () => {
    const res = await previewsRoute.POST(
      makeReq("https://wowsystems.vercel.app/api/previews", "POST", {
        companyName: pizzariaBp.businessName,
        accentColor: pizzariaBp.theme.primaryColor,
        blueprint: pizzariaBp,
        requireHumanReview: true,
      })
    );
    assert.equal(res.status, 400);
    const data = (await res.json()) as { error: string };
    assert.match(data.error, /Revisão humana obrigatória/i);
  });

  // 2. Publicação liberada quando 5/5 revisados + sanitização de imagem insegura bloqueada
  let createdPreviewId = "";
  let createdSlug = "";

  await test("2. POST /api/previews rejeita imagem SVG XSS (400) e publica após revisão humana 5/5 (201)", async () => {
    const reviewedBp = {
      ...pizzariaBp,
      meta: {
        ...pizzariaBp.meta,
        reviewChecklist: {
          pricesReviewed: true,
          productsReviewed: true,
          hoursReviewed: true,
          contactsReviewed: true,
          promisesReviewed: true,
        },
      },
    };

    const badImgBp = {
      ...reviewedBp,
      catalogItems: [
        { ...reviewedBp.catalogItems[0], imageUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" },
      ],
    };
    const badRes = await previewsRoute.POST(
      makeReq("https://wowsystems.vercel.app/api/previews", "POST", {
        companyName: badImgBp.businessName,
        accentColor: badImgBp.theme.primaryColor,
        blueprint: badImgBp,
        requireHumanReview: true,
      })
    );
    assert.equal(badRes.status, 400);

    const okRes = await previewsRoute.POST(
      makeReq("https://wowsystems.vercel.app/api/previews", "POST", {
        companyName: reviewedBp.businessName,
        accentColor: reviewedBp.theme.primaryColor,
        blueprint: reviewedBp,
        requireHumanReview: true,
      })
    );
    assert.equal(okRes.status, 201);
    const body = (await okRes.json()) as {
      preview: { id: string; slug: string };
      blueprint: { meta?: { reviewChecklist?: { reviewedBy?: string } } };
    };
    createdPreviewId = body.preview.id;
    createdSlug = body.preview.slug;
    assert.equal(body.blueprint.meta?.reviewChecklist?.reviewedBy, "Vendedor Fictício");
  });

  // 3. PATCH /api/previews/[id] troca modelo sem perder conteúdo e preserva slug + protege RBAC e CSRF
  await test("3. PATCH /api/previews/[id] atualiza modelo preservando slug e bloqueia CSRF/IDOR", async () => {
    const switchedBp = switchBlueprintTemplate(
      {
        ...pizzariaBp,
        meta: {
          ...pizzariaBp.meta,
          reviewChecklist: {
            pricesReviewed: true,
            productsReviewed: true,
            hoursReviewed: true,
            contactsReviewed: true,
            promisesReviewed: true,
          },
        },
      },
      "pizzaria-noturna-premium",
      { replaceContent: false }
    );

    // CSRF cross-origin -> 403
    const csrfRes = await previewByIdRoute.PATCH(
      makeReq(
        `https://wowsystems.vercel.app/api/previews/${createdPreviewId}`,
        "PATCH",
        { blueprint: switchedBp, requireHumanReview: true },
        "https://evil.example"
      ),
      { params: Promise.resolve({ id: createdPreviewId }) }
    );
    assert.equal(csrfRes.status, 403);

    // Outro vendedor (IDOR) -> 403
    mockUser = { ...mockUser, id: "seller-fake-2", name: "Outro Vendedor" };
    const idorRes = await previewByIdRoute.PATCH(
      makeReq(`https://wowsystems.vercel.app/api/previews/${createdPreviewId}`, "PATCH", {
        blueprint: switchedBp,
        requireHumanReview: true,
      }),
      { params: Promise.resolve({ id: createdPreviewId }) }
    );
    assert.equal(idorRes.status, 403);

    // Dono original atualiza e mantém o mesmo slug
    mockUser = { ...mockUser, id: "seller-fake-1", name: "Vendedor Fictício" };
    const okPatch = await previewByIdRoute.PATCH(
      makeReq(`https://wowsystems.vercel.app/api/previews/${createdPreviewId}`, "PATCH", {
        blueprint: switchedBp,
        requireHumanReview: true,
      }),
      { params: Promise.resolve({ id: createdPreviewId }) }
    );
    assert.equal(okPatch.status, 200);
    const patched = (await okPatch.json()) as {
      preview: { slug: string };
      blueprint: { meta?: { layoutVariant?: string } };
    };
    assert.equal(patched.preview.slug, createdSlug, "Slug deve ser preservado ao atualizar");
    assert.equal(patched.blueprint.meta?.layoutVariant, "pizzaria_noite");

    // Sem revisão completa -> 400
    const unreviewedPatch = await previewByIdRoute.PATCH(
      makeReq(`https://wowsystems.vercel.app/api/previews/${createdPreviewId}`, "PATCH", {
        blueprint: {
          ...switchedBp,
          meta: { ...switchedBp.meta, reviewChecklist: { ...DEFAULT_REVIEW_CHECKLIST } },
        },
        requireHumanReview: true,
      }),
      { params: Promise.resolve({ id: createdPreviewId }) }
    );
    assert.equal(unreviewedPatch.status, 400);
  });

  // 4. DELETE /api/previews/[id] bloqueia outro vendedor (403) e permite dono (200)
  await test("4. DELETE /api/previews/[id] respeita RBAC (403 para terceiro, 200 para criador)", async () => {
    mockUser = { ...mockUser, id: "seller-fake-2" };
    const denied = await previewByIdRoute.DELETE(
      makeReq(`https://wowsystems.vercel.app/api/previews/${createdPreviewId}`, "DELETE"),
      { params: Promise.resolve({ id: createdPreviewId }) }
    );
    assert.equal(denied.status, 403);

    mockUser = { ...mockUser, id: "seller-fake-1" };
    const okDel = await previewByIdRoute.DELETE(
      makeReq(`https://wowsystems.vercel.app/api/previews/${createdPreviewId}`, "DELETE"),
      { params: Promise.resolve({ id: createdPreviewId }) }
    );
    assert.equal(okDel.status, 200);
    assert.equal(previewStore.has(createdPreviewId), false);
  });

  // 5. Compatibilidade legada em POST /api/previews (sem blueprint / sem requireHumanReview)
  await test("5. POST /api/previews mantém retrocompatibilidade para chamadas legadas", async () => {
    const res = await previewsRoute.POST(
      makeReq("https://wowsystems.vercel.app/api/previews", "POST", {
        templateType: "SERVICOS_LOCAIS",
        companyName: "Oficina Legada Fictícia",
        accentColor: "#10B981",
      })
    );
    assert.equal(res.status, 201);
  });

  // 6. POST /api/ai/prospect/import preserva rastreabilidade de origem [Origem: ...] nas notas
  await test("6. POST /api/ai/prospect/import grava selo de origem sem perder notas existentes", async () => {
    const res = await importRoute.POST(
      makeReq("https://wowsystems.vercel.app/api/ai/prospect/import", "POST", {
        leads: [
          {
            companyName: "Barbearia Fictícia Centro",
            niche: "Barbearia",
            phone: "19994521873",
            city: "Americana",
            state: "SP",
            notes: "Google Maps: 4.8★ (62 avaliações).",
            source: "google_places",
            difficulties: ["Não possui site"],
          },
          {
            companyName: "Pizzaria Sugestão IA",
            niche: "Pizzaria",
            phone: "19994521874",
            city: "Americana",
            state: "SP",
            notes: "Sugestão gerada sem busca web.",
            source: "gemini_fallback",
            difficulties: ["Não possui site"],
          },
        ],
      })
    );
    assert.equal(res.status, 201);
    const data = (await res.json()) as { imported: number };
    assert.equal(data.imported, 2);
    assert.ok(String(leadStore[0].notes).includes("[Origem: Google Places]"));
    assert.ok(String(leadStore[0].notes).includes("(62 avaliações)"));
    assert.ok(String(leadStore[1].notes).includes("[Origem: IA — conferir]"));
  });

  console.log(`\n✅ TODOS OS ${passed} TESTES ISOLADOS DE API PASSARAM!\n`);
}

main().catch((err) => {
  console.error("\n❌ Falha nos testes isolados de API:", err);
  process.exitCode = 1;
});
