# Custos e dimensionamento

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

