import { useLanguage } from './context/LanguageContext';
import { hasPendingGoogleConnection } from './components/GoogleConnection';
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import {
  Boxes,
  Building2,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  DollarSign,
  ExternalLink,
  LayoutDashboard,
  Settings,
  Truck,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  applyTheme,
  deleteEmployee,
  deleteSite,

  getAbsenceJustifications,
  getAllCompanyTasks,
  getAllTimeEntries,
  getCompanyById,
  getCompanyWorkSessions,
  getCalendarEvents,
  getEmployees,
  getFinancialRecords,
  getInventoryItems,
  getSavedTheme,
  getSites,
  getTimeEntry,
  getSiteTasks,
  getSiteMeasurements,
  getTeams,
  getVehicles,
  handleGoogleAuthRedirect,
  isSupabaseConfigured,
  restoreVerifiedCompanySession,
  saveEmployee,
  saveSite,
  saveTheme,
  setActiveCompanySession,
  supabase,
  updateAbsenceJustificationStatus,
  updateEntryStatus,
  updateWorkSessionStatus,
} from './lib/supabase';
import {
  AbsenceJustification,
  Company,
  CalendarEvent,
  ConstructionSite,
  EmployeeProfile,
  EntryStatus,
  FinancialRecord,
  InventoryItem,
  SiteStatus,
  SiteTask,
  SiteMeasurement,
  SiteWorkSession,
  Team,
  ThemeColor,
  ThemeMode,
  TimeEntry,
  Vehicle,
} from './types';
import type { SiteDirectoryFilters } from './pages/SitesDirectory';

// Code-Splitting: Carregamento dinâmico (lazy) de páginas, modais e gráficos pesados sob demanda
const AuthModal = React.lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const SiteDetailPage = React.lazy(() => import('./pages/SiteDetailPage').then((m) => ({ default: m.SiteDetailPage })));
const TeamsPage = React.lazy(() => import('./pages/TeamsPage').then((m) => ({ default: m.TeamsPage })));
const ClientPortalPage = React.lazy(() => import('./pages/ClientPortalPage').then((m) => ({ default: m.ClientPortalPage })));
const FinancialPage = React.lazy(() => import('./pages/FinancialPage').then((m) => ({ default: m.FinancialPage })));
const EmployeeEditor = React.lazy(() => import('./components/EmployeeEditor').then(m => ({ default: m.EmployeeEditor })));
const SitesDirectory = React.lazy(() => import('./pages/SitesDirectory').then(m => ({ default: m.SitesDirectory })));
const EmployeeDirectory = React.lazy(() => import('./components/EmployeeDirectory').then(m => ({ default: m.EmployeeDirectory })));
const DashboardOverview = React.lazy(() => import('./components/DashboardOverview').then(m => ({ default: m.DashboardOverview })));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const InventoryPage = React.lazy(() => import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const VehiclesPage = React.lazy(() => import('./pages/VehiclesPage').then((m) => ({ default: m.VehiclesPage })));
const VehicleDetailPage = React.lazy(() => import('./pages/VehicleDetailPage').then((m) => ({ default: m.VehicleDetailPage })));
const CalendarPage = React.lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const EmployeeDetailPage = React.lazy(() => import('./pages/EmployeeDetailPage').then((m) => ({ default: m.EmployeeDetailPage })));
const PrivacyPolicyPage = React.lazy(() => import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsOfServicePage = React.lazy(() => import('./pages/TermsOfServicePage').then((m) => ({ default: m.TermsOfServicePage })));
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));

import { DashboardSkeleton, PageModuleSkeleton } from './components/Skeletons';

const PageLoadingFallback = () => <PageModuleSkeleton />;
import { EmployeeAutocompleteSelect } from './components/EmployeeAutocompleteSelect';
import { customConfirm, customAlert } from './context/DialogContext';
import { getEffectivePaidAmount, roundCents } from './lib/financialCalculations';
import { AdminTopbar, usePanelIdentity } from './components/AdminTopbar';
import { AdminNavigation, AdminNavigationToggle, useAdminDrawer, type AdminNavItem } from './components/AdminNavigation';
import { UserProfilePage } from './pages/UserProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
import { usePanelNotifications } from './lib/panelNotifications';
import { HelpCenterPage, helpNavigation, helpPageLabels, type HelpPageId } from './pages/HelpCenterPage';
import type { SearchResult } from './lib/globalSearch';

type Page =
  | 'dashboard'
  | 'funcionarios'
  | 'equipas'
  | 'obras'
  | 'financeiro'
  | 'inventario'
  | 'carrinhas'
  | 'calendario'
  | 'configuracoes'
  | 'notificacoes'
  | 'perfil'
  | HelpPageId;

const pageNames: Record<Page, string> = {
  dashboard: 'Dashboard', funcionarios: 'Funcionários', equipas: 'Equipas',
  obras: 'Obras', financeiro: 'Financeiro', inventario: 'Armazém',
  carrinhas: 'Carrinhas', calendario: 'Calendário', configuracoes: 'Configurações', perfil: 'Meu perfil',
  notificacoes: 'Notificações',
  ...helpPageLabels,
};

const ownerNavigation: AdminNavItem<Page>[] = [
  { id: 'dashboard', label: pageNames.dashboard, icon: LayoutDashboard },
  { id: 'funcionarios', label: pageNames.funcionarios, icon: User },
  { id: 'equipas', label: pageNames.equipas, icon: Users },
  { id: 'obras', label: pageNames.obras, icon: Building2 },
  { id: 'financeiro', label: pageNames.financeiro, icon: DollarSign },
  { id: 'inventario', label: pageNames.inventario, icon: Boxes },
  { id: 'carrinhas', label: pageNames.carrinhas, icon: Truck },
  { id: 'calendario', label: pageNames.calendario, icon: Calendar },
  ...helpNavigation,
  { id: 'configuracoes', label: pageNames.configuracoes, icon: Settings, placement: 'footer' },
];

interface SearchTarget {
  page: Page;
  taskId?: string;
  measurementId?: string;
  team?: Team;
  recordId?: string;
  stockId?: string;
  eventId?: string;
}

interface AdditionalSearchData {
  vehicles: Vehicle[];
  items: InventoryItem[];
  events: CalendarEvent[];
  measurements: SiteMeasurement[];
}

type PublicRoute = 'privacidade' | 'termos' | 'recuperar-senha' | 'redefinir-senha' | null;

// Captura se o hash inicial da URL veio de um link de recuperação de senha do Supabase (#...type=recovery)
let initialHashHasRecovery =
  typeof window !== 'undefined' &&
  (window.location.hash.includes('type=recovery') ||
    window.location.search.includes('type=recovery'));

function resolvePublicLegalRoute(): PublicRoute {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  const legalParam = (params.get('legal') || params.get('pagina') || '').toLowerCase();
  const hash = window.location.hash.toLowerCase();

  if (
    path === '/redefinir-senha' ||
    path === '/nova-senha' ||
    hash.includes('type=recovery') ||
    params.get('type') === 'recovery'
  ) {
    return 'redefinir-senha';
  }
  if (
    path === '/recuperar-senha' ||
    path === '/esqueci-a-senha' ||
    path === '/forgot-password' ||
    path === '/reset-password' ||
    legalParam === 'recuperar-senha'
  ) {
    return 'recuperar-senha';
  }
  if (
    path === '/privacidade' ||
    path === '/politica-de-privacidade' ||
    path === '/privacy' ||
    legalParam === 'privacidade' ||
    legalParam === 'privacy'
  ) {
    return 'privacidade';
  }
  if (
    path === '/termos' ||
    path === '/termos-de-servico' ||
    path === '/terms' ||
    legalParam === 'termos' ||
    legalParam === 'terms'
  ) {
    return 'termos';
  }
  if (initialHashHasRecovery) {
    return 'redefinir-senha';
  }
  return null;
}

import { resolvePrivateFile } from './lib/privateFiles';
import { useMember } from './lib/access';

