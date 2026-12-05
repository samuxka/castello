begin;

alter table public.profiles
  add column if not exists access_removed_at timestamptz;

alter table public.profiles
  add constraint profiles_removed_access_is_revoked
  check (access_removed_at is null or (role = 'administrativo' and access_status = 'revogado'));

create function public.remove_company_member(p_profile_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  company uuid := private.current_company_id();
  actor uuid := private.current_profile_id();
  member public.profiles%rowtype;
  removed_at timestamptz := clock_timestamp();
begin
  if actor is null or company is null or not private.is_company_owner() then
    raise exception 'Acesso exclusivo do proprietário' using errcode = '42501';
  end if;

  select * into member from public.profiles
  where id = p_profile_id and company_id = company and role = 'administrativo'
  for update;
  if not found then
    raise exception 'Usuário administrativo indisponível' using errcode = '42501';
  end if;
  if member.access_removed_at is not null then return; end if;

  update public.profiles
  set access_status = 'revogado', access_removed_at = removed_at
  where id = member.id;

  update public.company_invitations
  set revoked_at = removed_at
  where company_id = company and email = lower(trim(member.email))
    and accepted_at is null and revoked_at is null;

  insert into public.audit_logs(company_id, actor_id, module, action, record_id, before_data, after_data)
  values (company, actor, 'profiles', 'DELETE', member.id::text,
    jsonb_build_object('access_status', member.access_status),
    jsonb_build_object('access_status', 'revogado', 'access_removed_at', removed_at));
end;
$$;

revoke all on function public.remove_company_member(uuid) from public, anon;
grant execute on function public.remove_company_member(uuid) to authenticated;

notify pgrst, 'reload schema';
commit;
