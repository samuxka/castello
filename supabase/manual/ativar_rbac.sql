-- Castello RBAC: execute o arquivo inteiro uma unica vez no Supabase SQL Editor.
-- Gerado a partir das quatro migrations 20261202_0[1-4].

begin;

-- 20261202_01_company_access.sql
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

-- 20261202_02_delegated_operations.sql
create table private.module_catalog (
 module text primary key,label text not null,relation name not null unique,
 readable text[] not null,writable text[] not null,operations text[] not null
);
insert into private.module_catalog values
 ('employees','Funcionários','profiles',string_to_array('full_name email job_title phone admission_date',' '),string_to_array('full_name email job_title phone admission_date',' '),string_to_array('read export create update delete view_salary',' ')),
 ('sites','Obras','construction_sites',string_to_array('name address status start_date expected_end_date',' '),string_to_array('name address start_date expected_end_date',' '),string_to_array('read export create update view_costs',' ')),
 ('tasks','Tarefas','site_tasks',string_to_array('title site_id priority due_date status',' '),string_to_array('title site_id priority due_date',' '),string_to_array('read export create update delete approve reject',' ')),
 ('time_entries','Ponto','time_entries',string_to_array('employee_id site_id entry_type work_date recorded_at status',' '),string_to_array('employee_id site_id entry_type work_date recorded_at',' '),string_to_array('read export create update delete approve reject',' ')),
 ('absences','Ausências','absence_justifications',string_to_array('employee_name employee_id date status',' '),string_to_array('employee_id employee_name date reason',' '),string_to_array('read export approve reject view_medical',' ')),
 ('teams','Equipas','teams',string_to_array('name leader_name leader_id current_site_name',' '),string_to_array('name leader_name leader_id',' '),string_to_array('read export create update',' ')),
 ('sessions','Jornadas de equipa','site_work_sessions',string_to_array('team_name work_date leader_name workers_count hours_worked site_id',' '),string_to_array('team_name work_date leader_name workers_count hours_worked site_id',' '),string_to_array('read export create update',' ')),
 ('diary','Diário de obra','site_daily_logs',string_to_array('site_id summary log_date weather workers_count',' '),string_to_array('site_id summary log_date weather workers_count',' '),string_to_array('read export create update delete',' ')),
 ('documents','Documentos de obra','site_documents',string_to_array('name site_id doc_type uploaded_at status',' '),string_to_array('name site_id doc_type',' '),string_to_array('read export update',' ')),
 ('safety','Segurança e Saúde','site_accidents',string_to_array('title site_id accident_type severity accident_date status',' '),string_to_array('title severity accident_type',' '),string_to_array('read export update view_medical',' ')),
 ('measurements','Autos de medição','site_measurements',string_to_array('measurement_number site_id period_start period_end description measured_value status',' '),string_to_array('site_id period_start period_end description measured_value',' '),string_to_array('read export create update approve',' ')),
 ('finance','Financeiro','financial_transactions',string_to_array('title type category amount paid_amount due_date status',' '),string_to_array('title type category amount due_date',' '),string_to_array('read export create update register_payment',' ')),
 ('vehicles','Viaturas','vehicles',string_to_array('license_plate brand model current_km status',' '),string_to_array('license_plate brand model',' '),string_to_array('read export create update',' ')),
 ('vehicle_reports','Vistorias','vehicle_reports',string_to_array('vehicle_plate vehicle_id employee_name current_km report_type',' '),string_to_array('description',' '),string_to_array('read export update',' ')),
 ('vehicle_assignments','Escalas de viaturas','vehicle_weekly_assignments',string_to_array('vehicle_id date day_of_week driver_name',' '),string_to_array('vehicle_id date day_of_week driver_name',' '),string_to_array('read export create update delete',' ')),
 ('vehicle_items','Inventário das viaturas','vehicle_inventory_items',string_to_array('vehicle_id item_name category quantity condition',' '),string_to_array('condition',' '),string_to_array('read export update',' ')),
 ('maintenance','Manutenções','vehicle_maintenance_records',string_to_array('vehicle_id item_type title performed_at performed_km',' '),string_to_array('vehicle_id item_type title performed_at performed_km',' '),string_to_array('read export create update',' ')),
 ('inventory','Armazém','inventory_items',string_to_array('name category available_quantity total_quantity condition location',' '),string_to_array('name category condition location',' '),string_to_array('read export create update',' ')),
 ('movements','Movimentos de armazém','inventory_movements',string_to_array('item_name vehicle_plate quantity movement_type timestamp',' '),string_to_array('',' '),string_to_array('read export',' ')),
 ('calendar','Calendário','calendar_events',string_to_array('title event_date start_time end_time category',' '),string_to_array('title event_date start_time end_time category',' '),string_to_array('read export create update delete',' ')),
 ('notifications','Notificações','company_notifications',string_to_array('title content created_at',' '),string_to_array('title content',' '),string_to_array('read export create update delete',' '));
