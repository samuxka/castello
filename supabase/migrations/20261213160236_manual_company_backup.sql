begin;

create function public.export_company_backup(p_company_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  accounts jsonb;
begin
  if auth.uid() is null or not private.is_company_owner()
    or p_company_id is null or p_company_id is distinct from private.current_company_id() then
    raise exception 'Somente o proprietário pode exportar o backup desta empresa.' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'profile_id', p.id,
    'login_email', coalesce(u.email, p.email),
    'email_confirmed', u.email_confirmed_at is not null,
    'role', p.role,
    'role_id', p.role_id,
    'department_id', p.department_id,
    'access_status', p.access_status,
    'is_active', p.is_active,
    'login_providers', coalesce((
      select jsonb_agg(distinct i.provider) from auth.identities i where i.user_id = u.id
    ), '[]'::jsonb)
  )), '[]'::jsonb) into accounts
  from public.profiles p
  left join auth.users u on u.id = p.auth_user_id
  where p.company_id = p_company_id;

  return private.collect_company_backup(p_company_id, statement_timestamp())
    || jsonb_build_object('account_access', accounts);
end;
$$;

revoke all on function public.export_company_backup(uuid) from public, anon, authenticated;
grant execute on function public.export_company_backup(uuid) to authenticated;
notify pgrst, 'reload schema';

commit;
