# PROMPT MASTER — WOW SYSTEMS (CRM DE PROSPECÇÃO ATIVA & VENDAS)

Atue como um Engenheiro de Software Sênior Full-Stack e UI/UX Designer. Sua tarefa é criar o sistema web completo **WOW Systems**, um CRM de Prospecção Ativa, Gestão de Vendedores e Controle de Faturamento focado em agências de criação de sites.

---

## 1. STACK TECNOLÓGICA RECOMENDADA
- **Framework:** Next.js (App Router) + TypeScript
- **Estilização:** Tailwind CSS + `lucide-react` (ícones) + componentes limpos (estilo shadcn/ui)
- **Banco de Dados & ORM:** Prisma ORM com SQLite (configurado para fácil migração para PostgreSQL)
- **Autenticação:** Sessão via HTTP-only Cookie (JWT) baseada exclusivamente em PIN único de 6 dígitos
- **Uploads:** Armazenamento local em `/public/uploads/comprovantes` (preparado para S3/R2 no futuro)

---

## 2. IDENTIDADE VISUAL & DESIGN SYSTEM (DARK MODE ALTO CONTRASTE)
Siga rigorosamente esta paleta e estilo SaaS moderno:
- **Fundo Principal:** `#0A0A0C`
- **Cards, Modais e Gavetas:** `#141418` com bordas sutis `#242429`
- **Cor Primária (Marca / Destaques):** `#E11D48` (Vermelho Carmesim)
- **Texto Principal / Secundário:** `#FFFFFF` / `#A1A1AA`
- **Ação de Venda / WhatsApp / Disponível:** `#10B981` (Verde Esmeralda)
- **Alertas / Dores do Lead:** `#F59E0B` (Âmbar)
- **Erros / Bloqueio / Rate Limit:** `#EF4444` (Vermelho)

### Layout Principal (3 Colunas no Workspace)
1. **Sidebar Esquerda (Fixa):**
   - Logo **WOW Systems** (subtítulo `PROSPECÇÃO & VENDAS`).
   - Navegação: *Prospecção Regional*, *Meus Atendimentos* (com badge de contagem), *Fila de Leads Livres*, *Scripts de Vendas*, *Faturamento & Comprovantes*, *Gerador de Esboços*, *Configurações / Equipe* (visível apenas para Admin).
   - Rodapé da sidebar: Indicador da sessão ativa (Nome + Cargo + status do Rate Limit) e botão de Sair.
2. **Barra Superior (Topbar):**
   - Seletor regional (Estado + Múltiplas Cidades).
   - Barra de busca global (por nome da empresa, nicho ou telefone).
   - Perfil do usuário logado à direita.
3. **Área Central + Gaveta Lateral Direita (Slide-over Drawer):**
   - **Topo:** 3 cards de KPIs (*Leads Livres*, *Em Atendimento com barra de meta diária*, *Faturamento do Mês*).
   - **Abas de Filtro Rápido:** `Todos`, `Sem Site`, `Site Antigo`, `Sem WhatsApp`.
   - **Tabela/Lista de Leads:** Nome da empresa, nicho, tags coloridas de dificuldade, status, cidade e botão de ação (`Assumir Lead`).
   - **Gaveta Direita (Ficha Detalhada do Lead):** Abre ao clicar em qualquer lead, exibindo telefone, endereço, link do Google Maps, lista de dificuldades detectadas, botão verde destacado **"ASSUMIR LEAD & CHAMAR NO WHATSAPP"**, seletor de script pré-pronto com texto editável e card de **Esboço Prévio (Desktop + Mobile)**.

---

## 3. REGRAS DE NEGÓCIO & FUNCIONALIDADES OBRIGATÓRIAS

