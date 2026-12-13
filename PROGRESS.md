# Progresso da Vivace

## Revisão de arquitetura anterior à etapa 03 · 13 de dezembro de 2026

**Ponto de retomada.** A fundação administrativa e a etapa de estoque, movimentações e inventário já estavam concluídas no laboratório, com 11 migrations, 17 testes Vitest e sete cenários Playwright aprovados. Na interrupção mais recente, o Git já preservava esse ponto em 17af32b. Havia alterações locais de isolamento, workflows, migração de fotos para R2 e scripts de recuperação. Já tinham passado 18 testes Vitest, a integração concorrente, os sete E2E, uma restauração SQL e o acesso autenticado ao estoque no Worker emulado. Faltavam fechar a verificação da foto servida pelo R2, exercitar a cópia cifrada, validar os workflows, limitar leituras que crescem com o acervo e consolidar a documentação operacional.

**Implementado nesta revisão.** O laboratório usa Docker local. Staging e production possuem definições separadas para Workers, projeto Supabase, origem HTTPS, bucket privado e credenciais técnicas. As rotinas de testes apontam para o laboratório. Foram fixadas versões npm, configuradas atualizações de dependências, auditoria npm, logs técnicos com dados limitados e tratamento de erro de operação. O repositório Git permanece local, sem remoto. Foram preparados CI, homologação e promoção manual do mesmo pacote após aprovação por outra conta, rollback de aplicação, jobs de arquivamento e backup, restauração semanal e retenção condicionada a aceite. O orçamento considera dois ambientes hospedados.

**Correções verificadas.** O cadastro mantém a foto confirmada na transação até a cópia privada retornar bytes com o mesmo hash. A leitura exige sessão e autorização vinculada à peça. As coleções de produtos, histórico, pendências e inventário ganharam paginação no servidor. O inventário cego preserva também o sigilo do total esperado. Uma configuração YAML inválida detectada pelo actionlint foi corrigida e a checagem integrou a CI. O processo de promoção usa um build limpo, pois o OpenNext pode incorporar dotenv do laboratório no pacote produzido localmente. Duas migrations aditivas completam **13 migrations**. As 11 anteriores foram preservadas.

| Validação executada | Resultado observado |
| --- | --- |
| Lint, typecheck, build Next e Vitest | Aprovados. 18 testes unitários, incluindo recusa de configuração de nuvem inválida. |
| PostgreSQL 17 real | Seis disputas concorrentes, 15 tipos de movimento, idempotência, autorizações, concorrência na venda, inventário, hash de foto, grants e paginação aprovados em banco descartável. |
| Carga da leitura paginada | 8 clientes, 2.500 peças e 10.000 eventos adicionais, 20 segundos. 8.975 transações, zero falhas, média de 17,842 ms e 448,38 transações/s. Métrica de banco local em massa sintética. |
| Playwright | Sete cenários E2E aprovados no Chrome, incluindo login, TOTP, revogação, recuperação, cadastro, etiqueta e conferência cega. Um cenário adicional no runtime workerd confirmou login, estoque, bloqueio da foto sem sessão, leitura autorizada dos bytes no R2 emulado com no-store e logout. |
| Build e empacotamento | Build OpenNext local concluído. Dry-run de staging com binding segregado e 1.901,33 KiB gzip. Um build limpo em contêiner Linux com npm ci, sem .env.local, também produziu pacote e dry-run de production durante a revisão. O Proxy Node continua experimental no adaptador. |
| Backup e recuperação | Dump do laboratório restaurado em novo banco. O ensaio adicional criou cofre restic cifrado, executou check integral, restaurou dump e objeto fictício, comparou hashes e aplicou o dump recuperado. Validados vínculo Auth/perfil, auditoria, RLS e grants. Dois testes Python cobriram releitura correta e falha simulada de integridade antes da confirmação do arquivamento. |
| Ferramentas e segurança | npm audit reportou zero vulnerabilidades conhecidas na consulta. actionlint validou os cinco workflows. Scripts de shell e módulos Python passaram nas verificações de sintaxe. Arquivos de ambiente, snapshots de teste e material do laboratório estão ignorados pelo Git. |

