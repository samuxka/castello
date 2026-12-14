begin;

create or replace function private.delegated_internal_marker(module text) returns text
language sql immutable set search_path=''
as $$
  select case module
    when 'calendar' then '<!--CASTELLO_META:'
    when 'finance' then '<!--CASTELLO_FIN_META:'
    when 'tasks' then '<!--CASTELLO_TASK_META:'
    when 'sessions' then '<!--CASTELLO_SESS_META:'
    when 'teams' then '<!--CASTELLO_TEAM_META:'
    when 'diary' then '<!--CASTELLO_ACCIDENT:'
  end
$$;

create or replace function private.delegated_calendar_fields() returns text[]
language sql immutable set search_path=''
as $$
  select array['end_date','all_day','event_subtype','assigned_team_id','supplier_name','priority','status','recurrence','reminder_minutes']
$$;

create or replace function private.delegated_calendar_metadata(description text) returns jsonb
language plpgsql immutable set search_path=''
as $$
declare metadata jsonb;
begin
  metadata:=substring(description from '<!--CASTELLO_META:(.*?)-->')::jsonb;
  return case when jsonb_typeof(metadata)='object' then metadata else '{}' end;
exception when invalid_text_representation then
  return '{}';
end
$$;

-- Keep the existing directory projections. A single-record request can return additional permitted fields.
create or replace function private.delegated_edit_fields(m private.module_catalog, action text) returns text[]
language sql stable set search_path = ''
as $$
  select coalesce(array_agg(field order by first_position),'{}')
    || case when m.module='calendar' then private.delegated_calendar_fields() else '{}' end
  from (
    select field,min(ord) as first_position
    from unnest(m.writable || regexp_split_to_array(case m.module
      when 'employees' then 'avatar_url'
        || case when action='create' or private.has_permission('employees.delete') then ' is_active' else '' end
        || case when private.has_permission('employees.view_salary') then ' hourly_rate monthly_target_hours' else '' end
        || case when action='create' then ' access_code' else '' end
      when 'sites' then 'status expected_end_date manager_id manager_name client_name client_phone'
        || case when private.has_permission('sites.view_costs') then ' budget cost_budget contracted_value additional_forecast_cost' else '' end
      when 'tasks' then 'description assigned_to_id assigned_team_id start_date planned_hours service_quantity service_unit observations'
      when 'time_entries' then 'recorded_at notes'
      when 'teams' then 'notes leader_phone specialties member_ids'
      when 'sessions' then 'team_id leader_id description'
      when 'diary' then 'notes'
      when 'measurements' then 'kind retention_pct notes'
      when 'finance' then 'description subcategory entity_name entity_type invoice_number notes'
      when 'vehicles' then 'status vehicle_type fuel_type current_km assigned_driver_id assigned_site_id next_inspection_date
        next_maintenance_km insurance_expiry_date photo_url notes last_oil_change_date last_oil_change_km
        next_oil_change_km last_tire_change_date last_tire_change_km next_tire_change_km last_brakes_check_date next_brakes_check_km'
      when 'vehicle_reports' then 'report_type current_km'
      when 'vehicle_assignments' then 'driver_phone'
      when 'maintenance' then 'item_type description next_due_date next_due_km cost service_provider'
      when 'inventory' then 'serial_number total_quantity unit_price supplier photo_url notes'
      when 'calendar' then 'description start_time end_time site_id assigned_employee_id location is_completed'
      when 'notifications' then 'priority'
      else '' end, '[[:space:]]+')) with ordinality as fields(field,ord)
    join pg_attribute a on a.attrelid=format('public.%I',m.relation)::regclass and a.attname=field
      and a.attnum>0 and not a.attisdropped
    where not (action='update' and m.module='employees' and field='access_code')
    group by field
  ) available
$$;

create or replace function public.access_modules() returns jsonb
language sql stable security definer set search_path=''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'module',m.module,'label',m.label,'fields',m.readable,'operations',m.operations,
    'editable',private.delegated_edit_fields(m,'update'),
    'creatable',private.delegated_edit_fields(m,'create'),
    'required',(select coalesce(jsonb_agg(a.attname),'[]'::jsonb) from pg_attribute a
      where a.attrelid=format('public.%I',m.relation)::regclass and a.attnum>0 and not a.attisdropped
        and a.attnotnull and not a.atthasdef and a.attidentity=''
        and a.attname=any(private.delegated_edit_fields(m,'create'))
        and not (m.module='finance' and a.attname='description'))
        || case when m.module='finance' then '["title","amount"]'::jsonb else '[]'::jsonb end
    ) order by m.label),'[]'::jsonb)
  from private.module_catalog m
  where private.has_permission(m.module||'.read')
