# Castello ERP & Ponto

Sistema de gestão para construção civil e equipes de campo. O painel web reúne a gestão operacional e financeira. O aplicativo móvel atende os colaboradores em obra.

## Domínios

- [erpcastle.com](https://erpcastle.com) — landing page pública.
- [app.erpcastle.com](https://app.erpcastle.com) — sistema web e fluxos de autenticação.
- [admin.erpcastle.com](https://admin.erpcastle.com) — superadmin, mantido em repositório separado.

A landing tem projeto próprio em `landing/`. Na raiz do repositório, rode `npm --prefix landing ci` e `npm run landing` para abri-la em `http://localhost:5174`. O painel em `web/` usa `http://localhost:5173`.

Veja [configuração de domínios](docs/domains.md) para publicação e integrações.

## Painel web

![Tela de acesso do painel Castello](docs/images/painel-login.png)

### Recursos

- Obras, tarefas, medições, diário e portal público do cliente.
- Funcionários, equipes, alocações e controle de ponto.
- Financeiro, inventário, veículos e manutenção.
- Calendário, notificações, configurações e central de ajuda.
- Gestão de usuários administrativos, cargos, convites e permissões por módulo. O proprietário administra os acessos.

## Aplicativo móvel

O app Expo oferece acesso do funcionário, registro de ponto, calendário, consulta de obras, perfil e notificações. Também inclui recursos de tarefas e veículos, conforme o contexto do colaborador.

O app mantém preferências e alguns dados locais. Não há garantia de uma fila de sincronização offline para marcações de ponto.

## Estrutura

- `web/` — painel React, TypeScript e Vite.
- `mobile/` — aplicativo React Native e Expo.
- `supabase/` — esquema, migrações e scripts SQL.
- `api/` — funções HTTP para integrações.
- `tests/rbac/` — testes de autorização e isolamento.
- `docs/` — documentação complementar.

## Executar localmente

Instale as dependências em cada aplicação.

```bash
cd web
npm ci
npm run dev
```

Em outro terminal

```bash
cd mobile
npm ci
npm start
```

Configure `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` no ambiente web. No mobile, use `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. O código também aceita as variáveis equivalentes com sufixo `ANON_KEY`.

Para cadastro e login com Turnstile, configure `VITE_TURNSTILE_SITE_KEY` no cliente e `TURNSTILE_SECRET` no servidor. Convites por e-mail usam `RESEND_API_KEY`, `INVITATION_FROM` e `APP_ORIGIN` no servidor. Nunca publique chaves secretas no cliente.

## Banco e acesso

Use Supabase Postgres com as migrações de `supabase/migrations/`. Valide a sequência em ambiente isolado com backup antes de aplicar em produção. As políticas RLS e as funções do banco controlam o acesso por empresa e as permissões administrativas.

Consulte [gestão de usuários e permissões](docs/rbac.md) para detalhes de convites, migração e rollback.

## Verificação

```bash
npm --prefix web run build
npm --prefix mobile run typecheck
npm --prefix tests/rbac ci
npm --prefix tests/rbac test
```

Os testes RBAC usam PostgreSQL embarcado e um provedor de e-mail simulado. Autenticação, envio real de e-mail e armazenamento precisam de validação em homologação.
