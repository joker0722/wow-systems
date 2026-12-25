import assert from "node:assert/strict";
import {
  buildPresetSketchBlueprint,
  DEFAULT_REVIEW_CHECKLIST,
  getBlueprintAuditWarnings,
  getReviewProgress,
  isSafePreviewImageUrl,
  OFFER_CATALOG_TEMPLATES,
  parseSketchBlueprint,
  switchBlueprintTemplate,
} from "../src/lib/sketch-blueprint";
import {
  sanitizeValidatedBlueprint,
  sketchBlueprintSchema,
} from "../src/lib/preview-validation";
import {
  assessLeadQuality,
  attachOriginToNotes,
  isSuspiciousBrazilianPhone,
} from "../src/lib/lead-quality";

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(err);
    process.exitCode = 1;
    throw err;
  }
}

console.log("\n=== WOW Systems — Testes do Catálogo de Ofertas, Editor e Qualidade de Leads ===\n");

test("1. Catálogo possui 3 composições visuais distintas para Pizzaria e 3 para Barbearia", () => {
  const pizzarias = OFFER_CATALOG_TEMPLATES.filter((t) => t.nicheKey === "pizzaria");
  const barbearias = OFFER_CATALOG_TEMPLATES.filter((t) => t.nicheKey === "barbearia");

  assert.equal(pizzarias.length, 3);
  assert.equal(barbearias.length, 3);

  const pizzariaLayouts = new Set(pizzarias.map((t) => t.layoutVariant));
  const barbeariaLayouts = new Set(barbearias.map((t) => t.layoutVariant));

  assert.equal(pizzariaLayouts.size, 3, "Pizzaria deve ter 3 composições visuais distintas");
  assert.equal(barbeariaLayouts.size, 3, "Barbearia deve ter 3 composições visuais distintas");
});

test("2. Blueprint inicial marca itens fictícios como exemplo e exige revisão humana 5/5", () => {
  const bp = buildPresetSketchBlueprint({
    businessName: "Pizzaria Teste Fictícia",
    niche: "Pizzaria",
    city: "Americana - SP",
    phone: "19991234567",
    demandType: "DELIVERY",
    themeMode: "warm",
    primaryColor: "#D97706",
    secondaryColor: "#991B1B",
    catalogTemplateId: "pizzaria-forno-editorial",
  });

  assert.ok(bp.catalogItems.length >= 3);
  assert.ok(bp.catalogItems.every((i) => i.isExample === true));
  assert.ok(bp.catalogItems.some((i) => (i.variations?.length ?? 0) >= 2));

  const rev = getReviewProgress(bp.meta?.reviewChecklist);
  assert.equal(rev.allReviewed, false);
  assert.equal(rev.completedCount, 0);
  assert.equal(rev.totalCount, 5);

  const warnings = getBlueprintAuditWarnings(bp);
  assert.ok(warnings.some((w) => w.message.includes("exemplo")));
});

test("3. Troca de modelo preserva 100% do conteúdo editado (categorias, itens, fotos, preços, variações)", () => {
  const original = buildPresetSketchBlueprint({
    businessName: "Forneria Dona Clara",
    niche: "Pizzaria Artesanal",
    city: "Campinas - SP",
    phone: "19998765432",
    demandType: "DELIVERY",
    themeMode: "warm",
    primaryColor: "#D97706",
    secondaryColor: "#991B1B",
    catalogTemplateId: "pizzaria-forno-editorial",
  });

  original.categories = ["Pizzas da Casa", "Bebidas Especiais"];
  original.catalogItems = [
    {
      id: "custom-pz-1",
      category: "Pizzas da Casa",
      name: "Pizza Trufada da Casa",
      description: "Cogumelos frescos, queijo brie e azeite trufado.",
      priceLabel: "R$ 84,00",
      priceValue: 84,
      badge: "NOVIDADE",
      actionLabel: "+ Pedir",
      imageUrl: "https://example.com/pizza-trufada.jpg",
      isExample: false,
      variations: [
        { id: "v1", name: "Média (6 fatias)", priceDelta: -10, priceLabel: "R$ 74,00" },
        { id: "v2", name: "Grande (8 fatias)", priceDelta: 0, priceLabel: "R$ 84,00" },
      ],
    },
  ];
  original.meta = {
    ...original.meta,
    businessHours: "Qua a Dom • 18h30 às 23h00",
    reviewChecklist: {
      ...DEFAULT_REVIEW_CHECKLIST,
      pricesReviewed: true,
      productsReviewed: true,
    },
  };

  // Troca de modelo visual para Pizzaria Noturna Premium (dark) preservando conteúdo
  const switched = switchBlueprintTemplate(original, "pizzaria-noturna-premium", {
    replaceContent: false,
  });

  assert.equal(switched.meta?.catalogTemplateId, "pizzaria-noturna-premium");
  assert.equal(switched.meta?.layoutVariant, "pizzaria_noite");
  assert.equal(switched.theme.mode, "dark");
  assert.equal(switched.businessName, "Forneria Dona Clara");
  assert.deepEqual(switched.categories, ["Pizzas da Casa", "Bebidas Especiais"]);
  assert.equal(switched.catalogItems.length, 1);
  assert.equal(switched.catalogItems[0].name, "Pizza Trufada da Casa");
  assert.equal(switched.catalogItems[0].imageUrl, "https://example.com/pizza-trufada.jpg");
  assert.equal(switched.catalogItems[0].variations?.length, 2);
  assert.equal(switched.meta?.businessHours, "Qua a Dom • 18h30 às 23h00");
  assert.equal(switched.meta?.reviewChecklist?.pricesReviewed, true);

  // Troca para Barbearia com replaceContent: true preserva dados da empresa e zera revisão
  const replaced = switchBlueprintTemplate(switched, "barbearia-agenda-clean", {
    replaceContent: true,
  });
  assert.equal(replaced.businessName, "Forneria Dona Clara");
  assert.equal(replaced.city, "Campinas - SP");
  assert.equal(replaced.phone, "19998765432");
  assert.equal(replaced.meta?.layoutVariant, "barbearia_agenda");
  assert.equal(getReviewProgress(replaced.meta?.reviewChecklist).allReviewed, false);
});