**Liberação da loja.** A preparação e os testes locais desta revisão estão concluídos. Para funcionar com o notebook desligado ainda é necessário provisionar recursos empresariais, domínio, SMTP, usuários, monitor e cofre externo, configurar branches/environments protegidos, executar o pipeline hospedado e validar recuperação cronometrada em outro projeto. Validar limites de Auth, desempenho ponta a ponta, leitor, câmera e impressora no local de uso. A proprietária precisa aprovar orçamento, metas de recuperação, retenção das cópias e os responsáveis por homologar e promover. Os guias DEPLOYMENT.md, BACKUP_AND_RECOVERY.md e COSTS.md registram os passos e os limites. Nenhum serviço foi contratado ou publicado, nenhum backup em nuvem está ativo e a etapa 03 não foi iniciada.

## Estoque, movimentações e inventário · 13 de dezembro de 2026

A interrupção ocorreu no fechamento da etapa patrimonial, após a alteração que unificou o acesso ao inventário pelo menu e pela rota. O banco já tinha seis migrations patrimoniais, além das cinco da fundação. Antes dessa alteração final, já haviam passado lint, typecheck, build, 16 testes Vitest e sete cenários Playwright. A suíte PostgreSQL já exercitava seis disputas concorrentes e os 15 movimentos. Faltavam a validação integrada da revisão final e o registro da entrega neste documento.

| Módulo | Funcionalidades disponíveis |
| --- | --- |
| Estoque | Catálogo por SKU, unidades físicas identificadas, propriedade da loja ou do cliente, atributos e fotos individuais, locais cadastrados, pesquisa, filtros, indicadores, paginação e impressão de etiquetas QR e Code 128. |
| Movimentações | Entrada, venda, reserva, transferência, troca, devolução, envio e retorno de manutenção, envio por motoboy, retorno de entrega, consignação, demonstração externa, perda, avaria e ajuste de inventário. Histórico por unidade, verificação da versão e recibos idempotentes. |
| Inventário | Contagem geral ou por localização e categoria, modo cego, leitura pela câmera ou teclado, identificação de ausências, locais incorretos e peças fora do escopo. A aprovação de uma divergência gera um evento de custódia e preserva a versão conferida como condição para o ajuste. |

As migrations de `20261212000200_stock` a `20261212000700_external_destination` implementam as escritas e consultas, as características da unidade, as autorizações externas, a troca atômica e a revisão de inventário. Saídas para locais externos exigem destinatário, ordem e decisão de outra pessoa autorizada. A venda de uma peça de cliente e a segunda venda de uma unidade já vendida são recusadas pelo banco.

Na retomada foi acrescentado um teste de regressão para a última alteração. Ele verifica que quem consulta estoque e aprova ajustes consegue abrir o inventário mesmo sem permissão de contar, e que as permissões isoladas de consulta ou aprovação são insuficientes.

A primeira execução completa desta retomada detectou falha de leitura pela câmera simulada. O gerador aplicava ao QR a altura física configurada para o Code 128. O QR de teste tinha área de 132 × 89. A correção restringiu essa altura ao código linear. O teste de navegador agora também exige que o QR gerado seja quadrado antes de exercitar o decodificador.

**Pendências posteriores à etapa patrimonial.** Homologar câmera, leitor e impressora físicos da loja. O teste automatizado usa câmera simulada no Chrome para decodificar as duas etiquetas. Ordens completas de manutenção e entrega, aceite do cliente, armazenamento de evidências operacionais em R2, expurgo físico e homologação em nuvem pertencem às próximas etapas. As fotos descritivas de catálogo e unidade já estão disponíveis no banco privado local.

**Fechamento em 13 de dezembro.** O laboratório confirmou 11 migrations aplicadas. Passaram lint, typecheck, 17 testes Vitest, a integração PostgreSQL com seis disputas concorrentes e cobertura dos 15 movimentos, o build Next.js e o empacotamento OpenNext. Após a correção da etiqueta, os sete cenários Playwright passaram no Chrome, incluindo a leitura de QR e Code 128 e o encerramento da conferência cega. A etapa patrimonial está concluída no ambiente local.