$$;

create or replace function public.module_record(p_module text,p_id text) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare m private.module_catalog; record_data jsonb; allowed text[];
        marker text:=private.delegated_internal_marker(p_module);
        text_col text:=case when p_module in ('teams','diary') then 'notes' else 'description' end;
begin
  if not private.has_permission(p_module||'.read') then raise exception 'Sem permissão'; end if;
  select * into strict m from private.module_catalog where module=p_module;
  execute format('select to_jsonb(t) from public.%I t where t.id::text=$2 and %s',m.relation,private.tenant_filter(p_module))
    into record_data using private.current_company_id(),p_id;
  if record_data is null then raise exception 'Registro indisponível'; end if;
  if p_module='calendar' then
    record_data:=coalesce((select jsonb_object_agg(key,value)
      from jsonb_each(private.delegated_calendar_metadata(record_data->>'description'))
      where key=any(private.delegated_calendar_fields())),'{}')||record_data;
  end if;
  if marker is not null and position(marker in coalesce(record_data->>text_col,''))>0 then
    record_data:=jsonb_set(record_data,array[text_col],to_jsonb(rtrim(split_part(record_data->>text_col,marker,1))));
  end if;
  allowed:=array['id']||m.readable||private.delegated_edit_fields(m,'update');
  allowed:=allowed||case m.module
    when 'employees' then array['company_id','created_at','is_active']
    when 'time_entries' then array['created_at','validation_notes','validated_at']
    when 'tasks' then array['start_date','execution_status','progress','completed_by_name','completed_at','confirmed_by_name','confirmed_at','completion_photos','before_photos']
    when 'inventory' then array['allocated_quantity','allocated_site_name']
    when 'sites' then array['manager_name']
    when 'finance' then array['payment_date','payment_method','installments','receipt_url']
    when 'measurements' then array['approval_date','invoiced_value','received_value','retention_value','attachments']
    when 'documents' then array['file_url','file_size']
    when 'vehicle_reports' then array['photos']
    when 'movements' then array['notes']
    when 'absences' then case when private.has_permission('absences.view_medical') then array['reason','photos'] else '{}' end
    when 'safety' then case when private.has_permission('safety.view_medical') then array['description','victim_name','victim_role','photos','first_aid_provided','hospital_referral'] else '{}' end
    else '{}' end;
  return coalesce((select jsonb_object_agg(key,value) from jsonb_each(record_data) where key=any(allowed)),'{}')
    || case when p_module='employees' then jsonb_build_object('login_linked',record_data->>'auth_user_id' is not null) else '{}' end;
end
$$;

create or replace function public.delegated_employee_activity(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path=''
as $$
declare c uuid:=private.current_company_id(); entries jsonb:='[]'; absences jsonb:='[]';
begin
  if not private.has_permission('employees.read') or not exists(
    select from public.profiles where id=p_id and company_id=c and role='funcionario'
  ) then raise exception 'Registro indisponível'; end if;
  if private.has_permission('time_entries.read') then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'employee_id',employee_id,'site_id',site_id,
      'entry_type',entry_type,'recorded_at',recorded_at,'work_date',work_date,'status',status,'notes',notes)
      order by recorded_at desc),'[]') into entries
    from public.time_entries where employee_id::text=p_id::text and company_id=c;
  end if;
  if private.has_permission('absences.read') then
    select coalesce(jsonb_agg(jsonb_build_object('id',id,'employee_id',employee_id,'date',date,'status',status)
      || case when private.has_permission('absences.view_medical') then jsonb_build_object('reason',reason,'photos',photos) else '{}' end
      order by date desc),'[]') into absences
    from public.absence_justifications where employee_id::text=p_id::text and company_id=c;
  end if;
  return jsonb_build_object('entries',entries,'absences',absences);
end
$$;

