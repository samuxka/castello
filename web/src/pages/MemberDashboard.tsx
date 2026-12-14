import { LanguageSelect, useLanguage } from '../context/LanguageContext';
import React,{useEffect,useMemo,useState} from 'react';
import { Bell, Boxes, Building2, Calendar, Clock, DollarSign, Truck, User, Users } from 'lucide-react';
import { AdminNavigation, AdminNavigationToggle, useAdminDrawer } from '../components/AdminNavigation';
import { AdminTopbar, usePanelIdentity } from '../components/AdminTopbar';
import { SettingsTabs } from '../components/SettingsTabs';
import { GoogleConnection, hasPendingGoogleConnection } from '../components/GoogleConnection';
import { UserProfilePage } from './UserProfilePage';
import { usePanelNotifications } from '../lib/panelNotifications';
import { HelpCenterPage, helpNavigation, helpPageLabels, type HelpPageId } from './HelpCenterPage';
import './memberWorkspace.css';
import { normalizeSearch, type SearchResult } from '../lib/globalSearch';
import {resolvePrivateFile} from '../lib/privateFiles';
import {toSafeExternalUrl} from '../lib/urlSafety';
import {AccessModule,client,Member,label,operations,permissionChecks,rpc} from '../lib/access';

type Row=Record<string,string|number|null>;
type ModuleHit = { module: string; page: number; id?: string };
const workPages = [
  { id: 'funcionarios', label: 'Funcionários', icon: User, modules: ['employees'] },
  { id: 'equipas', label: 'Equipas', icon: Users, modules: ['teams', 'sessions'] },
  { id: 'obras', label: 'Obras', icon: Building2, modules: ['sites', 'tasks', 'diary', 'documents', 'safety'] },
  { id: 'financeiro', label: 'Financeiro', icon: DollarSign, modules: ['finance', 'measurements'] },
  { id: 'inventario', label: 'Armazém', icon: Boxes, modules: ['inventory', 'movements'] },
  { id: 'carrinhas', label: 'Carrinhas', icon: Truck, modules: ['vehicles', 'vehicle_reports', 'vehicle_assignments', 'vehicle_items', 'maintenance'] },
  { id: 'calendario', label: 'Calendário', icon: Calendar, modules: ['calendar'] },
  { id: 'ponto', label: 'Ponto e ausências', icon: Clock, modules: ['time_entries', 'absences'] },
  { id: 'notificacoes', label: 'Notificações', icon: Bell, modules: ['notifications'] },
];
const searchFields = ['name', 'full_name', 'title', 'team_name', 'summary', 'license_plate', 'item_name',
  'employee_name', 'driver_name', 'vehicle_plate', 'description', 'address', 'email', 'job_title', 'category',
  'location', 'brand', 'model', 'event_date', 'date', 'measurement_number', 'doc_type', 'status'];
