begin;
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
commit;