revoke all on function private.delegated_edit_fields(private.module_catalog,text) from public,anon,authenticated;
revoke all on function private.delegated_internal_marker(text) from public,anon,authenticated;
revoke all on function private.delegated_calendar_fields(),private.delegated_calendar_metadata(text) from public,anon,authenticated;
revoke all on function public.module_record(text,text),public.delegated_employee_activity(uuid) from public,anon;
grant execute on function public.module_record(text,text),public.delegated_employee_activity(uuid) to authenticated;

create or replace function private.guard_profile_identity() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role is distinct from old.role then raise exception 'Tipo de perfil protegido'; end if;
 if new.email is distinct from old.email and not private.is_company_owner()
 and not (current_setting('castello.edit_employee',true) is not distinct from '1' and old.role='funcionario'
          and old.auth_user_id is null and old.company_id=private.current_company_id() and private.has_permission('employees.update'))
 then raise exception 'Identidade protegida'; end if;
 if old.role='administrativo' and (new.company_id,new.auth_user_id,new.role,new.email) is distinct from
 (old.company_id,old.auth_user_id,old.role,old.email) then raise exception 'Vínculo administrativo protegido'; end if;
 return new;
end $$;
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
  IF current_setting('castello.edit_employee',true)='1' AND OLD.role='funcionario'
    AND OLD.company_id=private.current_company_id() AND private.has_permission('employees.update')
    AND (to_jsonb(OLD)-array['full_name','email','job_title','phone','avatar_url','admission_date','is_active','hourly_rate','monthly_target_hours'])=(to_jsonb(NEW)-array['full_name','email','job_title','phone','avatar_url','admission_date','is_active','hourly_rate','monthly_target_hours'])
    AND (NEW.is_active IS NOT DISTINCT FROM OLD.is_active OR private.has_permission('employees.delete'))
    AND ((NEW.hourly_rate,NEW.monthly_target_hours) IS NOT DISTINCT FROM (OLD.hourly_rate,OLD.monthly_target_hours)
         OR private.has_permission('employees.view_salary')) THEN RETURN NEW; END IF;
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