## Histórico da fundação

**12 de dezembro de 2026 · Ambiente local · CrystalCode**

## Retomada e ponto de interrupção

A implementação foi interrompida durante a conferência final do ambiente local. A fundação administrativa, as cinco migrations e os oito perfis já existiam. O registro da execução anterior continha 16 testes do Vitest e seis cenários do Playwright aprovados. Também já existia o bundle OpenNext. Faltava comprovar contenção entre conexões reais nas duas operações administrativas críticas e conferir a aplicação em execução no runtime local do Worker.

Na retomada, o Docker Desktop estava parado. O provisionador existente reabriu o ambiente e preservou as cinco migrations e uma conta fictícia por perfil. A nova suíte de integração usa um banco descartável dentro do Compose e copia somente a definição do esquema Auth. As duas conexões usam o papel da aplicação, com claims de teste. A suíte observa qual conexão está bloqueando a outra antes de liberar o primeiro commit.

Foram verificadas quatro disputas. Em configurações da empresa e em permissões individuais, dois comandos diferentes sobre o mesmo estado produziram uma gravação e um conflito. Duas cópias simultâneas do mesmo comando produziram o resultado esperado com uma única alteração auditada. O banco descartável foi removido após o teste. Os testes de navegador também passaram a suprimir a coleta automática do retrato da página usado pelo Playwright no diagnóstico de falhas de autenticação.

## Entrega funcional

| Área | Implementado |
| --- | --- |
| Pesquisa e arquitetura | Referências brasileiras e internacionais documentadas em ARCHITECTURE. Aplicação exclusiva de uma joalheria com Next.js App Router, TypeScript estrito e PostgreSQL. |
| Ambiente | Compose dedicado, segredos aleatórios por instalação, Auth, PostgREST, gateway HTTP e Mailpit. API e caixa postal vinculadas a 127.0.0.1. Banco sem porta publicada. |
| Identidades | Oito perfis com contas individuais fictícias, login, recuperação por e-mail com confirmação e TOTP obrigatório para proprietária e administrador. |
| Sessões | Cookies HTTP-only, renovação no proxy, listagem das próprias sessões, saída local, revogação de outras sessões e encerramento global após redefinição da senha. |
| Autorizações | Matriz por ação e perfil, concessão ou negação individual pelo painel, controle da versão esperada e proteção de contas administrativas. Validação no servidor, grants e RLS. |
| Auditoria | Histórico de mudanças em configurações, perfis e permissões. Visão de eventos recentes no dashboard e consulta dos últimos 100 eventos. |
| Interface | Portal em português, menu responsivo com vinte módulos, manifesto instalável, telas de segurança, funcionários, auditoria e configurações gerais. |
| Patrimônio | Estrutura privada de peças, locais, eventos de custódia, operações, fotografias e bloqueios. A consulta de elegibilidade calcula cinco meses calendários após conclusão e considera bloqueios ativos. |
| Verificação | Vitest com migrations reais em PGlite, Playwright com Chrome e Supabase real local, lint, checagem de tipos e builds Next.js e OpenNext. |

## Migrations aplicadas

1. `20261211000100_foundation.sql` introduz empresa única, perfis, matriz de acesso, auditoria, RLS e atualização transacional da empresa.
2. `20261211000200_custody.sql` cria o histórico patrimonial, as evidências e as regras de retenção.
3. `20261211000300_sessions.sql` limita a consulta das sessões à própria conta e prepara o provisionamento.
4. `20261211000400_access_audit.sql` registra mudanças de perfis e de exceções individuais.
5. `20261212000100_staff_access.sql` disponibiliza a administração granular com AAL2, bloqueio da linha, comparação do valor esperado e recibo idempotente.

## Decisões e correções verificadas

