# WOW • piloto WhatsApp

O envio fica desligado sem configuração. Use primeiro o número de teste da Meta. O administrador importa os resultados selecionados na Prospecção Inteligente. Apenas novos celulares brasileiros com autorização prévia entram no envio. A busca sozinha, o CSV e a importação por vendedor não enviam mensagens.

## Implantação

1. Aplique o schema Prisma revisado em homologação e gere o cliente. O build Vercel do projeto já executa db push. Confira as alterações de banco antes de publicar.
2. Configure no servidor WA_BRAND (WOW ou VENDRA, uma marca por ambiente), WA_PHONE_ID (ID do telefone), WA_TOKEN (token com whatsapp_business_messaging), WA_SECRET (segredo do aplicativo Meta) e WA_VERIFY (segredo aleatório distinto para o desafio).
3. Em WhatsApp na Meta, cadastre https://SEU-DOMINIO/api/whatsapp/webhook com WA_VERIFY e assine messages na conta comercial. Verifique se o número recebe eventos.
4. Configure WA_TEMPLATE com o nome de um modelo de marketing aprovado em pt_BR sem variáveis. Inclua identificação e opção SAIR. Opcionalmente configure WA_SITE_TEMPLATE para oferta de site nas mesmas condições. O Gemini do CRM seleciona a segunda opção apenas se responder SITE. Em falha usa a geral.
5. Defina WA_CONSENTS como objeto JSON privado. Exemplo fictício `{"5511912345678":"formulario-42, 2026-12-01, ofertas WOW por WhatsApp"}`. Verifique o comprovante original e remova permissões revogadas. Use {} para desligar novos envios. Não inclua a lista em arquivos públicos.
6. Teste a importação e uma resposta com a plataforma aberta. Administradores recebem os avisos da marca e vendedores os de seus leads. O histórico guarda as respostas. A leitura é local por navegador e o painel consulta as últimas dez respostas a cada 30 segundos. Pedidos de saída devem ser respeitados também no atendimento manual.

## Limites

O envio roda após a resposta HTTP do Next, sequencialmente. Use lotes pequenos. Se o processo encerrar cedo, parte do lote pode ficar sem processamento. Confira WhatsAppDispatch e a Meta antes de qualquer intervenção. ACCEPTED indica aceite da API, sem confirmação de entrega. Não há reenvio automático. A chave marca + celular impede nova tentativa inclusive em falhas ou saída. Apenas respostas ligadas ao número registrado no disparo e ainda associado ao lead aparecem. Mídias aparecem pelo tipo.

Execute `npx tsx scripts/whatsapp-test.ts` para a simulação local.

## Instalação

No iPhone abra a URL HTTPS no Safari, toque em Compartilhar, Adicionar à Tela de Início, Abrir como App da Web e Adicionar. No Android use Instalar App no CRM ou o menu do Chrome.

No Windows com Rust instalado, defina $env:WOW_URL com a origem HTTPS oficial e execute `rustc --edition 2021 -O desktop/main.rs -o WOW.exe`. Outra opção após publicar o workflow é executar WOW Windows no GitHub Actions, informar a origem HTTPS e baixar WOW-Windows. O lançador sem assinatura usa Edge ou Chrome e precisa da plataforma online.

Para ativar a compilação pelo GitHub Actions, publique desktop/windows.yml.example como .github/workflows/windows.yml com uma credencial autorizada a criar workflows.