insert into public.permissions select module||'.'||op from private.module_catalog,unnest(operations) op;
insert into public.permissions values ('access.manage'),('subscription.manage');
-- These two capabilities are reserved even when a client submits their names directly.
alter table public.company_role_permissions add check(permission not in ('access.manage','subscription.manage'));

update private.module_catalog set operations=array_append(operations,'manage') where module='movements';
insert into public.permissions values('movements.manage');
create function public.move_vehicle_stock(p_item text,p_vehicle text,p_quantity integer,p_direction text) returns void
 language plpgsql security definer set search_path='' as $$
declare c uuid:=private.current_company_id(); stock public.inventory_items; van public.vehicles; cargo public.vehicle_inventory_items;
 delta integer; actor public.profiles;
begin
 if not private.has_permission('movements.manage') or not private.has_permission('movements.read') then raise exception 'Sem permissão'; end if;
 if p_direction not in ('carregar','devolver') or p_quantity is null or p_quantity<1 then raise exception 'Movimento inválido'; end if;
 select * into strict stock from public.inventory_items where id=p_item and company_id=c for update;
 select * into strict van from public.vehicles where id=p_vehicle and company_id=c for share;
 select * into cargo from public.vehicle_inventory_items where vehicle_id=p_vehicle and item_id=p_item for update;
 delta:=case when p_direction='carregar' then p_quantity else -p_quantity end;
 if stock.available_quantity<delta or coalesce(cargo.quantity,0)+delta<0 or stock.allocated_quantity+delta<0 then raise exception 'Saldo insuficiente'; end if;
 update public.inventory_items set available_quantity=available_quantity-delta,allocated_quantity=allocated_quantity+delta where id=stock.id;
 if cargo.id is null then insert into public.vehicle_inventory_items(id,vehicle_id,item_id,item_name,category,quantity,condition,serial_number)
 values(gen_random_uuid()::text,van.id,stock.id,stock.name,stock.category,delta,stock.condition,stock.serial_number);
 elsif cargo.quantity+delta=0 then delete from public.vehicle_inventory_items where id=cargo.id;
 else update public.vehicle_inventory_items set quantity=quantity+delta,updated_at=now() where id=cargo.id; end if;
 select * into strict actor from public.profiles where id=private.current_profile_id();
 insert into public.inventory_movements(id,company_id,vehicle_id,vehicle_plate,item_id,item_name,employee_id,employee_name,movement_type,quantity)
 values(gen_random_uuid()::text,c,van.id,van.license_plate,stock.id,stock.name,actor.id::text,actor.full_name,p_direction,p_quantity);
end $$;
revoke all on function public.move_vehicle_stock(text,text,integer,text) from public,anon;
grant execute on function public.move_vehicle_stock(text,text,integer,text) to authenticated;
create function public.access_modules() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('module',module,'label',label,'fields',readable,'editable',writable,
 'operations',operations) order by label),'[]'::jsonb) from private.module_catalog
 where private.has_permission(module||'.read') or private.is_company_owner()
$$;
create function private.tenant_filter(m text) returns text language sql immutable set search_path='' as $$
 select case m
 when 'vehicle_items' then 'exists(select from public.vehicles parent where parent.id=t.vehicle_id and parent.company_id=$1)'
 when 'documents' then 'exists(select from public.construction_sites parent where parent.id::text=t.site_id::text and parent.company_id=$1)'
 when 'diary' then 'exists(select from public.construction_sites parent where parent.id=t.site_id and parent.company_id=$1) and t.summary not like ''[SST_ACIDENTE]%'' and coalesce(t.notes,'''') not like ''%CASTELLO_ACCIDENT:%'''
 when 'employees' then 't.company_id=$1 and t.role=''funcionario'''
 when 'notifications' then 't.company_id=$1 and t.id not like ''settings_%'' and t.title not like ''__CASTELLO%'''
 else 't.company_id::text=$1::text' end
