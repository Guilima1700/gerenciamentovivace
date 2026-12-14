# Ambientes e entrega da Vivace

## Mapa da instalação

| Ambiente | Aplicação | Identidade e dados | Fotografias | E-mail e automação |
| --- | --- | --- | --- | --- |
| Development | Next local ou Wrangler local | Compose vivace-fundacao, PostgreSQL 17, GoTrue e PostgREST | JPEG de catálogo, evidências JPEG/WebP e R2 emulado pelo Wrangler | Mailpit, scripts locais, oito contas fictícias |
| Staging | vivace-staging em subdomínio de homologação | Projeto Supabase Cloud exclusivo, região próxima à loja e dados sintéticos | Bucket privado vivace-staging-privado | SMTP de teste e environment operacoes-staging |
| Production | vivace-production no domínio da empresa com HTTPS | Outro projeto Supabase Cloud, contas individuais reais | Bucket privado vivace-production-privado | SMTP transacional da empresa e environment operacoes-production |

Os nomes de Worker e bucket estão em wrangler.jsonc. O identificador Supabase da CLI é local. Os identificadores reais dos dois projetos e os domínios serão fornecidos no provisionamento. Nenhuma conexão hospedada foi criada nesta revisão.

## Provisionamento externo

1. Com a autorização da proprietária, criar as contas empresariais, definir pelo menos dois mantenedores com MFA e guardar os códigos de recuperação em cofre externo. Criar o repositório Git privado da empresa e enviar o histórico local. Proteger main contra push direto e exigir revisão por outra pessoa, CI e aprovação dos responsáveis por mudanças em workflows, scripts cloud e migrations. Restringir a edição de environments, secrets e regras de branch.
2. Em cada projeto Supabase usar PostgreSQL 17 compatível com as migrations. Expor somente public na Data API. Desabilitar cadastro público e acesso anônimo ao Auth. Ativar TOTP, rotação de refresh token, senha mínima de 12 caracteres e limite de tentativas. Configurar Site URL com o domínio exato do ambiente, retorno /auth/confirmar, template de recuperação do repositório e SMTP com SPF/DKIM. Guardar a CA do banco. Aplicar somente migrations. O bootstrap do Compose e o seed criam um laboratório e ficam fora da implantação.
3. Criar buckets privados com acesso público e r2.dev desativados. O acesso das pessoas passa pela aplicação. Na zona DNS delegada à Cloudflare, reservar um host distinto por ambiente, ativar redirecionamento para HTTPS e conferir a emissão do certificado para o domínio personalizado. Configurar regra de rate limiting para POST nas rotas de acesso e proteção contra abuso também no Auth. Ajustar pelos eventos 429 em homologação, considerando funcionários que compartilham o mesmo IP.
4. Criar os environments staging e production do GitHub, limitados à branch main. Nos dois, preencher APP_ORIGIN, OTHER_APP_ORIGIN, SUPABASE_PROJECT_REF, OTHER_PROJECT_REF, SUPABASE_PUBLISHABLE_KEY, CLOUDFLARE_ACCOUNT_ID, PGHOST e PGUSER. As referências cruzadas identificam o outro ambiente. Usar conexão direta ou Supavisor em modo sessão na porta 5432. No pooler o usuário termina em ponto seguido da referência do projeto. Guardar PGPASSWORD, ROOT_CERT e CLOUDFLARE_API_TOKEN como secrets. O token precisa publicar Workers e seus domínios na conta/zona escolhida. Separar contas Cloudflare se a política exigir isolamento administrativo entre os ambientes.
5. Definir PRODUCTION_APPROVER no environment production com o login da pessoa autorizada pela proprietária. A homologação e a aprovação usam contas diferentes. Restringir ambientes a branches protegidas e configurar revisores nativos quando disponíveis. Em GitHub privado, conferir se o plano oferece secrets por environment. O fluxo também verifica quem aprovou, quem homologou, o SHA, o workflow e o resultado por API. [Proteção de ambientes GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/deployments-and-environments)
6. Configurar operacoes-staging e operacoes-production conforme o guia de recuperação. Provisionar as identidades reais individualmente no Auth e vincular o UUID ao perfil. A primeira proprietária deve concluir TOTP. Configurar contatos para falhas e alertas. Habilitar os jobs de nuvem apenas depois do primeiro exercício aprovado.

## Promover uma versão

1. A CI executa instalação pelo lockfile, auditoria npm, lint, tipos, Vitest, testes de integração em PostgreSQL, restauração local, build, Chromium, empacotamento OpenNext e teste do Worker. O sandbox de CI é efêmero. Pull requests não precisam de credenciais comerciais.
2. Com main validada, um mantenedor inicia **Homologar versão**. O workflow repete a CI, gera o Worker em Linux, conserva o pacote por sete dias, confere o alvo, executa o plano de migrations e aplica as pendentes antes de publicar no host de staging. A ferramenta de entrega usa a URL PostgreSQL explícita e TLS com verificação de CA.
3. Em staging, registrar no chamado o SHA e a execução. Conferir HTTPS, cookies Secure/HttpOnly e no-store, login, recuperação via SMTP, fator e revogação, leitura negada de foto, arquivamento com hash, câmera e etiqueta física. Confirmar com duas contas uma disputa pela mesma peça e uma aprovação independente. Conferir logs, alertas e restauração. Registrar evidências de teste sem conteúdo pessoal.
4. Depois do aceite, a pessoa designada inicia **Aprovar publicação em produção** na mesma revisão, informando o ID da homologação. A checagem recusa outra revisão, execução com falha e autoaprovação. O pacote vem daquela execução, sem recompilação. Conferir a página de acesso, a versão ativa e uma leitura autenticada. Manter o identificador da versão anterior no registro de entrega.

