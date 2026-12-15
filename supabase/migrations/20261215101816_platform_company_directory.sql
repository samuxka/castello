begin;

create or replace function private.platform_companies(p_search text, p_page integer, p_page_size integer)
returns table (
  id uuid,
  name text,
  owner_email text,
  created_at timestamptz,
  onboarding_completed boolean,
  active_members bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  search_term text := lower(btrim(coalesce(p_search, '')));
  page_size integer := least(50, greatest(1, coalesce(p_page_size, 20)));
begin
  if auth.uid() is null or not exists (
    select from private.platform_administrators a where a.user_id = auth.uid()
  ) then
    raise exception 'Acesso reservado à administração da plataforma.' using errcode = '42501';
  end if;

  return query
  select c.id, c.name, c.owner_email, c.created_at, coalesce(c.onboarding_completed, false),
    (select count(*) from public.profiles p where p.company_id = c.id and p.is_active and p.access_status = 'ativo')
  from (
    select companies.id, companies.name, companies.owner_email, companies.created_at, companies.onboarding_completed
    from public.companies
    where search_term = ''
      or strpos(lower(companies.name), search_term) > 0
      or strpos(lower(companies.owner_email), search_term) > 0
    order by companies.created_at desc nulls last, companies.id
    limit (page_size + 1) offset greatest(0, coalesce(p_page, 0))::bigint * page_size
  ) c
  order by c.created_at desc nulls last, c.id;
end $$;

create or replace function public.platform_companies(p_search text default '', p_page integer default 0, p_page_size integer default 20)
returns table (
  id uuid,
  name text,
  owner_email text,
  created_at timestamptz,
  onboarding_completed boolean,
  active_members bigint
)
language sql stable set search_path = '' as $$
  select * from private.platform_companies(p_search, p_page, p_page_size);
$$;

revoke all on function private.platform_companies(text, integer, integer), public.platform_companies(text, integer, integer) from public, anon;
grant execute on function private.platform_companies(text, integer, integer), public.platform_companies(text, integer, integer) to authenticated;

notify pgrst, 'reload schema';

commit;