$$;
create function public.module_rows(p_module text,p_page integer default 0,p_export boolean default false) returns setof jsonb
 language plpgsql stable security definer set search_path='' as $$
declare m private.module_catalog; cols text[]; projection text;
begin
 if not private.has_permission(p_module||'.read') or (p_export and not private.has_permission(p_module||'.export')) then raise exception 'Sem permissão'; end if;
 select * into strict m from private.module_catalog where module=p_module;
 cols:=array_prepend('id',m.readable);
 if m.module='employees' and private.has_permission('employees.view_salary') then cols:=cols||array['hourly_rate','monthly_target_hours']; end if;
 if m.module='sites' and private.has_permission('sites.view_costs') then cols:=cols||array['cost_budget','budget','contracted_value']; end if;
 if m.module='absences' and private.has_permission('absences.view_medical') then cols:=cols||array['reason','photos']; end if;
 if m.module='safety' and private.has_permission('safety.view_medical') then cols:=cols||array['description','victim_name','photos']; end if;
 select string_agg(format('%L,t.%I',c,c),',') into projection from unnest(cols)c;
 return query execute format('select jsonb_build_object(%s) from public.%I t where %s order by t.id limit 100 offset $2',projection,m.relation,private.tenant_filter(m.module))
 using private.current_company_id(),greatest(0,p_page)::bigint*100;
end $$;

create function public.module_write(p_module text,p_action text,p_id text,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
declare m private.module_catalog; c uuid:=private.current_company_id(); payload jsonb:=p_data; col text; cols text; vals text;
 existing jsonb; ref_table text; ok boolean; payment numeric; total numeric; key_type text;
begin
 select * into strict m from private.module_catalog where module=p_module;
 if not(private.has_permission(p_module||'.read') and private.has_permission(p_module||'.'||p_action))
 or not p_action=any(m.operations) then raise exception 'Sem permissão'; end if;
 if p_action <> 'create' then
 execute format('select to_jsonb(t) from public.%I t where t.id::text=$2 and %s for update',m.relation,private.tenant_filter(p_module)) into existing using c,p_id;
 if existing is null then raise exception 'Registro indisponível'; end if;
 end if;
 if p_action='delete' then
   if p_module='employees' then
     perform set_config('castello.archive_employee','1',true);
     update public.profiles set is_active=false where id::text=p_id and company_id=c and role='funcionario';
     perform set_config('castello.archive_employee','0',true);
     return;
   end if;
   if p_module in ('time_entries','tasks') and existing->>'status'<>'pendente' then raise exception 'Registro já submetido'; end if;
   execute format('delete from public.%I where id::text=$1',m.relation) using p_id; return;
 end if;
 if p_action in ('approve','reject') then
   if p_module='tasks' and existing->>'status'='concluida_funcionario' then payload:=jsonb_build_object('status',case p_action when 'approve' then 'confirmada_chefe' else 'pendente' end);
   elsif p_module='time_entries' and existing->>'status'='pendente' then payload:=jsonb_build_object('validated_at',now(),'status',case p_action when 'approve' then 'aprovado' else 'rejeitado' end);
   elsif p_module='absences' and existing->>'status'='pendente' then payload:=jsonb_build_object('status',case p_action when 'approve' then 'aprovada' else 'rejeitada' end);
   elsif p_module='measurements' and existing->>'status'='submetida' and p_action='approve' then payload:=jsonb_build_object('status','aprovada','approved_value',existing->'measured_value','approval_date',current_date);
   else raise exception 'Transição indisponível'; end if;
 elsif p_action='register_payment' and p_module='finance' then
   payment:=round((p_data->>'amount')::numeric,2); total:=coalesce((existing->>'paid_amount')::numeric,0)+payment;
   if payment is null or payment<=0 or total>(existing->>'amount')::numeric or existing->>'status' in ('pago','cancelado') then raise exception 'Pagamento inválido'; end if;
   payload:=jsonb_build_object('paid_amount',total,'payment_date',current_date,'status',case when total=(existing->>'amount')::numeric then 'pago' else 'parcial' end,
   'installments',coalesce(existing->'installments','[]'::jsonb)||jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'amount',payment,'payment_date',current_date)));
 elsif p_action in ('create','update') then
   if jsonb_typeof(payload) is distinct from 'object' or payload='{}'::jsonb then raise exception 'Dados inválidos'; end if;
   if exists(select from jsonb_object_keys(payload) k where not k=any(m.writable)) then raise exception 'Campo não autorizado'; end if;
   if p_module='finance' and payload ? 'amount' and ((payload->>'amount')::numeric<=0 or payload->>'amount' is null) then raise exception 'Valor inválido'; end if;
   if p_module='employees' and p_action='update' and payload ? 'email' and existing->>'email' is distinct from payload->>'email' then raise exception 'Alteração de identidade reservada'; end if;
   if p_module in ('measurements','time_entries','tasks') and p_action='update' and existing->>'status' not in ('rascunho','pendente') then raise exception 'Registro já submetido'; end if;
   if p_module='finance' and (existing->>'status' <> 'pendente' or coalesce((existing->>'paid_amount')::numeric,0)>0) then raise exception 'Registro já liquidado'; end if;
   if p_module='notifications' and payload->>'title' like '__CASTELLO%' then raise exception 'Título reservado'; end if;
   foreach col in array array['employee_id','leader_id','site_id','vehicle_id'] loop
     if payload->>col is not null then
       ref_table:=case col when 'site_id' then 'construction_sites' when 'vehicle_id' then 'vehicles' else 'profiles' end;
       execute format('select exists(select from public.%I where id::text=$1 and company_id=$2)',ref_table) into ok using payload->>col,c;
       if not ok then raise exception 'Referência fora da empresa'; end if;
     end if;
   end loop;
   if p_action='create' then
     if p_module not in ('documents','diary','vehicle_items') then payload:=payload||jsonb_build_object('company_id',c); end if;
     if p_module='employees' then payload:=payload||jsonb_build_object('access_code',lpad((('x'||substr(replace(gen_random_uuid()::text,'-',''),1,7))::bit(28)::integer%1000000)::text,6,'0')); end if;
     select data_type into key_type from information_schema.columns where table_schema='public' and table_name=m.relation and column_name='id';
     if key_type='text' then payload:=payload||jsonb_build_object('id',gen_random_uuid()); end if;
   end if;
 else raise exception 'Operação inválida'; end if;
 select string_agg(format('%I',k),',' order by k), string_agg(format('r.%I',k),',' order by k) into cols,vals from jsonb_object_keys(payload) k;
 if p_action='create' then execute format('insert into public.%1$I (%2$s) select %3$s from jsonb_populate_record(null::public.%1$I,$1) r',m.relation,cols,vals) using payload;
 else execute format('update public.%1$I t set (%2$s)=(select %3$s from jsonb_populate_record(null::public.%1$I,$1) r) where t.id::text=$2',m.relation,cols,vals) using payload,p_id;
 end if;
