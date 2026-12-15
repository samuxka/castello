begin;

create function private.platform_users(p_search text, p_page integer, p_page_size integer)
returns table (
  id uuid,
  email text,
  created_at timestamptz,
  email_confirmed boolean,
  platform_administrator boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare
  search_term text := lower(btrim(coalesce(p_search, '')));
  page_size integer := least(50, greatest(1, coalesce(p_page_size, 20)));
begin
  perform private.require_verified_platform_session();

  return query
  select u.id, u.email::text, u.created_at, u.email_confirmed_at is not null,
    exists (select from private.platform_administrators a where a.user_id = u.id)
  from auth.users u
  where u.deleted_at is null and (search_term = '' or strpos(lower(u.email), search_term) > 0)
  order by u.created_at desc nulls last, u.id
  limit (page_size + 1) offset greatest(0, coalesce(p_page, 0))::bigint * page_size;
end $$;

create function public.platform_users(p_search text default '', p_page integer default 0, p_page_size integer default 20)
returns table (
  id uuid,
  email text,
  created_at timestamptz,
  email_confirmed boolean,
  platform_administrator boolean
)
language sql stable set search_path = '' as $$
  select * from private.platform_users(p_search, p_page, p_page_size);
$$;

revoke all on function private.platform_users(text, integer, integer), public.platform_users(text, integer, integer)
  from public, anon;
grant execute on function private.platform_users(text, integer, integer), public.platform_users(text, integer, integer)
  to authenticated;

notify pgrst, 'reload schema';

commit;