const references: Record<string, { module: string; title: string }> = {
  site_id: { module: 'sites', title: 'name' },
  employee_id: { module: 'employees', title: 'full_name' },
  leader_id: { module: 'employees', title: 'full_name' },
  vehicle_id: { module: 'vehicles', title: 'license_plate' },
  item_id: { module: 'inventory', title: 'name' },
};
const referenceLabels: Record<string, string> = {
  site_id: 'Obra', employee_id: 'Funcionário', leader_id: 'Encarregado', vehicle_id: 'Carrinha', item_id: 'Item',
};
const fieldLabel = (key: string) => referenceLabels[key] ?? label(key);
const dateFields = new Set(['date', 'period_start', 'period_end', 'performed_at', 'uploaded_at', 'recorded_at', 'timestamp']);
const moneyFields = new Set(['amount', 'paid_amount', 'measured_value', 'approved_value', 'hourly_rate', 'budget', 'cost_budget', 'contracted_value']);
const valueLabels: Record<string, string> = {
  pendente: 'Pendente', aprovado: 'Aprovado', aprovada: 'Aprovada', rejeitado: 'Rejeitado', rejeitada: 'Rejeitada',
  entrada: 'Entrada', almoco: 'Almoço', saida: 'Saída', receita: 'Receita', income: 'Receita', despesa: 'Despesa', expense: 'Despesa',
  parcial: 'Parcial', pago: 'Pago', cancelado: 'Cancelado', em_servico: 'Em serviço',
  concluida_funcionario: 'A validar', confirmada_chefe: 'Confirmada',
};
function displayValue(key: string, value: string | number | null, language: string, t: (message: string) => string) {
  if (value == null || value === '') return '—';
  if (moneyFields.has(key) && Number.isFinite(Number(value))) {
    return new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' }).format(Number(value));
  }
  if (dateFields.has(key) || key.endsWith('_date') || key.endsWith('_at')) {
    const date = new Date(String(value).length === 10 ? String(value) + 'T12:00:00' : String(value));
    if (!Number.isNaN(date.getTime())) {
      return ['recorded_at', 'timestamp'].includes(key) ? date.toLocaleString(language) : date.toLocaleDateString(language);
    }
  }
  const systemLabel = ['status', 'type', 'entry_type', 'execution_status'].includes(key) ? valueLabels[value] : undefined;
  return systemLabel ? t(systemLabel) : String(value);
}
type Prefs={theme:'dark'|'light';compact:boolean;notifications:boolean};
export function PersonalPreferences({profileId,onChange,themeRevision}:{profileId:string;onChange?:(p:Prefs)=>void;themeRevision?:number}){
  const { t } = useLanguage();
  const [prefs,setPrefs]=useState<Prefs|null>(null),[error,setError]=useState('');
  function apply(p:Prefs){setPrefs(p);document.documentElement.dataset.theme=p.theme;window.dispatchEvent(new CustomEvent('castello-personal-theme',{detail:p.theme}));onChange?.(p)}
  useEffect(()=>{let active=true;void client().from('user_preferences').select('theme,compact,notifications').eq('profile_id',profileId).maybeSingle().then(({data,error})=>{
    if(!active)return;if(error){setError(error.message);return}
    apply(data||{theme:'light',compact:false,notifications:true});
  });return ()=>{active=false}},[profileId,themeRevision]);
  async function save(next:Prefs){const {error}=await client().from('user_preferences').upsert({profile_id:profileId,...next});if(error)setError(error.message);else apply(next)}
  return <details><summary>{t("Preferências pessoais")}</summary>{prefs&&<div className="access-actions">
    <label className="access-check"><input type="checkbox" checked={prefs.notifications} onChange={e=>save({...prefs,notifications:e.target.checked})}/>{t("Mostrar notificações")}</label>
    <label className="access-check"><input type="checkbox" checked={prefs.compact} onChange={e=>save({...prefs,compact:e.target.checked})}/>{t("Vista compacta")}</label>
  </div>}<span role="status">{error}</span></details>
}
export function MemberDashboard({member}:{member:Member}){
  const { t } = useLanguage();
  const drawer = useAdminDrawer();
  const identity = usePanelIdentity(member.name, member.email, member.phone);
  const [profilePage, setProfilePage] = useState(hasPendingGoogleConnection);
  const [helpPage, setHelpPage] = useState<HelpPageId | null>(null);
  const [modules,setModules]=useState<AccessModule[]>([]),[selected,select]=useState(''),[error,setError]=useState('');
  const [loadingPages, setLoadingPages] = useState(true);
  const [hit, setHit] = useState<ModuleHit | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [index, setIndex] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchRevision, refreshSearch] = useState(0);
  const [prefs,setPrefs]=useState<Prefs>({theme:'light',compact:false,notifications:true});
  useEffect(() => { document.documentElement.dataset.theme = prefs.theme; }, [prefs.theme]);
  const [themeRevision,refreshTheme]=useState(0);
  useEffect(() => {
    let active = true;
    void rpc<AccessModule[]>('access_modules').then(catalog => {
      if (active) setModules(catalog);
    }).catch(error => {
      if (active) setError(error.message);
    }).finally(() => { if (active) setLoadingPages(false); });
    return () => { active = false; };
  }, [member]);
  const visible = useMemo(() => modules.filter(module => member.permissions.includes(module.module + '.read')
    && (prefs.notifications || module.module !== 'notifications')), [member.permissions, modules, prefs.notifications]);
  const pages = workPages.flatMap(page => {
    const tabs = page.modules.flatMap(code => visible.filter(module => module.module === code));
    return tabs.length ? [{ ...page, tabs }] : [];
  });
  function openModule(result: ModuleHit) {
    setProfilePage(false);
    setHelpPage(null);
    select(result.module);
    setHit(result);
  }

  function openHelp(page: HelpPageId) {
    setProfilePage(false);
    setHelpPage(page);
  }
  useEffect(() => {
    if (!searchOpen || !visible.length) return;
    let active = true;
    async function load() {
      setSearchLoading(true);
      const modules = await Promise.allSettled(visible.map(async module => {
        const results: SearchResult[] = [];
        for (let page = 0; page < 3 && active; page++) {
          const rows = await rpc<Row[]>('module_rows', { p_module: module.module, p_page: page });
          for (const row of rows) {
            const fields = searchFields.flatMap(key => row[key] == null ? [] : [String(row[key])]);
            if (!fields.length || row.id == null) continue;
            const id = String(row.id);
            results.push({ key: module.module + '-' + id, title: fields[0], category: module.label,
              detail: fields[1], keywords: fields.slice(2), open: () => openModule({ module: module.module, page, id }) });
          }
          if (rows.length < 100) break;
        }
        return results;
      }));
      if (active) {
        setIndex(modules.flatMap(result => result.status === 'fulfilled' ? result.value : []));
        setSearchLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [searchOpen, visible, searchRevision]);
  const currentPage = pages.find(page => page.tabs.some(module => module.module === selected)) ?? pages[0];
  const current = currentPage?.tabs.find(module => module.module === selected) ?? currentPage?.tabs[0];
  const canOpenNotifications = visible.some(module => module.module === 'notifications');
  const panelNotifications = usePanelNotifications(canOpenNotifications ? member.company_id : undefined, member.id);
  const searchResults: SearchResult[] = [
    ...helpNavigation.map(page => ({ key: page.id, title: t(page.label), category: t('Página'), open: () => openHelp(page.id) })),
    ...visible.map(module => ({ key: module.module, title: t(module.label), category: t('Página'),
      open: () => openModule({ module: module.module, page: 0 }) })),
    ...index.filter(result => visible.some(module => module.label === result.category)),
  ];
  async function toggleTheme() {
    const next = prefs.theme === 'dark' ? 'light' : 'dark';
    const { error } = await client().from('user_preferences').upsert({ profile_id: member.id, theme: next });
    if (error) setError(error.message);
    else refreshTheme(revision => revision + 1);
  }
  return <div className="app-container">
    <AdminNavigation companyName={member.company_name} items={[...pages, ...helpNavigation]}
      active={profilePage ? undefined : helpPage ?? currentPage?.id}
      drawer={drawer}
      onNavigate={id => {
        if (id === 'perguntas-frequentes' || id === 'suporte') {
          openHelp(id);
          return;
        }
        const page = pages.find(page => page.id === id);
        if (page) openModule({ module: page.tabs[0].module, page: 0 });
      }} />
    <main className="main-view main-view--with-topbar">
      <AdminTopbar title={t(profilePage ? 'Meu perfil' : helpPage ? helpPageLabels[helpPage] : currentPage?.label || 'Painel')}
        identity={identity} results={searchResults}
        theme={prefs.theme} onTheme={() => void toggleTheme()} onLogout={() => void client().auth.signOut()}
        navigationToggle={<AdminNavigationToggle drawer={drawer} />}
        unreadNotifications={panelNotifications.unread}
        onOpenNotifications={canOpenNotifications ? () => openModule({ module: 'notifications', page: 0 }) : undefined}
        onOpenProfile={() => setProfilePage(true)} onSearchOpen={() => setSearchOpen(true)} loading={searchLoading} />
      <div className="main-content-area member-workspace">
        {profilePage && <UserProfilePage identity={identity} member={member} onBack={() => setProfilePage(false)} />}
        <div className="member-profile-preferences" hidden={!profilePage}>
          <div className="content-panel access-panel">
            <PersonalPreferences profileId={member.id} onChange={setPrefs} themeRevision={themeRevision} />
          <LanguageSelect />
          </div>
          {profilePage && <GoogleConnection />}
        </div>
        {error && <p role="status">{error}</p>}
        {!profilePage && !helpPage && current?.module !== 'notifications' && panelNotifications.pendingTasks > 0 &&
          <button type="button" className="btn-flat-secondary"
            onClick={() => openModule({ module: 'notifications', page: 0 })}>
            <Bell size={16} aria-hidden="true" /> {t('Tarefas a aguardar aprovação: {tasks}', { tasks: panelNotifications.pendingTasks })}
          </button>}
        {!profilePage && (helpPage ? <HelpCenterPage page={helpPage} onNavigate={openHelp} /> : <>
          {currentPage && currentPage.tabs.length > 1 && <SettingsTabs scope="member-module" label={currentPage.label}
            tabs={currentPage.tabs.map(tab => ({ id: tab.module, label: tab.label, icon: currentPage.icon }))}
            active={current?.module ?? ''} compact onChange={module => openModule({ module, page: 0 })} />}
          {current && currentPage ? <div id={'member-module-panel-' + current.module}
          className={'access-panel member-module' + (prefs.compact ? ' compact' : '')}
          role={currentPage.tabs.length > 1 ? 'tabpanel' : undefined}
          aria-labelledby={currentPage.tabs.length > 1 ? 'member-module-tab-' + current.module : undefined}>
          <ModuleView key={current.module} module={current} member={member}
            hit={hit?.module === current.module ? hit : null}
            notificationRevision={current.module === 'notifications' ? panelNotifications.revision : undefined}
            onRecordsChanged={() => { refreshSearch(n => n + 1); panelNotifications.refresh(); }}
            onNotificationRead={panelNotifications.refresh} />
        </div> : <p role="status">{loadingPages ? t("A carregar páginas…")
          : error ? 'A lista de páginas está indisponível.' : t("Nenhuma página disponível para este cargo.")}</p>}
        </>)}
      </div>
      <footer className="app-footer"><span>Castello powered by SSO</span></footer>
    </main>
  </div>;
}
function ModuleView({ module, member, hit, onRecordsChanged, notificationRevision, onNotificationRead }: {
  module: AccessModule; member: Member; hit: ModuleHit | null; onRecordsChanged: () => void;
  notificationRevision?: string;
  onNotificationRead: () => void;
}) {
  const { t, language } = useLanguage();
  const { hasPermission } = permissionChecks(member);
  const can = (action: string) => module.operations.includes(action) && hasPermission(module.module + '.' + action);
  const [rows, setRows] = useState<Row[]>([]);
  const [page, setPage] = useState(hit?.page ?? 0);
  const [revision, reload] = useState(0);
  const [message, setMessage] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [edit, setEdit] = useState<{ action: string; row: Row } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reads, setReads] = useState<string[]>([]);
  const [lookups, setLookups] = useState<Record<string, Row[]>>({});
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupErrors, setLookupErrors] = useState<string[]>([]);
  const managesStock = module.module === 'movements' && can('manage');
  const choices: Record<string, string[]> = {
    entry_type: ['entrada', 'almoco', 'saida'], type: ['receita', 'despesa'], priority: ['baixa', 'media', 'alta', 'urgente'],
    severity: ['leve', 'moderado', 'grave', 'critico'], condition: ['novo', 'bom', 'manutencao', 'danificado'],
  };

  useEffect(() => {
    if (hit) { setPage(hit.page); setQuery(''); setStatus(''); }
  }, [hit]);

  useEffect(() => {
    if (hit?.id && page === hit.page) document.getElementById('module-result-' + hit.id)?.scrollIntoView?.({ block: 'center' });
  }, [hit, page, rows]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setRows([]);
    void rpc<Row[]>('module_rows', { p_module: module.module, p_page: page }).then(data => {
      if (active) setRows(data);
    }).catch(error => {
      if (active) setMessage(error.message);
    }).finally(() => { if (active) setLoading(false); });
    if (module.module === 'notifications') {
      void client().from('notification_reads').select('notification_id').then(({ data }) => {
        if (active) setReads((data ?? []).map(row => row.notification_id));
      });
    }
    return () => { active = false; };
  }, [module.module, page, revision, notificationRevision]);

  useEffect(() => {
    const keys = [...module.fields, ...module.editable, ...(managesStock ? ['item_id', 'vehicle_id'] : [])];
    const codes = [...new Set(keys.flatMap(key => references[key] ? [references[key].module] : []))]
      .filter(code => member.permissions.includes(code + '.read'));
    if (!codes.length) return;
    let active = true;
    setLookupLoading(true);
    setLookupErrors([]);
    void Promise.allSettled(codes.map(async code => {
      const result: Row[] = [];
      let page = 0;
      while (active) {
        const batch = await rpc<Row[]>('module_rows', { p_module: code, p_page: page++ });
        result.push(...batch);
        if (batch.length < 100) break;
      }
      return result;
    })).then(results => {
      if (!active) return;
      setLookups(Object.fromEntries(results.flatMap((result, index) =>
        result.status === 'fulfilled' ? [[codes[index], result.value]] : [])));
      setLookupErrors(codes.filter((_code, index) => results[index].status === 'rejected'));
      setLookupLoading(false);
    });
    return () => { active = false; };
  }, [module, member.permissions, managesStock, revision]);

  function fieldValue(key: string, value: Row[string]) {
    if (module.module === 'notifications' && key === 'title' && value === 'Tarefa enviada para aprovação') return t(value);
    const reference = references[key];
    if (!reference) return displayValue(key, value, language, t);
    return String(lookups[reference.module]?.find(row => String(row.id) === String(value))?.[reference.title] ?? '—');
  }

  function referenceSelect(key: string, name: string, value?: Row[string], required = false) {
    const mapping = references[key];
    const accessible = member.permissions.includes(mapping.module + '.read');
    const options = lookups[mapping.module] ?? [];
    const current = value == null ? '' : String(value);
    const unavailable = !accessible || lookupLoading || lookupErrors.includes(mapping.module);
    const hint = !accessible ? 'Acesso à lista não liberado' : lookupLoading ? 'A carregar…'
      : lookupErrors.includes(mapping.module) ? 'Lista indisponível' : 'Selecionar';
    return <select name={name} defaultValue={current} required={required} disabled={unavailable}>
      <option value="">{hint}</option>
      {current && !options.some(option => String(option.id) === current) && <option value={current}>{t("Vínculo atual")}</option>}
      {options.map(row => <option value={String(row.id)} key={row.id}>{String(row[mapping.title] ?? 'Registro')}</option>)}
    </select>;
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await action(); } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  async function mutate(action: string, row: Row, values: Record<string, unknown> = {}) {
    await rpc('module_write', { p_module: module.module, p_action: action, p_id: row.id?.toString() || null, p_data: values });
    setEdit(null);
    reload(n => n + 1);
    onRecordsChanged();
    setMessage('Alteração salva.');
  }
  async function download() {
    const result: Row[] = [];
    let batch: Row[], page = 0;
    do {
      batch = await rpc<Row[]>('module_rows', { p_module: module.module, p_export: true, p_page: page++ });
      result.push(...batch);
    } while (batch.length === 100);
    const fields = Object.keys(result[0] ?? {});
    const quote = (value: unknown) => '"' + String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""') + '"';
    const csv = [fields.map(label), ...result.map(row => fields.map(key => row[key]))].map(line => line.map(quote).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = module.module + '.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const columns = [...new Set([...module.fields, ...Object.keys(rows[0] ?? {})])].filter(key => key !== 'id');
  const editFields = edit?.action === 'register_payment' ? ['amount'] : module.editable;
  const hasActions = ['update', 'approve', 'reject', 'register_payment', 'delete'].some(can) || module.module === 'notifications';
  const statuses = [...new Set(rows.flatMap(row => row.status == null ? [] : [String(row.status)]))];
  const terms = normalizeSearch(query).split(' ').filter(Boolean);
  const filtered = rows.filter(row => {
    if (status && status !== row.status) return false;
    const haystack = normalizeSearch(columns.map(key => fieldValue(key, row[key])).join(' '));
    return terms.every(term => haystack.includes(term));
  });
  const requiredReferences = new Set(
    ['tasks', 'diary', 'sessions', 'measurements'].includes(module.module) ? ['site_id']
      : module.module === 'time_entries' ? ['employee_id']
        : ['vehicle_assignments', 'maintenance'].includes(module.module) ? ['vehicle_id'] : []
  );
  const missingRequiredReference = edit?.action === 'create' && [...requiredReferences].some(key => {
    const code = references[key].module;
    return !member.permissions.includes(code + '.read') || lookupLoading || !lookups[code]?.length;
  });
  function availableAction(action: string, row: Row) {
    if (!can(action)) return false;
    if (action === 'register_payment') return !['pago', 'cancelado'].includes(String(row.status));
    if (action === 'approve' || action === 'reject') {
      return row.status === (module.module === 'tasks' ? 'concluida_funcionario' : module.module === 'measurements' ? 'submetida' : 'pendente');
    }
    if (action === 'update' && ['tasks', 'time_entries', 'measurements'].includes(module.module)) {
      return ['pendente', 'rascunho'].includes(String(row.status));
    }
    return true;
  }
  function attach(url: string) {
    return run(async () => {
      const safe = toSafeExternalUrl(url);
      if (!safe) throw new Error('Arquivo indisponível.');
      const tab = window.open('about:blank', '_blank');
      if (tab) tab.opener = null;
      try {
        const signed = await resolvePrivateFile(safe);
        if (tab) tab.location.replace(signed);
        else location.assign(signed);
      } catch (error) { tab?.close(); throw error; }
    });
  }

  return <section aria-label={t(module.label)}>
    <div className="member-module-tools">
      <label className="member-list-search">{t("Pesquisar nesta página")}<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      {!!statuses.length && <label>{t("Estado")}<select value={status} onChange={event => setStatus(event.target.value)}>
        <option value="">{t("Todos os estados")}</option>
        {statuses.map(value => <option key={value} value={value}>{displayValue('status', value, language, t)}</option>)}
      </select></label>}
      <div className="member-module-actions">
        {can('export') && <button type="button" className="btn-flat-secondary" disabled={busy} onClick={() => void run(download)}>{t("Exportar CSV")}</button>}
        {can('create') && <button type="button" className="btn-flat-primary" disabled={busy} onClick={() => setEdit({ action: 'create', row: {} })}>{t("Novo registro")}</button>}
      </div>
    </div>

    {edit && <form className="member-module-editor" key={edit.action + edit.row.id} onSubmit={event => {
      event.preventDefault();
      const values = Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value !== ''));
      if (typeof values.recorded_at === 'string') values.recorded_at = new Date(values.recorded_at).toISOString();
      if (Object.keys(values).length) void run(() => mutate(edit.action, edit.row, values));
    }}>
      <h2>{t(operations[edit.action])}</h2>
      <div className="access-grid">{editFields.map(key => {
        let original = edit.action === 'register_payment' ? '' : String(edit.row[key] ?? '');
        const numeric = moneyFields.has(key) || ['workers_count', 'hours_worked', 'performed_km'].includes(key);
        const type = key === 'email' ? 'email' : key === 'recorded_at' ? 'datetime-local'
          : key.endsWith('_date') || dateFields.has(key) ? 'date' : numeric ? 'number' : 'text';
        if (type === 'datetime-local' && original) {
          const date = new Date(original);
          if (!Number.isNaN(date.getTime())) {
            original = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
          }
        }
        return <label key={key}>{t(fieldLabel(key))}
          {references[key] ? referenceSelect(key, key, edit.row[key], edit.action === 'create' && requiredReferences.has(key))
            : choices[key] ? <select name={key} defaultValue={key === 'type' && original === 'income' ? 'receita' : key === 'type' && original === 'expense' ? 'despesa' : original}>
              <option value="">{t("Selecionar")}</option>{choices[key].map(choice => <option key={choice} value={choice}>{displayValue(key, choice, language, t)}</option>)}
            </select>
            : <input name={key} type={type} step={numeric ? 'any' : undefined}
              defaultValue={original} />}
        </label>;
      })}</div>
      {missingRequiredReference && <p role="status">{t("Para criar este registro, o cargo precisa conseguir consultar os registros relacionados.")}</p>}
      <div className="access-actions"><button type="submit" className="btn-flat-primary" disabled={busy || missingRequiredReference}>{t("Salvar")}</button>
        <button type="button" className="btn-flat-secondary" onClick={() => setEdit(null)}>{t("Cancelar")}</button></div>
    </form>}

    {managesStock && member.permissions.includes('inventory.read') && member.permissions.includes('vehicles.read') && <details className="member-module-editor">
      <summary>{t("Movimentar estoque")}</summary><form onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void run(async () => {
          await rpc('move_vehicle_stock', { p_item: form.get('item'), p_vehicle: form.get('vehicle'),
            p_direction: form.get('direction'), p_quantity: Number(form.get('quantity')) });
          reload(n => n + 1); onRecordsChanged(); setMessage('Movimento registrado.');
        });
      }}>
        <div className="access-grid"><label>{t("Item")}{referenceSelect('item_id', 'item', null, true)}</label>
          <label>{t("Carrinha")}{referenceSelect('vehicle_id', 'vehicle', null, true)}</label>
          <label>{t("Movimento")}<select name="direction"><option value="carregar">{t("Carregar")}</option><option value="devolver">{t("Devolver")}</option></select></label>
          <label>{t("Quantidade")}<input required type="number" min="1" step="1" name="quantity" /></label></div>
        <button type="submit" className="btn-flat-primary" disabled={busy || lookupLoading || !!lookupErrors.length}>{t("Registrar movimento")}</button>
      </form>
    </details>}

    <p role="status">{message}</p>
    <div className="access-table member-module-table">
      <table className="flat-table"><thead><tr>{columns.map(key => <th key={key}>{t(fieldLabel(key))}</th>)}{hasActions && <th>{t("Ações")}</th>}</tr></thead>
        <tbody>{filtered.map(row => <tr key={row.id} id={'module-result-' + row.id}
          data-global-search-match={String(row.id) === hit?.id ? '' : undefined}>
          {columns.map(key => <td key={key}>{key === 'photos' && Array.isArray(row[key])
            ? (row[key] as unknown as string[]).map((url, index) => <button key={index} type="button" onClick={() => void attach(url)}>{t("Ver anexo")}{' '}{index + 1}</button>)
            : fieldValue(key, row[key])}</td>)}
          {hasActions && <td><div className="member-module-actions">
            {['update', 'approve', 'reject', 'register_payment', 'delete'].filter(action => availableAction(action, row)).map(action =>
              <button key={action} type="button" className="btn-flat-secondary" disabled={busy} onClick={() => {
                if (action === 'update' || action === 'register_payment') setEdit({ action, row });
                else if (action !== 'delete' || confirm('Excluir este registro?')) void run(() => mutate(action, row));
              }}>{t(operations[action])}</button>)}
            {module.module === 'notifications' && <button type="button" className="btn-flat-secondary" disabled={busy || reads.includes(String(row.id))}
              onClick={() => void run(async () => { await rpc('mark_notification_read', { p_id: row.id });
                setReads(previous => [...previous, String(row.id)]); onNotificationRead(); })}>
              {reads.includes(String(row.id)) ? t("Lida") : t("Marcar como lida")}</button>}
          </div></td>}
        </tr>)}</tbody>
      </table>
    </div>
    {loading ? <p role="status">{t("A carregar registros…")}</p> : !filtered.length && <p>{t("Nenhum registro nesta página.")}</p>}
    {(page > 0 || rows.length === 100) && <div className="member-module-pagination">
      <button type="button" className="btn-flat-secondary" disabled={!page || loading} onClick={() => setPage(page - 1)}>{t("Anterior")}</button>
      <span>{t("Página")} {page + 1}</span>
      <button type="button" className="btn-flat-secondary" disabled={rows.length < 100 || loading} onClick={() => setPage(page + 1)}>{t("Seguinte")}</button>
    </div>}
  </section>;
}