end $$;

create function private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
declare b jsonb:=to_jsonb(old); a jsonb:=to_jsonb(new); r jsonb:=coalesce(a,b); c uuid:=nullif(r->>'company_id','')::uuid;
 allowed text[]:=array['status','access_status','role','department_id','role_id','permission','revoked_at','accepted_at',
 'quantity','is_active','amount','paid_amount','payment_date','validated_at','work_date','entry_type','available_quantity',
 'allocated_quantity','total_quantity','current_km','execution_status','progress','approval_date','approved_value','expires_at'];
begin
 if tg_table_name in ('company_roles','company_departments','construction_sites','companies') then allowed:=allowed||array['name']; end if;
 if tg_table_name='companies' then c:=(r->>'id')::uuid; end if;
 if c is null and r ? 'site_id' then select company_id into c from public.construction_sites where id::text=r->>'site_id'; end if;
 if c is null and r ? 'vehicle_id' then select company_id into c from public.vehicles where id=r->>'vehicle_id'; end if;
 if c is not null then
 insert into public.audit_logs(company_id,actor_id,module,action,record_id,before_data,after_data)
 values(c,private.current_profile_id(),tg_table_name,tg_op,coalesce(r->>'id',r->>'role_id'),
 (select jsonb_object_agg(key,value) from jsonb_each(b) where key=any(allowed)),
 (select jsonb_object_agg(key,value) from jsonb_each(a) where key=any(allowed)));
 end if;
 return null;
