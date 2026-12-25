# Operações da WOW

## Preparação

Antes de publicar, confira o schema em uma cópia PostgreSQL, faça backup e valide o build. O comando vercel-build atual executa db push e o seed, além da compilação. Não aponte os testes a uma base real. O schema adiciona CustomerProject, SupportTicket, ProjectPayment, ProspectRun, CloudMessage e campos opcionais ou com valor inicial em WhatsAppDispatch e SitePreview. A configuração antiga SQLite não funciona com este schema.

## Trabalho diário

1. Em Operações → Automação, selecione uma cidade, UF, fonte e nicho. Salve, depois use Buscar e importar agora. A execução diária usa o cron existente das 06h UTC, autenticado por CRON_SECRET. Configure a chave do Places antes de usar o Google. O histórico cobre este painel. Uma execução interrompida pode ter gravado só parte dos dados.
2. Configure nichos prioritários e preços separados por vírgulas. No funil, abra o cartão pelo nome. Um vendedor deve assumir um lead livre antes de alterar sua etapa. Ao entrar em Contatado ou Negociação, há uma tarefa para daqui a 24 horas se não houver outra marcada. Marque reuniões incluindo a palavra reunião na descrição. Para recuperar uma venda perdida, confira a razão e as permissões de contato, depois retorne o cartão ao atendimento. O fechamento usa o fluxo com comprovante.
3. A prioridade é uma heurística. Sem site cadastrado soma 30, formato de celular 20, mais de 50 avaliações 15, presença digital 15, problema técnico 10 e nicho prioritário 10. Quente começa em 65 e morno em 40. As notas do Google vêm do texto da importação. Não há comprovação de conta de WhatsApp ativa. O botão de auditoria usa PAGESPEED_API_KEY e envia a origem pública ao Google. Desempenho móvel abaixo de 50 registra problema técnico.
4. A demonstração usa modelos por nicho. Confira conteúdo, horários e serviços antes de compartilhar. As contagens indicam abertura e primeira interação por sessão do navegador, incluindo acessos da equipe. O rastreio da demo respeita Do Not Track. Não identifica visitantes. As propostas preservam o contador existente.
5. O assistente recebe contexto do lead, tabela comercial e recortes das seis últimas mensagens quando acionado. Revise preços, dados pessoais e sugestões antes de responder. O resumo agendado usa contagens agregadas. Configure quotas de gastos também em cada provedor.
6. Indicadores operacionais consideram até mil leads recentes, a última proposta e demonstração de cada um e até duas mil mensagens por direção. Vendas aprovadas usam o mês de criação e a comissão atual. O painel atualiza em 15 segundos na aba WhatsApp e em 60 nas demais. O aviso global verifica respostas a cada 30 segundos. Não há push com o app fechado.

## WhatsApp

Consulte WHATSAPP.md para as chaves da Meta. A fila persiste primeiros contatos autorizados. Cada processamento tenta até cinco pendentes. O limite operacional WA_DAILY_LIMIT padrão é 25 primeiros contatos aceitos por dia UTC, estimado antes do lote, não uma trava financeira contra concorrência. O cron diário e o botão Processar fila retomam pendentes. Confira SENDING e UNKNOWN na Meta manualmente antes de reprocessar. Não há retransmissão automática de envios incertos.

A distribuição opcional escolhe um vendedor ativo com menos leads abertos da marca na primeira resposta a um lead livre. As respostas de texto manuais precisam de consentimento e mensagem recebida há menos de 24 horas. SAIR e equivalentes suspendem o canal. Remova também a autorização externa. Estados de leitura e entrega dependem de eventos da Meta. Para habilitar um único retorno automático entre três e sete dias, defina WA_AUTO_FOLLOWUP=true e WA_FOLLOWUP_TEMPLATE com modelo aprovado em pt_BR sem parâmetros. Exige entrega confirmada, lead livre e sem resposta. Teste com números próprios antes de habilitar.

## Contrato e suporte

Após fechar, o administrador cadastra contrato, mensalidade e datas. O link privado expira em 90 dias. Compartilhe apenas com o responsável. Qualquer pessoa com o link pode acessar e aceitar o contrato, sem autenticação independente de identidade ou certificado. Trocar link revoga o anterior. O cliente pode abrir chamados após o aceite. A equipe registra a etapa, resolve chamados e confirma manualmente cada baixa após conferir o banco. A parcela avança um mês por baixa. Mensalidades não alteram as vendas aprovadas do dashboard.

Para Pix estático use WOW_PIX_KEY, WOW_PIX_NAME e WOW_PIX_CITY ou VENDRA_PIX_KEY, VENDRA_PIX_NAME e VENDRA_PIX_CITY. Cadastre os dados corretos do beneficiário e valide no aplicativo bancário antes de compartilhar. Não há débito automático, conciliação bancária ou emissão fiscal.

## Testes

Use npm run typecheck e node --import tsx scripts/whatsapp-test.ts. Para testar em memória, instale @electric-sql/pglite e @electric-sql/pglite-socket numa pasta temporária com package.json. Gere test.sql nessa pasta com prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script --output CAMINHO/test.sql. Execute node --require tsx/cjs scripts/operations-test.cjs CAMINHO. O teste usa 127.0.0.1 na porta 55479, dados sintéticos e sessão simulada.