- Na primeira configuração, a opção específica do provedor de e-mail também impedia o login de usuários já provisionados. O provedor está habilitado e a criação pública continua bloqueada. O Playwright verifica ambos os comportamentos.
- Neste Docker Desktop, a rede sugerida para a CLI ainda resultou em escuta nas interfaces externas do host. O laboratório definitivo usa portas de loopback explícitas no Compose. O ambiente inicial da CLI foi parado preservando seu volume.
- O servidor web trabalha com a sessão do usuário. O provisionamento local gera chaves exclusivas e senhas individuais. Arquivos de segredo e resultados de teste ficam fora do versionamento.
- A alteração de empresa e a de permissões usam RPCs transacionais. O banco recusa a escrita direta de usuários e registra as alterações junto com a transação.
- Um aviso transitivo do minificador Terser foi corrigido com uma versão compatível no lockfile. A verificação do npm após a correção retornou zero vulnerabilidades conhecidas.
- A geração do Worker precisa do build completo do adaptador para produzir os arquivos de rastreamento do Proxy. O comando suportado no projeto é `npm run worker:build`.

## Resultados da validação

| Comando | Resultado observado |
| --- | --- |
| `npm run local:setup` | Executado e repetido no Compose. Cinco migrations registradas e uma conta fictícia por perfil. |
| `npm run lint` | Concluiu sem erros ou avisos. |
| `npm run typecheck` | Tipos das rotas e TypeScript estrito aprovados. |
| `npm test` | 16 testes aprovados. Cobrem AAL, revogação, permissões individuais, DML direto, escrita idempotente, versão desatualizada, imutabilidade, sequência patrimonial e retenção. |
| `npm run test:db` | Quatro disputas aprovadas em PostgreSQL 17 com duas conexões. A suíte confere estado final, SQLSTATE do conflito e contagem de eventos de auditoria. |
| `npm run build` | Build otimizado do Next.js concluído. |
| `npm run test:e2e` | Seis cenários aprovados. Cobrem acesso móvel, proteção de rotas, logout, matrícula e desafio TOTP, matriz individual, bloqueio de cadastro público, revogação entre navegadores e recuperação por mensagem real no Mailpit. |
| `npm run worker:build` | Bundle do Worker gerado localmente em `.open-next/worker.js`. |
| Wrangler local e Chrome | No runtime local do Worker, rota protegida redirecionou ao login. Uma conta de gerente abriu o dashboard e a equipe, depois encerrou a sessão. O empacotamento em dry-run reconheceu os bindings de assets e R2 e mediu cerca de 1,43 MiB comprimidos. |

## Planejamento registrado no encerramento da fundação em 12 de dezembro

A fundação está concluída no laboratório local. Na última conferência, o portal em `127.0.0.1:3000` redirecionou o acesso anônimo para `/acesso`, respondeu HTTP 200 e enviou `Cache-Control: private, no-store`. Lint, typecheck, build Next.js, 16 testes Vitest, quatro disputas no PostgreSQL e os seis cenários Playwright passaram. Os itens a seguir pertencem ao desenvolvimento operacional e à homologação de infraestrutura.

1. Definir com a proprietária quem aprova destinos de entrega, que evidências identificam o recebedor e como se abre ou encerra uma investigação. Formalizar regras para entrega na residência de terceiros.
2. Implementar o primeiro fluxo patrimonial com peças, origem e destino autorizados, transações de custódia e integração real da operação com cliente e recebedor. Realizar testes de carga com transferências simultâneas antes de habilitar movimentação física.
3. Implementar a coleta de fotos de entrada e devolução, o aceite vinculado à ordem e o acesso temporário a objetos privados do R2.
4. Implementar o expurgo físico com coordenação entre bloqueios, exclusão no R2 e recibo persistente. Nesta fundação está pronta a seleção de candidatos. Ainda não há coleta nem exclusão de fotografias.
5. Para homologação de infraestrutura, exercitar o Worker com segredos do ambiente, SMTP, bucket privado, cópias de segurança, restauração e orçamento. O suporte do adaptador ao Proxy Node é experimental. O build local não constitui publicação nem homologação em nuvem.
6. Desenvolver módulos comerciais apenas na etapa autorizada para esse fim.