end $$;
do $$ declare t text; f regprocedure;
begin
 for t in select relation::text from private.module_catalog union select unnest(array['companies','company_roles','company_role_permissions','company_departments','company_invitations']) loop
 execute format('create trigger audit_change after insert or update or delete on public.%I for each row execute function private.audit_change()',t);
 end loop;
 foreach f in array array['public.access_modules()'::regprocedure,'public.module_rows(text,integer,boolean)'::regprocedure,'public.module_write(text,text,text,jsonb)'::regprocedure] loop
 execute format('revoke all on function %s from public,anon',f); execute format('grant execute on function %s to authenticated',f);
 end loop;
end $$;

-- 20261202_03_private_files_and_identity.sql
-- Unlike row policies, TRUNCATE privileges operate on the entire relation.
do $$ declare t text;
begin
 for t in select relation::text from private.module_catalog union select 'companies' loop
 execute format('revoke truncate,references,trigger on public.%I from public,anon,authenticated',t);
 end loop;
end $$;

create function private.protect_owner_identity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.owner_auth_id is not null and new.owner_auth_id is distinct from old.owner_auth_id then
 raise exception 'Proprietário protegido'; end if;
 if new.owner_auth_id is not null and auth.uid() is not null and not exists(select from auth.users
 where id=new.owner_auth_id and email_confirmed_at is not null and lower(trim(email))=lower(trim(new.owner_email))) then raise exception 'Identidade do proprietário inválida'; end if;
 if tg_op='INSERT' and exists(select from public.company_invitations i where i.email=lower(trim(new.owner_email))
   and i.revoked_at is null and i.accepted_at is null and i.expires_at>now()) then raise exception 'Aceite o convite para entrar'; end if;
 return new;
end $$;
create trigger protect_owner_identity before insert or update of owner_auth_id on public.companies
 for each row execute function private.protect_owner_identity();

create function private.guard_profile_identity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role is distinct from old.role then raise exception 'Tipo de perfil protegido'; end if;
 if new.email is distinct from old.email and not private.is_company_owner() then raise exception 'Identidade protegida'; end if;
 if old.role='administrativo' and (new.company_id,new.auth_user_id,new.role,new.email) is distinct from
 (old.company_id,old.auth_user_id,old.role,old.email) then raise exception 'Vínculo administrativo protegido'; end if;
 return new;
end $$;
create trigger guard_profile_identity before update on public.profiles for each row execute function private.guard_profile_identity();

revoke select on public.companies from public,anon,authenticated;
grant select(id,name,owner_auth_id,tax_id,owner_email,phone,logo_url,theme_color,theme_mode,created_at,industry,years_active,
 team_size,active_sites_count,primary_goal,terms_accepted,terms_accepted_at,privacy_accepted,privacy_accepted_at,
 onboarding_completed,onboarding_completed_at) on public.companies to authenticated;
create policy private_employee_profile on public.profiles as restrictive for select to authenticated
 using (private.is_company_owner() or id=private.current_profile_id());
create function public.employee_directory() returns table(id uuid,company_id uuid,full_name text,email text,role text,
 job_title text,phone text,avatar_url text,admission_date date,is_active boolean,created_at timestamptz)
 language sql stable security definer set search_path='' as $$
 select p.id,p.company_id,p.full_name,p.email,p.role,p.job_title,p.phone,p.avatar_url,p.admission_date,p.is_active,p.created_at
 from public.profiles p where p.company_id=private.current_company_id() and p.role='funcionario' and p.is_active
 and private.legacy_access() order by p.full_name
$$;
revoke all on function public.employee_directory() from public,anon;
grant execute on function public.employee_directory() to authenticated;
create or replace function public.claim_legacy_employee_by_email() returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); e text; p public.profiles;
begin
 select lower(trim(email)) into e from auth.users where id=u and email_confirmed_at is not null;
 if e is null then return null; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 if not exists(select from public.profiles where auth_user_id=u) then
 perform set_config('app.castello_internal_claim','1',true);
 update public.profiles set auth_user_id=u where lower(trim(email))=e and role='funcionario' and is_active
 and access_status='ativo' and auth_user_id is null;
 end if;
 select * into p from public.profiles where auth_user_id=u and role='funcionario' and is_active and access_status='ativo';
 if not found then return null; end if;
 return to_jsonb(p)-'access_code';
