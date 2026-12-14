import { localDateKey, weekdayLabels } from '../lib/localeFormat';
import { toSafeExternalUrl } from '../lib/urlSafety';
import { useLanguage } from '../context/LanguageContext';
import { calculateApprovedEmployeeHours } from '../components/teams/teamOperations';
import React, { useEffect, useId, useState } from 'react';
import {
  AlertCircle, AlertTriangle, ArrowLeft, Briefcase, Building2, Calendar, Check,
  CheckCircle2, ChevronLeft, ChevronRight, Clock, Euro, Eye, EyeOff, FileText,
  Image as ImageIcon, Pencil, Plus, User, X, XCircle,
} from 'lucide-react';
import {
  EmployeeProfile,
  TimeEntry,
  ConstructionSite,
  AbsenceJustification,
  EntryType,
} from '../types';
import {
  getAbsenceJustifications,
  updateAbsenceJustificationStatus,
  createManualTimeEntry,
} from '../lib/supabase';
import './employeeDetail.css';

interface EmployeeDetailPageProps {
  employee: EmployeeProfile;
  sites: (Pick<ConstructionSite, 'id' | 'name'> & Partial<Pick<ConstructionSite, 'share_code'>>)[];
  entries: TimeEntry[];
  focusedEntry?: TimeEntry | null;
  onValidateEntry?: (entryId: number, status: 'aprovado' | 'rejeitado') => Promise<void>;
  onBack: () => void;
  onEdit?: () => void;
  showNotice: (msg: string) => void;
  onEntryAdded?: (entry: TimeEntry) => void;
  delegated?: {
    showSalary: boolean;
    showEntries: boolean;
    showAbsences: boolean;
    absences: AbsenceJustification[];
    registerEntry?: (entry: Parameters<typeof createManualTimeEntry>[0]) => Promise<void>;
    approveAbsence?: (id: string) => Promise<void>;
    rejectAbsence?: (id: string) => Promise<void>;
  };
}


