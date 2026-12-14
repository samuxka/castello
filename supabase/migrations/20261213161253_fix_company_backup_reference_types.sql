begin;

-- Production has text site_documents.site_id; fresh schemas can use uuid.
create or replace function private.collect_company_backup(p_company_id uuid, p_created_at timestamptz)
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
    ('site_documents', 'exists (select 1 from public.construction_sites s where s.id::text = lower(t.site_id::text) and s.company_id = $1)'),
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

commit;
