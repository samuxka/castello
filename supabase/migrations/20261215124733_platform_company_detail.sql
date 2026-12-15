begin;

create function private.platform_company_detail(p_company_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform private.require_verified_platform_session();

  select jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'owner_email', c.owner_email,
    'phone', c.phone,
    'tax_id', c.tax_id,
    'industry', c.industry,
    'created_at', c.created_at,
    'onboarding_completed', coalesce(c.onboarding_completed, false),
    'active_members', (select count(*) from public.profiles p
      where p.company_id = c.id and p.is_active and p.access_status = 'ativo')
  ) into result
  from public.companies c
  where c.id = p_company_id;

  if result is null then
    raise exception 'Empresa indisponível.' using errcode = 'PT404';
  end if;
  return result;
end $$;

create function public.platform_company_detail(p_company_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select private.platform_company_detail(p_company_id);
$$;

revoke all on function private.platform_company_detail(uuid), public.platform_company_detail(uuid) from public, anon;
grant execute on function private.platform_company_detail(uuid), public.platform_company_detail(uuid) to authenticated;

drop function public.platform_users(text, integer, integer);
drop function private.platform_users(text, integer, integer);

notify pgrst, 'reload schema';

commit;
