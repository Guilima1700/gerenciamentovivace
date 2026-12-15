# Segurança e operação

## Prevenção de desvio em entregas

Todas as entregas exigem aprovação de destino por outra conta da gerência. O aprovador deve comparar destinatário, endereço e contato com o documento original da venda ou com um cadastro já verificado, e registrar a referência utilizada. O sistema não consulta um cadastro externo de endereços residenciais. O controle da situação relatada pela loja depende dessa conferência independente. O banco recusa o telefone do entregador como contato do destinatário e e-mails correspondentes a contas de funcionários.

O limite inicial configurável é R$ 1.000. Pagamento parcial ou pendente também caracteriza alto risco. Nesses casos, o solicitante não pode confirmar a saída física. O fluxo separa o aceite do motoboy, a saída da loja e o recebimento pelo cliente. A autorização do entregador é conferida novamente nas etapas de transporte. A leitura do perfil motoboy se restringe às entregas atribuídas e à segurança da própria conta. Uma concessão individual de estoque ou financeiro não amplia o acesso desse perfil.

Cada link contém um segredo aleatório de 256 bits, válido por 30 minutos da emissão para as peças daquela tentativa. O banco guarda seu SHA-256. O fragmento é retirado da barra do navegador e a confirmação exige ação explícita. A leitura da mensagem ou a abertura do link não transfere custódia. Uma nova tentativa, cancelamento ou contestação invalida a anterior. O formulário interno não exibe o segredo. A posse da caixa postal constitui a evidência de controle do canal. A equipe deve validar previamente quem é titular desse contato.

A aprovação fixa o método admitido para a entrega. A ausência de canal permite conferência administrativa por outra pessoa da gerência, com recebedor e justificativa no comprovante. Uma indisponibilidade posterior do SMTP não rebaixa entregas já autorizadas para o canal independente. A localização é opcional e pontual, solicitada por botão no dispositivo. Coordenadas declaradas auxiliam a apuração e não comprovam, isoladamente, presença ou identidade.

## Entrada e sessões

O cadastro público está desativado. O Auth aceita e-mail e senha para identidades provisionadas. Proprietária e administrador precisam concluir TOTP para acessar dados funcionais. Antes do segundo fator, a conta pode ler o próprio perfil mínimo para concluir o vínculo. Tokens com AAL1 não autorizam dados administrativos. [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa/totp)

