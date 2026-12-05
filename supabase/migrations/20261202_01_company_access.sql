begin;

create table private.access_rollout(singleton boolean primary key default true check(singleton), enabled boolean not null default false);
insert into private.access_rollout default values;
create table private.company_seat_limits(company_id uuid primary key references public.companies, administrative_limit integer check(administrative_limit>=0));
create table public.permissions (code text primary key);
create table public.company_roles (
  id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies,
  name text not null check (trim(name) <> ''), unique(company_id,id), unique(company_id,name)
);
create table public.company_departments (like public.company_roles including all);
alter table public.company_departments add foreign key(company_id) references public.companies;
create table public.company_role_permissions (
  company_id uuid not null, role_id uuid not null, permission text not null references public.permissions,
  primary key(role_id,permission), foreign key(company_id,role_id) references public.company_roles(company_id,id) on delete cascade
);
alter table public.profiles drop constraint profiles_role_check,
  alter column access_code drop not null, alter column access_code drop default,
  add constraint profiles_role_check check(role in ('patrao','funcionario','administrativo')),
  add column role_id uuid, add column department_id uuid,
  add column access_status text not null default 'ativo' check(access_status in ('ativo','suspenso','revogado')),
  add foreign key(company_id,role_id) references public.company_roles(company_id,id),
  add foreign key(company_id,department_id) references public.company_departments(company_id,id) on delete set null(department_id),
  add constraint administrative_profile check (role <> 'administrativo' or
      (company_id is not null and role_id is not null and access_code is null)),
  add unique(company_id,id);
create unique index profiles_one_identity on public.profiles(auth_user_id) where auth_user_id is not null;
create unique index companies_one_owner_identity on public.companies(owner_auth_id) where owner_auth_id is not null;

do $$
begin
  if exists(select from public.companies c join public.profiles p on
    (p.auth_user_id=c.owner_auth_id or lower(trim(p.email))=lower(trim(c.owner_email)))
    where c.owner_auth_id is not null and (p.company_id is distinct from c.id or p.role <> 'patrao'
      or p.auth_user_id is distinct from c.owner_auth_id or not p.is_active)) then
    raise exception 'Reconciliar perfil e identidade do proprietário antes de migrar';
  end if;
end $$;

create function private.ensure_owner_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.owner_auth_id is not null then
    perform pg_advisory_xact_lock(hashtextextended(new.owner_auth_id::text,0));
    if exists(select from public.profiles where auth_user_id=new.owner_auth_id and
      (role <> 'patrao' or company_id is distinct from new.id or access_status <> 'ativo')) then
      raise exception 'Conta já vinculada';
    end if;
    insert into public.profiles(company_id,auth_user_id,role,email,full_name,job_title)
      select new.id,new.owner_auth_id,'patrao',new.owner_email,new.name,'Proprietário'
      where not exists(select from public.profiles where auth_user_id=new.owner_auth_id);
  end if;
  return new;
end $$;
create trigger ensure_owner_profile after insert or update of owner_auth_id on public.companies
  for each row execute function private.ensure_owner_profile();
update public.companies set owner_auth_id=owner_auth_id where owner_auth_id is not null;

create table public.company_invitations (
 id uuid primary key default gen_random_uuid(),company_id uuid not null references public.companies,
 email text not null,full_name text not null,role_id uuid,department_id uuid,
 token_hash bytea not null unique,expires_at timestamptz not null,created_at timestamptz not null default now(),
 accepted_at timestamptz,revoked_at timestamptz,
 foreign key(company_id,role_id) references public.company_roles(company_id,id) on delete set null(role_id),
 foreign key(company_id,department_id) references public.company_departments(company_id,id) on delete set null(department_id)
);
create unique index one_pending_invitation on public.company_invitations(company_id,email)
 where revoked_at is null and accepted_at is null;
