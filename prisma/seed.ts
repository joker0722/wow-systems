import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const prisma = new PrismaClient();

function computePinLookup(pin: string): string {
  const pepper = process.env.PIN_PEPPER?.trim() || process.env.AUTH_SECRET?.trim();
  if (!pepper && process.env.NODE_ENV === "production") {
    throw new Error("PIN_PEPPER ou AUTH_SECRET deve ser configurado em produção.");
  }
  return crypto
    .createHmac("sha256", pepper || "wow-systems-fallback-pepper-change-in-prod")
    .update(pin)
    .digest("hex");
}

async function hashPin(pin: string): Promise<{ pinHash: string; pinLookup: string }> {
  const pinHash = await bcrypt.hash(pin, 10);
  const pinLookup = computePinLookup(pin);
  return { pinHash, pinLookup };
}

async function main() {
  console.log("Iniciando seed do WOW Systems...");

  // 1. Usuários iniciais (criados APENAS em banco vazio; nunca recria ou reativa usuários excluídos/desativados)
  const existingUsersCount = await prisma.user.count();
  const createdUsers: Record<string, { id: string; name: string }> = {};

  if (existingUsersCount === 0) {
    const isProd = process.env.NODE_ENV === "production";
    const envAdminPin = process.env.INITIAL_ADMIN_PIN?.trim();
    const adminPin =
      envAdminPin && /^\d{6}$/.test(envAdminPin)
        ? envAdminPin
        : isProd
          ? String(crypto.randomInt(100_000, 1_000_000))
          : "123456";

    const seedUsers = isProd
      ? [{ name: "Dono (Admin)", role: "ADMIN", brandAccess: "BOTH", pin: adminPin, dailyGoal: 30 }]
      : [
          { name: "Dono (Admin)", role: "ADMIN", brandAccess: "BOTH", pin: adminPin, dailyGoal: 30 },
          { name: "Marcos Silva", role: "VENDEDOR", brandAccess: "WOW", pin: "654321", dailyGoal: 25 },
          { name: "Lucas Ferreira", role: "VENDEDOR", brandAccess: "WOW", pin: "111222", dailyGoal: 25 },
        ];

    for (const u of seedUsers) {
      const { pinHash, pinLookup } = await hashPin(u.pin);
      const user = await prisma.user.create({
        data: {
          name: u.name,
          role: u.role,
          brandAccess: u.brandAccess,
          pinHash,
          pinLookup,
          active: true,
          dailyGoal: u.dailyGoal,
        },
      });
      createdUsers[u.pin] = { id: user.id, name: user.name };
    }

    if (isProd && !envAdminPin) {
      console.log(`[BOOTSTRAP] PIN inicial gerado para Dono (Admin): ${adminPin} (altere no painel Admin após o primeiro login).`);
    }
    console.log("Usuários iniciais criados:", Object.values(createdUsers).map((u) => u.name).join(", "));
  } else {
    console.log(`Usuários já existentes (${existingUsersCount}), preservando equipe atual sem recriar excluídos.`);
  }

  // 1.1 Migração única multi-marca: garante que admins existentes antes da feature tenham acesso a WOW + Vendra
  const multiBrandInitFlag = await prisma.appSetting.findUnique({
    where: { key: "MULTI_BRAND_ADMIN_INIT_V1" },
  });
  if (!multiBrandInitFlag) {
    const upgraded = await prisma.user.updateMany({
      where: { role: "ADMIN", brandAccess: "WOW" },
      data: { brandAccess: "BOTH" },
    });
    await prisma.appSetting.create({
      data: { key: "MULTI_BRAND_ADMIN_INIT_V1", value: new Date().toISOString() },
    });
    console.log(
      `Migração multi-marca concluída: ${upgraded.count} administrador(es) liberado(s) para WOW + Vendra.`
    );
  }

  // 2. Limpeza única da base inicial (remove leads antigos/fictícios uma única vez; preserva todos os leads novos cadastrados depois)
  const wipedFlag = await prisma.appSetting.findUnique({
    where: { key: "INITIAL_LEADS_WIPED_V1" },
  });
  if (!wipedFlag) {
    const deleted = await prisma.lead.deleteMany({});
    await prisma.appSetting.create({
      data: { key: "INITIAL_LEADS_WIPED_V1", value: new Date().toISOString() },
    });
    console.log(`Limpeza única concluída: ${deleted.count} leads removidos. Base zerada.`);
  } else {
    console.log("Base de leads preservada sem leads fictícios de exemplo.");
  }

  // 3. Scripts de vendas padrão por marca (WOW e Vendra — idempotente por marca + título)
  const buildBrandDefaultScripts = (brand: "WOW" | "VENDRA") => {
    const brandName = brand === "VENDRA" ? "Vendra" : "WOW Systems";
    const planLabel = brand === "VENDRA" ? "Vendra" : "WOW";
    return [
      {
        brand,
        title: "1ª Mensagem (Saudação por Horário)",
        category: "PRIMEIRA_MENSAGEM",
        content: "{{saudacao}}, tudo bem?",
        priceInfo: "Abertura rápida automática conforme o fuso horário selecionado na barra lateral",
      },
      {
        brand,
        title: "2ª Mensagem (Abordagem Principal)",
        category: "GERAL",
        content: `Me chamo {{vendedor}}, sou da ${brandName}!\n\nTemos um sistema e site desenvolvido especialmente para {{nicho}}, feito para organizar o atendimento da {{empresa}} em {{cidade}}, com pedidos/agendamentos online, integração direta no WhatsApp e acompanhamento de vendas.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?`,
        priceInfo: "2ª mensagem principal (estilo direto) — substitui automaticamente nicho, empresa e cidade",
      },
      {
        brand,
        title: "2ª Mensagem — Adegas & Distribuidoras",
        category: "GERAL",
        content: `Me chamo {{vendedor}}, sou da ${brandName}!\n\nTemos um sistema desenvolvido especialmente para adegas e distribuidoras de bebidas, com PDV, controle de caixa, delivery, estoque automatizado e acompanhamento de vendas.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?`,
        priceInfo: "Ideal para adegas, distribuidoras de bebidas e conveniências",
      },
      {
        brand,
        title: "2ª Mensagem — Restaurantes, Delivery & Lanchonetes",
        category: "SEM_SITE",
        content: `Me chamo {{vendedor}}, sou da ${brandName}!\n\nTemos um sistema e cardápio digital desenvolvido especialmente para restaurantes, pizzarias e delivery, com pedidos direto no WhatsApp, controle de entregas, painel da cozinha, combos personalizados e acompanhamento de vendas.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem taxas por pedido e sem mensalidade obrigatória.\n\nPodemos conversar?`,
        priceInfo: "Ideal para restaurantes, pizzarias, hamburguerias, salgados e lanchonetes",
      },
      {
        brand,
        title: "2ª Mensagem — Clínicas, Estética & Barbearias",
        category: "SEM_SITE",
        content: `Me chamo {{vendedor}}, sou da ${brandName}!\n\nTemos um site e sistema desenvolvido especialmente para clínicas, estética e barbearias, com agendamento online, catálogo de serviços, confirmação automática no WhatsApp e controle de clientes.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?`,
        priceInfo: "Ideal para clínicas odontológicas, estética, fisioterapia, pet shops e barbearias",
      },
      {
        brand,
        title: "2ª Mensagem — Comércio Local & Serviços",
        category: "GERAL",
        content: `Me chamo {{vendedor}}, sou da ${brandName}!\n\nTemos um site e sistema desenvolvido especialmente para empresas de serviços e comércio local em {{cidade}}, com catálogo de serviços, orçamento em 1 clique no WhatsApp, destaque no Google e controle prático de pedidos.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?`,
        priceInfo: "Ideal para oficinas, marmorarias, climatização, assistência técnica e lojas",
      },
      {
        brand,
        title: "2ª Mensagem — Modernização de Site Antigo",
        category: "SITE_ANTIGO",
        content: `Me chamo {{vendedor}}, sou da ${brandName}!\n\nAnalisamos a presença digital da {{empresa}} em {{cidade}} e temos uma solução sob medida para modernizar o site atual: carregamento rápido no celular, visual profissional, melhor posicionamento no Google e botão direto para WhatsApp.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?`,
        priceInfo: "Ideal para empresas que já possuem site lento ou desatualizado",
      },
      {
        brand,
        title: "Follow-up Rápido (Sem Resposta)",
        category: "FOLLOW_UP",
        content:
          "{{saudacao}}! Passando rapidinho para saber se você conseguiu ver a mensagem anterior sobre o sistema completo para a {{empresa}}.\n\nMontamos tudo sob medida para {{nicho}}, fácil de usar e sem mensalidade obrigatória.\n\nPosso te enviar um esboço gratuito de como ficaria?",
        priceInfo: "Retomada leve 24h a 48h após a 2ª mensagem",
      },
      {
        brand,
        title: `Tabela de Planos e Valores ${planLabel}`,
        category: "VALORES",
        content: `Perfeito! Aqui estão os nossos planos da ${brandName} para colocar a {{empresa}} em outro nível em {{cidade}}:\n\n• Plano Essencial (Landing Page Alta Conversão): R$ 690 — Design exclusivo mobile-first, botão WhatsApp inteligente, mapa integrado e entrega em 5 dias úteis.\n• Plano Profissional (Site / Sistema Sob Medida): R$ 1.190 — Estrutura completa, catálogo ou agendamento, SEO local para Google e painel prático.\n• Plano Completo (Sistema + Presença Total Google): R$ 1.590 — Tudo do Profissional + otimização completa no Google Maps, sem mensalidade obrigatória.\n\nPagamento facilitado no Pix (com 5% de desconto) ou Cartão. Qual dessas opções faz mais sentido para a {{empresa}} hoje?`,
        priceInfo: "Essencial R$ 690 | Profissional R$ 1.190 | Completo R$ 1.590",
      },
    ];
  };

  const defaultScripts = [
    ...buildBrandDefaultScripts("WOW"),
    ...buildBrandDefaultScripts("VENDRA"),
  ];

  const existingScriptRows = await prisma.scriptTemplate.findMany({
    select: { id: true, brand: true, title: true },
  });
  const existingByKey = new Map(
    existingScriptRows.map((s) => [`${s.brand}::${s.title}`, s.id])
  );

  // Atualiza a "2ª Mensagem (Abordagem Principal)" da WOW para o novo estilo direto caso já exista
  const mainSecond = defaultScripts.find(
    (s) => s.brand === "WOW" && s.title === "2ª Mensagem (Abordagem Principal)"
  );
  const existingMainId = mainSecond
    ? existingByKey.get(`${mainSecond.brand}::${mainSecond.title}`)
    : undefined;
  if (mainSecond && existingMainId) {
    await prisma.scriptTemplate.update({
      where: { id: existingMainId },
      data: { content: mainSecond.content, priceInfo: mainSecond.priceInfo },
    });
  }

  const missingScripts = defaultScripts.filter(
    (s) => !existingByKey.has(`${s.brand}::${s.title}`)
  );
  if (missingScripts.length > 0) {
    await prisma.scriptTemplate.createMany({ data: missingScripts });
    console.log(`${missingScripts.length} script(s) padrão adicionados (WOW & Vendra).`);
  }

  // 4. Um esboço prévio inicial de demonstração vinculado ao primeiro lead
  const existingPreviews = await prisma.sitePreview.count();
  if (existingPreviews === 0) {
    const firstLead = await prisma.lead.findFirst({
      where: { companyName: "Cantina Bella Massa" },
    });
    if (firstLead) {
      await prisma.sitePreview.create({
        data: {
          slug: "cantina-bella-massa-americana",
          leadId: firstLead.id,
          templateType: "RESTAURANTE",
          companyName: firstLead.companyName,
          accentColor: "#E11D48",
          city: firstLead.city,
          phone: firstLead.phone,
          tagline: "Massas artesanais e receitas italianas no coração de Americana.",
          createdById: createdUsers["123456"]?.id,
        },
      });
      console.log("Esboço prévio de demonstração criado.");
    }
  }

  console.log("Seed concluído com sucesso!");
}

main()
  .catch((e) => {
    console.error("Erro no seed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
