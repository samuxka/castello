create or replace function private.guard_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    -- Only the nested cleanup of the company being deleted may remove protected profiles.
    if pg_trigger_depth() > 1 and old.company_id::text = current_setting('castello.deleting_company', true)
      and exists (select from public.companies where id = old.company_id and owner_auth_id = auth.uid()) then
      return old;
    end if;
    if old.role in ('administrativo', 'patrao') then raise exception 'Preserve o histórico do membro'; end if;
    return old;
  end if;

  if old.role = 'patrao' and (new.role <> old.role or new.access_status <> 'ativo' or not new.is_active
    or new.company_id is distinct from old.company_id or new.auth_user_id is distinct from old.auth_user_id) then
    raise exception 'Vínculo do proprietário protegido';
  end if;

  if (new.role_id, new.department_id, new.access_status, new.role, new.company_id) is distinct from
     (old.role_id, old.department_id, old.access_status, old.role, old.company_id)
     and not private.is_company_owner() then
    -- A valid, newly consumed invitation is the only way a former member can restore their own access.
    if not coalesce((
      old.role = 'administrativo' and old.access_status = 'revogado' and old.access_removed_at is not null
      and old.auth_user_id = auth.uid()
      and new.role = old.role and new.company_id = old.company_id
      and new.auth_user_id = old.auth_user_id and new.email = old.email
      and new.access_status = 'ativo' and new.access_removed_at is null
      and exists (
        select from public.company_invitations i
        where i.id::text = current_setting('castello.accepted_invitation', true)
          and i.company_id = old.company_id and i.email = lower(trim(old.email))
          and i.created_at > old.access_removed_at
          and i.accepted_at = statement_timestamp() and i.revoked_at is null
          and i.role_id = new.role_id and i.department_id is not distinct from new.department_id
      )
    ), false) then
      raise exception 'Somente o proprietário pode alterar o acesso';
    end if;
  end if;
  return new;
end;
$$;

create function private.delete_company_dependencies()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.id::text is distinct from current_setting('castello.deleting_company', true)
    or auth.uid() is null or old.owner_auth_id is distinct from auth.uid() then
    return old;
  end if;

  -- Guard inherited references that could otherwise cascade into another company.
  if exists (
    select from public.time_entries t join public.profiles p on p.id = t.employee_id
    where p.company_id = old.id and t.company_id <> old.id
  ) or exists (
    select from public.construction_sites s
    where s.company_id = old.id and (
      exists (select from public.profiles p where to_jsonb(p)->>'site_id' = s.id::text and p.company_id <> old.id)
      or exists (select from public.time_entries t where t.site_id = s.id and t.company_id <> old.id)
      or exists (select from public.site_tasks t where t.site_id = s.id and t.company_id <> old.id)
      or exists (select from public.site_measurements m where m.site_id = s.id and m.company_id <> old.id)
      or exists (select from public.financial_transactions f where f.site_id::text = s.id::text and f.company_id <> old.id)
    )
  ) then raise exception 'A empresa tem registros vinculados a outra empresa. A exclusão foi cancelada.'; end if;

  delete from public.user_preferences where profile_id in (select id from public.profiles where company_id = old.id);
  delete from public.notification_reads where profile_id in (select id from public.profiles where company_id = old.id);
  delete from public.profiles where company_id = old.id;
  delete from public.company_invitations where company_id = old.id;
  delete from public.company_roles where company_id = old.id;
  delete from public.company_departments where company_id = old.id;
  delete from private.company_seat_limits where company_id = old.id;

  -- Legacy tables not fully covered by company foreign-key cascades.
  delete from public.financial_transactions where company_id = old.id
    or (company_id is null and site_id::text in (select id::text from public.construction_sites where company_id = old.id));
  delete from public.site_accidents where company_id = old.id::text
    or (company_id is null and site_id in (select id::text from public.construction_sites where company_id = old.id));
  delete from public.site_measurements where company_id = old.id;
  delete from public.vehicle_inventory_items where vehicle_id in (select id from public.vehicles where company_id = old.id);
  return old;
end;
$$;

revoke all on function private.delete_company_dependencies() from public, anon, authenticated;
create trigger delete_company_dependencies before delete on public.companies
for each row execute function private.delete_company_dependencies();

create function public.delete_company_account(p_company_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
begin
  if owner_id is null or not private.is_company_owner()
    or p_company_id is distinct from private.current_company_id() then
    raise exception 'Somente o proprietário pode excluir esta empresa.' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_company_id::text, 1));
  perform set_config('castello.deleting_company', p_company_id::text, true);
  delete from public.companies where id = p_company_id and owner_auth_id = owner_id;
  if not found then
    raise exception 'A empresa não está disponível para exclusão.' using errcode = '42501';
  end if;
  perform set_config('castello.deleting_company', '', true);

  -- Cascades and audit triggers finish before removing this company's audit records.
  delete from public.audit_logs where company_id = p_company_id;
  return true;
end;
$$;

revoke all on function public.delete_company_account(uuid) from public, anon;
grant execute on function public.delete_company_account(uuid) to authenticated;
notify pgrst, 'reload schema';