create table public.audit_logs (
 id bigint generated always as identity primary key,company_id uuid not null,
 actor_id uuid, module text not null, action text not null, record_id text,
 before_data jsonb,after_data jsonb, created_at timestamptz not null default clock_timestamp()
);
create index audit_by_company on public.audit_logs(company_id,created_at desc);
create table public.user_preferences (
 profile_id uuid primary key references public.profiles,theme text not null default 'dark' check(theme in('light','dark')),
 notifications boolean not null default true, compact boolean not null default false
);
create table public.notification_reads (
 profile_id uuid not null references public.profiles,notification_id text not null references public.company_notifications on delete cascade,
 read_at timestamptz not null default now(),primary key(profile_id,notification_id)
);

create function private.current_profile_id() returns uuid language sql stable security definer set search_path='' as $$
 select id from public.profiles where auth_user_id=auth.uid() and access_status='ativo' and case when role='administrativo' then (select enabled from private.access_rollout) else is_active end
$$;
create or replace function private.current_company_id() returns uuid language sql stable security definer set search_path='' as $$
 select company_id from public.profiles where id=private.current_profile_id()
$$;
create function private.is_company_owner() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=private.current_profile_id() and role='patrao')
$$;
create or replace function private.is_company_admin() returns boolean language sql stable security definer set search_path='' as $$
 select private.is_company_owner()
$$;
create or replace function private.current_employee_id() returns uuid language sql stable security definer set search_path='' as $$
 select id from public.profiles where id=private.current_profile_id() and role='funcionario'
$$;
create function private.is_active_member() returns boolean language sql stable security definer set search_path='' as $$
 select private.current_profile_id() is not null
$$;
create function private.has_permission(p_permission text) returns boolean language sql stable security definer set search_path='' as $$
 select private.is_company_owner() or exists(select from public.profiles p join public.company_role_permissions rp
 on rp.company_id=p.company_id and rp.role_id=p.role_id where p.id=private.current_profile_id() and p.role='administrativo' and rp.permission=p_permission)
$$;

-- Legacy permissive policies apply exclusively to the existing owner/field workflows.
create function private.legacy_access() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=private.current_profile_id() and role in ('funcionario','patrao'))
$$;
do $$
declare t text;
begin
 foreach t in array array['companies','profiles','construction_sites','vehicles','vehicle_reports','vehicle_weekly_assignments',
 'vehicle_inventory_items','vehicle_maintenance_records','inventory_items','inventory_movements','site_tasks','site_documents',
 'site_work_sessions','site_daily_logs','site_accidents','teams','time_entries','absence_justifications','financial_transactions',
 'site_measurements','calendar_events','company_notifications'] loop
 if t='companies' then
   execute 'create policy legacy_reads on public.companies as restrictive for select to authenticated using(private.legacy_access())';
   execute 'create policy owner_updates on public.companies as restrictive for update to authenticated using(private.is_company_owner())';
 else
   execute format('create policy legacy_members on public.%I as restrictive for all to authenticated using(private.legacy_access()) with check(private.legacy_access())',t);
 end if;
 end loop;
 foreach t in array array['permissions','company_roles','company_role_permissions','company_departments','company_invitations','audit_logs','user_preferences','notification_reads'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 end loop;
end $$;
grant select on public.permissions,public.company_roles,public.company_departments,public.company_role_permissions,public.audit_logs to authenticated;
create policy catalog on public.permissions for select to authenticated using(private.is_company_owner());
create policy owner_roles on public.company_roles for select to authenticated using(company_id=private.current_company_id() and private.is_company_owner());
create policy owner_departments on public.company_departments for select to authenticated using(company_id=private.current_company_id() and private.is_company_owner());
create policy owner_grants on public.company_role_permissions for select to authenticated using(company_id=private.current_company_id() and private.is_company_owner());
create policy owner_audit on public.audit_logs for select to authenticated using(company_id=private.current_company_id() and private.is_company_owner());

grant select,insert,update on public.user_preferences to authenticated;
create policy personal_preferences on public.user_preferences to authenticated using(profile_id=private.current_profile_id()) with check(profile_id=private.current_profile_id());
grant select on public.notification_reads to authenticated;
create policy personal_reads on public.notification_reads for select to authenticated using(profile_id=private.current_profile_id());
create function public.mark_notification_read(p_id text) returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select from public.company_notifications where id=p_id and company_id=private.current_company_id()
   and title <> '__CASTELLO_COMPANY_SETTINGS__') and (private.legacy_access() or private.has_permission('notifications.read')) then
   insert into public.notification_reads(profile_id,notification_id) values(private.current_profile_id(),p_id) on conflict do nothing;
 else raise exception 'Sem acesso'; end if;
