import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Ban, Bell, Building2, Calendar as CalendarIcon, CheckCircle2, ChevronLeft, ChevronRight, Clock, Copy, Download, Edit2, ExternalLink, Filter, Plus, Save, Trash2, X } from 'lucide-react';
import { CalendarSkeleton } from '../components/Skeletons';
import { customConfirm } from '../context/DialogContext';
import { useLanguage } from '../context/LanguageContext';
import { localDateKey, weekdayLabels } from '../lib/localeFormat';
import { deleteCalendarEvent, generateIcsContent, getCalendarEvents, saveCalendarEvent, syncAllModulesWithCalendar, toggleCalendarEventCompleted } from '../lib/supabase';
import type { AbsenceJustification, CalendarEvent, ConstructionSite, EmployeeProfile, EventCategory, EventPriority, EventRecurrence, EventStatus, SiteTask, Team } from '../types';
import '../components/managementDirectory.css';
import './calendarPage.css';

interface CalendarPageProps {
  searchEventId?: string;
  onSearchEventHandled?: () => void;
  companyId?: string;
  sites: ConstructionSite[];
  employees: EmployeeProfile[];
  teams?: Team[];
  tasks?: SiteTask[];
  justifications?: AbsenceJustification[];
  onOpenSite?: (siteId: string) => void;
  onDataChanged?: () => void;
  showNotice: (msg: string) => void;
}

type ViewMode = 'dia' | 'semana' | 'mes';

const STAGE_PRESETS = [
  'Início da obra',
  'Fundação',
  'Alvenaria',
  'Instalações elétricas e hidráulicas',
  'Reboco',
  'Pintura',
  'Acabamentos',
  'Conclusão e entrega',
];

const SUBTYPE_OPTIONS: Record<string, string[]> = {
  etapa_obra: STAGE_PRESETS,
  tarefa: ['Execução em Obra', 'Tarefa de Equipa', 'Tarefa Individual', 'Acabamento Técnico'],
  material: ['Entrega programada', 'Receção de equipamentos', 'Descarga de betão / agregados', 'Conferência de lote'],
  equipa: ['Alocação à obra', 'Férias aprovadas', 'Folga programada', 'Ausência justificada'],
  compromisso: [
    'Reunião com cliente',
    'Visita técnica',
    'Vistoria de obra',
    'Inspeção de segurança',
    'Avaliação de qualidade',
  ],
  personalizado: ['Evento corporativo', 'Marco interno', 'Treinamento', 'Outro'],
};



const viewLabels = { dia: 'Dia', semana: 'Semana', mes: 'Mês' } satisfies Record<ViewMode, string>;
const categories = ['etapa_obra', 'tarefa', 'material', 'equipa', 'compromisso', 'personalizado'] as const;
const priorities = ['baixa', 'media', 'alta', 'urgente'] as const;
const statuses = ['planeado', 'em_andamento', 'concluido', 'atrasado', 'cancelado'] as const;
const recurrenceLabels = { nenhuma: 'Nenhuma (Evento único)', diaria: 'Diária', semanal: 'Semanal', mensal: 'Mensal' };

function buildCalendarDays(selectedDate: string, view: ViewMode) {
  const date = new Date(selectedDate + 'T12:00:00');
  const first = view === 'mes' ? new Date(date.getFullYear(), date.getMonth(), 1, 12) : date;
  const offset = (first.getDay() + 6) % 7;
  const monthLength = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const length = view === 'mes' ? Math.ceil((offset + monthLength) / 7) * 7 : 7;
  const start = localDateKey(first);
  return Array.from({ length }, (_, index) => addDaysStr(start, index - offset));
}

function normalizeCategoryGroup(cat: EventCategory): 'etapa_obra' | 'tarefa' | 'material' | 'equipa' | 'compromisso' | 'personalizado' {
  switch (cat) {
    case 'etapa_obra':
    case 'obra':
      return 'etapa_obra';
    case 'tarefa':
      return 'tarefa';
    case 'material':
    case 'pagamento':
      return 'material';
    case 'equipa':
      return 'equipa';
    case 'compromisso':
    case 'reuniao':
    case 'inspecao':
      return 'compromisso';
    default:
      return 'personalizado';
  }
}

function getCategoryMeta(cat: EventCategory) {
  const group = normalizeCategoryGroup(cat);
  switch (group) {
    case 'etapa_obra':
      return {
        label: 'Etapa de Obra',
        color: '#3B82F6',
        bg: 'rgba(59, 130, 246, 0.14)',
        border: 'rgba(59, 130, 246, 0.38)',
      };
    case 'tarefa':
      return {
        label: 'Tarefa',
        color: '#8B5CF6',
        bg: 'rgba(139, 92, 246, 0.14)',
        border: 'rgba(139, 92, 246, 0.38)',
      };
    case 'material':
      return {
        label: 'Materiais',
        color: '#F59E0B',
        bg: 'rgba(245, 158, 11, 0.14)',
        border: 'rgba(245, 158, 11, 0.38)',
      };
    case 'equipa':
      return {
        label: 'Equipa / RH',
        color: '#10B981',
        bg: 'rgba(16, 185, 129, 0.14)',
        border: 'rgba(16, 185, 129, 0.38)',
      };
    case 'compromisso':
      return {
        label: 'Compromisso',
        color: '#EC4899',
        bg: 'rgba(236, 72, 153, 0.14)',
        border: 'rgba(236, 72, 153, 0.38)',
      };
    default:
      return {
        label: 'Personalizado',
        color: '#06B6D4',
        bg: 'rgba(6, 182, 212, 0.14)',
        border: 'rgba(6, 182, 212, 0.38)',
      };
  }
}

function getPriorityMeta(priority?: EventPriority) {
  switch (priority) {
    case 'urgente':
      return { label: 'Urgente', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.15)' };
    case 'alta':
      return { label: 'Alta', color: '#F97316', bg: 'rgba(249, 115, 22, 0.15)' };
    case 'baixa':
      return { label: 'Baixa', color: '#64748B', bg: 'rgba(100, 116, 139, 0.15)' };
    default:
      return { label: 'Média', color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.15)' };
  }
}

function getStatusMeta(status?: EventStatus, isBlocked?: boolean) {
  if (isBlocked) {
    return { label: 'Bloqueado / Crítico', color: '#EF4444', bg: 'rgba(239, 68, 68, 0.16)' };
  }
  switch (status) {
    case 'concluido':
      return { label: 'Concluído', color: '#10B981', bg: 'rgba(16, 185, 129, 0.16)' };
    case 'em_andamento':
      return { label: 'Em andamento', color: '#3B82F6', bg: 'rgba(59, 130, 246, 0.16)' };
    case 'atrasado':
      return { label: 'Atrasado', color: '#F59E0B', bg: 'rgba(245, 158, 11, 0.16)' };
    case 'cancelado':
      return { label: 'Cancelado', color: '#94A3B8', bg: 'rgba(148, 163, 184, 0.14)' };
    default:
      return { label: 'Planeado', color: '#64748B', bg: 'rgba(100, 116, 139, 0.16)' };
  }
}

