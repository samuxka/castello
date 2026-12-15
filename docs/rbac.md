# Gestão de usuários e permissões no Castello

O proprietário administra membros, cargos, departamentos, convites e histórico em **Configurações → Usuários e acessos**. O administrativo entra com conta individual e vê os módulos autorizados pelo cargo. O aplicativo de campo continua a usar o perfil de funcionário.

## Autorização e dados

- O banco resolve a empresa e o perfil ativo a partir da identidade do Supabase Auth. Cada administrativo tem um cargo e o departamento é opcional. A suspensão bloqueia novas consultas e operações, inclusive com a sessão aberta. O painel atualiza as permissões ao recuperar o foco e em intervalos de 15 segundos.
- O catálogo cobre 21 módulos. As operações disponíveis variam por módulo. Acesso à gestão de membros, cargos, convites e auditoria é reservado ao proprietário. A interface oferece oito modelos de cargo e permite editar ou duplicar as permissões antes de salvar.
- Para o painel delegado, as RPCs verificam a permissão de cada operação, o vínculo com a empresa e a transição permitida do registro. As consultas retornam campos autorizados. Salários, custos de obra, dados médicos, exportações e pagamentos têm permissões específicas. A ação de excluir um funcionário pelo painel delegado desativa o cadastro operacional e conserva o histórico.
- A auditoria registra as mutações no banco com a identidade do perfil, empresa, tabela, operação, registro e horário. Os valores anterior e posterior usam uma lista de campos permitidos. PIN, hash de convite e conteúdo médico ficam fora dessa lista.
- Notificações lidas e preferências são registradas por perfil. Comprovantes médicos e financeiros enviados pelos clientes atualizados usam o bucket privado `castello-private`. Os links temporários duram 60 segundos.

## Configuração da entrega de convites

O Vite também atende `/api/invite-member` em desenvolvimento. A rota usa o mesmo projeto Supabase configurado no navegador. Para testar com um banco isolado, defina as variáveis desse projeto e do Resend em `web/.env.local`, conforme `web/.env.example`.

O endpoint `/api/invite-member` usa Resend. Configure as variáveis do servidor `RESEND_API_KEY`, `INVITATION_FROM` e `APP_ORIGIN`, além de `SUPABASE_URL` e uma chave pública do Supabase conforme o ambiente existente. Use o domínio do painel em `APP_ORIGIN` e um remetente habilitado para envio. Inclua a URL de retorno `/convite` desse domínio na configuração de redirecionamentos do Supabase Auth.

O banco guarda o SHA-256 do token. O convite expira após 72 horas e o reenvio invalida o anterior. Para aceitar, o convidado deve autenticar a conta com o e-mail confirmado que recebeu o convite. O banco bloqueia convites já utilizados, expirados e revogados. O limite administrativo por empresa está preparado em `private.company_seat_limits`.

## Administração da plataforma

O painel em [admin.erpcastle.com](https://admin.erpcastle.com) tem [repositório privado próprio](https://github.com/samuxka/castello-superadmin). As migrações e os testes do Supabase partilhado ficam neste repositório. As funções `platform_overview`, `platform_companies` e `platform_company_detail` exigem uma conta autorizada em `private.platform_administrators` e uma sessão iniciada com senha e confirmada por código de e-mail. A página Usuários consulta as empresas clientes.

Cada código é válido por dez minutos, tem até cinco tentativas e é consumido após a confirmação. O banco associa a confirmação à sessão do Supabase Auth. A autorização dura até oito horas e é invalidada ao encerrar a sessão. O envio usa uma chave de aplicação configurada na Vercel. O banco guarda apenas o hash SHA-256 dessa chave.

## Migração e rollback

1. Valide primeiro numa cópia isolada do banco com backup. A primeira migration verifica vínculos conflitantes e chaves duplicadas. Corrija a origem dos conflitos e repita a execução em homologação. Confira também os registros financeiros legados antes de converter os metadados das parcelas.
2. Execute as migrations `20261202_01_company_access`, `20261202_02_delegated_operations`, `20261202_03_private_files_and_identity` e `20261202_04_finance_and_portal` em ordem. A última ativa os acessos delegados. Coordene a publicação das versões web e mobile com a mudança no diretório de funcionários e no envio de anexos.
3. Em caso de rollback funcional, execute [o script de desativação](../supabase/rollback/20261202_disable_delegated_access.sql). Ele bloqueia o acesso administrativo e revoga convites pendentes, preservando registros e auditoria. Para reativar após corrigir a causa, atualize `enabled` para `true` em `private.access_rollout` e emita novos convites. Mantenha as versões dos clientes compatíveis com o banco durante o rollback.

## Validação e limites

Instale as dependências da suíte com `npm --prefix tests/rbac install`.

A suíte `npm --prefix tests/rbac test` usa PostgreSQL embarcado e um contrato HTTP simulado do provedor de e-mail. Ela cobre migração de dados anteriores, PIN e ponto, isolamento entre empresas, campos sensíveis, permissões de aprovação, convites, suspensão, pagamentos, movimentos de estoque, auditoria, preferências, notificações, portal e rollback.

O painel administrativo delegado compartilha a navegação lateral e a topbar do proprietário. O menu exibe páginas com pelo menos um módulo autorizado. Os módulos relacionados aparecem em abas dentro da página. Os formulários usam as operações do catálogo e consultam nomes de registros vinculados somente quando o cargo possui a permissão de leitura correspondente. Os fluxos delegados ainda cobrem um conjunto menor de ações do que as telas do proprietário. A aprovação de autos pelo painel delegado atualiza o auto e não gera receita automaticamente. As URLs públicas antigas do Cloudinary exigem inventário, migração dos objetos e revisão da visibilidade no provedor. Os novos uploads de comprovantes já seguem o fluxo privado.

A validação em homologação deve incluir a entrega real dos convites, a confirmação pelo Supabase Auth, a abertura de anexos em dispositivo e os fluxos completos das telas. O PostgreSQL embarcado testa a lógica e as políticas do banco, mas não executa os serviços geridos de autenticação, e-mail e armazenamento. A fila offline já indicada como ausente na análise inicial continua fora deste trabalho.
