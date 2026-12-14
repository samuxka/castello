-- Castello | SQL Editor do Supabase
-- Por padrão, mostra a contagem de empresas e contas sem apagar dados.
-- Após conferir o projeto e fazer backup, troque false por true em confirmar.
-- A limpeza é irreversível após o COMMIT.
-- Preserva os catálogos de permissões e módulos e a configuração de ativação
-- do acesso delegado para que novas empresas possam criar convites após a limpeza.
-- O Authentication perde contas, sessões, tokens e histórico de autenticação.
-- As configurações de provedores e os arquivos em Storage/Cloudinary ficam fora.

begin;
set local lock_timeout = '5s';

do $limpeza$
declare
  confirmar constant boolean := false;
  tabelas text;
begin
  if to_regclass('public.companies') is null
    or to_regclass('public.profiles') is null
    or to_regclass('auth.users') is null then
    raise exception 'Estrutura do Castello não encontrada neste banco.';
  end if;

  if not confirmar then
    raise notice 'Modo de conferência. Nenhum dado foi apagado.';
    return;
  end if;

  select string_agg(format('%I.%I', n.nspname, c.relname), ', ' order by n.nspname, c.relname)
    into tabelas
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where c.relkind in ('r', 'p')
      and not c.relispartition
      and (n.nspname, c.relname) not in (
        ('public', 'permissions'), ('private', 'module_catalog'), ('private', 'access_rollout')
      )
      and not exists (
        select 1 from pg_depend d
        where d.classid = 'pg_class'::regclass
          and d.objid = c.oid
          and d.deptype = 'e'
      )
      and (
        n.nspname in ('public', 'private')
        or (
          n.nspname = 'auth'
          and c.relname in (
            'users', 'identities', 'sessions', 'refresh_tokens', 'one_time_tokens',
            'mfa_factors', 'mfa_challenges', 'mfa_amr_claims',
            'mfa_recovery_code_sets', 'mfa_recovery_codes',
            'webauthn_challenges', 'webauthn_credentials',
            'oauth_authorizations', 'oauth_consents', 'oauth_client_states',
            'scim_users', 'flow_state', 'saml_relay_states', 'audit_log_entries'
          )
        )
      );

  -- Qualquer dependência externa à lista aborta toda a limpeza.
  execute 'truncate table ' || tabelas || ' continue identity restrict';
end
$limpeza$;

select
  (select count(*) from public.companies) as empresas_restantes,
  (select count(*) from auth.users) as contas_restantes;

commit;