function formatDatePt(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const parts = dateStr.slice(0, 10).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function addDaysStr(dateStr: string, days: number): string {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return localDateKey(d);
}

function diffDays(startStr: string, endStr: string): number {
  const s = new Date(startStr + 'T12:00:00').getTime();
  const e = new Date(endStr + 'T12:00:00').getTime();
  return Math.round((e - s) / (1000 * 60 * 60 * 24));
}

function isDateWithinEvent(dateStr: string, evt: CalendarEvent): boolean {
  const start = evt.event_date;
  const end = evt.end_date && evt.end_date >= start ? evt.end_date : start;
  return dateStr >= start && dateStr <= end;
}

export function CalendarPage({
  searchEventId,
  onSearchEventHandled,
  companyId,
  sites,
  employees,
  teams = [],
  tasks = [],
  justifications = [],
  onOpenSite,
  onDataChanged,
  showNotice,
}: CalendarPageProps) {
  const { t, language } = useLanguage();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);

  // Visualização e Período
  const [viewMode, setViewMode] = useState<ViewMode>('mes');
  const [selectedDateStr, setSelectedDateStr] = useState(() => localDateKey(new Date()));

  // Filtros combináveis e Pesquisa
  const [searchQuery, setSearchQuery] = useState('');
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [dateRangeStart, setDateRangeStart] = useState<string>('');
  const [dateRangeEnd, setDateRangeEnd] = useState<string>('');

  // Drag & Drop state
  const [draggedEventId, setDraggedEventId] = useState<string | null>(null);
  const [dragOverDateStr, setDragOverDateStr] = useState<string | null>(null);

  // Painéis e Modais
  const [selectedEventDetail, setSelectedEventDetail] = useState<CalendarEvent | null>(null);
  useEffect(() => {
    const event = searchEventId && events.find(item => item.id === searchEventId);
    if (event) {
      setSelectedDateStr(event.event_date);
      setSelectedEventDetail(event);
      onSearchEventHandled?.();
    }
  }, [events, searchEventId, onSearchEventHandled]);
  const [alertsPanelOpen, setAlertsPanelOpen] = useState(false);
  const filtersDialog = useRef<HTMLDialogElement>(null);
  const editorDialog = useRef<HTMLDialogElement>(null);
  const detailDialog = useRef<HTMLDialogElement>(null);
  const filtersId = useId();
  const editorId = useId();
  const detailId = useId();
  const periodId = useId();
  const agendaId = useId();
  const alertsId = useId();
  const [loadError, setLoadError] = useState(false);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionPending, setActionPending] = useState(false);
  const actionInFlight = useRef(false);

  // Modal de Criar / Editar Evento
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [saving, setSaving] = useState(false);

  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCategory, setFormCategory] = useState<EventCategory>('etapa_obra');
  const [formSubtype, setFormSubtype] = useState('Fundação');
  const [formCustomSubtype, setFormCustomSubtype] = useState('');
  const [formSiteId, setFormSiteId] = useState('');
  const [formEmployeeId, setFormEmployeeId] = useState('');
  const [formTeamId, setFormTeamId] = useState('');
  const [formSupplierName, setFormSupplierName] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formStartDate, setFormStartDate] = useState(selectedDateStr);
  const [formEndDate, setFormEndDate] = useState(selectedDateStr);
  const [formStartTime, setFormStartTime] = useState('08:30');
  const [formEndTime, setFormEndTime] = useState('17:30');
  const [formAllDay, setFormAllDay] = useState(false);
  const [formPriority, setFormPriority] = useState<EventPriority>('media');
  const [formStatus, setFormStatus] = useState<EventStatus>('planeado');
  const [formDependencies, setFormDependencies] = useState<string[]>([]);
  const [formRecurrence, setFormRecurrence] = useState<EventRecurrence>('nenhuma');
  const [formReminderMinutes, setFormReminderMinutes] = useState(60);
  const [formVisibleToClient, setFormVisibleToClient] = useState<boolean>(false);

  useEffect(() => {
    if (modalOpen && editorDialog.current && !editorDialog.current.open) editorDialog.current.showModal();
  }, [modalOpen]);

  useEffect(() => {
    if (selectedEventDetail && detailDialog.current && !detailDialog.current.open) detailDialog.current.showModal();
  }, [selectedEventDetail]);

  const todayStr = localDateKey(new Date());

  const loadAndSyncEvents = async () => {
    setLoadError(false);
    setLoading(true);
    try {
      const synced = await syncAllModulesWithCalendar({
        companyId,
        sites,
        tasks,
        justifications,
        teams,
      });
      setEvents(synced);
    } catch (err) {
      console.warn('Erro ao carregar calendário:', err);
      try {
        setEvents(await getCalendarEvents(companyId));
      } catch {
        setLoadError(true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAndSyncEvents();
  }, [companyId, sites.length, tasks.length, justifications.length, teams.length]);

  // ==========================================================================
  // DETEÇÃO DE CONFLITOS DE DISPONIBILIDADE E DEPENDÊNCIAS BLOQUEADAS
  // ==========================================================================
  const { conflictMap, blockedByDepMap } = useMemo(() => {
    const conflicts = new Map<string, string[]>();
    const blocked = new Map<string, string[]>();
    const eventById = new Map(events.map((e) => [e.id, e]));

    // 1. Verifica dependências não concluídas
    for (const evt of events) {
      if (evt.status === 'concluido' || evt.status === 'cancelado') continue;
      if (evt.dependencies && evt.dependencies.length > 0) {
        const blockingTitles: string[] = [];
        for (const depId of evt.dependencies) {
          const depEvt = eventById.get(depId);
          if (depEvt && !depEvt.is_completed && depEvt.status !== 'concluido') {
            if (depEvt.status === 'atrasado' || (depEvt.end_date || depEvt.event_date) >= evt.event_date) {
              blockingTitles.push(depEvt.title);
            }
          }
        }
        if (blockingTitles.length > 0) {
          blocked.set(evt.id, blockingTitles);
        }
      }
    }

    // 2. Verifica conflitos de funcionários/equipas atribuídos a atividades simultâneas ou em férias/ausência
    const activeEvents = events.filter((e) => e.status !== 'cancelado');
    for (let i = 0; i < activeEvents.length; i++) {
      for (let j = i + 1; j < activeEvents.length; j++) {
        const a = activeEvents[i];
        const b = activeEvents[j];

        // Verifica se partilham o mesmo funcionário ou equipa
        const sameEmployee =
          Boolean(a.assigned_employee_id && b.assigned_employee_id && a.assigned_employee_id === b.assigned_employee_id) ||
          Boolean(
            !a.assigned_employee_id &&
              !b.assigned_employee_id &&
              a.assigned_employee_name &&
              b.assigned_employee_name &&
              a.assigned_employee_name.toLowerCase() === b.assigned_employee_name.toLowerCase()
          );

        const sameTeam = Boolean(a.assigned_team_id && b.assigned_team_id && a.assigned_team_id === b.assigned_team_id);

        if (!sameEmployee && !sameTeam) continue;

        // Verifica sobreposição de datas
        const aStart = a.event_date;
        const aEnd = a.end_date || a.event_date;
        const bStart = b.event_date;
        const bEnd = b.end_date || b.event_date;

        const datesOverlap = aStart <= bEnd && bStart <= aEnd;
        if (!datesOverlap) continue;

        // Se um deles é férias/folga/ausência e o outro é tarefa/compromisso/obra
        const aIsAbsence =
          normalizeCategoryGroup(a.category) === 'equipa' &&
          (a.event_subtype?.toLowerCase().includes('ausência') ||
            a.event_subtype?.toLowerCase().includes('ausencia') ||
            a.event_subtype?.toLowerCase().includes('férias') ||
            a.event_subtype?.toLowerCase().includes('ferias') ||
            a.event_subtype?.toLowerCase().includes('folga'));

        const bIsAbsence =
          normalizeCategoryGroup(b.category) === 'equipa' &&
          (b.event_subtype?.toLowerCase().includes('ausência') ||
            b.event_subtype?.toLowerCase().includes('ausencia') ||
            b.event_subtype?.toLowerCase().includes('férias') ||
            b.event_subtype?.toLowerCase().includes('ferias') ||
            b.event_subtype?.toLowerCase().includes('folga'));

        let timesOverlap = false;
        if (aIsAbsence || bIsAbsence) {
          timesOverlap = true;
        } else if (!a.all_day && !b.all_day && a.start_time && b.start_time) {
          const aSt = a.start_time;
          const aEt = a.end_time || '18:00';
          const bSt = b.start_time;
          const bEt = b.end_time || '18:00';
          timesOverlap = aSt < bEt && bSt < aEt;
        }

        if (timesOverlap) {
          const personLabel = a.assigned_employee_name || a.assigned_team_name || 'Responsável';
          const listA = conflicts.get(a.id) || [];
          listA.push(`Conflito de horário de ${personLabel} com "${b.title}"`);
          conflicts.set(a.id, listA);

          const listB = conflicts.get(b.id) || [];
          listB.push(`Conflito de horário de ${personLabel} com "${a.title}"`);
          conflicts.set(b.id, listB);
        }
      }
    }

    return { conflictMap: conflicts, blockedByDepMap: blocked };
  }, [events]);

  // ==========================================================================
  // FILTRAGEM COMBINÁVEL
  // ==========================================================================
  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((evt) => {
      if (q) {
        const matchTitle = evt.title.toLowerCase().includes(q);
        const matchDesc = (evt.description || '').toLowerCase().includes(q);
        const matchSite = (evt.site_name || '').toLowerCase().includes(q);
        const matchResp = (evt.assigned_employee_name || '').toLowerCase().includes(q);
        const matchSupplier = (evt.supplier_name || '').toLowerCase().includes(q);
        if (!matchTitle && !matchDesc && !matchSite && !matchResp && !matchSupplier) return false;
      }

      if (siteFilter !== 'all' && evt.site_id !== siteFilter) return false;

      if (employeeFilter !== 'all') {
        const emp = employees.find((e) => e.id === employeeFilter);
        const matchId = evt.assigned_employee_id === employeeFilter;
        const matchName = emp && evt.assigned_employee_name?.toLowerCase() === emp.full_name.toLowerCase();
        if (!matchId && !matchName) return false;
      }

      if (teamFilter !== 'all') {
        const tm = teams.find((t) => t.id === teamFilter);
        const matchTeamId = evt.assigned_team_id === teamFilter;
        const matchTeamName = tm && evt.assigned_team_name?.toLowerCase() === tm.name.toLowerCase();
        const matchTeamMember = tm && evt.assigned_employee_id && (tm.leader_id === evt.assigned_employee_id || tm.member_ids?.includes(evt.assigned_employee_id));
        if (!matchTeamId && !matchTeamName && !matchTeamMember) return false;
      }

      if (categoryFilter !== 'all') {
        if (normalizeCategoryGroup(evt.category) !== categoryFilter) return false;
      }

      if (statusFilter !== 'all') {
        if ((evt.status || 'planeado') !== statusFilter) return false;
      }

      if (priorityFilter !== 'all') {
        if ((evt.priority || 'media') !== priorityFilter) return false;
      }

      const evtStart = evt.event_date;
      const evtEnd = evt.end_date || evt.event_date;
      if (dateRangeStart && evtEnd < dateRangeStart) return false;
      if (dateRangeEnd && evtStart > dateRangeEnd) return false;

      return true;
    });
  }, [
    events,
    searchQuery,
    siteFilter,
    employeeFilter,
    teamFilter,
    categoryFilter,
    statusFilter,
    priorityFilter,
    dateRangeStart,
    dateRangeEnd,
    employees,
    teams,
  ]);

  const hasActiveFilters = Boolean(
    searchQuery ||
      siteFilter !== 'all' ||
      employeeFilter !== 'all' ||
      teamFilter !== 'all' ||
      categoryFilter !== 'all' ||
      statusFilter !== 'all' ||
      priorityFilter !== 'all' ||
      dateRangeStart ||
      dateRangeEnd
  );

  const clearAllFilters = () => {
    setSearchQuery('');
    setSiteFilter('all');
    setEmployeeFilter('all');
    setTeamFilter('all');
    setCategoryFilter('all');
    setStatusFilter('all');
    setPriorityFilter('all');
    setDateRangeStart('');
    setDateRangeEnd('');
  };

  const currentDate = new Date(selectedDateStr + 'T12:00:00');
  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();
  const visibleDays = useMemo(() => buildCalendarDays(selectedDateStr, viewMode), [selectedDateStr, viewMode]);
  const fullDate = new Intl.DateTimeFormat(language, { dateStyle: 'full', timeZone: 'UTC' });
  const shortDate = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const dateWithYear = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' });
  const number = new Intl.NumberFormat(language);
  const formatDay = (day: string) => fullDate.format(new Date(day + 'T12:00:00Z'));
  const formatRange = (start: string, end: string) => {
    const startFormat = start.slice(0, 4) === end.slice(0, 4) ? shortDate : dateWithYear;
    return startFormat.format(new Date(start + 'T12:00:00Z')) + ' – ' + dateWithYear.format(new Date(end + 'T12:00:00Z'));
  };

  function handleNavigatePeriod(direction: -1 | 1) {
    setSelectedDateStr(viewMode === 'mes'
      ? localDateKey(new Date(year, month + direction, 1, 12))
      : addDaysStr(selectedDateStr, direction * (viewMode === 'semana' ? 7 : 1)));
  }

  const periodLabel = viewMode === 'dia' ? formatDay(selectedDateStr) : viewMode === 'semana'
    ? formatRange(visibleDays[0], visibleDays[6])
    : currentDate.toLocaleDateString(language, { month: 'long', year: 'numeric' });

  const eventsByDay = useMemo(() => {
    const sorted = filteredEvents.slice().sort((a, b) =>
      Number(Boolean(b.all_day)) - Number(Boolean(a.all_day))
      || (a.start_time || '').localeCompare(b.start_time || '')
      || a.title.localeCompare(b.title, language));
    return new Map(visibleDays.map(day => [day, sorted.filter(event => isDateWithinEvent(day, event))]));
  }, [filteredEvents, language, visibleDays]);

  const selectedDayEvents = eventsByDay.get(selectedDateStr) ?? [];
  const firstMonthDay = localDateKey(new Date(year, month, 1, 12));
  const lastMonthDay = localDateKey(new Date(year, month + 1, 0, 12));
  const periodStart = viewMode === 'mes' ? firstMonthDay : viewMode === 'semana' ? visibleDays[0] : selectedDateStr;
  const periodEnd = viewMode === 'mes' ? lastMonthDay : viewMode === 'semana' ? visibleDays[6] : selectedDateStr;
  const nextWeek = addDaysStr(todayStr, 7);
  const scheduled = filteredEvents.filter(event => event.status !== 'cancelado');
  const pending = scheduled.filter(event => !event.is_completed && event.status !== 'concluido');
  const stats = [
    { label: 'Eventos programados', Icon: CalendarIcon, value: scheduled.filter(event =>
      event.event_date <= periodEnd && (event.end_date || event.event_date) >= periodStart).length },
    { label: 'Prazos próximos', detail: 'Próximos 7 dias', Icon: Clock, value: pending.filter(event =>
      (event.end_date || event.event_date) >= todayStr && (event.end_date || event.event_date) <= nextWeek).length },
    { label: 'Atividades atrasadas', Icon: AlertTriangle, value: pending.filter(event =>
      (event.end_date || event.event_date) < todayStr || event.status === 'atrasado').length },
    { label: 'Obras em andamento', Icon: Building2, value: sites.filter(site => site.status === 'ativa').length },
  ];

  // Lista consolidada de Alertas Inteligentes (Sem duplicação)
  const systemAlerts = useMemo(() => {
    const list: {
      id: string;
      type: 'atraso' | 'prazo' | 'material' | 'inspecao' | 'conflito';
      title: string;
      subtitle: string;
      severity: 'danger' | 'warning' | 'info';
      event: CalendarEvent;
    }[] = [];

    for (const evt of events) {
      if (evt.status === 'cancelado') continue;
      const due = evt.end_date || evt.event_date;

      // 1. Conflitos de disponibilidade
      const cReasons = conflictMap.get(evt.id);
      if (cReasons && cReasons.length > 0) {
        list.push({
          id: `alert-conflict-${evt.id}`,
          type: 'conflito',
          title: `Conflito de Disponibilidade: ${evt.title}`,
          subtitle: cReasons[0],
          severity: 'danger',
          event: evt,
        });
      }

      if (evt.is_completed || evt.status === 'concluido') continue;

      // 2. Etapas e Tarefas Atrasadas
      if (due < todayStr) {
        list.push({
          id: `alert-overdue-${evt.id}`,
          type: 'atraso',
          title: `Atividade Atrasada: ${evt.title}`,
          subtitle: `Prazo expirou em ${formatDatePt(due)} • ${evt.site_name || 'Geral'}`,
          severity: 'danger',
          event: evt,
        });
      } else if (due <= addDaysStr(todayStr, 7)) {
        // 3. Entregas de materiais previstas
        if (normalizeCategoryGroup(evt.category) === 'material') {
          list.push({
            id: `alert-mat-${evt.id}`,
            type: 'material',
            title: `Entrega de Material Prevista: ${evt.title}`,
            subtitle: `Chegada em ${formatDatePt(due)} ${evt.supplier_name ? `• Fornecedor: ${evt.supplier_name}` : ''}`,
            severity: 'warning',
            event: evt,
          });
        } else if (normalizeCategoryGroup(evt.category) === 'compromisso') {
          // 4. Inspeções e reuniões agendadas
          list.push({
            id: `alert-insp-${evt.id}`,
            type: 'inspecao',
            title: `${evt.event_subtype || 'Compromisso'}: ${evt.title}`,
            subtitle: `Data: ${formatDatePt(evt.event_date)} ${evt.start_time ? `às ${evt.start_time}` : ''}`,
            severity: 'info',
            event: evt,
          });
        } else {
          // 5. Tarefas e etapas próximas do prazo
          list.push({
            id: `alert-soon-${evt.id}`,
            type: 'prazo',
            title: `Prazo Próximo: ${evt.title}`,
            subtitle: `Vence em ${formatDatePt(due)} • ${evt.site_name || 'Geral'}`,
            severity: 'warning',
            event: evt,
          });
        }
      }
    }

    return list;
  }, [events, conflictMap, todayStr]);

  // ==========================================================================
  // AÇÕES DE EVENTOS (CRIAR, EDITAR, DUPLICAR, REAGENDAR, CANCELAR, EXCLUIR)
  // ==========================================================================
  const openNewEventModal = (defaultDate?: string, defaultCategory?: EventCategory) => {
    const dStr = defaultDate || selectedDateStr;
    const cat = defaultCategory || 'etapa_obra';
    setFormError('');
    setEditingEvent(null);
    setFormTitle('');
    setFormDescription('');
    setFormCategory(cat);
    setFormSubtype(SUBTYPE_OPTIONS[normalizeCategoryGroup(cat)]?.[0] || '');
    setFormCustomSubtype('');
    setFormSiteId(siteFilter !== 'all' ? siteFilter : sites[0]?.id || '');
    setFormEmployeeId('');
    setFormTeamId('');
    setFormSupplierName('');
    setFormLocation('');
    setFormStartDate(dStr);
    setFormEndDate(dStr);
    setFormStartTime('08:30');
    setFormEndTime('17:30');
    setFormAllDay(cat === 'etapa_obra');
    setFormPriority('media');
    setFormStatus('planeado');
    setFormDependencies([]);
    setFormRecurrence('nenhuma');
    setFormReminderMinutes(60);
    setFormVisibleToClient(cat === 'etapa_obra');
    setModalOpen(true);
  };

  const openEditEventModal = (evt: CalendarEvent) => {
    const normCat = normalizeCategoryGroup(evt.category);
    const presets = SUBTYPE_OPTIONS[normCat] || [];
    const isPreset = evt.event_subtype && presets.includes(evt.event_subtype);

    setFormError('');
    setEditingEvent(evt);
    setFormTitle(evt.title);
    setFormDescription(evt.description || '');
    setFormCategory(normCat);
    setFormSubtype(isPreset ? evt.event_subtype! : '');
    setFormCustomSubtype(!isPreset && evt.event_subtype ? evt.event_subtype : '');
    setFormSiteId(evt.site_id || '');
    setFormEmployeeId(evt.assigned_employee_id || '');
    setFormTeamId(evt.assigned_team_id || '');
    setFormSupplierName(evt.supplier_name || '');
    setFormLocation(evt.location || '');
    setFormStartDate(evt.event_date);
    setFormEndDate(evt.end_date || evt.event_date);
    setFormStartTime(evt.start_time || '08:30');
    setFormEndTime(evt.end_time || '17:30');
    setFormAllDay(Boolean(evt.all_day));
    setFormPriority(evt.priority || 'media');
    setFormStatus(evt.status || (evt.is_completed ? 'concluido' : 'planeado'));
    setFormDependencies(evt.dependencies || []);
    setFormRecurrence(evt.recurrence || 'nenhuma');
    setFormReminderMinutes(evt.reminder_minutes ?? 60);
    setFormVisibleToClient(Boolean(evt.visible_to_client));
    setSelectedEventDetail(null);
    setModalOpen(true);
  };

  const handleDuplicateEvent = async (event: CalendarEvent) => {
    const nextDay = addDaysStr(event.event_date, 1);
    const duration = Math.max(0, diffDays(event.event_date, event.end_date || event.event_date));
    const duplicated = await saveCalendarEvent({
      ...event,
      id: undefined,
      created_at: undefined,
      title: t('{title} (Cópia)', { title: event.title }),
      event_date: nextDay,
      end_date: addDaysStr(nextDay, duration),
      status: 'planeado',
      progress: 0,
      is_completed: false,
      source_module: 'manual',
      source_id: null,
      google_calendar_synced: false,
      google_event_url: null,
    }, companyId);
    await loadAndSyncEvents();
    setSelectedDateStr(duplicated.event_date);
    setSelectedEventDetail(duplicated);
    showNotice(t('Evento duplicado com sucesso!'));
  };

  const handleCancelEventStatus = async (event: CalendarEvent) => {
    setSelectedEventDetail(null);
    const confirmed = await customConfirm({
      title: t('Cancelar Atividade'),
      message: t('Cancelar o evento {title}?', { title: event.title }),
      type: 'warning',
      confirmText: t('Cancelar Evento'),
      cancelText: t('Voltar'),
    });
    if (!confirmed) {
      setSelectedEventDetail(event);
      return;
    }
    const updated = await saveCalendarEvent({ ...event, status: 'cancelado', is_completed: false }, companyId);
    await loadAndSyncEvents();
    onDataChanged?.();
    setSelectedEventDetail(updated);
    showNotice(t('Evento marcado como cancelado.'));
  };

  const handleDeleteEvent = async (event: CalendarEvent) => {
    setSelectedEventDetail(null);
    const confirmed = await customConfirm({
      title: t('Eliminar Evento do Calendário'),
      message: t('Eliminar permanentemente o evento {title}?', { title: event.title }),
      type: 'danger',
      confirmText: t('Eliminar'),
      cancelText: t('Cancelar'),
    });
    if (!confirmed) {
      setSelectedEventDetail(event);
      return;
    }
    await deleteCalendarEvent(event.id, companyId);
    await loadAndSyncEvents();
    onDataChanged?.();
    showNotice(t('Evento removido do calendário.'));
  };

  const handleToggleCompleted = async (event: CalendarEvent) => {
    await toggleCalendarEventCompleted(event.id, companyId);
    await loadAndSyncEvents();
    onDataChanged?.();
    showNotice(t(event.is_completed ? 'Atividade reaberta.' : 'Atividade marcada como concluída!'));
  };

  async function runEventAction(action: () => Promise<void>) {
    if (actionInFlight.current) return;
    actionInFlight.current = true;
    setActionPending(true);
    setActionError('');
    try {
      await action();
    } catch (error) {
      setActionError(error instanceof Error ? t(error.message) : t('Não foi possível atualizar o evento.'));
    } finally {
      actionInFlight.current = false;
      setActionPending(false);
    }
  }

  const handleExportIcs = () => {
    const ics = generateIcsContent(filteredEvents);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `castello-calendario-${todayStr}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice(t('Ficheiro .ics exportado.'));
  };

  const handleSaveForm = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!formTitle.trim()) {
      setFormError(t('Por favor, informe o título do evento.'));
      return;
    }
    if (!formStartDate || !formEndDate || formEndDate < formStartDate) {
      setFormError(t('A data de conclusão não pode ser anterior à data de início.'));
      return;
    }
    if (!formAllDay && formStartDate === formEndDate && formStartTime && formEndTime && formEndTime <= formStartTime) {
      setFormError(t('A hora de conclusão deve ser posterior à hora de início no mesmo dia.'));
      return;
    }

    setSaving(true);
    try {
      const selectedSite = sites.find((s) => s.id === formSiteId);
      const selectedEmp = employees.find((emp) => emp.id === formEmployeeId);
      const selectedTeam = teams.find((t) => t.id === formTeamId);
      const finalSubtype = formCustomSubtype.trim() || formSubtype || null;
      const isCompleted = formStatus === 'concluido';

      await saveCalendarEvent(
        {
          ...editingEvent,
          id: editingEvent?.id,
          title: formTitle.trim(),
          description: formDescription.trim() || null,
          category: formCategory,
          event_subtype: finalSubtype,
          site_id: formSiteId || null,
          site_name: selectedSite ? selectedSite.name : null,
          assigned_employee_id: formEmployeeId || (selectedTeam?.leader_id ?? null),
          assigned_employee_name: selectedEmp
            ? selectedEmp.full_name
            : selectedTeam
            ? selectedTeam.leader_name
            : null,
          assigned_team_id: formTeamId || null,
          assigned_team_name: selectedTeam ? selectedTeam.name : null,
          supplier_name: formCategory === 'material' ? formSupplierName.trim() || null : null,
          location: formLocation.trim() || selectedSite?.address || null,
          event_date: formStartDate,
          end_date: formEndDate || formStartDate,
          start_time: formAllDay ? null : formStartTime,
          end_time: formAllDay ? null : formEndTime,
          all_day: formAllDay,
          priority: formPriority,
          status: isCompleted ? 'concluido' : formStatus,
          progress: editingEvent?.is_completed && !isCompleted ? undefined : editingEvent?.progress,
          dependencies: formDependencies,
          recurrence: formRecurrence,
          reminder_minutes: formReminderMinutes,
          visible_to_client: formVisibleToClient,
          source_module: editingEvent?.source_module || 'manual',
          source_id: editingEvent?.source_id || null,
          is_completed: isCompleted,
        },
        companyId
      );

      setModalOpen(false);
      setSelectedDateStr(formStartDate);
      await loadAndSyncEvents();
      if (onDataChanged) onDataChanged();
      showNotice(t(editingEvent ? 'Evento atualizado com sucesso!' : 'Evento agendado com sucesso!'));
    } catch (error) {
      setFormError(error instanceof Error ? t(error.message) : t('Não foi possível guardar o evento.'));
    } finally {
      setSaving(false);
    }
  };

  // ==========================================================================
  // DRAG & DROP PARA REAGENDAR EVENTOS
  // ==========================================================================
  const handleDropOnDate = async (targetDateStr: string) => {
    setDragOverDateStr(null);
    if (!draggedEventId) return;
    const evt = events.find((e) => e.id === draggedEventId);
    setDraggedEventId(null);
    if (!evt || evt.event_date === targetDateStr) return;

    const duration = Math.max(0, diffDays(evt.event_date, evt.end_date || evt.event_date));
    const newEndDate = addDaysStr(targetDateStr, duration);

    await saveCalendarEvent(
      {
        ...evt,
        event_date: targetDateStr,
        end_date: newEndDate,
      },
      companyId
    );
    setSelectedDateStr(targetDateStr);
    await loadAndSyncEvents();
    if (onDataChanged) onDataChanged();
    showNotice(t('{title} reagendado para {date}.', { title: evt.title, date: formatDay(targetDateStr) }));
  };

  function timeLabel(event: CalendarEvent) {
    return event.all_day || !event.start_time ? t('Dia inteiro')
      : [event.start_time.slice(0, 5), event.end_time?.slice(0, 5)].filter(Boolean).join(' – ');
  }

  function eventTitle(event: CalendarEvent) {
    return [event.title, timeLabel(event), event.site_name].filter(Boolean).join(' · ');
  }

  function eventColor(event: CalendarEvent) {
    return getCategoryMeta(event.category).color;
  }

  function renderDayEvent(event: CalendarEvent) {
    const status = getStatusMeta(event.status || (event.is_completed ? 'concluido' : 'planeado'), blockedByDepMap.has(event.id));
    return <li key={event.id} className="calendar-agenda-event">
      <button type="button" className="calendar-agenda-event-main" onClick={() => setSelectedEventDetail(event)}>
        <span className="calendar-event-dot" style={{ backgroundColor: eventColor(event) }} />
        <span><strong>{event.title}</strong>
          <small>{[timeLabel(event), event.site_name].filter(Boolean).join(' · ')}</small>
          <small>{t(status.label)}</small>
        </span>
      </button>
      {event.status !== 'cancelado' && <button type="button" className="btn-flat-secondary calendar-icon-button"
        aria-label={t(event.is_completed ? 'Reabrir' : 'Marcar como concluído') + ' · ' + event.title}
        aria-pressed={event.is_completed} disabled={loading || actionPending}
        onClick={() => runEventAction(() => handleToggleCompleted(event))}>
        <CheckCircle2 size={16} aria-hidden="true" />
      </button>}
    </li>;
  }

  const detail = selectedEventDetail;
  const detailConflicts = detail ? conflictMap.get(detail.id) ?? [] : [];
  const detailDependencies = detail ? blockedByDepMap.get(detail.id) ?? [] : [];
  const dependencyOptions = formSiteId ? events.filter(event => event.site_id === formSiteId && event.id !== editingEvent?.id) : [];

  return (
    <section className="management-directory calendar-page" aria-label={t('Calendário')}>
      <dl className="content-panel management-directory-stats" aria-busy={loading}>
        {stats.map(({ label, detail, Icon, value }) => <div key={label}>
          <dt><Icon size={16} aria-hidden="true" />{t(label)}</dt>
          <dd>{loading && !events.length ? '—' : number.format(value)}</dd>
          {detail && <dd className="management-directory-stat-detail">{t(detail)}</dd>}
        </div>)}
      </dl>

      <div className="content-panel management-directory-toolbar calendar-toolbar">
        <div className="management-directory-view" role="group" aria-label={t('Visualização do calendário')}>
          {(Object.keys(viewLabels) as ViewMode[]).map(view => <button key={view} type="button"
            className="btn-flat-secondary" aria-pressed={viewMode === view} onClick={() => setViewMode(view)}>
            {t(viewLabels[view])}
          </button>)}
        </div>
        <div className="management-directory-controls">
          {systemAlerts.length > 0 && <button type="button" className="btn-flat-secondary" aria-expanded={alertsPanelOpen}
            aria-controls={alertsPanelOpen ? alertsId : undefined} onClick={() => setAlertsPanelOpen(open => !open)}>
            <Bell size={16} aria-hidden="true" />{t('Alertas')} <span className="calendar-alert-count">{number.format(systemAlerts.length)}</span>
          </button>}
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" data-filters-active={hasActiveFilters}
            onClick={() => {
              const dialog = filtersDialog.current;
              if (!dialog || dialog.open) return;
              dialog.showModal();
              dialog.querySelector('input')?.focus();
            }}>
            <Filter size={16} aria-hidden="true" />{t('Filtros')}
          </button>
          <button type="button" className="btn-flat-secondary" disabled={loading || !filteredEvents.length} onClick={handleExportIcs}>
            <Download size={16} aria-hidden="true" />{t('Exportar calendário')}
          </button>
          <button type="button" className="btn-flat-primary" onClick={() => openNewEventModal()}>
            <Plus size={16} aria-hidden="true" />{t('Novo evento')}
          </button>
        </div>
      </div>

      {alertsPanelOpen && systemAlerts.length > 0 && <section id={alertsId} className="content-panel calendar-alerts">
        <h2>{t('Central de Alertas e Conflitos')}</h2>
        <ul>{systemAlerts.map(alert => <li key={alert.id}>
          <button type="button" onClick={() => {
            setSelectedDateStr(alert.event.event_date);
            setSelectedEventDetail(alert.event);
          }}>
            <AlertTriangle size={17} aria-hidden="true" data-severity={alert.severity} />
            <span><strong>{alert.title}</strong><small>{alert.subtitle}</small></span>
          </button>
        </li>)}</ul>
      </section>}

      {loadError && <p className="content-panel calendar-message" role="alert">
        {t('Não foi possível carregar os eventos.')}
        <button type="button" className="btn-flat-secondary" onClick={loadAndSyncEvents}>{t('Tentar novamente')}</button>
      </p>}
      {actionError && !detail && <p className="content-panel calendar-message" role="alert">{actionError}</p>}

      <div className={'calendar-workspace' + (viewMode === 'dia' ? ' calendar-workspace-day' : '')}>
        <section className="content-panel calendar-surface" aria-labelledby={periodId} aria-busy={loading}>
          <header className="calendar-period">
            <h2 id={periodId} aria-live="polite">{periodLabel}</h2>
            <div className="calendar-period-controls">
              <button type="button" className="btn-flat-secondary calendar-icon-button" aria-label={t('Período Anterior')}
                onClick={() => handleNavigatePeriod(-1)}><ChevronLeft size={17} aria-hidden="true" /></button>
              <button type="button" className="btn-flat-secondary" onClick={() => setSelectedDateStr(localDateKey(new Date()))}>{t('Hoje')}</button>
              <button type="button" className="btn-flat-secondary calendar-icon-button" aria-label={t('Próximo Período')}
                onClick={() => handleNavigatePeriod(1)}><ChevronRight size={17} aria-hidden="true" /></button>
            </div>
          </header>

          {loading && !events.length ? <CalendarSkeleton /> : viewMode === 'dia' ? (
            selectedDayEvents.length
              ? <ul className="calendar-agenda-list">{selectedDayEvents.map(renderDayEvent)}</ul>
              : <p className="calendar-empty">{t('Nenhum evento neste dia.')}</p>
          ) : (
            <div className="calendar-grid-scroll" role="region" tabIndex={0} aria-label={t('Grelha do calendário')}>
              <div className={'calendar-grid' + (viewMode === 'semana' ? ' calendar-grid-week' : '')}>
                {weekdayLabels(language).map((label, index) => <span className="calendar-weekday" key={index} aria-label={label} title={label}>
                  <span>{label}</span><span className="calendar-weekday-compact" aria-hidden="true">{label.slice(0, 3)}</span>
                </span>)}
                {visibleDays.map(day => {
                  const dayEvents = eventsByDay.get(day) ?? [];
                  const hasOverflow = viewMode === 'mes' && dayEvents.length > 3;
                  const displayed = viewMode === 'mes' ? dayEvents.slice(0, 3) : dayEvents;
                  return <div key={day} className="calendar-day" data-outside={viewMode === 'mes' && day.slice(0, 7) !== firstMonthDay.slice(0, 7)}
                    data-selected={day === selectedDateStr} data-drop={dragOverDateStr === day}
                    onDragOver={event => {
                      if (!draggedEventId || actionPending) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      setDragOverDateStr(day);
                    }}
                    onDragLeave={event => {
                      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragOverDateStr(null);
                    }}
                    onDrop={event => { event.preventDefault(); void runEventAction(() => handleDropOnDate(day)); }}>
                    <button type="button" className="calendar-day-number" aria-label={formatDay(day)}
                      aria-current={day === todayStr ? 'date' : undefined} aria-pressed={day === selectedDateStr}
                      onClick={() => setSelectedDateStr(day)}>{number.format(Number(day.slice(8)))}</button>
                    <ul>{displayed.map(event => <li key={event.id}>
                      <button type="button" className="calendar-event-chip" title={eventTitle(event)}
                        data-cancelled={event.status === 'cancelado'} draggable={!actionPending && !loading}
                        onDragStart={drag => {
                          drag.dataTransfer.effectAllowed = 'move';
                          drag.dataTransfer.setData('text/plain', event.id);
                          setDraggedEventId(event.id);
                        }}
                        onDragEnd={() => { setDraggedEventId(null); setDragOverDateStr(null); }}
                        onClick={() => setSelectedEventDetail(event)}>
                        <span className="calendar-event-dot" style={{ backgroundColor: eventColor(event) }} />
                        <span>{viewMode === 'semana' && <small>{timeLabel(event)}</small>}{event.title}</span>
                      </button>
                    </li>)}</ul>
                    {hasOverflow && <button type="button" className="calendar-more"
                      aria-label={t('Ver todos os eventos de {date}', { date: formatDay(day) })}
                      onClick={() => setSelectedDateStr(day)}>+{number.format(dayEvents.length - displayed.length)}</button>}
                  </div>;
                })}
              </div>
            </div>
          )}
        </section>

        {viewMode !== 'dia' && <aside className="content-panel calendar-agenda" aria-labelledby={agendaId} aria-busy={loading}>
          <header className="calendar-agenda-header">
            <div><h2 id={agendaId}>{t('Agenda do Dia')}</h2><p>{formatDay(selectedDateStr)}</p></div>
            <button type="button" className="btn-flat-secondary calendar-icon-button" aria-label={t('Novo Evento neste Dia')}
              onClick={() => openNewEventModal(selectedDateStr)}><Plus size={18} aria-hidden="true" /></button>
          </header>
          {loading && !events.length ? <p className="calendar-empty">{t('A carregar…')}</p> : selectedDayEvents.length
            ? <ul className="calendar-agenda-list">{selectedDayEvents.map(renderDayEvent)}</ul>
            : <p className="calendar-empty">{t('Nenhum evento neste dia.')}</p>}
        </aside>}
      </div>

      <dialog ref={filtersDialog} className="management-filters-dialog" aria-labelledby={filtersId}>
        <header className="management-filters-header">
          <h2 id={filtersId}><Filter size={18} aria-hidden="true" />{t('Filtros')}</h2>
          <button type="button" className="btn-flat-secondary calendar-icon-button" aria-label={t('Fechar')}
            onClick={() => filtersDialog.current?.close()}><X size={17} aria-hidden="true" /></button>
        </header>
        <div className="management-filters-fields">
          <label className="management-filters-wide"><span>{t('Pesquisar título, descrição, obra...')}</span>
            <input autoFocus type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
          </label>
          <label><span>{t('Obra Associada')}</span><select value={siteFilter} onChange={event => setSiteFilter(event.target.value)}>
            <option value="all">{t('Todas as Obras')}</option>
            {sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
          </select></label>
          <label><span>{t('Equipa Responsável')}</span><select value={teamFilter} onChange={event => setTeamFilter(event.target.value)}>
            <option value="all">{t('Todas as Equipas')}</option>
            {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
          </select></label>
          <label><span>{t('Funcionário Responsável')}</span><select value={employeeFilter} onChange={event => setEmployeeFilter(event.target.value)}>
            <option value="all">{t('Todos os Funcionários')}</option>
            {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.full_name}</option>)}
          </select></label>
          <label><span>{t('Tipo de evento')}</span><select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
            <option value="all">{t('Todos os Tipos')}</option>
            {categories.map(category => <option key={category} value={category}>{t(getCategoryMeta(category).label)}</option>)}
          </select></label>
          <label><span>{t('Estado')}</span><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
            <option value="all">{t('Todos os Estados')}</option>
            {statuses.map(status => <option key={status} value={status}>{t(getStatusMeta(status).label)}</option>)}
          </select></label>
          <label><span>{t('Prioridade')}</span><select value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)}>
            <option value="all">{t('Todas as Prioridades')}</option>
            {priorities.map(priority => <option key={priority} value={priority}>{t(getPriorityMeta(priority).label)}</option>)}
          </select></label>
          <label><span>{t('DE (DATA)')}</span><input type="date" value={dateRangeStart} max={dateRangeEnd || undefined}
            onChange={event => setDateRangeStart(event.target.value)} /></label>
          <label><span>{t('ATÉ (DATA)')}</span><input type="date" value={dateRangeEnd} min={dateRangeStart || undefined}
            onChange={event => setDateRangeEnd(event.target.value)} /></label>
        </div>
        <footer className="management-filters-footer">
          <button type="button" className="btn-flat-secondary" disabled={!hasActiveFilters} onClick={clearAllFilters}>{t('Limpar filtros')}</button>
          <button type="button" className="btn-flat-primary" onClick={() => {
            if (dateRangeStart && selectedDateStr < dateRangeStart) setSelectedDateStr(dateRangeStart);
            if (dateRangeEnd && selectedDateStr > dateRangeEnd) setSelectedDateStr(dateRangeEnd);
            filtersDialog.current?.close();
          }}>{t('Aplicar filtros')}</button>
        </footer>
      </dialog>

      {detail && <dialog ref={detailDialog} className="calendar-dialog" aria-labelledby={detailId} onClose={() => setSelectedEventDetail(null)}
        onCancel={event => { if (actionPending) event.preventDefault(); }}>
        <header className="calendar-dialog-header">
          <div>
            <p className="calendar-detail-category">
              <span className="calendar-event-dot" style={{ backgroundColor: eventColor(detail) }} />
              {t(detail.event_subtype || getCategoryMeta(detail.category).label)}
            </p>
            <h2 id={detailId}>{detail.title}</h2>
          </div>
          <button type="button" className="btn-flat-secondary calendar-icon-button" aria-label={t('Fechar')} disabled={actionPending}
            onClick={() => detailDialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        <div className="calendar-dialog-body">
          <div className="calendar-detail-badges">
            <span className="badge-flat primary">{t(getStatusMeta(detail.status || (detail.is_completed ? 'concluido' : 'planeado'), detailDependencies.length > 0).label)}</span>
            <span className="badge-flat warning">{t('Prioridade')} · {t(getPriorityMeta(detail.priority).label)}</span>
          </div>
          <dl className="calendar-detail-grid">
            <div><dt>{t('PERÍODO')}</dt><dd>{detail.end_date && detail.event_date !== detail.end_date
              ? formatRange(detail.event_date, detail.end_date) : formatDay(detail.event_date)}</dd>
              <dd>{timeLabel(detail)}</dd></div>
            <div><dt>{t('OBRA ASSOCIADA')}</dt><dd>{detail.site_name || t('Geral / Sem obra específica')}</dd>
              {detail.location && <dd>{detail.location}</dd>}</div>
            <div><dt>{t('RESPONSÁVEL / EQUIPA')}</dt><dd>{[detail.assigned_employee_name, detail.assigned_team_name].filter(Boolean).join(' · ') || t('Não atribuído')}</dd>
              {detail.supplier_name && <dd>{detail.supplier_name}</dd>}</div>
            <div><dt>{t('VISIBILIDADE & RECORRÊNCIA')}</dt><dd>{t(detail.visible_to_client ? 'Visível no Portal do Cliente' : 'Apenas Interno (Equipa)')}</dd>
              <dd>{t(recurrenceLabels[detail.recurrence ?? 'nenhuma'])}</dd></div>
          </dl>
          {detail.description && <p className="calendar-description">{detail.description}</p>}
          {detailConflicts.length > 0 && <ul className="calendar-detail-notices">{detailConflicts.map(message => <li key={message}>{message}</li>)}</ul>}
          {detailDependencies.length > 0 && <p className="calendar-detail-notices">{t('Dependências pendentes')} · {detailDependencies.join(', ')}</p>}
          {actionError && <p className="calendar-detail-notices" role="alert">{actionError}</p>}
          <div className="calendar-detail-actions">
            {detail.site_id && onOpenSite && <button type="button" className="btn-flat-secondary" disabled={actionPending} onClick={() => {
              setSelectedEventDetail(null);
              onOpenSite(detail.site_id!);
            }}><ExternalLink size={15} aria-hidden="true" />{t('Abrir Página da Obra')}</button>}
            <button type="button" className="btn-flat-secondary" disabled={actionPending}
              onClick={() => runEventAction(() => handleDuplicateEvent(detail))}><Copy size={15} aria-hidden="true" />{t('Duplicar')}</button>
            {detail.status !== 'cancelado' && <button type="button" className="btn-flat-secondary" disabled={actionPending}
              onClick={() => runEventAction(() => handleCancelEventStatus(detail))}><Ban size={15} aria-hidden="true" />{t('Cancelar Evento')}</button>}
          </div>
        </div>
        <footer className="calendar-dialog-footer">
          <button type="button" className="btn-flat-danger" disabled={actionPending}
            onClick={() => runEventAction(() => handleDeleteEvent(detail))}><Trash2 size={15} aria-hidden="true" />{t('Eliminar')}</button>
          <button type="button" className="btn-flat-primary" disabled={actionPending}
            onClick={() => openEditEventModal(detail)}><Edit2 size={15} aria-hidden="true" />{t('Editar / Reagendar')}</button>
        </footer>
      </dialog>}

      {modalOpen && <dialog ref={editorDialog} className="calendar-dialog calendar-editor" aria-labelledby={editorId}
        onClose={() => setModalOpen(false)} onCancel={event => { if (saving) event.preventDefault(); }}>
        <header className="calendar-dialog-header">
          <h2 id={editorId}>{t(editingEvent ? 'Editar / Reagendar Evento' : 'Novo Evento no Calendário')}</h2>
          <button type="button" className="btn-flat-secondary calendar-icon-button" aria-label={t('Fechar')} disabled={saving}
            onClick={() => editorDialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        <form onSubmit={handleSaveForm} aria-busy={saving}>
          <div className="calendar-dialog-body">
            <fieldset disabled={saving}>
              <legend>{t('Detalhes do evento')}</legend>
              <div className="calendar-editor-fields">
                <label className="flat-form-group calendar-form-wide">{t('Título do Evento *')}
                  <input autoFocus required value={formTitle} onChange={event => setFormTitle(event.target.value)} />
                </label>
                <label className="flat-form-group">{t('Tipo de Evento *')}
                  <select value={formCategory} onChange={event => {
                    const category = event.target.value as EventCategory;
                    setFormCategory(category);
                    setFormSubtype(SUBTYPE_OPTIONS[normalizeCategoryGroup(category)]?.[0] || '');
                    setFormCustomSubtype('');
                    if (category === 'etapa_obra') setFormVisibleToClient(true);
                  }}>{categories.map(category => <option key={category} value={category}>{t(getCategoryMeta(category).label)}</option>)}</select>
                </label>
                <label className="flat-form-group">{t('Etapa / Subcategoria')}
                  <select value={formSubtype} onChange={event => setFormSubtype(event.target.value)}>
                    {SUBTYPE_OPTIONS[normalizeCategoryGroup(formCategory)].map(subtype => <option key={subtype} value={subtype}>{t(subtype)}</option>)}
                    <option value="">{t('Personalizada (digitar abaixo)')}</option>
                  </select>
                </label>
                {!formSubtype && <label className="flat-form-group calendar-form-wide">{t('Nome da Etapa / Categoria Personalizada')}
                  <input value={formCustomSubtype} onChange={event => setFormCustomSubtype(event.target.value)} />
                </label>}
                <label className="flat-form-group calendar-form-wide">{t('Descrição e Observações')}
                  <textarea rows={2} value={formDescription} onChange={event => setFormDescription(event.target.value)} />
                </label>
              </div>
            </fieldset>

            <fieldset disabled={saving}>
              <legend>{t('Data e hora')}</legend>
              <div className="calendar-editor-fields">
                <label className="flat-form-group">{t('Data de Início *')}<input required type="date" value={formStartDate}
                  onChange={event => {
                    setFormStartDate(event.target.value);
                    if (formEndDate < event.target.value) setFormEndDate(event.target.value);
                  }} /></label>
                <label className="flat-form-group">{t('Data de Conclusão *')}<input required type="date" min={formStartDate}
                  value={formEndDate} onChange={event => setFormEndDate(event.target.value)} /></label>
                <label className="calendar-check calendar-form-wide">
                  <input type="checkbox" checked={formAllDay} onChange={event => setFormAllDay(event.target.checked)} />{t('Evento de Dia Inteiro')}
                </label>
                {!formAllDay && <>
                  <label className="flat-form-group">{t('Hora de Início')}<input type="time" value={formStartTime} onChange={event => setFormStartTime(event.target.value)} /></label>
                  <label className="flat-form-group">{t('Hora de Conclusão')}<input type="time" value={formEndTime} onChange={event => setFormEndTime(event.target.value)} /></label>
                </>}
              </div>
            </fieldset>

            <fieldset disabled={saving}>
              <legend>{t('Atribuição e local')}</legend>
              <div className="calendar-editor-fields">
                <label className="flat-form-group">{t('Obra Associada')}<select value={formSiteId} onChange={event => {
                  setFormSiteId(event.target.value);
                  setFormDependencies([]);
                }}>
                  <option value="">{t('Geral / Sem obra específica')}</option>
                  {sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
                </select></label>
                <label className="flat-form-group">{t('Localização')}<input value={formLocation} onChange={event => setFormLocation(event.target.value)} /></label>
                <label className="flat-form-group">{t('Equipa Responsável')}<select value={formTeamId} onChange={event => setFormTeamId(event.target.value)}>
                  <option value="">{t('Nenhuma equipa selecionada')}</option>
                  {teams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}
                </select></label>
                <label className="flat-form-group">{t('Funcionário Responsável')}<select value={formEmployeeId} onChange={event => setFormEmployeeId(event.target.value)}>
                  <option value="">{t('Nenhum funcionário específico')}</option>
                  {employees.map(employee => <option key={employee.id} value={employee.id}>{employee.full_name}</option>)}
                </select></label>
                {formCategory === 'material' && <label className="flat-form-group calendar-form-wide">{t('Fornecedor / Transportadora')}
                  <input value={formSupplierName} onChange={event => setFormSupplierName(event.target.value)} />
                </label>}
              </div>
            </fieldset>

            <fieldset disabled={saving}>
              <legend>{t('Opções do evento')}</legend>
              <div className="calendar-editor-fields">
                <label className="flat-form-group">{t('Estado')}<select value={formStatus} onChange={event => setFormStatus(event.target.value as EventStatus)}>
                  {statuses.map(status => <option key={status} value={status}>{t(getStatusMeta(status).label)}</option>)}
                </select></label>
                <label className="flat-form-group">{t('Prioridade')}<select value={formPriority} onChange={event => setFormPriority(event.target.value as EventPriority)}>
                  {priorities.map(priority => <option key={priority} value={priority}>{t(getPriorityMeta(priority).label)}</option>)}
                </select></label>
                <label className="flat-form-group">{t('Recorrência')}<select value={formRecurrence} onChange={event => setFormRecurrence(event.target.value as EventRecurrence)}>
                  {Object.entries(recurrenceLabels).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                </select></label>
                <label className="flat-form-group">{t('Configuração de Lembrete (Antecedência)')}
                  <select value={formReminderMinutes} onChange={event => setFormReminderMinutes(Number(event.target.value))}>
                    <option value={0}>{t('Sem lembrete')}</option><option value={60}>{t('1 hora antes')}</option>
                    <option value={1440}>{t('1 dia antes (24h)')}</option><option value={4320}>{t('3 dias antes (72h)')}</option>
                  </select>
                </label>
                <label className="calendar-check calendar-form-wide">
                  <input type="checkbox" checked={formVisibleToClient} onChange={event => setFormVisibleToClient(event.target.checked)} />
                  {t('Visível no Portal do Cliente')}
                </label>
                {dependencyOptions.length > 0 && <details className="calendar-dependencies calendar-form-wide">
                  <summary>{t('Dependências (Atividades que devem terminar antes desta)')}</summary>
                  {dependencyOptions.map(event => <label key={event.id} className="calendar-check">
                    <input type="checkbox" checked={formDependencies.includes(event.id)} onChange={change => {
                      const checked = change.target.checked;
                      setFormDependencies(previous => checked ? [...previous, event.id] : previous.filter(id => id !== event.id));
                    }} />{event.title}
                  </label>)}
                </details>}
              </div>
            </fieldset>
          </div>
          <footer className="calendar-dialog-footer">
            {formError && <p className="calendar-editor-error" role="alert">{formError}</p>}
            <button type="button" className="btn-flat-secondary" disabled={saving} onClick={() => editorDialog.current?.close()}>{t('Cancelar')}</button>
            <button type="submit" className="btn-flat-primary" disabled={saving}>
              <Save size={16} aria-hidden="true" />{t(saving ? 'A guardar…' : 'Guardar evento')}
            </button>
          </footer>
        </form>
      </dialog>}
    </section>
  );
}
