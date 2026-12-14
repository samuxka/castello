begin;

alter table public.company_notifications
  add column review_entry_id bigint references public.time_entries(id) on delete cascade,
  add constraint company_notifications_one_review_target check (review_task_id is null or review_entry_id is null);

create unique index company_notifications_review_entry_idx
  on public.company_notifications(review_entry_id) where review_entry_id is not null;

create function private.can_review_time_entry_notifications() returns boolean
language sql stable set search_path = '' as $$
  select private.has_permission('time_entries.read') and
    (private.has_permission('time_entries.approve') or private.has_permission('time_entries.reject'));
$$;

revoke all on function private.can_review_time_entry_notifications() from public, anon;
grant execute on function private.can_review_time_entry_notifications() to authenticated;

create policy time_entry_review_notification_read on public.company_notifications
  as restrictive for select to authenticated
  using (review_entry_id is null or (select private.can_review_time_entry_notifications()));

alter policy company_notifs_write_admin on public.company_notifications
  using (id = 'settings_' || company_id::text and title = '__CASTELLO_COMPANY_SETTINGS__'
         and review_task_id is null and review_entry_id is null and company_id = (select private.current_company_id())
         and (select private.is_company_admin()))
  with check (id = 'settings_' || company_id::text and title = '__CASTELLO_COMPANY_SETTINGS__'
              and review_task_id is null and review_entry_id is null and company_id = (select private.current_company_id())
              and (select private.is_company_admin()));

create function private.notify_time_entry_review() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'pendente' or starts_with(coalesce(new.notes, ''), '[JUSTIFICATIVA_FALTA]') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'pendente' then return new; end if;
  end if;

  insert into public.company_notifications(id, company_id, title, content, review_entry_id)
  select gen_random_uuid()::text, employee.company_id, 'Picagem a aguardar validação', employee.full_name, new.id
  from public.profiles employee
  where employee.id = new.employee_id and employee.company_id = new.company_id and employee.role = 'funcionario'
    and (auth.uid() is null or employee.company_id = private.current_company_id())
  on conflict (review_entry_id) where review_entry_id is not null do nothing;
  return new;
end $$;

revoke all on function private.notify_time_entry_review() from public, anon, authenticated;

create trigger notify_time_entry_review
  after insert or update of status on public.time_entries
  for each row execute function private.notify_time_entry_review();

insert into public.company_notifications(id, company_id, title, content, review_entry_id, created_at)
select gen_random_uuid()::text, entry.company_id, 'Picagem a aguardar validação', employee.full_name, entry.id,
  coalesce(entry.created_at, entry.recorded_at)
from public.time_entries entry
join public.profiles employee on employee.id = entry.employee_id and employee.company_id = entry.company_id
where employee.role = 'funcionario' and entry.status = 'pendente'
  and not starts_with(coalesce(entry.notes, ''), '[JUSTIFICATIVA_FALTA]')
on conflict (review_entry_id) where review_entry_id is not null do nothing;

create or replace function private.tenant_filter(m text) returns text
language sql immutable set search_path = ''
as $$
  select case m
  when 'vehicle_items' then 'exists(select from public.vehicles parent where parent.id=t.vehicle_id and parent.company_id=$1)'
  when 'documents' then 'exists(select from public.construction_sites parent where parent.id::text=t.site_id::text and parent.company_id=$1)'
  when 'diary' then 'exists(select from public.construction_sites parent where parent.id=t.site_id and parent.company_id=$1) and t.summary not like ''[SST_ACIDENTE]%'' and coalesce(t.notes,'''') not like ''%CASTELLO_ACCIDENT:%'''
  when 'employees' then 't.company_id=$1 and t.role=''funcionario'''
  when 'time_entries' then 't.company_id=$1 and not starts_with(coalesce(t.notes,''''), ''[JUSTIFICATIVA_FALTA]'')'
  when 'notifications' then 't.company_id=$1 and t.id not like ''settings_%'' and t.title not like ''__CASTELLO%''
    and (t.review_task_id is null or private.can_review_task_notifications())
    and (t.review_entry_id is null or private.can_review_time_entry_notifications())'
  else 't.company_id::text=$1::text' end
$$;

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
    case m.module
      when 'time_entries' then 't.recorded_at desc, t.id desc'
      when 'notifications' then 't.created_at desc, t.id'
      else 't.id'
    end)
  using private.current_company_id(),greatest(0,p_page)::bigint*100;
end $$;

create or replace function public.mark_notification_read(p_id text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (private.legacy_access() or private.has_permission('notifications.read'))
     and exists (
       select from public.company_notifications
       where id = p_id and company_id = private.current_company_id()
         and id not like 'settings_%' and title not like '__CASTELLO%'
         and (review_task_id is null or private.can_review_task_notifications())
         and (review_entry_id is null or private.can_review_time_entry_notifications())
     ) then
    insert into public.notification_reads(profile_id, notification_id)
      values (private.current_profile_id(), p_id) on conflict do nothing;
  else
    raise exception 'Sem acesso';
  end if;
end
$$;

create or replace function private.mark_all_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
declare
  viewer_id uuid := private.current_profile_id();
  viewer_company uuid := private.current_company_id();
  can_review boolean := private.can_review_task_notifications();
  can_review_entries boolean := private.can_review_time_entry_notifications();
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
    and (notice.review_entry_id is null or can_review_entries)
    and not exists (
      select from public.notification_reads receipt
      where receipt.profile_id = viewer_id and receipt.notification_id = notice.id
    )
  on conflict do nothing;
end $$;

create or replace function private.panel_notification_summary() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  viewer_id uuid := private.current_profile_id();
  viewer_company uuid := private.current_company_id();
  can_review boolean := private.can_review_task_notifications();
  can_review_entries boolean := private.can_review_time_entry_notifications();
  unread bigint := 0;
  pending bigint := 0;
  latest text;
begin
  if auth.uid() is null or viewer_id is null or viewer_company is null
     or not private.has_permission('notifications.read') then
    return jsonb_build_object('unread', 0, 'pendingTasks', 0, 'latest', null);
  end if;

  select count(*) filter (where receipt.notification_id is null), max(notice.created_at)::text
  into unread, latest
  from public.company_notifications notice
  left join public.notification_reads receipt
    on receipt.notification_id = notice.id and receipt.profile_id = viewer_id
  where notice.company_id = viewer_company
    and notice.id not like 'settings_%' and notice.title not like '__CASTELLO%'
    and (notice.review_task_id is null or can_review)
    and (notice.review_entry_id is null or can_review_entries);

  if can_review then
    select count(*) into pending
    from public.site_tasks task
    join public.construction_sites site on site.id = task.site_id
    where site.company_id = viewer_company
      and (task.company_id is null or task.company_id = site.company_id)
      and task.status = 'concluida_funcionario' and cardinality(task.completion_photos) > 0;
  end if;

  return jsonb_build_object('unread', unread, 'pendingTasks', pending, 'latest', latest);
end
$$;

notify pgrst, 'reload schema';

commit;