create or replace function public.module_write(p_module text,p_action text,p_id text,p_data jsonb) returns void language plpgsql security definer set search_path='' as $$
declare m private.module_catalog; c uuid:=private.current_company_id(); payload jsonb:=p_data; col text; cols text; vals text;
 existing jsonb; ref_table text; reference_name text; name_col text;
         payment numeric; total numeric; key_type text; marker_pos integer; calendar_meta jsonb; virtual_fields text[];
         marker text:=private.delegated_internal_marker(p_module);
         text_col text:=case when p_module in ('teams','diary') then 'notes' else 'description' end;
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
   if exists(select from jsonb_object_keys(payload) k where not k=any(private.delegated_edit_fields(m,p_action))) then raise exception 'Campo não autorizado'; end if;
   if p_module='finance' and payload ? 'amount' and ((payload->>'amount')::numeric<=0 or payload->>'amount' is null) then raise exception 'Valor inválido'; end if;
   if p_module='employees' and p_action='update' and existing->>'auth_user_id' is not null
      and payload ? 'email' and lower(trim(payload->>'email')) is distinct from existing->>'email' then raise exception 'Alteração de identidade reservada'; end if;
   if p_module in ('measurements','time_entries','tasks') and p_action='update' and existing->>'status' not in ('rascunho','pendente') then raise exception 'Registro já submetido'; end if;
   if p_module='finance' and (existing->>'status' <> 'pendente' or coalesce((existing->>'paid_amount')::numeric,0)>0) then raise exception 'Registro já liquidado'; end if;
   if p_module='notifications' and payload->>'title' like '__CASTELLO%' then raise exception 'Título reservado'; end if;
   if p_module='diary' and left(payload->>'summary',14)='[SST_ACIDENTE]' then raise exception 'Título reservado'; end if;
   if marker is not null and payload ? text_col then
     if position(marker in coalesce(payload->>text_col,''))>0 then raise exception 'Texto contém uma marcação interna reservada'; end if;
     marker_pos:=position(marker in coalesce(existing->>text_col,''));
     if marker_pos>0 and p_module<>'calendar' then
       payload:=jsonb_set(payload,array[text_col],to_jsonb(concat_ws(E'\n',payload->>text_col,substr(existing->>text_col,marker_pos))));
     end if;
   end if;
   if p_module='employees' then
     if payload ? 'email' then
       payload:=jsonb_set(payload,'{email}',to_jsonb(lower(trim(payload->>'email'))));
       if payload->>'email' !~ '^[^@ ]+@[^@ ]+[.][^@ ]+$' or payload->>'email' is null then raise exception 'E-mail do colaborador inválido'; end if;
     end if;
     if payload ? 'full_name' and length(trim(coalesce(payload->>'full_name','')))<2 then raise exception 'Nome do colaborador inválido'; end if;
     if (payload->>'hourly_rate')::numeric<0 or (payload->>'monthly_target_hours')::numeric<0 then
       raise exception 'Os valores de remuneração e de horas devem ser positivos';
     end if;
     if payload ? 'access_code' and coalesce(payload->>'access_code','') !~ '^[0-9]{6}$' then raise exception 'Introduza um PIN de seis dígitos'; end if;
   end if;
   foreach col in array array['employee_id','leader_id','manager_id','driver_id','assigned_driver_id','assigned_employee_id',
                          'assigned_to_id','site_id','assigned_site_id','vehicle_id','assigned_team_id','team_id'] loop
     if not payload ? col then continue; end if;
     ref_table:=case
       when col in ('site_id','assigned_site_id') then 'construction_sites'
       when col='vehicle_id' then 'vehicles'
       when col in ('assigned_team_id','team_id') then 'teams'
       else 'profiles' end;
     name_col:=case col
       when 'leader_id' then 'leader_name'
       when 'manager_id' then 'manager_name'
       when 'driver_id' then 'driver_name'
       when 'assigned_driver_id' then 'assigned_driver_name'
       when 'assigned_employee_id' then 'assigned_employee_name'
       when 'assigned_to_id' then 'assigned_to_name'
       when 'assigned_team_id' then 'assigned_team_name'
       when 'assigned_site_id' then 'assigned_site_name'
       when 'site_id' then 'site_name' end;
     reference_name:=null;
     if payload->>col is not null then
       execute format('select %s from public.%I where id::text=$1 and company_id=$2%s',
         case ref_table when 'profiles' then 'full_name' when 'vehicles' then 'license_plate' else 'name' end,
         ref_table,case when ref_table='profiles' then ' and role=''funcionario''' else '' end)
         into reference_name using payload->>col,c;
       if reference_name is null then raise exception 'Referência fora da empresa'; end if;
     end if;
     if name_col is not null and ((p_module='calendar' and name_col='assigned_team_name')
       or exists(select from pg_attribute where attrelid=format('public.%I',m.relation)::regclass
                 and attname=name_col and attnum>0 and not attisdropped)) then
       if name_col='leader_name' then reference_name:=coalesce(reference_name,'Sem encarregado'); end if;
       if name_col='driver_name' then reference_name:=coalesce(reference_name,'Sem condutor'); end if;
       payload:=payload||jsonb_build_object(name_col,reference_name);
     end if;
   end loop;
   if p_module='calendar' and (payload ? 'description' or payload ? 'is_completed' or payload ?| private.delegated_calendar_fields()) then
     calendar_meta:=private.delegated_calendar_metadata(existing->>'description')
       || coalesce((select jsonb_object_agg(key,value) from jsonb_each(payload)
         where key=any(private.delegated_calendar_fields()) or key='assigned_team_name'),'{}');
     if (calendar_meta->>'end_date')::date < coalesce((payload->>'event_date')::date,(existing->>'event_date')::date)
       then raise exception 'A data de fim não pode ser anterior ao início'; end if;
     if (calendar_meta->>'reminder_minutes')::integer <0 then raise exception 'Alerta inválido'; end if;
     if payload ? 'status' then
       if payload->>'status' not in ('planeado','em_andamento','concluido','cancelado','atrasado')
         then raise exception 'Estado inválido'; end if;
       payload:=payload||jsonb_build_object('is_completed',coalesce(payload->>'status'='concluido',false));
     elsif payload ? 'is_completed' then
       calendar_meta:=jsonb_set(calendar_meta,'{status}',to_jsonb(case when (payload->>'is_completed')::boolean then 'concluido' else 'planeado' end));
     end if;
     select coalesce(array_agg(field),'{}') into virtual_fields
       from unnest(private.delegated_calendar_fields()||array['assigned_team_name']) field
       where not exists(select from pg_attribute where attrelid='public.calendar_events'::regclass
                        and attname=field and attnum>0 and not attisdropped);
     payload:=(payload-virtual_fields)||jsonb_build_object('description',
       concat_ws(E'\n',case when payload ? 'description' then payload->>'description'
         else nullif(rtrim(split_part(coalesce(existing->>'description',''),marker,1)),'') end,
         marker||calendar_meta::text||'-->'));
   end if;
   if p_module='finance' and p_action='create' then
     payload:=payload||jsonb_build_object('description',coalesce(nullif(payload->>'description',''),payload->>'title'));
   end if;
   if p_module='teams' and p_action='create' and not payload ? 'leader_name' then
     payload:=payload||jsonb_build_object('leader_name','Sem encarregado');
   end if;
   if p_module='teams' and payload ? 'member_ids' then
     if jsonb_typeof(payload->'member_ids') is distinct from 'array' or exists (
       select from jsonb_array_elements_text(payload->'member_ids') as member(id)
       where not exists(select from public.profiles p where p.id::text=member.id and p.company_id=c and p.role='funcionario')
     ) then raise exception 'Funcionário fora da empresa'; end if;
     payload:=payload||jsonb_build_object('member_names',(
       select coalesce(jsonb_agg(p.full_name order by member.ord),'[]')
       from jsonb_array_elements_text(payload->'member_ids') with ordinality as member(id,ord)
       join public.profiles p on p.id::text=member.id and p.company_id=c
     ));
   end if;
   if p_module='sessions' and p_action='create' and not payload ? 'leader_name' then
     payload:=payload||jsonb_build_object('leader_name','Sem encarregado');
   end if;
   if p_module='vehicle_assignments' and (payload ? 'date' or p_action='create') then
     payload:=payload||jsonb_build_object('day_of_week',
       (array['Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado','Domingo'])
         [extract(isodow from (payload->>'date')::date)::integer]);
     if p_action='create' and not payload ? 'driver_name' then payload:=payload||jsonb_build_object('driver_name','Sem condutor'); end if;
   end if;
   if p_module='inventory' and payload ? 'total_quantity' then
     if (payload->>'total_quantity')::integer is null or (payload->>'total_quantity')::integer < coalesce((existing->>'allocated_quantity')::integer,0)
       then raise exception 'A quantidade total não pode ser inferior à quantidade alocada'; end if;
     payload:=payload||jsonb_build_object('available_quantity',(payload->>'total_quantity')::integer-coalesce((existing->>'allocated_quantity')::integer,0));
   end if;
   if p_action='create' then
     if p_module not in ('documents','diary','vehicle_items') then payload:=payload||jsonb_build_object('company_id',c); end if;
     if p_module='employees' then
       payload:=payload||jsonb_build_object('role','funcionario','access_code',coalesce(payload->>'access_code',
         lpad((('x'||substr(replace(gen_random_uuid()::text,'-',''),1,7))::bit(28)::integer%1000000)::text,6,'0')));
     end if;
     select data_type into key_type from information_schema.columns where table_schema='public' and table_name=m.relation and column_name='id';
     if key_type='text' then payload:=payload||jsonb_build_object('id',gen_random_uuid()); end if;
   end if;
 else raise exception 'Operação inválida'; end if;
 select string_agg(format('%I',k),',' order by k), string_agg(format('r.%I',k),',' order by k) into cols,vals from jsonb_object_keys(payload) k;
 if p_action='create' then execute format('insert into public.%1$I (%2$s) select %3$s from jsonb_populate_record(null::public.%1$I,$1) r',m.relation,cols,vals) using payload;
 else
   if p_module='employees' then perform set_config('castello.edit_employee','1',true); end if;
   execute format('update public.%1$I t set (%2$s)=(select %3$s from jsonb_populate_record(null::public.%1$I,$1) r) where t.id::text=$2',m.relation,cols,vals) using payload,p_id;
   if p_module='employees' then perform set_config('castello.edit_employee','0',true); end if;
 end if;
end $$;

notify pgrst,'reload schema';
commit;
