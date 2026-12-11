alter table public.companies alter column theme_mode set default 'light';
alter table public.user_preferences alter column theme set default 'light';

create table private.platform_administrators (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table private.platform_administrators enable row level security;
revoke all on table private.platform_administrators from public, anon, authenticated;

create function public.platform_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  if auth.uid() is null or not exists (
    select from private.platform_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Acesso reservado à administração da plataforma.' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'companies', count(*),
    'onboarded_companies', count(*) filter (where c.onboarding_completed),
    'active_members', (
      select count(*) from public.profiles p where p.is_active and p.access_status = 'ativo'
    ),
    'accounts', (
      select count(*) from auth.users u where u.deleted_at is null
    )
  ) into result from public.companies c;
  return result;
end;
$$;

revoke all on function public.platform_overview() from public, anon, authenticated;
grant execute on function public.platform_overview() to authenticated;
notify pgrst, 'reload schema';
