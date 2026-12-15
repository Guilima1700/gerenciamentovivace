# Arquitetura da fundação

## Logística e confirmação independente

A etapa 04 integra Entregas às vendas já representadas pelos eventos patrimoniais. A solicitação reserva as unidades vendidas na loja. A aprovação vincula destinatário, endereço, contato, valor, situação do pagamento e entregador à operação. O aceite autenticado do motoboy transfere a responsabilidade, a conferência na loja registra a saída física e o aceite do cliente transfere apenas as peças selecionadas. O histórico identifica o recebedor externo sem atribuir a ele uma conta de funcionário.

O painel usa a sessão individual para chamar as RPCs de comando, consulta, filas e comprovantes. Os comprovantes têm um identificador de evento estável. O navegador do destinatário acessa uma rota separada e apresenta um segredo de uso único. O remetente SMTP possui uma identidade de banco exclusiva. A aplicação da equipe não recebe credenciais SMTP nem o segredo do cliente. Fotografias de embalagem e entrega seguem o mesmo circuito privado de arquivamento e expurgo que as evidências de manutenção.

O navegador envia formulários às Server Actions do Next.js. As ações validam os dados com Zod, consultam o perfil e usam a sessão individual para chamar o Supabase. O PostgreSQL decide quais linhas podem ser lidas e quais transições são permitidas. A chave administrativa permanece no processo local de provisionamento.

## Organização

| Local | Responsabilidade |
| --- | --- |
| `src/app/acesso`, `src/app/auth` | Login, recuperação e autenticação em dois fatores |
| `src/proxy.ts` | Renovação de cookies da sessão e respostas privadas |
| `src/lib/access.ts` | Identidade verificada pelo Auth, perfil ativo, AAL e permissões |
| `src/app/painel` | Páginas protegidas, configurações e permissões da equipe |
| `src/components` | Formulários acessíveis, navegação responsiva e painel |
| `supabase/migrations` | DDL, RLS, grants, auditoria e RPCs |
| `infra`, `compose.yaml`, `scripts` | Laboratório com Auth, PostgREST, banco privado, API e Mailpit |
| `tests/unit`, `tests/e2e` | Testes de invariantes no banco e fluxos reais no navegador |
| `tests/integration` | Contenção e idempotência das RPCs administrativas com conexões independentes ao PostgreSQL local |

## Decisões

