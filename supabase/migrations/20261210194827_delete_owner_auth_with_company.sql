create or replace function public.delete_company_account(p_company_id uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner_user_id uuid := auth.uid();
  account_email text;
begin
  if owner_user_id is null or not private.is_company_owner()
    or p_company_id is distinct from private.current_company_id() then
    raise exception 'Somente o proprietário pode excluir esta empresa.' using errcode = '42501';
  end if;

  -- Match the lock order used when accepting an invitation.
  perform pg_advisory_xact_lock(hashtextextended(owner_user_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_company_id::text, 1));
  select lower(trim(email)) into account_email from auth.users where id = owner_user_id for update;
  if not found then
    raise exception 'A empresa não está disponível para exclusão.' using errcode = '42501';
  end if;

  perform set_config('castello.deleting_company', p_company_id::text, true);
  delete from public.companies where id = p_company_id and owner_auth_id = owner_user_id;
  if not found then
    raise exception 'A empresa não está disponível para exclusão.' using errcode = '42501';
  end if;
  perform set_config('castello.deleting_company', '', true);

  -- Cascades and audit triggers finish before removing this company's audit records.
  delete from public.audit_logs where company_id = p_company_id;

  -- Existing memberships, including legacy records awaiting account linking, keep their login.
  if not exists (
    select from public.companies c where c.owner_auth_id = owner_user_id
      or (c.owner_auth_id is null and lower(trim(c.owner_email)) = account_email)
  ) and not exists (
    select from public.profiles p where p.auth_user_id = owner_user_id
      or (p.auth_user_id is null and lower(trim(p.email)) = account_email)
  ) then
    if exists (
      select from storage.objects o where o.owner_id = owner_user_id::text or o.owner = owner_user_id
    ) then
      raise exception 'Remova ou transfira os arquivos do proprietário no Supabase Storage antes de excluir a conta.';
    end if;

    -- Auth identities and refreshable sessions follow their foreign keys.
    delete from auth.users where id = owner_user_id;
  end if;
  return true;
end;
$$;

revoke all on function public.delete_company_account(uuid) from public, anon;
grant execute on function public.delete_company_account(uuid) to authenticated;