export default function App() {
  const { t } = useLanguage();
  const drawer = useAdminDrawer();
  const [publicLegalPage, setPublicLegalPage] = useState<PublicRoute>(() =>
    resolvePublicLegalRoute()
  );

  useEffect(() => {
    const handlePopState = () => {
      setPublicLegalPage(resolvePublicLegalRoute());
    };
    window.addEventListener('popstate', handlePopState);

    const { data: authListener } =
      supabase?.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') {
          window.history.pushState({}, '', '/redefinir-senha');
          setPublicLegalPage('redefinir-senha');
        }
      }) || { data: { subscription: null } };

    return () => {
      window.removeEventListener('popstate', handlePopState);
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  // Verifica se o link é o link público do cliente (?obra=CODIGO)
  const queryParams = new URLSearchParams(window.location.search);
  const clientShareCode = queryParams.get('obra');

  if (clientShareCode) {
    return (
      <React.Suspense fallback={<PageLoadingFallback />}>
        <ClientPortalPage shareCode={clientShareCode} />
      </React.Suspense>
    );
  }

  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const member=useMember();
  const panelNotifications = usePanelNotifications(activeCompany?.id, member?.id);
  const identity = usePanelIdentity(member?.name === activeCompany?.name ? undefined : member?.name,
    member?.email || activeCompany?.owner_email, member?.phone);

  const [currentPage, setCurrentPage] = useState<Page>(() =>
    hasPendingGoogleConnection() ? 'configuracoes' : 'dashboard'
  );
  function navigatePanel(page: Page) {
    setCurrentPage(page);
    setSearchTarget(null);
    setSelectedSiteForDetail(null);
    setSelectedEmployeeForDetail(null);
    setFocusedEntry(null);
    setSelectedVehicleForDetail(null);
  }

  async function openNotificationTask(taskId: string) {
    if (!supabase || !activeCompany) throw new Error('Empresa indisponível.');
    const { data: task, error } = await supabase.from('site_tasks')
      .select('site_id').eq('id', taskId).single();
    if (error || !task) throw new Error('Tarefa indisponível.');
    const site = sites.find(item => item.id === task.site_id)
      ?? (await getSites(activeCompany.id, true)).find(item => item.id === task.site_id);
    if (!site) throw new Error('Obra indisponível.');
    navigatePanel('obras');
    setSelectedSiteForDetail(site);
    setSearchTarget({ page: 'obras', taskId });
  }

  async function openNotificationEntry(entryId: number) {
    if (!activeCompany) throw new Error('Empresa indisponível.');
    const entry = await getTimeEntry(activeCompany.id, entryId);
    const employee = employees.find(item => item.id === entry.employee_id)
      ?? (await getEmployees(activeCompany.id, true)).find(item => item.id === entry.employee_id);
    if (!employee) throw new Error('Funcionário indisponível.');
    navigatePanel('funcionarios');
    setSelectedEmployeeForDetail(employee);
    setEntries(previous => previous.map(item => item.id === entry.id ? entry : item));
    setFocusedEntry(entry);
  }

  const [returnFromProfile, setReturnFromProfile] = useState<Page>('dashboard');
  const [teamDetailTitle, setTeamDetailTitle] = useState<string | null>(null);
  const [searchTarget, setSearchTarget] = useState<SearchTarget | null>(null);
  const [searchSources, setSearchSources] = useState<{ companyId: string; loading: boolean; fetchedAt?: number; data?: AdditionalSearchData } | null>(null);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string>();
  const [selectedSiteForDetail, setSelectedSiteForDetail] = useState<ConstructionSite | null>(null);
  const [selectedEmployeeForDetail, setSelectedEmployeeForDetail] = useState<EmployeeProfile | null>(null);
  const [focusedEntry, setFocusedEntry] = useState<TimeEntry | null>(null);
  const [selectedVehicleForDetail, setSelectedVehicleForDetail] = useState<Vehicle | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [themeColor, setThemeColor] = useState<ThemeColor>(() => getSavedTheme().color);
  useEffect(() => {
    applyTheme(themeColor, theme);
  }, [themeColor, theme]);

  // Valida sessão JWT no Supabase Auth no boot (evita bypass via edição de localStorage)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const oauthCompany = await handleGoogleAuthRedirect();
      const verified = oauthCompany || (await restoreVerifiedCompanySession());
      if (!mounted) return;
      if (verified) {
        setActiveCompany(verified);
        if (verified.theme_color) {
          setThemeColor(verified.theme_color as ThemeColor);
        }
      } else {
        setActiveCompany(null);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // A cor pertence à empresa e o modo de visualização pertence ao usuário.
  useEffect(() => {
    if (activeCompany?.theme_color) setThemeColor(activeCompany.theme_color as ThemeColor);
  }, [activeCompany?.id, activeCompany?.theme_color]);

  useEffect(() => {
    setTheme('light');
    if (!member || !supabase) return;
    let active = true;
    let selected = false;
    void supabase.from('user_preferences').select('theme').eq('profile_id', member.id).maybeSingle().then(({ data }) => {
      if (active && !selected && data?.theme === 'dark') setTheme('dark');
    });
    const onTheme = (event: Event) => {
      selected = true;
      setTheme((event as CustomEvent<ThemeMode>).detail);
    };
    window.addEventListener('castello-personal-theme', onTheme);
    return () => { active = false; window.removeEventListener('castello-personal-theme', onTheme); };
  }, [member?.id]);

  const savePersonalTheme = async (mode: ThemeMode) => {
    if (member && supabase) {
      const { error } = await supabase.from('user_preferences').upsert({ profile_id: member.id, theme: mode });
      if (error) { showNotice(error.message); return; }
      window.dispatchEvent(new CustomEvent('castello-personal-theme', { detail: mode }));
    } else {
      setTheme(mode);
    }
  };
  const toggleThemeMode = () => void savePersonalTheme(theme === 'dark' ? 'light' : 'dark');

  const [sites, setSites] = useState<ConstructionSite[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [justifications, setJustifications] = useState<AbsenceJustification[]>([]);
  const [showDashboardValidation, setShowDashboardValidation] = useState(false);
  const [validationTab, setValidationTab] = useState<'pontos' | 'faltas' | 'equipas'>('pontos');
  const [companyWorkSessions, setCompanyWorkSessions] = useState<SiteWorkSession[]>([]);
  const [justifPreviewPhoto, setJustifPreviewPhoto] = useState<string | null>(null);
  const [financialRecords, setFinancialRecords] = useState<FinancialRecord[]>([]);
  const [dashboardTasks, setDashboardTasks] = useState<SiteTask[]>([]);
  const [dashboardTeams, setDashboardTeams] = useState<Team[]>([]);

  function loadSearchSources() {
    const companyId = activeCompany?.id;
    if (!companyId) return;
    const previousData = searchSources?.companyId === companyId ? searchSources : null;
    if (previousData?.loading || (previousData?.fetchedAt && Date.now() - previousData.fetchedAt < 30_000)) return;
    setSearchSources({ companyId, loading: true, data: previousData?.data });
    void Promise.allSettled([getVehicles(companyId), getInventoryItems(companyId), getCalendarEvents(companyId), getSiteMeasurements(companyId)])
      .then(([vehicles, items, events, measurements]) => {
        setSearchSources(previous => previous?.companyId === companyId ? {
          companyId, loading: false, fetchedAt: Date.now(), data: {
            vehicles: vehicles.status === 'fulfilled' ? vehicles.value : [],
            items: items.status === 'fulfilled' ? items.value : [],
            events: events.status === 'fulfilled' ? events.value : [],
            measurements: measurements.status === 'fulfilled' ? measurements.value : [],
          },
        } : previous);
      });
  }

  const extraSearch = searchSources?.companyId === activeCompany?.id ? searchSources?.data : undefined;
  const searchResults = useMemo((): SearchResult[] => {
    function navigate(target: SearchTarget, detail: { site?: ConstructionSite; employee?: EmployeeProfile; vehicle?: Vehicle } = {}) {
      setSearchTarget(target);
      setCurrentPage(target.page);
      setSelectedSiteForDetail(detail.site ?? null);
      setSelectedEmployeeForDetail(detail.employee ?? null);
      setSelectedVehicleForDetail(detail.vehicle ?? null);
    }

    const companyLoaded = !!activeCompany && loadedCompanyId === activeCompany.id;
    const companySites = companyLoaded ? sites : [];
    const siteById = new Map(companySites.map(site => [site.id, site]));
    return [
      ...Object.entries(pageNames).filter(([page]) => page !== 'perfil').map(([page, title]) => ({
        key: 'page-' + page, title: t(title), category: t('Página'),
        keywords: page === 'inventario' ? ['estoque', 'inventário'] : page === 'carrinhas' ? ['viaturas', 'frota'] : [],
        open: () => navigate({ page: page as Page }),
      })),
      ...companySites.map(site => ({
        key: 'site-' + site.id, title: site.name, category: t('Obra'), detail: site.address,
        keywords: [site.client_name, site.manager_name, site.status, site.description],
        open: () => navigate({ page: 'obras' }, { site }),
      })),
      ...(extraSearch?.measurements ?? []).flatMap(measurement => {
        const site = siteById.get(measurement.site_id);
        return site ? [{
          key: 'measurement-' + measurement.id, title: 'Auto de medição ' + measurement.measurement_number,
          category: t('Medição'), detail: site.name, keywords: [measurement.description, measurement.status],
          open: () => navigate({ page: 'obras', measurementId: measurement.id }, { site }),
        }] : [];
      }),
      ...(companyLoaded ? employees : []).map(employee => ({
        key: 'employee-' + employee.id, title: employee.full_name, category: t('Funcionário'), detail: employee.job_title,
        keywords: [employee.email],
        open: () => navigate({ page: 'funcionarios' }, { employee }),
      })),
      ...(companyLoaded ? dashboardTeams : []).map(team => ({
        key: 'team-' + team.id, title: team.name, category: t('Equipa'), detail: team.current_site_name ?? undefined,
        keywords: [team.leader_name, ...(team.specialties ?? [])],
        open: () => navigate({ page: 'equipas', team }),
      })),
      ...(companyLoaded ? dashboardTasks : []).flatMap(task => {
        const site = siteById.get(task.site_id);
        return site ? [{
          key: 'task-' + task.id, title: task.title, category: t('Tarefa'), detail: site.name,
          keywords: [task.description, task.assigned_to_name, task.assigned_team_name, task.status],
          open: () => navigate({ page: 'obras', taskId: task.id }, { site }),
        }] : [];
      }),
      ...(companyLoaded ? financialRecords : []).map(record => ({
        key: 'finance-' + record.id, title: record.title, category: t('Financeiro'),
        detail: record.entity_name || record.site_name || undefined,
        keywords: [record.description, record.invoice_number, record.category, record.type, record.status, record.due_date],
        open: () => navigate({ page: 'financeiro', recordId: record.id }),
      })),
      ...(extraSearch?.vehicles ?? []).map(vehicle => ({
        key: 'vehicle-' + vehicle.id, title: vehicle.license_plate, category: t('Carrinha'),
        detail: [vehicle.brand, vehicle.model].filter(Boolean).join(' '),
        keywords: [vehicle.assigned_driver_name, vehicle.assigned_site_name, 'viatura', 'frota'],
        open: () => navigate({ page: 'carrinhas' }, { vehicle }),
      })),
      ...(extraSearch?.items ?? []).map(item => ({
        key: 'stock-' + item.id, title: item.name, category: t('Armazém'), detail: item.location ?? undefined,
        keywords: [item.category, item.serial_number, item.supplier, item.allocated_site_name, 'inventário'],
        open: () => navigate({ page: 'inventario', stockId: item.id }),
      })),
      ...(extraSearch?.events ?? []).map(event => ({
        key: 'event-' + event.id, title: event.title, category: t('Calendário'), detail: event.event_date,
        keywords: [event.description, event.location, event.site_name, event.assigned_employee_name, 'evento', 'agenda'],
        open: () => navigate({ page: 'calendario', eventId: event.id }),
      })),
    ];
  }, [activeCompany?.id, loadedCompanyId, sites, employees, dashboardTeams, dashboardTasks, financialRecords, extraSearch, t]);

  useEffect(() => {
    if (currentPage !== 'perfil' && searchTarget?.page !== currentPage) setSearchTarget(null);
  }, [currentPage, searchTarget]);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [hideCashBalance, setHideCashBalance] = useState<boolean>(() => {
    try {
      return localStorage.getItem('castello_hide_cash_balance') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try { localStorage.setItem('castello_hide_cash_balance', String(hideCashBalance)); } catch {}
  }, [hideCashBalance]);

  const cashBalance = useMemo(() => {
    const totalPaidIncome = financialRecords
      .filter((r) => ((r.type as string) === 'income' || r.type === 'receita') && r.status !== 'cancelado')
      .reduce((acc, r) => acc + getEffectivePaidAmount(r), 0);
    const totalPaidExpense = financialRecords
      .filter((r) => ((r.type as string) === 'expense' || r.type === 'despesa') && r.status !== 'cancelado')
      .reduce((acc, r) => acc + getEffectivePaidAmount(r), 0);
    return roundCents(totalPaidIncome - totalPaidExpense);
  }, [financialRecords]);

  const [notification, setNotification] = useState<string | null>(null);
  const [deletingDirectoryItems, setDeletingDirectoryItems] = useState(false);
  const deleteInProgress = useRef(false);

  const [siteFilters, setSiteFilters] = useState<SiteDirectoryFilters>({
    search: '', status: 'all', sort: 'name-asc', view: 'table',
  });

  // Derivações memoizadas (evitam recalcular filtros/ordenações em re-renders não relacionados)
  const pendingEntries = useMemo(() => entries.filter((e) => e.status === 'pendente'), [entries]);
  const pendingJustifs = useMemo(() => justifications.filter((j) => j.status === 'pendente'), [justifications]);
  const pendingWorkSessions = useMemo(
    () => companyWorkSessions.filter((s) => s.status === 'pendente'),
    [companyWorkSessions]
  );

  const [employeeEditor, setEmployeeEditor] = useState<{ employee?: EmployeeProfile } | null>(null);
  const employeeJobs = useMemo(() => employees.map(employee => employee.job_title).filter(Boolean), [employees]);

  // Modal Obra (CRUD com autocomplete de encarregado)
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [editingSiteId, setEditingSiteId] = useState<string | undefined>();
  const [siteForm, setSiteForm] = useState({
    name: '',
    address: '',
    manager_name: '',
    manager_id: '' as string | undefined,
    status: 'ativa' as SiteStatus,
    budget: '500000',
    description: '',
    client_name: '',
    client_phone: '',
    start_date: new Date().toISOString().slice(0, 10),
    expected_end_date: '',
  });

  const loadData = async (compId?: string) => {
    const targetCompId = compId || activeCompany?.id;
    const [s, e, t, f, j, tm, ws, allTasks] = await Promise.all([
      getSites(targetCompId),
      getEmployees(targetCompId),
      getAllTimeEntries(targetCompId),
      getFinancialRecords(targetCompId),
      getAbsenceJustifications(undefined, targetCompId),
      getTeams(targetCompId),
      getCompanyWorkSessions(targetCompId),
      getAllCompanyTasks(targetCompId).catch((err) => {
        console.warn('Erro ao carregar tarefas para gráficos do dashboard:', err);
        return [] as SiteTask[];
      }),
    ]);
    setSites(s);
    setEmployees(e);
    setEntries(t);
    setFinancialRecords(f);
    setJustifications(j);
    setDashboardTeams(tm || []);
    setCompanyWorkSessions(ws || []);
    setDashboardTasks(allTasks);
    setLoadedCompanyId(targetCompId);
    setIsInitialLoading(false);

    if (selectedSiteForDetail) {
      const refreshed = s.find((x) => x.id === selectedSiteForDetail.id);
      if (refreshed) setSelectedSiteForDetail(refreshed);
    }
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!activeCompany) return;
    loadData(activeCompany.id);

    // Polling inteligente: 30s apenas quando a aba está visível + refresh ao regressar à aba
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        loadData(activeCompany.id);
      }
    }, 30000);

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        loadData(activeCompany.id);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeCompany?.id]);

  const showNotice = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 3500);
  };

  const handleLogout = () => {
    setActiveCompanySession(null);
    setActiveCompany(null);
    setSelectedSiteForDetail(null);
  };

  const handleValidateEntry = async (entryId: number, newStatus: EntryStatus) => {
    const previousEntries = entries;
    setEntries((prev) =>
      prev.map((item) => (item.id === entryId ? { ...item, status: newStatus } : item))
    );
    try {
      await updateEntryStatus(entryId, newStatus);
      setFocusedEntry(previous => previous?.id === entryId ? { ...previous, status: newStatus } : previous);
      showNotice(newStatus === 'aprovado' ? `Registo #${entryId} validado com sucesso.` : `Registo #${entryId} rejeitado.`);
    } catch (err: any) {
      setEntries(previousEntries);
      customAlert({
        title: 'Falha ao Validar Registo',
        message: 'Não foi possível guardar a alteração. O estado anterior foi restaurado: ' + (err?.message || 'Erro de rede.'),
        type: 'error',
      });
    }
  };

  const handleValidateAllEntries = async () => {
    if (pendingEntries.length === 0) return;
    const confirmed = await customConfirm({
      title: 'Validar Todos os Pontos',
      message: `Tem a certeza que deseja validar e aprovar todos os ${pendingEntries.length} registo(s) de ponto pendentes de uma só vez?`,
      type: 'confirm',
      confirmText: `Aprovar Todos (${pendingEntries.length})`,
      cancelText: 'Cancelar',
    });
    if (!confirmed) return;

    const toApprove = [...pendingEntries];
    const previousEntries = entries;
    const approveIds = new Set(toApprove.map((e) => e.id));
    setEntries((prev) =>
      prev.map((item) => (approveIds.has(item.id) ? { ...item, status: 'aprovado' } : item))
    );
    showNotice(`${toApprove.length} registos de ponto aprovados com sucesso.`);

    try {
      await Promise.all(toApprove.map((e) => updateEntryStatus(e.id, 'aprovado')));
    } catch (err: any) {
      setEntries(previousEntries);
      customAlert({
        title: 'Erro na Validação',
        message: 'Ocorreu um erro ao validar os pontos (estado restaurado): ' + (err.message || 'Tente novamente.'),
        type: 'error',
      });
    }
  };

  const handleValidateJustification = async (justifId: string, status: 'aprovada' | 'rejeitada') => {
    const previousJustifs = justifications;
    setJustifications((prev) =>
      prev.map((item) => (item.id === justifId ? { ...item, status } : item))
    );
    showNotice(
      status === 'aprovada'
        ? 'Justificativa de falta aprovada com sucesso!'
        : 'Justificativa de falta rejeitada.'
    );
    try {
      await updateAbsenceJustificationStatus(justifId, status);
    } catch (err: any) {
      setJustifications(previousJustifs);
      customAlert({
        title: 'Erro ao Atualizar Justificativa',
        message: 'Alteração revertida por falha de ligação: ' + (err?.message || 'Tente novamente.'),
        type: 'error',
      });
    }
  };

  const handleValidateWorkSession = async (sessionId: string, status: 'aprovado' | 'rejeitado') => {
    const previousSessions = companyWorkSessions;
    setCompanyWorkSessions((prev) =>
      prev.map((item) => (item.id === sessionId ? { ...item, status } : item))
    );
    showNotice(
      status === 'aprovado'
        ? 'Registo de horas da equipa aprovado com sucesso!'
        : 'Registo de horas da equipa rejeitado.'
    );
    try {
      await updateWorkSessionStatus(sessionId, status);
    } catch (err: any) {
      setCompanyWorkSessions(previousSessions);
      customAlert({
        title: 'Erro ao Validar Sessão',
        message: 'Alteração revertida por falha de ligação: ' + (err?.message || 'Tente novamente.'),
        type: 'error',
      });
    }
  };

  const handleOpenNewEmployee = () => setEmployeeEditor({});
  const handleOpenEditEmployee = (employee: EmployeeProfile) => setEmployeeEditor({ employee });

  const handleSaveEmployee = async (draft: Omit<EmployeeProfile, 'id'> & { id?: string }) => {
    const saved = await saveEmployee(draft, activeCompany?.id);
    setEmployees(previous => draft.id
      ? previous.map(employee => employee.id === saved.id ? saved : employee)
      : previous.some(employee => employee.id === saved.id) ? previous : [...previous, saved]);
    setSelectedEmployeeForDetail(previous => previous?.id === saved.id ? saved : previous);
    showNotice(t(draft.id ? 'Colaborador atualizado com sucesso.' : 'Colaborador criado com sucesso.'));
  };

  const handleDirectoryDelete = async (directory: 'employees' | 'sites', ids: string[]) => {
    const companyId = activeCompany?.id;
    if (!companyId || deleteInProgress.current) return;
    const requestedIds = new Set(ids);
    const records = directory === 'employees'
      ? employees.map(({ id, full_name }) => ({ id, name: full_name }))
      : sites;
    const targets = records.filter(item => requestedIds.has(item.id));
    if (!targets.length) return;

    deleteInProgress.current = true;
    setDeletingDirectoryItems(true);
    try {
      const confirmed = await customConfirm({
        title: t(directory === 'employees' ? 'Excluir funcionários' : 'Excluir obras'),
        message: targets.length === 1
          ? t('Deseja excluir {name}? Esta operação é permanente.', { name: targets[0].name })
          : t('Deseja excluir os {count} registos selecionados? Esta operação é permanente.', { count: targets.length }),
        type: 'danger',
        confirmText: t('Excluir'),
        cancelText: t('Cancelar'),
      });
      if (!confirmed) return;

      const remove = directory === 'employees' ? deleteEmployee : deleteSite;
      const removedIds = new Set<string>();
      const failures: string[] = [];
      for (const target of targets) {
        try {
          await remove(target.id, companyId);
          removedIds.add(target.id);
        } catch (error) {
          const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
            ? t(error.message) : t('Erro ao excluir.');
          failures.push(target.name + ' · ' + message);
        }
      }

      if (removedIds.size > 0) {
        if (directory === 'employees') {
          setEmployees(previous => previous.filter(item => !removedIds.has(item.id)));
          setSelectedEmployeeForDetail(previous => previous && removedIds.has(previous.id) ? null : previous);
        } else {
          setSites(previous => previous.filter(item => !removedIds.has(item.id)));
          setSelectedSiteForDetail(previous => previous && removedIds.has(previous.id) ? null : previous);
        }
        try {
          await loadData(companyId);
        } catch (error) {
          console.error('Erro ao atualizar dados após exclusão:', error);
        }
        showNotice(t(removedIds.size === 1 ? '1 registo excluído.' : '{count} registos excluídos.', { count: removedIds.size }));
      }
      if (failures.length) {
        await customAlert({ type: 'error', title: t('Alguns registos não puderam ser excluídos'), message: failures.join('\n') });
      }
    } finally {
      deleteInProgress.current = false;
      setDeletingDirectoryItems(false);
    }
  };

  // CRUD Obras com Select Autocomplete de Funcionários
  const handleOpenNewSite = () => {
    setEditingSiteId(undefined);
    const today = new Date().toISOString().slice(0, 10);
    const in90Days = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    setSiteForm({
      name: '',
      address: '',
      manager_name: '',
      manager_id: undefined,
      status: 'ativa',
      budget: '350000',
      description: '',
      client_name: '',
      client_phone: '',
      start_date: today,
      expected_end_date: in90Days,
    });
    setSiteModalOpen(true);
  };

  const handleOpenEditSite = (site: ConstructionSite) => {
    setEditingSiteId(site.id);
    setSiteForm({
      name: site.name,
      address: site.address,
      manager_name: site.manager_name || '',
      manager_id: site.manager_id || undefined,
      status: site.status,
      budget: String(site.budget || 0),
      description: site.description || '',
      client_name: site.client_name || '',
      client_phone: site.client_phone || '',
      start_date: site.start_date || new Date().toISOString().slice(0, 10),
      expected_end_date: site.expected_end_date || '',
    });
    setSiteModalOpen(true);
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (siteForm.start_date && siteForm.expected_end_date && siteForm.expected_end_date < siteForm.start_date) {
      customAlert({
        title: 'Datas Inconsistentes',
        message: 'A data de conclusão prevista não pode ser anterior à data de início da obra.',
        type: 'warning',
      });
      return;
    }
    await saveSite(
      {
        id: editingSiteId,
        name: siteForm.name.trim(),
        address: siteForm.address.trim(),
        manager_name: siteForm.manager_name.trim() || null,
        manager_id: siteForm.manager_id || null,
        status: siteForm.status,
        budget: parseFloat(siteForm.budget) || 0,
        description: siteForm.description.trim() || null,
        client_name: siteForm.client_name.trim() || null,
        client_phone: siteForm.client_phone.trim() || null,
        start_date: siteForm.start_date || null,
        expected_end_date: siteForm.expected_end_date || null,
      },
      activeCompany?.id
    );
    setSiteModalOpen(false);
    await loadData(activeCompany?.id);
    showNotice(editingSiteId ? 'Obra e marcos do calendário atualizados.' : 'Obra cadastrada e marcos adicionados ao calendário.');
  };

  if (publicLegalPage === 'recuperar-senha' || publicLegalPage === 'redefinir-senha') {
    return (
      <React.Suspense fallback={<PageLoadingFallback />}>
        <ResetPasswordPage
          initialMode={publicLegalPage === 'redefinir-senha' ? 'update' : 'request'}
          onBackToLogin={async () => {
            initialHashHasRecovery = false;
            window.history.pushState({}, '', '/');
            setPublicLegalPage(null);
            const verified = await restoreVerifiedCompanySession();
            if (verified) {
              setActiveCompany(verified);
            }
          }}
        />
      </React.Suspense>
    );
  }

  if (publicLegalPage === 'privacidade') {
    return (
      <React.Suspense fallback={<PageLoadingFallback />}>
        <PrivacyPolicyPage
          onBack={() => {
            window.history.pushState({}, '', '/');
            setPublicLegalPage(null);
          }}
          onOpenTerms={() => {
            window.history.pushState({}, '', '/termos');
            setPublicLegalPage('termos');
          }}
        />
      </React.Suspense>
    );
  }

  if (publicLegalPage === 'termos') {
    return (
      <React.Suspense fallback={<PageLoadingFallback />}>
        <TermsOfServicePage
          onBack={() => {
            window.history.pushState({}, '', '/');
            setPublicLegalPage(null);
          }}
          onOpenPrivacy={() => {
            window.history.pushState({}, '', '/privacidade');
            setPublicLegalPage('privacidade');
          }}
        />
      </React.Suspense>
    );
  }

  if (!activeCompany) {
    return (
      <React.Suspense fallback={<PageLoadingFallback />}>
        <AuthModal
          onSuccess={(company) => {
            setActiveCompany(company);
            setActiveCompanySession(company);
            if (company.theme_color) {
              setThemeColor(company.theme_color as ThemeColor);
            }
          }}
        />
      </React.Suspense>
    );
  }

  return (
    <div className="app-container">
      <AdminNavigation companyName={activeCompany.name} logoUrl={activeCompany.logo_url}
        items={ownerNavigation} active={currentPage === 'perfil' || currentPage === 'notificacoes' ? undefined : selectedSiteForDetail ? 'obras' : currentPage}
        drawer={drawer}
        onNavigate={navigatePanel}
      />

      <main className={currentPage === 'configuracoes' ? 'main-view' : 'main-view main-view--with-topbar'}>
        {currentPage !== 'configuracoes' && <AdminTopbar
          title={currentPage === 'perfil' || currentPage === 'notificacoes' ? t(pageNames[currentPage]) : selectedSiteForDetail?.name || selectedEmployeeForDetail?.full_name
            || (selectedVehicleForDetail && [selectedVehicleForDetail.brand, selectedVehicleForDetail.model, selectedVehicleForDetail.year].filter(Boolean).join(' '))
            || (currentPage === 'equipas' && teamDetailTitle) || t(pageNames[currentPage])}
          identity={identity} results={searchResults} onSearchOpen={loadSearchSources}
          theme={theme} onTheme={toggleThemeMode} onLogout={handleLogout}
          navigationToggle={<AdminNavigationToggle drawer={drawer} />}
          onOpenNotifications={() => navigatePanel('notificacoes')}
          unreadNotifications={panelNotifications.unread}
          onOpenProfile={() => {
            if (currentPage === 'perfil') return;
            setReturnFromProfile(currentPage);
            setCurrentPage('perfil');
          }}
          loading={isInitialLoading || (searchSources?.companyId === activeCompany.id && searchSources.loading)}
        />}
        <div className="main-content-area">
          {notification && (
            <div
              style={{
                padding: '10px 14px',
                backgroundColor: 'var(--primary-subtle)',
                border: '1px solid var(--primary-border)',
                borderRadius: 6,
                color: 'var(--primary)',
                fontSize: 13,
                fontWeight: 600,
                marginBottom: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <CheckCircle2 size={16} />
              {notification}
            </div>
          )}

          {/* CONTEÚDO PRINCIPAL COM CODE-SPLITTING E SUSPENSE */}
          <React.Suspense fallback={<PageLoadingFallback />}>
          {/* DETALHE DA OBRA (Quando o usuário clica numa obra) */}
          {currentPage === 'perfil' ? (
            <UserProfilePage identity={identity} member={member} onBack={() => setCurrentPage(returnFromProfile)} />
          ) : currentPage === 'notificacoes' ? (
            <NotificationsPage key={activeCompany.id} companyId={activeCompany.id} profileId={member?.id}
              revision={panelNotifications.revision} unread={panelNotifications.unread}
              onRead={panelNotifications.refresh} onOpenTask={openNotificationTask} onOpenEntry={openNotificationEntry} />
          ) : currentPage === 'perguntas-frequentes' || currentPage === 'suporte' ? (
            <HelpCenterPage page={currentPage} onNavigate={navigatePanel} />
          ) : selectedSiteForDetail ? (
            <SiteDetailPage
              key={selectedSiteForDetail.id}
              taskSearchId={searchTarget?.taskId}
              measurementSearchId={searchTarget?.measurementId}
              site={selectedSiteForDetail}
              employees={employees}
              financialRecords={financialRecords}
              onBack={() => { setSelectedSiteForDetail(null); setSearchTarget(null); }}
              onEdit={() => handleOpenEditSite(selectedSiteForDetail)}
              onOpenFinancialModule={() => {
                setSelectedSiteForDetail(null);
                setCurrentPage('financeiro');
              }}
              showNotice={showNotice}
              onTaskReviewed={panelNotifications.refresh}
            />
          ) : selectedEmployeeForDetail && currentPage === 'funcionarios' ? (
            <EmployeeDetailPage
              key={selectedEmployeeForDetail.id}
              employee={selectedEmployeeForDetail}
              sites={sites}
              entries={entries}
              focusedEntry={focusedEntry}
              onValidateEntry={focusedEntry ? handleValidateEntry : undefined}
              onBack={() => { setSelectedEmployeeForDetail(null); setFocusedEntry(null); }}
              onEdit={() => handleOpenEditEmployee(selectedEmployeeForDetail)}
              onEntryAdded={(newEntry) => setEntries((prev) => [newEntry, ...prev])}
              showNotice={showNotice}
            />
          ) : selectedVehicleForDetail && currentPage === 'carrinhas' ? (
            <VehicleDetailPage
              vehicle={selectedVehicleForDetail}
              sites={sites}
              employees={employees}
              companyId={activeCompany?.id}
              onBack={() => setSelectedVehicleForDetail(null)}
              onVehicleUpdated={(updated) => {
                setSelectedVehicleForDetail(updated);
              }}
              showNotice={showNotice}
            />
          ) : (
            <>
              {currentPage === 'dashboard' && (isInitialLoading ? <DashboardSkeleton /> :
                <DashboardOverview
                  companyId={activeCompany.id}
                  cashBalance={cashBalance}
                  hideCashBalance={hideCashBalance}
                  onToggleCash={() => setHideCashBalance(previous => !previous)}
                  financialRecords={financialRecords}
                  sites={sites}
                  employees={employees}
                  entries={entries}
                  pending={{ points: pendingEntries.length, absences: pendingJustifs.length, teams: pendingWorkSessions.length,
                    tasks: panelNotifications.pendingTasks }}
                  onOpenNotifications={() => navigatePanel('notificacoes')}
                  onToggleValidation={() => setShowDashboardValidation(previous => !previous)}
                  onValidateEntry={handleValidateEntry}
                  onOpenEmployee={employee => { navigatePanel('funcionarios'); setSelectedEmployeeForDetail(employee); }}
                  onOpenSite={site => { navigatePanel('obras'); setSelectedSiteForDetail(site); }}
                  onOpenSection={navigatePanel}
                  onOpenCalendar={eventId => {
                    navigatePanel('calendario');
                    if (eventId) setSearchTarget({ page: 'calendario', eventId });
                  }}
                  validationPanel={showDashboardValidation ? (
                    <div className="dashboard-validation">
                      <div
                        className="panel-header-inline"
                        style={{
                          flexShrink: 0,
                          marginBottom: 8,
                          paddingBottom: 6,
                          borderBottom: '1px solid var(--border-color)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button
                            type="button"
                            onClick={() => setValidationTab('pontos')}
                            style={{
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 700,
                              border: 'none',
                              cursor: 'pointer',
                              backgroundColor: validationTab === 'pontos' ? 'var(--primary)' : 'var(--bg-card-subtle)',
                              color: validationTab === 'pontos' ? '#ffffff' : 'var(--text-muted)',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {t('Pontos ({count})', { count: pendingEntries.length })}
                          </button>
                          <button
                            type="button"
                            onClick={() => setValidationTab('faltas')}
                            style={{
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 700,
                              border: 'none',
                              cursor: 'pointer',
                              backgroundColor: validationTab === 'faltas' ? 'var(--primary)' : 'var(--bg-card-subtle)',
                              color: validationTab === 'faltas' ? '#ffffff' : 'var(--text-muted)',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {t('Faltas ({count})', { count: pendingJustifs.length })}
                          </button>
                          <button
                            type="button"
                            onClick={() => setValidationTab('equipas')}
                            style={{
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: 11,
                              fontWeight: 700,
                              border: 'none',
                              cursor: 'pointer',
                              backgroundColor: validationTab === 'equipas' ? 'var(--primary)' : 'var(--bg-card-subtle)',
                              color: validationTab === 'equipas' ? '#ffffff' : 'var(--text-muted)',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {t('Equipas ({count})', { count: pendingWorkSessions.length })}
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {validationTab === 'pontos' && pendingEntries.length > 0 && (
                            <button
                              type="button"
                              onClick={handleValidateAllEntries}
                              className="btn-flat-success"
                              style={{
                                padding: '3px 8px',
                                fontSize: 10,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                borderRadius: 5,
                                cursor: 'pointer',
                              }}
                              title={t("Aprovar todas as picagens de ponto pendentes")}
                            >
                              <CheckCheck size={12} />{t("Validar Tudo")}
                            </button>
                          )}
                          <div
                            className={`badge-flat ${
                              (validationTab === 'pontos'
                                ? pendingEntries.length
                                : validationTab === 'faltas'
                                ? pendingJustifs.length
                                : pendingWorkSessions.length) > 0
                                ? 'warning'
                                : 'primary'
                            }`}
                            style={{ fontSize: 10, padding: '2px 6px', flexShrink: 0 }}
                          >
                            {validationTab === 'pontos'
                              ? pendingEntries.length
                              : validationTab === 'faltas'
                              ? pendingJustifs.length
                              : pendingWorkSessions.length}{' '}{t("pendente(s)")}
                          </div>
                        </div>
                      </div>

                      {/* ABA DE PICAGENS DE PONTO */}
                      {validationTab === 'pontos' ? (
                        <div
                          className="custom-scroll"
                          style={{
                            flex: 1,
                            minHeight: 0,
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            paddingRight: 6,
                            paddingBottom: 4,
                          }}
                        >
                          {entries.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--text-muted)', fontSize: 12 }}>{t("Nenhuma picagem de ponto registada.")}
                            </div>
                          ) : (
                            [...entries]
                              .sort((a, b) => {
                                if (a.status === 'pendente' && b.status !== 'pendente') return -1;
                                if (a.status !== 'pendente' && b.status === 'pendente') return 1;
                                return new Date(b.recorded_at).getTime() - new Date(a.recorded_at).getTime();
                              })
                              .slice(0, 25)
                              .map((entry) => {
                                const emp = employees.find((x) => x.id === entry.employee_id);
                                const site = sites.find((x) => x.id === entry.site_id);
                                const d = new Date(entry.recorded_at);
                                const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
                                const isPending = entry.status === 'pendente';

                                return (
                                  <div
                                    key={entry.id}
                                    style={{
                                      border: isPending ? '1px solid var(--primary-border)' : '1px solid var(--border-color)',
                                      borderRadius: 6,
                                      padding: '8px 10px',
                                      backgroundColor: isPending ? 'var(--primary-subtle)' : 'var(--bg-card-subtle)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 6,
                                      transition: 'border-color 0.15s ease',
                                      flexShrink: 0,
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                                      <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                                        {emp?.avatar_url ? (
                                          <img
                                            src={emp.avatar_url}
                                            alt={emp.full_name}
                                            width={28}
                                            height={28}
                                            loading="lazy"
                                            decoding="async"
                                            style={{
                                              width: 28,
                                              height: 28,
                                              borderRadius: '50%',
                                              objectFit: 'cover',
                                              border: '1px solid var(--border-color)',
                                              flexShrink: 0,
                                            }}
                                          />
                                        ) : (
                                          <div
                                            style={{
                                              width: 28,
                                              height: 28,
                                              borderRadius: '50%',
                                              backgroundColor: 'var(--primary)',
                                              color: '#fff',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              fontSize: 12,
                                              fontWeight: 700,
                                              flexShrink: 0,
                                            }}
                                          >
                                            {(emp?.full_name || 'C').charAt(0)}
                                          </div>
                                        )}
                                        <div style={{ minWidth: 0 }}>
                                          <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {emp?.full_name || 'Colaborador'}
                                          </div>
                                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
                                            {entry.work_date} às {timeStr} • {site ? site.name : t("Geral")}
                                          </div>
                                        </div>
                                      </div>
                                      <span
                                        className={`badge-flat ${
                                          entry.status === 'aprovado'
                                            ? 'success'
                                            : entry.status === 'rejeitado'
                                            ? 'danger'
                                            : 'warning'
                                        }`}
                                        style={{ fontSize: 9, padding: '2px 5px', flexShrink: 0 }}
                                      >
                                        {entry.status.toUpperCase()}
                                      </span>
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border-color)' }}>
                                      <span className="badge-flat primary" style={{ fontSize: 9, padding: '1px 5px' }}>
                                        {entry.entry_type.toUpperCase()}
                                      </span>

                                      {isPending ? (
                                        <div style={{ display: 'flex', gap: 4 }}>
                                          <button
                                            className="btn-flat-success"
                                            style={{ padding: '3px 6px', fontSize: 10 }}
                                            onClick={() => handleValidateEntry(entry.id, 'aprovado')}
                                            title={t("Validar Ponto")}
                                          >
                                            <Check size={11} />{t("Validar")}
                                          </button>
                                          <button
                                            className="btn-flat-danger"
                                            style={{ padding: '3px 6px', fontSize: 10 }}
                                            onClick={() => handleValidateEntry(entry.id, 'rejeitado')}
                                            title={t("Rejeitar Ponto")}
                                          >
                                            <X size={11} />{t("Rejeitar")}
                                          </button>
                                        </div>
                                      ) : (
                                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{t("Processado")}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                          )}
                        </div>
                      ) : validationTab === 'faltas' ? (
                        /* ABA DE JUSTIFICATIVAS DE FALTA */
                        <div
                          className="custom-scroll"
                          style={{
                            flex: 1,
                            minHeight: 0,
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            paddingRight: 6,
                            paddingBottom: 4,
                          }}
                        >
                          {justifications.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--text-muted)', fontSize: 12 }}>{t("Nenhuma justificativa de falta submetida.")}
                            </div>
                          ) : (
                            [...justifications]
                              .sort((a, b) => {
                                if (a.status === 'pendente' && b.status !== 'pendente') return -1;
                                if (a.status !== 'pendente' && b.status === 'pendente') return 1;
                                return new Date(b.date).getTime() - new Date(a.date).getTime();
                              })
                              .map((j) => {
                                const emp = employees.find((x) => x.id === j.employee_id);
                                const isPending = j.status === 'pendente';

                                return (
                                  <div
                                    key={j.id}
                                    style={{
                                      border: isPending ? '1px solid var(--warning)' : '1px solid var(--border-color)',
                                      borderRadius: 6,
                                      padding: '8px 10px',
                                      backgroundColor: isPending ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-card-subtle)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 6,
                                      flexShrink: 0,
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                                      <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                                        {emp?.avatar_url ? (
                                          <img
                                            src={emp.avatar_url}
                                            alt={emp.full_name}
                                            width={28}
                                            height={28}
                                            loading="lazy"
                                            decoding="async"
                                            style={{
                                              width: 28,
                                              height: 28,
                                              borderRadius: '50%',
                                              objectFit: 'cover',
                                              border: '1px solid var(--border-color)',
                                              flexShrink: 0,
                                            }}
                                          />
                                        ) : (
                                          <div
                                            style={{
                                              width: 28,
                                              height: 28,
                                              borderRadius: '50%',
                                              backgroundColor: 'var(--primary)',
                                              color: '#fff',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'center',
                                              fontSize: 12,
                                              fontWeight: 700,
                                              flexShrink: 0,
                                            }}
                                          >
                                            {(emp?.full_name || 'C').charAt(0)}
                                          </div>
                                        )}
                                        <div style={{ minWidth: 0 }}>
                                          <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {j.employee_name || emp?.full_name || 'Colaborador'}
                                          </div>
                                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>{t("Falta no dia")}{' '}{j.date.split('-').reverse().join('/')}
                                          </div>
                                        </div>
                                      </div>

                                      <span
                                        className={`badge-flat ${
                                          j.status === 'aprovada'
                                            ? 'success'
                                            : j.status === 'rejeitada'
                                            ? 'danger'
                                            : 'warning'
                                        }`}
                                        style={{ fontSize: 9, padding: '2px 5px', flexShrink: 0 }}
                                      >
                                        {j.status.toUpperCase()}
                                      </span>
                                    </div>

                                    <div style={{ fontSize: 11, color: 'var(--text-main)', lineHeight: 1.3, backgroundColor: 'var(--bg-main)', padding: '4px 6px', borderRadius: 4 }}>
                                      {j.reason}
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border-color)' }}>
                                      {j.photos && j.photos.length > 0 ? (
                                        <button
                                          type="button"
                                          onClick={() => resolvePrivateFile(j.photos[0]).then(setJustifPreviewPhoto).catch(()=>showNotice('Arquivo indisponível.'))}
                                          style={{
                                            border: 'none',
                                            background: 'none',
                                            cursor: 'pointer',
                                            padding: 0,
                                            fontSize: 10,
                                            fontWeight: 600,
                                            color: 'var(--primary)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 4,
                                          }}
                                        >{t("Ver")}{' '}{j.photos.length}{t("comprovativo(s)")}
                                        </button>
                                      ) : (
                                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{t("Sem fotos")}</span>
                                      )}

                                      {isPending ? (
                                        <div style={{ display: 'flex', gap: 4 }}>
                                          <button
                                            className="btn-flat-success"
                                            style={{ padding: '3px 6px', fontSize: 10 }}
                                            onClick={() => handleValidateJustification(j.id, 'aprovada')}
                                            title={t("Aprovar Justificativa")}
                                          >
                                            <Check size={11} />{t("Aprovar")}
                                          </button>
                                          <button
                                            className="btn-flat-danger"
                                            style={{ padding: '3px 6px', fontSize: 10 }}
                                            onClick={() => handleValidateJustification(j.id, 'rejeitada')}
                                            title={t("Rejeitar Justificativa")}
                                          >
                                            <X size={11} />{t("Rejeitar")}
                                          </button>
                                        </div>
                                      ) : (
                                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{t("Processada")}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                          )}
                        </div>
                      ) : (
                        /* ABA DE HORAS DE EQUIPA */
                        <div
                          className="custom-scroll"
                          style={{
                            flex: 1,
                            minHeight: 0,
                            overflowY: 'auto',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            paddingRight: 6,
                            paddingBottom: 4,
                          }}
                        >
                          {companyWorkSessions.length === 0 ? (
                            <div style={{ textAlign: 'center', padding: '36px 12px', color: 'var(--text-muted)', fontSize: 12 }}>{t("Nenhum registo de horas de equipa submetido.")}
                            </div>
                          ) : (
                            [...companyWorkSessions]
                              .sort((a, b) => {
                                if (a.status === 'pendente' && b.status !== 'pendente') return -1;
                                if (a.status !== 'pendente' && b.status === 'pendente') return 1;
                                return new Date(b.created_at || b.work_date).getTime() - new Date(a.created_at || a.work_date).getTime();
                              })
                              .slice(0, 25)
                              .map((sess) => {
                                const site = sites.find((x) => x.id === sess.site_id);
                                const isPending = sess.status === 'pendente';

                                return (
                                  <div
                                    key={sess.id}
                                    style={{
                                      border: isPending ? '1px solid var(--warning)' : '1px solid var(--border-color)',
                                      borderRadius: 6,
                                      padding: '8px 10px',
                                      backgroundColor: isPending ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-card-subtle)',
                                      display: 'flex',
                                      flexDirection: 'column',
                                      gap: 6,
                                      flexShrink: 0,
                                    }}
                                  >
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                                      <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                                        <div
                                          style={{
                                            width: 28,
                                            height: 28,
                                            borderRadius: '50%',
                                            backgroundColor: 'var(--primary)',
                                            color: '#fff',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: 12,
                                            fontWeight: 700,
                                            flexShrink: 0,
                                          }}
                                        >
                                          <Users size={14} />
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                          <div style={{ fontWeight: 700, fontSize: 12, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            {sess.team_name} ({sess.workers_count} trab.)
                                          </div>
                                          <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>
                                            {sess.work_date.split('-').reverse().join('/')}{t("• Por")}{' '}{sess.leader_name} • {site ? site.name : t("Obra")}
                                          </div>
                                        </div>
                                      </div>

                                      <span
                                        className={`badge-flat ${
                                          sess.status === 'aprovado'
                                            ? 'success'
                                            : sess.status === 'rejeitado'
                                            ? 'danger'
                                            : 'warning'
                                        }`}
                                        style={{ fontSize: 9, padding: '2px 5px', flexShrink: 0 }}
                                      >
                                        {(sess.status || 'pendente').toUpperCase()}
                                      </span>
                                    </div>

                                    <div style={{ fontSize: 11, color: 'var(--text-main)', lineHeight: 1.3, backgroundColor: 'var(--bg-main)', padding: '4px 6px', borderRadius: 4, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                      <span>{t("Horas:")}{' '}<strong>{sess.hours_worked}h</strong> {sess.man_hours ? `(${sess.man_hours}h-homem)` : ''}
                                      </span>
                                      {sess.description && (
                                        <span style={{ fontSize: 10, color: 'var(--text-muted)', maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                          {sess.description}
                                        </span>
                                      )}
                                    </div>

                                    <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', paddingTop: 4, borderTop: '1px solid var(--border-color)' }}>
                                      {isPending ? (
                                        <div style={{ display: 'flex', gap: 4 }}>
                                          <button
                                            className="btn-flat-success"
                                            style={{ padding: '3px 6px', fontSize: 10 }}
                                            onClick={() => handleValidateWorkSession(sess.id, 'aprovado')}
                                            title={t("Aprovar Horas da Equipa")}
                                          >
                                            <Check size={11} />{t("Aprovar")}
                                          </button>
                                          <button
                                            className="btn-flat-danger"
                                            style={{ padding: '3px 6px', fontSize: 10 }}
                                            onClick={() => handleValidateWorkSession(sess.id, 'rejeitado')}
                                            title={t("Rejeitar Horas da Equipa")}
                                          >
                                            <X size={11} />{t("Rejeitar")}
                                          </button>
                                        </div>
                                      ) : (
                                        <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{t("Processada")}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                );
                              })
                          )}
                        </div>
                      )}
                    </div>
                  ) : undefined}
                />)}

            {/* 2. PÁGINA DOS FUNCIONÁRIOS (SEM OBRA FIXA) */}
            {currentPage === 'funcionarios' && (
              <EmployeeDirectory
                employees={employees}
                entries={entries}
                onCreate={handleOpenNewEmployee}
                onOpen={setSelectedEmployeeForDetail}
                onEdit={handleOpenEditEmployee}
                deleting={deletingDirectoryItems}
                onDelete={id => handleDirectoryDelete('employees', [id])}
                onDeleteSelected={ids => handleDirectoryDelete('employees', ids)}
              />
            )}

            {/* PÁGINA DE EQUIPAS */}
            {currentPage === 'equipas' && (
              <TeamsPage
                onDetailTitleChange={setTeamDetailTitle}
                searchTeam={searchTarget?.team}
                onSearchTeamClose={() => setSearchTarget(null)}
                companyId={activeCompany.id}
                employees={employees}
                sites={sites}
                entries={entries}
                onOpenEmployee={(emp) => {
                  setSelectedEmployeeForDetail(emp);
                  setCurrentPage('funcionarios');
                }}
                onOpenSite={(site) => {
                  setSelectedSiteForDetail(site);
                  setCurrentPage('obras');
                }}
                showNotice={showNotice}
              />
            )}

            {currentPage === 'obras' && (
              <SitesDirectory sites={sites} filters={siteFilters} onFiltersChange={setSiteFilters}
                onCreate={handleOpenNewSite} onOpen={setSelectedSiteForDetail}
                onEdit={handleOpenEditSite} deleting={deletingDirectoryItems}
                onDelete={id => handleDirectoryDelete('sites', [id])}
                onDeleteSelected={ids => handleDirectoryDelete('sites', ids)} />
            )}

            {/* 4. PÁGINA DE GESTÃO FINANCEIRA DE OBRAS */}
            {currentPage === 'financeiro' && (
              <FinancialPage
                searchRecordId={searchTarget?.recordId}
                onSearchRecordCleared={() => setSearchTarget(null)}
                company={activeCompany}
                sites={sites}
                records={financialRecords}
                employees={employees}
                entries={entries}
                onRefresh={() => loadData(activeCompany.id)}
                showNotice={showNotice}
                onOpenSite={(site) => {
                  setSelectedSiteForDetail(site);
                  setCurrentPage('obras');
                }}
              />
            )}

            {/* 5. PÁGINA DE INVENTÁRIO */}
            {currentPage === 'inventario' && (
              <InventoryPage
                searchItemId={searchTarget?.stockId}
                onSearchItemCleared={() => setSearchTarget(null)}
                companyId={activeCompany.id}
                sites={sites}
                showNotice={showNotice}
              />
            )}

            {/* 6. PÁGINA DE CARRINHAS / FROTA */}
            {currentPage === 'carrinhas' && (
              <VehiclesPage
                companyId={activeCompany.id}
                sites={sites}
                employees={employees}
                onSelectVehicle={(veh) => setSelectedVehicleForDetail(veh)}
                showNotice={showNotice}
              />
            )}

            {/* 7. PÁGINA DE CALENDÁRIO / AGENDA */}
            {currentPage === 'calendario' && (
              <CalendarPage
                searchEventId={searchTarget?.eventId}
                onSearchEventHandled={() => setSearchTarget(null)}
                companyId={activeCompany.id}
                sites={sites}
                employees={employees}
                teams={dashboardTeams}
                tasks={dashboardTasks}
                justifications={justifications}
                onOpenSite={(siteId) => {
                  const found = sites.find((s) => s.id === siteId);
                  if (found) setSelectedSiteForDetail(found);
                }}
                onDataChanged={() => loadData(activeCompany.id)}
                showNotice={showNotice}
              />
            )}

            {/* 8. PÁGINA DE CONFIGURAÇÕES DA FIRMA */}
            {currentPage === 'configuracoes' && (
              <SettingsPage
                company={activeCompany}
                themeMode={theme}
                onThemeModeChange={savePersonalTheme}
                onCompanyUpdated={(updated) => {
                  setActiveCompany(updated);
                }}
                onAccountDeleted={handleLogout}
                onLogout={handleLogout}
                navigationToggle={<AdminNavigationToggle drawer={drawer} />}
                showNotice={showNotice}
              />
            )}
          </>
        )}
          </React.Suspense>
        </div>

        {/* RODAPÉ DO SITE */}
        <footer className="app-footer">
          <span>Castello powered by SSO</span>
        </footer>
      </main>

      {employeeEditor && (
        <React.Suspense fallback={<PageLoadingFallback />}>
          <EmployeeEditor employee={employeeEditor.employee} existingJobs={employeeJobs} onSave={handleSaveEmployee}
            onClose={() => setEmployeeEditor(null)} />
        </React.Suspense>
      )}

      {/* MODAL: CRIAR / EDITAR OBRA (COM AUTOCOMPLETE DE ENCARREGADO) */}
      {siteModalOpen && (
        <div className="flat-modal-backdrop">
          <div className="flat-modal-box">
            <div className="flat-modal-header">
              <h3 className="flat-modal-title">
                {editingSiteId ? t("Editar Obra") : t("Nova Obra")}
              </h3>
              <button className="btn-flat-secondary" onClick={() => setSiteModalOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveSite}>
              <div className="flat-form-grid">
                <div className="flat-form-group full">
                  <label>{t("Nome da Obra *")}</label>
                  <input
                    required
                    value={siteForm.name}
                    onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
                  />
                </div>

                <div className="flat-form-group full">
                  <label>{t("Localização / Endereço *")}</label>
                  <input
                    required
                    value={siteForm.address}
                    onChange={(e) => setSiteForm({ ...siteForm, address: e.target.value })}
                  />
                </div>

                {/* SELECT AUTOCOMPLETE DO ENCARREGADO CONFORME DIGITA */}
                <div className="flat-form-group full">
                  <label>{t("Encarregado / Responsável da Obra")}</label>
                  <EmployeeAutocompleteSelect
                    employees={employees}
                    value={siteForm.manager_name}
                    onChange={(name, id) => {
                      setSiteForm({
                        ...siteForm,
                        manager_name: name,
                        manager_id: id,
                      });
                    }}
                    placeholder={t("Digite o nome do funcionário para filtrar...")}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Estado da Obra")}</label>
                  <select
                    value={siteForm.status}
                    onChange={(e) =>
                      setSiteForm({
                        ...siteForm,
                        status: e.target.value as SiteStatus,
                      })
                    }
                  >
                    <option value="ativa">{t("Ativa")}</option>
                    <option value="pausada">{t("Pausada")}</option>
                    <option value="concluida">{t("Concluída")}</option>
                  </select>
                </div>

                <div className="flat-form-group">
                  <label>{t("Orçamento (€)")}</label>
                  <input
                    type="number"
                    value={siteForm.budget}
                    onChange={(e) => setSiteForm({ ...siteForm, budget: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Data de Início da Obra")}</label>
                  <input
                    type="date"
                    value={siteForm.start_date}
                    onChange={(e) => setSiteForm({ ...siteForm, start_date: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Conclusão Prevista (Marco)")}</label>
                  <input
                    type="date"
                    value={siteForm.expected_end_date}
                    onChange={(e) => setSiteForm({ ...siteForm, expected_end_date: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Nome do Cliente (Opcional)")}</label>
                  <input
                    value={siteForm.client_name}
                    onChange={(e) => setSiteForm({ ...siteForm, client_name: e.target.value })}
                    placeholder={t("Ex: Família Moreira")}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Telefone do Cliente")}</label>
                  <input
                    value={siteForm.client_phone}
                    onChange={(e) => setSiteForm({ ...siteForm, client_phone: e.target.value })}
                    placeholder="+351 900 000 000"
                  />
                </div>

                <div className="flat-form-group full">
                  <label>{t("Descrição da Obra")}</label>
                  <textarea
                    rows={2}
                    value={siteForm.description}
                    onChange={(e) => setSiteForm({ ...siteForm, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="flat-modal-actions">
                <button type="button" className="btn-flat-secondary" onClick={() => setSiteModalOpen(false)}>
                  {t("Cancelar")}
                </button>
                <button type="submit" className="btn-flat-primary">{t("Gravar Obra")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL LIGHTBOX: FOTO DO COMPROVATIVO DA FALTA */}
      {justifPreviewPhoto && (
        <div
          className="flat-modal-backdrop"
          style={{ zIndex: 9999 }}
          onClick={() => setJustifPreviewPhoto(null)}
        >
          <div
            style={{ position: 'relative', maxWidth: '90vw', maxHeight: '90vh' }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={justifPreviewPhoto}
              alt={t("Comprovativo Ampliado")}
              style={{
                maxWidth: '100%',
                maxHeight: '85vh',
                borderRadius: 8,
                border: '2px solid var(--border-color)',
                objectFit: 'contain',
              }}
            />
            <button
              type="button"
              onClick={() => setJustifPreviewPhoto(null)}
              style={{
                position: 'absolute',
                top: 10,
                right: 10,
                backgroundColor: 'rgba(0,0,0,0.7)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '50%',
                width: 32,
                height: 32,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>
      )}
      <SpeedInsights />
    </div>
  );
}
