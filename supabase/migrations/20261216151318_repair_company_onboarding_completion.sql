begin;

-- Only recover submissions corroborated by the company snapshot and its owner's metadata.
with snapshots as (
  select c.id, u.raw_user_meta_data as owner_meta,
    case when pg_input_is_valid(n.content, 'jsonb') then n.content::jsonb end as data
  from public.companies c
  join auth.users u on u.id = c.owner_auth_id
  join public.company_notifications n on n.company_id = c.id
    and n.id = 'settings_' || c.id::text
    and n.title = '__CASTELLO_COMPANY_SETTINGS__'
  where c.onboarding_completed is not true
    and u.raw_user_meta_data->>'company_id' = c.id::text
), matching as materialized (
  select id, data
  from snapshots
  where data @> '{"terms_accepted":true,"privacy_accepted":true,"onboarding_completed":true}'
    and owner_meta @> '{"terms_accepted":true,"privacy_accepted":true,"onboarding_completed":true}'
    and not exists (
      select from unnest(array['industry', 'years_active', 'team_size', 'active_sites_count', 'primary_goal']) as answers(key)
      where jsonb_typeof(data->key) is distinct from 'string'
        or nullif(btrim(data->>key), '') is null
        or data->key is distinct from owner_meta->key
    )
    and not exists (
      select from unnest(array['terms_accepted_at', 'privacy_accepted_at', 'onboarding_completed_at']) as dates(key)
      where pg_input_is_valid(data->>key, 'timestamptz') is not true
        or data->key is distinct from owner_meta->key
    )
)
update public.companies c
set industry = coalesce(nullif(btrim(c.industry), ''), m.data->>'industry'),
    years_active = coalesce(nullif(btrim(c.years_active), ''), m.data->>'years_active'),
    team_size = coalesce(nullif(btrim(c.team_size), ''), m.data->>'team_size'),
    active_sites_count = coalesce(nullif(btrim(c.active_sites_count), ''), m.data->>'active_sites_count'),
    primary_goal = coalesce(nullif(btrim(c.primary_goal), ''), m.data->>'primary_goal'),
    terms_accepted = true,
    terms_accepted_at = coalesce(c.terms_accepted_at, (m.data->>'terms_accepted_at')::timestamptz),
    privacy_accepted = true,
    privacy_accepted_at = coalesce(c.privacy_accepted_at, (m.data->>'privacy_accepted_at')::timestamptz),
    onboarding_completed = true,
    onboarding_completed_at = coalesce(c.onboarding_completed_at, (m.data->>'onboarding_completed_at')::timestamptz)
from matching m
where c.id = m.id and c.onboarding_completed is not true;

commit;
