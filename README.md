# WOW Systems — CRM de Prospecção Ativa, Vendas & IA (Gemini)

CRM comercial completo desenvolvido em **Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 + Prisma ORM (PostgreSQL) + Vercel Blob Privado**, pronto para uso como aplicativo instalável (**PWA**) em **iPhone (iOS), Android, Windows, Mac e Linux**.

## Funcionalidades Principais

- **Autenticação por PIN de 6 dígitos + Rate Limit Progressivo por IP:**
  - Sessão em cookie `HttpOnly` JWT (HS256) verificada no Edge Middleware e contra o banco de dados.
  - PINs armazenados com `bcrypt` + índice `HMAC-SHA256` único (nunca em texto puro).
  - Bloqueio progressivo por IP (10 erros/min → 1h → 4h → 24h) com desbloqueio pelo Admin.
  - Gestão completa de equipe pelo Admin: criar usuário, desativar/reativar, redefinir senha (PIN) e excluir permanentemente.
- **Prospecção em Todo o Brasil (27 Estados + 5.571 Municípios IBGE):**
  - Seletor regional de estados e múltiplas cidades integrado à API oficial do IBGE com cache.
  - Trava atômica ao assumir lead (sem *race condition*) e expiração automática em 24h sem contato.
  - Importação e exportação segura em CSV (protegida contra *CSV Formula Injection*).
- **Central IA (Google Gemini 3.5 Flash-Lite com Auto-Descoberta):**
  - **Buscador de Leads em Múltiplas Cidades:** encontra até 25 empresas por busca distribuídas nas cidades escolhidas.
  - **Copiloto Comercial IA:** gera abordagens no formato direto de 4 parágrafos, quebra de objeções, propostas e diagnósticos.
  - Chave `GEMINI_API_KEY` configurável via painel Admin (salva criptografada com `AES-256-GCM`).
- **Mensageria Inteligente & Fuso Horário:**
  - Seletor de fuso horário na barra lateral que adapta automaticamente a **1ª Mensagem** (`Bom dia / Boa tarde / Boa noite, tudo bem?`).
  - Biblioteca de **2ª Mensagem** no estilo direto por nicho (Adegas, Restaurantes/Delivery, Clínicas/Barbearias, Comércio/Serviços, Modernização e Follow-up) com seleção automática pelo nicho do lead.
- **Faturamento, Comprovantes & Isolamento de Permissões:**
  - Modal obrigatório ao fechar venda com validação de *magic bytes* (`.png`, `.jpg`, `.pdf`) salvo em **Vercel Blob Privado** com proteção IDOR.
  - Vendedores visualizam **exclusivamente** suas próprias vendas e valores; Admin visualiza o faturamento total, ranking e aprovação de comprovantes.
- **Visual Executivo (Tema Claro & Escuro) + Páginas de Erro Personalizadas + PWA:**
  - Tema Claro e Tema Escuro sem *flash* ao recarregar, páginas `404`/`500`/`401`/`403` personalizadas e instalação nativa em iOS, Android, Windows, Mac e Linux.

---

## Execução Local

```bash
# 1. Instalar dependências
npm install

# 2. Copiar variáveis de ambiente e preencher DATABASE_URL (PostgreSQL)
cp .env.example .env

# 3. Sincronizar banco e popular dados iniciais
npx prisma db push
npm run db:seed

# 4. Rodar em modo desenvolvimento
npm run dev
```

### PINs Iniciais (criados apenas no 1º seed em banco vazio)
- **Admin (Dono):** `123456`
- **Vendedor 1:** `654321`
- **Vendedor 2:** `111222`

---

## Deploy na Vercel

O projeto está configurado para **Vercel + PostgreSQL (Prisma Postgres / Neon) + Vercel Blob Privado**:

```bash
npx vercel link
npx vercel --prod
```

Variáveis necessárias na Vercel:
- `DATABASE_URL` e `DATABASE_URL_POOLED` (injetadas automaticamente pela integração Prisma Postgres)
- `BLOB_READ_WRITE_TOKEN` (injetada automaticamente pelo Vercel Blob Privado)
- `AUTH_SECRET` e `PIN_PEPPER` (*Secrets* aleatórios de 32+ bytes)

---

## Licença

Software proprietário — **Todos os direitos reservados**. Consulte o arquivo [LICENSE](./LICENSE).
