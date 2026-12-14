begin;

create extension if not exists pg_cron;

create table public.company_backup_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  frequency text not null check (frequency in (
    'disabled', 'daily', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'semiannual', 'annual'
  )),
  next_run_at timestamptz,
  failed_at timestamptz
);

create index company_backups_due on public.company_backup_settings (next_run_at)
  where next_run_at is not null;

create table public.company_backup_snapshots (
  company_id uuid not null references public.companies(id) on delete cascade,
  created_at timestamptz not null,
  data jsonb not null,
  primary key (company_id, created_at)
);

alter table public.company_backup_settings enable row level security;
alter table public.company_backup_snapshots enable row level security;
revoke all on public.company_backup_settings, public.company_backup_snapshots from public, anon, authenticated;
grant select on public.company_backup_settings, public.company_backup_snapshots to authenticated;
grant insert (company_id, frequency), update (company_id, frequency) on public.company_backup_settings to authenticated;

create policy owner_backup_settings on public.company_backup_settings for all to authenticated
  using ((select private.is_company_owner()) and company_id = (select private.current_company_id()))
  with check ((select private.is_company_owner()) and company_id = (select private.current_company_id()));

create policy owner_backup_snapshots on public.company_backup_snapshots for select to authenticated
  using ((select private.is_company_owner()) and company_id = (select private.current_company_id()));

create function private.set_company_backup_schedule()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if old.frequency is not distinct from new.frequency then
      return new;
    end if;
  end if;
  new.next_run_at := case when new.frequency <> 'disabled' then now() end;
  new.failed_at := null;
  return new;
end;
$$;

revoke all on function private.set_company_backup_schedule() from public, anon, authenticated;
create trigger set_company_backup_schedule
  before insert or update of frequency on public.company_backup_settings
  for each row execute function private.set_company_backup_schedule();

-- This allowlist is limited to operational records. Files remain in their original storage.
create function private.collect_company_backup(p_company_id uuid, p_created_at timestamptz)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  source record;
  records jsonb;
  tables jsonb := '{}'::jsonb;
begin
  for source in select * from (values
    ('companies', 't.id = $1'),
    ('profiles', 't.company_id = $1'),
    ('company_roles', 't.company_id = $1'),
    ('company_role_permissions', 't.company_id = $1'),
    ('company_departments', 't.company_id = $1'),
    ('construction_sites', 't.company_id = $1'),
    ('site_tasks', 't.company_id = $1'),
    ('site_daily_logs', 'exists (select 1 from public.construction_sites s where s.id = t.site_id and s.company_id = $1)'),
    ('site_documents', 'exists (select 1 from public.construction_sites s where s.id = t.site_id and s.company_id = $1)'),
    ('site_work_sessions', 't.company_id = $1'),
    ('site_measurements', 't.company_id = $1'),
    ('site_accidents', 'exists (select 1 from public.construction_sites s where s.id::text = t.site_id::text and s.company_id = $1)'),
    ('teams', 't.company_id = $1'),
    ('time_entries', 't.company_id = $1'),
    ('absence_justifications', 't.company_id = $1'),
    ('financial_transactions', 't.company_id = $1'),
    ('inventory_items', 't.company_id = $1'),
    ('inventory_movements', 't.company_id = $1'),
    ('vehicles', 't.company_id = $1'),
    ('vehicle_reports', 't.company_id = $1'),
    ('vehicle_weekly_assignments', 't.company_id = $1'),
    ('vehicle_inventory_items', 'exists (select 1 from public.vehicles v where v.id::text = t.vehicle_id::text and v.company_id = $1)'),
    ('vehicle_maintenance_records', 't.company_id = $1'),
    ('calendar_events', 't.company_id = $1'),
    ('company_notifications', 't.company_id = $1')
  ) as sources(table_name, tenant_filter)
  loop
    if to_regclass(format('public.%I', source.table_name)) is null then
      continue;
    end if;
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t) - $2), ''[]''::jsonb) from public.%I t where %s',
      source.table_name, source.tenant_filter
    ) into records using p_company_id, array[
      'password_hash', 'owner_auth_id', 'auth_user_id', 'access_code', 'share_code'
    ]::text[];
    tables := tables || jsonb_build_object(source.table_name, records);
  end loop;

  return jsonb_build_object(
    'version', 1, 'company_id', p_company_id, 'created_at', p_created_at, 'tables', tables
  );
end;
$$;

create function private.run_company_backups()
returns void language plpgsql set search_path = '' set timezone = 'UTC' as $$
declare
  backup record;
  backup_time timestamptz;
begin
  for backup in
    select company_id, frequency
    from public.company_backup_settings
    where next_run_at <= now() and (failed_at is null or failed_at <= now() - interval '1 hour')
    order by next_run_at
    limit 10 for update skip locked
  loop
    begin
      backup_time := clock_timestamp();
      insert into public.company_backup_snapshots (company_id, created_at, data)
        values (backup.company_id, backup_time, private.collect_company_backup(backup.company_id, backup_time));
      update public.company_backup_settings
      set failed_at = null,
        next_run_at = backup_time + case backup.frequency
          when 'daily' then interval '1 day'
          when 'weekly' then interval '7 days'
          when 'fortnightly' then interval '15 days'
          when 'monthly' then interval '1 month'
          when 'quarterly' then interval '3 months'
          when 'semiannual' then interval '6 months'
          when 'annual' then interval '1 year'
        end
      where company_id = backup.company_id;

      delete from public.company_backup_snapshots
      where company_id = backup.company_id and created_at in (
        select created_at from public.company_backup_snapshots
        where company_id = backup.company_id order by created_at desc offset 3
      );
    exception when others then
      update public.company_backup_settings set failed_at = clock_timestamp()
      where company_id = backup.company_id;
      raise warning 'Company backup failed for % (SQLSTATE %)', backup.company_id, sqlstate;
    end;
  end loop;
end;
$$;

revoke all on function private.collect_company_backup(uuid, timestamptz), private.run_company_backups()
  from public, anon, authenticated;

select cron.schedule('castello-company-backups', '*/15 * * * *', 'select private.run_company_backups()');
notify pgrst, 'reload schema';

commit;
