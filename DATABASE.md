# Banco de dados

PostgreSQL 17. O esquema público da Data API expõe consultas autorizadas e RPCs específicas. O esquema `private` contém a matriz de acesso e a futura base patrimonial.

| Entidade | Finalidade e relações |
| --- | --- |
| `auth.users`, `auth.sessions`, fatores e desafios | Identidades individuais, sessões revogáveis e TOTP gerenciados pelo Supabase |
| `public.profiles` | Uma linha por identidade, com nome, perfil e situação ativa |
| `private.permissions`, `role_permissions`, `user_permissions` | Catálogo de ações, herança por perfil e exceção individual de concessão ou negação |
| `public.company` | Um registro, com nome, fuso horário e versão para edição concorrente |
| `public.audit_events` | Autor, instante, evento, entidade, estados anterior e posterior e chave da requisição |
| `private.pieces`, `locations`, `custody_events` | Identificação patrimonial, locais e sequência imutável de responsáveis internos, estados e localizações |
| `private.operations`, `evidence` | Operação, conclusão, fase da foto, chave privada, hash SHA-256, autor e instante |
| `private.retention_holds` | Bloqueios por reclamação ou investigação, data de abertura e liberação |
| `private.purge_candidates` | Consulta interna de elegibilidade para eliminação física futura |

## Acesso inicial

Todos os oito perfis recebem painel e segurança da própria conta. Gerente também recebe leitura da empresa, equipe e auditoria. Administrador e proprietária recebem as ações administrativas, incluindo edição de empresa e exceções individuais. A exceção da pessoa prevalece sobre a herança. Uma pessoa inativa perde as permissões independentemente da matriz.

`my_permissions` retorna ações efetivas. `my_sessions` retorna apenas sessões do próprio usuário. `save_company` autentica a ação, adquire bloqueio na linha da empresa, consulta a chave idempotente e verifica a versão. Atualização e auditoria são confirmadas juntas. Dois pedidos diferentes sobre a mesma versão produzem apenas um vencedor.

`staff_access` exibe a herança e a exceção para cada ação de uma conta operacional. `set_staff_access` exige permissão administrativa e AAL2, bloqueia a linha do funcionário e compara o valor esperado. Permite herdar, negar ou conceder. Contas administrativas, a própria conta e a delegação da gestão de permissões são protegidas. O histórico registra a alteração material e o recibo do comando idempotente.

A suíte `test:db` observa o bloqueio entre dois processos do PostgreSQL com `pg_blocking_pids` antes de liberar a primeira transação. Para cada RPC, um pedido concorrente com estado desatualizado recebe SQLSTATE `40001`. Uma repetição simultânea do mesmo pedido retorna com sucesso e preserva uma única mudança e seu histórico.

## Catálogo, custódia e inventário

`private.products` identifica modelos por SKU. A entrada associa uma linha de `private.pieces` a um produto e cria o primeiro evento de custódia na mesma transação. A referência única da unidade alimenta Code 128 e QR. `unit_specs` guarda características individuais que prevalecem sobre o catálogo. O nome do proprietário distingue bens de clientes. Fotos de cadastro ficam em tabelas privadas, limitadas a três JPEG por produto e três por unidade, de até 250 KB cada.

`private.stock` consulta o evento mais recente de cada unidade. `stock_command` verifica a permissão da ação e registra um recibo por usuário, chave e conteúdo. As saídas controladas guardam a solicitação em `move_requests`. A autorização gera o evento com as identidades do solicitante, do custodiante e do aprovador. A troca registra o retorno da peça vendida e a saída da substituta na mesma transação.

`counts` guarda escopo, modo e responsáveis pelo inventário. `count_lines` congela as peças esperadas, versões e localizações, e recebe a localização observada na leitura. A consulta cega oculta expectativas até o encerramento. Um ajuste autorizado verifica a versão atual da peça, conserva o custodiante e referencia o inventário. Uma peça ausente conserva o último local conhecido com situação Ausente.

## Evidências operacionais

O número de sequência é único por peça. A RPC bloqueia a unidade e compara a versão esperada antes de gerar o próximo evento. O trigger valida a continuidade. Perfis da aplicação gravam por RPC e consultam pelo ponto de leitura autorizado.

O cálculo de cinco meses usa meses de calendário em UTC e `completed_at`. Operações abertas, fotos já expurgadas e operações com qualquer bloqueio vigente ficam fora da fila. O futuro processo de expurgo deverá coordenar a abertura de bloqueios com a reserva da operação, confirmar a remoção no R2 e então registrar o recibo. Uma regra de expiração geral no bucket perderia a informação dos bloqueios.

## Evolução

Migrations são aplicadas por ordem do prefixo. O laboratório registra nome e SHA-256 de cada arquivo, serializa a execução com advisory lock e confirma cada migration em sua própria transação. `supabase/seed.sql` contém uma localização fictícia. O provisionador cria contas através da API administrativa do Auth e insere os perfis correspondentes. As senhas são geradas localmente.

As próximas entidades operacionais incluem itens da ordem, origem e destino autorizados, clientes, comprovante de aceite, assinaturas, atribuição do entregador e aprovações. Vendas, fornecedores, financeiro, consignações, garantias e comissões exigirão migrations próprias na etapa comercial.

