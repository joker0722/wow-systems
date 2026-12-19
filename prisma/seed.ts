import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";

const prisma = new PrismaClient();

function computePinLookup(pin: string): string {
  const pepper =
    process.env.PIN_PEPPER ||
    process.env.AUTH_SECRET ||
    "wow-systems-fallback-pepper-change-in-prod";
  return crypto.createHmac("sha256", pepper).update(pin).digest("hex");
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
    const seedUsers = [
      { name: "Dono (Admin)", role: "ADMIN", pin: "123456", dailyGoal: 30 },
      { name: "Marcos Silva", role: "VENDEDOR", pin: "654321", dailyGoal: 25 },
      { name: "Lucas Ferreira", role: "VENDEDOR", pin: "111222", dailyGoal: 25 },
    ];

    for (const u of seedUsers) {
      const { pinHash, pinLookup } = await hashPin(u.pin);
      const user = await prisma.user.create({
        data: {
          name: u.name,
          role: u.role,
          pinHash,
          pinLookup,
          active: true,
          dailyGoal: u.dailyGoal,
        },
      });
      createdUsers[u.pin] = { id: user.id, name: user.name };
    }

    console.log("Usuários iniciais criados:", Object.values(createdUsers).map((u) => u.name).join(", "));
  } else {
    console.log(`Usuários já existentes (${existingUsersCount}), preservando equipe atual sem recriar excluídos.`);
  }

  // 2. Leads de exemplo (10 empresas fictícias em Americana, Santa Bárbara d'Oeste e Piracicaba - SP)
  const existingLeadCount = await prisma.lead.count();
  if (existingLeadCount === 0) {
    const seedLeads = [
      {
        companyName: "Cantina Bella Massa",
        niche: "Restaurante",
        phone: "19991234501",
        city: "Americana",
        state: "SP",
        address: "Rua Fernando Camargo, 412 - Centro, Americana - SP",
        googleMapsUrl: "https://maps.google.com/?q=Cantina+Bella+Massa+Americana+SP",
        difficulties: JSON.stringify(["Não possui site", "Sem WhatsApp"]),
        hasWebsite: false,
        websiteUrl: null,
        status: "DISPONIVEL",
        notes: "Restaurante bem avaliado no Google, mas sem cardápio online nem link de pedidos.",
      },
      {
        companyName: "OdontoPrime Sorrisos",
        niche: "Clínica Odontológica",
        phone: "19991234502",
        city: "Americana",
        state: "SP",
        address: "Av. Brasil, 1280 - Jardim São Paulo, Americana - SP",
        googleMapsUrl: "https://maps.google.com/?q=OdontoPrime+Sorrisos+Americana+SP",
        difficulties: JSON.stringify(["Site Antigo / Lento", "Sem WhatsApp"]),
        hasWebsite: true,
        websiteUrl: "https://odontoprime-exemplo.com.br",
        status: "DISPONIVEL",
        notes: "Site não abre bem no celular e formulário de agendamento está quebrado.",
      },
      {
        companyName: "Auto Elétrica Irmãos Costa",
        niche: "Serviços Automotivos",
        phone: "19991234503",
        city: "Santa Bárbara d'Oeste",
        state: "SP",
        address: "Av. Santa Bárbara, 890 - Vila Mollon, Santa Bárbara d'Oeste - SP",
        googleMapsUrl: "https://maps.google.com/?q=Auto+Eletrica+Irmaos+Costa+Santa+Barbara+dOeste+SP",
        difficulties: JSON.stringify(["Não possui site", "Sem Presença no Google"]),
        hasWebsite: false,
        websiteUrl: null,
        status: "DISPONIVEL",
        notes: "Oficina tradicional na região com grande movimento, zero presença digital.",
      },
      {
        companyName: "Pizzaria Forno de Pedra SBO",
        niche: "Restaurante",
        phone: "19991234504",
        city: "Santa Bárbara d'Oeste",
        state: "SP",
        address: "Rua Dona Margarida, 305 - Centro, Santa Bárbara d'Oeste - SP",
        googleMapsUrl: "https://maps.google.com/?q=Pizzaria+Forno+de+Pedra+Santa+Barbara+dOeste+SP",
        difficulties: JSON.stringify(["Site Antigo / Lento"]),
        hasWebsite: true,
        websiteUrl: "https://fornodepedra-exemplo.com.br",
        status: "DISPONIVEL",
        notes: "Cardápio em PDF pesado, demora mais de 8 segundos para carregar no 4G.",
      },
      {
        companyName: "Clínica Vida & Movimento Fisio",
        niche: "Clínica de Fisioterapia",
        phone: "19991234505",
        city: "Piracicaba",
        state: "SP",
        address: "Av. Independência, 1540 - Bairro Alto, Piracicaba - SP",
        googleMapsUrl: "https://maps.google.com/?q=Clinica+Vida+Movimento+Piracicaba+SP",
        difficulties: JSON.stringify(["Não possui site"]),
        hasWebsite: false,
        websiteUrl: null,
        status: "DISPONIVEL",
        notes: "Usa apenas Instagram pessoal, sem página institucional para convênios e Google.",
      },
      {
        companyName: "Barbearia Dom Bigode",
        niche: "Barbearia & Estética",
        phone: "19991234506",
        city: "Piracicaba",
        state: "SP",
        address: "Rua Governador Pedro de Toledo, 780 - Centro, Piracicaba - SP",
        googleMapsUrl: "https://maps.google.com/?q=Barbearia+Dom+Bigode+Piracicaba+SP",
        difficulties: JSON.stringify(["Não possui site", "Sem WhatsApp"]),
        hasWebsite: false,
        websiteUrl: null,
        status: "DISPONIVEL",
        notes: "3 cadeiras sempre cheias nos fins de semana, precisa de página rápida com botão de agenda.",
      },
      {
        companyName: "Marmoraria Pedra Nobre",
        niche: "Serviços Locais",
        phone: "19991234507",
        city: "Americana",
        state: "SP",
        address: "Av. da Saudade, 215 - Cordenonsi, Americana - SP",
        googleMapsUrl: "https://maps.google.com/?q=Marmoraria+Pedra+Nobre+Americana+SP",
        difficulties: JSON.stringify(["Site Antigo / Lento", "Sem WhatsApp"]),
        hasWebsite: true,
        websiteUrl: "https://pedranobre-exemplo.com.br",
        status: "DISPONIVEL",
        notes: "Site feito em 2016 sem certificado SSL e sem botão flutuante para orçamento.",
      },
      {
        companyName: "PetShop & Banho Patinhas Felizes",
        niche: "Pet Shop",
        phone: "19991234508",
        city: "Santa Bárbara d'Oeste",
        state: "SP",
        address: "Rua Graça Martins, 610 - Centro, Santa Bárbara d'Oeste - SP",
        googleMapsUrl: "https://maps.google.com/?q=PetShop+Patinhas+Felizes+Santa+Barbara+dOeste+SP",
        difficulties: JSON.stringify(["Não possui site"]),
        hasWebsite: false,
        websiteUrl: null,
        status: "DISPONIVEL",
        notes: "Atende banho, tosa e táxi dog. Boa oportunidade para landing page de agendamento.",
      },
      {
        companyName: "ClimatizaTech Ar Condicionado",
        niche: "Serviços Locais",
        phone: "19991234509",
        city: "Piracicaba",
        state: "SP",
        address: "Av. Carlos Botelho, 922 - São Dimas, Piracicaba - SP",
        googleMapsUrl: "https://maps.google.com/?q=ClimatizaTech+Piracicaba+SP",
        difficulties: JSON.stringify(["Site Antigo / Lento", "Sem Presença no Google"]),
        hasWebsite: true,
        websiteUrl: "https://climatizatech-exemplo.com.br",
        status: "DISPONIVEL",
        notes: "Alta procura no verão, não aparece nas buscas locais por manutenção de ar-condicionado.",
      },
      {
        companyName: "Churrascaria Brasa Viva",
        niche: "Restaurante",
        phone: "19991234510",
        city: "Piracicaba",
        state: "SP",
        address: "Av. Armando de Salles Oliveira, 1105 - Centro, Piracicaba - SP",
        googleMapsUrl: "https://maps.google.com/?q=Churrascaria+Brasa+Viva+Piracicaba+SP",
        difficulties: JSON.stringify(["Sem WhatsApp", "Site Antigo / Lento"]),
        hasWebsite: true,
        websiteUrl: "https://brasaviva-exemplo.com.br",
        status: "DISPONIVEL",
        notes: "Alto fluxo de reservas aos domingos, sem botão direto de WhatsApp no topo do site.",
      },
    ];

    await prisma.lead.createMany({ data: seedLeads });
    console.log("10 leads iniciais inseridos.");
  } else {
    console.log(`Leads já existentes (${existingLeadCount}), pulando inserção.`);
  }

  // 3. Scripts de vendas padrão (idempotente por título; inclui coleção 2ª Mensagem estilo direto)
  const defaultScripts = [
    {
      title: "1ª Mensagem (Saudação por Horário)",
      category: "PRIMEIRA_MENSAGEM",
      content: "{{saudacao}}, tudo bem?",
      priceInfo: "Abertura rápida automática conforme o fuso horário selecionado na barra lateral",
    },
    {
      title: "2ª Mensagem (Abordagem Principal)",
      category: "GERAL",
      content:
        "Me chamo {{vendedor}}, sou da WOW Systems!\n\nTemos um sistema e site desenvolvido especialmente para {{nicho}}, feito para organizar o atendimento da {{empresa}} em {{cidade}}, com pedidos/agendamentos online, integração direta no WhatsApp e acompanhamento de vendas.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?",
      priceInfo: "2ª mensagem principal (estilo direto) — substitui automaticamente nicho, empresa e cidade",
    },
    {
      title: "2ª Mensagem — Adegas & Distribuidoras",
      category: "GERAL",
      content:
        "Me chamo {{vendedor}}, sou da WOW Systems!\n\nTemos um sistema desenvolvido especialmente para adegas e distribuidoras de bebidas, com PDV, controle de caixa, delivery, estoque automatizado e acompanhamento de vendas.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?",
      priceInfo: "Ideal para adegas, distribuidoras de bebidas e conveniências",
    },
    {
      title: "2ª Mensagem — Restaurantes, Delivery & Lanchonetes",
      category: "SEM_SITE",
      content:
        "Me chamo {{vendedor}}, sou da WOW Systems!\n\nTemos um sistema e cardápio digital desenvolvido especialmente para restaurantes, pizzarias e delivery, com pedidos direto no WhatsApp, controle de entregas, painel da cozinha, combos personalizados e acompanhamento de vendas.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem taxas por pedido e sem mensalidade obrigatória.\n\nPodemos conversar?",
      priceInfo: "Ideal para restaurantes, pizzarias, hamburguerias, salgados e lanchonetes",
    },
    {
      title: "2ª Mensagem — Clínicas, Estética & Barbearias",
      category: "SEM_SITE",
      content:
        "Me chamo {{vendedor}}, sou da WOW Systems!\n\nTemos um site e sistema desenvolvido especialmente para clínicas, estética e barbearias, com agendamento online, catálogo de serviços, confirmação automática no WhatsApp e controle de clientes.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?",
      priceInfo: "Ideal para clínicas odontológicas, estética, fisioterapia, pet shops e barbearias",
    },
    {
      title: "2ª Mensagem — Comércio Local & Serviços",
      category: "GERAL",
      content:
        "Me chamo {{vendedor}}, sou da WOW Systems!\n\nTemos um site e sistema desenvolvido especialmente para empresas de serviços e comércio local em {{cidade}}, com catálogo de serviços, orçamento em 1 clique no WhatsApp, destaque no Google e controle prático de pedidos.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?",
      priceInfo: "Ideal para oficinas, marmorarias, climatização, assistência técnica e lojas",
    },
    {
      title: "2ª Mensagem — Modernização de Site Antigo",
      category: "SITE_ANTIGO",
      content:
        "Me chamo {{vendedor}}, sou da WOW Systems!\n\nAnalisamos a presença digital da {{empresa}} em {{cidade}} e temos uma solução sob medida para modernizar o site atual: carregamento rápido no celular, visual profissional, melhor posicionamento no Google e botão direto para WhatsApp.\n\nNossa proposta é oferecer uma solução completa, fácil de utilizar e com o melhor custo-benefício do mercado, sem mensalidade obrigatória.\n\nPodemos conversar?",
      priceInfo: "Ideal para empresas que já possuem site lento ou desatualizado",
    },
    {
      title: "Follow-up Rápido (Sem Resposta)",
      category: "FOLLOW_UP",
      content:
        "{{saudacao}}! Passando rapidinho para saber se você conseguiu ver a mensagem anterior sobre o sistema completo para a {{empresa}}.\n\nMontamos tudo sob medida para {{nicho}}, fácil de usar e sem mensalidade obrigatória.\n\nPosso te enviar um esboço gratuito de como ficaria?",
      priceInfo: "Retomada leve 24h a 48h após a 2ª mensagem",
    },
    {
      title: "Tabela de Planos e Valores WOW",
      category: "VALORES",
      content:
        "Perfeito! Aqui estão os nossos planos da WOW Systems para colocar a {{empresa}} em outro nível em {{cidade}}:\n\n• Plano Essencial (Landing Page Alta Conversão): R$ 690 — Design exclusivo mobile-first, botão WhatsApp inteligente, mapa integrado e entrega em 5 dias úteis.\n• Plano Profissional (Site / Sistema Sob Medida): R$ 1.190 — Estrutura completa, catálogo ou agendamento, SEO local para Google e painel prático.\n• Plano Completo (Sistema + Presença Total Google): R$ 1.590 — Tudo do Profissional + otimização completa no Google Maps, sem mensalidade obrigatória.\n\nPagamento facilitado no Pix (com 5% de desconto) ou Cartão. Qual dessas opções faz mais sentido para a {{empresa}} hoje?",
      priceInfo: "Essencial R$ 690 | Profissional R$ 1.190 | Completo R$ 1.590",
    },
  ];

  const existingScriptRows = await prisma.scriptTemplate.findMany({
    select: { id: true, title: true },
  });
  const existingByTitle = new Map(existingScriptRows.map((s) => [s.title, s.id]));

  // Atualiza a "2ª Mensagem (Abordagem Principal)" para o novo estilo direto caso já exista
  const mainSecond = defaultScripts.find((s) => s.title === "2ª Mensagem (Abordagem Principal)");
  const existingMainId = mainSecond ? existingByTitle.get(mainSecond.title) : undefined;
  if (mainSecond && existingMainId) {
    await prisma.scriptTemplate.update({
      where: { id: existingMainId },
      data: { content: mainSecond.content, priceInfo: mainSecond.priceInfo },
    });
  }

  const missingScripts = defaultScripts.filter((s) => !existingByTitle.has(s.title));
  if (missingScripts.length > 0) {
    await prisma.scriptTemplate.createMany({ data: missingScripts });
    console.log(`${missingScripts.length} script(s) padrão adicionados.`);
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