### A. Autenticação por PIN + Rate Limit Progressivo por IP
- **Tela de Login:** Fundo `#0A0A0C`, card centralizado com logo **WOW Systems** e input de **6 dígitos numéricos** (com foco automático e suporte a teclado numérico). Não usar e-mail nem senha — o PIN identifica diretamente o usuário e seu cargo.
- **Segurança Server-Side (Middleware / API Route):**
  - Capturar o IP real do cliente (`x-forwarded-for` ou `remoteAddress`) e registrar tentativas falhas na tabela `LoginAttempt` / `IpBlock`.
  - **Regra:** Máximo de **10 tentativas erradas em 1 minuto** por IP.
  - **Bloqueio Progressivo:**
    - 1ª violação: bloqueio de **1 hora**.
    - 2ª violação (reincidência do mesmo IP): bloqueio de **4 horas**.
    - 3ª+ violação: bloqueio de **24 horas**.
  - Enquanto bloqueado, a tela de login deve travar o input e exibir um **contador regressivo em tempo real** informando quando o acesso será liberado.
  - Feedback visual de erro (animação shake) mostrando quantas tentativas restam antes do bloqueio.

### B. Prospecção Regional & Trava de Conflito (Assumir Lead)
- **Filtros:** Estado, Cidade(s), Nicho e Dificuldade (ex: `Sem Site`, `Site Antigo/Lento`, `Sem Presença no Google`, `Sem Botão WhatsApp`).
- **Entrada de Leads:** Permitir ao Admin cadastrar leads manualmente ou importar via **CSV** (estruturar o service de prospecção de forma modular para futura integração com Google Places API).
- **Trava Atômica ("Assumir Lead"):**
  - Leads novos nascem com status `DISPONIVEL`.
  - Quando um vendedor clica em **"Assumir Lead"**, o backend faz uma atualização atômica verificando se ainda está `DISPONIVEL` (evitando race condition).
  - **Visibilidade:** Assim que assumido pelo Vendedor A, o botão de assumir e o lead **somem da fila de leads livres dos outros vendedores** e passam a aparecer apenas na aba **"Meus Atendimentos"** do Vendedor A (o Admin continua vendo tudo e pode liberar/transferir o lead manualmente).
  - **Expiração automática:** Se o vendedor assumir um lead e não registrar nenhum contato em **24 horas**, o sistema permite/executa a devolução automática para a fila livre.

### C. Central do Vendedor & Disparo de WhatsApp
- **Aba "Meus Atendimentos":** Mostra claramente:
  - Quem já recebeu mensagem vs. quem falta chamar.
  - Contadores de progresso (ex: *"18 / 25 contatados hoje — faltam 7"*).
  - Status do funil: `EM_ATENDIMENTO` -> `CONTATADO` -> `NEGOCIACAO` -> `FECHADO` ou `PERDIDO`.
- **Scripts Pré-Prontos e Valores:**
  - Biblioteca de mensagens editável pelo Admin, contendo abordagens (ex: *Empresa sem site*, *Site antigo*, *Tabela de valores*).
  - Suporte a variáveis dinâmicas: `{{empresa}}`, `{{cidade}}`, `{{vendedor}}`, `{{dificuldade}}`.
- **Integração WhatsApp:**
  - Botão **"Chamar no WhatsApp"** monta automaticamente o link `https://wa.me/55{telefone}?text={mensagem_codificada}` com o script selecionado já preenchido com os dados do lead.
  - Ao clicar, marca automaticamente o lead como `CONTATADO` e registra o timestamp `contactedAt`.

### D. Faturamento & Prestação de Contas (Comprovantes)
- Como a operação pode compartilhar um único WhatsApp, toda venda fechada exige comprovação:
  - Ao alterar o status de um lead para `FECHADO`, abrir um **Modal Obrigatório de Fechamento** solicitando:
    1. Valor da venda (R$)
    2. Forma de pagamento (Pix, Cartão, Boleto, Dinheiro)
    3. Upload obrigatório do **Comprovante** (`.png`, `.jpg`, `.jpeg`, `.pdf`)
    4. Observações (opcional)