end $$;

-- Existing field-employee trigger continues to protect PIN, salary and legacy claims.
create function private.guard_membership() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
   if old.role in ('administrativo','patrao') then raise exception 'Preserve o histórico do membro'; end if;
   return old;
 end if;
 if old.role='patrao' and (new.role<>old.role or new.access_status<>'ativo' or not new.is_active or
   new.company_id is distinct from old.company_id or new.auth_user_id is distinct from old.auth_user_id) then
   raise exception 'Vínculo do proprietário protegido';
 end if;
 if (new.role_id,new.department_id,new.access_status,new.role,new.company_id) is distinct from
    (old.role_id,old.department_id,old.access_status,old.role,old.company_id) and not private.is_company_owner() then
    raise exception 'Somente o proprietário pode alterar o acesso';
 end if;
 return new;
end $$;
create trigger guard_membership before update or delete on public.profiles for each row execute function private.guard_membership();

create function public.member_context() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',p.id,'company_id',c.id,'company_name',c.name,'name',p.full_name,'email',p.email,
 'phone',p.phone,'role',p.role,'role_id',p.role_id,'role_name',r.name,'status',p.access_status,'active',private.is_active_member(),
 'permissions', coalesce((select jsonb_agg(permission order by permission) from public.company_role_permissions where role_id=p.role_id
 and private.is_active_member()),'[]'::jsonb))
 from public.profiles p join public.companies c on c.id=p.company_id left join public.company_roles r on r.id=p.role_id
 where p.auth_user_id=auth.uid()
$$;

