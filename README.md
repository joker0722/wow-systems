<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/banner-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./.github/assets/banner-light.svg" />
  <img alt="WOW Systems — CRM de Prospecção Ativa, Vendas, WhatsApp e IA" src="./.github/assets/banner-dark.svg" width="100%" />
</picture>

<p align="center">
  <a href="https://wowsystems.vercel.app" target="_blank"><img src="https://img.shields.io/badge/Produ%C3%A7%C3%A3o-wowsystems.vercel.app-10B981?style=flat-square&labelColor=101219" alt="Aplicação em Produção" /></a>
  <img src="https://img.shields.io/badge/Next.js-15-E6192E?style=flat-square&logo=nextdotjs&logoColor=white&labelColor=101219" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white&labelColor=101219" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Prisma-PostgreSQL-2D3748?style=flat-square&logo=prisma&logoColor=white&labelColor=101219" alt="Prisma e PostgreSQL" />
  <img src="https://img.shields.io/badge/IA-Google%20Gemini-4285F4?style=flat-square&logo=googlegemini&logoColor=white&labelColor=101219" alt="Google Gemini" />
  <img src="https://img.shields.io/badge/Auth-WebAuthn%20%2B%20PIN-E6192E?style=flat-square&labelColor=101219" alt="WebAuthn e PIN" />
  <img src="https://img.shields.io/badge/App-PWA-10B981?style=flat-square&labelColor=101219" alt="PWA" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/Licen%C3%A7a-Propriet%C3%A1ria-52525B?style=flat-square&labelColor=101219" alt="Licença Proprietária" /></a>
</p>

<p align="center">
  <a href="#principais-m%C3%B3dulos">Módulos</a> ·
  <a href="#arquitetura-do-sistema">Arquitetura</a> ·
  <a href="#seguran%C3%A7a-em-camadas">Segurança</a> ·
  <a href="#execu%C3%A7%C3%A3o-local">Execução Local</a> ·
  <a href="./OPERACOES.md">Operações</a> ·
  <a href="./WHATSAPP.md">Piloto WhatsApp</a> ·
  <a href="./LICENSE">Licença</a>
</p>

---

**WOW Systems** é um CRM comercial multi-marca (**WOW Systems** & **Vendra**) projetado para operações reais de prospecção ativa, atendimento comercial via WhatsApp, geração de propostas/esboços e controle de faturamento com prestação de contas. Construído em **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS v4**, **Prisma ORM (PostgreSQL)** e **Vercel Blob Privado**, funciona na web e como **PWA instalável** em iOS, Android, Windows, macOS e Linux.

---

## Principais Módulos

| Módulo | Capacidades Reais |
| :--- | :--- |
| **Multi-marca (WOW & Vendra)** | Alternância entre identidades visuais com isolamento de leads, scripts, ofertas, metas, faturamento e permissões configuráveis por colaborador no painel Admin. |
| **Prospecção Regional (IBGE)** | Cobertura de **27 estados e 5.571 municípios** via API oficial do IBGE com cache, deduplicação pré-busca, priorização heurística, auditoria mobile (PageSpeed), **funil Kanban**, trava atômica ao assumir lead (sem *race condition*), devolução automática em 24h e importação/exportação CSV protegida contra *CSV Formula Injection*. |
| **Central IA (Google Gemini)** | Buscador inteligente de leads em múltiplas cidades e copiloto comercial contextualizado com histórico, tabela comercial e geração de abordagens, quebra de objeções e diagnósticos. Chave `GEMINI_API_KEY` configurável no Admin e persistida com criptografia `AES-256-GCM`. |
| **WhatsApp & Mensageria** | Piloto integrado à **Meta WhatsApp Cloud API** (fila persistida com opt-in prévio e respeito a pedidos `SAIR`), além de biblioteca de scripts por nicho e adaptação automática da saudação ao fuso horário. |
| **Ofertas, Esboços & Contratos** | Catálogo e editor de ofertas, gerador de esboços interativos com link de prévia compartilhável (`/preview/[id]`), painel de propostas, contratos com aceite por link temporário (90 dias), controle de mensalidades e chamados de suporte. |
| **Faturamento & Comprovantes** | Fechamento de venda com upload obrigatório validado por *magic bytes* (`.png`, `.jpg`, `.pdf`) em **Vercel Blob Privado** e proteção IDOR. Vendedores acessam apenas suas vendas; Admin controla faturamento total, comissões, metas, ranking e aprovação de comprovantes. |
| **Experiência & PWA** | Tema claro e escuro sem *flash* ao recarregar, páginas de erro dedicadas (`401`, `403`, `404`, `500`), interface responsiva mobile-first e instalação nativa como aplicativo. |

