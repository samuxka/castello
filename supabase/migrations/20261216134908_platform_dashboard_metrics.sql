begin;

-- Only Castello platform cash movements belong here; tenant transactions have their own ledger.
create table private.platform_cash_movements (
  id bigint generated always as identity primary key,
  movement_date date not null,
  amount_eur numeric(14, 2) not null check (amount_eur <> 0),
  description text not null check (btrim(description) <> '')
);
create index platform_cash_movements_date on private.platform_cash_movements(movement_date);

create table private.platform_company_plans (
  company_id uuid primary key references public.companies(id) on delete cascade,
  plan_name text not null check (btrim(plan_name) <> '')
);

alter table private.platform_cash_movements enable row level security;
alter table private.platform_company_plans enable row level security;
revoke all on private.platform_cash_movements, private.platform_company_plans from public, anon, authenticated;

create index platform_audit_activity_date on public.audit_logs(created_at, company_id) where actor_id is not null;

create function private.platform_dashboard_metrics()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'UTC')::date;
  result jsonb;
begin
  perform private.require_verified_platform_session();

  with days as (
    select today - offset_days as day from generate_series(0, 29) as offsets(offset_days)
  ), activity as (
    select distinct (a.created_at at time zone 'UTC')::date as day, a.company_id
    from public.audit_logs a
    join public.companies c on c.id = a.company_id
    where a.actor_id is not null
      and a.created_at >= ((today - 58)::timestamp at time zone 'UTC')
      and a.created_at <= now()
  ), cash as (
    select movement_date as day, sum(amount_eur) as net
    from private.platform_cash_movements
    where movement_date <= today
    group by movement_date
  ), daily as (
    select d.day, coalesce(cash.net, 0) as cash_flow,
      (select count(distinct a.company_id) from activity a where a.day between d.day - 29 and d.day) as active_companies
    from days d left join cash on cash.day = d.day
  )
  select jsonb_build_object(
    'cash_balance', (select sum(net) from cash),
    'has_cash_flow', exists (select 1 from cash where day >= today - 29),
    'active_companies', (select active_companies from daily where day = today),
    'daily', (select jsonb_agg(to_jsonb(daily) order by day) from daily)
  ) into result;
  return result;
end $$;

create function public.platform_dashboard_metrics()
returns jsonb language sql stable set search_path = '' as $$
  select private.platform_dashboard_metrics();
$$;

revoke all on function private.platform_dashboard_metrics(), public.platform_dashboard_metrics() from public, anon;
grant execute on function private.platform_dashboard_metrics(), public.platform_dashboard_metrics() to authenticated;

create or replace function private.platform_company_detail(p_company_id uuid)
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
    'onboarding_completed_at', c.onboarding_completed_at,
    'active_members', (select count(*) from public.profiles p
      where p.company_id = c.id and p.is_active and p.access_status = 'ativo'),
    'employee_count', (select count(*) from public.profiles p
      where p.company_id = c.id and p.role = 'funcionario'),
    'current_plan', pl.plan_name,
    'years_active', c.years_active,
    'team_size', c.team_size,
    'active_sites_count', c.active_sites_count,
    'primary_goal', c.primary_goal,
    'terms_accepted', c.terms_accepted,
    'privacy_accepted', c.privacy_accepted
  ) into result
  from public.companies c
  left join private.platform_company_plans pl on pl.company_id = c.id
  where c.id = p_company_id;

  if result is null then
    raise exception 'Empresa indisponível.' using errcode = 'PT404';
  end if;
  return result;
end $$;

notify pgrst, 'reload schema';
commit;
