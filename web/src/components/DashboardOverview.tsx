import { useMemo, type ReactNode } from 'react';
import { ArrowLeft, ArrowUpRight, Bell, Building2, Check, Clock3, Eye, EyeOff, Users, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { customAlert, customConfirm } from '../context/DialogContext';
import { toSafeExternalUrl } from '../lib/urlSafety';
import type { ConstructionSite, EmployeeProfile, FinancialRecord, TimeEntry } from '../types';
import { AttendanceChart } from './AttendanceChart';
import { CashFlowChart } from './CashFlowChart';
import { DashboardCalendarCard } from './DashboardCalendarCard';
import { SiteStatusDonutChart } from './SiteStatusDonutChart';
import './dashboardOverview.css';

type Props = {
  companyId: string;
  cashBalance: number;
  hideCashBalance: boolean;
  onToggleCash: () => void;
  financialRecords: FinancialRecord[];
  sites: ConstructionSite[];
  employees: EmployeeProfile[];
  entries: TimeEntry[];
  pending: { points: number; absences: number; teams: number; tasks: number };
  onOpenNotifications: () => void;
  validationPanel?: ReactNode;
  onToggleValidation: () => void;
  onValidateEntry: (id: number, status: 'aprovado' | 'rejeitado') => void;
  onOpenEmployee: (employee: EmployeeProfile) => void;
  onOpenSite: (site: ConstructionSite) => void;
  onOpenSection: (section: 'financeiro' | 'obras' | 'funcionarios') => void;
  onOpenCalendar: (eventId?: string) => void;
};

const entryLabels = { entrada: 'Entrada', almoco: 'Almoço', saida: 'Saída' } as const;
const statusLabels = { pendente: 'Pendente', aprovado: 'Aprovado', rejeitado: 'Rejeitado' } as const;

export function DashboardOverview({
  companyId, cashBalance, hideCashBalance, onToggleCash, financialRecords, sites, employees, entries,
  pending, onOpenNotifications, validationPanel, onToggleValidation, onValidateEntry, onOpenEmployee, onOpenSite, onOpenSection, onOpenCalendar,
}: Props) {
  const { t, language } = useLanguage();
  const recent = useMemo(() => [...entries].sort((a, b) => Date.parse(b.recorded_at) - Date.parse(a.recorded_at)).slice(0, 15), [entries]);
  const people = useMemo(() => new Map(employees.map(person => [person.id, person])), [employees]);
  const activeSites = sites.filter(site => site.status === 'ativa').length;
  const number = new Intl.NumberFormat(language);
  const showCashLabel = t(hideCashBalance ? 'Mostrar valor em caixa' : 'Ocultar valor em caixa');
  const alertCount = pending.points + pending.absences + pending.teams + pending.tasks;

  async function showAlerts() {
    const details = {
      title: t('Pendências por Validar'),
      message: t('Pontos: {points} · Faltas: {absences} · Equipas: {teams}', pending),
      type: 'warning' as const,
    };
    if (!pending.tasks) {
      await customAlert(details);
      return;
    }
    const open = await customConfirm({
      ...details,
      message: details.message + '\n' + t('Tarefas a aguardar aprovação: {tasks}', pending),
      confirmText: t('Ver notificações'),
      cancelText: t('Fechar'),
    });
    if (open) onOpenNotifications();
  }
  return (
    <div className="dashboard-overview">
      <div className="dashboard-row dashboard-row--top">
        <div className="dashboard-summary">
          {alertCount > 0 && <button className="dashboard-alert" type="button" onClick={() => void showAlerts()}>
            <Bell size={15} aria-hidden="true" />{t('Alertas')} <span>{number.format(alertCount)}</span>
          </button>}
          <section className="content-panel dashboard-card dashboard-balance">
            <div className="dashboard-card-heading">
              <h2>{t('Saldo em caixa')}</h2>
              <button type="button" className="dashboard-icon-button" aria-label={showCashLabel} title={showCashLabel} onClick={onToggleCash}>
                {hideCashBalance ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <strong className="dashboard-balance-value">{hideCashBalance ? '•••••• €' : cashBalance.toLocaleString(language, { style: 'currency', currency: 'EUR' })}</strong>
            <p>{t(hideCashBalance ? 'Saldo protegido' : 'Receitas pagas menos despesas quitadas')}</p>
          </section>
          <div className="dashboard-counts">
            <button type="button" className="content-panel dashboard-count" onClick={() => onOpenSection('obras')}>
              <Building2 size={20} aria-hidden="true" /><span>{t('Obras Ativas')}</span><strong>{number.format(activeSites)}</strong>
            </button>
            <button type="button" className="content-panel dashboard-count" onClick={() => onOpenSection('funcionarios')}>
              <Users size={20} aria-hidden="true" /><span>{t('Funcionários')}</span><strong>{number.format(employees.length)}</strong>
            </button>
          </div>
        </div>
        {hideCashBalance ? <section className="content-panel dashboard-card dashboard-cash-hidden">
          <div className="dashboard-card-heading"><h2>{t('Fluxo de caixa')}</h2></div>
          <p>{t('Saldo protegido')}</p>
        </section> : <CashFlowChart records={financialRecords} dashboard onOpenDetails={() => onOpenSection('financeiro')} />}
      </div>

      <div className="dashboard-row dashboard-row--middle">
        <SiteStatusDonutChart sites={sites} onSelectSite={onOpenSite} onOpenSites={() => onOpenSection('obras')} />
        <section className="content-panel dashboard-card dashboard-time">
          <div className="dashboard-card-heading">
            <h2><Clock3 size={18} aria-hidden="true" />{t(validationPanel ? 'Pendências por Validar' : 'Picagens')}</h2>
            <button type="button" className="dashboard-text-button" onClick={onToggleValidation} aria-expanded={Boolean(validationPanel)}>
              {validationPanel ? <ArrowLeft size={15} /> : <ArrowUpRight size={15} />}
              {t(validationPanel ? 'Voltar às picagens' : 'Ver validações')}
            </button>
          </div>
          {validationPanel ?? (recent.length ? <ul className="dashboard-punch-list">
            {recent.map(entry => {
              const person = people.get(entry.employee_id);
              const avatar = toSafeExternalUrl(person?.avatar_url);
              const recorded = new Date(entry.recorded_at);
              const validTime = !Number.isNaN(recorded.getTime());
              const employeeName = person?.full_name || t('Colaborador');
              return <li key={entry.id}>
                <button className="dashboard-punch-person" type="button" disabled={!person}
                  onClick={() => { if (person) onOpenEmployee(person); }}>
                  <span className="dashboard-punch-avatar" aria-hidden="true">
                    {avatar ? <img src={avatar} alt="" loading="lazy" decoding="async" /> : employeeName.slice(0, 1).toUpperCase()}
                  </span>
                  <span><strong title={employeeName}>{employeeName}</strong><small>{t(entryLabels[entry.entry_type])}</small></span>
                </button>
                {validTime && <time dateTime={entry.recorded_at} title={recorded.toLocaleString(language)}>
                  <strong>{recorded.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}</strong>
                  <small>{recorded.toLocaleDateString(language, { day: '2-digit', month: 'short' })}</small>
                </time>}
                <div className="dashboard-punch-action">
                  {entry.status === 'pendente' ? <>
                    <button className="dashboard-icon-button" type="button" title={t('Validar Ponto')} aria-label={t('Validar Ponto')}
                      onClick={() => onValidateEntry(entry.id, 'aprovado')}><Check size={16} /></button>
                    <button className="dashboard-icon-button" type="button" title={t('Rejeitar Ponto')} aria-label={t('Rejeitar Ponto')}
                      onClick={() => onValidateEntry(entry.id, 'rejeitado')}><X size={16} /></button>
                  </> : <span>{t(statusLabels[entry.status])}</span>}
                </div>
              </li>;
            })}
          </ul> : <p className="dashboard-empty">{t('Ainda não há picagens registadas.')}</p>)}
        </section>
      </div>

      <div className="dashboard-row dashboard-row--bottom">
        <DashboardCalendarCard key={companyId} companyId={companyId} onOpenCalendar={onOpenCalendar} />
        <AttendanceChart employees={employees} entries={entries} />
      </div>
    </div>
  );
}