export function EmployeeDetailPage({
  employee,
  sites,
  entries,
  focusedEntry,
  onValidateEntry,
  onBack,
  onEdit,
  showNotice,
  onEntryAdded,
  delegated,
}: EmployeeDetailPageProps) {
  const { t, language } = useLanguage();
  const panelId = useId();
  const [section, setSection] = useState<'overview' | 'attendance' | 'entries' | 'justifications'>(focusedEntry ? 'entries' : 'overview');
  const [validatingEntry, setValidatingEntry] = useState(false);
  const [pinVisible, setPinVisible] = useState(false);

  // Registos de ponto locais e sincronizados
  const [localEntries, setLocalEntries] = useState<TimeEntry[]>(entries);
  useEffect(() => {
    setLocalEntries(entries);
  }, [entries]);

  // Modal para Patrão Registar Presença Manual
  const [addPresenceModalOpen, setAddPresenceModalOpen] = useState(false);
  const [presenceDate, setPresenceDate] = useState(new Date().toISOString().slice(0, 10));
  const [presenceTime, setPresenceTime] = useState('08:00');
  const [presenceType, setPresenceType] = useState<EntryType>('entrada');
  const [presenceSiteId, setPresenceSiteId] = useState('');
  const [presenceNotes, setPresenceNotes] = useState('Presença registada manualmente pela gerência');
  const [submittingPresence, setSubmittingPresence] = useState(false);

  // Filtra picagens apenas deste colaborador
  const empEntries = localEntries.filter((e) => e.employee_id === employee.id);
  if (focusedEntry?.employee_id === employee.id && !empEntries.some(entry => entry.id === focusedEntry.id)) {
    empEntries.push(focusedEntry);
  }
  empEntries.sort((a, b) => Date.parse(b.recorded_at) - Date.parse(a.recorded_at) || b.id - a.id);
  const pendingCount = empEntries.filter((e) => e.status === 'pendente').length;

  useEffect(() => {
    if (section === 'entries' && focusedEntry) {
      document.getElementById('employee-time-entry-' + focusedEntry.id)?.scrollIntoView({ block: 'center' });
    }
  }, [section, focusedEntry?.id]);

  async function validateFocusedEntry(status: 'aprovado' | 'rejeitado') {
    if (!focusedEntry || !onValidateEntry) return;
    setValidatingEntry(true);
    try { await onValidateEntry(focusedEntry.id, status); }
    finally { setValidatingEntry(false); }
  }

  const handleCreateManualPresence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!presenceDate || !presenceTime) {
      alert('Selecione a data e o horário.');
      return;
    }
    setSubmittingPresence(true);
    try {
      const recordedAt = `${presenceDate}T${presenceTime}:00.000Z`;
      const entry = {
        employee_id: employee.id,
        company_id: employee.company_id,
        site_id: presenceSiteId || null,
        entry_type: presenceType,
        work_date: presenceDate,
        recorded_at: recordedAt,
        notes: presenceNotes || null,
        status: 'aprovado' as const,
      };
      if (delegated?.registerEntry) {
        await delegated.registerEntry(entry);
      } else if (!delegated) {
        const created = await createManualTimeEntry(entry);
        setLocalEntries((prev) => [created, ...prev]);
        onEntryAdded?.(created);
      }
      setAddPresenceModalOpen(false);
      showNotice(`Presença registada com sucesso para ${employee.full_name}!`);
    } catch (err: any) {
      alert('Erro ao registar presença: ' + (err.message || 'Tente novamente'));
    } finally {
      setSubmittingPresence(false);
    }
  };

  // Estado do Calendário de Assiduidade e Justificativas de Falta
  const [ownJustifications, setJustifications] = useState<AbsenceJustification[]>([]);
  const justifications = delegated?.absences ?? ownJustifications;
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [activeJustifModal, setActiveJustifModal] = useState<AbsenceJustification | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  const loadJustifs = async () => {
    const list = await getAbsenceJustifications(employee.id, employee.company_id || undefined);
    setJustifications(list);
  };

  useEffect(() => {
    if (!delegated) void loadJustifs();
  }, [employee.id, Boolean(delegated)]);

  const handleUpdateJustifStatus = async (id: string, status: 'aprovada' | 'rejeitada') => {
    try {
      if (delegated) {
        const change = status === 'aprovada' ? delegated.approveAbsence : delegated.rejectAbsence;
        if (!change) return;
        await change(id);
      } else {
        await updateAbsenceJustificationStatus(id, status);
        await loadJustifs();
      }
    } catch (error) {
      showNotice(error instanceof Error ? error.message : t('Não foi possível guardar a alteração.'));
      return;
    }
    if (activeJustifModal && activeJustifModal.id === id) {
      setActiveJustifModal({ ...activeJustifModal, status });
    }
    showNotice(`Justificativa ${status === 'aprovada' ? 'aprovada' : 'rejeitada'} com sucesso!`);
  };

  const avatar = toSafeExternalUrl(employee.avatar_url);
  const number = new Intl.NumberFormat(language);
  const currency = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
  const admissionKey = employee.admission_date || employee.created_at?.slice(0, 10);
  const admissionDate = admissionKey ? new Date(admissionKey + 'T12:00:00') : null;
  const admissionLabel = admissionDate && Number.isFinite(admissionDate.getTime())
    ? new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(admissionDate) : '—';
  const monthStart = new Date(selectedYear, selectedMonth, 1);
  const monthLabel = new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric' }).format(monthStart);
  const workedHours = calculateApprovedEmployeeHours({
    entries: empEntries, employeeId: employee.id,
    startDate: localDateKey(monthStart),
    endDate: localDateKey(new Date(selectedYear, selectedMonth + 1, 0)),
  });
  const hourlyRate = employee.hourly_rate ?? 0;
  const payrollPeriod = t('Picagens aprovadas · {month}', { month: monthLabel });
  const sections = ([
    { key: 'overview', label: 'Dados do funcionário', Icon: User, visible: true },
    { key: 'attendance', label: 'Assiduidade', Icon: Calendar, visible: !delegated || delegated.showEntries },
    { key: 'entries', label: 'Picagens', Icon: Clock, visible: !delegated || delegated.showEntries },
    { key: 'justifications', label: 'Justificações de falta', Icon: FileText, visible: !delegated || delegated.showAbsences },
  ] as const).filter(item => item.visible);
  const metrics = [
    { label: 'Horas trabalhadas', value: number.format(workedHours), unit: 'h', detail: payrollPeriod, Icon: Clock, visible: !delegated || delegated.showEntries },
    { label: 'Previsão salarial', value: currency.format(hourlyRate * workedHours), detail: payrollPeriod, Icon: Euro, visible: !delegated || (delegated.showSalary && delegated.showEntries) },
    { label: 'Taxa Horária', value: currency.format(hourlyRate), unit: '/h', Icon: Euro, visible: !delegated || delegated.showSalary },
    { label: 'Meta Mensal', value: number.format(employee.monthly_target_hours ?? 0), unit: 'h', Icon: Briefcase, visible: !delegated || delegated.showSalary },
    { label: 'Total de Picagens', value: number.format(empEntries.length), Icon: Clock, visible: !delegated || delegated.showEntries },
    { label: 'Pontos Pendentes', value: number.format(pendingCount), Icon: AlertCircle, visible: !delegated || delegated.showEntries },
  ].filter(item => item.visible);

  return (
    <div className="employee-detail">
      <button type="button" className="btn-flat-secondary employee-detail-back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" />{t('Voltar')}
      </button>

      <header className="content-panel employee-detail-hero" aria-label={t('Dados do funcionário')}>
        <div className="employee-detail-identity">
          <span className="employee-detail-avatar" aria-hidden="true">
            {avatar ? <img src={avatar} alt="" /> : employee.full_name.trim()[0]?.toUpperCase() || <User size={30} />}
          </span>
          <div className="employee-detail-identity-text">
            <h2>{employee.full_name}</h2>
            <div className="employee-detail-role">
              {employee.job_title && <span>{employee.job_title}</span>}
              <span className={`badge-flat ${employee.is_active ? 'success' : 'danger'}`}>{t(employee.is_active ? 'Ativo' : 'Inativo')}</span>
            </div>
          </div>
        </div>
        <div className="employee-detail-actions">
          {onEdit && <button type="button" className="btn-flat-secondary" onClick={onEdit}>
            <Pencil size={16} aria-hidden="true" />{t('Editar dados')}
          </button>}
          {(!delegated || delegated.registerEntry) && <button type="button" className="btn-flat-primary" onClick={() => setAddPresenceModalOpen(true)}>
            <Plus size={16} aria-hidden="true" />{t('Registar Presença Manual')}
          </button>}
        </div>
      </header>

      <dl className="employee-detail-metrics">
        {metrics.map(({ label, value, unit, detail, Icon }) => (
          <div className="content-panel employee-detail-metric" key={label}>
            <dt><Icon size={16} aria-hidden="true" />{t(label)}</dt>
            <dd>{value}{unit && <span> {unit}</span>}{detail && <small>{detail}</small>}</dd>
          </div>
        ))}
      </dl>

      <div className="content-panel employee-detail-sections" role="group" aria-label={t('Secções da ficha')}>
        {sections.map(({ key, label, Icon }) => (
          <button key={key} type="button" aria-pressed={section === key} aria-controls={panelId}
            onClick={() => { setSection(key); setPinVisible(false); }}>
            <Icon size={16} aria-hidden="true" />{t(label)}
          </button>
        ))}
      </div>

      <div id={panelId} role="region" aria-label={t(sections.find(item => item.key === section)?.label ?? 'Dados do funcionário')}>
      {section === 'overview' && (
        <div className="employee-detail-overview">
          <section className="content-panel employee-detail-info">
            <h3>{t('Identificação')}</h3>
            <dl>
              <div><dt>{t('Nome')}</dt><dd>{employee.full_name}</dd></div>
              <div><dt>{t('Cargo')}</dt><dd>{employee.job_title || '—'}</dd></div>
              <div><dt>{t('Contacto')}</dt><dd>{employee.phone || '—'}</dd></div>
              <div><dt>{t('Data de Admissão')}</dt><dd>{admissionLabel}</dd></div>
            </dl>
          </section>
          <section className="content-panel employee-detail-info">
            <h3>{t('Acesso à app')}</h3>
            <dl>
              <div><dt>{t('E-mail')}</dt><dd>{employee.email || '—'}</dd></div>
              <div>
                <dt>{t('PIN de acesso')}</dt>
                <dd className="employee-detail-pin">
                  {employee.access_code ? <>
                    <span>{pinVisible ? employee.access_code : '••••••'}</span>
                    <button type="button" className="btn-flat-secondary"
                      aria-label={t(pinVisible ? 'Ocultar PIN' : 'Mostrar PIN')} aria-pressed={pinVisible}
                      onClick={() => setPinVisible(visible => !visible)}>
                      {pinVisible ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </> : '—'}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}
      {/* CALENDÁRIO DE ASSIDUIDADE: DIAS QUE FOI E DIAS QUE FALTOU */}
      {section === 'attendance' && (() => {
        const todayStr = new Date().toISOString().slice(0, 10);
        const admissionStr =
          employee.admission_date ||
          (employee.created_at ? employee.created_at.slice(0, 10) : '');

        const firstDayWeek = new Date(selectedYear, selectedMonth, 1).getDay();
        const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();

        let workedDaysCount = 0;
        let absentDaysCount = 0;
        let justifiedDaysCount = 0;

        const cells: Array<{
          day: number | null;
          dateStr: string | null;
          isWeekend: boolean;
          hasWorked: boolean;
          isAbsent: boolean;
          justif?: AbsenceJustification;
          isBeforeAdmission: boolean;
          isFuture: boolean;
        }> = [];

        for (let i = 0; i < firstDayWeek; i++) {
          cells.push({
            day: null,
            dateStr: null,
            isWeekend: false,
            hasWorked: false,
            isAbsent: false,
            isBeforeAdmission: false,
            isFuture: false,
          });
        }

        for (let d = 1; d <= daysInMonth; d++) {
          const dateStr = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const dateObj = new Date(selectedYear, selectedMonth, d);
          const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
          const isFuture = dateStr > todayStr;
          const isBeforeAdmission = Boolean(admissionStr && dateStr < admissionStr);

          const dayEntries = empEntries.filter((e) => e.work_date === dateStr);
          const hasWorked = dayEntries.length > 0;
          const justif = justifications.find((j) => j.date === dateStr);

          const isAbsent = !hasWorked && !isWeekend && !isBeforeAdmission && !isFuture;

          if (hasWorked) workedDaysCount++;
          if (isAbsent) {
            absentDaysCount++;
            if (justif) justifiedDaysCount++;
          }

          cells.push({
            day: d,
            dateStr,
            isWeekend,
            hasWorked,
            isAbsent,
            justif,
            isBeforeAdmission,
            isFuture,
          });
        }

        return (
          <div className="content-panel" style={{ padding: 24, borderRadius: 12 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 16,
                marginBottom: 20,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Calendar size={20} color="var(--primary)" />
                  <h2 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                    {t("Assiduidade & Faltas do Funcionário")}
                  </h2>
                </div>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '4px 0 0' }}>
                  Acompanhamento de dias trabalhados e faltas justificadas/não justificadas
                </p>
              </div>

              {/* Navegação entre Meses */}
              <div className="employee-detail-calendar-controls">
                <button
                  type="button"
                  aria-label={t('Mês anterior')}
                  className="btn-flat-secondary"
                  style={{ padding: '6px 10px' }}
                  onClick={() => {
                    if (selectedMonth === 0) {
                      setSelectedMonth(11);
                      setSelectedYear((y) => y - 1);
                    } else {
                      setSelectedMonth((m) => m - 1);
                    }
                  }}
                >
                  <ChevronLeft size={16} />
                </button>

                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-main)', minWidth: 140, textAlign: 'center' }}>
                  {monthLabel}
                </span>

                <button
                  type="button"
                  aria-label={t('Próximo mês')}
                  className="btn-flat-secondary"
                  style={{ padding: '6px 10px' }}
                  onClick={() => {
                    if (selectedMonth === 11) {
                      setSelectedMonth(0);
                      setSelectedYear((y) => y + 1);
                    } else {
                      setSelectedMonth((m) => m + 1);
                    }
                  }}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            {/* Badges de Resumo do Mês */}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 14px',
                  borderRadius: 8,
                  backgroundColor: 'var(--success-subtle)',
                  border: '1px solid var(--success)',
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--success)',
                }}
              >
                <CheckCircle2 size={15} />
                <span>Dias com Presença: <strong>{workedDaysCount}</strong></span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 14px',
                  borderRadius: 8,
                  backgroundColor: 'var(--danger-subtle)',
                  border: '1px solid var(--danger)',
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--danger)',
                }}
              >
                <XCircle size={15} />
                <span>Total de Faltas: <strong>{absentDaysCount}</strong></span>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 14px',
                  borderRadius: 8,
                  backgroundColor: 'var(--warning-subtle)',
                  border: '1px solid var(--warning)',
                  fontSize: 12,
                  fontWeight: 600,
                  color: 'var(--warning)',
                }}
              >
                <FileText size={15} />
                <span>Faltas com Justificativa: <strong>{justifiedDaysCount}</strong></span>
              </div>
            </div>

            {/* Grelha do Calendário */}
            <div className="emp-attendance-calendar-grid">
              {/* Cabeçalho dos dias da semana */}
              {weekdayLabels(language, false).map((w, idx) => (
                <div
                  key={idx}
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    padding: '6px 0',
                    borderBottom: '1px solid var(--border-color)',
                  }}
                >
                  {w}
                </div>
              ))}

              {/* Células dos Dias */}
              {cells.map((cell, idx) => {
                if (!cell.day) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="emp-attendance-cell"
                      style={{
                        backgroundColor: 'transparent',
                      }}
                    />
                  );
                }

                let bgColor = 'var(--card-bg)';
                let borderColor = 'var(--border-color)';
                let textColor = 'var(--text-main)';
                let label = '';
                let shortLabel = '';
                let isClickable = Boolean(cell.justif);

                if (cell.hasWorked) {
                  bgColor = 'rgba(22, 163, 74, 0.12)';
                  borderColor = 'var(--success)';
                  textColor = 'var(--success)';
                  label = 'PRESENÇA';
                  shortLabel = 'PRES.';
                } else if (cell.isAbsent) {
                  if (cell.justif) {
                    if (cell.justif.status === 'aprovada') {
                      bgColor = 'rgba(16, 185, 129, 0.15)';
                      borderColor = '#10B981';
                      textColor = '#10B981';
                      label = 'JUSTIFICADA';
                      shortLabel = 'JUST.';
                    } else if (cell.justif.status === 'rejeitada') {
                      bgColor = 'rgba(220, 38, 38, 0.15)';
                      borderColor = 'var(--danger)';
                      textColor = 'var(--danger)';
                      label = 'FALTA REJEITADA';
                      shortLabel = 'REJ.';
                    } else {
                      bgColor = 'rgba(245, 158, 11, 0.15)';
                      borderColor = 'var(--warning)';
                      textColor = 'var(--warning)';
                      label = 'JUSTIF. PENDENTE';
                      shortLabel = 'PEND.';
                    }
                  } else {
                    bgColor = 'rgba(220, 38, 38, 0.10)';
                    borderColor = 'rgba(220, 38, 38, 0.4)';
                    textColor = 'var(--danger)';
                    label = 'FALTA';
                    shortLabel = 'FALTA';
                  }
                } else if (cell.isWeekend) {
                  bgColor = 'rgba(148, 163, 184, 0.04)';
                  textColor = 'var(--text-muted)';
                  label = 'FOLGA';
                  shortLabel = 'FOLGA';
                } else if (cell.isBeforeAdmission) {
                  bgColor = 'transparent';
                  textColor = 'var(--text-muted)';
                  label = 'PRÉ-ADMISSÃO';
                  shortLabel = '—';
                } else {
                  textColor = 'var(--text-muted)';
                  label = '';
                  shortLabel = '';
                }

                return (
                  <div
                    key={cell.dateStr}
                    className="emp-attendance-cell"
                    onClick={() => {
                      if (cell.justif) {
                        setActiveJustifModal(cell.justif);
                      }
                    }}
                    style={{
                      backgroundColor: bgColor,
                      border: `1px solid ${borderColor}`,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      cursor: isClickable ? 'pointer' : 'default',
                      transition: 'transform 0.15s, box-shadow 0.15s',
                      overflow: 'hidden',
                    }}
                    title={
                      cell.justif
                        ? `Clique para ver justificativa (${cell.justif.reason})`
                        : undefined
                    }
                  >
                    <span style={{ fontSize: 12, fontWeight: 700, color: textColor }}>
                      {cell.day}
                    </span>

                    {label && (
                      <>
                        <span
                          className="emp-attendance-label-desktop"
                          style={{
                            fontSize: 9,
                            fontWeight: 700,
                            padding: '2px 4px',
                            borderRadius: 4,
                            color: textColor,
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          {cell.justif && <FileText size={9} />}
                          {label}
                        </span>
                        <span
                          className="emp-attendance-label-mobile"
                          style={{
                            fontSize: 8,
                            fontWeight: 800,
                            color: textColor,
                            alignItems: 'center',
                            gap: 2,
                            lineHeight: 1.1,
                            maxWidth: '100%',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {shortLabel}
                        </span>
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Modal de Detalhe da Justificativa da Falta (Ver Justificativa Escrita + Fotos + Aprovar/Rejeitar) */}
            {activeJustifModal && (
              <div className="flat-modal-backdrop">
                <div
                  className="flat-modal-box"
                  style={{ maxWidth: 540, width: '100%', padding: 24, borderRadius: 12 }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 16,
                      borderBottom: '1px solid var(--border-color)',
                      paddingBottom: 12,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <FileText size={20} color="var(--primary)" />
                      <h3 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                        {t("Justificativa de Falta")}
                      </h3>
                    </div>
                    <button
                      type="button"
                      className="btn-flat-secondary"
                      style={{ padding: 4 }}
                      onClick={() => setActiveJustifModal(null)}
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>Data da Falta:</span>
                      <strong style={{ color: 'var(--text-main)' }}>
                        {activeJustifModal.date.split('-').reverse().join('/')}
                      </strong>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span style={{ color: 'var(--text-muted)' }}>Estado Atual:</span>
                      <span
                        className={`badge-flat ${
                          activeJustifModal.status === 'aprovada'
                            ? 'success'
                            : activeJustifModal.status === 'rejeitada'
                            ? 'danger'
                            : 'warning'
                        }`}
                      >
                        {activeJustifModal.status.toUpperCase()}
                      </span>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 10 }}>
                      <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)' }}>
                        {t("Justificativa Escrita do Colaborador:")}
                      </label>
                      <div
                        style={{
                          marginTop: 6,
                          padding: 12,
                          borderRadius: 8,
                          backgroundColor: 'var(--bg-main)',
                          border: '1px solid var(--border-color)',
                          color: 'var(--text-main)',
                          fontSize: 13,
                          lineHeight: 1.5,
                        }}
                      >
                        {activeJustifModal.reason || 'Nenhuma descrição detalhada informada.'}
                      </div>
                    </div>

                    {/* Fotos / Comprovativos Anexados */}
                    {activeJustifModal.photos && activeJustifModal.photos.length > 0 && (
                      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 10 }}>
                        <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, display: 'block' }}>
                          Comprovativos / Fotos Anexadas ({activeJustifModal.photos.length}):
                        </label>
                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          {activeJustifModal.photos.map((photo, pIdx) => (
                            <div
                              key={pIdx}
                              onClick={() => setPreviewPhoto(photo)}
                              style={{
                                width: 90,
                                height: 90,
                                borderRadius: 8,
                                overflow: 'hidden',
                                border: '1px solid var(--border-color)',
                                cursor: 'pointer',
                                position: 'relative',
                              }}
                            >
                              <img
                                src={photo}
                                alt={`Comprovativo ${pIdx + 1}`}
                                width={80}
                                height={80}
                                loading="lazy"
                                decoding="async"
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                              <div
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  backgroundColor: 'rgba(0,0,0,0.3)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  opacity: 0,
                                  transition: 'opacity 0.2s',
                                }}
                                onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
                                onMouseLeave={(e) => (e.currentTarget.style.opacity = '0')}
                              >
                                <Eye size={18} color="#ffffff" />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Ações de Aprovação para a Empresa / Chefe */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: 10,
                        marginTop: 10,
                        borderTop: '1px solid var(--border-color)',
                        paddingTop: 16,
                      }}
                    >
                      <button
                        type="button"
                        className="btn-flat-secondary"
                        disabled={!!delegated && (!delegated.rejectAbsence || activeJustifModal.status !== 'pendente')}
                        onClick={() => handleUpdateJustifStatus(activeJustifModal.id, 'rejeitada')}
                        style={{ color: 'var(--danger)', display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <X size={15} />{t("Rejeitar Justificativa")}
                      </button>

                      <button
                        type="button"
                        className="btn-flat-primary"
                        disabled={!!delegated && (!delegated.approveAbsence || activeJustifModal.status !== 'pendente')}
                        onClick={() => handleUpdateJustifStatus(activeJustifModal.id, 'aprovada')}
                        style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                      >
                        <Check size={15} />{t("Aprovar Justificativa")}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        );
      })()}

      {section === 'justifications' && (
      <div className="content-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <AlertCircle size={18} color="var(--primary)" />
              {t('Justificações de falta')} ({number.format(justifications.length)})
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0' }}>
              Justificativas e atestados médicos enviados por {employee.full_name} para aprovação
            </p>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {justifications.filter((j) => j.status === 'pendente').length}{t("pendente(s)")}
          </span>
        </div>

        {justifications.length === 0 ? (
          <div style={{ padding: '36px 24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            {t('Nenhuma justificação de falta registada.')}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {justifications
              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
              .map((justif) => {
                const isPending = justif.status === 'pendente';
                return (
                  <div
                    key={justif.id}
                    style={{
                      padding: '16px 24px',
                      display: 'flex',
                      alignItems: 'flex-start',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 16,
                      borderBottom: '1px solid var(--border-color)',
                      backgroundColor: isPending ? 'var(--primary-subtle)' : 'transparent',
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                        <span style={{ fontWeight: 800, fontSize: 14, color: 'var(--text-main)' }}>{t("Falta no dia")}{' '}{justif.date.split('-').reverse().join('/')}
                        </span>
                        <span
                          className={`badge-flat ${
                            justif.status === 'aprovada'
                              ? 'success'
                              : justif.status === 'rejeitada'
                              ? 'danger'
                              : 'warning'
                          }`}
                          style={{ fontSize: 10, padding: '2px 8px' }}
                        >
                          {justif.status.toUpperCase()}
                        </span>
                      </div>

                      <div style={{ fontSize: 13, color: 'var(--text-main)', lineHeight: 1.5, marginBottom: 10 }}>
                        <strong style={{ color: 'var(--text-muted)', fontSize: 11, display: 'block', textTransform: 'uppercase', marginBottom: 2 }}>
                          Motivo / Justificação Escrita:
                        </strong>
                        {justif.reason}
                      </div>

                      {justif.photos && justif.photos.length > 0 && (
                        <div>
                          <strong style={{ color: 'var(--text-muted)', fontSize: 11, display: 'block', textTransform: 'uppercase', marginBottom: 6 }}>
                            Anexos / Comprovativos ({justif.photos.length}):
                          </strong>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            {justif.photos.map((photoUri, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setPreviewPhoto(photoUri)}
                                style={{
                                  border: '1px solid var(--border-color)',
                                  borderRadius: 6,
                                  overflow: 'hidden',
                                  padding: 0,
                                  cursor: 'pointer',
                                  backgroundColor: 'transparent',
                                }}
                                title={t("Clique para ampliar")}
                              >
                                <img
                                  src={photoUri}
                                  alt={`Anexo ${idx + 1}`}
                                  width={60}
                                  height={60}
                                  loading="lazy"
                                  decoding="async"
                                  style={{ width: 60, height: 60, objectFit: 'cover', display: 'block' }}
                                />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'center' }}>
                      <button
                        type="button"
                        disabled={!!delegated && (!delegated.approveAbsence || !isPending)}
                        onClick={() => handleUpdateJustifStatus(justif.id, 'aprovada')}
                        className={justif.status === 'aprovada' ? 'btn-flat-secondary' : 'btn-flat-success'}
                        style={{ padding: '6px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
                        title="Aprovar esta falta como justificada"
                      >
                        <Check size={14} />
                        {justif.status === 'aprovada' ? t("Aprovada") : t("Aprovar Falta")}
                      </button>

                      <button
                        type="button"
                        disabled={!!delegated && (!delegated.rejectAbsence || !isPending)}
                        onClick={() => handleUpdateJustifStatus(justif.id, 'rejeitada')}
                        className={justif.status === 'rejeitada' ? 'btn-flat-secondary' : 'btn-flat-danger'}
                        style={{ padding: '6px 12px', fontSize: 12, display: 'flex', alignItems: 'center', gap: 6 }}
                        title="Rejeitar esta justificativa"
                      >
                        <X size={14} />
                        {justif.status === 'rejeitada' ? t("Rejeitada") : t("Rejeitar")}
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      )}
      {section === 'entries' && (
      <div className="content-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
              {t("Histórico de Picagens de Ponto")}
            </h2>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0' }}>
              Registos efetuados por {employee.full_name} via aplicativo
            </p>
          </div>
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {empEntries.length} registos no total
          </span>
        </div>

        {onValidateEntry && focusedEntry && empEntries.some(entry => entry.id === focusedEntry.id && entry.status === 'pendente') &&
          <div className="access-actions employee-entry-review">
            <button type="button" className="btn-flat-primary" disabled={validatingEntry}
              onClick={() => void validateFocusedEntry('aprovado')}>{t('Aprovar picagem')}</button>
            <button type="button" className="btn-flat-secondary" disabled={validatingEntry}
              onClick={() => void validateFocusedEntry('rejeitado')}>{t('Rejeitar picagem')}</button>
          </div>}

        <div style={{ overflowX: 'auto', maxHeight: '420px', overflowY: 'auto' }}>
          <table className="flat-table" style={{ width: '100%' }}>
            <thead>
              <tr>
                <th>{t("Data")}</th>
                <th>{t("Horário")}</th>
                <th>{t("Tipo de Ponto")}</th>
                <th>{t("Obra")}</th>
                <th>{t("Estado de Validação")}</th>
              </tr>
            </thead>
            <tbody>
              {empEntries.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                    Nenhuma picagem registrada por este funcionário até o momento.
                  </td>
                </tr>
              ) : (
                empEntries.map((entry) => {
                  const site = sites.find((s) => s.id === entry.site_id);
                  const d = new Date(entry.recorded_at);
                  const timeStr = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

                  return (
                    <tr key={entry.id} id={'employee-time-entry-' + entry.id}
                      data-global-search-match={entry.id === focusedEntry?.id ? '' : undefined}>
                      <td style={{ fontWeight: 600 }}>{entry.work_date}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Clock size={13} color="var(--primary)" />
                          <span>{timeStr}</span>
                        </div>
                      </td>
                      <td>
                        <span className="badge-flat primary">
                          {entry.entry_type.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        {site ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Building2 size={13} color="var(--text-muted)" />
                            <span>{site.name}</span>
                          </div>
                        ) : (
                          'Geral / Apoio'
                        )}
                      </td>
                      <td>
                        <span
                          className={`badge-flat ${
                            entry.status === 'aprovado'
                              ? 'success'
                              : entry.status === 'rejeitado'
                              ? 'danger'
                              : 'warning'
                          }`}
                        >
                          {entry.status.toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      )}
      </div>

      {/* Modal Lightbox de Foto do Comprovativo */}
      {previewPhoto && (
        <div
          className="flat-modal-backdrop"
          style={{ zIndex: 1100 }}
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            style={{
              position: 'relative',
              maxWidth: '90vw',
              maxHeight: '90vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewPhoto}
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
              onClick={() => setPreviewPhoto(null)}
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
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

      {/* MODAL PARA O PATRÃO ADICIONAR PRESENÇA / PONTO MANUAL */}
      {addPresenceModalOpen && (
        <div className="flat-modal-backdrop">
          <div className="flat-modal-box" style={{ maxWidth: 480, width: '100%', padding: 24, borderRadius: 12 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 16,
                borderBottom: '1px solid var(--border-color)',
                paddingBottom: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={20} color="var(--primary)" />
                <h3 style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                  {t("Registar Presença Manual")}
                </h3>
              </div>
              <button
                type="button"
                className="btn-flat-secondary"
                style={{ padding: 4 }}
                onClick={() => setAddPresenceModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateManualPresence} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: 0 }}>
                Adicione a picagem de ponto para <strong>{employee.full_name}</strong>. Esta presença será registada com estado <strong>{t("Aprovado")}</strong> diretamente.
              </p>

              <div className="responsive-form-grid-2">
                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Data do Ponto *")}</label>
                  <input
                    type="date"
                    required
                    value={presenceDate}
                    onChange={(e) => setPresenceDate(e.target.value)}
                    style={{ padding: '8px 12px' }}
                  />
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Horário (HH:MM) *")}</label>
                  <input
                    type="time"
                    required
                    value={presenceTime}
                    onChange={(e) => setPresenceTime(e.target.value)}
                    style={{ padding: '8px 12px', fontFamily: 'monospace', fontWeight: 700 }}
                  />
                </div>
              </div>

              <div className="responsive-form-grid-2">
                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Tipo de Registo *")}</label>
                  <select
                    value={presenceType}
                    onChange={(e) => setPresenceType(e.target.value as EntryType)}
                    style={{ padding: '8px 12px' }}
                  >
                    <option value="entrada">{t("ENTRADA")}</option>
                    <option value="almoco">{t("ALMOÇO")}</option>
                    <option value="saida">{t("SAÍDA")}</option>
                  </select>
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Obra de Afetação")}</label>
                  <select
                    value={presenceSiteId}
                    onChange={(e) => setPresenceSiteId(e.target.value)}
                    style={{ padding: '8px 12px' }}
                  >
                    <option value="">{t("Geral / Apoio Logístico")}</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}{s.share_code ? ` (#${s.share_code})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flat-form-group">
                <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Observação / Justificativa")}</label>
                <input
                  type="text"
                  placeholder="Ex: Trabalho autorizado / Ponto lançado pela gerência"
                  value={presenceNotes}
                  onChange={(e) => setPresenceNotes(e.target.value)}
                  style={{ padding: '8px 12px' }}
                />
              </div>

              <div className="flat-modal-actions" style={{ marginTop: 10, borderTop: '1px solid var(--border-color)', paddingTop: 14 }}>
                <button
                  type="button"
                  className="btn-flat-secondary"
                  onClick={() => setAddPresenceModalOpen(false)}
                  disabled={submittingPresence}
                >
                  {t("Cancelar")}
                </button>
                <button
                  type="submit"
                  className="btn-flat-primary"
                  disabled={submittingPresence}
                  style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                >
                  <Check size={16} />
                  {submittingPresence ? t("Gravando Presença...") : t("Gravar Presença")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
