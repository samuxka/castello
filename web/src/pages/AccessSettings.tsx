import { useLanguage } from '../context/LanguageContext';
import React, { useEffect, useState } from 'react';
import { Building2, ClipboardList, Copy, Mail, Pencil, Plus, Shield, ShieldCheck, Trash2, Users } from 'lucide-react';
import { SettingsTabs } from '../components/SettingsTabs';
import { useDialog } from '../context/DialogContext';
import { AccessModule, Member, client, rpc, operations, sendInvitation } from '../lib/access';
import { PersonalPreferences } from './MemberDashboard';

type Item = { id: string; name: string };
type Profile = { id: string; full_name: string; email: string; phone: string | null; role_id: string; department_id: string | null; access_status: string; role: string; access_removed_at?: string | null };
type Invite = { id: string; full_name: string; email: string; role_id: string; department_id: string | null; expires_at: string; accepted_at: string | null; revoked_at: string | null };
type Grant = { role_id: string; permission: string };
const templates: Record<string, string[]> = {
  'Administrador geral': ['*'],
  'Recursos Humanos': ['employees', 'time_entries', 'absences', 'teams', 'notifications'],
  'Financeiro': ['finance', 'measurements'],
  'Gestor de obras': ['sites', 'tasks', 'teams', 'sessions', 'diary', 'documents', 'measurements', 'calendar'],
  'Gestor de frotas': ['vehicles', 'vehicle_reports', 'vehicle_assignments', 'vehicle_items', 'maintenance'],
  'Gestor de armazém': ['inventory', 'movements', 'vehicle_items'],
  'Segurança e Saúde no Trabalho': ['safety', 'absences'],
  'Visualizador': [],
};
const accessTabs = [
  { id: 'membros', label: 'Membros', icon: Users },
  { id: 'cargos', label: 'Cargos e permissões', icon: Shield },
  { id: 'departamentos', label: 'Departamentos', icon: Building2 },
  { id: 'convites', label: 'Convites', icon: Mail },
  { id: 'historico', label: 'Histórico de atividades', icon: ClipboardList },
] as const;
type AccessTab = typeof accessTabs[number]['id'];

const statusLabels: Record<string, string> = {
  ativo: 'Ativo', suspenso: 'Suspenso', revogado: 'Revogado',
  pendente: 'Pendente', aceito: 'Aceito', expirado: 'Expirado',
  removido: 'Acesso excluído',
};
function inviteStatus(invite: Invite) {
  if (invite.accepted_at) return 'aceito';
  if (invite.revoked_at) return 'revogado';
  return Date.parse(invite.expires_at) < Date.now() ? 'expirado' : 'pendente';
}
const formData = (form: HTMLFormElement) => Object.fromEntries(new FormData(form).entries());