- **Painel de Faturamento:**
  - **Vendedor:** Vê suas próprias vendas fechadas, valor total vendido e status de conferência (`PENDENTE` / `APROVADO`).
  - **Admin (Dono):** Vê faturamento total do mês, ticket médio, taxa de conversão, ranking de vendedores e tabela completa com botão para **visualizar o comprovante em modal** e **Aprovar/Reprovar** o lançamento.

### E. Gestão de Cargos (RBAC) e Equipe
- **Cargos:** `ADMIN` (Dono) e `VENDEDOR`.
- **Painel de Equipe (Apenas Admin):**
  - Criar, editar e desativar usuários.
  - Definir/gerar PIN único de 6 dígitos (validação de unicidade no banco).
  - Visualizar e desbloquear IPs travados pelo Rate Limit.

### F. Módulo Gerador de Esboços (Estrutura Inicial / MVP)
- Dentro da ficha do cliente e na aba **Gerador de Esboços**:
  - Permitir escolher um **Template Base** (ex: *Restaurante*, *Clínica*, *Serviços Locais*), preencher o nome da empresa e cor de destaque.
  - Gerar um **link prévio compartilhável** (`/preview/[id]`) e exibir um visualizador interativo com alternância ou visão lado a lado de **Desktop + Celular**, permitindo ao vendedor enviar a prévia visual para o cliente.

---

## 4. MODELAGEM DE DADOS (PRISMA SCHEMA)
Crie os seguintes modelos principais:
- `User` (id, name, role: ADMIN|VENDEDOR, pinHash/pinUnique, active, dailyGoal, createdAt)
- `IpRateLimit` (ip, failedAttempts, windowStart, lockedUntil, strikeCount)
- `Lead` (id, companyName, niche, phone, city, state, address, googleMapsUrl, difficulties JSON/string, hasWebsite, websiteUrl, status, assignedToId, assignedAt, contactedAt, notes, createdAt)
- `ScriptTemplate` (id, title, category, content, priceInfo, createdAt)
- `Sale` (id, leadId, sellerId, amount, paymentMethod, receiptUrl, status: PENDENTE|APROVADO|REJEITADO, notes, createdAt)
- `SitePreview` (id, slug, leadId, templateType, companyName, accentColor, createdAt)

---

## 5. DADOS INICIAIS (SEED AUTOMÁTICO)
Crie um script `prisma/seed.ts` que popule o banco automaticamente para teste imediato:
1. **Usuários:**
   - Admin (Dono): PIN `123456`
   - Vendedor 1 (Marcos Silva): PIN `654321`
   - Vendedor 2 (Lucas Ferreira): PIN `111222`
2. **Leads de exemplo:** 10 empresas fictícias nas cidades de *Americana*, *Santa Bárbara d'Oeste* e *Piracicaba* (SP), com diferentes dificuldades (`Não possui site`, `Site Antigo / Lento`, `Sem WhatsApp`).
3. **Scripts de exemplo:** 3 templates prontos (Abordagem Sem Site, Abordagem Site Antigo, Tabela de Planos e Valores).

---

## 6. PLANO DE EXECUÇÃO
Execute passo a passo, garantindo que não haja erros de TypeScript ou build:
1. Inicialize o projeto Next.js + Tailwind + Prisma e crie o `schema.prisma` + `seed.ts`.
2. Implemente o sistema de login por PIN com o middleware/API de Rate Limit progressivo por IP.
3. Construa o layout principal (Sidebar, Topbar, KPIs, Tabela de Leads e Drawer de Ficha Detalhada).
4. Implemente a lógica de "Assumir Lead", "Meus Atendimentos", integração WhatsApp com scripts dinâmicos e trava de conflito.
5. Construa o módulo de Faturamento com upload e visualização de comprovantes.
6. Construa a aba de Administração (Equipe, PINs, Scripts, IPs bloqueados) e o MVP do Gerador de Esboços (`/preview/[slug]`).
7. Rode o seed e verifique se todas as rotas, permissões e fluxos funcionam corretamente.