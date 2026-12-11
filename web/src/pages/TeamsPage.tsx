import { useLanguage } from '../context/LanguageContext';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { DirectoryActions } from '../components/DirectoryActions';
import { toSafeExternalUrl } from '../lib/urlSafety';
import './teamsLayout.css';
import { CardsGridSkeleton } from '../components/Skeletons';
import {
  Users,
  Search,
  Plus,
  Trash2,
  Edit2,
  LayoutGrid,
  List,
  Calendar,
  Filter,
  ArrowUpDown,
  Building2,
  Phone,
  UserCheck,
  X,
  CheckCircle2,
  Clock,
  BarChart2,
  ChevronRight,
  Archive,
  RotateCcw,
  ArrowRightLeft,
  Square,
  CheckSquare,
  Layers,
  RotateCw,
  AlertTriangle,
  Eye,
  Flag,
  ChevronsUpDown,
} from 'lucide-react';
import {
  Team,
  EmployeeProfile,
  ConstructionSite,
  SiteTask,
  TimeEntry,
} from '../types';
import {
  getTeams,
  saveTeam,
  deleteTeam,
  getAllCompanyTasks,
  toggleArchiveTeamWeb,
  validateTeamPayload,
} from '../lib/supabase';
import { TeamDetailPage, TeamDetailTab } from './TeamDetailPage';
import { customConfirm, customAlert } from '../context/DialogContext';
import {
  TEAM_SPECIALTIES_CATALOG,
  getTeamOperationalStatus,
  getOperationalStatusBadgeMeta,
  filterTasksForTeam,
  isTeamAvailableOnDate,
  computeOperationalAlerts,
} from '../components/teams/teamOperations';
import { TeamWeeklyPlanner } from '../components/teams/TeamWeeklyPlanner';
import { TeamOperationalAlerts } from '../components/teams/TeamOperationalAlerts';
import {
  TeamAllocationModal,
  AllocationModalMode,
} from '../components/teams/TeamAllocationModal';

interface TeamsPageProps {
  onDetailTitleChange?: (title: string | null) => void;
  searchTeam?: Team;
  onSearchTeamClose?: () => void;
  companyId?: string;
  employees: EmployeeProfile[];
  sites: ConstructionSite[];
  entries?: TimeEntry[];
  onOpenEmployee?: (emp: EmployeeProfile) => void;
  onOpenSite?: (site: ConstructionSite) => void;
  showNotice?: (msg: string) => void;
}

type StatusFilterOption =
  | 'todas'
  | 'em_obra'
  | 'disponiveis'
  | 'em_atividade'
  | 'arquivadas';

type SortByOption =
  | 'nome_asc'
  | 'nome_desc'
  | 'membros_desc'
  | 'membros_asc'
  | 'recente_criada'
  | 'recente_alocada';

type MemberCountFilterOption = 'todos' | '1_3' | '4_6' | '7_mais';

