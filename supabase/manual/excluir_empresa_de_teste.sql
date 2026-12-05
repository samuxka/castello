-- SQL Editor administrativo. Preencha os dois UUIDs antes da execução.
begin;
set local lock_timeout = '4s';

do $$
declare
  target_company uuid := '00000000-0000-0000-0000-000000000000';
  target_user uuid := '00000000-0000-0000-0000-000000000000';
  target_profile uuid;
  relation record;
  has_rows boolean;
  guard_original text;
  guard_scoped text;
  guard_anchor text := 'if tg_op=''DELETE'' then';
begin
  perform 1 from auth.users where id = target_user for update;
  if not found then raise exception 'Login não encontrado'; end if;

  perform 1 from public.companies where id = target_company and owner_auth_id = target_user for update;
  if not found then raise exception 'Empresa e proprietário não correspondem'; end if;

  select id into strict target_profile
    from public.profiles
    where company_id = target_company and auth_user_id = target_user and role = 'patrao'
    for update;

  if exists (select from public.profiles where company_id = target_company and id <> target_profile)
     or exists (select from public.profiles where auth_user_id = target_user and id <> target_profile)
     or exists (select from public.companies where owner_auth_id = target_user and id <> target_company) then
    raise exception 'Existem outros membros ou vínculos';
  end if;

  -- O catálogo e as tabelas legadas podem incluir vínculos sem chave estrangeira.
  for relation in
    select table_schema, table_name from information_schema.columns
    where column_name = 'company_id' and table_schema in ('public', 'private')
      and table_name not in ('profiles', 'company_notifications', 'audit_logs')
      and exists (select from information_schema.tables t
        where t.table_schema = columns.table_schema and t.table_name = columns.table_name
          and t.table_type = 'BASE TABLE')
    order by table_schema, table_name
  loop
    execute format('lock table %I.%I in share row exclusive mode', relation.table_schema, relation.table_name);
    execute format('select exists(select from %I.%I where company_id::text = $1)',
      relation.table_schema, relation.table_name) into has_rows using target_company::text;
    if has_rows then raise exception 'Existem registros em %.%', relation.table_schema, relation.table_name; end if;
  end loop;

  lock table public.company_notifications in share row exclusive mode;
  if exists (select from public.company_notifications where company_id = target_company
    and (id <> 'settings_' || target_company::text or title <> '__CASTELLO_COMPANY_SETTINGS__'))
  then raise exception 'Existem notificações da empresa'; end if;

  if exists (select from storage.objects where to_jsonb(objects)->>'owner_id' = target_user::text
    or to_jsonb(objects)->>'owner' = target_user::text
    or split_part(name, '/', 1) = target_company::text)
  then raise exception 'Existem arquivos vinculados no Supabase Storage'; end if;

  -- Permite apenas a cascata do perfil exato, dentro desta transação.
  -- Todas as outras validações do trigger continuam ativas.
  guard_original := pg_get_functiondef('private.guard_membership()'::regprocedure);
  if strpos(guard_original, guard_anchor) = 0 then raise exception 'Versão do trigger não reconhecida'; end if;
  guard_scoped := replace(guard_original, guard_anchor, guard_anchor || format(
    ' if old.id = %L::uuid and old.company_id = %L::uuid and old.auth_user_id = %L::uuid
      and not exists(select from public.companies where id=old.company_id) then return old; end if;',
    target_profile, target_company, target_user));
  execute guard_scoped;
  delete from public.user_preferences where profile_id = target_profile;
  delete from public.notification_reads where profile_id = target_profile;
  delete from public.companies where id = target_company;
  if exists (select from public.profiles where id = target_profile) then raise exception 'Perfil ainda vinculado'; end if;
  delete from auth.users where id = target_user;
  execute guard_original;
end $$;

commit;
