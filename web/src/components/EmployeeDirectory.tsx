import { useId, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Clock3, Download, Eye, EyeOff, Filter, Pencil, Plus, Trash2, UserCheck, Users, UserX, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useExportSelection } from '../hooks/useExportSelection';
import { localDateKey } from '../lib/localeFormat';
import { toSafeExternalUrl } from '../lib/urlSafety';
import type { EmployeeProfile, TimeEntry } from '../types';
import { DirectoryActions } from './DirectoryActions';
import { EmployeeExportDialog } from './EmployeeExportDialog';
import { SelectVisibleRows } from './SelectVisibleRows';
import './employeeDirectory.css';
import './managementDirectory.css';

type Props = {
  employees: EmployeeProfile[];
  entries: TimeEntry[];
  onCreate: () => void;
  onOpen: (employee: EmployeeProfile) => void;
  onEdit: (employee: EmployeeProfile) => void;
  onDelete: (id: string) => void;
  onDeleteSelected: (ids: string[]) => void;
  deleting?: boolean;
};

export function EmployeeDirectory({ employees, entries, onCreate, onOpen, onEdit, onDelete, onDeleteSelected, deleting }: Props) {
  const { t, language } = useLanguage();
  const [visiblePins, setVisiblePins] = useState<Record<string, boolean>>({});
  const [exportOpen, setExportOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const filterDialog = useRef<HTMLDialogElement>(null);
  const filterTitleId = useId();
  const sortedEmployees = useMemo(() => {
    const collator = new Intl.Collator(language);
    return [...employees].sort((a, b) => collator.compare(a.full_name, b.full_name));
  }, [employees, language]);
  const query = search.trim().toLocaleLowerCase(language);
  const hasFilters = Boolean(query || statusFilter !== 'all');
  const visibleEmployees = sortedEmployees.filter(employee =>
    (statusFilter === 'all' || employee.is_active === (statusFilter === 'active')) &&
    (!query || [employee.full_name, employee.email, employee.job_title, employee.phone]
      .some(value => value?.toLocaleLowerCase(language).includes(query)))
  );
  const selection = useExportSelection(visibleEmployees);
  const today = localDateKey(new Date());
  const counts = useMemo(() => {
    const active = new Set(employees.filter(person => person.is_active).map(person => person.id));
    const checkedIn = new Set<string>();
    for (const entry of entries) {
      if (entry.entry_type !== 'entrada' || entry.status === 'rejeitado' || !active.has(entry.employee_id)) continue;
      const recorded = new Date(entry.recorded_at);
      if ((entry.work_date || (Number.isNaN(recorded.getTime()) ? '' : localDateKey(recorded))) === today) checkedIn.add(entry.employee_id);
    }
    return [employees.length, active.size, employees.length - active.size, checkedIn.size];
  }, [employees, entries, today]);
  const stats = [
    { label: 'Total de funcionários', Icon: Users },
    { label: 'Funcionários ativos', Icon: UserCheck },
    { label: 'Funcionários inativos', Icon: UserX },
    { label: 'Com entrada hoje', Icon: Clock3 },
  ];
  const number = new Intl.NumberFormat(language);
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });
  const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });

  function person(employee: EmployeeProfile) {
    const avatar = toSafeExternalUrl(employee.avatar_url);
    return <button type="button" className="employee-directory-person" onClick={() => onOpen(employee)}>
      <span className="employee-directory-avatar" aria-hidden="true">
        {avatar ? <img src={avatar} alt="" loading="lazy" decoding="async" /> : employee.full_name.slice(0, 1).toUpperCase()}
      </span>
      <strong>{employee.full_name}</strong>
    </button>;
  }

  function formatAdmission(employee: EmployeeProfile) {
    const key = employee.admission_date || employee.created_at?.slice(0, 10);
    if (!key) return '—';
    const value = new Date(key + 'T12:00:00');
    return Number.isNaN(value.getTime()) ? '—' : date.format(value);
  }

  function openFromSurface(event: MouseEvent, employee: EmployeeProfile) {
    if (event.target instanceof Element && !event.target.closest('button, .employee-directory-select')) onOpen(employee);
  }

  function access(employee: EmployeeProfile) {
    const show = visiblePins[employee.id];
    const label = t(show ? 'Ocultar PIN' : 'Mostrar PIN');
    return <div className="employee-directory-access">
      <span>{employee.email || '—'}</span>
      {employee.access_code && <div>
        <small>PIN <strong>{show ? employee.access_code : '••••••'}</strong></small>
        <button className="employee-directory-icon employee-directory-pin" type="button" title={label} aria-label={label}
          aria-pressed={Boolean(show)} onClick={() => setVisiblePins(previous => ({ ...previous, [employee.id]: !previous[employee.id] }))}>
          {show ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>}
    </div>;
  }

  const status = (employee: EmployeeProfile) => <span className={`badge-flat ${employee.is_active ? 'success' : 'danger'}`}>
    {t(employee.is_active ? 'Ativo' : 'Inativo')}
  </span>;
  const rate = (employee: EmployeeProfile) => money.format(Number(employee.hourly_rate) || 0) + '/h';
  const actions = (employee: EmployeeProfile) => <DirectoryActions label={t('Ações de {name}', { name: employee.full_name })} actions={[
    { label: t('Ver Ficha'), icon: <Eye size={16} aria-hidden="true" />, onSelect: () => onOpen(employee) },
    { label: t('Editar dados'), icon: <Pencil size={16} aria-hidden="true" />, onSelect: () => onEdit(employee) },
    { label: t('Excluir funcionário'), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onSelect: () => onDelete(employee.id) },
  ]} />;
  return <section className="employee-directory" aria-label={t('Diretório de funcionários')}>
    <dl className="content-panel employee-directory-stats">
      {stats.map(({ label, Icon }, index) => <div key={label}>
        <dt><Icon size={16} aria-hidden="true" />{t(label)}</dt>
        <dd>{number.format(counts[index])}</dd>
      </div>)}
    </dl>
    <div className="content-panel employee-directory-list">
      <div className="employee-directory-toolbar">
        <div className="employee-directory-total">
          <Users size={16} aria-hidden="true" />
          <span>{t(hasFilters ? 'Funcionários apresentados' : 'Total de funcionários')} <strong>{number.format(visibleEmployees.length)}</strong></span>
          <span className="employee-directory-selected" role="status">{selection.selected.length > 0 &&
            t('Selecionados ({count})', { count: number.format(selection.selected.length) })}
          </span>
        </div>
        <div className="employee-directory-controls">
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" data-filters-active={hasFilters} onClick={() => {
            const element = filterDialog.current;
            if (!element || element.open) return;
            element.showModal();
            element.querySelector('input')?.focus();
          }}>
            <Filter size={16} aria-hidden="true" />{t('Filtros')}
          </button>
          {selection.selected.length > 0 && <button type="button" className="btn-flat-danger" disabled={deleting}
            onClick={() => onDeleteSelected(selection.selected.map(employee => employee.id))}>
            <Trash2 size={16} aria-hidden="true" />{t('Excluir selecionados')}
          </button>}
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" disabled={!visibleEmployees.length} onClick={() => setExportOpen(true)}>
            <Download size={16} aria-hidden="true" />{t('Exportar dados')}
          </button>
          <button type="button" className="btn-flat-primary" onClick={onCreate}>
            <Plus size={16} aria-hidden="true" />{t('Novo Funcionário')}
          </button>
        </div>
      </div>
      <div className="flat-table-wrap" role="region" aria-label={t('Lista de funcionários')} tabIndex={0}>
        <table className="flat-table">
          <thead><tr>
            <th className="employee-directory-select" scope="col">
              <SelectVisibleRows total={visibleEmployees.length} count={selection.selected.length} onChange={selection.toggleAll} />
            </th>
            {['Nome', 'Cargo', 'Estado', 'Admissão', 'Acesso App (Email / PIN)', 'Contacto', 'Taxa Horária (€)', 'Meta mensal', 'Ações']
              .map(heading => <th key={heading} scope="col">{t(heading)}</th>)}
          </tr></thead>
          <tbody>{visibleEmployees.length ? visibleEmployees.map(employee => (
            <tr key={employee.id} className={selection.selectedIds.has(employee.id) ? 'employee-directory-row-selected' : undefined}
              onClick={event => openFromSurface(event, employee)}>
              <td className="employee-directory-select">
                <input type="checkbox" checked={selection.selectedIds.has(employee.id)}
                  aria-label={t('Selecionar {name}', { name: employee.full_name })}
                  onChange={event => selection.select(employee, event.target.checked)} />
              </td>
              <td>{person(employee)}</td><td>{employee.job_title || '—'}</td><td>{status(employee)}</td>
              <td>{formatAdmission(employee)}</td><td>{access(employee)}</td>
              <td>{employee.phone || '—'}</td><td>{rate(employee)}</td>
              <td>{employee.monthly_target_hours == null ? '—' : `${number.format(employee.monthly_target_hours)} ${t('h/mês')}`}</td>
              <td>{actions(employee)}</td>
            </tr>
          )) : <tr><td className="employee-directory-empty" colSpan={10}>
            {t(hasFilters ? 'Nenhum funcionário corresponde aos filtros.' : 'Ainda não há funcionários cadastrados.')}
          </td></tr>}</tbody>
        </table>
      </div>
    </div>
    <dialog ref={filterDialog} className="management-filters-dialog" aria-labelledby={filterTitleId}>
      <header className="management-filters-header">
        <h2 id={filterTitleId}><Filter size={18} aria-hidden="true" />{t('Filtros')}</h2>
        <button type="button" className="btn-flat-secondary" aria-label={t('Fechar')} onClick={() => filterDialog.current?.close()}>
          <X size={17} aria-hidden="true" />
        </button>
      </header>
      <div className="management-filters-fields">
        <label className="management-filters-wide">
          <span>{t('Pesquisar funcionários')}</span>
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        <label className="management-filters-wide">
          <span>{t('Estado')}</span>
          <select value={statusFilter} onChange={event => setStatusFilter(event.target.value as typeof statusFilter)}>
            <option value="all">{t('Todos os Estados')}</option>
            <option value="active">{t('Apenas Ativos')}</option>
            <option value="inactive">{t('Apenas Inativos')}</option>
          </select>
        </label>
      </div>
      <footer className="management-filters-footer">
        <button type="button" className="btn-flat-secondary" disabled={!hasFilters}
          onClick={() => { setSearch(''); setStatusFilter('all'); }}>{t('Limpar Filtros')}</button>
        <button type="button" className="btn-flat-primary" onClick={() => filterDialog.current?.close()}>{t('Concluir')}</button>
      </footer>
    </dialog>
    {exportOpen && <EmployeeExportDialog employees={selection.rowsForExport} onClose={() => setExportOpen(false)} />}
  </section>;
}