O servidor usa `getUser()`, cookies HTTP-only, SameSite Lax e cookies Secure quando `APP_ORIGIN` usa HTTPS. O proxy renova os cookies durante a navegação. O banco verifica a existência da sessão em `auth.sessions`, além da identidade e da expiração da sessão. Sair desta conta ou encerrar outras sessões retira acesso aos dados mesmo enquanto um JWT emitido ainda teria validade. [Sessões do Supabase](https://supabase.com/docs/guides/auth/sessions)

A recuperação envia uma resposta neutra e um link de uso único. A leitura inicial do link abre uma confirmação. A ação do formulário consome o token, verifica a identidade e permite definir nova senha. Para uma conta com fator já verificado, a troca passa pelo desafio TOTP. Ao concluir, as sessões são encerradas globalmente. O laboratório usa Mailpit. [Recuperação de senha](https://supabase.com/docs/guides/auth/passwords)

## Administração

- Para uma conta real futura, um operador confiável deve provisionar a identidade no Supabase Auth e criar seu perfil no banco com o mesmo UUID. A interface de funcionários administra exceções de acesso. O cadastro público não faz parte desse processo.
- Para desligamento, desative `public.profiles.active` por um canal administrativo confiável e revogue as sessões no Auth. A checagem de perfil ativo protege o banco imediatamente. Mudanças de perfil são auditadas.
- A perda do autenticador exige verificação da identidade pela proprietária, registro da ocorrência, revogação de sessões e redefinição do fator por operador autorizado no Auth. O próximo acesso administrativo exige novo vínculo.
- As ações críticas são funções transacionais com autorização explícita. As tabelas expostas têm RLS e grants restritos. Criação de perfil e mudanças de permissão geram eventos. Supabase Auth mantém o próprio log técnico de autenticação.
- A trilha da aplicação rejeita atualização e exclusão. Administradores do próprio PostgreSQL são uma fronteira de confiança. Cópias externas protegidas e testes de restauração integram a preparação para produção.

## Isolamento e fotografias

Os módulos patrimoniais usam cinco permissões de consulta, cadastro, movimentação, contagem e aprovação. Gerência e administração recebem as cinco por padrão. Estoquista pode cadastrar, movimentar e contar. Vendedor pode consultar e movimentar. A gestão existente de exceções por pessoa também se aplica a essas ações. Troca, perda, consignação e demonstração externa exigem outra pessoa autorizada. O banco direciona as saídas e os retornos de motoboy ao módulo Entregas. As divergências de contagem exigem aprovação individual, com verificação dos responsáveis pela abertura, leitura e encerramento.

Fotos de catálogo e de características individuais são acessíveis pela consulta patrimonial autenticada. O limite de três JPEG por cadastro contém o tamanho das respostas. Essas fotos descritivas têm finalidade distinta das evidências fotográficas de conclusão de ordens sujeitas à retenção de cinco meses.

A API local e o Mailpit são acessados via loopback. O banco está na rede privada do Compose. Os segredos exclusivos da instalação ficam em arquivos ignorados pelo controle de versão. Restrinja acesso ao perfil do Windows e aos usuários com controle do Docker. A aplicação recebe a chave pública e a sessão da pessoa. Apenas o provisionador e a suíte E2E local usam a chave administrativa.

O acesso às fotos de OS exige autorização para a ordem. O banco assina um endereço por objeto e sessão válido por 180 segundos. A rota revalida o prazo, a sessão, a permissão e o SHA-256 dos bytes entregues. O job de expurgo volta a consultar bloqueios sob lock e registra as exclusões confirmadas na auditoria. [R2 e acesso público](https://developers.cloudflare.com/r2/buckets/public-buckets/)

Antes de usar dados reais, homologar HTTPS, entrega de e-mail, backups e restauração, chaves por ambiente, revogação e limites de uso. Validar com a proprietária os critérios de aceite do cliente, alteração de destino e encerramento de reclamações.

## Controles da instalação hospedada

- O runtime do Worker aceita apenas a chave sb_publishable do projeto Supabase esperado e origem HTTPS. O laboratório usa JWT anon e endereços de loopback. Nenhuma chave administrativa é necessária para SSR, fotos ou Server Actions. Recuperação e MFA continuam passando por Auth, sessão ativa, perfil e permissões no banco.
- A rota de fotos do catálogo valida UUID e SHA-256, reconsulta a autorização da sessão e a relação com a unidade e responde com Cache-Control privado e no-store. O bucket é privado. Para as evidências de ordens de serviço, a rota de leitura exige também uma autorização temporária vinculada à sessão.
- Usar limites do Supabase Auth por endpoint e proteção de POST no domínio da aplicação. O endereço visto pelo serviço Auth pode ser o do Worker. Medir em staging login e recuperação simultâneos da loja e a resposta 429 sem registrar credenciais ou confiar em cabeçalhos de IP enviados pelo navegador. Validar a configuração no provedor antes do primeiro acesso real. [Rate limiting do Supabase Auth](https://supabase.com/docs/guides/auth/rate-limits)
- Os logs estruturados da aplicação usam tipo de rota e digest. Excluir query strings, cookies, corpo de formulário e cabeçalhos de autenticação em qualquer coletor externo. Os logs de invocação do Worker estão desativados para evitar captura automática de URLs de recuperação. Separar auditoria patrimonial no banco, métricas técnicas e acesso ao cofre de backups. Consultas, exportações e snapshots obedecem ao mesmo controle de acesso que os dados originais.
- Os environments de entrega possuem identidades de migração e publicação. O job técnico de arquivo recebe só as duas funções privadas. O leitor do dump tem acesso confidencial amplo e não deve compartilhar credencial com o Worker. Manter todas as identidades técnicas em cofre, limitar por ambiente, registrar acessos e ensaiar rotação e revogação. Os arquivos .env reais, cópias de banco e diretórios de build ficam ignorados pelo Git.


## Manutenção e aceite do cliente

O acesso às ordens usa permissões distintas para leitura, recebimento, execução, retirada, retenção e exceção. O ourives visualiza as ordens sob sua custódia ou dirigidas a ele para aceite. Venda e movimentação genérica não podem substituir a transição de uma peça registrada em OS. O QR do comprovante não contém credenciais.

Na retirada, o sistema confere o nome e a identificação declarados contra o titular ou o terceiro autorizado no cadastro. O atendente deve conferir o documento apresentado. A assinatura desenhada, a declaração de aceite, a conta do funcionário, a data do servidor, os dados finais das peças e as referências das fotos compõem o comprovante. Uma exceção exige proprietária ou administrador com AAL2, justificativa e escolha explícita das pendências de foto, peso ou pagamento. Identificação e assinatura continuam obrigatórias. O hash permite verificar a integridade dos bytes registrados. A conferência física continua a cargo de quem entrega e de quem recebe.

Antes de usar dados reais, submeter a política de cinco meses, a coleta de identificação e assinatura, o termo de aceite, o compartilhamento do PDF e a janela residual dos backups à validação jurídica da joalheria. O prazo foi especificado para a operação da loja. Documentar a decisão, as pessoas responsáveis por autorizar bloqueios e o procedimento de atendimento ao titular. [Lei Geral de Proteção de Dados](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)
