# Vivace · Gestão interna

Fundação administrativa de uma joalheria, desenvolvida pela CrystalCode. A entrada exige uma conta individual. O painel apresenta equipe, acessos rápidos e eventos de auditoria segundo as permissões da pessoa conectada.

## Executar localmente

Use Node 22.19 ou superior na linha 22, npm e Docker com contêineres Linux. A primeira instalação precisa de internet para baixar pacotes e imagens.

```sh
npm ci
npm run local:setup
npm run dev -- --hostname 127.0.0.1
```

Abra [o portal](http://127.0.0.1:3000). O provisionamento cria oito contas fictícias com senhas aleatórias em `.local/contas.json`. Use a conta de gerente para uma visita inicial ao painel ou a de proprietária para configurar o autenticador. Consulte as credenciais apenas no computador.

O script gera `.env.local` quando ausente. Se já existir, confira os campos de `.env.example`. As chaves do laboratório ficam em `.local/stack.env`. Preserve esse arquivo junto com o volume do banco. Uma nova execução reaproveita as contas, mantém as configurações e aplica as migrations pendentes.

| Serviço | Acesso local |
| --- | --- |
| Portal | http://127.0.0.1:3000 |
| API Supabase Auth e PostgREST | http://127.0.0.1:56421 |
| Caixa postal de teste | http://127.0.0.1:56424 |
| PostgreSQL | Rede interna do Compose, serviço `db` |

Para parar os serviços preservando dados, use `npm run local:stop`. Para voltar, use `npm run local:setup`. O projeto Compose se chama `vivace-fundacao`. A caixa postal local permite testar “Esqueci minha senha”. O link é consumido após a confirmação da pessoa.

## O que experimentar

1. Entre como proprietária, leia o QR com seu autenticador e informe o código de seis dígitos.
2. Em Configurações, altere o nome ou o fuso da joalheria. Confira o evento em Auditoria.
3. Em Funcionários, abra uma conta operacional. Altere uma permissão individual ou restaure o valor herdado do perfil.
4. Em Segurança, consulte as sessões da própria conta e encerre as demais. Faça o teste com dois perfis de navegador.
5. Em Estoque, cadastre um local e um produto de catálogo. Registre uma entrada com código individual, origem, local e proprietário. Abra a peça para ver a etiqueta, as fotos e o histórico ou solicitar uma movimentação.
6. Em Movimentações, um segundo usuário autorizado pode conferir a peça, o responsável, o destino e a justificativa antes de aprovar ou recusar uma saída controlada.
7. Em Inventário, abra uma contagem geral ou filtre por categoria e local. Escolha o local observado antes de ler a etiqueta pela câmera, por leitor USB que emula teclado ou por digitação. Encerre a contagem para revisar as divergências. Cada ajuste exige aprovação independente.

## Ordens de serviço

Em **Manutenções**, escolha **Nova ordem**, informe o cliente, a identificação para retirada, o local e as características individuais das peças. Registre um terceiro autorizado no cadastro quando aplicável. O sistema numera a OS no servidor. No cadastro aberto, fotografe cada peça, confira a galeria e confirme o recebimento para liberar o primeiro PDF.

O custodiante registra a avaliação, o orçamento e a aprovação do cliente. Para enviar ao ourives, selecione o destinatário e o local. O destinatário entra com sua conta para aceitar a transferência. No retorno, quem recebe na loja também confirma a posse. A lista de peças com ourives identifica cada unidade pelo número da ordem e seu ordinal.

Na retirada, registre as fotografias finais e as condições de cada peça, confira identificação, peso e pagamento quando aplicáveis e colha a assinatura na tela. O PDF de retirada pode ser impresso ou baixado. Seu QR abre a ordem sob autenticação. Para uma reclamação, use os controles de contestação ou retenção da própria ordem. As rotinas de nuvem e suas credenciais estão documentadas em DEPLOYMENT.md.

## Expedir uma venda

1. Em **Entregas**, a gerência cadastra a identificação, telefone e transportadora da pessoa com perfil de motoboy e libera o transporte.
2. Registre a venda das unidades no histórico patrimonial, usando a mesma referência comercial para as peças da venda. O vendedor informa essa referência, os códigos das peças, destinatário, endereço completo, pagamento, previsão e entregador. O banco calcula quantidade e valor com base nas peças. Para uma venda antiga de uma unidade sem referência, use o identificador do evento **Venda** mostrado no histórico.
3. Fotografe a embalagem. Outra pessoa da gerência confere o endereço e o contato com o comprovante original da venda e registra a referência da conferência. Corrigir o endereço antes do aceite do motoboy exige nova aprovação. Após o aceite, trate endereço incorreto como ocorrência e confira o retorno na loja.
4. No celular, o entregador abre **Minhas entregas** e confirma as peças e o lacre. Um funcionário registra a saída física. Em alto risco, outra pessoa além do solicitante precisa confirmar a saída.
5. Na entrega, o motoboy seleciona exatamente as peças apresentadas. O cliente abre o link no próprio e-mail, confere os códigos e confirma o recebimento. Com o canal independente desabilitado na aprovação, uma pessoa da gerência pode registrar a confirmação que obteve diretamente do destinatário, informando nome e evidência do contato. O comprovante identifica esse método como de menor segurança.
6. Abra a cadeia de custódia para imprimir os comprovantes. Para retorno, leia ou digite os códigos das peças efetivamente recebidas e informe o local e o estado físico. A mercadoria vendida continua vinculada à venda. A devolução comercial é uma decisão posterior.

O painel permite consultar pendências de autorização, andamento, conclusão e atraso. Os filtros por vendedor e motoboy também se aplicam às ocorrências e ao valor em transporte. No laboratório, a interface do Mailpit está na porta 56424 e o SMTP de teste escuta exclusivamente em `127.0.0.1:56425`.

## Verificações

```sh
npm run lint
npm run typecheck
npm test
npm run test:db
npm run build
npm run test:e2e
npm run worker:build
```

Playwright inicia sua própria instância do build em `127.0.0.1:3049` e usa o Supabase local. No Windows, usa Chrome instalado. Em Linux, instale o Chromium do Playwright com `npx playwright install chromium`. Os testes criam contas temporárias e registram seu provisionamento na auditoria de desenvolvimento. Vitest executa as migrations em PostgreSQL embarcado com claims de teste.

`npm run test:db` requer os serviços do Compose ativos. Cria um banco temporário no PostgreSQL do projeto, copia a definição do esquema Auth, aplica as migrations e usa identidades sintéticas. Duas conexões disputam escritas de empresa, permissões, transferência e venda. A suíte verifica os quinze movimentos patrimoniais, o bloqueio de venda simultânea, as aprovações e as divergências da contagem. O banco temporário é removido ao final.

## Documentação

O Git local conserva a fundação e o módulo patrimonial. A arquitetura prevista de nuvem usa Workers, Supabase Cloud e R2. Para repetir a validação operacional, execute `npm run test:load`, `npm run test:backup` e, após `npm run worker:build`, `npm run test:worker`. O último comando abre e encerra um Worker emulado na porta 3051 e testa a leitura de um objeto fictício. Os guias abaixo descrevem as configurações externas necessárias.

- [Arquitetura, referências de mercado e compatibilidade](ARCHITECTURE.md)
- [Entidades, integridade e retenção](DATABASE.md)
- [Segurança, provisionamento e operação](SECURITY.md)
- [Custos e dimensionamento](COSTS.md)
- [Progresso e próximos passos](PROGRESS.md)
- [Ambientes, homologação e publicação](DEPLOYMENT.md)
- [Backups, restauração e continuidade](BACKUP_AND_RECOVERY.md)
- [Regras permanentes do projeto](AGENTS.md)

