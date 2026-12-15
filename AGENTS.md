# Regras permanentes da Vivace

Este repositório contém o sistema interno de uma única joalheria, produzido pela CrystalCode. Use português brasileiro na interface e na documentação. Mantenha os módulos futuros navegáveis como previstos até haver autorização para implementá-los.

## Dados e autoridade

- Cada pessoa opera com sua própria conta. Crie o perfil funcional separadamente da identidade no Auth. Ignore metadados fornecidos pelo cliente ao autorizar ações.
- Exija perfil ativo, sessão válida no banco, permissão por ação e AAL2 para proprietária e administrador. Repita as verificações no banco em toda RPC privilegiada.
- Conceda o mínimo necessário. Crie tabelas privadas por padrão. Para exposição na Data API, defina grants, RLS e testes antes de habilitar o acesso.
- Qualifique nomes em funções `SECURITY DEFINER`, fixe o `search_path` e revogue execução pública. Use o cliente da própria sessão no aplicativo. Reserve as credenciais administrativas para provisionamento confiável.
- Vincule entrada, saída e transferência a peça, origem, destino, situação, responsável, autor e instante. Grave estado e histórico em uma transação, valide a versão esperada e reconheça repetições por chave idempotente. Atribua a sequência no servidor.
- Para entregas, use destino previamente autorizado, vinculado à ordem e ao destinatário. A alteração posterior exige justificativa, aprovação independente e nova trilha. Atribuir um motoboy nunca autoriza um endereço.
- Mantenha os segredos de confirmação de entrega fora do painel da equipe. O aceite identifica as peças de uma tentativa específica. Cancelamentos e ocorrências preservam a custódia até o retorno fisicamente conferido ou a decisão de perda registrada.
- Na devolução de manutenção, vincule ordem, peça, fotos de entrada e saída, recebedor identificado e comprovante de aceite. A foto isolada não comprova a identidade do recebedor.
- Conte cinco meses calendários a partir da conclusão. Reclamações ou investigações abertas suspendem o expurgo. Preserve histórico e recibos depois da eliminação autorizada dos objetos.

## Desenvolvimento e entrega

- Trabalhe neste diretório, em volumes e portas exclusivos do projeto. Use dados fictícios localmente. Proteja `.env.local` e `.local/`; mantenha segredos, tokens, senhas, QR e conteúdo de fotos fora de logs, commits e capturas.
- Use TypeScript estrito, validação no servidor e migrations novas e versionadas. Trate migrations já aplicadas como imutáveis. Preserve os arquivos e ambientes de outros projetos.
- Leia README, ARCHITECTURE, DATABASE e SECURITY antes de alterar um fluxo sensível. Atualize essas referências e PROGRESS com mudanças implementadas, testes, decisões e pendências.
- Execute lint, typecheck, Vitest, build e Playwright. Exercite caminhos negados, revogação, idempotência e concorrência nas operações críticas. Use apenas o laboratório local nos testes.
- Contratação de serviços, publicação em produção e ações destrutivas com dados reais exigem autorização específica da proprietária.
- Reserve Compose, Mailpit, seeds e contas de teste ao laboratório. Na nuvem use projetos Supabase, buckets privados, hosts e identidades distintos em homologação e produção. O Worker recebe apenas a chave publicável e a sessão individual.
- Entregue o mesmo pacote homologado, gerado de um checkout limpo em Linux. Exija CI, revisão dos scripts de entrega e aprovação independente para promover o commit. Mantenha compatibilidade com a versão anterior durante a janela de rollback.
- Para alterações em armazenamento, preserve a origem até verificar os bytes no destino. Exercite leitura negada, falha de transferência e restauração com conferência dos hashes. A retenção de fotos descritivas é diferente da retenção de evidências de ordens.
- Registre no PROGRESS o ambiente efetivamente testado, métricas observadas, data do último exercício de recuperação e pendências externas. Consulte DEPLOYMENT e BACKUP_AND_RECOVERY antes de qualquer intervenção hospedada.

