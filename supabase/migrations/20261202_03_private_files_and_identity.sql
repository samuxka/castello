begin;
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
commit;
