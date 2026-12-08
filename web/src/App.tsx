import { useLanguage } from './context/LanguageContext';
import React, { useEffect, useState, useMemo } from 'react';
import {
  ArrowUpDown,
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
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  Filter,
  LayoutDashboard,
  LayoutGrid,
  List,
  Mail,
  Phone,
  Plus,
  Search,
  Settings,
  Trash2,
  Truck,
  Upload,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { uploadImageToCloudinary } from './lib/cloudinary';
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
// Code-Splitting: Carregamento dinâmico (lazy) de páginas, modais e gráficos pesados sob demanda
const AuthModal = React.lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
const SiteDetailPage = React.lazy(() => import('./pages/SiteDetailPage').then((m) => ({ default: m.SiteDetailPage })));
const TeamsPage = React.lazy(() => import('./pages/TeamsPage').then((m) => ({ default: m.TeamsPage })));
const ClientPortalPage = React.lazy(() => import('./pages/ClientPortalPage').then((m) => ({ default: m.ClientPortalPage })));
const FinancialPage = React.lazy(() => import('./pages/FinancialPage').then((m) => ({ default: m.FinancialPage })));
const SettingsPage = React.lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const InventoryPage = React.lazy(() => import('./pages/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const VehiclesPage = React.lazy(() => import('./pages/VehiclesPage').then((m) => ({ default: m.VehiclesPage })));
const VehicleDetailPage = React.lazy(() => import('./pages/VehicleDetailPage').then((m) => ({ default: m.VehicleDetailPage })));
const CalendarPage = React.lazy(() => import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })));
const EmployeeDetailPage = React.lazy(() => import('./pages/EmployeeDetailPage').then((m) => ({ default: m.EmployeeDetailPage })));
const PrivacyPolicyPage = React.lazy(() => import('./pages/PrivacyPolicyPage').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsOfServicePage = React.lazy(() => import('./pages/TermsOfServicePage').then((m) => ({ default: m.TermsOfServicePage })));
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })));
const AttendanceChart = React.lazy(() => import('./components/AttendanceChart').then((m) => ({ default: m.AttendanceChart })));
const DashboardCalendarCard = React.lazy(() => import('./components/DashboardCalendarCard').then((m) => ({ default: m.DashboardCalendarCard })));
const SiteProgressLineChart = React.lazy(() => import('./components/SiteProgressLineChart').then((m) => ({ default: m.SiteProgressLineChart })));
const SiteStatusDonutChart = React.lazy(() => import('./components/SiteStatusDonutChart').then((m) => ({ default: m.SiteStatusDonutChart })));

import { DashboardSkeleton, PageModuleSkeleton } from './components/Skeletons';
import { useDebounce } from './hooks/useDebounce';

const PageLoadingFallback = () => <PageModuleSkeleton />;
import { EmployeeAutocompleteSelect } from './components/EmployeeAutocompleteSelect';
import { JobTitleAutocompleteSelect } from './components/JobTitleAutocompleteSelect';
import { customConfirm, customAlert } from './context/DialogContext';
import { getEffectivePaidAmount, roundCents } from './lib/financialCalculations';
import { AdminTopbar, usePanelIdentity } from './components/AdminTopbar';
import { AdminNavigation, type AdminNavItem } from './components/AdminNavigation';
import { UserProfilePage } from './pages/UserProfilePage';
import { NotificationsPage } from './pages/NotificationsPage';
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
  | 'perfil';