---

## Arquitetura do Sistema

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/architecture-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="./.github/assets/architecture-light.svg" />
  <img alt="Arquitetura do sistema WOW Systems" src="./.github/assets/architecture-dark.svg" width="100%" />
</picture>

| Camada | Stack |
| :--- | :--- |
| **Interface & PWA** | `Next.js 15 (App Router)` · `React 19` · `TypeScript 5.8` · `Tailwind CSS v4` · `Lucide React` |
| **Autenticação & Borda** | `JWT (Jose / HS256)` · `SimpleWebAuthn (Passkeys / Biometria)` · `bcryptjs` · `HMAC-SHA256` |
| **Back-end & Dados** | `Next.js Route Handlers` · `Zod` · `Prisma ORM 6` · `PostgreSQL` · `Vercel Blob Privado` |
| **Integrações** | `Google Gemini API` · `Meta WhatsApp Cloud API` · `API IBGE` · `Google PageSpeed` |

---

## Segurança em Camadas

- **Autenticação por PIN + WebAuthn:** PIN de 6 dígitos armazenado com `bcrypt` + índice único `HMAC-SHA256` (nunca em texto puro), somado a login salvo por dispositivo com desbloqueio biométrico (**WebAuthn / Face ID / Windows Hello**), bloqueio por inatividade e revogação remota pelo Admin.
- **Sessão verificada de ponta a ponta:** cookie `HttpOnly` JWT validado no Edge Middleware e confrontado com o banco de dados (usuários excluídos ou desativados têm a sessão invalidada imediatamente).
- **Rate limit progressivo por IP:** bloqueio escalonado (`10 erros/min → 1h → 4h → 24h`) com painel administrativo para auditoria e desbloqueio manual.
- **Proteção de segredos e anexos:** credenciais criptografadas em repouso com `AES-256-GCM`, validação de *magic bytes* em comprovantes no Vercel Blob Privado, isolamento RBAC/IDOR por perfil e marca, e sanitização contra *CSV Formula Injection*.

---

## Execução Local

```bash
# 1. Instalar dependências
npm install

# 2. Copiar variáveis de ambiente e configurar DATABASE_URL (PostgreSQL)
cp .env.example .env

# 3. Sincronizar schema no PostgreSQL e popular dados iniciais
npx prisma db push
npm run db:seed

# 4. Iniciar servidor de desenvolvimento
npm run dev
```

### PINs iniciais (criados apenas no 1º seed em banco vazio)

| Perfil | PIN inicial |
| :--- | :--- |
| **Admin (Dono)** | `123456` |
| **Vendedor 1** | `654321` |
| **Vendedor 2** | `111222` |

### Verificação e Testes

```bash
npm run typecheck
npm run test:security
npx tsx scripts/whatsapp-test.ts
```

---

## Deploy na Vercel

O projeto está preparado para **Vercel + PostgreSQL (Prisma Postgres / Neon) + Vercel Blob Privado**:

```bash
npx vercel link
npx vercel --prod
```

Variáveis essenciais na Vercel:
- `DATABASE_URL` e `DATABASE_URL_POOLED` (integração PostgreSQL)
- `BLOB_READ_WRITE_TOKEN` (Vercel Blob Privado)
- `AUTH_SECRET` e `PIN_PEPPER` (segredos aleatórios de 32+ bytes)

Para detalhes de automações diárias, contratos, Pix estático e integração Meta WhatsApp, consulte [OPERACOES.md](./OPERACOES.md) e [WHATSAPP.md](./WHATSAPP.md).

---

## Licença

Software proprietário — **Todos os direitos reservados**. Consulte o arquivo [LICENSE](./LICENSE).