## Rollback e evolução do esquema

Antes da atualização, registrar IDs das versões em `npx wrangler versions list --env production` e o ponto de recuperação do banco. Ensaiar em staging o comando `npx wrangler rollback <ID> --env staging`; em incidente autorizado, usar o ID **do Worker de produção** com --env production. Verificar se os bindings e recursos usados pela versão anterior continuam disponíveis. Os domínios, o banco e os objetos têm ciclo próprio. [Rollback de Workers](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollback/)

Expandir tabelas e RPCs primeiro. Manter as assinaturas e campos usados pela versão anterior, migrar dados em lotes retomáveis e só remover estruturas em outra entrega, depois de vencer a janela de rollback. Para tabelas grandes, medir locks em staging e criar índices concorrentes fora de blocos transacionais quando necessário. Fazer correções de banco com migration posterior. Antes de ativar o arquivamento de fotos, manter como versão de retorno uma versão capaz de ler JPEG e R2. Uma versão anterior ao suporte de R2 perderia a visualização de fotos já arquivadas.

## Operação e monitoramento

O Worker registra erros por tipo de rota e digest técnico. As métricas devem cobrir 5xx, CPU, duração p95, falhas de autenticação e 429. No Supabase acompanhar conexões, bloqueios longos, latência das RPCs, disco e consultas em pg_stat_statements. Em R2 acompanhar bytes por prefixo, objetos e erros de leitura. Medir a fila por número de JPEG pendentes e acompanhar o total arquivado por execução. Uma execução que atinja 500 itens repetidamente indica capacidade insuficiente. Vigiar o último backup bem-sucedido por um monitor externo de ausência de sinal, além das notificações de falha do GitHub. Escalonar à pessoa de plantão após 26 horas sem backup, falha de restauração, foto referenciada ausente ou indisponibilidade de login por cinco minutos. Validar os destinatários provocando uma falha controlada em staging.

A PWA usa a rede para dados patrimoniais. Em queda de internet, manter o item sob a custódia documentada e registrar a contingência com um número único em procedimento da loja. Ao reconectar, conferir histórico, versão e recibo antes de repetir a solicitação. Uma resposta interrompida pode corresponder a uma transação já confirmada. A aplicação apresenta sucesso depois da resposta da RPC. O formulário conserva a chave no mesmo pedido enquanto a página permanece aberta.

## Manutenção

Revisar semanalmente alertas de dependências, mensalmente imagens, calendário de suporte de Node e PostgreSQL, consumo e orçamento. O lockfile fixa a resolução npm. O Dependabot propõe mudanças sujeitas a CI e homologação. Tratar atualizações de major, de compatibility_date e de OpenNext como entregas próprias, com teste no workerd e navegador. Para atualizar PostgreSQL, ensaiar a restauração e testar as assinaturas do Auth em uma cópia isolada antes de agendar a troca. Portabilidade da aplicação depende dos adaptadores SSR/Auth e R2. O domínio patrimonial e a trilha transacional estão em SQL PostgreSQL.

## Jobs das ordens de serviço

O workflow de operações roda o arquivamento de catálogo e de OS a cada hora. O job diário de expurgo está agendado para 05h37 UTC (02h37 em São Paulo). Ambos usam o environment próprio, TLS verificado e bucket do ambiente. O registro de uma foto continua disponível no banco se o arquivador estiver temporariamente indisponível.

Conceder ao ARCHIVE_USER existente USAGE no esquema private e EXECUTE em private.next_service_archive() e private.confirm_service_archive(uuid,text). Provisionar um PURGE_USER distinto com CONNECT, USAGE em private e EXECUTE em private.next_service_purge(), private.stage_service_purge(uuid,bytea), private.lock_service_delete(uuid) e private.confirm_service_purge(uuid). Configurar PURGE_PASSWORD, MEDIA_PURGE_KEY e MEDIA_PURGE_SECRET no ambiente de operações. A credencial de objetos do expurgo precisa ler, verificar e excluir no bucket do ambiente. Nunca entregá-la ao Worker ou ao navegador.

Em staging, exercitar foto e miniatura, indisponibilidade do destino, cópia divergente, abertura de bloqueio e repetição após interrupção. Conferir a ausência do objeto no bucket e o recibo no banco. Alerta de falha, lote saturado ou atraso superior a uma execução deve gerar conferência da fila e repetição do job no mesmo ambiente. Preservar os IDs e hashes registrados pela auditoria. Habilitar a nuvem apenas após homologação e aprovação da política pela empresa.
