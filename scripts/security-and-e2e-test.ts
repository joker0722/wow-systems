import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { PrismaClient } from "@prisma/client";

const BASE_URL = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const prisma = new PrismaClient();

// PNG 1x1 autêntico (magic bytes 89 50 4E 47 0D 0A 1A 0A)
const VALID_PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==",
  "base64"
);

// PDF mínimo autêntico (%PDF-1.4)
const VALID_PDF_BYTES = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");

let passed = 0;

async function test(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(err);
    process.exitCode = 1;
    throw err;
  }
}

function extractCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Expected Set-Cookie header");
  const match = setCookie.match(/wow_session=([^;]+)/);
  assert.ok(match, "Expected wow_session cookie");
  return `wow_session=${match[1]}`;
}

async function loginWithPin(pin: string, ip: string): Promise<{ res: Response; cookie?: string }> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": ip,
    },
    body: JSON.stringify({ pin }),
  });
  if (res.ok) {
    return { res, cookie: extractCookie(res) };
  }
  return { res };
}

async function main() {
  console.log(`\n=== WOW Systems — Bateria Completa de Testes Funcionais & Segurança ===`);
  console.log(`Alvo: ${BASE_URL}\n`);

  const testIps = ["203.0.113.77", "203.0.113.78", "203.0.113.10", "203.0.113.11", "203.0.113.12"];
  const createdLeadIds: string[] = [];
  const createdPreviewSlugs: string[] = [];
  const createdReceiptFiles: string[] = [];
  let createdTestUserId: string | null = null;

  // Limpeza prévia de IPs de teste
  await prisma.ipRateLimit.deleteMany({ where: { ip: { in: testIps } } });
  await prisma.loginAttempt.deleteMany({ where: { ip: { in: testIps } } });

  try {
    // 1. Headers de segurança e bloqueio de acesso não autenticado
    await test("1.1 Headers de segurança HTTP (CSP, HSTS, nosniff, SAMEORIGIN) e ocultação de X-Powered-By", async () => {
      const res = await fetch(`${BASE_URL}/login`);
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff");
      assert.equal(res.headers.get("x-frame-options"), "SAMEORIGIN");
      assert.equal(res.headers.get("x-powered-by"), null);
      assert.ok(res.headers.get("content-security-policy")?.includes("object-src 'none'"));
      assert.ok(res.headers.get("strict-transport-security")?.includes("max-age="));
    });

    await test("1.2 Bloqueio de rotas autenticadas sem sessão e rejeição de JWT forjado", async () => {
      const pageRes = await fetch(`${BASE_URL}/`, { redirect: "manual" });
      assert.ok([302, 307, 308].includes(pageRes.status), `Expected redirect, got ${pageRes.status}`);

      for (const route of ["/api/leads", "/api/sales", "/api/admin/users", "/api/scripts"]) {
        const res = await fetch(`${BASE_URL}${route}`);
        assert.equal(res.status, 401, `Expected 401 on ${route}`);
      }

      // JWT forjado
      const forged = await fetch(`${BASE_URL}/api/leads`, {
        headers: { Cookie: "wow_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJmYWtlIiwicm9sZSI6IkFETUlOIn0.invalidsig" },
      });
      assert.equal(forged.status, 401);

      // Acesso estático direto à pasta de comprovantes bloqueado
      const staticReceipt = await fetch(`${BASE_URL}/uploads/comprovantes/fake.png`);
      assert.equal(staticReceipt.status, 403);
    });

    await test("1.3 Proteção CSRF (Origin cruzado bloqueado com 403)", async () => {
      const res = await fetch(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil-attacker.example",
          Host: "127.0.0.1:3000",
          "X-Forwarded-For": "203.0.113.10",
        },
        body: JSON.stringify({ pin: "123456" }),
      });
      assert.equal(res.status, 403);
    });

    // 2. Autenticação por PIN + Rate Limit Progressivo por IP
    await test("2.1 Login válido por PIN retorna cookie HttpOnly e identifica cargo", async () => {
      const { res, cookie } = await loginWithPin("123456", "203.0.113.10");
      assert.equal(res.status, 200);
      assert.ok(cookie);
      const setCookie = res.headers.get("set-cookie") || "";
      assert.ok(setCookie.toLowerCase().includes("httponly"), "Cookie deve ser HttpOnly");
      const data = (await res.json()) as { user: { role: string } };
      assert.equal(data.user.role, "ADMIN");
    });

    const adminLogin = await loginWithPin("123456", "203.0.113.10");
    const seller1Login = await loginWithPin("654321", "203.0.113.11");
    const seller2Login = await loginWithPin("111222", "203.0.113.12");
    assert.ok(adminLogin.cookie && seller1Login.cookie && seller2Login.cookie);
    const adminCookie = adminLogin.cookie!;
    const seller1Cookie = seller1Login.cookie!;
    const seller2Cookie = seller2Login.cookie!;

    await test("2.2 Rate Limit progressivo: 10 falhas em 1 min bloqueiam por 1h (Strike 1) e travam até PIN válido", async () => {
      const attackerIp = "203.0.113.77";
      for (let i = 1; i <= 9; i++) {
        const { res } = await loginWithPin("999999", attackerIp);
        assert.equal(res.status, 401, `Attempt ${i} should return 401`);
        const body = (await res.json()) as { rateLimit: { remainingAttempts: number } };
        assert.equal(body.rateLimit.remainingAttempts, 10 - i);
      }

      // 10ª tentativa aciona bloqueio de 1 hora
      const tenth = await loginWithPin("999999", attackerIp);
      assert.equal(tenth.res.status, 429);
      const tenthBody = (await tenth.res.json()) as {
        rateLimit: { blocked: boolean; strikeCount: number; remainingSeconds: number };
      };
      assert.equal(tenthBody.rateLimit.blocked, true);
      assert.equal(tenthBody.rateLimit.strikeCount, 1);
      assert.ok(
        tenthBody.rateLimit.remainingSeconds >= 3500 && tenthBody.rateLimit.remainingSeconds <= 3605,
        `Strike 1 deve bloquear por ~1h, recebeu ${tenthBody.rateLimit.remainingSeconds}s`
      );

      // Mesmo PIN válido é bloqueado enquanto durar o lock
      const validWhileBlocked = await loginWithPin("123456", attackerIp);
      assert.equal(validWhileBlocked.res.status, 429);

      // Status endpoint reporta bloqueio ativo
      const statusRes = await fetch(`${BASE_URL}/api/auth/status`, {
        headers: { "X-Forwarded-For": attackerIp },
      });
      const statusBody = (await statusRes.json()) as { rateLimit: { blocked: boolean } };
      assert.equal(statusBody.rateLimit.blocked, true);
    });

    await test("2.3 Escalonamento de bloqueio: 2ª infração = 4h e 3ª infração = 24h + desbloqueio pelo Admin", async () => {
      const repeatIp = "203.0.113.78";
      // Simula fim do 1º bloqueio (strikeCount = 1, lockedUntil no passado)
      await prisma.ipRateLimit.create({
        data: {
          ip: repeatIp,
          failedAttempts: 9,
          windowStart: new Date(),
          lockedUntil: new Date(Date.now() - 1000),
          strikeCount: 1,
        },
      });

      // Próxima falha dispara Strike 2 (4h = 14400s)
      const strike2 = await loginWithPin("000000", repeatIp);
      assert.equal(strike2.res.status, 429);
      const s2Body = (await strike2.res.json()) as {
        rateLimit: { strikeCount: number; remainingSeconds: number };
      };
      assert.equal(s2Body.rateLimit.strikeCount, 2);
      assert.ok(
        s2Body.rateLimit.remainingSeconds >= 14300 && s2Body.rateLimit.remainingSeconds <= 14405,
        `Strike 2 deve ser 4h, recebeu ${s2Body.rateLimit.remainingSeconds}s`
      );

      // Expira lock do Strike 2 e dispara Strike 3 (24h = 86400s)
      await prisma.ipRateLimit.update({
        where: { ip: repeatIp },
        data: { failedAttempts: 9, windowStart: new Date(), lockedUntil: new Date(Date.now() - 1000) },
      });
      const strike3 = await loginWithPin("000000", repeatIp);
      assert.equal(strike3.res.status, 429);
      const s3Body = (await strike3.res.json()) as {
        rateLimit: { strikeCount: number; remainingSeconds: number };
      };
      assert.equal(s3Body.rateLimit.strikeCount, 3);
      assert.ok(
        s3Body.rateLimit.remainingSeconds >= 86300 && s3Body.rateLimit.remainingSeconds <= 86405,
        `Strike 3 deve ser 24h, recebeu ${s3Body.rateLimit.remainingSeconds}s`
      );

      // Admin desbloqueia o IP via API
      const unlockRes = await fetch(`${BASE_URL}/api/admin/rate-limits/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ ip: repeatIp }),
      });
      assert.equal(unlockRes.status, 200);

      // Agora o IP consegue logar normalmente
      const afterUnlock = await loginWithPin("654321", repeatIp);
      assert.equal(afterUnlock.res.status, 200);
    });

    // 3. RBAC (Vendedor não pode acessar nada de Admin)
    await test("3.1 RBAC: Vendedor bloqueado em todas as rotas administrativas (403)", async () => {
      const adminOnlyChecks: Array<{ method: string; url: string; body?: unknown }> = [
        { method: "GET", url: "/api/admin/users" },
        { method: "POST", url: "/api/admin/users", body: { name: "Hack", role: "ADMIN" } },
        { method: "GET", url: "/api/admin/rate-limits" },
        { method: "POST", url: "/api/admin/rate-limits/unlock", body: { ip: "203.0.113.77" } },
        {
          method: "POST",
          url: "/api/leads",
          body: { companyName: "X", niche: "Y", phone: "19999999999", city: "Americana", state: "SP" },
        },
        { method: "POST", url: "/api/leads/import", body: { csv: "empresa,telefone,cidade\nA,19999999999,SP" } },
        {
          method: "POST",
          url: "/api/scripts",
          body: { title: "Hack", category: "GERAL", content: "Conteúdo hack" },
        },
      ];

      for (const chk of adminOnlyChecks) {
        const res = await fetch(`${BASE_URL}${chk.url}`, {
          method: chk.method,
          headers: {
            Cookie: seller1Cookie,
            ...(chk.body ? { "Content-Type": "application/json" } : {}),
          },
          ...(chk.body ? { body: JSON.stringify(chk.body) } : {}),
        });
        assert.equal(res.status, 403, `Vendedor deveria receber 403 em ${chk.method} ${chk.url}`);
      }
    });

    // 4. Trava atômica de conflito ("Assumir Lead") sob concorrência simultânea + IDOR
    let testLeadId = "";
    await test("4.1 Admin cria lead e validação bloqueia URL javascript: XSS", async () => {
      const badUrlRes = await fetch(`${BASE_URL}/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          companyName: "Empresa XSS",
          niche: "Teste",
          phone: "19998887766",
          city: "Americana",
          state: "SP",
          websiteUrl: "javascript:alert(1)",
        }),
      });
      assert.equal(badUrlRes.status, 400);

      const okRes = await fetch(`${BASE_URL}/api/leads`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          companyName: "Oficina Teste Concorrência",
          niche: "Serviços Locais",
          phone: "19998887766",
          city: "Americana",
          state: "SP",
          difficulties: ["Não possui site", "Sem WhatsApp"],
        }),
      });
      assert.equal(okRes.status, 201);
      const data = (await okRes.json()) as { lead: { id: string } };
      testLeadId = data.lead.id;
      createdLeadIds.push(testLeadId);
    });

    let winnerCookie = "";
    let loserCookie = "";
    await test("4.2 Trava atômica (race condition): 2 vendedores simultâneos -> exatamente 1 vence e 1 recebe 409", async () => {
      const [r1, r2] = await Promise.all([
        fetch(`${BASE_URL}/api/leads/${testLeadId}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: seller1Cookie },
          body: JSON.stringify({ markContacted: false }),
        }),
        fetch(`${BASE_URL}/api/leads/${testLeadId}/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: seller2Cookie },
          body: JSON.stringify({ markContacted: false }),
        }),
      ]);

      const statuses = [r1.status, r2.status].sort();
      assert.deepEqual(statuses, [200, 409], `Esperado [200, 409], obtido ${statuses}`);

      winnerCookie = r1.status === 200 ? seller1Cookie : seller2Cookie;
      loserCookie = r1.status === 200 ? seller2Cookie : seller1Cookie;

      // Lead some da fila livre do perdedor
      const loserFree = await fetch(`${BASE_URL}/api/leads?scope=free`, {
        headers: { Cookie: loserCookie },
      });
      const loserFreeBody = (await loserFree.json()) as { leads: Array<{ id: string }> };
      assert.ok(
        !loserFreeBody.leads.some((l) => l.id === testLeadId),
        "Lead assumido não pode aparecer na fila livre do outro vendedor"
      );

      // IDOR: perdedor não pode ler nem editar o lead do vencedor
      const idorGet = await fetch(`${BASE_URL}/api/leads/${testLeadId}`, {
        headers: { Cookie: loserCookie },
      });
      assert.equal(idorGet.status, 403);

      const idorPatch = await fetch(`${BASE_URL}/api/leads/${testLeadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: loserCookie },
        body: JSON.stringify({ notes: "Tentativa IDOR" }),
      });
      assert.equal(idorPatch.status, 403);
    });

    // 5. Faturamento obrigatório com comprovante + Segurança de Upload
    await test("5.1 Impede marcar lead como FECHADO sem comprovante via PATCH", async () => {
      const res = await fetch(`${BASE_URL}/api/leads/${testLeadId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: winnerCookie },
        body: JSON.stringify({ status: "FECHADO" }),
      });
      assert.equal(res.status, 400);
    });

    let uploadedReceiptUrl = "";
    await test("5.2 Upload de comprovante rejeita arquivo HTML/SVG disfarçado e aceita PNG/PDF reais", async () => {
      // Arquivo malicioso disfarçado de PNG
      const fakeForm = new FormData();
      fakeForm.append(
        "file",
        new Blob(["<html><script>alert('xss')</script></html>"], { type: "image/png" }),
        "malicioso.png"
      );
      const fakeRes = await fetch(`${BASE_URL}/api/uploads/receipt`, {
        method: "POST",
        headers: { Cookie: winnerCookie },
        body: fakeForm,
      });
      assert.equal(fakeRes.status, 400, "Magic bytes devem rejeitar HTML disfarçado de PNG");

      // PNG real
      const pngForm = new FormData();
      pngForm.append("file", new Blob([VALID_PNG_BYTES], { type: "image/png" }), "comprovante.png");
      const pngRes = await fetch(`${BASE_URL}/api/uploads/receipt`, {
        method: "POST",
        headers: { Cookie: winnerCookie },
        body: pngForm,
      });
      assert.equal(pngRes.status, 201);
      const pngBody = (await pngRes.json()) as { receiptUrl: string; filename: string };
      uploadedReceiptUrl = pngBody.receiptUrl;
      createdReceiptFiles.push(pngBody.filename);

      // PDF real também aceito
      const pdfForm = new FormData();
      pdfForm.append("file", new Blob([VALID_PDF_BYTES], { type: "application/pdf" }), "doc.pdf");
      const pdfRes = await fetch(`${BASE_URL}/api/uploads/receipt`, {
        method: "POST",
        headers: { Cookie: winnerCookie },
        body: pdfForm,
      });
      assert.equal(pdfRes.status, 201);
      const pdfBody = (await pdfRes.json()) as { filename: string };
      createdReceiptFiles.push(pdfBody.filename);

      // Path traversal bloqueado
      const traversalRes = await fetch(`${BASE_URL}/api/uploads/receipt/..%2F..%2F.env`, {
        headers: { Cookie: adminCookie },
      });
      assert.ok([400, 404].includes(traversalRes.status));
    });

    let createdSaleId = "";
    await test("5.3 Fechamento com comprovante + IDOR no comprovante + aprovação restrita ao Admin", async () => {
      // Outro vendedor não pode fechar o lead do vencedor
      const wrongSellerSale = await fetch(`${BASE_URL}/api/sales`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: loserCookie },
        body: JSON.stringify({
          leadId: testLeadId,
          amount: 1190,
          paymentMethod: "PIX",
          receiptUrl: uploadedReceiptUrl,
        }),
      });
      assert.equal(wrongSellerSale.status, 403);

      // Vendedor dono fecha corretamente
      const saleRes = await fetch(`${BASE_URL}/api/sales`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: winnerCookie },
        body: JSON.stringify({
          leadId: testLeadId,
          amount: 1190,
          paymentMethod: "PIX",
          receiptUrl: uploadedReceiptUrl,
          receiptMimeType: "image/png",
          notes: "Venda validada no teste automatizado",
        }),
      });
      assert.equal(saleRes.status, 201);
      const saleBody = (await saleRes.json()) as { sale: { id: string; status: string } };
      createdSaleId = saleBody.sale.id;
      assert.equal(saleBody.sale.status, "PENDENTE");

      // IDOR: perdedor não pode visualizar comprovante do vencedor
      const idorReceipt = await fetch(`${BASE_URL}${uploadedReceiptUrl}`, {
        headers: { Cookie: loserCookie },
      });
      assert.equal(idorReceipt.status, 403);

      // Vendedor dono consegue visualizar próprio comprovante
      const ownReceipt = await fetch(`${BASE_URL}${uploadedReceiptUrl}`, {
        headers: { Cookie: winnerCookie },
      });
      assert.equal(ownReceipt.status, 200);
      assert.equal(ownReceipt.headers.get("content-type"), "image/png");

      // Vendedor não pode auto-aprovar venda
      const selfApprove = await fetch(`${BASE_URL}/api/sales/${createdSaleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: winnerCookie },
        body: JSON.stringify({ status: "APROVADO" }),
      });
      assert.equal(selfApprove.status, 403);

      // Admin visualiza comprovante e aprova venda
      const adminReceipt = await fetch(`${BASE_URL}${uploadedReceiptUrl}`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(adminReceipt.status, 200);

      const approveRes = await fetch(`${BASE_URL}/api/sales/${createdSaleId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ status: "APROVADO" }),
      });
      assert.equal(approveRes.status, 200);
      const approved = (await approveRes.json()) as { sale: { status: string } };
      assert.equal(approved.sale.status, "APROVADO");
    });

    // 6. Gerador de Esboços + Validação de cor + Rota Pública /preview/[slug]
    await test("6.1 Gerador de esboços valida cor hex contra CSS injection e expõe /preview/[slug] público", async () => {
      const badColor = await fetch(`${BASE_URL}/api/previews`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: winnerCookie },
        body: JSON.stringify({
          templateType: "RESTAURANTE",
          companyName: "Restaurante Injeção",
          accentColor: "red; background: url(https://evil.test)",
        }),
      });
      assert.equal(badColor.status, 400);

      const okPrev = await fetch(`${BASE_URL}/api/previews`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: winnerCookie },
        body: JSON.stringify({
          leadId: testLeadId,
          templateType: "SERVICOS_LOCAIS",
          companyName: "Oficina Teste Concorrência",
          accentColor: "#10B981",
        }),
      });
      assert.equal(okPrev.status, 201);
      const prevBody = (await okPrev.json()) as { preview: { slug: string } };
      createdPreviewSlugs.push(prevBody.preview.slug);

      // Rota pública sem cookie funciona
      const publicPage = await fetch(`${BASE_URL}/preview/${prevBody.preview.slug}`);
      assert.equal(publicPage.status, 200);
      const html = await publicPage.text();
      assert.ok(html.includes("Oficina Teste Concorrência"));
    });

    // 7. Unicidade de PIN e Expiração Automática 24h
    await test("7.1 Unicidade de PIN no banco (409 em PIN duplicado) e criação com PIN gerado", async () => {
      const dupRes = await fetch(`${BASE_URL}/api/admin/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ name: "Duplicado", role: "VENDEDOR", pin: "123456" }),
      });
      assert.equal(dupRes.status, 409);

      const okUser = await fetch(`${BASE_URL}/api/admin/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ name: "Vendedor Temporário Teste", role: "VENDEDOR" }),
      });
      assert.equal(okUser.status, 201);
      const uBody = (await okUser.json()) as { user: { id: string }; generatedPin: string };
      createdTestUserId = uBody.user.id;
      assert.match(uBody.generatedPin, /^\d{6}$/);
    });

    await test("7.1b Somente Admin pode redefinir senha (PIN) e excluir usuário (Vendedor recebe 403)", async () => {
      assert.ok(createdTestUserId);

      // Vendedor tentando redefinir PIN ou excluir -> 403
      const sellerReset = await fetch(`${BASE_URL}/api/admin/users/${createdTestUserId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: seller1Cookie },
        body: JSON.stringify({ pin: "778899" }),
      });
      assert.equal(sellerReset.status, 403);

      const sellerDelete = await fetch(`${BASE_URL}/api/admin/users/${createdTestUserId}`, {
        method: "DELETE",
        headers: { Cookie: seller1Cookie },
      });
      assert.equal(sellerDelete.status, 403);

      // Admin não pode excluir a própria conta -> 400
      const adminMeRes = await fetch(`${BASE_URL}/api/auth/me`, {
        headers: { Cookie: adminCookie },
      });
      const adminMe = (await adminMeRes.json()) as { user: { id: string } };
      const selfDelete = await fetch(`${BASE_URL}/api/admin/users/${adminMe.user.id}`, {
        method: "DELETE",
        headers: { Cookie: adminCookie },
      });
      assert.equal(selfDelete.status, 400);

      // Admin redefine PIN manualmente e novo PIN funciona no login
      const resetRes = await fetch(`${BASE_URL}/api/admin/users/${createdTestUserId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ pin: "778899" }),
      });
      assert.equal(resetRes.status, 200);

      const loginNewPin = await loginWithPin("778899", "203.0.113.10");
      assert.equal(loginNewPin.res.status, 200);

      // Admin exclui o usuário de teste
      const deleteRes = await fetch(`${BASE_URL}/api/admin/users/${createdTestUserId}`, {
        method: "DELETE",
        headers: { Cookie: adminCookie },
      });
      assert.equal(deleteRes.status, 200);
      createdTestUserId = null;
    });

    await test("7.2 Expiração automática (24h sem contato devolve lead à fila livre)", async () => {
      const seller = await prisma.user.findFirst({ where: { role: "VENDEDOR" } });
      assert.ok(seller);

      const staleLead = await prisma.lead.create({
        data: {
          companyName: "Empresa Expirada 25h",
          niche: "Teste",
          phone: "19991110000",
          city: "Americana",
          state: "SP",
          status: "EM_ATENDIMENTO",
          assignedToId: seller.id,
          assignedAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
          contactedAt: null,
        },
      });
      createdLeadIds.push(staleLead.id);

      const res = await fetch(`${BASE_URL}/api/leads?scope=free`, {
        headers: { Cookie: seller1Cookie },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as { leads: Array<{ id: string; status: string }> };
      const returned = body.leads.find((l) => l.id === staleLead.id);
      assert.ok(returned, "Lead expirado deveria ter voltado automaticamente para DISPONIVEL");
      assert.equal(returned.status, "DISPONIVEL");
    });

    // 8. Segurança das rotas de IA (Gemini) e Esboços-Base
    await test("8.1 Rotas de IA bloqueiam acesso não autenticado (401) e RBAC bloqueia Vendedor em config/referências (403)", async () => {
      for (const aiRoute of ["/api/ai/status", "/api/preview-references"]) {
        const unauth = await fetch(`${BASE_URL}${aiRoute}`);
        assert.equal(unauth.status, 401, `Esperado 401 sem sessão em ${aiRoute}`);
      }

      const sellerConfig = await fetch(`${BASE_URL}/api/admin/ai-config`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: seller1Cookie },
        body: JSON.stringify({ apiKey: "AIzaFakeKey1234567890" }),
      });
      assert.equal(sellerConfig.status, 403);

      const sellerRef = await fetch(`${BASE_URL}/api/preview-references`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: seller1Cookie },
        body: JSON.stringify({
          name: "Hack Ref",
          niche: "Teste",
          sourceHtml: "<!DOCTYPE html><html><body>Teste</body></html>",
        }),
      });
      assert.equal(sellerRef.status, 403);

      // Status de IA nunca vaza chave mascarada para Vendedor
      const sellerStatus = await fetch(`${BASE_URL}/api/ai/status`, {
        headers: { Cookie: seller1Cookie },
      });
      assert.equal(sellerStatus.status, 200);
      const sellerStatusBody = (await sellerStatus.json()) as { maskedKey: string | null };
      assert.equal(sellerStatusBody.maskedKey, null);
    });

    await test("8.2 Admin cadastra e remove esboço-base de referência para o Gemini", async () => {
      const createRef = await fetch(`${BASE_URL}/api/preview-references`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          name: "Modelo Base Teste",
          niche: "Restaurante",
          description: "Base HTML limpa para testes",
          sourceHtml: "<!DOCTYPE html><html><body><h1>Base Restaurante</h1></body></html>",
        }),
      });
      assert.equal(createRef.status, 201);
      const refBody = (await createRef.json()) as { reference: { id: string } };

      const delRef = await fetch(`${BASE_URL}/api/preview-references/${refBody.reference.id}`, {
        method: "DELETE",
        headers: { Cookie: adminCookie },
      });
      assert.equal(delRef.status, 200);
    });

    // 9. Healthcheck e Exportação CSV protegida por RBAC
    await test("9.1 Healthcheck público (/api/health) responde 200 com banco conectado", async () => {
      const res = await fetch(`${BASE_URL}/api/health`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as { ok: boolean; database: string };
      assert.equal(data.ok, true);
      assert.equal(data.database, "connected");
    });

    await test("9.2 Exportação CSV (/api/leads/export) bloqueia anônimo (401) e Vendedor (403) e libera Admin (200)", async () => {
      const anon = await fetch(`${BASE_URL}/api/leads/export`);
      assert.equal(anon.status, 401);

      const sellerExp = await fetch(`${BASE_URL}/api/leads/export`, {
        headers: { Cookie: seller1Cookie },
      });
      assert.equal(sellerExp.status, 403);

      const adminExp = await fetch(`${BASE_URL}/api/leads/export`, {
        headers: { Cookie: adminCookie },
      });
      assert.equal(adminExp.status, 200);
      assert.ok(adminExp.headers.get("content-type")?.includes("text/csv"));
      const csvBody = await adminExp.text();
      assert.ok(csvBody.includes("Cantina Bella Massa"));
    });

    console.log(`\n✅ TODOS OS ${passed} TESTES FUNCIONAIS E DE SEGURANÇA PASSARAM!\n`);
  } finally {
    // Limpeza completa para deixar o banco limpo com os dados de seed originais
    if (createdPreviewSlugs.length > 0) {
      await prisma.sitePreview.deleteMany({ where: { slug: { in: createdPreviewSlugs } } });
    }
    if (createdLeadIds.length > 0) {
      await prisma.lead.deleteMany({ where: { id: { in: createdLeadIds } } });
    }
    if (createdTestUserId) {
      await prisma.user.delete({ where: { id: createdTestUserId } }).catch(() => {});
    }
    await prisma.ipRateLimit.deleteMany({ where: { ip: { in: testIps } } });
    await prisma.loginAttempt.deleteMany({ where: { ip: { in: testIps } } });

    for (const filename of createdReceiptFiles) {
      const fullPath = path.join(process.cwd(), "public", "uploads", "comprovantes", filename);
      await fs.unlink(fullPath).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("\n❌ Falha na bateria de testes:", err);
  process.exit(1);
});
