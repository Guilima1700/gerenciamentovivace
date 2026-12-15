# Custos e dimensionamento

## Confirmação de entrega

A aplicação utiliza o SMTP homologado pela empresa, sujeito à franquia e aos limites do remetente. O agendamento de cinco minutos pode iniciar até 288 execuções por dia por ambiente habilitado. Antes de ativar o workflow em repositório privado, estime os minutos do runner para os dois ambientes, inclusive consultas sem pedidos. Um executor dedicado já mantido pela empresa pode chamar o mesmo script Python com as mesmas permissões. As fotos de entrega e suas cópias entram no orçamento de mídia e de backup. Não há serviço de SMS contratado.

Esta etapa utiliza Node, PostgreSQL, Supabase Auth, PostgREST, Mailpit e armazenamento local no computador. Nenhum recurso de nuvem foi contratado ou publicado. Os custos locais dependem de disco, memória e energia já disponíveis.

| Componente futuro | Medida que determina o custo |
| --- | --- |
| Supabase hospedado | Plano, compute do banco, armazenamento, usuários ativos, tráfego e política de backup. Conferir quotas e recuperação exigida antes de escolher plano. [Preços Supabase](https://supabase.com/pricing) |
| Workers | Requisições e tempo de CPU do Worker, além de limites de tamanho do artefato e do plano. [Preços Workers](https://developers.cloudflare.com/workers/platform/pricing/) |
| R2 Standard | GB-mês, gravações da classe A e leituras da classe B. A tabela vigente prevê mudança de preço de armazenamento em 2027. [Preços R2](https://developers.cloudflare.com/r2/pricing/) |
| E-mail | Envios de convite e recuperação e requisitos do provedor SMTP escolhido. O Mailpit intercepta os envios no laboratório. |

## Exemplo ilustrativo

Com 300 operações concluídas por mês, quatro fotos de 2 MB por operação e cinco meses completos de retenção, a base estável seria de aproximadamente **12 GB** decimais e **1.200 gravações mensais**. Acrescente fotos de operações ainda abertas, bloqueios por investigação, reenvios e leituras para revisão. O prazo começa na conclusão de cada operação.

A estimativa financeira de produção depende dessas medições, do plano de backup e da tabela vigente na contratação. Medir tamanho médio por foto, operações concluídas por mês, percentual em retenção especial e tráfego antes de fixar orçamento.

## Orçamento de 13 de dezembro de 2026

Estimativas mensais em USD, antes de impostos e câmbio. Exemplo com dois ambientes hospedados, 12 GB R2 Standard no conjunto, 50 GB no cofre externo, dois operadores GitHub e tráfego dentro das franquias. Os volumes são hipóteses de dimensionamento. A loja deve cotar domínio, SMTP, monitor de disponibilidade e eventual suporte.

| Cenário | Supabase | Workers | R2 e cofre B2 | Entrega | Subtotal ilustrativo |
| --- | ---: | ---: | ---: | ---: | ---: |
| Avaliação gratuita | US$ 0, dois projetos Free | Free, US$ 0 | US$ 0 dentro das franquias gratuitas, com volume de teste reduzido | CI dentro da franquia e execução local dos testes | US$ 0. O fluxo protegido em repositório privado requer recursos de plano compatível |
| Econômico, produção e staging Micro na mesma organização Pro | US$ 35 (25 + 10 + 10 − 10 de crédito) | US$ 5 | Cerca de US$ 0,03 + até US$ 0,35 | Team, US$ 8 | **Cerca de US$ 48,38/mês** |
| Profissional, produção Small com PITR de sete dias e staging Micro | US$ 140 (25 + 15 + 10 − 10 + 100) | US$ 5 | Cerca de US$ 0,03 + até US$ 0,35 | Team, US$ 8 | **Cerca de US$ 153,38/mês** |

O núcleo hospedado custa aproximadamente US$ 40 ou US$ 145 antes de backup externo, Git e serviços complementares. O plano profissional calculado acrescenta recuperação granular. Alta disponibilidade contratual, SLA e suporte especial precisam de proposta própria. Valores e limites consultados nas páginas oficiais abaixo.

- Supabase Free limita o banco a 500 MB e pausa projetos inativos por uma semana. Pro inclui 8 GB de disco por projeto, com excedente de US$ 0,125/GB, e backups diários conservados por sete dias. O Micro oferece 60 conexões diretas e até 200 no pooler. Usar a Data API para requisições da aplicação. Planejar expansão ao atingir 70% de disco, conexões ou capacidade sustentada, ou quando a latência ultrapassar a meta da loja. [Preços Supabase](https://supabase.com/pricing) · [Compute](https://supabase.com/docs/guides/platform/manage-your-usage/compute) · [PITR](https://supabase.com/docs/guides/platform/backups)
- Workers Free inclui 100 mil requisições por dia e 10 ms de CPU por chamada. No plano pago de US$ 5, a franquia inclui 10 milhões de requisições e 30 milhões de ms de CPU por mês. O excesso custa US$ 0,30 por milhão de requisições e US$ 0,02 por milhão de ms. O limite de memória por isolate é 128 MB. Medir CPU de SSR e etiquetas antes de escolher plano para a loja. [Preços Workers](https://developers.cloudflare.com/workers/platform/pricing/) · [Limites](https://developers.cloudflare.com/workers/platform/limits/)
- R2 Standard tem franquias de 10 GB-mês, 1 milhão de operações classe A e 10 milhões classe B, com saída de dados gratuita. Além da franquia, as classes custam US$ 4,50 e US$ 0,36 por milhão. Em dezembro o armazenamento custa US$ 0,015/GB-mês. A tarifa anunciada de US$ 0,0185 se aplica a novos assinantes a partir de 1º de janeiro de 2027 e a assinantes anteriores em 15 de março. As hipóteses acima usam dezembro. [Preços R2](https://developers.cloudflare.com/r2/pricing/)
- B2 parte de US$ 6,95/TB por 30 dias. O cálculo de US$ 0,35 para 50 GB arredonda para cima antes de créditos. Versões anteriores, snapshots e investigações aumentam o espaço ocupado. Incluir egress de restaurações que excedam a franquia de até três vezes o volume médio armazenado. O backup diário lê os objetos no R2 e gera operações classe B. [Preços Backblaze](https://www.backblaze.com/cloud-storage/pricing)
- GitHub Team parte de US$ 4 por pessoa/mês. O fluxo implementado usa aprovação nominal independente e validação da execução homologada. Revisores nativos obrigatórios em repositório privado dependem do plano. Somar minutos de runner Linux que excederem a franquia, por exemplo US$ 6 por mil minutos no runner x64 de dois núcleos a US$ 0,006/min. O agendamento horário nos dois ambientes gera cerca de 1.440 jobs/mês antes dos backups e da CI. Conferir o consumo real e configurar alertas orçamentários. [GitHub](https://github.com/pricing) · [Runners](https://docs.github.com/en/billing/reference/actions-runner-pricing) · [Proteções por plano](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)


Para ordens de serviço, cada fotografia gera dois objetos. Incluir miniaturas, bytes que aguardam arquivamento no PostgreSQL, releituras de integridade, geração de URLs, backups e investigações abertas na medição mensal. O painel Manutenções mostra quantidade de fotografias e bytes ativos e arquivados. Antes de ampliar o lote, medir também CPU do Worker para servir imagens e gerar comprovantes extensos.
