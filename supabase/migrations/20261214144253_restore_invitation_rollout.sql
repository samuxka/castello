begin;

-- Restore the system catalogue after a data reset without granting permissions to roles.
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
 ('notifications','Notificações','company_notifications',string_to_array('title content created_at',' '),string_to_array('title content',' '),string_to_array('read export create update delete',' '))
 on conflict (module) do nothing;

update private.module_catalog
set operations = array_append(operations, 'manage')
where module = 'movements' and not ('manage' = any(operations));

insert into public.permissions(code)
select module || '.' || operation
from private.module_catalog cross join lateral unnest(operations) operation
on conflict (code) do nothing;

insert into public.permissions(code) values ('access.manage'), ('subscription.manage')
on conflict (code) do nothing;

-- An explicitly paused rollout must stay paused.
insert into private.access_rollout(singleton, enabled) values (true, true)
on conflict (singleton) do nothing;

commit;
