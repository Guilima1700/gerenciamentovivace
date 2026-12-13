# Arquitetura da fundação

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
- O adaptador OpenNext usa o runtime Node, com binding `EVIDENCIAS` reservado a um bucket R2 privado. A equipe do adaptador classifica o suporte ao Proxy Node como experimental. Validar o Worker com Auth de homologação e limites do plano antes de decidir pela publicação. [OpenNext para Cloudflare](https://opennext.js.org/cloudflare) · [Buckets privados e públicos](https://developers.cloudflare.com/r2/buckets/public-buckets/)

## Referências de joalheria

| Mercado | Referência | Aplicação ao desenho |
| --- | --- | --- |
| Brasil | CIF Joalherias usa fotografias e assinatura em ordens de conserto. | Planejar recebimento e devolução como evidências diferentes, com comprovante de aceite. [CIF](https://cifsistemas.com.br/cifjoalherias) |
| Brasil | Gestão Joias acompanha a ordem desde o recebimento até a entrega. | Vincular eventos e conclusão à mesma ordem para iniciar a retenção. [Gestão Joias](https://www.gestaojoias.com.br/funcionalidades/ordens-de-servico) |
| Internacional | The Edge registra condição, fotos e responsável no recebimento e acompanha o serviço até a retirada. | Distinguir custódia interna, estado da peça e recebimento pelo cliente. [The Edge](https://www.theedgeforjewelers.com/repairs-and-custom) · [Ficha de recebimento](https://edgeuser.com/Knowledge/Knowledge-Base/point-of-sale-services-repair-jobs-repair-intake-screen-repair-information) |

## Limite desta entrega

Configurações, autorização individual, auditoria, sessões, estoque, movimentações e inventário operam com o banco local. As telas patrimoniais consultam `stock_read` e as Server Actions enviam comandos transacionais a `stock_command`. O servidor gera etiquetas com bwip-js. A câmera usa ZXing no navegador, com autorização do dispositivo e encerramento da captura após leitura. A referência do pedido externo, o destinatário, o local e o responsável ficam vinculados à solicitação aprovada. A ordem de manutenção completa, o aceite do cliente e o expurgo físico de evidências continuam no escopo dos módulos seguintes.

