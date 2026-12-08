create or replace function private.guard_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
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

create or replace function public.accept_invitation(p_token text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  i public.company_invitations;
  member public.profiles;
  u uuid := auth.uid();
begin
  if (select enabled from private.access_rollout for share) is distinct from true then
    raise exception 'Convites desativados';
  end if;
  if u is null then raise exception 'Autenticação obrigatória'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));

  select * into i from public.company_invitations
  where token_hash = sha256(convert_to(p_token, 'UTF8'))
    and revoked_at is null and accepted_at is null and expires_at > clock_timestamp();
  if not found or not exists (
    select from auth.users where id = u and lower(trim(email)) = i.email and email_confirmed_at is not null
  ) then raise exception 'Convite inválido para esta conta'; end if;

  perform pg_advisory_xact_lock(hashtextextended(i.company_id::text, 1));
  -- Lock the profile before the invitation, in the same order used when removing access.
  select * into member from public.profiles where auth_user_id = u for update;
  select * into i from public.company_invitations as pending
  where pending.id = i.id and pending.revoked_at is null and pending.accepted_at is null
    and pending.expires_at > clock_timestamp() for update;
  if not found then raise exception 'Convite inválido para esta conta'; end if;

  if exists (select from public.companies where owner_auth_id = u or lower(trim(owner_email)) = i.email)
    or exists (select from public.profiles where id is distinct from member.id and lower(trim(email)) = i.email)
    or (member.id is not null and not coalesce((
      member.company_id = i.company_id and member.role = 'administrativo'
      and member.access_status = 'revogado' and member.access_removed_at is not null
      and lower(trim(member.email)) = i.email and i.created_at > member.access_removed_at
    ), false)) then
    raise exception 'Conta já vinculada';
  end if;

  if (select count(*) from public.profiles where company_id = i.company_id and role = 'administrativo' and access_status = 'ativo')
    >= (select administrative_limit from private.company_seat_limits where company_id = i.company_id) then
    raise exception 'Limite de membros atingido';
  end if;

  update public.company_invitations set accepted_at = statement_timestamp() where id = i.id;
  if member.id is null then
    insert into public.profiles(company_id, auth_user_id, role, role_id, department_id, email, full_name, job_title)
    values (i.company_id, u, 'administrativo', i.role_id, i.department_id, i.email, i.full_name, 'Administrativo');
  else
    perform set_config('castello.accepted_invitation', i.id::text, true);
    update public.profiles
    set role_id = i.role_id, department_id = i.department_id, full_name = i.full_name,
        access_status = 'ativo', access_removed_at = null
    where id = member.id;
    perform set_config('castello.accepted_invitation', '', true);
  end if;
end;
$$;

notify pgrst, 'reload schema';
