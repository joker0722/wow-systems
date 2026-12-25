import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/prisma";
import { detectPreviewImageMagicBytes } from "../src/lib/security";
import {
  buildPresetSketchBlueprint,
  isSafePreviewImageUrl,
  OFFER_CATALOG_TEMPLATES,
} from "../src/lib/sketch-blueprint";
import { SketchShowcase } from "../src/components/SketchShowcase";
import { PublicPreviewShell } from "../src/components/PublicPreviewShell";
import { PreviewGeneratorView } from "../src/components/PreviewGeneratorView";
import { LeadsWorkspaceView } from "../src/components/LeadsWorkspaceView";
import { ScriptsView } from "../src/components/ScriptsView";
import { AdminPanelView } from "../src/components/AdminPanelView";
import { AiCenterView } from "../src/components/AiCenterView";
import { InstallAppButton } from "../src/components/PwaRegister";
import { DesktopStatusBar } from "../src/components/DesktopStatusBar";
import { APPS_ENABLED } from "../src/lib/constants";
import type { CurrentUser, LeadItem } from "../src/types/crm";

const VALID_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
  "base64"
);
const VALID_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const VALID_WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

async function main() {
  console.log("\n=== WOW Systems — Testes de Upload de Imagem de Prévia & Renderização UI ===\n");
  let passed = 0;
  const createdFiles: string[] = [];

  async function test(name: string, fn: () => Promise<void> | void) {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  }

  // Mock leve de auth e rateLimit para testar upload local sem tocar no banco real
  const authPath = require.resolve("../src/lib/auth.ts");
  require.cache[authPath] = {
    id: authPath,
    filename: authPath,
    loaded: true,
    exports: {
      requireAuth: async () => ({
        user: {
          id: "qa-upload-user",
          name: "Operador QA",
          role: "ADMIN",
          brandAccess: "WOW",
          activeBrand: "WOW",
          dailyGoal: 25,
        },
        error: null,
      }),
    },
  } as NodeJS.Module;

  Object.assign(prisma, {
    ipRateLimit: {
      findUnique: async () => null,
      upsert: async () => null,
    },
  });

  // Garante modo local sem tocar em Vercel Blob
  const prevBlobToken = process.env.BLOB_READ_WRITE_TOKEN;
  const prevBlobStore = process.env.BLOB_STORE_ID;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_STORE_ID;

  try {
    await test("1. detectPreviewImageMagicBytes aceita PNG/JPEG/WebP e rejeita SVG/HTML/PDF", () => {
      assert.equal(detectPreviewImageMagicBytes(VALID_PNG)?.mime, "image/png");
      assert.equal(detectPreviewImageMagicBytes(VALID_JPEG)?.mime, "image/jpeg");
      assert.equal(detectPreviewImageMagicBytes(VALID_WEBP)?.mime, "image/webp");
      assert.equal(
        detectPreviewImageMagicBytes(Buffer.from("<svg><script>alert(1)</script></svg>")),
        null
      );
      assert.equal(detectPreviewImageMagicBytes(Buffer.from("%PDF-1.4\n")), null);
    });

    const uploadRoute = require("../src/app/api/uploads/preview-image/route.ts") as typeof import("../src/app/api/uploads/preview-image/route");
    const fetchRoute = require("../src/app/api/uploads/preview-image/[filename]/route.ts") as typeof import("../src/app/api/uploads/preview-image/[filename]/route");

    await test("2. POST/GET /api/uploads/preview-image rejeita SVG/path-traversal e serve PNG real com CSP sandbox", async () => {
      // SVG disfarçado de PNG -> 400
      const fakeForm = new FormData();
      fakeForm.append(
        "file",
        new Blob(["<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"], {
          type: "image/png",
        }),
        "fake.png"
      );
      const badRes = await uploadRoute.POST(
        new NextRequest("https://wowsystems.vercel.app/api/uploads/preview-image", {
          method: "POST",
          headers: { host: "wowsystems.vercel.app", origin: "https://wowsystems.vercel.app" },
          body: fakeForm,
        })
      );
      assert.equal(badRes.status, 400);

      // PNG real -> 201
      const okForm = new FormData();
      okForm.append("file", new Blob([VALID_PNG], { type: "image/png" }), "pizza.png");
      const okRes = await uploadRoute.POST(
        new NextRequest("https://wowsystems.vercel.app/api/uploads/preview-image", {
          method: "POST",
          headers: { host: "wowsystems.vercel.app", origin: "https://wowsystems.vercel.app" },
          body: okForm,
        })
      );
      assert.equal(okRes.status, 201);
      const data = (await okRes.json()) as { filename: string; imageUrl: string };
      createdFiles.push(data.filename);
      assert.equal(isSafePreviewImageUrl(data.imageUrl), true);

      // GET serve imagem com CSP sandbox e nosniff
      const getRes = await fetchRoute.GET(
        new NextRequest(`https://wowsystems.vercel.app${data.imageUrl}`, { method: "GET" }),
        { params: Promise.resolve({ filename: data.filename }) }
      );
      assert.equal(getRes.status, 200);
      assert.equal(getRes.headers.get("content-type"), "image/png");
      assert.equal(getRes.headers.get("x-content-type-options"), "nosniff");
      assert.ok(getRes.headers.get("content-security-policy")?.includes("sandbox"));

      // Path traversal -> 400
      const travRes = await fetchRoute.GET(
        new NextRequest("https://wowsystems.vercel.app/api/uploads/preview-image/..%2F.env"),
        { params: Promise.resolve({ filename: "../.env" }) }
      );
      assert.equal(travRes.status, 400);
    });

    await test("3. Renderização SSR de todas as 6 composições de Pizzaria e Barbearia (Celular e Desktop)", () => {
      const targetTemplates = OFFER_CATALOG_TEMPLATES.filter(
        (t) => t.nicheKey === "pizzaria" || t.nicheKey === "barbearia"
      );
      assert.equal(targetTemplates.length, 6);

      for (const tpl of targetTemplates) {
        const bp = buildPresetSketchBlueprint({
          businessName: `Teste ${tpl.name}`,
          niche: tpl.nicheLabel,
          city: "Americana - SP",
          phone: "19994521873",
          demandType: tpl.demandType,
          themeMode: tpl.theme.mode,
          primaryColor: tpl.theme.primaryColor,
          secondaryColor: tpl.theme.secondaryColor,
          catalogTemplateId: tpl.id,
          layoutVariant: tpl.layoutVariant,
        });

        const mobileHtml = renderToStaticMarkup(
          React.createElement(SketchShowcase, {
            blueprint: bp,
            defaultView: "mobile",
            context: "editor",
          })
        );
        const escapedName = `Teste ${tpl.name}`.replace(/&/g, "&amp;");
        assert.ok(mobileHtml.includes(escapedName));
        assert.ok(mobileHtml.includes("WhatsApp"));
        assert.ok(mobileHtml.includes("Exemplo"));

        const desktopHtml = renderToStaticMarkup(
          React.createElement(SketchShowcase, {
            blueprint: bp,
            defaultView: "desktop",
            context: "public",
          })
        );
        assert.ok(desktopHtml.includes("Prévia Desktop"));
        assert.ok(desktopHtml.includes("Resumo (Demonstração)"));

        const publicHtml = renderToStaticMarkup(
          React.createElement(PublicPreviewShell, {
            brand: "WOW",
            companyName: bp.businessName,
            blueprint: bp,
          })
        );
        assert.ok(publicHtml.includes("Demonstração Interativa"));
      }
    });

    await test("4. Renderização SSR do Editor, Leads, Central IA, Scripts e Admin com dados fictícios", () => {
      const fakeUser: CurrentUser = {
        id: "u-fake",
        name: "Operador Fictício",
        role: "ADMIN",
        brandAccess: "WOW",
        activeBrand: "WOW",
        dailyGoal: 25,
      };
      const fakeLeads: LeadItem[] = [
        {
          id: "l-1",
          brand: "WOW",
          companyName: "Pizzaria Fictícia",
          niche: "Pizzaria",
          phone: "19994521873",
          city: "Americana",
          state: "SP",
          address: "Centro",
          googleMapsUrl: "https://maps.google.com/?q=teste",
          difficulties: '["Não possui site"]',
          difficultiesList: ["Não possui site"],
          hasWebsite: false,
          websiteUrl: null,
          status: "DISPONIVEL",
          assignedToId: null,
          assignedTo: null,
          assignedAt: null,
          contactedAt: null,
          notes: "[Origem: Mapa Real]",
          createdAt: "2026-01-10T12:00:00.000Z",
        },
      ];

      const editorHtml = renderToStaticMarkup(
        React.createElement(PreviewGeneratorView, {
          user: fakeUser,
          aiStatus: { configured: false, model: "auto", source: "none", maskedKey: null },
          leads: fakeLeads,
          previews: [],
          references: [],
          onRefresh: async () => {},
          onNotify: () => {},
        })
      );
      assert.ok(editorHtml.includes("Ofertas, Modelos"));
      assert.ok(editorHtml.includes("Forno &amp; Mesa Editorial"));
      assert.ok(editorHtml.includes("Clube Clássico Dark"));

      const leadsHtml = renderToStaticMarkup(
        React.createElement(LeadsWorkspaceView, {
          mode: "regional",
          user: fakeUser,
          leads: fakeLeads,
          kpis: {
            freeLeadsCount: 1,
            myActiveCount: 0,
            contactedTodayCount: 0,
            dailyGoal: 25,
            monthRevenueApproved: 0,
            monthRevenuePending: 0,
          },
          loading: false,
          error: null,
          searchQuery: "pizza",
          difficultyTab: "no_site",
          onChangeDifficultyTab: () => {},
          mineFilter: "all",
          onChangeMineFilter: () => {},
          niches: ["Pizzaria"],
          selectedNiche: "Pizzaria",
          onChangeNiche: () => {},
          selectedState: "SP",
          selectedCities: ["Americana"],
          onClearAllFilters: () => {},
          selectedLeadId: null,
          claimingId: null,
          onSelectLead: () => {},
          onClaimLead: async () => {},
          onOpenCloseSale: () => {},
          onOpenAiProspecting: () => {},
          onOpenQuickCadence: () => {},
        })
      );
      assert.ok(leadsHtml.includes("Filtros ativos:"));
      assert.ok(leadsHtml.includes("Limpar filtros"));

      const aiHtml = renderToStaticMarkup(
        React.createElement(AiCenterView, {
          user: fakeUser,
          aiStatus: { configured: false, model: "auto", source: "none", maskedKey: null },
          leads: fakeLeads,
          onRefreshLeads: async () => {},
          onGoToAdminAi: () => {},
          onNotify: () => {},
        })
      );
      assert.ok(aiHtml.includes("IA + Mapa Real"));

      const scriptsHtml = renderToStaticMarkup(
        React.createElement(ScriptsView, {
          user: fakeUser,
          scripts: [],
          onRefresh: async () => {},
          onNotify: () => {},
        })
      );
      assert.ok(scriptsHtml.includes("Scripts de Vendas"));

      const adminHtml = renderToStaticMarkup(
        React.createElement(AdminPanelView, {
          currentUserId: fakeUser.id,
          currentBrandAccess: "WOW",
          activeBrand: "WOW",
          users: [],
          rateLimits: [],
          recentAttempts: [],
          aiStatus: null,
          onRefreshAll: async () => {},
          onNotify: () => {},
        })
      );
      assert.ok(adminHtml.includes("Configurações"));
    });

    await test("5. Modo somente Web (APPS_ENABLED = false) oculta InstallAppButton e mantém DesktopStatusBar em modo Web", () => {
      assert.equal(APPS_ENABLED, false);
      const installHtml = renderToStaticMarkup(React.createElement(InstallAppButton));
      assert.equal(installHtml, "");
      const statusHtml = renderToStaticMarkup(
        React.createElement(DesktopStatusBar, {
          brandName: "WOW Systems",
          lastSyncedAt: null,
          leadsCount: 3,
          canLock: false,
          onOpenCommandPalette: () => {},
        })
      );
      assert.ok(statusHtml.includes("WOW Systems Web"));
    });

    console.log(`\n✅ TODOS OS ${passed} TESTES DE UPLOAD E RENDERIZAÇÃO UI PASSARAM!\n`);
  } finally {
    if (prevBlobToken !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prevBlobToken;
    if (prevBlobStore !== undefined) process.env.BLOB_STORE_ID = prevBlobStore;
    for (const filename of createdFiles) {
      await fs.unlink(path.join(process.cwd(), "storage", "preview-images", filename)).catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error("\n❌ Falha nos testes de upload/UI:", err);
  process.exitCode = 1;
});