function Identity({ name, email }: { name: string; email: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase();
  return <div className="access-identity">
    <span className="access-avatar" aria-hidden="true">{initials || '?'}</span>
    <div><strong>{name}</strong><small>{email}</small></div>
  </div>;
}
function Status({ value }: { value: string }) {
  const { t } = useLanguage();
  return <span className={'access-status access-status--' + value}>{t(statusLabels[value] ?? value)}</span>;
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="access-empty">{children}</p>;
}

export function AccessSettings() {
  const { t, language } = useLanguage();
  const { confirm: confirmAccessRemoval } = useDialog();
  const [tab, setTab] = useState<AccessTab>('membros');
  const [owner, setOwner] = useState<Member | null>(null);
  const [modules, setModules] = useState<AccessModule[]>([]);
  const [roles, setRoles] = useState<Item[]>([]);
  const [departments, setDepartments] = useState<Item[]>([]);
  const [members, setMembers] = useState<Profile[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [grants, setGrants] = useState<Grant[]>([]);
  const [editingMember, setEditingMember] = useState('');
  const [editor, setEditor] = useState<{ id: string; name: string; permissions: string[] } | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [version, refresh] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const context = await rpc<Member | null>('member_context');
        if (!context?.active || context.role !== 'patrao') throw new Error('A gestão de acessos requer uma conta de proprietário.');
        const db = client();
        const [catalog, roles, departments, grants, profiles, invitations] = await Promise.all([
          rpc<AccessModule[]>('access_modules'),
          db.from('company_roles').select('id,name').order('name'),
          db.from('company_departments').select('id,name').order('name'),
          db.from('company_role_permissions').select('role_id,permission'),
          (async () => {
            const columns = 'id,full_name,email,phone,role,role_id,department_id,access_status';
            const result = await db.from('profiles').select('id,full_name,email,phone,role,role_id,department_id,access_status,access_removed_at')
              .in('role', ['patrao', 'administrativo']).order('full_name');
            if (result.error?.code === '42703' && result.error.message.includes('access_removed_at')) {
              return db.from('profiles').select(columns).in('role', ['patrao', 'administrativo']).order('full_name');
            }
            return result;
          })(),
          db.from('company_invitations').select('id,full_name,email,role_id,department_id,expires_at,accepted_at,revoked_at,created_at')
            .order('created_at', { ascending: false }),
        ]);
        for (const result of [roles, departments, grants, profiles, invitations]) if (result.error) throw result.error;
        if (!active) return;
        setOwner(context);
        setModules(catalog);
        setRoles(roles.data ?? []);
        setDepartments(departments.data ?? []);
        setGrants(grants.data ?? []);
        setMembers(profiles.data ?? []);
        setInvites(invitations.data ?? []);
      } catch (error) {
        if (active) setNotice({ text: (error as Error).message, error: true });
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [version]);

  async function run(action: () => Promise<unknown>, success = 'Alteração salva.') {
    setBusy(true);
    setNotice(null);
    try {
      await action();
      refresh(previous => previous + 1);
      setNotice({ text: success });
    } catch (error) {
      setNotice({ text: (error as Error).message, error: true });
    } finally { setBusy(false); }
  }
  const manage = (action: string, values: Record<string, unknown>) => rpc('manage_access', { p_action: action, p_data: values });
  const listedMembers = members.filter(member => !member.access_removed_at);
  const administrativeMembersByEmail = new Map(members.filter(member => member.role === 'administrativo')
    .map(member => [member.email.trim().toLowerCase(), member]));

  async function removeMember(member: Profile) {
    const confirmed = await confirmAccessRemoval({
      title: 'Excluir acesso',
      message: t('{name} perderá o acesso à empresa e sairá da lista de membros. O histórico será preservado.', { name: member.full_name }),
      type: 'danger',
      confirmText: 'Excluir acesso',
      cancelText: 'Cancelar',
    });
    if (!confirmed) return;
    await run(async () => {
      await rpc('remove_company_member', { p_profile_id: member.id });
      setMembers(previous => previous.map(profile => profile.id === member.id
        ? { ...profile, access_removed_at: new Date().toISOString(), access_status: 'revogado' } : profile));
      setEditingMember('');
    }, t('Acesso excluído. O usuário saiu da lista de membros.'));
  }
  function removeAccessButton(member: Profile) {
    return <button type="button" className="btn-flat-secondary access-danger" disabled={busy}
      aria-label={t('Excluir acesso de {name}', { name: member.full_name })} onClick={() => void removeMember(member)}>
      <Trash2 size={14} aria-hidden="true" /> {t('Excluir acesso')}
    </button>;
  }
  const newEditor = () => setEditor({ id: '', name: '', permissions: [] });
  function changeTab(next: AccessTab) {
    setTab(next);
    setEditor(null);
    setEditingMember('');
    setNotice(null);
  }
  const roleName = (id: string) => roles.find(role => role.id === id)?.name ?? '—';
  const departmentName = (id: string | null) => departments.find(department => department.id === id)?.name ?? '—';
  const selectors = (role = '', department = '') => <>
    <label>{t("Cargo")}<select name="role_id" required defaultValue={role}><option value="">{t("Escolher cargo")}</option>
      {roles.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <label>{t("Departamento")}<select name="department_id" defaultValue={department}><option value="">{t("Sem departamento")}</option>
      {departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
  </>;

  return <div className="access-manager">
    <div className="access-overview">
      <div className="access-overview-title"><span className="access-overview-icon"><ShieldCheck size={23} /></span>
        <div><h2>{t("Usuários e acessos")}</h2><p>{t("Gerencie quem entra na empresa e quais módulos cada pessoa pode usar.")}</p></div>
      </div>
      {owner && <div className="access-preferences"><PersonalPreferences profileId={owner.id} /></div>}
    </div>

    <SettingsTabs scope="access" label={t("Gestão de acessos")} tabs={accessTabs} active={tab} compact onChange={changeTab} />
    {notice && <p className={'access-feedback' + (notice.error ? ' access-feedback--error' : '')} role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
    {loading && <Empty>{t("A carregar usuários e permissões…")}</Empty>}

    <section id="access-panel-membros" role="tabpanel" aria-labelledby="access-tab-membros" hidden={tab !== 'membros'} className="access-section">
      {!loading && owner && <>
        <div className="access-section-heading"><div><h3>{t("Membros da empresa")}</h3><p>{listedMembers.length} {listedMembers.length === 1 ? t("membro") : t("membros")}</p></div>
          <button type="button" className="btn-flat-primary" onClick={() => {
            changeTab('convites');
            document.getElementById('access-tab-convites')?.focus();
          }}><Plus size={16} /> {t("Convidar membro")}</button></div>
        <div className="access-member-list">
          {listedMembers.map(member => <article key={member.id} className="access-member">
            <div className="access-member-row">
              <Identity name={member.full_name} email={member.email} />
              <div className="access-member-role"><strong>{member.role === 'patrao' ? t("Proprietário") : roleName(member.role_id)}</strong>
                <small>{departmentName(member.department_id)}</small></div>
              <Status value={member.access_status} />
              {member.role === 'administrativo' && <div className="access-toolbar"><button type="button" className="btn-flat-secondary" disabled={busy}
                aria-expanded={editingMember === member.id} onClick={() => setEditingMember(editingMember === member.id ? '' : member.id)}>
                <Pencil size={14} /> {editingMember === member.id ? t("Fechar") : t("Editar")}
              </button>
                {removeAccessButton(member)}
              </div>}
            </div>
            {editingMember === member.id && <form className="access-editor" onSubmit={event => {
              event.preventDefault();
              const values = formData(event.currentTarget);
              void run(async () => { await manage('member.save', { ...values, id: member.id }); setEditingMember(''); });
            }}>
              <fieldset disabled={busy} className="access-form-grid">
                <label>{t("Nome")}<input name="name" required defaultValue={member.full_name} /></label>
                <label>{t("Telefone")}<input name="phone" type="tel" defaultValue={member.phone ?? ''} /></label>
                {selectors(member.role_id, member.department_id ?? '')}
                <label>{t("Acesso")}<select name="status" defaultValue={member.access_status}>
                  {['ativo', 'suspenso', 'revogado'].map(status => <option value={status} key={status}>{t(statusLabels[status])}</option>)}
                </select></label>
              </fieldset>
              <div className="access-toolbar"><button type="button" className="btn-flat-secondary" onClick={() => setEditingMember('')}>{t("Cancelar")}</button>
                <button type="submit" className="btn-flat-primary" disabled={busy}>{t("Salvar membro")}</button></div>
            </form>}
          </article>)}
          {!listedMembers.length && <Empty>{t("Nenhum membro encontrado.")}</Empty>}
        </div>
      </>}
    </section>

    <section id="access-panel-cargos" role="tabpanel" aria-labelledby="access-tab-cargos" hidden={tab !== 'cargos'} className="access-section">
      {!loading && owner && <>
        <div className="access-section-heading"><h3>{t("Cargos e permissões")}</h3>
          <button type="button" className="btn-flat-primary" onClick={newEditor} disabled={busy}><Plus size={16} /> {t("Novo cargo")}</button></div>
        <div className="access-card-grid">
          {roles.map(role => {
            const permissions = grants.filter(grant => grant.role_id === role.id).map(grant => grant.permission);
            return <article className="access-record-card" key={role.id}>
              <div className="access-record-title"><Shield size={17} /><div><strong>{role.name}</strong><small>{permissions.length}{t("permissões")}</small></div></div>
              <div className="access-toolbar">
                <button type="button" className="btn-flat-secondary" disabled={busy} onClick={() => setEditor({ id: role.id, name: role.name, permissions })}><Pencil size={14} /> {t("Editar")}</button>
                <button type="button" className="btn-flat-secondary" disabled={busy}
                  onClick={() => setEditor({ id: '', name: role.name + ' (cópia)', permissions })}><Copy size={14} /> {t("Duplicar")}</button>
                <button type="button" className="btn-flat-secondary access-danger" aria-label={'Excluir ' + role.name} disabled={busy}
                  onClick={() => { if (confirm('Excluir este cargo?')) void run(() => manage('role.delete', { id: role.id })); }}><Trash2 size={14} /></button>
              </div>
            </article>;
          })}
        </div>
        {!roles.length && !editor && <Empty>{t("Nenhum cargo criado. Use um modelo ou defina as permissões do zero.")}</Empty>}
        {editor && tab === 'cargos' && <form key={editor.id} className="access-editor access-editor--card" onSubmit={event => {
          event.preventDefault();
          void run(async () => { await manage('role.save', editor); setEditor(null); });
        }}>
          <h4>{editor.id ? t("Editar cargo") : t("Criar cargo")}</h4>
          <fieldset disabled={busy} className="access-form-grid">
            <label>{t("Nome do cargo")}<input required autoFocus value={editor.name} onChange={event => setEditor({ ...editor, name: event.target.value })} /></label>
            <label>{t("Usar modelo")}<select value="" onChange={event => {
              const name = event.target.value;
              if (!name) return;
              const permissions = modules.flatMap(module => {
                const actions = name === 'Visualizador' ? ['read']
                  : templates[name].includes('*') || templates[name].includes(module.module) ? module.operations : [];
                return actions.map(action => module.module + '.' + action);
              });
              setEditor({ ...editor, name, permissions });
            }}><option value="">{t("Escolher modelo")}</option>{Object.keys(templates).map(template => <option key={template}>{template}</option>)}</select></label>
          </fieldset>
          <div className="access-permissions">
            {modules.map(module => <details key={module.module}>
              <summary>{t(module.label)}<small>{module.operations.filter(action => editor.permissions.includes(module.module + '.' + action)).length} / {module.operations.length}</small></summary>
              <fieldset disabled={busy} className="access-permission-options">
                {module.operations.map(action => {
                  const code = module.module + '.' + action;
                  return <label key={code}><input type="checkbox" checked={editor.permissions.includes(code)} onChange={event => {
                    const permissions = event.target.checked
                      ? [...new Set([...editor.permissions, code, module.module + '.read'])]
                      : editor.permissions.filter(value => value !== code && (action !== 'read' || !value.startsWith(module.module + '.')));
                    setEditor({ ...editor, permissions });
                  }} />{t(operations[action] ?? action)}</label>;
                })}
              </fieldset>
            </details>)}
          </div>
          <div className="access-toolbar"><button type="button" className="btn-flat-secondary" onClick={() => setEditor(null)}>{t("Cancelar")}</button>
            <button type="submit" className="btn-flat-primary" disabled={busy}>{t("Salvar cargo")}</button></div>
        </form>}
      </>}
    </section>

    <section id="access-panel-departamentos" role="tabpanel" aria-labelledby="access-tab-departamentos" hidden={tab !== 'departamentos'} className="access-section">
      {!loading && owner && <>
        <div className="access-section-heading"><h3>{t("Departamentos")}</h3>
          <button type="button" className="btn-flat-primary" disabled={busy} onClick={newEditor}><Plus size={16} /> {t("Novo departamento")}</button></div>
        <div className="access-card-grid">{departments.map(department => <article className="access-record-card" key={department.id}>
          <div className="access-record-title"><Building2 size={17} /><strong>{department.name}</strong></div>
          <div className="access-toolbar"><button className="btn-flat-secondary" type="button" disabled={busy}
            onClick={() => setEditor({ ...department, permissions: [] })}><Pencil size={14} /> {t("Editar")}</button>
            <button className="btn-flat-secondary access-danger" type="button" disabled={busy} aria-label={'Excluir ' + department.name}
              onClick={() => { if (confirm('Excluir este departamento?')) void run(() => manage('department.delete', { id: department.id })); }}><Trash2 size={14} /></button></div>
        </article>)}</div>
        {!departments.length && !editor && <Empty>{t("Nenhum departamento criado.")}</Empty>}
        {editor && tab === 'departamentos' && <form key={editor.id} className="access-editor access-editor--card" onSubmit={event => {
          event.preventDefault();
          void run(async () => { await manage('department.save', { id: editor.id, name: editor.name }); setEditor(null); });
        }}>
          <label>{t("Nome do departamento")}<input required autoFocus value={editor.name} onChange={event => setEditor({ ...editor, name: event.target.value })} /></label>
          <div className="access-toolbar"><button type="button" className="btn-flat-secondary" onClick={() => setEditor(null)}>{t("Cancelar")}</button>
            <button type="submit" className="btn-flat-primary" disabled={busy}>{t("Salvar departamento")}</button></div>
        </form>}
      </>}
    </section>

    <section id="access-panel-convites" role="tabpanel" aria-labelledby="access-tab-convites" hidden={tab !== 'convites'} className="access-section">
      {!loading && owner && <>
        <div className="access-section-heading"><h3>{t("Convidar membro")}</h3></div>
        {roles.length ? <form className="access-editor access-editor--card" onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const values = formData(form);
          void run(async () => { await sendInvitation(values); form.reset(); }, 'Convite enviado.');
        }}>
          <fieldset disabled={busy} className="access-form-grid">
            <label>{t("Nome")}<input required name="name" /></label><label>{t("E-mail")}<input required type="email" name="email" /></label>
            {selectors()}
          </fieldset>
          <div className="access-toolbar"><button type="submit" className="btn-flat-primary" disabled={busy}><Mail size={15} /> {t("Enviar convite")}</button></div>
        </form> : <div className="access-empty">{t("Crie um cargo para poder enviar convites.")}{' '}<button type="button" className="btn-flat-secondary"
          onClick={() => { changeTab('cargos'); newEditor(); }}>{t("Criar cargo")}</button></div>}
        <h4 className="access-list-heading">{t("Convites enviados")}</h4>
        {!invites.length && <Empty>{t("Nenhum convite enviado.")}</Empty>}
        <div className="access-member-list">{invites.map(invite => {
          const member = invite.accepted_at ? administrativeMembersByEmail.get(invite.email.trim().toLowerCase()) : undefined;
          const status = member?.access_removed_at ? 'removido' : inviteStatus(invite);
          return <article className="access-member" key={invite.id}><div className="access-member-row">
            <Identity name={invite.full_name} email={invite.email} />
            <div className="access-member-role"><strong>{roleName(invite.role_id)}</strong><small>{t("Validade até")}{' '}{new Date(invite.expires_at).toLocaleDateString(language)}</small></div>
            <Status value={status} />
            {member && !member.access_removed_at && <div className="access-toolbar">{removeAccessButton(member)}</div>}
            {(status === 'pendente' || status === 'expirado') && <div className="access-toolbar">
              <button type="button" className="btn-flat-secondary" disabled={busy} onClick={() => void run(
                () => sendInvitation({ ...invite, name: invite.full_name }), 'Convite reenviado.')}>{t("Reenviar")}</button>
              <button type="button" className="btn-flat-secondary access-danger" disabled={busy}
                onClick={() => void run(() => manage('invitation.revoke', { id: invite.id }), 'Convite revogado.')}>{t("Revogar")}</button>
            </div>}
          </div></article>;
        })}</div>
      </>}
    </section>

    <section id="access-panel-historico" role="tabpanel" aria-labelledby="access-tab-historico" hidden={tab !== 'historico'} className="access-section">
      {tab === 'historico' && owner && <Audit members={members} roles={roles} departments={departments} />}
    </section>
  </div>;
}

type AuditRow = {
  id: number; actor_id: string | null; module: string; action: string; record_id: string | null;
  created_at: string; before_data: unknown; after_data: unknown;
};
const auditActions: Record<string, string> = { INSERT: 'Criação', UPDATE: 'Alteração', DELETE: 'Exclusão' };
const auditPageSize = 15;
const auditSubjects: Record<string, string> = {
  companies: 'empresa', profiles: 'usuário', company_roles: 'cargo',
  company_role_permissions: 'permissão de cargo', company_departments: 'departamento',
  company_invitations: 'convite', construction_sites: 'obra', financial_transactions: 'movimentação financeira',
  site_measurements: 'auto de medição', teams: 'equipa', site_tasks: 'tarefa',
  time_entries: 'registro de ponto', absence_justifications: 'justificativa de ausência',
  site_work_sessions: 'jornada de equipa', site_daily_logs: 'registro no diário de obra',
  site_documents: 'documento de obra', site_accidents: 'registro de acidente',
  vehicles: 'carrinha', vehicle_reports: 'vistoria', vehicle_weekly_assignments: 'escala de carrinha',
  vehicle_inventory_items: 'item da carrinha', vehicle_maintenance_records: 'manutenção',
  inventory_items: 'item de armazém', inventory_movements: 'movimentação de estoque',
  calendar_events: 'evento no calendário', company_notifications: 'notificação',
};
const auditFields: Record<string, string> = {
  name: 'Nome', status: 'Estado', access_status: 'Acesso', role: 'Tipo de usuário',
  department_id: 'Departamento', role_id: 'Cargo', permission: 'Permissão',
  revoked_at: 'Revogado em', accepted_at: 'Aceito em', access_removed_at: 'Acesso removido em',
  expires_at: 'Válido até', quantity: 'Quantidade', is_active: 'Cadastro ativo',
  amount: 'Valor', paid_amount: 'Valor pago', payment_date: 'Data do pagamento',
  validated_at: 'Validado em', work_date: 'Data de trabalho', entry_type: 'Tipo de ponto',
  available_quantity: 'Quantidade disponível', allocated_quantity: 'Quantidade alocada',
  total_quantity: 'Quantidade total', current_km: 'Quilometragem', execution_status: 'Estado da execução',
  progress: 'Progresso', approval_date: 'Data de aprovação', approved_value: 'Valor aprovado',
};
const modulesByPermission: Record<string, string> = {
  employees: 'Funcionários', sites: 'Obras', tasks: 'Tarefas', time_entries: 'Ponto',
  absences: 'Ausências', teams: 'Equipas', sessions: 'Jornadas de equipa', diary: 'Diário de obra',
  documents: 'Documentos', safety: 'Segurança e Saúde', measurements: 'Autos de medição',
  finance: 'Financeiro', vehicles: 'Carrinhas', vehicle_reports: 'Vistorias',
  vehicle_assignments: 'Escalas de carrinhas', vehicle_items: 'Inventário das carrinhas',
  maintenance: 'Manutenções', inventory: 'Armazém', movements: 'Movimentos de estoque',
  calendar: 'Calendário', notifications: 'Notificações',
};
function auditRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function Audit({ members, roles, departments }: { members: Profile[]; roles: Item[]; departments: Item[] }) {
  const { t, language } = useLanguage();
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  function activityTitle(row: AuditRow) {
    const action = row.module === 'profiles' && auditRecord(row.after_data).access_removed_at ? 'DELETE' : row.action;
    const pattern = { INSERT: 'Criação de {subject}', UPDATE: 'Alteração de {subject}', DELETE: 'Exclusão de {subject}' }[action];
    return pattern ? t(pattern, { subject: t(auditSubjects[row.module] ?? 'registro') }) : t('Atividade registrada');
  }

  function displayValue(key: string, value: unknown) {
    if (value == null || value === '') return '—';
    if (key === 'role_id' || key === 'department_id') {
      return (key === 'role_id' ? roles : departments).find(item => item.id === value)?.name ?? t('Registro indisponível');
    }
    if (typeof value === 'boolean') return value ? t('Sim') : t('Não');
    if (typeof value !== 'string' && typeof value !== 'number') return t('Informação registrada');
    if (typeof value === 'string' && (key.endsWith('_at') || key.endsWith('_date'))) {
      const date = new Date(value.length === 10 ? value + 'T12:00:00' : value);
      if (!Number.isNaN(date.getTime())) return value.length === 10 ? date.toLocaleDateString(language) : date.toLocaleString(language);
    }
    if (key === 'permission' && typeof value === 'string') {
      const [module, action] = value.split('.');
      return modulesByPermission[module] && operations[action] ? t(operations[action]) + ' · ' + t(modulesByPermission[module]) : t('Permissão registrada');
    }
    const values: Record<string, string> = {
      patrao: 'Proprietário', administrativo: 'Administrativo', funcionario: 'Funcionário',
      pendente: 'Pendente', aprovado: 'Aprovado', aprovada: 'Aprovada', rejeitado: 'Rejeitado',
      almoco: 'Almoço', entrada: 'Entrada', saida: 'Saída',
    };
    const systemLabel = statusLabels[String(value)] ?? values[String(value)];
    return systemLabel ? t(systemLabel) : String(value).replace(/_/g, ' ');
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    let query = client().from('audit_logs').select('id,actor_id,module,action,record_id,created_at,before_data,after_data')
      .order('id', { ascending: false });
    for (const key of ['actor_id', 'module', 'action']) if (filters[key]) query = query.eq(key, filters[key]);
    if (filters.from) query = query.gte('created_at', new Date(filters.from + 'T00:00').toISOString());
    if (filters.to) query = query.lte('created_at', new Date(filters.to + 'T23:59:59.999').toISOString());
    const offset = page * auditPageSize;
    void query.range(offset, offset + auditPageSize).then(({ data, error }) => {
      if (!active) return;
      setRows((data ?? []).slice(0, auditPageSize));
      setHasNextPage((data?.length ?? 0) > auditPageSize);
      setError(error?.message ?? '');
      setLoading(false);
    });
    return () => { active = false; };
  }, [filters, page]);

  return <>
    <div className="access-section-heading"><h3>{t("Histórico de atividades")}</h3></div>
    <form className="access-editor access-editor--card" onSubmit={event => {
      event.preventDefault();
      setPage(0);
      setFilters(formData(event.currentTarget) as Record<string, string>);
    }}>
      <div className="access-form-grid">
        <label>{t("Usuário")}<select name="actor_id"><option value="">{t("Todos")}</option>{members.map(member => <option value={member.id} key={member.id}>{member.full_name}</option>)}</select></label>
        <label>{t("Módulo")}<select name="module"><option value="">{t("Todos")}</option>
          {Object.entries(auditSubjects).map(([key, title]) => [key, t(title)]).sort(([, a], [, b]) => a.localeCompare(b, language))
            .map(([key, title]) => <option value={key} key={key}>{title[0].toUpperCase() + title.slice(1)}</option>)}
        </select></label>
        <label>{t("Ação")}<select name="action"><option value="">{t("Todas")}</option>{Object.entries(auditActions).map(([key, title]) => <option value={key} key={key}>{t(title)}</option>)}</select></label>
        <label>{t("De")}<input type="date" name="from" /></label><label>{t("Até")}<input type="date" name="to" /></label>
      </div>
      <div className="access-toolbar"><button type="submit" className="btn-flat-secondary">{t("Filtrar histórico")}</button></div>
    </form>
    {error && <p className="access-feedback access-feedback--error" role="alert">{error}</p>}
    {loading ? <Empty>{t("A carregar o histórico…")}</Empty> : !rows.length && !error ? <Empty>{t("Nenhuma atividade encontrada.")}</Empty> : null}
    <div key={page} className="access-audit-list" role="region" aria-label={t("Registros de atividades")}
      tabIndex={rows.length && !loading ? 0 : undefined}>{!loading && rows.map(row => {
        const before = auditRecord(row.before_data);
        const after = auditRecord(row.after_data);
        const fields = Object.keys(auditFields).filter(key => (key in before || key in after) && before[key] !== after[key]);
        return <details key={row.id}>
          <summary><strong>{activityTitle(row)}</strong>
            <span>{members.find(member => member.id === row.actor_id)?.full_name ?? (row.actor_id ? t('Usuário indisponível') : t('Sistema'))}</span>
            <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString(language)}</time></summary>
          {fields.length ? <dl className="access-audit-changes">
            {fields.map(key => <div key={key}><dt>{t(auditFields[key])}</dt>
              <dd>{key in before && key in after
                ? <><span>{t("Antes:")}{' '}{displayValue(key, before[key])}</span><span>{t("Depois:")}{' '}{displayValue(key, after[key])}</span></>
                : displayValue(key, key in after ? after[key] : before[key])}</dd></div>)}
          </dl> : <p>{t("Sem detalhes adicionais para esta atividade.")}</p>}
        </details>;
      })}</div>
    {(page > 0 || hasNextPage) && <div className="access-toolbar">
      <button type="button" className="btn-flat-secondary" disabled={loading || !page} onClick={() => setPage(page - 1)}>{t("Anterior")}</button>
      <button type="button" className="btn-flat-secondary" disabled={loading || !hasNextPage} onClick={() => setPage(page + 1)}>{t("Seguinte")}</button>
    </div>}
  </>;
}
