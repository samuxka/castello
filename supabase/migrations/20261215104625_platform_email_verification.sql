begin;

create table private.platform_email_verification_config (
  singleton boolean primary key default true check (singleton),
  key_hash bytea not null check (octet_length(key_hash) = 32)
);

create table private.platform_email_challenges (
  session_id uuid primary key references auth.sessions(id) on delete cascade,
  code_hash text,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  verified_at timestamptz
);

create table private.platform_email_delivery_limits (
  user_id uuid primary key references private.platform_administrators(user_id) on delete cascade,
  window_start timestamptz not null,
  sends integer not null,
  last_sent timestamptz not null
);

alter table private.platform_email_verification_config enable row level security;
alter table private.platform_email_challenges enable row level security;
alter table private.platform_email_delivery_limits enable row level security;
revoke all on private.platform_email_verification_config, private.platform_email_challenges,
  private.platform_email_delivery_limits from public, anon, authenticated;

create function private.platform_password_session() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from auth.sessions s
  join private.platform_administrators a on a.user_id = s.user_id
  join auth.users u on u.id = s.user_id
  where s.user_id = auth.uid() and s.id = nullif(auth.jwt()->>'session_id', '')::uuid
    and u.email_confirmed_at is not null and u.deleted_at is null
    and coalesce(auth.jwt()->'amr', '[]'::jsonb) @> '[{"method":"password"}]'::jsonb;
$$;

create function private.require_verified_platform_session() returns void
language plpgsql stable security definer set search_path = '' as $$
declare session_key uuid := private.platform_password_session();
begin
  if session_key is null then
    raise exception 'Acesso reservado à administração da plataforma.' using errcode = '42501';
  end if;
  if not exists (select from private.platform_email_challenges c
    where c.session_id = session_key and c.verified_at > now() - interval '8 hours') then
    raise exception 'Verificação por e-mail necessária.' using errcode = 'PT428';
  end if;
end $$;

create function private.platform_email_challenge(p_action text, p_server_key text, p_code_hash text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  session_key uuid := private.platform_password_session();
  rate private.platform_email_delivery_limits%rowtype;
  challenge private.platform_email_challenges%rowtype;
  current_time_at timestamptz := clock_timestamp();
  destination text;
begin
  if session_key is null or p_server_key is null or char_length(p_server_key) <> 64 or not exists (
    select from private.platform_email_verification_config
    where key_hash = sha256(convert_to(p_server_key, 'UTF8'))
  ) then
    raise exception 'Acesso reservado à administração da plataforma.' using errcode = '42501';
  end if;
  if p_action is null or p_action not in ('send', 'verify') or p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Pedido inválido.' using errcode = '22023';
  end if;

  -- Serialize issuance across sessions and verification against resend for this account.
  perform pg_advisory_xact_lock(hashtextextended('platform-email:' || auth.uid()::text, 0));
  select * into challenge from private.platform_email_challenges where session_id = session_key;
  if challenge.verified_at > current_time_at - interval '8 hours' then
    return jsonb_build_object('status', 'verified');
  end if;

  if p_action = 'verify' then
    if challenge.code_hash is null or challenge.expires_at <= current_time_at or challenge.attempts >= 5 then
      return jsonb_build_object('status', 'expired');
    end if;
    if challenge.code_hash <> p_code_hash then
      update private.platform_email_challenges set attempts = attempts + 1 where session_id = session_key;
      return jsonb_build_object('status', case when challenge.attempts = 4 then 'expired' else 'invalid' end);
    end if;
    update private.platform_email_challenges
      set code_hash = null, verified_at = current_time_at where session_id = session_key;
    return jsonb_build_object('status', 'verified');
  end if;

  select * into rate from private.platform_email_delivery_limits where user_id = auth.uid();
  if rate.last_sent > current_time_at - interval '60 seconds' or
    (rate.window_start > current_time_at - interval '15 minutes' and rate.sends >= 5) then
    return jsonb_build_object('status', 'limited');
  end if;

  select u.email into destination from auth.users u where u.id = auth.uid();
  insert into private.platform_email_delivery_limits(user_id, window_start, sends, last_sent)
  values (auth.uid(), current_time_at, 1, current_time_at)
  on conflict (user_id) do update set
    window_start = case when rate.window_start <= current_time_at - interval '15 minutes' then current_time_at else rate.window_start end,
    sends = case when rate.window_start <= current_time_at - interval '15 minutes' then 1 else rate.sends + 1 end,
    last_sent = current_time_at;

  insert into private.platform_email_challenges(session_id, code_hash, expires_at)
  values (session_key, p_code_hash, current_time_at + interval '10 minutes')
  on conflict (session_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at,
    attempts = 0, verified_at = null;
  return jsonb_build_object('status', 'send', 'email', destination);
end $$;

create function public.platform_email_challenge(p_action text, p_server_key text, p_code_hash text)
returns jsonb language sql set search_path = '' as $$
  select private.platform_email_challenge(p_action, p_server_key, p_code_hash);
$$;

revoke all on function private.platform_password_session(), private.require_verified_platform_session()
  from public, anon, authenticated;
revoke all on function private.platform_email_challenge(text, text, text), public.platform_email_challenge(text, text, text)
  from public, anon;
grant execute on function private.platform_email_challenge(text, text, text), public.platform_email_challenge(text, text, text)
  to authenticated;

create or replace function public.platform_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  result jsonb;
begin
  perform private.require_verified_platform_session();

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
  perform private.require_verified_platform_session();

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

notify pgrst, 'reload schema';

commit;
