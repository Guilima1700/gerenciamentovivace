# Banco de dados

## Entregas e custódia de mercadorias

| Entidade privada | Finalidade |
| --- | --- |
| `couriers`, `delivery_policy` | Cadastro vinculado ao perfil, autorização, limite de risco e configuração do canal independente. |
| `deliveries`, `delivery_items` | Destino, solicitante, aprovações, pagamento e peças individualizadas vinculadas a eventos de venda. Um índice único parcial reserva cada peça ativa para uma entrega. |
| `delivery_events`, `delivery_requests` | Histórico imutável, comprovantes, versão esperada e recibos idempotentes por autor. |
| `delivery_challenges` | Subconjunto de peças apresentado ao cliente e hash do segredo temporário. Uma tentativa aberta por entrega. |
| `custody_events`, `operations`, `evidence`, `service_files`, `retention_holds` | Sequência por peça, vínculo à entrega, recebedor, conclusão, fotos, cópia privada e suspensão do expurgo. |

A chave da venda é o evento patrimonial individual. A referência comercial agrupa suas peças. O valor declarado no painel resulta dos preços registrados no estoque quando a entrega é solicitada. O pagamento informado na solicitação e o valor em trânsito são dados logísticos. A conciliação financeira pertence à etapa comercial. A baixa no transporte, as movimentações individuais e o comprovante são gravados na mesma transação. A resolução de uma contestação sobre entrega concluída reinicia o prazo de retenção a partir da conclusão definitiva.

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

O cálculo de cinco meses usa meses de calendário em UTC e `completed_at`. Operações abertas, fotos já expurgadas e operações com qualquer bloqueio vigente ficam fora da fila. O expurgo de OS serializa a abertura de bloqueios e a decisão de exclusão na linha da ordem. A rotina verifica a remoção no R2 antes de confirmar o recibo. Uma regra de expiração geral no bucket perderia a informação dos bloqueios.

## Evolução

Migrations são aplicadas por ordem do prefixo. O laboratório registra nome e SHA-256 de cada arquivo, serializa a execução com advisory lock e confirma cada migration em sua própria transação. `supabase/seed.sql` contém uma localização fictícia. O provisionador cria contas através da API administrativa do Auth e insere os perfis correspondentes. As senhas são geradas localmente.

A etapa 03 implementou itens de OS, transferência de custódia, autorizações de retirada, assinatura e comprovantes. A etapa 04 acrescentou a atribuição logística do entregador. O cadastro unificado de clientes, vendas comerciais, fornecedores, financeiro, consignações, garantias e comissões exigirão migrations próprias.

## Armazenamento e consultas na nuvem

A migration 20261213000100_cloud_media acrescenta private.catalog_media. Cada linha associa um SHA-256 a um produto ou a uma unidade. O cadastro confirma o JPEG no PostgreSQL com o restante da operação. Um runner técnico seleciona e bloqueia uma foto por transação com FOR UPDATE SKIP LOCKED. Ele envia o objeto a catalogo/<hash>.jpg, relê os bytes, verifica o hash e confirma a troca da representação no banco. Se o runner cair antes do commit, a imagem original permanece disponível e a repetição usa a mesma chave. Uma falha de leitura do objeto já arquivado produz erro de disponibilidade e deve acionar recuperação.

stock_read fornece fotos locais e referências arquivadas na mesma consulta consistente. catalog_hashes verifica a permissão estoque.ler e a relação com a peça antes de autorizar a leitura. A chave de acesso S3 pertence ao job. O Worker usa binding privado. Nenhum funcionário pode executar next_catalog_photo ou confirm_catalog_photo. Índices atendem fotos por produto/peça, consultas cronológicas, solicitações pendentes, evidências ativas e bloqueios de retenção.

A migration 20261213000200_bounded_reads adiciona leitura paginada sob um parâmetro de versão. O resultado da contagem cega inclui apenas o total de linhas que o usuário pode ver. Os seletores de modelo retornam id, SKU e nome e permitem buscar todo o catálogo. A assinatura anterior permanece disponível para rollback. Conservar as duas formas durante a janela de compatibilidade.

O export lógico usa formatos nativos PostgreSQL e inclui os esquemas de identidade, dados, autorização e migrations. Uma migração para outro provedor exige repor os papéis, owners e grants apropriados e testar a compatibilidade das funções auth.uid(), auth.jwt(), sessões e fatores. Os objetos têm chaves e hashes independentes do fornecedor. O procedimento de recuperação está em BACKUP_AND_RECOVERY.md.


## Ordens de serviço

| Registro privado | Responsabilidade |
| --- | --- |
| service_orders e operations | Número único, cliente, prazo, orçamento, sinal, custodiante, destino pendente, versão e instante de conclusão definitiva. |
| service_items e custody_events | Identificação individual, descrição, estado e pesos de entrada e saída. Cada mudança de custódia gera um evento por unidade. |
| service_events e service_requests | Linha do tempo com autores, origem, destino e justificativa. Repetições da mesma requisição e conteúdo recebem o mesmo resultado. |
| service_receipts e service_waivers | Snapshot imutável do comprovante e escopo das dispensas aprovadas, com autor distinto do custodiante. |
| evidence e service_files | Uma identidade e hash por representação. Foto e miniatura compartilham um grupo e pertencem à peça e à fase da ordem. |
| retention_holds | Reclamação, investigação, contestação ou retenção excepcional. O desbloqueio exige ação autorizada e motivo. |

O cancelamento de um serviço já recebido mantém a custódia aberta até a retirada. A reabertura por contestação suspende a conclusão. A resolução de uma contestação sobre ordem anteriormente concluída inicia novo prazo a partir da conclusão definitiva. Os comprovantes e a trilha textual continuam disponíveis após a remoção dos bytes. Para provisionamento, verificar a extensão pgcrypto no esquema extensions.
