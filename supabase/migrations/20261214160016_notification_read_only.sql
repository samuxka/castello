begin;

update private.module_catalog
set operations = array['read'], writable = array[]::text[]
where module = 'notifications';

delete from public.company_role_permissions
where permission in ('notifications.create', 'notifications.update', 'notifications.delete', 'notifications.export');

delete from public.permissions
where code in ('notifications.create', 'notifications.update', 'notifications.delete', 'notifications.export');

alter policy legacy_members on public.company_notifications
  using (
    (select private.legacy_access()) or (
      (select private.has_permission('notifications.read'))
      and id not like 'settings_%' and title not like '__CASTELLO%'
    )
  );

-- Owners still store cloud settings here. Visible notices are written by system workflows.
alter policy company_notifs_write_admin on public.company_notifications
  using (id = 'settings_' || company_id::text and title = '__CASTELLO_COMPANY_SETTINGS__'
         and review_task_id is null and company_id = (select private.current_company_id())
         and (select private.is_company_admin()))
  with check (id = 'settings_' || company_id::text and title = '__CASTELLO_COMPANY_SETTINGS__'
              and review_task_id is null and company_id = (select private.current_company_id())
              and (select private.is_company_admin()));

create or replace function public.module_rows(p_module text, p_page integer default 0, p_export boolean default false)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare m private.module_catalog; cols text[]; projection text;
begin
  if not private.has_permission(p_module||'.read') then raise exception 'Sem permissão'; end if;
  select * into strict m from private.module_catalog where module=p_module;
  if p_export and not ('export'=any(m.operations) and private.has_permission(p_module||'.export')) then
    raise exception 'Sem permissão';
  end if;
  cols:=array_prepend('id',m.readable);
  if m.module='employees' and private.has_permission('employees.view_salary') then cols:=cols||array['hourly_rate','monthly_target_hours']; end if;
  if m.module='sites' and private.has_permission('sites.view_costs') then cols:=cols||array['cost_budget','budget','contracted_value']; end if;
  if m.module='absences' and private.has_permission('absences.view_medical') then cols:=cols||array['reason','photos']; end if;
  if m.module='safety' and private.has_permission('safety.view_medical') then cols:=cols||array['description','victim_name','photos']; end if;
  select string_agg(format('%L,t.%I',c,c),',') into projection from unnest(cols)c;
  return query execute format('select jsonb_build_object(%s) from public.%I t where %s order by %s limit 100 offset $2',projection,m.relation,private.tenant_filter(m.module),
    case when m.module='notifications' then 't.created_at desc, t.id' else 't.id' end)
  using private.current_company_id(),greatest(0,p_page)::bigint*100;
end $$;

create function private.mark_all_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
declare
  viewer_id uuid := private.current_profile_id();
  viewer_company uuid := private.current_company_id();
  can_review boolean := private.can_review_task_notifications();
begin
  if auth.uid() is null or viewer_id is null or viewer_company is null
     or not private.has_permission('notifications.read') then
    raise exception 'Sem acesso';
  end if;

  insert into public.notification_reads(profile_id, notification_id)
  select viewer_id, notice.id
  from public.company_notifications notice
  where notice.company_id = viewer_company
    and notice.id not like 'settings_%' and notice.title not like '__CASTELLO%'
    and (notice.review_task_id is null or can_review)
    and not exists (
      select from public.notification_reads receipt
      where receipt.profile_id = viewer_id and receipt.notification_id = notice.id
    )
  on conflict do nothing;
end $$;

create function public.mark_all_notifications_read() returns void
language sql set search_path = '' as $$
  select private.mark_all_notifications_read();
$$;

revoke all on function private.mark_all_notifications_read(), public.mark_all_notifications_read() from public, anon;
grant execute on function private.mark_all_notifications_read(), public.mark_all_notifications_read() to authenticated;

notify pgrst, 'reload schema';

commit;