const pageNames: Record<Page, string> = {
  dashboard: 'Dashboard', funcionarios: 'Funcionários', equipas: 'Equipas',
  obras: 'Obras', financeiro: 'Financeiro', inventario: 'Armazém',
  carrinhas: 'Carrinhas', calendario: 'Calendário', configuracoes: 'Configurações', perfil: 'Meu perfil',
  notificacoes: 'Notificações',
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
  { id: 'configuracoes', label: pageNames.configuracoes, icon: Settings },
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
  const { t, language } = useLanguage();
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
  const identity = usePanelIdentity(member?.name === activeCompany?.name ? undefined : member?.name,
    member?.email || activeCompany?.owner_email, member?.phone);

  const [currentPage, setCurrentPage] = useState<Page>('dashboard');
  const [returnFromProfile, setReturnFromProfile] = useState<Page>('dashboard');
  const [teamDetailTitle, setTeamDetailTitle] = useState<string | null>(null);
  const [searchTarget, setSearchTarget] = useState<SearchTarget | null>(null);
  const [searchSources, setSearchSources] = useState<{ companyId: string; loading: boolean; fetchedAt?: number; data?: AdditionalSearchData } | null>(null);
  const [loadedCompanyId, setLoadedCompanyId] = useState<string>();
  const [selectedSiteForDetail, setSelectedSiteForDetail] = useState<ConstructionSite | null>(null);
  const [selectedEmployeeForDetail, setSelectedEmployeeForDetail] = useState<EmployeeProfile | null>(null);
  const [selectedVehicleForDetail, setSelectedVehicleForDetail] = useState<Vehicle | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => getSavedTheme().mode);
  const [themeColor, setThemeColor] = useState<ThemeColor>(() => getSavedTheme().color);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 900 : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobileViewport(window.innerWidth <= 900);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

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
        if (verified.theme_mode) {
          setTheme(verified.theme_mode as ThemeMode);
        }
        applyTheme((verified.theme_color as ThemeColor) || 'azul', (verified.theme_mode as ThemeMode) || 'dark');
      } else {
        setActiveCompany(null);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Atualização em tempo real quando as propriedades da firma mudarem
  useEffect(() => {
    if (activeCompany) {
      if (activeCompany.theme_color && activeCompany.theme_color !== themeColor) {
        setThemeColor(activeCompany.theme_color as ThemeColor);
      }
      if (activeCompany.theme_mode && activeCompany.theme_mode !== theme) {
        setTheme(activeCompany.theme_mode as ThemeMode);
      }
      applyTheme(
        (activeCompany.theme_color as ThemeColor) || themeColor,
        (activeCompany.theme_mode as ThemeMode) || theme
      );
    }
  }, [activeCompany?.id, activeCompany?.theme_color, activeCompany?.theme_mode, activeCompany?.logo_url]);

  useEffect(()=>{
    if(!member || !activeCompany || !supabase)return;
    let active=true;
    void supabase.from('user_preferences').select('theme').eq('profile_id',member.id).maybeSingle().then(({data})=>{
      if(active && data?.theme)setTheme(data.theme);
    });
    const onTheme=(e:Event)=>setTheme((e as CustomEvent<ThemeMode>).detail);
    window.addEventListener('castello-personal-theme',onTheme);
    return ()=>{active=false;window.removeEventListener('castello-personal-theme',onTheme)};
  },[member?.id,activeCompany?.id,activeCompany?.theme_mode]);

  const toggleThemeMode = () => {
    const nextMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextMode);
    if(member && supabase)void supabase.from('user_preferences').upsert({profile_id:member.id,theme:nextMode}).then(({error})=>{if(error)showNotice(error.message)});
  };

  const [sites, setSites] = useState<ConstructionSite[]>([]);
  const [employees, setEmployees] = useState<EmployeeProfile[]>([]);
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [justifications, setJustifications] = useState<AbsenceJustification[]>([]);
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

  // Estados de Busca, Filtro, Ordenação e Layout para Funcionários
  const [empSearch, setEmpSearch] = useState('');
  const debouncedEmpSearch = useDebounce(empSearch, 250);
  const [empStatusFilter, setEmpStatusFilter] = useState<string>('all');
  const [empSortBy, setEmpSortBy] = useState<string>('name-asc');
  const [empViewMode, setEmpViewMode] = useState<'table' | 'cards'>('table');

  // Estados de Busca, Filtro, Ordenação e Layout para Obras
  const [siteSearch, setSiteSearch] = useState('');
  const debouncedSiteSearch = useDebounce(siteSearch, 250);
  const [siteStatusFilter, setSiteStatusFilter] = useState<string>('all');
  const [siteSortBy, setSiteSortBy] = useState<string>('name-asc');
  const [siteViewMode, setSiteViewMode] = useState<'table' | 'cards'>('table');

  // Derivações memoizadas (evitam recalcular filtros/ordenações em re-renders não relacionados)
  const pendingEntries = useMemo(() => entries.filter((e) => e.status === 'pendente'), [entries]);
  const pendingJustifs = useMemo(() => justifications.filter((j) => j.status === 'pendente'), [justifications]);
  const pendingWorkSessions = useMemo(
    () => companyWorkSessions.filter((s) => s.status === 'pendente'),
    [companyWorkSessions]
  );
  const activeSites = useMemo(() => sites.filter((s) => s.status === 'ativa'), [sites]);

  const filteredAndSortedEmployees = useMemo(() => {
    const q = debouncedEmpSearch.toLowerCase().trim();
    return employees
      .filter((emp) => {
        const matchesSearch =
          !q ||
          emp.full_name.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.job_title.toLowerCase().includes(q) ||
          (emp.phone && emp.phone.includes(q));

        const matchesStatus =
          empStatusFilter === 'all' ||
          (empStatusFilter === 'active' && emp.is_active) ||
          (empStatusFilter === 'inactive' && !emp.is_active);

        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        switch (empSortBy) {
          case 'name-asc':
            return a.full_name.localeCompare(b.full_name);
          case 'name-desc':
            return b.full_name.localeCompare(a.full_name);
          case 'rate-desc':
            return (b.hourly_rate || 0) - (a.hourly_rate || 0);
          case 'rate-asc':
            return (a.hourly_rate || 0) - (b.hourly_rate || 0);
          case 'admission-desc':
            return (b.admission_date || '').localeCompare(a.admission_date || '');
          case 'admission-asc':
            return (a.admission_date || '').localeCompare(b.admission_date || '');
          default:
            return 0;
        }
      });
  }, [employees, debouncedEmpSearch, empStatusFilter, empSortBy]);

  const filteredAndSortedSites = useMemo(() => {
    const q = debouncedSiteSearch.toLowerCase().trim();
    return sites
      .filter((site) => {
        const matchesSearch =
          !q ||
          site.name.toLowerCase().includes(q) ||
          site.share_code.toLowerCase().includes(q) ||
          site.address.toLowerCase().includes(q) ||
          (site.manager_name && site.manager_name.toLowerCase().includes(q));

        const matchesStatus =
          siteStatusFilter === 'all' || site.status === siteStatusFilter;

        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => {
        switch (siteSortBy) {
          case 'name-asc':
            return a.name.localeCompare(b.name);
          case 'name-desc':
            return b.name.localeCompare(a.name);
          case 'code-asc':
            return a.share_code.localeCompare(b.share_code);
          case 'status':
            return a.status.localeCompare(b.status);
          default:
            return 0;
        }
      });
  }, [sites, debouncedSiteSearch, siteStatusFilter, siteSortBy]);

  // Modal Funcionário (CRUD - Sem alocação fixa de obra)
  const [empModalOpen, setEmpModalOpen] = useState(false);
  const [editingEmpId, setEditingEmpId] = useState<string | undefined>();
  const [empForm, setEmpForm] = useState({
    full_name: '',
    email: '',
    access_code: '123456',
    job_title: 'Técnico de Instalações',
    phone: '',
    hourly_rate: '18.50',
    monthly_target_hours: '176',
    admission_date: new Date().toISOString().slice(0, 10),
    is_active: true,
    avatar_url: '',
  });
  const [uploadingEmpAvatar, setUploadingEmpAvatar] = useState(false);

  const handleEmpAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingEmpAvatar(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = reader.result as string;
          const url = await uploadImageToCloudinary(base64, 'castello_profiles');
          setEmpForm((prev) => ({ ...prev, avatar_url: url }));
          showNotice('Foto de perfil carregada com sucesso!');
        } catch (err: any) {
          alert('Erro ao enviar imagem: ' + (err.message || 'Tente novamente.'));
        } finally {
          setUploadingEmpAvatar(false);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setUploadingEmpAvatar(false);
      alert('Erro ao processar ficheiro de imagem.');
    }
  };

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
    showNotice(
      newStatus === 'aprovado'
        ? `Registo #${entryId} validado com sucesso.`
        : `Registo #${entryId} rejeitado.`
    );
    try {
      await updateEntryStatus(entryId, newStatus);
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

  // CRUD Funcionários (Sem obra)
  const [visibleEmployeePins, setVisibleEmployeePins] = useState<Record<string, boolean>>({});
  const toggleEmployeePinVisibility = (empId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setVisibleEmployeePins((prev) => ({ ...prev, [empId]: !prev[empId] }));
  };

  const handleOpenNewEmployee = () => {
    setEditingEmpId(undefined);
    setEmpForm({
      full_name: '',
      email: '',
      access_code: String(Math.floor(100000 + Math.random() * 900000)),
      job_title: 'Técnico de Obra',
      phone: '+351 ',
      hourly_rate: '18.50',
      monthly_target_hours: '176',
      admission_date: new Date().toISOString().slice(0, 10),
      is_active: true,
      avatar_url: '',
    });
    setEmpModalOpen(true);
  };

  const handleOpenEditEmployee = (emp: EmployeeProfile) => {
    setEditingEmpId(emp.id);
    setEmpForm({
      full_name: emp.full_name,
      email: emp.email,
      access_code: emp.access_code || '',
      job_title: emp.job_title,
      phone: emp.phone || '',
      hourly_rate: String(emp.hourly_rate),
      monthly_target_hours: String(emp.monthly_target_hours || 176),
      admission_date:
        emp.admission_date ||
        (emp.created_at ? emp.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10)),
      is_active: emp.is_active,
      avatar_url: emp.avatar_url || '',
    });
    setEmpModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveEmployee(
        {
          id: editingEmpId,
          full_name: empForm.full_name.trim(),
          email: empForm.email.trim().toLowerCase(),
          access_code: empForm.access_code.trim(),
          role: 'funcionario',
          job_title: empForm.job_title.trim(),
          phone: empForm.phone.trim() || null,
          hourly_rate: parseFloat(empForm.hourly_rate) || 0,
          monthly_target_hours: parseInt(empForm.monthly_target_hours, 10) || 176,
          admission_date: empForm.admission_date || null,
          is_active: empForm.is_active,
          avatar_url: empForm.avatar_url?.trim() || null,
        },
        activeCompany?.id
      );
      setEmpModalOpen(false);
      await loadData(activeCompany?.id);
      showNotice(editingEmpId ? 'Colaborador atualizado com sucesso.' : 'Colaborador criado com sucesso.');
    } catch (err: any) {
      console.error('Erro ao gravar colaborador:', err);
      alert('Erro ao gravar colaborador: ' + (err.message || 'Verifique os dados preenchidos.'));
    }
  };

  const handleDeleteEmployee = async (id: string) => {
    const confirmed = await customConfirm({
      title: 'Remover Colaborador',
      message: 'Tem a certeza de que deseja remover este colaborador? O histórico de registos permanecerá preservado.',
      type: 'danger',
      confirmText: 'Remover Colaborador',
      cancelText: 'Cancelar',
    });
    if (confirmed) {
      await deleteEmployee(id);
      await loadData(activeCompany?.id);
      showNotice('Colaborador removido.');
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

  const handleDeleteSite = async (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const confirmed = await customConfirm({
      title: 'Remover Obra',
      message: 'Deseja realmente remover esta obra? Todas as tarefas e dados associados deixarão de ser visíveis.',
      type: 'danger',
      confirmText: 'Remover Obra',
      cancelText: 'Cancelar',
    });
    if (confirmed) {
      await deleteSite(id);
      if (selectedSiteForDetail?.id === id) {
        setSelectedSiteForDetail(null);
      }
      await loadData(activeCompany?.id);
      showNotice('Obra removida.');
    }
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
            if (company.theme_mode) {
              setTheme(company.theme_mode as ThemeMode);
            }
            applyTheme((company.theme_color as ThemeColor) || 'azul', (company.theme_mode as ThemeMode) || 'light');
          }}
        />
      </React.Suspense>
    );
  }

  return (
    <div className="app-container">
      <AdminNavigation companyName={activeCompany.name} logoUrl={activeCompany.logo_url}
        items={ownerNavigation} active={currentPage === 'perfil' || currentPage === 'notificacoes' ? undefined : selectedSiteForDetail ? 'obras' : currentPage}
        theme={theme} onTheme={toggleThemeMode} onLogout={handleLogout}
        onNavigate={page => {
          setCurrentPage(page);
          setSearchTarget(null);
          setSelectedSiteForDetail(null);
          setSelectedEmployeeForDetail(null);
          setSelectedVehicleForDetail(null);
        }}
      />

      <main className={currentPage === 'configuracoes' ? 'main-view' : 'main-view main-view--with-topbar'}>
        {currentPage !== 'configuracoes' && <AdminTopbar
          title={currentPage === 'perfil' || currentPage === 'notificacoes' ? t(pageNames[currentPage]) : selectedSiteForDetail?.name || selectedEmployeeForDetail?.full_name
            || (selectedVehicleForDetail && [selectedVehicleForDetail.brand, selectedVehicleForDetail.model, selectedVehicleForDetail.year].filter(Boolean).join(' '))
            || (currentPage === 'equipas' && teamDetailTitle) || t(pageNames[currentPage])}
          identity={identity} results={searchResults} onSearchOpen={loadSearchSources}
          onOpenNotifications={() => setCurrentPage('notificacoes')}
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
            <NotificationsPage key={activeCompany.id} companyId={activeCompany.id} profileId={member?.id} />
          ) : selectedSiteForDetail ? (
            <SiteDetailPage
              key={selectedSiteForDetail.id}
              taskSearchId={searchTarget?.taskId}
              measurementSearchId={searchTarget?.measurementId}
              site={selectedSiteForDetail}
              employees={employees}
              financialRecords={financialRecords}
              onBack={() => { setSelectedSiteForDetail(null); setSearchTarget(null); }}
              onOpenFinancialModule={() => {
                setSelectedSiteForDetail(null);
                setCurrentPage('financeiro');
              }}
              showNotice={showNotice}
            />
          ) : selectedEmployeeForDetail && currentPage === 'funcionarios' ? (
            <EmployeeDetailPage
              employee={selectedEmployeeForDetail}
              sites={sites}
              entries={entries}
              onBack={() => setSelectedEmployeeForDetail(null)}
              onEmployeeUpdated={(updated) => {
                setSelectedEmployeeForDetail(updated);
                setEmployees(employees.map((e) => (e.id === updated.id ? updated : e)));
              }}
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
              {/* 1. DASHBOARD */}
              {currentPage === 'dashboard' && (
              <>
                {isInitialLoading ? (
                  <DashboardSkeleton />
                ) : (
                  <>
                <div className="kpi-row">
                  {/* CARD DE VALOR EM CAIXA DA EMPRESA COM BOTÃO DE OCULTAR */}
                  <div className="kpi-box" style={{ position: 'relative' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div className="kpi-label">{t("Valor em Caixa (Tesouraria)")}</div>
                      <button
                        type="button"
                        onClick={() => setHideCashBalance((prev) => !prev)}
                        className="btn-icon"
                        style={{
                          padding: 2,
                          color: 'var(--text-muted)',
                          border: 'none',
                          background: 'none',
                          cursor: 'pointer',
                        }}
                        title={hideCashBalance ? t("Mostrar valor em caixa") : t("Ocultar valor em caixa")}
                      >
                        {hideCashBalance ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                    <div
                      className="kpi-value"
                      style={{
                        color: cashBalance >= 0 ? '#10B981' : '#EF4444',
                        letterSpacing: hideCashBalance ? 3 : 'normal',
                      }}
                    >
                      {hideCashBalance
                        ? '•••••••• €'
                        : cashBalance.toLocaleString(language, { style: 'currency', currency: 'EUR' })}
                    </div>
                    <div className="kpi-detail">
                      {hideCashBalance ? t("Saldo protegido") : t("Receitas pagas menos despesas quitadas")}
                    </div>
                  </div>

                  <div className="kpi-box">
                    <div className="kpi-label">{t("Pendências por Validar")}</div>
                    <div
                      className="kpi-value"
                      style={{
                        color:
                          (pendingEntries.length + pendingJustifs.length + pendingWorkSessions.length) > 0 ? 'var(--warning)' : 'var(--text-main)',
                      }}
                    >
                      {pendingEntries.length + pendingJustifs.length + pendingWorkSessions.length}
                    </div>
                    <div className="kpi-detail">
                      {t('Pontos: {points} · Faltas: {absences} · Equipas: {teams}', { points: pendingEntries.length, absences: pendingJustifs.length, teams: pendingWorkSessions.length })}
                    </div>
                  </div>

                  <div className="kpi-box">
                    <div className="kpi-label">{t("Obras Ativas")}</div>
                    <div className="kpi-value" style={{ color: 'var(--primary)' }}>
                      {activeSites.length}
                    </div>
                    <div className="kpi-detail">{t('De {count} obras cadastradas', { count: sites.length })}</div>
                  </div>

                  <div className="kpi-box">
                    <div className="kpi-label">{t("Equipa Ativa")}</div>
                    <div className="kpi-value">{employees.length}</div>
                    <div className="kpi-detail">{t("Colaboradores registados")}</div>
                  </div>
                </div>

                {/* ================================================================== */}
                {/* 3 NOVOS GRÁFICOS DO DASHBOARD CONFORME HIERARQUIA SOLICITADA       */}
                {/* ================================================================== */}
                <React.Suspense fallback={<div className="content-panel" style={{ minHeight: 260 }} />}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 20, marginBottom: 24 }}>
                    {/* 1. GRÁFICO PRINCIPAL EM DESTAQUE: EVOLUÇÃO DAS OBRAS (LINE CHART) */}
                    <SiteProgressLineChart sites={sites} tasks={dashboardTasks} />

                    {/* 2. GRÁFICO SECUNDÁRIO: DISTRIBUIÇÃO DAS OBRAS POR ESTADO */}
                    <SiteStatusDonutChart
                      sites={sites}
                      onSelectSite={(site) => {
                        setSelectedSiteForDetail(site);
                        setCurrentPage('obras');
                      }}
                    />
                  </div>
                </React.Suspense>

                {/* PAINEL OPERACIONAL: ASSIDUIDADE + VALIDAÇÃO DE PONTOS + AGENDA (SEM BURACOS) */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
                    gap: 20,
                    alignItems: 'stretch',
                  }}
                >
                  {/* 1. Assiduidade da Equipa */}
                  <React.Suspense fallback={<div className="content-panel" style={{ margin: 0, height: 275 }} />}>
                    <AttendanceChart employees={employees} entries={entries} />
                  </React.Suspense>

                  {/* 2. Card Compacto de Validação de Pontos & Justificativas de Falta */}
                  <div
                    className="content-panel"
                    style={{
                      margin: 0,
                      height: 275,
                      maxHeight: 275,
                      display: 'flex',
                      flexDirection: 'column',
                      overflow: 'hidden',
                      boxSizing: 'border-box',
                    }}
                  >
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

                    {/* 3. Card do Calendário de Próximos Eventos */}
                    <React.Suspense fallback={<div className="content-panel skeleton-block" style={{ margin: 0, height: 275 }} />}>
                      <DashboardCalendarCard
                        companyId={activeCompany.id}
                        sites={sites}
                        employees={employees}
                        onOpenCalendar={() => setCurrentPage('calendario')}
                      />
                    </React.Suspense>
                </div>
                  </>
                )}
              </>
            )}

            {/* 2. PÁGINA DOS FUNCIONÁRIOS (SEM OBRA FIXA) */}
            {currentPage === 'funcionarios' && (
              <>
                <div className="view-header view-header--actions">
                  <button className="btn-flat-primary" onClick={handleOpenNewEmployee}>
                    <Plus size={16} />
                    {t("Novo Funcionário")}
                  </button>
                </div>

                {/* Barra de Pesquisa, Filtro, Ordenação e Layout de Funcionários */}
                <div
                  className="content-panel"
                  style={{
                    padding: '12px 16px',
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 240 }}>
                    <div style={{ position: 'relative', width: '100%', maxWidth: 360, display: 'flex', alignItems: 'center' }}>
                      <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12 }} />
                      <input
                        type="text"
                        placeholder={t("Pesquisar por nome, cargo, e-mail...")}
                        value={empSearch}
                        onChange={(e) => setEmpSearch(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 12px 8px 36px',
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-card-subtle)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-main)',
                          fontSize: 13,
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {/* Filtro de Estado */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Filter size={15} color="var(--text-muted)" />
                      <select
                        value={empStatusFilter}
                        onChange={(e) => setEmpStatusFilter(e.target.value)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-card-subtle)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-main)',
                          fontSize: 13,
                        }}
                      >
                        <option value="all">{t("Todos os Estados")}</option>
                        <option value="active">{t("Apenas Ativos")}</option>
                        <option value="inactive">{t("Apenas Inativos")}</option>
                      </select>
                    </div>

                    {/* Ordenação (Sort By) */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <ArrowUpDown size={15} color="var(--text-muted)" />
                      <select
                        value={empSortBy}
                        onChange={(e) => setEmpSortBy(e.target.value)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-card-subtle)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-main)',
                          fontSize: 13,
                        }}
                      >
                        <option value="name-asc">{t("Nome (A - Z)")}</option>
                        <option value="name-desc">{t("Nome (Z - A)")}</option>
                        <option value="rate-desc">{t("Taxa Horária (€ Maior)")}</option>
                        <option value="rate-asc">{t("Taxa Horária (€ Menor)")}</option>
                        <option value="admission-desc">{t("Admissão (Mais Recente)")}</option>
                        <option value="admission-asc">{t("Admissão (Mais Antiga)")}</option>
                      </select>
                    </div>

                    {/* Alternância de Visualização: Cards vs Lista (Oculto no Mobile) */}
                    <div
                      className="view-mode-toggle-desktop"
                      style={{
                        display: 'flex',
                        border: '1px solid var(--border-color)',
                        borderRadius: 8,
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setEmpViewMode('table')}
                        style={{
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          backgroundColor: empViewMode === 'table' ? 'var(--primary)' : 'transparent',
                          color: empViewMode === 'table' ? '#ffffff' : 'var(--text-muted)',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <List size={14} />{t("Lista")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEmpViewMode('cards')}
                        style={{
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          backgroundColor: empViewMode === 'cards' ? 'var(--primary)' : 'transparent',
                          color: empViewMode === 'cards' ? '#ffffff' : 'var(--text-muted)',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <LayoutGrid size={14} />{t("Cards")}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Exibição em Tabela ou em Cards */}
                {empViewMode === 'table' && !isMobileViewport ? (
                  <div className="content-panel">
                    <div className="flat-table-wrap">
                      <table className="flat-table">
                        <thead>
                          <tr>
                            <th>{t("Nome")}</th>
                            <th>{t("Cargo")}</th>
                            <th>{t("Acesso App (Email / PIN)")}</th>
                            <th>{t("Contacto")}</th>
                            <th>{t("Taxa Horária (€)")}</th>
                            <th style={{ textAlign: 'right' }}>{t("Ações")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAndSortedEmployees.length === 0 ? (
                            <tr>
                              <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>{t("Nenhum colaborador encontrado com os filtros selecionados.")}
                              </td>
                            </tr>
                          ) : (
                            filteredAndSortedEmployees.map((emp) => (
                              <tr
                                key={emp.id}
                                onClick={() => setSelectedEmployeeForDetail(emp)}
                                style={{ cursor: 'pointer' }}
                                title={t("Clique para ver ficha completa e histórico")}
                              >
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                    {emp.avatar_url ? (
                                      <img
                                        src={emp.avatar_url}
                                        alt={emp.full_name}
                                        width={36}
                                        height={36}
                                        loading="lazy"
                                        decoding="async"
                                        style={{
                                          width: 36,
                                          height: 36,
                                          borderRadius: '50%',
                                          objectFit: 'cover',
                                          border: '2px solid var(--border-color)',
                                          flexShrink: 0,
                                        }}
                                      />
                                    ) : (
                                      <div
                                        style={{
                                          width: 36,
                                          height: 36,
                                          borderRadius: '50%',
                                          backgroundColor: 'var(--primary-subtle)',
                                          color: 'var(--primary)',
                                          display: 'flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          fontSize: 14,
                                          fontWeight: 700,
                                          flexShrink: 0,
                                        }}
                                      >
                                        {emp.full_name.charAt(0)}
                                      </div>
                                    )}
                                    <div>
                                      <div style={{ fontWeight: 600 }}>{emp.full_name}</div>
                                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t("Admissão:")}{' '}{emp.admission_date ? emp.admission_date.split('-').reverse().join('/') : (emp.created_at ? emp.created_at.slice(0, 10).split('-').reverse().join('/') : '-')}{t("• Meta:")}{' '}{emp.monthly_target_hours}{t("h/mês")}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  <span className="badge-flat primary">
                                    {emp.job_title}
                                  </span>
                                </td>
                                <td>
                                  <div>{emp.email}</div>
                                  <div
                                    style={{
                                      fontSize: 11,
                                      color: 'var(--text-muted)',
                                      marginTop: 2,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 6,
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <span>
                                      PIN:{' '}
                                      <strong style={{ color: 'var(--primary)', fontFamily: 'monospace', letterSpacing: 0.5 }}>
                                        {visibleEmployeePins[emp.id] ? emp.access_code : '••••••'}
                                      </strong>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={(e) => toggleEmployeePinVisibility(emp.id, e)}
                                      title={visibleEmployeePins[emp.id] ? t("Ocultar PIN") : t("Mostrar PIN")}
                                      style={{
                                        background: 'transparent',
                                        border: 'none',
                                        padding: 2,
                                        cursor: 'pointer',
                                        color: 'var(--text-muted)',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      {visibleEmployeePins[emp.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                                    </button>
                                  </div>
                                </td>
                                <td>{emp.phone || 'Sem registo'}</td>
                                <td style={{ fontWeight: 600 }}>
                                  {Number(emp.hourly_rate).toFixed(2)} €/h
                                </td>
                                <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                  <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'flex-end' }}>
                                    <button
                                      className="btn-flat-primary"
                                      style={{ padding: '4px 8px', fontSize: 11 }}
                                      onClick={() => setSelectedEmployeeForDetail(emp)}
                                    >{t("Ver Ficha")}
                                    </button>
                                    <button
                                      className="btn-flat-secondary"
                                      onClick={() => handleOpenEditEmployee(emp)}
                                      title={t("Editar rápido")}
                                    >
                                      <Edit2 size={13} />
                                    </button>
                                    <button
                                      className="btn-flat-danger"
                                      onClick={() => handleDeleteEmployee(emp.id)}
                                      title={t("Excluir")}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  /* Modo Cards para Funcionários */
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                    {filteredAndSortedEmployees.length === 0 ? (
                      <div className="content-panel" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)', gridColumn: '1 / -1' }}>{t("Nenhum colaborador encontrado com os filtros selecionados.")}
                      </div>
                    ) : (
                      filteredAndSortedEmployees.map((emp) => (
                        <div
                          key={emp.id}
                          className="content-panel"
                          style={{
                            padding: 20,
                            borderRadius: 10,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: 14,
                            cursor: 'pointer',
                            transition: 'border-color 0.15s, transform 0.15s',
                          }}
                          onClick={() => setSelectedEmployeeForDetail(emp)}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                              {emp.avatar_url ? (
                                <img
                                  src={emp.avatar_url}
                                  alt={emp.full_name}
                                  width={48}
                                  height={48}
                                  loading="lazy"
                                  decoding="async"
                                  style={{
                                    width: 48,
                                    height: 48,
                                    borderRadius: '50%',
                                    objectFit: 'cover',
                                    border: '2px solid var(--border-color)',
                                    flexShrink: 0,
                                  }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: 48,
                                    height: 48,
                                    borderRadius: '50%',
                                    backgroundColor: 'var(--primary)',
                                    color: '#FFFFFF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    fontSize: 18,
                                    fontWeight: 800,
                                    flexShrink: 0,
                                  }}
                                >
                                  {emp.full_name.charAt(0)}
                                </div>
                              )}
                              <span
                                className={`badge-flat ${emp.is_active ? 'success' : 'danger'}`}
                                style={{ fontSize: 10, fontWeight: 700 }}
                              >
                                {emp.is_active ? t("ATIVO") : t("INATIVO")}
                              </span>
                            </div>

                            <h3 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 4px', color: 'var(--text-main)' }}>
                              {emp.full_name}
                            </h3>
                            <span className="badge-flat primary" style={{ fontSize: 11, display: 'inline-block', marginBottom: 12 }}>
                              {emp.job_title}
                            </span>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Mail size={13} color="var(--primary)" />
                                <span style={{ color: 'var(--text-main)' }}>{emp.email}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <Phone size={13} color="var(--primary)" />
                                <span>{emp.phone || 'Sem telefone'}</span>
                              </div>
                              <div
                                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>{t("PIN App:")}{' '}
                                  <strong style={{ color: 'var(--primary)', fontFamily: 'monospace', letterSpacing: 0.5 }}>
                                    {visibleEmployeePins[emp.id] ? emp.access_code : '••••••'}
                                  </strong>
                                  <button
                                    type="button"
                                    onClick={(e) => toggleEmployeePinVisibility(emp.id, e)}
                                    title={visibleEmployeePins[emp.id] ? t("Ocultar PIN") : t("Mostrar PIN")}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      padding: 2,
                                      cursor: 'pointer',
                                      color: 'var(--text-muted)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    {visibleEmployeePins[emp.id] ? <EyeOff size={13} /> : <Eye size={13} />}
                                  </button>
                                </span>
                                <span>•</span>
                                <span>{t("Taxa:")}{' '}<strong style={{ color: 'var(--text-main)' }}>{Number(emp.hourly_rate).toFixed(2)} €/h</strong></span>
                              </div>
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              borderTop: '1px solid var(--border-color)',
                              paddingTop: 12,
                              marginTop: 4,
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              className="btn-flat-primary"
                              style={{ padding: '6px 12px', fontSize: 12, fontWeight: 600 }}
                              onClick={() => setSelectedEmployeeForDetail(emp)}
                            >{t("Ver Ficha")}
                            </button>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                type="button"
                                className="btn-flat-secondary"
                                style={{ padding: '6px 8px' }}
                                onClick={() => handleOpenEditEmployee(emp)}
                                title={t("Editar")}
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                className="btn-flat-danger"
                                style={{ padding: '6px 8px' }}
                                onClick={() => handleDeleteEmployee(emp.id)}
                                title={t("Excluir")}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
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

            {/* 3. PÁGINA DE OBRAS (CLIQUE PARA ABRIR PÁGINA DA OBRA) */}
            {currentPage === 'obras' && (
              <>
                <div className="view-header view-header--actions">
                  <button className="btn-flat-primary" onClick={handleOpenNewSite}>
                    <Plus size={16} />
                    {t("Nova Obra")}
                  </button>
                </div>

                {/* Barra de Pesquisa, Filtro, Ordenação e Layout de Obras */}
                <div
                  className="content-panel"
                  style={{
                    padding: '12px 16px',
                    marginBottom: 16,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 240 }}>
                    <div style={{ position: 'relative', width: '100%', maxWidth: 360, display: 'flex', alignItems: 'center' }}>
                      <Search size={15} color="var(--text-muted)" style={{ position: 'absolute', left: 12 }} />
                      <input
                        type="text"
                        placeholder={t("Pesquisar por nome, código, morada...")}
                        value={siteSearch}
                        onChange={(e) => setSiteSearch(e.target.value)}
                        style={{
                          width: '100%',
                          padding: '8px 12px 8px 36px',
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-card-subtle)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-main)',
                          fontSize: 13,
                        }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    {/* Filtro de Estado */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Filter size={15} color="var(--text-muted)" />
                      <select
                        value={siteStatusFilter}
                        onChange={(e) => setSiteStatusFilter(e.target.value)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-card-subtle)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-main)',
                          fontSize: 13,
                        }}
                      >
                        <option value="all">{t("Todos os Estados")}</option>
                        <option value="ativa">{t("Apenas Ativas")}</option>
                        <option value="pausada">{t("Apenas Pausadas")}</option>
                        <option value="concluida">{t("Apenas Concluídas")}</option>
                      </select>
                    </div>

                    {/* Ordenação (Sort By) */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <ArrowUpDown size={15} color="var(--text-muted)" />
                      <select
                        value={siteSortBy}
                        onChange={(e) => setSiteSortBy(e.target.value)}
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-card-subtle)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-main)',
                          fontSize: 13,
                        }}
                      >
                        <option value="name-asc">{t("Nome (A - Z)")}</option>
                        <option value="name-desc">{t("Nome (Z - A)")}</option>
                        <option value="code-asc">{t("Código da Obra")}</option>
                        <option value="status">{t("Estado da Obra")}</option>
                      </select>
                    </div>

                    {/* Alternância de Visualização: Cards vs Lista (Oculto no Mobile) */}
                    <div
                      className="view-mode-toggle-desktop"
                      style={{
                        display: 'flex',
                        border: '1px solid var(--border-color)',
                        borderRadius: 8,
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSiteViewMode('table')}
                        style={{
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          backgroundColor: siteViewMode === 'table' ? 'var(--primary)' : 'transparent',
                          color: siteViewMode === 'table' ? '#ffffff' : 'var(--text-muted)',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <List size={14} />{t("Lista")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSiteViewMode('cards')}
                        style={{
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          backgroundColor: siteViewMode === 'cards' ? 'var(--primary)' : 'transparent',
                          color: siteViewMode === 'cards' ? '#ffffff' : 'var(--text-muted)',
                          border: 'none',
                          cursor: 'pointer',
                        }}
                      >
                        <LayoutGrid size={14} />{t("Cards")}
                      </button>
                    </div>
                  </div>
                </div>

                {siteViewMode === 'table' && !isMobileViewport ? (
                  <div className="content-panel">
                    <div className="flat-table-wrap">
                      <table className="flat-table">
                        <thead>
                          <tr>
                            <th>{t("Código")}</th>
                            <th>{t("Nome da Obra")}</th>
                            <th>{t("Localização")}</th>
                            <th>{t("Encarregado")}</th>
                            <th style={{ textAlign: 'center', width: 70 }}>{t("Estado")}</th>
                            <th style={{ textAlign: 'right' }}>{t("Ações")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAndSortedSites.length === 0 ? (
                            <tr>
                              <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>{t("Nenhuma obra encontrada com os filtros selecionados.")}
                              </td>
                            </tr>
                          ) : (
                            filteredAndSortedSites.map((site) => (
                              <tr
                                key={site.id}
                                style={{ cursor: 'pointer' }}
                                onClick={() => setSelectedSiteForDetail(site)}
                              >
                                <td>
                                  <span className="badge-flat primary" style={{ fontFamily: 'monospace' }}>
                                    {site.share_code}
                                  </span>
                                </td>
                                <td>
                                  <div style={{ fontWeight: 700, color: 'var(--primary)' }}>
                                    {site.name} →
                                  </div>
                                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{t("Clique para abrir tarefas e diário")}
                                  </div>
                                </td>
                                <td>{site.address}</td>
                                <td>{site.manager_name || 'Sem encarregado'}</td>
                                <td style={{ textAlign: 'center' }}>
                                  <span
                                    title={site.status === 'ativa' ? t("Ativa") : site.status === 'pausada' ? t("Pausada") : t("Concluída")}
                                    style={{
                                      width: 14,
                                      height: 14,
                                      borderRadius: '50%',
                                      backgroundColor:
                                        site.status === 'ativa'
                                          ? '#10B981'
                                          : site.status === 'pausada'
                                          ? '#F59E0B'
                                          : '#64748B',
                                      boxShadow:
                                        site.status === 'ativa'
                                          ? '0 0 8px rgba(16, 185, 129, 0.65)'
                                          : site.status === 'pausada'
                                          ? '0 0 8px rgba(245, 158, 11, 0.65)'
                                          : 'none',
                                      display: 'inline-block',
                                      cursor: 'help',
                                    }}
                                  />
                                </td>
                                <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                  <div style={{ display: 'inline-flex', gap: 6, justifyContent: 'flex-end' }}>
                                    <button
                                      className="btn-flat-secondary"
                                      onClick={() => handleOpenEditSite(site)}
                                    >
                                      <Edit2 size={13} />
                                      {t("Editar")}
                                    </button>
                                    <button
                                      className="btn-flat-danger"
                                      onClick={(e) => handleDeleteSite(site.id, e)}
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                      gap: 16,
                    }}
                  >
                    {filteredAndSortedSites.length === 0 ? (
                      <div
                        className="content-panel"
                        style={{
                          gridColumn: '1 / -1',
                          textAlign: 'center',
                          padding: 32,
                          color: 'var(--text-muted)',
                        }}
                      >{t("Nenhuma obra encontrada com os filtros selecionados.")}
                      </div>
                    ) : (
                      filteredAndSortedSites.map((site) => (
                        <div
                          key={site.id}
                          className="content-panel"
                          style={{
                            margin: 0,
                            padding: '16px 18px',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: 14,
                            cursor: 'pointer',
                            transition: 'border-color 0.2s ease, transform 0.15s ease',
                          }}
                          onClick={() => setSelectedSiteForDetail(site)}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                              <span className="badge-flat primary" style={{ fontFamily: 'monospace', fontSize: 11 }}>
                                #{site.share_code}
                              </span>
                              <span
                                className={`badge-flat ${
                                  site.status === 'ativa'
                                    ? 'success'
                                    : site.status === 'pausada'
                                    ? 'warning'
                                    : 'primary'
                                }`}
                                style={{ fontSize: 11 }}
                              >
                                {site.status.toUpperCase()}
                              </span>
                            </div>

                            <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--text-main)', marginBottom: 6 }}>
                              {site.name}
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>
                              <Building2 size={13} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {site.address}
                              </span>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--text-muted)' }}>
                              <User size={13} />
                              <span>{site.manager_name || 'Sem encarregado definido'}</span>
                            </div>
                          </div>

                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              paddingTop: 12,
                              borderTop: '1px solid var(--border-color)',
                            }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--primary)' }}>{t("Abrir Obra →")}
                            </span>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button
                                className="btn-flat-secondary"
                                style={{ padding: '4px 8px', fontSize: 11 }}
                                onClick={() => handleOpenEditSite(site)}
                              >
                                <Edit2 size={12} />
                                {t("Editar")}
                              </button>
                              <button
                                className="btn-flat-danger"
                                style={{ padding: '4px 8px', fontSize: 11 }}
                                onClick={(e) => handleDeleteSite(site.id, e)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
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
                onCompanyUpdated={(updated) => {
                  setActiveCompany(updated);
                }}
                onAccountDeleted={handleLogout}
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

      {/* MODAL: CRIAR / EDITAR FUNCIONÁRIO (SEM OBRA) */}
      {empModalOpen && (
        <div className="flat-modal-backdrop">
          <div className="flat-modal-box">
            <div className="flat-modal-header">
              <h3 className="flat-modal-title">
                {editingEmpId ? t("Editar Colaborador") : t("Novo Colaborador")}
              </h3>
              <button className="btn-flat-secondary" onClick={() => setEmpModalOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee}>
              <div className="flat-form-grid">
                <div className="flat-form-group full">
                  <label>{t("Nome Completo *")}</label>
                  <input
                    required
                    value={empForm.full_name}
                    onChange={(e) => setEmpForm({ ...empForm, full_name: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("E-mail (Login App) *")}</label>
                  <input
                    required
                    type="email"
                    value={empForm.email}
                    onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>
                    {editingEmpId ? t("PIN / Código de Acesso (Bloqueado)") : t("PIN / Código de Acesso *")}
                  </label>
                  <input
                    required
                    value={empForm.access_code}
                    readOnly={Boolean(editingEmpId)}
                    disabled={Boolean(editingEmpId)}
                    onChange={(e) => {
                      if (!editingEmpId) {
                        setEmpForm({ ...empForm, access_code: e.target.value });
                      }
                    }}
                    style={
                      editingEmpId
                        ? {
                            cursor: 'not-allowed',
                            opacity: 0.75,
                            backgroundColor: 'var(--bg-card-subtle)',
                            fontFamily: 'monospace',
                            fontWeight: 700,
                          }
                        : undefined
                    }
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Função / Cargo *")}</label>
                  <JobTitleAutocompleteSelect
                    value={empForm.job_title}
                    onChange={(job) => setEmpForm({ ...empForm, job_title: job })}
                    existingJobs={employees.map((e) => e.job_title)}
                    placeholder={t("Digite o cargo...")}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Telefone")}</label>
                  <input
                    value={empForm.phone}
                    onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Taxa Horária (€ / hora)")}</label>
                  <input
                    type="number"
                    step="0.50"
                    required
                    value={empForm.hourly_rate}
                    onChange={(e) => setEmpForm({ ...empForm, hourly_rate: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Meta Mensal (horas)")}</label>
                  <input
                    type="number"
                    required
                    value={empForm.monthly_target_hours}
                    onChange={(e) => setEmpForm({ ...empForm, monthly_target_hours: e.target.value })}
                  />
                </div>

                <div className="flat-form-group">
                  <label>{t("Data de Admissão")}</label>
                  <input
                    type="date"
                    required
                    value={empForm.admission_date}
                    onChange={(e) => setEmpForm({ ...empForm, admission_date: e.target.value })}
                  />
                </div>

                <div className="flat-form-group full">
                  <label style={{ display: 'block', marginBottom: 6 }}>{t("Foto de Perfil (Upload)")}</label>
                  {empForm.avatar_url ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 12px', borderRadius: 8, backgroundColor: 'var(--bg-card-subtle)', border: '1px solid var(--border-color)' }}>
                      <img
                        src={empForm.avatar_url}
                        alt={t("Prévia Colaborador")}
                        style={{ width: 44, height: 44, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--primary)', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-main)' }}>{t("Foto Carregada")}</div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                          <label
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: 'var(--primary)',
                              cursor: uploadingEmpAvatar ? 'not-allowed' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                              padding: '2px 8px',
                              borderRadius: 4,
                              backgroundColor: 'var(--primary-subtle)',
                              border: '1px solid var(--border-color)',
                            }}
                          >
                            <Upload size={12} />
                            {uploadingEmpAvatar ? t("A enviar...") : t("Substituir Foto")}
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: 'none' }}
                              disabled={uploadingEmpAvatar}
                              onChange={handleEmpAvatarUpload}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => setEmpForm((prev) => ({ ...prev, avatar_url: '' }))}
                            className="btn-flat-secondary"
                            style={{ padding: '2px 8px', fontSize: 11, color: 'var(--danger)' }}
                          >
                            <Trash2 size={12} />{t("Remover")}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <label
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        padding: '14px 16px',
                        borderRadius: 8,
                        border: '2px dashed var(--border-color)',
                        backgroundColor: 'var(--bg-card-subtle)',
                        cursor: uploadingEmpAvatar ? 'not-allowed' : 'pointer',
                        textAlign: 'center',
                      }}
                    >
                      <input
                        type="file"
                        accept="image/*"
                        style={{ display: 'none' }}
                        disabled={uploadingEmpAvatar}
                        onChange={handleEmpAvatarUpload}
                      />
                      <Upload size={16} color="var(--primary)" />
                      <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>
                        {uploadingEmpAvatar ? t("A enviar foto para a nuvem...") : t("Carregar Foto do Colaborador (Upload)")}
                      </span>
                    </label>
                  )}
                </div>
              </div>

              <div className="flat-modal-actions">
                <button type="button" className="btn-flat-secondary" onClick={() => setEmpModalOpen(false)}>
                  {t("Cancelar")}
                </button>
                <button type="submit" className="btn-flat-primary">{t("Gravar Colaborador")}
                </button>
              </div>
            </form>
          </div>
        </div>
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
    </div>
  );
}