create function public.manage_access(p_action text,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
declare c uuid:=private.current_company_id(); k uuid:=nullif(p_data->>'id','')::uuid; n text:=trim(p_data->>'name');
begin
 if not private.is_company_owner() then raise exception 'Acesso exclusivo do proprietário'; end if;
 case p_action
 when 'role.save' then
   if k is null then insert into public.company_roles(company_id,name) values(c,n) returning id into k;
   else update public.company_roles set name=n where company_id=c and id=k;
     if not found then raise exception 'Cargo inválido'; end if;
   end if;
   delete from public.company_role_permissions where role_id=k and company_id=c;
   insert into public.company_role_permissions select c,k,value from jsonb_array_elements_text(p_data->'permissions');
 when 'role.delete' then
   update public.company_invitations set revoked_at=now() where role_id=k and company_id=c and accepted_at is null and revoked_at is null;
   delete from public.company_roles where company_id=c and id=k;
 when 'department.save' then
   if k is null then insert into public.company_departments(company_id,name) values(c,n);
   else update public.company_departments set name=n where company_id=c and id=k; end if;
 when 'department.delete' then delete from public.company_departments where company_id=c and id=k;
 when 'invitation.revoke' then update public.company_invitations set revoked_at=now() where id=k and company_id=c and accepted_at is null;
 when 'member.save' then update public.profiles set full_name=n,phone=p_data->>'phone',role_id=(p_data->>'role_id')::uuid,
   department_id=nullif(p_data->>'department_id','')::uuid,access_status=p_data->>'status'
   where id=k and company_id=c and role='administrativo';
 else raise exception 'Operação inválida';
 end case;
end $$;

create function public.issue_invitation(p_email text,p_name text,p_role uuid,p_department uuid,p_hash text) returns uuid
 language plpgsql security definer set search_path='' as $$
declare c uuid:=private.current_company_id(); k uuid; e text:=lower(trim(p_email));
begin
 if not (select enabled from private.access_rollout for share) then raise exception 'Convites desativados'; end if;
 if not private.is_company_owner() or p_role is null or p_hash !~ '^[0-9a-f]{64}$' or trim(p_name)='' or e !~ '^[^@ ]+@[^@ ]+[.][^@ ]+$' then raise exception 'Convite inválido'; end if;
 perform pg_advisory_xact_lock(hashtextextended(c::text||e,0));
 update public.company_invitations set revoked_at=now() where company_id=c and email=e and accepted_at is null and revoked_at is null;
 insert into public.company_invitations(company_id,email,full_name,role_id,department_id,token_hash,expires_at)
 values(c,e,trim(p_name),p_role,p_department,decode(p_hash,'hex'),now()+interval '72 hours') returning id into k;
 return k;
end $$;
create function public.accept_invitation(p_token text) returns void language plpgsql security definer set search_path='' as $$
declare i public.company_invitations; u uuid:=auth.uid();
begin
 if not (select enabled from private.access_rollout for share) then raise exception 'Convites desativados'; end if;
 if u is null then raise exception 'Autenticação obrigatória'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 select * into i from public.company_invitations where token_hash=sha256(convert_to(p_token,'UTF8'))
 and revoked_at is null and accepted_at is null and expires_at>clock_timestamp() for update;
 if not found or not exists(select from auth.users where id=u and lower(trim(email))=i.email and email_confirmed_at is not null) then
 raise exception 'Convite inválido para esta conta'; end if;
 if exists(select from public.profiles where auth_user_id=u or lower(trim(email))=i.email)
 or exists(select from public.companies where owner_auth_id=u or lower(trim(owner_email))=i.email) then raise exception 'Conta já vinculada'; end if;
 perform pg_advisory_xact_lock(hashtextextended(i.company_id::text,1));
 if (select count(*) from public.profiles where company_id=i.company_id and role='administrativo' and access_status='ativo')
 >= (select administrative_limit from private.company_seat_limits where company_id=i.company_id) then raise exception 'Limite de membros atingido'; end if;
 insert into public.profiles(company_id,auth_user_id,role,role_id,department_id,email,full_name,job_title)
 values(i.company_id,u,'administrativo',i.role_id,i.department_id,i.email,i.full_name,'Administrativo');
 update public.company_invitations set accepted_at=clock_timestamp() where id=i.id;
end $$;

grant select(id,company_id,email,full_name,role_id,department_id,created_at,expires_at,accepted_at,revoked_at) on public.company_invitations to authenticated;
create policy owner_invitations on public.company_invitations for select to authenticated using(private.is_company_owner() and company_id=private.current_company_id());

-- Credentials and membership come only from verified Auth identities.
alter function public.complete_company_signup(text,text,text,text) rename to complete_company_signup_legacy;
revoke all on function public.complete_company_signup_legacy(text,text,text,text) from public,anon,authenticated;
create function public.complete_company_signup(p_email text,p_name text,p_phone text default null,p_tax_id text default null)
 returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from auth.users where id=auth.uid() and email_confirmed_at is not null and lower(trim(email))=lower(trim(p_email))) then raise exception 'Confirme o e-mail'; end if;
 if exists(select from public.profiles where auth_user_id=auth.uid() and role<>'patrao') then raise exception 'Conta já vinculada'; end if;
 return public.complete_company_signup_legacy(p_email,p_name,p_phone,p_tax_id);
end $$;
do $$ declare f regprocedure;
begin
 foreach f in array array['public.member_context()'::regprocedure,'public.mark_notification_read(text)'::regprocedure,
 'public.complete_company_signup(text,text,text,text)'::regprocedure,'public.manage_access(text,jsonb)'::regprocedure,
 'public.issue_invitation(text,text,uuid,uuid,text)'::regprocedure,'public.accept_invitation(text)'::regprocedure] loop
 execute format('revoke all on function %s from public,anon',f); execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;
commit;