test("4. Segurança de imagens e validação Zod bloqueia SVG/javascript e aceita HTTPS e JPEG base64", () => {
  assert.equal(isSafePreviewImageUrl("https://cdn.exemplo.com/foto.jpg"), true);
  assert.equal(
    isSafePreviewImageUrl("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w=="),
    true
  );
  assert.equal(isSafePreviewImageUrl("javascript:alert(1)"), false);
  assert.equal(isSafePreviewImageUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="), false);

  const bp = buildPresetSketchBlueprint({
    businessName: "Barbearia Dom Pedro",
    niche: "Barbearia",
    city: "Piracicaba - SP",
    phone: "(19) 99222-3344",
    demandType: "AGENDAMENTO",
    themeMode: "dark",
    primaryColor: "#F59E0B",
    secondaryColor: "#18181B",
    catalogTemplateId: "barbearia-clube-classico",
  });
  bp.meta = {
    ...bp.meta,
    reviewChecklist: {
      pricesReviewed: true,
      productsReviewed: true,
      hoursReviewed: true,
      contactsReviewed: true,
      promisesReviewed: true,
    },
  };

  const parsed = sketchBlueprintSchema.safeParse(bp);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    const clean = sanitizeValidatedBlueprint(parsed.data, "Revisor Teste");
    assert.equal(clean.phone, "19992223344");
    assert.equal(clean.meta?.reviewChecklist?.reviewedBy, "Revisor Teste");
    assert.ok(clean.meta?.reviewChecklist?.reviewedAt);
  }
});

test("5. Retrocompatibilidade: parseSketchBlueprint aceita blueprints legados sem campo meta", () => {
  const bp = buildPresetSketchBlueprint({
    businessName: "Empresa Legada",
    niche: "Serviços",
    city: "Americana - SP",
    phone: "19991112233",
    demandType: "CATALOGO_ORCAMENTO",
    themeMode: "dark",
    primaryColor: "#E11D48",
    secondaryColor: "#18181B",
  });
  const legacyObj = { ...bp };
  delete legacyObj.meta;

  const parsed = parseSketchBlueprint(JSON.stringify(legacyObj));
  assert.ok(parsed);
  assert.equal(parsed?.businessName, "Empresa Legada");
});

test("6. Origem e qualidade de leads distingue Mapa Real, Google Places, IA Web e IA Fallback + detecta telefone suspeito", () => {
  assert.equal(isSuspiciousBrazilianPhone("19999999999"), true);
  assert.equal(isSuspiciousBrazilianPhone("11912345678"), true);
  assert.equal(isSuspiciousBrazilianPhone("19994521873"), false);

  const osmReady = assessLeadQuality({
    phone: "19994521873",
    address: "Av. Brasil, 400",
    googleMapsUrl: "https://maps.google.com/?q=teste",
    notes: "Verificado via Mapa Real (OpenStreetMap).",
    source: "osm",
  });
  assert.equal(osmReady.origin, "osm");
  assert.equal(osmReady.tier, "PRONTO");
  assert.equal(osmReady.issues.length, 0);

  const geminiFallback = assessLeadQuality({
    phone: "19994521873",
    address: "Centro",
    googleMapsUrl: "https://maps.google.com/?q=teste",
    notes: "Diagnóstico",
    source: "gemini_fallback",
    grounded: false,
  });
  assert.equal(geminiFallback.origin, "gemini_fallback");
  assert.equal(geminiFallback.tier, "INCOMPLETO");
  assert.ok(geminiFallback.issues.some((i) => /sem busca web/i.test(i)));

  const placesLandline = assessLeadQuality({
    phone: "1934674433",
    address: "Rua X, 10",
    notes: "Google Maps: 4.8★ (92 avaliações).",
    source: "google_places",
  });
  assert.equal(placesLandline.origin, "google_places");
  assert.equal(placesLandline.tier, "CONFERIR");
  assert.ok(placesLandline.issues.some((i) => /fixo/i.test(i)));

  // Preserva texto de avaliações ao anexar tag de origem
  const tagged = attachOriginToNotes("Google Maps: 4.7★ (71 avaliações)", "google_places");
  assert.ok(tagged?.includes("[Origem: Google Places]"));
  assert.ok(tagged?.includes("(71 avaliações)"));
});

console.log(`\n✅ TODOS OS ${passed} TESTES DO EDITOR, CATÁLOGO E QUALIDADE DE LEADS PASSARAM!\n`);
