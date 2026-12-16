import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { createHash, randomUUID } from 'node:crypto';

const db = new PGlite({ extensions: { pgcrypto } });
const root = new URL('../../supabase/', import.meta.url);
async function script(file) {
  try {
    let sql = await readFile(new URL(file, root), 'utf8');
    // PGlite has no background workers. Record the cron registration and call the job directly.
    if (file.endsWith('_company_backup_schedule.sql')) {
      sql = sql.replace('create extension if not exists pg_cron;', () => `
        create schema cron;
        create table cron.job(name text, schedule text, command text);
        create function cron.schedule(text,text,text) returns bigint language sql as
          $$insert into cron.job values ($1,$2,$3) returning 1::bigint$$;
      `);
    }
    if (file.endsWith('_task_review_notifications.sql') || file.endsWith('_preserve_task_photos_and_block_allocation_hours.sql')) {
      // The hosted task table already has this column; the original schema dump predates photo submissions.
      await db.exec('alter table public.site_tasks add column if not exists completion_photos text[]');
    }
    await db.exec(sql);
  }
  catch(e) { throw new Error(file+' — '+e.message); }
}
async function scalar(sql,args=[]) {
  const { rows }=await db.query(sql,args);
  return Object.values(rows[0] || {})[0];
}
async function login(uid) {
  await db.exec('reset role');
  await scalar("select set_config('request.jwt.claim.sub',$1,false)",[uid]);
  await db.exec('set role authenticated');
}
try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,owner uuid,owner_id text);
    alter table storage.objects enable row level security; grant usage on schema storage to anon,authenticated;
    grant select,insert,update,delete on storage.objects to anon,authenticated;
    create schema auth; create schema extensions; create extension pgcrypto schema extensions;
    create table auth.users(id uuid primary key,email text unique,email_confirmed_at timestamptz,encrypted_password text,created_at timestamptz default now(),deleted_at timestamptz,raw_user_meta_data jsonb);
    create table auth.identities(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete cascade,provider text);
    create table auth.sessions(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete cascade);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
    grant usage on schema auth to authenticated,anon;`);
  const migrations=(await readdir(new URL('migrations/',root))).filter(x=>x.endsWith('.sql'));
  const order=x=>x.replace('20261122_fix_employee','20261122_zfix_employee');
  migrations.sort((a,b)=>order(a).localeCompare(order(b)));
  for(const file of ['schema.sql','schema_carrinhas_and_modules.sql',...migrations.filter(x=>x<'20261202').map(x=>'migrations/'+x)]) await script(file);
  const oldOwner=randomUUID(),oldEmployee=randomUUID(),oldProfile=randomUUID();
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'legacy@old.invalid',now()),($2,'worker@old.invalid',now())",[oldOwner,oldEmployee]);
  const oldCompany=await scalar("insert into companies(name,owner_email,password_hash,owner_auth_id) values('Legado','legacy@old.invalid','managed',$1) returning id",[oldOwner]);
  await db.query("insert into profiles(id,company_id,auth_user_id,full_name,email,access_code) values($1,$2,$3,'Operacional','worker@old.invalid','207830')",[oldProfile,oldCompany,oldEmployee]);
  const legacyEntry=await scalar("insert into time_entries(company_id,employee_id,entry_type,status) values($1,$2,'entrada','pendente') returning id",[oldCompany,oldProfile]);
  await db.query("insert into financial_transactions(id,company_id,title,type,amount,description) values('historical',$1,'Recibo','receita',100,$2)",
    [oldCompany,'Recibo <!--CASTELLO_FIN_META:{"title":"Prestação","paid_amount":25,"status":"parcial"}-->']);
  if (process.argv.includes('--sql-editor')) {
    await script('manual/ativar_rbac.sql');
    await script('migrations/20261204_remove_company_member.sql');
    await script('migrations/'+migrations.find(file=>file.endsWith('_restore_removed_member_from_invitation.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_delete_owned_company_account.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_delete_owner_auth_with_company.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_light_theme_and_superadmin_overview.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_platform_company_directory.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_platform_email_verification.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_platform_user_directory.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_platform_company_detail.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_platform_dashboard_metrics.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_company_backup_schedule.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_manual_company_backup.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_fix_company_backup_reference_types.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_delegated_record_details.sql')));
    await script('migrations/'+migrations.find(file=>file.endsWith('_preserve_task_photos_and_block_allocation_hours.sql')));
  } else for(const file of migrations.filter(x=>x>='20261202')) await script('migrations/'+file);
  await login(oldOwner);assert.equal((await scalar('select member_context()')).company_id,oldCompany);
  if (!process.argv.includes('--sql-editor')) {
    assert.ok(await scalar('select id from company_notifications where review_entry_id=$1',[legacyEntry]));
  }
  const oldFinance=await scalar("select module_rows('finance')");
  assert.equal(oldFinance.status,'parcial');assert.equal(oldFinance.paid_amount,25);assert.equal(oldFinance.title,'Prestação');
  await login(oldEmployee);assert.equal((await scalar('select claim_legacy_employee_by_email()')).id,oldProfile);
  assert.equal(await scalar('select access_code from profiles where id=$1',[oldProfile]),'207830');
  await db.exec('reset role');
  const [owner, member, stranger, worker]=Array.from({length:4},()=>randomUUID());
  for(const [id,email] of [[owner,'owner'],[member,'member'],[stranger,'other'],[worker,'worker']]) await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",[id,email+'@test.invalid']);
  const createCompany=async(id,email)=>scalar("insert into companies(name,owner_email,password_hash,owner_auth_id) values('Empresa',$1,'managed',$2) returning id",[email+'@test.invalid',id]);
  const company=await createCompany(owner,'owner');
  const foreignCompany=await createCompany(stranger,'other');
  await db.query("insert into profiles(company_id,full_name,email,auth_user_id,access_code) values($1,'Campo','worker@test.invalid',$2,'832910')",[company,worker]);
  for(const tenant of [company,foreignCompany]) await db.query("insert into construction_sites(company_id,name,address,budget) values($1,'Obra','Rua',1000)",[tenant]);
  await login(owner);
  assert.equal((await scalar('select member_context()')).role,'patrao');
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({name:'Gestão',permissions:['sites.read','time_entries.read','time_entries.update']})]);
  const role=await scalar('select id from company_roles');
  const issue=async(token)=>scalar("select issue_invitation('member@test.invalid','Convidado',$1,null,$2)",[role,createHash('sha256').update(token).digest('hex')]);
  const token=randomUUID();
  await issue(token);
  await login(stranger);
  await assert.rejects(scalar('select accept_invitation($1)',[token]));
  await login(member);
  await scalar('select accept_invitation($1)',[token]);
  await assert.rejects(scalar('select accept_invitation($1)',[token]));
  const profile=(await scalar('select member_context()')).id;
  assert.equal(await scalar('select count(*)::int from construction_sites'),0);
  const rows=(await db.query("select module_rows('sites') as row")).rows;
  assert.equal(rows.length,1); assert.equal(rows[0].row.budget,undefined);
  await assert.rejects(scalar("select module_rows('finance')"));
  await assert.rejects(scalar("select manage_access('role.delete',$1)",[JSON.stringify({id:role})]));
  await assert.rejects(scalar("select module_write('time_entries','approve','1','{}')"));
  await assert.rejects(scalar("select module_rows('sites',0,true)"));
  await login(owner);
  await scalar("select manage_access('member.save',$1)",[JSON.stringify({id:profile,name:'Convidado',role_id:role,status:'suspenso'})]);
  await login(member);
  await assert.rejects(scalar("select module_rows('sites')"));
  await login(worker);
  assert.equal(await scalar('select access_code from profiles where auth_user_id=auth.uid()'),'832910');
  assert.equal(await scalar('select count(*)::int from construction_sites'),1);
  await login(owner);
  const scope=await scalar('select access_modules()');
  for(const module of scope) await scalar('select module_rows($1)',[module.module]);
  const allCodes=scope.flatMap(m=>m.operations.map(op=>m.module+'.'+op));
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({id:role,name:'Operacional',permissions:allCodes})]);
  await scalar("select manage_access('member.save',$1)",[JSON.stringify({id:profile,name:'Convidado',role_id:role,status:'ativo'})]);
  const foreignSite=await (async()=>{await login(stranger);return scalar('select id from construction_sites limit 1')})();
  await login(member);
  assert.equal((await scalar("select module_rows('sites')")).budget,1000);
  const write=(mod,op,id,payload)=>scalar('select module_write($1,$2,$3,$4)',[mod,op,id,JSON.stringify(payload)]);
  const record=(module,id)=>scalar('select module_record($1,$2)',[module,id]);
  const forms=await scalar('select access_modules()');
  assert.ok(forms.find(m=>m.module==='employees').creatable.includes('access_code'));
  assert.ok(forms.find(m=>m.module==='sites').required.includes('address'));
  assert.ok(forms.find(m=>m.module==='vehicles').required.includes('brand'));
  await write('employees','create',null,{full_name:'Novo colaborador', email:'colaborador@test.invalid',
    phone:'+351900000000',admission_date:'2026-01-05',access_code:'849351',hourly_rate:21,monthly_target_hours:160,is_active:true});
  const employee=(await db.query("select module_rows('employees') as row")).rows.find(({row})=>row.email==='colaborador@test.invalid').row.id;
  assert.equal((await record('employees',employee)).access_code,undefined);
  assert.equal((await record('employees',employee)).admission_date,'2026-01-05');
  await write('employees','update',employee,{email:'colaborador2@test.invalid',phone:null,hourly_rate:24,is_active:false});
  const changed=await record('employees',employee);
  assert.equal(changed.hourly_rate,24);
  assert.equal(changed.is_active,false);
  assert.equal(changed.phone,null);
  assert.equal(changed.email,'colaborador2@test.invalid');
  await assert.rejects(write('employees','update',employee,{access_code:'000000'}),/Campo não autorizado/);
  await assert.rejects(record('employees',oldProfile),/Registro indisponível/);
  await assert.rejects(record('sites',foreignSite),/Registro indisponível/);
  await assert.rejects(scalar('select delegated_employee_activity($1)',[oldProfile]),/Registro indisponível/);
  assert.deepEqual(await scalar('select delegated_employee_activity($1)',[employee]),{entries:[],absences:[]});
  await login(owner);
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({id:role,name:'Operacional',permissions:['employees.read','employees.update','sites.read','sites.update']})]);
  await login(member);
  assert.equal((await record('employees',employee)).hourly_rate,undefined);
  assert.equal((await record('sites',(await scalar("select module_rows('sites')")).id)).budget,undefined);
  await assert.rejects(write('employees','update',employee,{hourly_rate:99}),/Campo não autorizado/);
  await assert.rejects(write('employees','update',employee,{is_active:true}),/Campo não autorizado/);
  await login(owner);
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({id:role,name:'Operacional',permissions:allCodes})]);
  await login(member);
  await assert.rejects(write('tasks','create',null,{title:'fora',site_id:foreignSite}));
  const site=(await scalar("select module_rows('sites')")).id;
  await write('sites','update',site,{client_name:'Cliente',expected_end_date:'2027-01-05',status:'pausada'});
  assert.equal((await record('sites',site)).client_name,'Cliente');
  await write('teams','create',null,{name:'Equipa',leader_id:employee,member_ids:[employee],specialties:['estrutura']});
  const team=(await scalar("select module_rows('teams')")).id;
  assert.deepEqual((await record('teams',team)).member_ids,[employee]);
  await assert.rejects(write('teams','update',team,{member_ids:[oldProfile]}),/Funcionário fora da empresa/);
  await write('vehicles','create',null,{license_plate:'TEST-01',brand:'Marca',model:'Modelo',current_km:14500,status:'em_servico',assigned_site_id:site});
  await write('inventory','create',null,{name:'Martelo',category:'Ferramentas',total_quantity:1,serial_number:'FERR-9',location:'A-1'});
  const item=(await scalar("select module_rows('inventory')")).id, van=(await scalar("select module_rows('vehicles')")).id;
  assert.equal((await record('vehicles',van)).current_km,14500);
  assert.equal((await record('inventory',item)).serial_number,'FERR-9');
  await write('calendar','create',null,{title:'Entrega',event_date:'2026-01-07',end_date:'2026-01-08',start_time:'08:15',
    end_time:'10:00',location:'Estaleiro',recurrence:'semanal',assigned_team_id:team});
  const event=(await scalar("select module_rows('calendar')")).id;
  assert.equal((await record('calendar',event)).location,'Estaleiro');
  await write('calendar','update',event,{description:'Informações da entrega'});
  assert.equal((await record('calendar',event)).end_date,'2026-01-08');
  assert.equal((await record('calendar',event)).recurrence,'semanal');
  assert.equal((await record('calendar',event)).assigned_team_id,team);
  await scalar("select move_vehicle_stock($1,$2,1,'carregar')",[item,van]);
  await assert.rejects(scalar("select move_vehicle_stock($1,$2,1,'carregar')",[item,van]));
  await scalar("select move_vehicle_stock($1,$2,1,'devolver')",[item,van]);
  assert.equal((await scalar("select module_rows('inventory')")).available_quantity,1);
  await write('tasks','create',null,{title:'Revisão',site_id:site});
  const task=(await scalar("select module_rows('tasks')")).id;
  await assert.rejects(write('tasks','update',task,{status:'confirmada_chefe'}));
  await assert.rejects(write('tasks','approve',task,{}));
  await db.exec('begin');
  await login(worker);
  const submitPhotos = photos => scalar(
    "update site_tasks set status='concluida_funcionario',completion_photos=$2::text[] where id=$1 returning completion_photos",
    [task,photos],
  );
  assert.deepEqual(await submitPhotos(['https://example.test/first.jpg']),['https://example.test/first.jpg']);
  await login(owner);
  assert.deepEqual(await submitPhotos(['https://example.test/second.jpg','https://example.test/first.jpg']),[
    'https://example.test/first.jpg','https://example.test/second.jpg',
  ]);
  assert.deepEqual(await submitPhotos(['https://example.test/second.jpg']),[
    'https://example.test/first.jpg','https://example.test/second.jpg',
  ]);
  await db.exec('rollback');
  await login(owner);
  const saveWorkSession = (description,hours) => scalar(
    "insert into site_work_sessions(id,company_id,site_id,leader_name,description,hours_worked) values($1,$2,$3,'Líder',$4,$5) returning hours_worked",
    [randomUUID(),company,site,description,hours],
  );
  await assert.rejects(saveWorkSession('Turno finalizado das 08:15 às 18:15 (150.5h trabalhadas no local)\n<!--CASTELLO_SESS_META:{}-->',150.5),{code:'23514'});
  await assert.rejects(saveWorkSession('Sessão concluída antes da transferência para Obra B',5),{code:'23514'});
  assert.equal(Number(await saveWorkSession('Jornada manual validada',3.5)),3.5);
  await login(member);
  await write('finance','create',null,{title:'Material',category:'materiais',type:'despesa',amount:'100'});
  const invoice=(await scalar("select module_rows('finance')")).id;
  await write('finance','register_payment',invoice,{amount:40});
  assert.equal((await scalar("select module_rows('finance')")).paid_amount,40);
  await assert.rejects(write('finance','register_payment',invoice,{amount:61}));
  await write('finance','register_payment',invoice,{amount:60});
  assert.equal((await scalar("select module_rows('finance')")).status,'pago');
  await assert.rejects(db.exec('truncate public.profiles'));
  await assert.rejects(db.exec("delete from public.audit_logs"));
  await assert.rejects(scalar("select manage_access('department.save',$1)",[JSON.stringify({name:'Outro'})]));
  await assert.rejects(db.query("insert into companies(name,owner_email,password_hash,owner_auth_id) values('B','member@test.invalid','managed',$1)",[member]));
  await login(owner);
  await assert.rejects(db.exec("update profiles set is_active=false where role='patrao'"));
  const memberPrefs={theme:'light',compact:true,notifications:false};
  await login(member);
  await db.query("insert into user_preferences(profile_id,theme,compact,notifications) values($1,$2,$3,$4)",[profile,...Object.values(memberPrefs)]);
  const privatePath=company+'/medical/'+profile+'/file.jpg';
  assert.equal(await scalar('select private.private_file_allowed($1,false)',[privatePath]),true);
  assert.equal(await scalar('select private.private_file_allowed($1,false)',[foreignCompany+'/medical/'+profile+'/file.jpg']),false);
  await login(owner);
  assert.equal(await scalar('select count(*)::int from user_preferences'),0);
  assert.ok(await scalar('select exists(select from audit_logs where actor_id=$1)',[profile]));
  assert.equal(await scalar("select exists(select from audit_logs where after_data ? 'access_code' or after_data ? 'token_hash')"),false);
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({id:role,name:'Leitura',permissions:['notifications.read']})]);
  await assert.rejects(db.query("insert into company_notifications(id,company_id,title,content) values('aviso',$1,'Aviso','Texto')",[company]));
  await db.query("insert into company_notifications(id,company_id,title,content) values('settings_'||$1::text,$1::uuid,'__CASTELLO_COMPANY_SETTINGS__','{}') on conflict (id) do update set content=excluded.content",[company]);
  await assert.rejects(scalar("select module_rows('notifications',0,true)"));
  await db.exec('reset role');
  await db.query("insert into company_notifications(id,company_id,title,content) select 'aviso-'||n,$1,'Aviso','Texto' from generate_series(1,105) n",[company]);
  await db.query("insert into company_notifications(id,company_id,title,content) values('aviso-externo',$1,'Outro aviso','Texto')",[foreignCompany]);
  await db.query("insert into company_notifications(id,company_id,title,content,review_task_id) values('aviso-tarefa',$1,'Revisão','Texto',$2)",[company,task]);
  await login(member);
  await assert.rejects(scalar("select module_rows('finance')"));
  assert.equal(await scalar('select count(*)::int from company_notifications'),105);
  await assert.rejects(write('notifications','create',null,{title:'Aviso inválido'}));
  await assert.rejects(scalar("select module_rows('notifications',0,true)"));
  await scalar("select mark_notification_read('aviso-1')");
  assert.equal(await scalar("select count(*)::int from notification_reads"),1);
  await scalar('select mark_all_notifications_read()');
  await scalar('select mark_all_notifications_read()');
  assert.equal(await scalar('select count(*)::int from notification_reads'),105);
  assert.equal((await scalar('select panel_notification_summary()')).unread,0);
  await login(worker);
  assert.equal(await scalar("select count(*)::int from notification_reads"),0);
  await assert.rejects(scalar('select mark_all_notifications_read()'));
  await login(owner);
  assert.equal(await scalar('select count(*)::int from notification_reads'),0);
  await scalar('select mark_all_notifications_read()');
  assert.equal(await scalar('select count(*)::int from notification_reads'),106);
  assert.equal((await scalar('select panel_notification_summary()')).unread,0);
  const issueOther=async(tok,email)=>scalar("select issue_invitation($1,'Novo',$2,null,$3)",[email,role,createHash('sha256').update(tok).digest('hex')]);
  const oldToken=randomUUID(),newToken=randomUUID(),fresh=randomUUID();
  await issueOther(oldToken,'new@test.invalid');
  const pending=await issueOther(newToken,'new@test.invalid');
  await db.exec('reset role');await db.query("insert into auth.users(id,email) values($1,'new@test.invalid')",[fresh]);
  await login(fresh);await assert.rejects(scalar('select accept_invitation($1)',[newToken]));
  await db.exec('reset role');await db.query("update auth.users set email_confirmed_at=now() where id=$1",[fresh]);
  await login(fresh);await assert.rejects(scalar('select accept_invitation($1)',[oldToken]));
  await login(owner);await scalar("select manage_access('invitation.revoke',$1)",[JSON.stringify({id:pending})]);
  await login(fresh);await assert.rejects(scalar('select accept_invitation($1)',[newToken]));
  await login(owner);const expired=await issueOther(newToken+'x','new@test.invalid');
  await db.exec('reset role');await db.query("update company_invitations set expires_at=now()-interval '1 minute' where id=$1",[expired]);
  await login(fresh);await assert.rejects(scalar('select accept_invitation($1)',[newToken+'x']));
  await login(worker);
  const recentEntry=await scalar("insert into time_entries(company_id,employee_id,entry_type,status,recorded_at) values($1,private.current_employee_id(),'entrada','pendente','2026-12-14T09:00:00Z') returning id",[company]);
  assert.equal(await scalar('select count(*)::int from company_notifications where review_entry_id=$1',[recentEntry]),0);
  await assert.rejects(db.exec("select password_hash from companies"));
  await login(owner);
  const entryNotice=await scalar('select id from company_notifications where review_entry_id=$1',[recentEntry]);
  assert.ok(entryNotice);
  assert.equal((await scalar('select panel_notification_summary()')).unread,1);
  const workerId=await scalar("select id from profiles where auth_user_id=$1",[worker]);
  await db.query("insert into time_entries(company_id,employee_id,entry_type,status,recorded_at) select $1,$2,'entrada','aprovado','2026-12-13T10:00:00Z'::timestamptz - n * interval '1 minute' from generate_series(1,101) n",[company,workerId]);
  await db.query("insert into time_entries(company_id,employee_id,entry_type,status,notes) values($1,$2,'entrada','pendente','[JUSTIFICATIVA_FALTA] apoio')",[company,workerId]);
  assert.equal(await scalar('select count(*)::int from company_notifications where review_entry_id is not null'),1);
  await login(member);
  assert.equal(await scalar('select count(*)::int from company_notifications where review_entry_id is not null'),0);
  assert.equal((await scalar('select panel_notification_summary()')).unread,0);
  await assert.rejects(scalar('select mark_notification_read($1)',[entryNotice]));
  await scalar('select mark_all_notifications_read()');
  assert.equal(await scalar('select count(*)::int from notification_reads where notification_id=$1',[entryNotice]),0);
  await login(owner);
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({id:role,name:'Validação',permissions:['notifications.read','time_entries.read','time_entries.approve']})]);
  await login(member);
  assert.equal((await scalar("select module_rows('time_entries',0)")).id,recentEntry);
  const oldPage=await db.query("select module_rows('time_entries',1)");
  assert.equal(oldPage.rows.length,2);
  assert.equal(await scalar('select id from company_notifications where review_entry_id=$1',[recentEntry]),entryNotice);
  assert.equal((await scalar('select panel_notification_summary()')).unread,1);
  await scalar('select mark_all_notifications_read()');
  assert.equal((await scalar('select panel_notification_summary()')).unread,0);
  await write('time_entries','approve',String(recentEntry),{});
  assert.equal((await scalar("select module_record('time_entries',$1)",[String(recentEntry)])).status,'aprovado');
  await login(stranger);
  assert.equal(await scalar('select count(*)::int from company_notifications where review_entry_id=$1',[recentEntry]),0);
  await assert.rejects(scalar('select mark_notification_read($1)',[entryNotice]));
  await login(owner);const shareCode=await scalar('select share_code from construction_sites limit 1');
  await db.exec('reset role; set role anon');
  const portal=await scalar('select get_public_site_portal($1)',[shareCode]);
  assert.equal(portal.site.id,site);assert.equal(portal.site.cost_budget,undefined);
  await assert.rejects(scalar('select member_context()'));
  await login(member);
  await assert.rejects(scalar('select remove_company_member($1)',[profile]), /Acesso exclusivo/);
  await login(stranger);
  await assert.rejects(scalar('select remove_company_member($1)',[profile]), /indisponível/);
  await login(owner);
  const ownerProfile = (await scalar('select member_context()')).id;
  await assert.rejects(scalar('select remove_company_member($1)',[ownerProfile]), /indisponível/);
  await scalar('select remove_company_member($1)',[profile]);
  await scalar('select remove_company_member($1)',[profile]);
  assert.equal(await scalar("select count(*)::int from audit_logs where record_id=$1 and action='DELETE'",[profile]),1);
  assert.ok(await scalar('select access_removed_at from profiles where id=$1',[profile]));
  await assert.rejects(scalar("select manage_access('member.save',$1)",[JSON.stringify({id:profile,name:'Convidado',role_id:role,status:'ativo'})]));
  await login(member);
  assert.equal((await scalar('select member_context()')).active,false);
  await assert.rejects(scalar("select module_rows('notifications')"));
  await assert.rejects(scalar('select accept_invitation($1)',[token]));
  await login(stranger);
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({name:'Outro acesso',permissions:['sites.read']})]);
  const foreignRole=await scalar("select id from company_roles where name='Outro acesso'");
  const foreignToken=randomUUID();
  await scalar("select issue_invitation('member@test.invalid','Convidado',$1,null,$2)",
    [foreignRole,createHash('sha256').update(foreignToken).digest('hex')]);
  await login(member);
  await assert.rejects(scalar('select accept_invitation($1)',[foreignToken]), /Conta já vinculada/);
  await login(owner);
  await scalar("select manage_access('role.save',$1)",[JSON.stringify({name:'Retorno',permissions:['sites.read']})]);
  const newRole=await scalar("select id from company_roles where name='Retorno'");
  const returnToken=randomUUID();
  await scalar("select issue_invitation('member@test.invalid','Convidado',$1,null,$2)",
    [newRole,createHash('sha256').update(returnToken).digest('hex')]);
  await login(member);
  await scalar('select accept_invitation($1)',[returnToken]);
  const restored=await scalar('select member_context()');
  assert.equal(restored.id,profile);
  assert.equal(restored.active,true);
  assert.equal(restored.role_id,newRole);
  assert.deepEqual(restored.permissions,['sites.read']);
  await assert.rejects(scalar('select accept_invitation($1)',[returnToken]));
  await login(owner);
  await scalar('select remove_company_member($1)',[profile]);
  await db.exec('reset role');await script('rollback/20261202_disable_delegated_access.sql');
  await login(member);assert.equal((await scalar('select member_context()')).active,false);
  await assert.rejects(scalar("select module_rows('notifications')"));
  await login(owner);await assert.rejects(issueOther(randomUUID(),'new@test.invalid'));
  assert.equal((await scalar('select member_context()')).active,true);
  await db.exec('reset role');
  const purge = await readFile(new URL('manual/excluir_empresa_de_teste.sql', root), 'utf8');
  const purgeCompany=(companyId, userId)=>db.exec(purge.replace(
    "target_company uuid := '00000000-0000-0000-0000-000000000000'", `target_company uuid := '${companyId}'`).replace(
    "target_user uuid := '00000000-0000-0000-0000-000000000000'", `target_user uuid := '${userId}'`));
  const guard = await scalar("select pg_get_functiondef('private.guard_membership()'::regprocedure)");
  await assert.rejects(purgeCompany(company,owner), /outros membros/);
  await db.exec('rollback');
  const testOwner=randomUUID();
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'purge@test.invalid',now())",[testOwner]);
  const testCompany=await createCompany(testOwner,'purge');
  await db.query("insert into company_notifications(id,company_id,title,content) values('settings_'||$1::text,$1::uuid,'__CASTELLO_COMPANY_SETTINGS__','{}')",[testCompany]);
  await purgeCompany(testCompany,testOwner);
  assert.equal(await scalar('select count(*)::int from auth.users where id=$1',[testOwner]),0);
  assert.equal(await scalar('select count(*)::int from companies where id=$1',[testCompany]),0);
  assert.equal(await scalar('select count(*)::int from profiles where company_id=$1',[testCompany]),0);
  assert.equal(await scalar("select pg_get_functiondef('private.guard_membership()'::regprocedure)"),guard);
  await login(stranger);
  await assert.rejects(scalar('select delete_company_account($1)',[company]), /Somente o proprietário/);
  await login(member);
  await assert.rejects(scalar('select delete_company_account($1)',[company]), /Somente o proprietário/);
  await db.exec('reset role; set role anon');
  await assert.rejects(scalar('select delete_company_account($1)',[company]), /permission denied/);
  await db.exec('reset role');
  for (const [tenant, doc] of [[company, 'backup-own-doc'],[foreignCompany, 'backup-foreign-doc']]) {
    await db.query("insert into site_documents(id,site_id,name,doc_type) select $2, id, 'Backup fixture', 'outro' from construction_sites where company_id=$1 limit 1", [tenant, doc]);
  }
  await db.query("insert into auth.identities(user_id,provider) values ($1,'google')",[owner]);
  await login(owner);
  const manualBackup=await scalar('select export_company_backup($1)',[company]);
  assert.equal(manualBackup.company_id,company);
  assert.ok(manualBackup.tables.site_documents.some(doc=>doc.id==='backup-own-doc'));
  assert.ok(!manualBackup.tables.site_documents.some(doc=>doc.id==='backup-foreign-doc'));
  assert.deepEqual(manualBackup.account_access.find(account=>account.role==='patrao').login_providers,['google']);
  assert.ok(manualBackup.tables.profiles.every(profile=>!('access_code' in profile)));
  await assert.rejects(scalar('select export_company_backup($1)',[foreignCompany]), /Somente o proprietário/);
  await login(member);
  await assert.rejects(scalar('select export_company_backup($1)',[company]), /Somente o proprietário/);
  await db.exec('reset role; set role anon');
  await assert.rejects(scalar('select export_company_backup($1)',[company]), /permission denied/);
  await db.exec('reset role');
  assert.equal(await scalar("select schedule from cron.job where name='castello-company-backups'"), '*/15 * * * *');
  for (const [frequency, interval] of Object.entries({
    daily: '1 day', weekly: '7 days', fortnightly: '15 days', monthly: '1 month',
    quarterly: '3 months', semiannual: '6 months', annual: '1 year'
  })) {
    await login(owner);
    await db.query(`insert into company_backup_settings (company_id,frequency) values ($1,$2)
      on conflict (company_id) do update set frequency=excluded.frequency`, [company,frequency]);
    await assert.rejects(db.query('update company_backup_settings set next_run_at=now()'), /permission denied/);
    await assert.rejects(db.query('insert into company_backup_settings(company_id,frequency) values ($1,$2)', [foreignCompany,frequency]), /row-level security/);
    await db.exec('reset role; select private.run_company_backups()');
    assert.equal(await scalar(`select next_run_at = (select max(created_at) from company_backup_snapshots where company_id=$1) + $2::interval
      from company_backup_settings where company_id=$1`, [company,interval]), true);
  }
  await login(owner);
  assert.equal(await scalar('select count(*)::int from company_backup_snapshots'), 3);
  const backup = await scalar('select data from company_backup_snapshots order by created_at desc limit 1');
  assert.equal(backup.company_id, company);
  assert.ok(backup.tables.construction_sites.length > 0);
  assert.ok(backup.tables.construction_sites.every(site => site.company_id === company && !('share_code' in site)));
  assert.ok(backup.tables.profiles.every(profile => !('access_code' in profile)));
  assert.ok(!('password_hash' in backup.tables.companies[0]));
  await db.query("update company_backup_settings set frequency='disabled' where company_id=$1", [company]);
  assert.equal(await scalar('select next_run_at from company_backup_settings'), null);
  for (const account of [member,stranger]) {
    await login(account);
    assert.equal(await scalar('select count(*)::int from company_backup_snapshots'), 0);
    assert.equal(await scalar('select count(*)::int from company_backup_settings'), 0);
  }
  await db.exec('reset role; select private.run_company_backups()');
  assert.equal(await scalar('select count(*)::int from company_backup_snapshots where company_id=$1',[company]), 3);

  const memberCount=await scalar('select count(*)::int from profiles where company_id=$1',[company]);
  await db.exec('create table public.test_company_dependency(company_id uuid references public.companies)');
  await db.query('insert into public.test_company_dependency values($1)',[company]);
  await login(owner);
  await assert.rejects(scalar('select delete_company_account($1)',[company]), /foreign key/);
  assert.equal(await scalar('select count(*)::int from profiles where company_id=$1',[company]),memberCount);
  await db.exec('reset role; delete from public.test_company_dependency');
  await db.query("insert into storage.objects(name,owner_id) values('owner-file',$1)",[owner]);
  await login(owner);
  await assert.rejects(scalar('select delete_company_account($1)',[company]), /arquivos do proprietário/);
  await db.exec('reset role');
  assert.equal(await scalar('select count(*)::int from companies where id=$1',[company]),1);
  assert.equal(await scalar('select count(*)::int from auth.users where id=$1',[owner]),1);
  await db.exec("delete from storage.objects where name='owner-file'");
  await db.query('insert into auth.identities(user_id) values($1)',[owner]);
  await db.query('insert into auth.sessions(user_id) values($1)',[owner]);
  await login(owner);
  assert.equal(await scalar('select delete_company_account($1)',[company]),true);
  await db.exec('reset role');
  for (const table of ['profiles','company_invitations','company_roles','audit_logs','construction_sites','financial_transactions','company_backup_settings','company_backup_snapshots']) {
    assert.equal(await scalar('select count(*)::int from '+table+' where company_id=$1',[company]),0);
  }
  assert.equal(await scalar('select count(*)::int from companies where id=$1',[company]),0);
  assert.equal(await scalar('select count(*)::int from companies where id=$1',[foreignCompany]),1);
  for (const [table,column] of [['users','id'],['identities','user_id'],['sessions','user_id']]) {
    assert.equal(await scalar('select count(*)::int from auth.'+table+' where '+column+'=$1',[owner]),0);
  }
  assert.equal(await scalar('select count(*)::int from auth.users where id=$1',[member]),1);
  const replacementOwner=randomUUID();
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,'owner@test.invalid',now())",[replacementOwner]);
  const replacementCompany=await createCompany(replacementOwner,'owner');
  assert.notEqual(replacementCompany,company);

  await db.query("insert into profiles(company_id,full_name,email) values($1,'Vínculo legado','owner@test.invalid')",[foreignCompany]);
  await login(replacementOwner);
  assert.equal(await scalar('select delete_company_account($1)',[replacementCompany]),true);
  await db.exec('reset role');
  assert.equal(await scalar('select count(*)::int from auth.users where id=$1',[replacementOwner]),1);
  assert.equal(await scalar('select theme_mode from companies where id=$1',[foreignCompany]),'light');
  const foreignOwnerProfile = await scalar('select id from profiles where auth_user_id=$1',[stranger]);
  assert.equal(await scalar('insert into user_preferences(profile_id) values($1) returning theme',[foreignOwnerProfile]),'light');
  await login(stranger);
  await assert.rejects(scalar('select platform_overview()'), /administração da plataforma/);
  await assert.rejects(scalar('select platform_dashboard_metrics()'), {code:'42501'});
  await assert.rejects(scalar('select platform_companies()'), /administração da plataforma/);
  await assert.rejects(scalar('select platform_company_detail($1)',[oldCompany]), {code:'42501'});
  await assert.rejects(db.query('insert into private.platform_administrators(user_id) values($1)',[stranger]), /permission denied/);
  await db.exec('reset role; set role anon');
  await assert.rejects(scalar('select platform_overview()'), /permission denied/);
  await assert.rejects(scalar('select platform_dashboard_metrics()'), {code:'42501'});
  await assert.rejects(scalar('select platform_companies()'), /permission denied/);
  await assert.rejects(scalar('select platform_company_detail($1)',[oldCompany]), /permission denied/);
  await db.exec('reset role');
  await db.query('insert into private.platform_administrators(user_id) values($1)',[stranger]);
  const companyCount = await scalar('select count(*)::int from companies');
  const accountCount = await scalar('select count(*)::int from auth.users where deleted_at is null');
  await db.query("update companies set industry='residencial',primary_goal='ponto_e_presencas,controlo_financeiro' where id=$1",[oldCompany]);
  await db.query("insert into private.platform_company_plans(company_id,plan_name) values($1,'Profissional')",[oldCompany]);
  await db.query("insert into public.audit_logs(company_id,actor_id,module,action,created_at) values($1,$2,'test','create',now()-interval '31 days'),($1,$2,'test','create',now()-interval '31 days')",[oldCompany,oldProfile]);
  const activeToday = await scalar("select count(distinct a.company_id)::int from audit_logs a join companies c on c.id=a.company_id where a.actor_id is not null and a.created_at >= (((now() at time zone 'UTC')::date - 29)::timestamp at time zone 'UTC')");
  const serverKey = 'a'.repeat(64), codeHash = 'b'.repeat(64), wrongHash = 'c'.repeat(64);
  const passwordSession = await scalar('insert into auth.sessions(user_id) values($1) returning id',[stranger]);
  const otherSession = await scalar('insert into auth.sessions(user_id) values($1) returning id',[stranger]);
  await db.query("insert into private.platform_email_verification_config(key_hash) values(sha256(convert_to($1,'UTF8')))",[serverKey]);
  const useSession = async (id, method='password') => {
    await login(stranger);
    await scalar("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({session_id:id,amr:[{method}]})]);
  };
  const challenge = (action, hash=codeHash, key=serverKey) => scalar('select platform_email_challenge($1,$2,$3)',[action,key,hash]);
  await useSession(passwordSession, 'otp');
  await assert.rejects(scalar('select platform_overview()'), {code:'42501'});
  await assert.rejects(challenge('send'), {code:'42501'});
  await useSession(passwordSession);
  await assert.rejects(scalar('select platform_overview()'), {code:'PT428'});
  await assert.rejects(scalar('select platform_dashboard_metrics()'), {code:'PT428'});
  await assert.rejects(scalar('select platform_companies()'), {code:'PT428'});
  await assert.rejects(scalar('select platform_company_detail($1)',[oldCompany]), {code:'PT428'});
  await assert.rejects(challenge('send',codeHash,'d'.repeat(64)), {code:'42501'});
  assert.deepEqual(await challenge('send'), {status:'send',email:'other@test.invalid'});
  await useSession(otherSession);
  assert.equal((await challenge('send')).status,'limited');
  assert.equal((await challenge('verify')).status,'expired');
  await useSession(passwordSession);
  assert.equal((await challenge('verify',wrongHash)).status,'invalid');
  await assert.rejects(scalar('select platform_overview()'), {code:'PT428'});
  assert.equal((await challenge('verify')).status,'verified');
  const overview = await scalar('select platform_overview()');
  assert.deepEqual(Object.keys(overview).sort(), ['accounts','active_members','companies','onboarded_companies']);
  assert.equal(overview.companies, companyCount);
  assert.equal(overview.accounts, accountCount);
  const emptyCash = await scalar('select platform_dashboard_metrics()');
  assert.equal(emptyCash.cash_balance, null);
  assert.equal(emptyCash.has_cash_flow, false);
  assert.equal(emptyCash.active_companies, activeToday);
  assert.equal(emptyCash.daily.length, 30);
  assert.equal(emptyCash.daily.at(-1).active_companies, activeToday);
  await assert.rejects(scalar('select count(*) from private.platform_cash_movements'), {code:'42501'});
  await db.exec('reset role');
  await db.exec(`insert into private.platform_cash_movements(movement_date,amount_eur,description) values
    ((now() at time zone 'UTC')::date - 40,100,'Saldo anterior'),
    ((now() at time zone 'UTC')::date,25,'Entrada'),
    ((now() at time zone 'UTC')::date,-40,'Saída'),
    ((now() at time zone 'UTC')::date + 1,300,'Movimento futuro')`);
  await useSession(passwordSession);
  const dashboard = await scalar('select platform_dashboard_metrics()');
  assert.equal(dashboard.cash_balance, 85);
  assert.equal(dashboard.has_cash_flow, true);
  assert.equal(dashboard.daily.at(-1).cash_flow, -15);
  const companyDetail = await scalar('select platform_company_detail($1)',[oldCompany]);
  assert.equal(companyDetail.id, oldCompany);
  assert.equal(companyDetail.owner_email, 'legacy@old.invalid');
  assert.equal(companyDetail.active_members, 2);
  assert.equal(companyDetail.employee_count, 1);
  assert.equal(companyDetail.current_plan, 'Profissional');
  assert.equal(companyDetail.industry, 'residencial');
  assert.equal(companyDetail.primary_goal, 'ponto_e_presencas,controlo_financeiro');
  assert.equal((await scalar('select platform_company_detail($1)',[foreignCompany])).current_plan, null);
  await assert.rejects(scalar('select platform_company_detail($1)',[randomUUID()]), {code:'PT404'});
  await assert.rejects(scalar('select platform_users()'), {code:'42883'});
  const { rows: matchedCompanies } = await db.query("select * from platform_companies('  LEGACY@OLD.INVALID  ')");
  assert.deepEqual(matchedCompanies.map(item => item.id), [oldCompany]);
  assert.deepEqual(Object.keys(matchedCompanies[0]).sort(), ['active_members','created_at','id','name','onboarding_completed','owner_email']);
  assert.equal(matchedCompanies[0].active_members, 2);
  assert.equal(await scalar("select count(*)::int from platform_companies('%')"), 0);
  const { rows: firstCompanies } = await db.query("select * from platform_companies('',0,1)");
  const { rows: nextCompanies } = await db.query("select * from platform_companies('',1,1)");
  assert.equal(firstCompanies.length, 2);
  assert.equal(nextCompanies[0].id, firstCompanies[1].id);
  assert.notEqual(firstCompanies[0].id, nextCompanies[0].id);
  await useSession(otherSession);
  await assert.rejects(scalar('select platform_overview()'), {code:'PT428'});
  await db.exec('reset role');
  await db.query("update private.platform_email_delivery_limits set last_sent=now()-interval '61 seconds' where user_id=$1",[stranger]);
  await useSession(otherSession);
  assert.equal((await challenge('send')).status,'send');
  for (let attempt=0;attempt<5;attempt++) {
    assert.equal((await challenge('verify',wrongHash)).status,attempt===4?'expired':'invalid');
  }
  assert.equal((await challenge('verify')).status,'expired');
  await db.exec('reset role');
  await db.query('delete from auth.sessions where id=$1',[passwordSession]);
  await useSession(passwordSession);
  await assert.rejects(scalar('select platform_overview()'), {code:'42501'});
  await db.exec('reset role; delete from private.platform_administrators');
  await login(stranger);
  await assert.rejects(scalar('select platform_overview()'), /administração da plataforma/);
  await assert.rejects(scalar('select platform_companies()'), /administração da plataforma/);

  await db.exec('reset role');
  const consentAt = '2026-12-14T12:00:00Z';
  const submission = {
    industry:'residencial',years_active:'1_a_3_anos',team_size:'6_a_15',active_sites_count:'1_a_2',
    primary_goal:'ponto_e_presencas,controlo_financeiro',terms_accepted:true,privacy_accepted:true,onboarding_completed:true,
    terms_accepted_at:consentAt,privacy_accepted_at:consentAt,onboarding_completed_at:consentAt,
  };
  await db.query('update companies set onboarding_completed=false, terms_accepted=false, privacy_accepted=false where id in ($1,$2)',[oldCompany,foreignCompany]);
  for (const [companyId, ownerId] of [[oldCompany,oldOwner],[foreignCompany,stranger]]) {
    await db.query("insert into company_notifications(id,company_id,title,content) values('settings_'||$1::text,$1::uuid,'__CASTELLO_COMPANY_SETTINGS__',$2) on conflict(id) do update set content=excluded.content",[companyId,JSON.stringify(submission)]);
    await db.query("update auth.users set raw_user_meta_data=$2::jsonb where id=$1",[ownerId,JSON.stringify({
      ...submission, company_id:companyId, privacy_accepted:companyId===oldCompany,
    })]);
  }
  await script('migrations/'+migrations.find(file=>file.endsWith('_repair_company_onboarding_completion.sql')));
  const restoredOnboarding = await scalar("select jsonb_build_object('completed',onboarding_completed,'terms',terms_accepted,'privacy',privacy_accepted,'goals',primary_goal,'accepted_at',privacy_accepted_at) from companies where id=$1",[oldCompany]);
  assert.deepEqual(restoredOnboarding,{completed:true,terms:true,privacy:true,goals:submission.primary_goal,accepted_at:'2026-12-14T12:00:00+00:00'});
  assert.equal(await scalar('select onboarding_completed from companies where id=$1',[foreignCompany]),false);
  await login(stranger);
  await assert.rejects(db.query('update companies set onboarding_completed=true where id=$1 returning *',[foreignCompany]), {code:'42501'});
  assert.equal(await scalar('update companies set onboarding_completed=true,terms_accepted=true,privacy_accepted=true where id=$1 returning onboarding_completed',[foreignCompany]),true);
  console.log('OK: RBAC, convites, isolamento, rollback e exclusão restrita de empresa de teste.');
} finally { await db.close(); }