- Next.js 16 com App Router, React 19, TypeScript estrito, Tailwind 4, Lucide e React Hook Form. As versões resolvidas estão no lockfile. Formulários usam HTML semântico e componentes locais. Tabelas simples e totais do painel usam dados do banco. A adoção de shadcn/ui, TanStack Table e Recharts fica associada a demandas de componentes, consultas e gráficos mais complexos. [Next.js](https://nextjs.org/docs/app/getting-started/installation) · [Tailwind](https://tailwindcss.com/docs/installation/framework-guides/nextjs) · [shadcn/ui](https://ui.shadcn.com/docs/installation/next)
- O Supabase Auth emite e renova a sessão. O cliente SSR mantém cookies HTTP-only e o servidor valida a identidade junto ao Auth. A RLS utiliza usuário e sessão do token. [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client) · [Sessões](https://supabase.com/docs/guides/auth/sessions) · [TOTP](https://supabase.com/docs/guides/auth/auth-mfa/totp)
- O ambiente Windows usa Compose com portas vinculadas explicitamente ao loopback. O PostgreSQL 17 escuta apenas dentro da rede do projeto. O gateway local expõe Auth e PostgREST na mesma origem. A configuração do Supabase CLI fica disponível para portabilidade das migrations e do template. O caminho de execução testado está no README.
- O banco tem um único registro de empresa. Os perfis e os eventos pertencem à mesma joalheria. As permissões se aplicam por função e pessoa.
- O manifesto PWA oferece nome, tema e ícones instaláveis. O service worker mantém os dados operacionais na rede. A interface autenticada exige conexão.
- O adaptador OpenNext usa o runtime Node, com binding `EVIDENCIAS` de um bucket R2 privado por ambiente. A equipe do adaptador classifica o suporte ao Proxy Node como experimental. Validar o Worker com Auth de homologação e limites do plano antes de decidir pela publicação. [OpenNext para Cloudflare](https://opennext.js.org/cloudflare) · [Buckets privados e públicos](https://developers.cloudflare.com/r2/buckets/public-buckets/)

## Referências de joalheria

| Mercado | Referência | Aplicação ao desenho |
| --- | --- | --- |
| Brasil | CIF Joalherias usa fotografias e assinatura em ordens de conserto. | Planejar recebimento e devolução como evidências diferentes, com comprovante de aceite. [CIF](https://cifsistemas.com.br/cifjoalherias) |
| Brasil | Gestão Joias acompanha a ordem desde o recebimento até a entrega. | Vincular eventos e conclusão à mesma ordem para iniciar a retenção. [Gestão Joias](https://www.gestaojoias.com.br/funcionalidades/ordens-de-servico) |
| Internacional | The Edge registra condição, fotos e responsável no recebimento e acompanha o serviço até a retirada. | Distinguir custódia interna, estado da peça e recebimento pelo cliente. [The Edge](https://www.theedgeforjewelers.com/repairs-and-custom) · [Ficha de recebimento](https://edgeuser.com/Knowledge/Knowledge-Base/point-of-sale-services-repair-jobs-repair-intake-screen-repair-information) |

## Limite desta entrega

Configurações, autorização individual, auditoria, sessões, estoque, movimentações e inventário operam com o banco local. As telas patrimoniais consultam `stock_read` e as Server Actions enviam comandos transacionais a `stock_command`. O servidor gera etiquetas com bwip-js. A câmera usa ZXing no navegador, com autorização do dispositivo e encerramento da captura após leitura. A referência do pedido externo, o destinatário, o local e o responsável ficam vinculados à solicitação aprovada. A etapa 03 integrou a ordem de manutenção, a assinatura de retirada e o expurgo ao mesmo histórico patrimonial. A entrega logística por motoboy continua em módulo próprio.

## Revisão operacional de 13 de dezembro de 2026

| Camada | Implementação e dependências em operação |
| --- | --- |
| Navegador | React, formulários e câmera ZXing carregada sob demanda. PWA no computador e celular. Impressão pelo navegador. Nenhum driver Windows, processo persistente ou gerador de PDF no servidor. |
| Aplicação | Next.js com SSR, Proxy e Server Actions em um Worker OpenNext. Buffer usado para JPEG limitado e etiquetas SVG. A rota privada de foto transmite o corpo do R2 como stream. Imagens de cadastro dispensam processamento nativo em runtime. |
| Backend | Autorização de sessão em src/lib/access.ts e cliente SSR em src/lib/supabase.ts. Chamadas HTTPS do Worker a Auth e PostgREST. Regras de custódia, concorrência e inventário permanecem em RPCs transacionais no PostgreSQL. Nenhuma conexão SQL por navegador ou por isolate. |
| Persistência | Supabase Cloud em região próxima da operação. A consulta usa a sessão da pessoa. Supavisor em modo sessão ou conexão direta serve às poucas conexões de backup, migração e arquivamento. Bucket R2 Standard privado ligado por ambiente. |
| Operação | Runners Linux hospedados para compilação, tarefas programadas e recuperação. Disco temporário existe apenas durante o job. Windows, Docker Desktop, caminhos C: e Mailpit pertencem ao laboratório. O contêiner PostgreSQL usado no runner fornece ferramentas compatíveis e um destino descartável para restauração. |

O runtime lê configuração validada em src/lib/runtime.ts. A publicação verifica o projeto pelo hostname e pela referência, a origem HTTPS, a identidade do outro ambiente e o destino do cofre. Os scripts de laboratório restringem o endpoint Docker ao socket local e os testes HTTP usam loopback. Arquivos de recuperação de senha, fotos e sessões ficam fora do cache da PWA. Os detalhes da implantação e do rollback estão em DEPLOYMENT.md.

**Compatibilidade.** O Proxy Node do Next 16 continua experimental no OpenNext. A suíte no workerd local exercita a renovação da sessão, o estoque, fotos e logout. Fixar o adaptador e testar cada upgrade no workerd e no domínio de staging. O caminho de contingência é executar o mesmo Next com Node Linux em hospedagem gerenciada independente e trocar o pequeno adaptador de leitura do R2 pela API S3 autenticada. A instalação prevista usa Workers. [Compatibilidade OpenNext](https://opennext.js.org/cloudflare)

**Desempenho.** Os modos paginados do catálogo, histórico, fila e linhas de inventário retornam até 25 itens por lista. As listas de locais e de funcionários ativos são dimensionadas para uma loja. O cálculo dos indicadores e a pesquisa textual ainda percorrem o conjunto filtrado. Ao crescer, medir EXPLAIN (ANALYZE, BUFFERS) em réplica de homologação e considerar índice de busca ou projeção transacional dos totais. Evitar acumular fotos no heap do Worker. O tamanho de upload de cadastro é limitado a três JPEG de até 250 KB. Falhas do R2 deixam o JPEG confirmado no banco até o arquivamento completar.

**Ensaio de carga.** npm run test:load cria e remove um banco isolado, valida primeiro as disputas de escrita e depois exercita oito clientes pgbench por vinte segundos sobre 2.500 peças e 10.000 eventos adicionais. A mistura contém 60% de listagem de estoque, 30% de movimentações e 10% de inventários. Esse ensaio mede o banco. Na homologação usar usuários sintéticos com funções distintas e aquecimento de cinco minutos. Rodar 30 minutos com 4, 8 e 16 funcionários, mesclando pesquisa, transferência entre vitrines, leitura de inventário e autorização. Medir p95 de leitura e escrita, bloqueios, erros, memórias e CPU e provocar perda de resposta após commit. Metas iniciais propostas são p95 abaixo de 2 s para leitura e 3 s para escrita, sem duplicidades ou divergência entre saldo e histórico. Repetir com dez vezes o acervo e registrar o ponto de saturação antes de liberar a loja.


## Ordens de serviço e evidências

A tela Manutenções usa o mesmo módulo de identidade e autorização do painel. A rota POST /api/ordens verifica a origem, a sessão, o formato e o tamanho do pedido. A RPC service_command decide a permissão, verifica a versão e confirma a ordem, o evento e o recibo idempotente em uma transação. A identificação OS-número-ordinal acompanha a unidade de propriedade do cliente no histórico patrimonial. As peças de uma ordem transitam juntas. O envio ao ourives registra uma solicitação. A mudança de custódia ocorre no aceite autenticado do destinatário.

A câmera e o seletor de arquivos alimentam o mesmo fluxo. O navegador reamostra a imagem a até 4.096 pixels no maior lado, cria miniatura de até 320 pixels e tenta WebP com alternativa JPEG. O servidor limita os bytes e o banco verifica o quadro, as dimensões e o hash. O arquivo operacional preservado é essa versão processada. Para gravações, pedras e riscos pequenos, registrar também fotos aproximadas e conferir a ampliação antes do aceite.

No laboratório, os bytes ficam em PostgreSQL privado. Na nuvem, o arquivador copia cada objeto ao bucket R2, lê os bytes de volta e confirma o SHA-256 antes de liberar a cópia transacional. O Worker fornece as imagens de ambas as origens pelo mesmo endpoint autenticado. Os PDFs de entrada e de retirada são gerados com pdf-lib a partir de snapshots imutáveis. O QR aponta para a consulta interna da ordem. A geração dispensa disco local, navegador headless e serviços externos.