end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('castello-private','castello-private',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
 on conflict(id) do update set public=false;
create function private.private_file_allowed(path text,writing boolean) returns boolean language sql stable security definer set search_path='' as $$
 select split_part(path,'/',1)=private.current_company_id()::text and case split_part(path,'/',2)
 when 'medical' then (split_part(path,'/',3)=private.current_employee_id()::text or private.is_company_owner()
 or (not writing and private.has_permission('absences.view_medical') and private.has_permission('absences.read')))
 when 'receipts' then private.is_company_owner() or private.has_permission(case when writing then 'finance.register_payment' else 'finance.read' end)
 else false end
$$;
create policy castello_private_read on storage.objects for select to authenticated
 using(bucket_id='castello-private' and private.private_file_allowed(name,false));
create policy castello_private_insert on storage.objects for insert to authenticated
 with check(bucket_id='castello-private' and private.private_file_allowed(name,true));
create policy castello_private_read_boundary on storage.objects as restrictive for select to public
 using(bucket_id<>'castello-private' or private.private_file_allowed(name,false));
create policy castello_private_write_boundary on storage.objects as restrictive for insert to public
 with check(bucket_id<>'castello-private' or private.private_file_allowed(name,true));
create policy castello_private_no_update on storage.objects as restrictive for update to public
 using(bucket_id<>'castello-private') with check(bucket_id<>'castello-private');
create policy castello_private_no_delete on storage.objects as restrictive for delete to public using(bucket_id<>'castello-private');

CREATE OR REPLACE FUNCTION private.guard_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Impede que o PIN seja alterado depois de definido (exceto na reparação de 'supabase_auth_managed')
  IF OLD.access_code IS NOT NULL
     AND OLD.access_code <> ''
     AND OLD.access_code <> 'supabase_auth_managed'
     AND NEW.access_code IS DISTINCT FROM OLD.access_code
  THEN
    NEW.access_code := OLD.access_code;
  END IF;

  -- Permite vínculo inicial seguro feito pela RPC SECURITY DEFINER claim_legacy_employee_by_email()
  IF current_setting('app.castello_internal_claim', true) = '1'
     AND OLD.auth_user_id IS NULL
     AND NEW.auth_user_id = (SELECT auth.uid())
     AND NEW.role IS NOT DISTINCT FROM OLD.role
     AND NEW.hourly_rate IS NOT DISTINCT FROM OLD.hourly_rate
     AND NEW.monthly_target_hours IS NOT DISTINCT FROM OLD.monthly_target_hours
     AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id
     AND NEW.is_active IS NOT DISTINCT FROM OLD.is_active
  THEN
    RETURN NEW;
  END IF;

  IF current_setting('castello.archive_employee',true)='1' AND private.has_permission('employees.delete')
    AND OLD.role='funcionario' AND NEW.company_id=private.current_company_id() AND NOT NEW.is_active
    AND (to_jsonb(OLD)-'is_active')=(to_jsonb(NEW)-'is_active') THEN RETURN NEW; END IF;
  IF NOT (SELECT private.is_company_admin()) THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.hourly_rate IS DISTINCT FROM OLD.hourly_rate
       OR NEW.monthly_target_hours IS DISTINCT FROM OLD.monthly_target_hours
       OR NEW.company_id IS DISTINCT FROM OLD.company_id
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
    THEN
      RAISE EXCEPTION 'Permissão negada: apenas administradores podem alterar papel, taxa horária ou vínculo da empresa.'
        USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

create policy delegate_by_invitation on public.profiles as restrictive for insert to authenticated
 with check(role='funcionario' and auth_user_id is null and access_status='ativo' and role_id is null);
create policy protect_administrative_updates on public.profiles as restrictive for update to authenticated
 using(role='funcionario' or id=private.current_profile_id()) with check(role='funcionario' or id=private.current_profile_id());

create function public.save_personal_details(p_name text,p_phone text) returns void language plpgsql security definer set search_path='' as $$
begin
 if length(trim(p_name)) not between 1 and 200 or not private.is_active_member() then raise exception 'Perfil inválido'; end if;
 update public.profiles set full_name=trim(p_name),phone=nullif(trim(p_phone),'') where id=private.current_profile_id();
end $$;
revoke all on function public.save_personal_details(text,text) from public,anon;
grant execute on function public.save_personal_details(text,text) to authenticated;
-- Enforce tenant consistency for old text references as well as native UUIDs.
create function private.check_related_tenant() returns trigger language plpgsql security definer set search_path='' as $$
declare r jsonb:=to_jsonb(new); c text:=r->>'company_id'; counterpart text; ref record;
begin
 if tg_table_name='vehicle_inventory_items' then select company_id::text into c from public.vehicles where id=r->>'vehicle_id'; end if;
 for ref in select * from (values ('site_id','construction_sites'),('current_site_id','construction_sites'),
 ('assigned_site_id','construction_sites'),('allocated_site_id','construction_sites'),('vehicle_id','vehicles'),
 ('employee_id','profiles'),('driver_id','profiles'),('assigned_driver_id','profiles'),('manager_id','profiles'),
 ('assigned_employee_id','profiles'),('leader_id','profiles'),('team_id','teams'),('assigned_team_id','teams'),
 ('item_id','inventory_items'),('measurement_id','site_measurements')) as refs(col,rel)
 loop
 if nullif(r->>ref.col,'') is null then continue; end if;
 if tg_op='UPDATE' and r->>ref.col is not distinct from to_jsonb(old)->>ref.col and
   r->>'company_id' is not distinct from to_jsonb(old)->>'company_id' then continue; end if;
 execute format('select company_id::text from public.%I where id::text=$1',ref.rel) into counterpart using r->>ref.col;
 if counterpart is null or (c is not null and c<>counterpart) then raise exception 'Referência incompatível com a empresa'; end if;
 c:=coalesce(c,counterpart);
 end loop;
 return new;
end $$;
do $$ declare t text;
begin
 for t in select relation::text from private.module_catalog loop
 execute format('create trigger check_related_tenant before insert or update on public.%I for each row execute function private.check_related_tenant()',t);
 end loop;
end $$;

-- 20261202_04_finance_and_portal.sql
-- Deployed databases and the repository bootstrap use different transaction type labels.
alter table public.financial_transactions drop constraint if exists financial_transactions_type_check,
 add constraint financial_transactions_type_check check(type in ('income','expense','receita','despesa'));
alter table public.financial_transactions drop constraint if exists financial_transactions_status_check,
 add constraint financial_transactions_status_check check(status in ('pendente','pago','parcial','cancelado'));
-- Historical clients encoded the payment ledger inside the description. Reject malformed data before enabling writes.
do $$ declare r record; meta jsonb;
begin
 for r in select id,description from public.financial_transactions where description like '%<!--CASTELLO_FIN_META:%' loop
 meta:=substring(r.description from '<!--CASTELLO_FIN_META:(.*)-->')::jsonb;
 if meta is null then raise exception 'Metadados financeiros inválidos em %',r.id; end if;
 update public.financial_transactions set title=coalesce(nullif(meta->>'title',''),title),status=coalesce(meta->>'status',status),
 paid_amount=coalesce((meta->>'paid_amount')::numeric,paid_amount),installments=coalesce(meta->'installments',installments),
 receipt_url=coalesce(meta->>'receipt_url',receipt_url) where id=r.id;
 end loop;
end $$;

-- The public portal uses accident dates to compute days since the last incident.
alter function public.get_public_site_portal(text) rename to get_public_site_portal_internal;
alter function public.get_public_site_portal_internal(text) set schema private;
revoke all on function private.get_public_site_portal_internal(text) from public,anon,authenticated;
create function public.get_public_site_portal(p_share_code text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare portal jsonb:=private.get_public_site_portal_internal(p_share_code); logs jsonb; accidents jsonb;
begin
 if portal is null then return null; end if;
 select coalesce(jsonb_agg(d-'notes'),'[]'::jsonb) into logs from jsonb_array_elements(portal->'daily_logs') d
 where coalesce(d->>'notes','') not like '%CASTELLO_ACCIDENT:%' and coalesce(d->>'summary','') not like '[SST_ACIDENTE]%';
 select coalesce(jsonb_agg(jsonb_build_object('id',a->'id','accident_date',a->'accident_date')),'[]'::jsonb)
 into accidents from jsonb_array_elements(portal->'accidents') a;
 return portal||jsonb_build_object('site',(portal->'site')-array['cost_budget','additional_forecast_cost'],
 'daily_logs',logs,'accidents',accidents);
end $$;
revoke all on function public.get_public_site_portal(text) from public;
grant execute on function public.get_public_site_portal(text) to authenticated,anon;
update private.access_rollout set enabled=true where singleton;
notify pgrst,'reload schema';

commit;