export function TeamsPage({
  onDetailTitleChange,
  searchTeam,
  onSearchTeamClose,
  companyId,
  employees,
  sites,
  entries = [],
  onOpenEmployee,
  onOpenSite,
  showNotice,
}: TeamsPageProps) {
  const { t, language } = useLanguage();
  const [teams, setTeams] = useState<Team[]>([]);
  const [companyTasks, setCompanyTasks] = useState<SiteTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTeamForDetail, setSelectedTeamForDetail] = useState<Team | null>(null);
  const detailTitle = selectedTeamForDetail?.name ?? null;
  useEffect(() => {
    onDetailTitleChange?.(detailTitle);
    return () => onDetailTitleChange?.(null);
  }, [detailTitle, onDetailTitleChange]);
  const [detailInitialTab, setDetailInitialTab] = useState<TeamDetailTab>('visao_geral');
  useEffect(() => {
    if (searchTeam) {
      setSelectedTeamForDetail(searchTeam);
      setDetailInitialTab('visao_geral');
    }
  }, [searchTeam]);

  const [viewMode, setViewMode] = useState<'cards' | 'list' | 'planner'>('list');
  // Filtros e ordenação (Secção 1.2)
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterOption>('todas');
  const [siteFilter, setSiteFilter] = useState<string>('todas');
  const [specialtyFilter, setSpecialtyFilter] = useState<string>('todas');
  const [availabilityDateFilter, setAvailabilityDateFilter] = useState<string>('');
  const [memberCountFilter, setMemberCountFilter] = useState<MemberCountFilterOption>('todos');
  const [sortBy, setSortBy] = useState<SortByOption>('nome_asc');

  // Modal de Alocação / Transferência / Término Rápido
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [allocModalMode, setAllocModalMode] = useState<AllocationModalMode>('allocate');
  const [allocModalTeam, setAllocModalTeam] = useState<Team | null>(null);
  const [allocModalDefaultDate, setAllocModalDefaultDate] = useState<string | undefined>(undefined);

  // Modal de Criação / Edição de Equipa
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [name, setName] = useState('');
  const [leaderId, setLeaderId] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<{ id: string; name: string }[]>([]);
  const [selectedSpecialties, setSelectedSpecialties] = useState<string[]>([]);
  const [customSpecialtyInput, setCustomSpecialtyInput] = useState('');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [showMemberSuggestions, setShowMemberSuggestions] = useState(false);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [isFormDirty, setIsFormDirty] = useState(false);

  const memberInputRef = useRef<HTMLInputElement>(null);
  const suggestionsBoxRef = useRef<HTMLDivElement>(null);

  const loadTeamsData = async () => {
    setLoading(true);
    try {
      const siteIds = sites.map((s) => s.id);
      const [teamsData, tasksData] = await Promise.all([
        getTeams(companyId),
        getAllCompanyTasks(companyId, siteIds),
      ]);
      setTeams(teamsData);
      setCompanyTasks(tasksData);
    } catch (err) {
      console.error('Erro ao carregar equipas:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTeamsData();
  }, [companyId, sites.length]);

  // Fechar dropdown de sugestões de membros ao clicar fora
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        suggestionsBoxRef.current &&
        !suggestionsBoxRef.current.contains(event.target as Node) &&
        memberInputRef.current &&
        !memberInputRef.current.contains(event.target as Node)
      ) {
        setShowMemberSuggestions(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSafeCloseModal = async () => {
    if (saving) return;
    if (isFormDirty) {
      const discard = await customConfirm({
        title: 'Descartar Alterações',
        message: 'Existem dados preenchidos não guardados. Deseja fechar o formulário mesmo assim?',
        type: 'warning',
        confirmText: 'Descartar',
        cancelText: 'Continuar a Editar',
      });
      if (!discard) return;
    }
    setIsModalOpen(false);
    setIsFormDirty(false);
  };

  // Fechar o diálogo ao pressionar a tecla Escape (ESC)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && isModalOpen) {
        handleSafeCloseModal();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, isFormDirty, saving]);

  const getTeamTotalPeople = (team: Team): number => {
    const ids = new Set<string>();
    if (team.leader_id) ids.add(team.leader_id);
    (team.member_ids || []).forEach((id) => {
      if (id) ids.add(id);
    });
    if (ids.size > 0) return ids.size;
    return (team.leader_name ? 1 : 0) + (team.member_names?.length || 0);
  };

  const openCreateModal = () => {
    const activeEmployees = employees.filter((e) => e.is_active !== false);
    setEditingTeam(null);
    setName('');
    setLeaderId(activeEmployees[0]?.id || employees[0]?.id || '');
    setSelectedMembers([]);
    setSelectedSpecialties([]);
    setCustomSpecialtyInput('');
    setMemberSearchQuery('');
    setShowMemberSuggestions(false);
    setNotes('');
    setIsFormDirty(false);
    setIsModalOpen(true);
  };

  const openEditModal = (team: Team) => {
    setEditingTeam(team);
    setName(team.name);
    setLeaderId(team.leader_id || '');
    setSelectedSpecialties(team.specialties || []);
    setCustomSpecialtyInput('');

    // Montar lista de membros atuais (garantindo que o líder não aparece duplicado nos membros)
    const currentMembers: { id: string; name: string }[] = [];
    if (team.member_ids && team.member_ids.length > 0) {
      team.member_ids.forEach((id, idx) => {
        if (id === team.leader_id) return;
        const emp = employees.find((e) => e.id === id);
        currentMembers.push({
          id,
          name: emp ? emp.full_name : team.member_names?.[idx] || 'Membro',
        });
      });
    } else if (team.member_names && team.member_names.length > 0) {
      team.member_names.forEach((mName) => {
        const emp = employees.find((e) => e.full_name.toLowerCase() === mName.toLowerCase());
        if (emp && emp.id === team.leader_id) return;
        currentMembers.push({
          id: emp ? emp.id : `legacy-${mName}`,
          name: mName,
        });
      });
    }
    setSelectedMembers(currentMembers);
    setMemberSearchQuery('');
    setShowMemberSuggestions(false);
    setNotes(team.notes || '');
    setIsFormDirty(false);
    setIsModalOpen(true);
  };

  const handleLeaderChange = (newLeaderId: string) => {
    setLeaderId(newLeaderId);
    // Se o novo líder estava na lista de integrantes comuns, remove para evitar duplicação (Secção 3.3)
    setSelectedMembers((prev) => prev.filter((m) => m.id !== newLeaderId));
    setIsFormDirty(true);
  };

  const handleAddMember = (emp: EmployeeProfile) => {
    if (emp.id === leaderId) {
      customAlert({
        title: 'Já é Líder da Equipa',
        message: `${emp.full_name} já está selecionado como líder desta equipa e não precisa de ser adicionado como membro comum.`,
        type: 'warning',
      });
      return;
    }
    if (selectedMembers.some((m) => m.id === emp.id)) return;
    setSelectedMembers([...selectedMembers, { id: emp.id, name: emp.full_name }]);
    setMemberSearchQuery('');
    setShowMemberSuggestions(false);
    setIsFormDirty(true);
    if (memberInputRef.current) memberInputRef.current.focus();
  };

  const handleRemoveMember = (memberId: string) => {
    setSelectedMembers(selectedMembers.filter((m) => m.id !== memberId));
    setIsFormDirty(true);
  };

  const toggleSpecialty = (spec: string) => {
    setIsFormDirty(true);
    setSelectedSpecialties((prev) =>
      prev.includes(spec) ? prev.filter((s) => s !== spec) : [...prev, spec]
    );
  };

  const handleAddCustomSpecialty = () => {
    const trimmed = customSpecialtyInput.trim();
    if (!trimmed) return;
    if (!selectedSpecialties.includes(trimmed)) {
      setSelectedSpecialties((prev) => [...prev, trimmed]);
      setIsFormDirty(true);
    }
    setCustomSpecialtyInput('');
  };

  // Sugestões de colaboradores filtradas (excluindo o líder atual e já selecionados)
  const filteredEmployeeSuggestions = useMemo(() => {
    if (!memberSearchQuery.trim()) return [];
    const query = memberSearchQuery.toLowerCase().trim();
    return employees.filter(
      (emp) =>
        emp.id !== leaderId &&
        emp.full_name.toLowerCase().includes(query) &&
        !selectedMembers.some((m) => m.id === emp.id)
    );
  }, [employees, memberSearchQuery, selectedMembers, leaderId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      customAlert({
        title: 'Campo Obrigatório',
        message: 'Por favor introduza o nome da equipa.',
        type: 'warning',
      });
      return;
    }

    const cleanMembers = selectedMembers.filter((m) => m.id !== leaderId);
    const leaderEmp = employees.find((e) => e.id === leaderId);

    const payload: Partial<Team> = {
      id: editingTeam ? editingTeam.id : undefined,
      company_id: companyId || null,
      name: name.trim(),
      leader_id: leaderId || null,
      leader_name: leaderEmp ? leaderEmp.full_name : editingTeam?.leader_name || 'Sem Líder',
      leader_phone: leaderEmp ? leaderEmp.phone || null : null,
      member_ids: cleanMembers.map((m) => m.id),
      member_names: cleanMembers.map((m) => m.name),
      specialties: selectedSpecialties,
      notes: notes.trim() || null,
      current_site_id: editingTeam?.current_site_id || null,
      current_site_name: editingTeam?.current_site_name || null,
      allocated_at: editingTeam?.allocated_at || null,
      allocation_end_date: editingTeam?.allocation_end_date || null,
      allocation_start_time: editingTeam?.allocation_start_time || null,
      allocation_end_time: editingTeam?.allocation_end_time || null,
      is_archived: editingTeam?.is_archived || false,
      archived_at: editingTeam?.archived_at || null,
      member_joined_at: editingTeam?.member_joined_at || {},
      member_specialties: editingTeam?.member_specialties || {},
      allocation_history: editingTeam?.allocation_history || [],
      activity_log: editingTeam?.activity_log || [],
    };

    // Validação completa de colaboradores e conflitos (Secção 3.3)
    const validation = validateTeamPayload({
      team: payload,
      employees,
      allTeams: teams,
    });

    if (!validation.valid) {
      await customAlert({
        title: 'Validação da Equipa',
        message: validation.errors.join('\n'),
        type: 'error',
      });
      return;
    }

    if (validation.warnings.length > 0) {
      const proceed = await customConfirm({
        title: 'Atenção: Conflitos Detetados',
        message: `${validation.warnings.join('\n\n')}\n\nDeseja guardar a equipa mesmo assim?`,
        type: 'warning',
        confirmText: 'Guardar Mesmo Assim',
        cancelText: 'Rever Integrantes',
      });
      if (!proceed) return;
    }

    setSaving(true);
    try {
      await saveTeam(payload, companyId, { employees });
      await loadTeamsData();
      setIsFormDirty(false);
      setIsModalOpen(false);
      if (showNotice) {
        showNotice(editingTeam ? 'Equipa atualizada com sucesso!' : 'Nova equipa criada com sucesso!');
      }
    } catch (err: any) {
      customAlert({
        title: 'Erro ao Gravar',
        message: 'Erro ao guardar equipa: ' + (err.message || 'Tente novamente.'),
        type: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  // Arquivar / Restaurar equipa (Secção 3.6)
  const handleToggleArchive = async (team: Team) => {
    const targetArchive = !team.is_archived;
    const confirmed = await customConfirm({
      title: targetArchive ? 'Arquivar Equipa' : 'Restaurar Equipa',
      message: targetArchive
        ? `Deseja arquivar a equipa "${team.name}"?\n\nO histórico de obras, sessões, tarefas e horas será totalmente preservado, mas a equipa ficará inativa para novas alocações.`
        : `Deseja restaurar a equipa "${team.name}" para que volte a ficar ativa e disponível para alocações?`,
      type: targetArchive ? 'warning' : 'info',
      confirmText: targetArchive ? 'Arquivar Equipa' : 'Restaurar Equipa',
      cancelText: 'Cancelar',
    });
    if (!confirmed) return;

    try {
      const updated = await toggleArchiveTeamWeb(team, targetArchive, companyId);
      setTeams((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (showNotice) {
        showNotice(
          targetArchive
            ? `Equipa "${team.name}" arquivada com sucesso.`
            : `Equipa "${team.name}" restaurada com sucesso.`
        );
      }
    } catch (err: any) {
      customAlert({
        title: 'Erro na Operação',
        message: err.message || 'Não foi possível alterar o estado de arquivo da equipa.',
        type: 'error',
      });
    }
  };

  // Eliminação definitiva (apenas quando arquivada e solicitada explicitamente)
  const handlePermanentDelete = async (team: Team) => {
    const confirmed = await customConfirm({
      title: 'Eliminar Definitivamente',
      message: `Tem a certeza que deseja eliminar permanentemente o registo da equipa "${team.name}"? Recomendamos manter a equipa arquivada para preservar o histórico.`,
      type: 'danger',
      confirmText: 'Eliminar Definitivamente',
      cancelText: 'Manter Arquivada',
    });
    if (!confirmed) return;
    try {
      await deleteTeam(team.id, companyId);
      await loadTeamsData();
      if (showNotice) showNotice('Equipa eliminada permanentemente.');
    } catch (err: any) {
      customAlert({
        title: 'Erro ao Eliminar',
        message: 'Erro ao eliminar equipa: ' + (err.message || 'Tente novamente.'),
        type: 'error',
      });
    }
  };

  const openQuickAllocationModal = (
    team: Team,
    mode: AllocationModalMode,
    defaultDate?: string
  ) => {
    if (team.is_archived) {
      customAlert({
        title: 'Equipa Arquivada',
        message: 'Restaure a equipa antes de efetuar uma nova alocação.',
        type: 'warning',
      });
      return;
    }
    setAllocModalTeam(team);
    setAllocModalMode(mode);
    setAllocModalDefaultDate(defaultDate);
    setAllocModalOpen(true);
  };

  // Opções dinâmicas de especialidades existentes + catálogo
  const allAvailableSpecialties = useMemo(() => {
    const set = new Set<string>(TEAM_SPECIALTIES_CATALOG);
    teams.forEach((t) => (t.specialties || []).forEach((s) => set.add(s)));
    return Array.from(set);
  }, [teams]);

  // Tarefas agrupadas por equipa para contadores rápidos nos cartões (Secção 1.4)
  const teamTasksSummaryMap = useMemo(() => {
    const map = new Map<
      string,
      { pendingCount: number; inExecutionCount: number; completedCount: number; totalCount: number }
    >();
    teams.forEach((team) => {
      const tTasks = filterTasksForTeam(team, companyTasks);
      let pendingCount = 0;
      let inExecutionCount = 0;
      let completedCount = 0;
      tTasks.forEach((task) => {
        if (
          task.status === 'concluida_funcionario' ||
          task.status === 'confirmada_chefe' ||
          task.execution_status === 'concluida'
        ) {
          completedCount++;
        } else if (task.execution_status === 'em_execucao') {
          inExecutionCount++;
        } else {
          pendingCount++;
        }
      });
      map.set(team.id, {
        pendingCount,
        inExecutionCount,
        completedCount,
        totalCount: tTasks.length,
      });
    });
    return map;
  }, [teams, companyTasks]);

  // Alertas operacionais reais (Secção 1.6)
  const operationalAlerts = useMemo(
    () =>
      computeOperationalAlerts({
        teams,
        employees,
        sites,
        tasks: companyTasks,
      }),
    [teams, employees, sites, companyTasks]
  );

  // Filtragem e Ordenação completas (Secção 1.2)
  const filteredAndSortedTeams = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const result = teams.filter((t) => {
      // Por defeito, oculta arquivadas exceto quando o filtro 'arquivadas' está selecionado
      if (statusFilter === 'arquivadas') {
        if (!t.is_archived) return false;
      } else {
        if (t.is_archived) return false;
      }

      const opStatus = getTeamOperationalStatus({
        team: t,
        entries,
      });

      if (statusFilter === 'em_obra') {
        if (opStatus !== 'alocada' && opStatus !== 'em_atividade') return false;
      } else if (statusFilter === 'disponiveis') {
        if (opStatus !== 'disponivel') return false;
      } else if (statusFilter === 'em_atividade') {
        if (opStatus !== 'em_atividade') return false;
      }

      // Filtro por Obra associada
      if (siteFilter !== 'todas') {
        const selectedSiteObj = sites.find((s) => s.id === siteFilter);
        const matchesId = t.current_site_id === siteFilter;
        const matchesName =
          selectedSiteObj &&
          t.current_site_name?.trim().toLowerCase() === selectedSiteObj.name.trim().toLowerCase();
        if (!matchesId && !matchesName) return false;
      }

      // Filtro por Especialidade
      if (specialtyFilter !== 'todas') {
        const specs = t.specialties || [];
        if (!specs.some((s) => s.toLowerCase() === specialtyFilter.toLowerCase())) {
          return false;
        }
      }

      // Filtro por Disponibilidade numa data
      if (availabilityDateFilter) {
        if (!isTeamAvailableOnDate(t, availabilityDateFilter)) {
          return false;
        }
      }

      // Filtro por Quantidade de membros
      if (memberCountFilter !== 'todos') {
        const count = getTeamTotalPeople(t);
        if (memberCountFilter === '1_3' && (count < 1 || count > 3)) return false;
        if (memberCountFilter === '4_6' && (count < 4 || count > 6)) return false;
        if (memberCountFilter === '7_mais' && count < 7) return false;
      }

      // Pesquisa textual
      if (q) {
        const matchesName = t.name.toLowerCase().includes(q);
        const matchesLeader = (t.leader_name || '').toLowerCase().includes(q);
        const matchesMembers = (t.member_names || []).some((m) => m.toLowerCase().includes(q));
        const matchesSite = (t.current_site_name || '').toLowerCase().includes(q);
        const matchesSpec = (t.specialties || []).some((s) => s.toLowerCase().includes(q));
        if (!matchesName && !matchesLeader && !matchesMembers && !matchesSite && !matchesSpec) {
          return false;
        }
      }

      return true;
    });

    result.sort((a, b) => {
      if (sortBy === 'nome_desc') {
        return b.name.localeCompare(a.name, 'pt-PT');
      }
      if (sortBy === 'membros_desc') {
        return getTeamTotalPeople(b) - getTeamTotalPeople(a);
      }
      if (sortBy === 'membros_asc') {
        return getTeamTotalPeople(a) - getTeamTotalPeople(b);
      }
      if (sortBy === 'recente_criada') {
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      }
      if (sortBy === 'recente_alocada') {
        const tA = a.allocated_at ? new Date(a.allocated_at).getTime() : 0;
        const tB = b.allocated_at ? new Date(b.allocated_at).getTime() : 0;
        return tB - tA;
      }
      return a.name.localeCompare(b.name, 'pt-PT');
    });

    return result;
  }, [
    teams,
    entries,
    sites,
    searchTerm,
    statusFilter,
    siteFilter,
    specialtyFilter,
    availabilityDateFilter,
    memberCountFilter,
    sortBy,
  ]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    statusFilter !== 'todas' ||
    siteFilter !== 'todas' ||
    specialtyFilter !== 'todas' ||
    Boolean(availabilityDateFilter) ||
    memberCountFilter !== 'todos' ||
    sortBy !== 'nome_asc';

  const clearAllFilters = () => {
    setSearchTerm('');
    setStatusFilter('todas');
    setSiteFilter('todas');
    setSpecialtyFilter('todas');
    setAvailabilityDateFilter('');
    setMemberCountFilter('todos');
    setSortBy('nome_asc');
  };

  // KPIs Gerais (Secção 1.1) — calculados sobre as equipas ativas
  const activeNonArchivedTeams = useMemo(() => teams.filter((t) => !t.is_archived), [teams]);
  const archivedTeamsCount = useMemo(() => teams.filter((t) => t.is_archived).length, [teams]);

  const totalTeamsKpi = activeNonArchivedTeams.length;
  const allocatedTeamsKpi = useMemo(
    () =>
      activeNonArchivedTeams.filter((t) => Boolean(t.current_site_id || t.current_site_name))
        .length,
    [activeNonArchivedTeams]
  );
  const inActivityTeamsKpi = useMemo(
    () =>
      activeNonArchivedTeams.filter(
        (t) => getTeamOperationalStatus({ team: t, entries }) === 'em_atividade'
      ).length,
    [activeNonArchivedTeams, entries]
  );
  const availableTeamsKpi = useMemo(
    () =>
      activeNonArchivedTeams.filter((t) => !t.current_site_id && !t.current_site_name).length,
    [activeNonArchivedTeams]
  );
  const uniqueCollaboratorsKpi = useMemo(() => {
    const uniqueEmpIds = new Set<string>();
    activeNonArchivedTeams.forEach((t) => {
      if (t.leader_id) uniqueEmpIds.add(t.leader_id);
      t.member_ids?.forEach((id) => {
        if (id) uniqueEmpIds.add(id);
      });
    });
    return uniqueEmpIds.size;
  }, [activeNonArchivedTeams]);

  const number = new Intl.NumberFormat(language);
  const metrics = [
    { label: 'Total de Equipas', value: totalTeamsKpi, detail: archivedTeamsCount ? t('Arquivadas ({count})', { count: number.format(archivedTeamsCount) }) : '', Icon: Users },
    { label: 'Equipas em Obra', value: allocatedTeamsKpi, detail: t('Em atividade hoje ({count})', { count: number.format(inActivityTeamsKpi) }), Icon: Building2 },
    { label: 'Equipas Disponíveis', value: availableTeamsKpi, Icon: Flag },
    { label: 'Colaboradores Integrados', value: uniqueCollaboratorsKpi, Icon: UserCheck },
  ];

  function openTeam(team: Team) {
    setDetailInitialTab('visao_geral');
    setSelectedTeamForDetail(team);
  }

  // Se uma equipa foi selecionada para ver detalhes, renderiza TeamDetailPage
  if (selectedTeamForDetail) {
    return (
      <>
        <TeamDetailPage
          team={selectedTeamForDetail}
          allTeams={teams}
          employees={employees}
          sites={sites}
          entries={entries}
          companyId={companyId}
          initialTab={detailInitialTab}
          onBack={() => {
            setSelectedTeamForDetail(null);
            onSearchTeamClose?.();
            setDetailInitialTab('visao_geral');
            loadTeamsData();
          }}
          onTeamUpdated={(updated) => {
            setSelectedTeamForDetail(updated);
            setTeams((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          }}
          onEditTeamRequest={(teamToEdit) => {
            openEditModal(teamToEdit);
          }}
          onOpenEmployee={onOpenEmployee}
          onOpenSite={onOpenSite}
          showNotice={showNotice}
        />

        {/* Permite editar a equipa a partir da página de detalhes sem sair dela */}
        {isModalOpen && renderTeamFormModal()}
      </>
    );
  }

  function renderTeamFormModal() {
    return (
      <div
        className="flat-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="team-dialog-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) handleSafeCloseModal();
        }}
      >
        <div
          className="flat-modal-box team-editor"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flat-modal-header">
            <h3
              id="team-dialog-title"
              className="flat-modal-title"
            >
              <span><Users size={21} aria-hidden="true" /></span>
              {editingTeam ? t("Editar Equipa") : t("Criar Nova Equipa")}
            </h3>
            <button
              type="button"
              onClick={handleSafeCloseModal}
              className="btn-icon"
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-muted)' }}
              aria-label={t("Fechar")}
              disabled={saving}
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="team-editor-body">
            <fieldset>
              <legend>{t('Identificação')}</legend>
              <div className="team-editor-fields">
            {/* Nome da Equipa */}
            <div className="flat-form-group">
              <label htmlFor="team-editor-name">{t("Nome da Equipa *")}</label>
              <input
                id="team-editor-name"
                type="text"
                required
                placeholder="Ex: Equipa 1, Equipa de Alvenaria, Equipa Elétrica..."
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setIsFormDirty(true);
                }}
                style={{ padding: '9px 12px' }}
              />
            </div>

            {/* Líder da Equipa */}
            <div className="flat-form-group">
              <label htmlFor="team-editor-leader">{t("Líder da Equipa *")}</label>
              <select
                id="team-editor-leader"
                value={leaderId}
                onChange={(e) => handleLeaderChange(e.target.value)}
                style={{ padding: '9px 12px' }}
                required
              >
                <option value="">{t("Selecione o líder responsável...")}</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id} disabled={emp.is_active === false}>
                    {emp.full_name} ({emp.job_title || 'Colaborador'}){' '}
                    {emp.phone ? `• ${emp.phone}` : ''}
                    {emp.is_active === false ? ' [INATIVO]' : ''}
                  </option>
                ))}
              </select>
            </div>
              </div>
            </fieldset>

            <fieldset>
              <legend>{t('Especialidades da Equipa')}</legend>
            <div className="flat-form-group">
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                {allAvailableSpecialties.map((spec) => {
                  const active = selectedSpecialties.includes(spec);
                  return (
                    <button
                      key={spec}
                      type="button"
                      onClick={() => toggleSpecialty(spec)}
                      aria-pressed={active}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: active
                          ? '1px solid var(--primary)'
                          : '1px solid var(--border-color)',
                        backgroundColor: active
                          ? 'var(--primary-subtle)'
                          : 'var(--bg-card-subtle)',
                        color: active ? 'var(--primary)' : 'var(--text-muted)',
                        transition: 'all 0.15s',
                      }}
                    >
                      {active ? `✓ ${spec}` : spec}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  type="text"
                  placeholder={t("Outra especialidade personalizada...")}
                  aria-label={t("Outra especialidade personalizada...")}
                  value={customSpecialtyInput}
                  onChange={(e) => setCustomSpecialtyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomSpecialty();
                    }
                  }}
                  style={{ flex: 1, padding: '7px 10px', fontSize: 12 }}
                />
                <button
                  type="button"
                  onClick={handleAddCustomSpecialty}
                  className="btn-flat-secondary"
                  style={{ padding: '7px 12px', fontSize: 11, fontWeight: 700 }}
                >
                  {t("+ Adicionar")}
                </button>
              </div>
            </div>

            </fieldset>
            <fieldset>
              <legend>{t('Integrantes')} ({number.format(selectedMembers.length)})</legend>
            <div className="flat-form-group">

              {/* Pills dos membros já adicionados */}
              {selectedMembers.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {selectedMembers.map((member) => {
                    const empObj = employees.find((e) => e.id === member.id);
                    const isInactive = empObj && empObj.is_active === false;
                    return (
                      <span
                        key={member.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          fontSize: 12,
                          fontWeight: 600,
                          padding: '4px 8px',
                          borderRadius: 6,
                          backgroundColor: isInactive
                            ? 'rgba(239, 68, 68, 0.12)'
                            : 'var(--primary-subtle)',
                          border: `1px solid ${
                            isInactive ? 'rgba(239, 68, 68, 0.4)' : 'var(--border-color)'
                          }`,
                          color: isInactive ? 'var(--danger)' : 'var(--text-main)',
                        }}
                      >
                        {member.name}
                        {isInactive && <span style={{ fontSize: 9 }}>(Inativo)</span>}
                        <button
                          type="button"
                          onClick={() => handleRemoveMember(member.id)}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            cursor: 'pointer',
                            color: 'var(--danger)',
                            padding: 0,
                            display: 'flex',
                            alignItems: 'center',
                          }}
                          title={t("Remover da equipa")}
                        >
                          <X size={13} />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Caixa de Digitação com Auto-completar dinâmico */}
              <div style={{ position: 'relative' }}>
                <Search
                  size={14}
                  style={{
                    position: 'absolute',
                    left: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                  }}
                />
                <input
                  ref={memberInputRef}
                  type="text"
                  placeholder={t("Pesquisar colaborador")}
                  aria-label={t("Pesquisar colaborador")}
                  value={memberSearchQuery}
                  onChange={(e) => {
                    setMemberSearchQuery(e.target.value);
                    setShowMemberSuggestions(true);
                  }}
                  onFocus={() => {
                    if (memberSearchQuery.trim()) setShowMemberSuggestions(true);
                  }}
                  style={{ padding: '9px 12px 9px 32px', width: '100%' }}
                />
              </div>

              {/* Caixa de Sugestões */}
              {showMemberSuggestions && filteredEmployeeSuggestions.length > 0 && (
                <div
                  ref={suggestionsBoxRef}
                  className="team-editor-suggestions"
                >
                  {filteredEmployeeSuggestions.map((emp) => {
                    const otherActiveTeam = teams.find(
                      (t) =>
                        !t.is_archived &&
                        t.id !== editingTeam?.id &&
                        Boolean(t.current_site_id || t.current_site_name) &&
                        (t.leader_id === emp.id || (t.member_ids || []).includes(emp.id))
                    );

                    return (
                      <button type="button"
                        key={emp.id}
                        onClick={() => {
                          if (emp.is_active === false) {
                            customAlert({
                              title: 'Colaborador Inativo',
                              message: `${emp.full_name} está com o perfil inativo e não pode ser adicionado.`,
                              type: 'warning',
                            });
                            return;
                          }
                          handleAddMember(emp);
                        }}
                        style={{
                          padding: '8px 12px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          cursor: emp.is_active === false ? 'not-allowed' : 'pointer',
                          opacity: emp.is_active === false ? 0.55 : 1,
                          borderBottom: '1px solid var(--border-color)',
                          transition: 'background-color 0.1s',
                        }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.backgroundColor = 'var(--primary-subtle)')
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.backgroundColor = 'transparent')
                        }
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {emp.avatar_url ? (
                            <img
                              src={emp.avatar_url}
                              alt={emp.full_name}
                              width={26}
                              height={26}
                              loading="lazy"
                              decoding="async"
                              style={{ width: 26, height: 26, borderRadius: '50%', objectFit: 'cover' }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                backgroundColor: 'var(--primary-subtle)',
                                color: 'var(--primary)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: 11,
                                fontWeight: 800,
                              }}
                            >
                              {emp.full_name.charAt(0)}
                            </div>
                          )}
                          <div>
                            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-main)' }}>
                              {emp.full_name}
                            </div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              {emp.job_title || 'Colaborador'}
                              {otherActiveTeam
                                ? ` • Em obra (${otherActiveTeam.name})`
                                : ''}
                            </div>
                          </div>
                        </div>

                        <span style={{ fontSize: 11, color: 'var(--primary)', fontWeight: 700 }}>
                          {emp.is_active === false ? t("Inativo") : t("+ Adicionar")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            </fieldset>

            {/* Observações */}
            <div className="flat-form-group">
              <label htmlFor="team-editor-notes">{t("Notas / Observações")}</label>
              <textarea
                id="team-editor-notes"
                rows={2}
                placeholder="Informações operacionais, viatura atribuída ou observações..."
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setIsFormDirty(true);
                }}
                style={{ padding: '8px 12px', resize: 'none' }}
              />
            </div>

            </div>
            <div className="flat-modal-actions">
              <button
                type="button"
                onClick={handleSafeCloseModal}
                className="btn-flat-secondary"
                disabled={saving}
              >
                {t("Cancelar")}
              </button>
              <button
                type="submit"
                className="btn-flat-primary"
                disabled={saving}
                style={{ display: 'flex', alignItems: 'center', gap: 6 }}
              >
                {saving ? (
                  t("A guardar...")
                ) : (
                  <>
                    <CheckCircle2 size={15} />
                    {editingTeam ? t("Guardar Alterações") : t("Criar Equipa")}
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <section className="teams-directory" aria-label={t('Equipas')}>
      <dl className="content-panel teams-directory-stats">
        {metrics.map(({ label, value, detail, Icon }) => (
          <div key={label}>
            <dt><Icon size={16} aria-hidden="true" />{t(label)}</dt>
            <dd>{number.format(value)}</dd>
            {detail && <dd className="teams-directory-stat-detail">{detail}</dd>}
          </div>
        ))}
      </dl>
      <TeamOperationalAlerts
        alerts={operationalAlerts}
        onNavigateToTeam={(teamId, targetTab) => {
          const found = teams.find((t) => t.id === teamId);
          if (found) {
            setDetailInitialTab(targetTab || 'visao_geral');
            setSelectedTeamForDetail(found);
          }
        }}
      />

      <div className="content-panel teams-directory-toolbar">
        <p><Users size={16} aria-hidden="true" />{t('Equipas apresentadas')} <strong>{number.format(filteredAndSortedTeams.length)}</strong></p>
        <div className="teams-directory-controls">
          {hasActiveFilters && <button type="button" className="btn-flat-secondary" onClick={clearAllFilters}>
            <RotateCw size={14} aria-hidden="true" />{t('Limpar Filtros')}
          </button>}
          <button type="button" className="btn-flat-secondary"
            onClick={() => setViewMode(previous => previous === 'planner' ? 'list' : 'planner')}>
            <Calendar size={16} aria-hidden="true" />{t(viewMode === 'planner' ? 'Voltar às Equipas' : 'Planeamento Semanal')}
          </button>
          <button type="button" className="btn-flat-primary" onClick={openCreateModal}>
            <Plus size={16} aria-hidden="true" />{t('Criar Nova Equipa')}
          </button>
        </div>
      </div>
      <details className="content-panel teams-directory-filters">
        <summary><Filter size={15} aria-hidden="true" />{t('Filtros')}<ChevronsUpDown size={15} aria-hidden="true" /></summary>
        <div className="teams-directory-filter-body">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          {/* Caixa de Pesquisa */}
          <div style={{ position: 'relative', minWidth: 0, flex: '1 1 240px', maxWidth: 420 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              placeholder={t("Pesquisar por equipa, líder, membro, obra ou especialidade...")}
              aria-label={t("Pesquisar por equipa, líder, membro, obra ou especialidade...")}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px 8px 34px',
                borderRadius: 6,
                border: '1px solid var(--border-color)',
                backgroundColor: 'var(--bg-card-subtle)',
                color: 'var(--text-main)',
                fontSize: 13,
                outline: 'none',
              }}
            />
          </div>

          <div className="teams-directory-view" role="group" aria-label={t('Modo de visualização')}>
            <button type="button" className="btn-flat-secondary" aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')}>
              <List size={15} aria-hidden="true" />{t('Lista')}
            </button>
            <button type="button" className="btn-flat-secondary" aria-pressed={viewMode === 'cards'} onClick={() => setViewMode('cards')}>
              <LayoutGrid size={15} aria-hidden="true" />{t('Cards')}
            </button>
          </div>
        </div>

        {/* Linha de Filtros Avançados e Ordenação */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {/* Filtro Estado */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <Filter size={13} color="var(--text-muted)" />
            <select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilterOption)}
              style={{
                padding: '6px 10px',
                borderRadius: 6,
                border: '1px solid var(--border-color)',
                backgroundColor: 'var(--bg-card-subtle)',
                color: 'var(--text-main)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <option value="todas">{t("Estado: Todas Ativas")}</option>
              <option value="em_obra">{t("Em Obra (Alocadas)")}</option>
              <option value="em_atividade">{t("Em Atividade Hoje")}</option>
              <option value="disponiveis">{t("Disponíveis")}</option>
              <option value="arquivadas">Arquivadas ({archivedTeamsCount})</option>
            </select>
          </div>

          {/* Filtro Obra Associada */}
          <select
            aria-label="Filtrar por obra associada"
            value={siteFilter}
            onChange={(e) => setSiteFilter(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card-subtle)',
              color: 'var(--text-main)',
              fontSize: 12,
              fontWeight: 600,
              maxWidth: 200,
            }}
          >
            <option value="todas">{t("Obra: Todas")}</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          {/* Filtro Especialidade */}
          <select
            aria-label="Filtrar por especialidade"
            value={specialtyFilter}
            onChange={(e) => setSpecialtyFilter(e.target.value)}
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card-subtle)',
              color: 'var(--text-main)',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <option value="todas">{t("Especialidade: Todas")}</option>
            {allAvailableSpecialties.map((spec) => (
              <option key={spec} value={spec}>
                {spec}
              </option>
            ))}
          </select>

          {/* Filtro Quantidade de Membros */}
          <select
            aria-label="Filtrar por quantidade de membros"
            value={memberCountFilter}
            onChange={(e) => setMemberCountFilter(e.target.value as MemberCountFilterOption)}
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card-subtle)',
              color: 'var(--text-main)',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <option value="todos">{t("Integrantes: Todos")}</option>
            <option value="1_3">{t("1 a 3 integrantes")}</option>
            <option value="4_6">{t("4 a 6 integrantes")}</option>
            <option value="7_mais">{t("7 ou mais integrantes")}</option>
          </select>

          {/* Filtro Disponibilidade numa data */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '4px 8px',
              borderRadius: 6,
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-card-subtle)',
            }}
          >
            <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
              Livre em:
            </span>
            <input
              type="date"
              aria-label="Disponibilidade na data"
              value={availabilityDateFilter}
              onChange={(e) => setAvailabilityDateFilter(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-main)',
                fontSize: 12,
                outline: 'none',
              }}
            />
            {availabilityDateFilter && (
              <button
                type="button"
                onClick={() => setAvailabilityDateFilter('')}
                style={{
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: 0,
                  fontSize: 11,
                }}
                title="Limpar data"
              >
                ✕
              </button>
            )}
          </div>

          {/* Ordenação */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginLeft: 'auto' }}>
            <ArrowUpDown size={13} color="var(--text-muted)" />
            <select
              aria-label="Ordenar equipas"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortByOption)}
              style={{
                padding: '6px 10px',
                borderRadius: 6,
                border: '1px solid var(--border-color)',
                backgroundColor: 'var(--bg-card-subtle)',
                color: 'var(--text-main)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <option value="nome_asc">{t("Ordenar: Nome (A–Z)")}</option>
              <option value="nome_desc">{t("Ordenar: Nome (Z–A)")}</option>
              <option value="membros_desc">{t("Maior Qtd. de Membros")}</option>
              <option value="membros_asc">{t("Menor Qtd. de Membros")}</option>
              <option value="recente_criada">{t("Mais Recentemente Criada")}</option>
              <option value="recente_alocada">{t("Mais Recentemente Alocada")}</option>
            </select>
          </div>
        </div>
        </div>
      </details>

      {/* ================================================================== */}
      {/* 1.5 PLANEAMENTO SEMANAL                                            */}
      {/* ================================================================== */}
      {viewMode === 'planner' && (
        <TeamWeeklyPlanner
          teams={teams}
          sites={sites}
          employees={employees}
          selectedDateFilter={availabilityDateFilter}
          onSelectDateFilter={(d) => setAvailabilityDateFilter(d)}
          onSelectTeam={(team) => {
            setDetailInitialTab('visao_geral');
            setSelectedTeamForDetail(team);
          }}
          onOpenAllocateModal={(team, defaultDate) =>
            openQuickAllocationModal(team, 'allocate', defaultDate)
          }
        />
      )}

      {/* ================================================================== */}
      {/* CONTEÚDO PRINCIPAL: CARDS OU TABELA                                */}
      {/* ================================================================== */}
      {viewMode !== 'planner' &&
        (loading ? (
          <CardsGridSkeleton count={6} />
        ) : filteredAndSortedTeams.length === 0 ? (
          <div
            className="content-panel"
            style={{
              padding: '50px 20px',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 54,
                height: 54,
                borderRadius: '50%',
                backgroundColor: 'var(--primary-subtle)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Users size={26} />
            </div>
            <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
              {t("Nenhuma equipa encontrada")}
            </h3>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', margin: 0, maxWidth: 440 }}>
              {hasActiveFilters
                ? t("Não foram encontradas equipas correspondentes aos filtros aplicados.")
                : t("Ainda não cadastrou nenhuma equipa na sua empresa. Crie a primeira para organizar os seus colaboradores.")}
            </p>
            <div style={{ display: 'flex', gap: 10, marginTop: 6 }}>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="btn-flat-secondary"
                  style={{ padding: '8px 14px', fontSize: 12, fontWeight: 700 }}
                >
                  {t("Limpar Filtros")}
                </button>
              )}
              <button
                type="button"
                onClick={openCreateModal}
                className="btn-flat-primary"
                style={{ padding: '8px 16px', fontSize: 13 }}
              >
                <Plus size={15} />{' '}{t("Criar Nova Equipa")}
              </button>
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          /* 1.4 VISUALIZAÇÃO EM GRELHA (CARTÕES MELHORADOS) */
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))',
              gap: 16,
            }}
          >
            {filteredAndSortedTeams.map((team) => {
              const isAllocated = Boolean(team.current_site_id || team.current_site_name);
              const opStatus = getTeamOperationalStatus({ team, entries });
              const badgeMeta = getOperationalStatusBadgeMeta(opStatus);
              const leaderEmp = employees.find((e) => e.id === team.leader_id);
              const totalIntegrantes = getTeamTotalPeople(team);
              const taskSummary = teamTasksSummaryMap.get(team.id) || {
                pendingCount: 0,
                inExecutionCount: 0,
                completedCount: 0,
                totalCount: 0,
              };

              // Formatação real da data/hora de alocação (NUNCA inventar '08:00' se não registado)
              const allocDateFormatted = team.allocated_at
                ? new Date(team.allocated_at).toLocaleDateString(language, {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                  })
                : null;
              const allocTimeFormatted =
                team.allocation_start_time ||
                (team.allocated_at && !team.allocated_at.endsWith('T00:00:00.000Z')
                  ? new Date(team.allocated_at).toLocaleTimeString(language, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : null);

              return (
                <div
                  key={team.id}
                  className="content-panel"
                  onClick={() => {
                    setDetailInitialTab('visao_geral');
                    setSelectedTeamForDetail(team);
                  }}
                  style={{
                    padding: 20,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 14,
                    transition: 'border-color 0.2s, transform 0.15s, box-shadow 0.2s',
                    position: 'relative',
                    cursor: 'pointer',
                    opacity: team.is_archived ? 0.8 : 1,
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {/* Topo do Card: Nome, Estado Operacional e Ações de Edição/Arquivo */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 10,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <h3
                          style={{
                            fontSize: 17,
                            fontWeight: 800,
                            color: 'var(--text-main)',
                            margin: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {team.name}
                        </h3>

                        {/* Badge de Estado Operacional (Secção 3.5) */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '3px 8px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              backgroundColor: badgeMeta.bg,
                              color: badgeMeta.color,
                              border: `1px solid ${badgeMeta.border}`,
                            }}
                          >
                            <span
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                backgroundColor: badgeMeta.dotColor,
                              }}
                            />
                            {badgeMeta.label}
                          </span>

                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              color: 'var(--text-muted)',
                              backgroundColor: 'var(--bg-card-subtle)',
                              padding: '2px 7px',
                              borderRadius: 6,
                              border: '1px solid var(--border-color)',
                            }}
                          >
                            {totalIntegrantes}{' '}
                            {totalIntegrantes === 1 ? t("integrante") : t("integrantes")}
                          </span>
                        </div>
                      </div>

                      <div
                        style={{ display: 'flex', gap: 6, flexShrink: 0 }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEditModal(team)}
                          className="btn-flat-secondary"
                          style={{ padding: '6px 8px' }}
                          title={t("Editar Equipa")}
                          aria-label={`Editar ${team.name}`}
                        >
                          <Edit2 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchive(team)}
                          className={team.is_archived ? 'btn-flat-primary' : 'btn-flat-secondary'}
                          style={{ padding: '6px 8px' }}
                          title={team.is_archived ? t("Restaurar Equipa") : t("Arquivar Equipa")}
                          aria-label={team.is_archived ? `Restaurar ${team.name}` : `Arquivar ${team.name}`}
                        >
                          {team.is_archived ? <RotateCcw size={13} /> : <Archive size={13} />}
                        </button>
                        {team.is_archived && (
                          <button
                            type="button"
                            onClick={() => handlePermanentDelete(team)}
                            className="btn-flat-danger"
                            style={{ padding: '6px 8px' }}
                            title="Eliminar Permanentemente"
                            aria-label={`Eliminar ${team.name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Especialidades da Equipa (Secção 1.3) */}
                    {team.specialties && team.specialties.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                        {team.specialties.map((spec) => (
                          <span
                            key={spec}
                            style={{
                              fontSize: 10,
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: 999,
                              backgroundColor: 'var(--primary-subtle)',
                              color: 'var(--primary)',
                            }}
                          >
                            {spec}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Informações do Líder */}
                    <div
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        backgroundColor: 'var(--bg-card-subtle)',
                        border: '1px solid var(--border-color)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        {leaderEmp?.avatar_url ? (
                          <img
                            src={leaderEmp.avatar_url}
                            alt={team.leader_name}
                            width={34}
                            height={34}
                            loading="lazy"
                            decoding="async"
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: '1px solid var(--primary)',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 34,
                              height: 34,
                              borderRadius: '50%',
                              backgroundColor: 'var(--primary-subtle)',
                              color: 'var(--primary)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 14,
                              fontWeight: 800,
                              flexShrink: 0,
                            }}
                          >
                            {(team.leader_name || 'L').charAt(0)}
                          </div>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: 'var(--text-main)',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              flexWrap: 'wrap',
                            }}
                          >
                            <span>{team.leader_name || 'Sem líder'}</span>
                            <span
                              className="badge-flat primary"
                              style={{ fontSize: 9, padding: '1px 6px' }}
                            >
                              Líder
                            </span>
                          </div>
                          {team.leader_phone && (
                            <div
                              style={{
                                fontSize: 11,
                                color: 'var(--text-muted)',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                marginTop: 1,
                              }}
                            >
                              <Phone size={11} /> {team.leader_phone}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Obra Atual e Data/Hora Real de Alocação */}
                    {isAllocated ? (
                      <div
                        style={{
                          padding: '9px 12px',
                          borderRadius: 8,
                          backgroundColor: 'var(--success-subtle)',
                          border: '1px solid rgba(16, 185, 129, 0.28)',
                          fontSize: 12,
                          color: 'var(--success)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700 }}>
                          <Building2 size={14} />
                          <span style={{ color: 'var(--text-main)' }}>
                            {team.current_site_name || 'Obra Alocada'}
                          </span>
                        </div>
                        {(allocDateFormatted || allocTimeFormatted) && (
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              fontSize: 11,
                              color: 'var(--text-muted)',
                            }}
                          >
                            <Clock size={12} />
                            <span>
                              {t("Início:")}{' '}
                              <strong>
                                {allocDateFormatted || 'Data registada'}
                                {allocTimeFormatted ? ` às ${allocTimeFormatted}` : ''}
                              </strong>
                              {team.allocation_end_date
                                ? ` • Até ${team.allocation_end_date
                                    .split('-')
                                    .reverse()
                                    .join('/')}`
                                : ''}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-card-subtle)',
                          border: '1px dashed var(--border-color)',
                          fontSize: 12,
                          color: 'var(--text-muted)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <Building2 size={14} />
                        <span>Sem alocação ativa em obra</span>
                      </div>
                    )}

                    {/* Indicadores de Tarefas Pendentes e em Execução */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 10px',
                        borderRadius: 6,
                        backgroundColor: 'var(--bg-card-subtle)',
                        border: '1px solid var(--border-color)',
                        fontSize: 11,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          color: 'var(--text-muted)',
                          fontWeight: 600,
                        }}
                      >
                        <CheckSquare size={13} color="var(--primary)" />
                        Tarefas:
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ color: '#F59E0B', fontWeight: 700 }}>
                          {taskSummary.pendingCount}{t("pendente(s)")}
                        </span>
                        <span style={{ color: 'var(--border-color)' }}>•</span>
                        <span style={{ color: '#3B82F6', fontWeight: 700 }}>
                          {taskSummary.inExecutionCount} em execução
                        </span>
                      </div>
                    </div>

                    {/* Integrantes da Equipa */}
                    <div>
                      <div
                        style={{
                          fontSize: 10,
                          fontWeight: 700,
                          color: 'var(--text-muted)',
                          textTransform: 'uppercase',
                          marginBottom: 5,
                        }}
                      >
                        Membros ({team.member_names?.length || 0})
                      </div>
                      {team.member_names && team.member_names.length > 0 ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                          {team.member_names.slice(0, 5).map((mName, mIdx) => (
                            <span
                              key={mIdx}
                              style={{
                                fontSize: 11,
                                fontWeight: 600,
                                padding: '2px 7px',
                                borderRadius: 6,
                                backgroundColor: 'var(--bg-card-subtle)',
                                border: '1px solid var(--border-color)',
                                color: 'var(--text-main)',
                              }}
                            >
                              {mName}
                            </span>
                          ))}
                          {team.member_names.length > 5 && (
                            <span
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                padding: '2px 7px',
                                borderRadius: 6,
                                backgroundColor: 'var(--primary-subtle)',
                                color: 'var(--primary)',
                              }}
                            >
                              +{team.member_names.length - 5}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          Apenas o líder associado.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Ações Rápidas no Rodapé do Cartão (Secção 1.4) */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      borderTop: '1px solid var(--border-color)',
                      paddingTop: 12,
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!team.is_archived && (
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {!isAllocated ? (
                          <button
                            type="button"
                            onClick={() => openQuickAllocationModal(team, 'allocate')}
                            className="btn-flat-primary"
                            style={{
                              flex: 1,
                              padding: '7px 10px',
                              fontSize: 11,
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 5,
                            }}
                          >
                            <Building2 size={13} />
                            {t("Alocar a Obra")}
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => openQuickAllocationModal(team, 'transfer')}
                              className="btn-flat-secondary"
                              style={{
                                flex: 1,
                                padding: '7px 8px',
                                fontSize: 11,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4,
                              }}
                              title="Transferir para outra obra"
                            >
                              <ArrowRightLeft size={12} />
                              {t("Transferir")}
                            </button>
                            <button
                              type="button"
                              onClick={() => openQuickAllocationModal(team, 'finish')}
                              className="btn-flat-secondary"
                              style={{
                                flex: 1,
                                padding: '7px 8px',
                                fontSize: 11,
                                fontWeight: 700,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 4,
                                color: 'var(--danger)',
                              }}
                              title="Terminar alocação atual"
                            >
                              <Square size={12} />
                              {t("Terminar")}
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setDetailInitialTab('visao_geral');
                        setSelectedTeamForDetail(team);
                      }}
                      className="btn-flat-secondary"
                      style={{
                        width: '100%',
                        padding: '8px 12px',
                        fontSize: 12,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                        borderRadius: 8,
                      }}
                    >
                      <BarChart2 size={14} />
                      {t("Ver Detalhes & Operação")}
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="content-panel teams-directory-table">
            <div className="flat-table-wrap" role="region" aria-label={t('Lista de equipas')} tabIndex={0}>
              <table className="flat-table">
                <thead><tr>{['Equipa & Especialidades', 'Líder Responsável', 'Integrantes', 'Obra Atual', 'Tarefas', 'Estado', 'Ações']
                  .map(label => <th key={label} scope="col">{t(label)}</th>)}</tr></thead>
                <tbody>
                  {filteredAndSortedTeams.map(team => {
                    const allocated = Boolean(team.current_site_id || team.current_site_name);
                    const badge = getOperationalStatusBadgeMeta(getTeamOperationalStatus({ team, entries }));
                    const leader = employees.find(employee => employee.id === team.leader_id);
                    const avatar = toSafeExternalUrl(leader?.avatar_url);
                    const tasks = teamTasksSummaryMap.get(team.id);
                    return (
                      <tr key={team.id} onClick={event => {
                        if (event.target instanceof Element && !event.target.closest('button')) openTeam(team);
                      }}>
                        <td>
                          <button type="button" className="teams-directory-name" onClick={() => openTeam(team)}>
                            <span className="teams-directory-avatar"><Users size={17} aria-hidden="true" /></span>
                            <strong>{team.name}</strong>
                          </button>
                          {!!team.specialties?.length && <small className="teams-directory-specialties">{team.specialties.join(' · ')}</small>}
                        </td>
                        <td>
                          <div className="teams-directory-leader">
                            <span className="teams-directory-avatar" aria-hidden="true">
                              {avatar ? <img src={avatar} alt="" loading="lazy" decoding="async" /> : team.leader_name?.slice(0, 1) || '—'}
                            </span>
                            <div><strong>{team.leader_name || '—'}</strong>{team.leader_phone && <small>{team.leader_phone}</small>}</div>
                          </div>
                        </td>
                        <td>{number.format(getTeamTotalPeople(team))}</td>
                        <td>
                          {team.current_site_name || t('Sem Obra Alocada')}
                          {team.allocated_at && <small>{t('Início:')} {new Date(team.allocated_at).toLocaleDateString(language)}
                            {team.allocation_start_time ? ' · ' + team.allocation_start_time : ''}</small>}
                        </td>
                        <td>{number.format(tasks?.totalCount ?? 0)}
                          <small>{t('Pendentes ({count})', { count: number.format(tasks?.pendingCount ?? 0) })}</small>
                        </td>
                        <td><span className="teams-directory-status" style={{ background: badge.bg, color: badge.color, borderColor: badge.border }}>
                          {t(badge.label)}
                        </span></td>
                        <td>
                          <DirectoryActions label={t('Ações de {name}', { name: team.name })} actions={[
                            { label: t('Detalhes'), icon: <Eye size={16} aria-hidden="true" />, onSelect: () => openTeam(team) },
                            { label: t('Editar Equipa'), icon: <Edit2 size={16} aria-hidden="true" />, onSelect: () => openEditModal(team) },
                            ...(!team.is_archived && !allocated
                              ? [{ label: t('Alocar a uma Obra'), icon: <Building2 size={16} aria-hidden="true" />, onSelect: () => openQuickAllocationModal(team, 'allocate') }]
                              : []),
                            ...(!team.is_archived && allocated ? [
                              { label: t('Transferir Obra'), icon: <ArrowRightLeft size={16} aria-hidden="true" />, onSelect: () => openQuickAllocationModal(team, 'transfer') },
                              { label: t('Terminar Alocação'), icon: <X size={16} aria-hidden="true" />, onSelect: () => openQuickAllocationModal(team, 'finish') },
                            ] : []),
                            { label: t(team.is_archived ? 'Restaurar Equipa' : 'Arquivar Equipa'),
                              icon: team.is_archived ? <RotateCcw size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />,
                              onSelect: () => handleToggleArchive(team) },
                            ...(team.is_archived ? [{ label: t('Eliminar Equipa'), icon: <Trash2 size={16} aria-hidden="true" />,
                              danger: true, onSelect: () => handlePermanentDelete(team) }] : []),
                          ]}/>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}

      {/* ================================================================== */}
      {/* DIALOG DE CRIAÇÃO / EDIÇÃO DE EQUIPA                               */}
      {/* ================================================================== */}
      {isModalOpen && renderTeamFormModal()}

      {/* ================================================================== */}
      {/* DIALOG DE ALOCAÇÃO / TRANSFERÊNCIA / TÉRMINO RÁPIDO                */}
      {/* ================================================================== */}
      <TeamAllocationModal
        isOpen={allocModalOpen}
        mode={allocModalMode}
        team={allocModalTeam}
        sites={sites}
        employees={employees}
        companyId={companyId}
        defaultDate={allocModalDefaultDate}
        onClose={() => {
          setAllocModalOpen(false);
          setAllocModalTeam(null);
        }}
        onSuccess={(updatedTeam, msg) => {
          setTeams((prev) => prev.map((t) => (t.id === updatedTeam.id ? updatedTeam : t)));
          setAllocModalOpen(false);
          setAllocModalTeam(null);
          if (showNotice) showNotice(msg);
        }}
      />
    </section>
  );
}
