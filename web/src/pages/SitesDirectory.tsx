import { useId, useMemo, useRef, useState } from 'react';
import { Building2, CheckCircle2, Download, Edit2, Eye, Filter, LayoutGrid, List, PauseCircle, Plus, Trash2, X } from 'lucide-react';
import { DirectoryActions } from '../components/DirectoryActions';
import { SelectVisibleRows } from '../components/SelectVisibleRows';
import { TableExportPreview, type ExportColumn } from '../components/TableExportPreview';
import { useLanguage } from '../context/LanguageContext';
import { useDebounce } from '../hooks/useDebounce';
import { useExportSelection } from '../hooks/useExportSelection';
import type { ConstructionSite, SiteStatus } from '../types';
import '../components/managementDirectory.css';

export type SiteDirectoryFilters = {
  search: string;
  status: SiteStatus | 'all';
  sort: 'name-asc' | 'name-desc' | 'code-asc' | 'status';
  view: 'table' | 'cards';
};

const stateLabels: Record<SiteStatus, string> = { ativa: 'Ativa', pausada: 'Pausada', concluida: 'Concluída' };
const stateStyles: Record<SiteStatus, string> = { ativa: 'success', pausada: 'warning', concluida: 'primary' };

const exportColumns: ExportColumn[] = [
  { field: 'name', label: 'Nome da Obra', wide: true },
  { field: 'address', label: 'Localização', wide: true },
  { field: 'manager', label: 'Encarregado', wide: true },
  { field: 'status', label: 'Estado', options: stateLabels },
  { field: 'client', label: 'Cliente', wide: true },
  { field: 'start', label: 'Data de Início', type: 'date' },
  { field: 'end', label: 'Conclusão prevista', type: 'date' },
  { field: 'cost', label: 'Orçamento de custos (€)', type: 'decimal' },
  { field: 'contract', label: 'Valor contratado (€)', type: 'decimal' },
  { field: 'description', label: 'Descrição', type: 'textarea', wide: true },
];

function SiteExportPreview({ sites, onClose }: { sites: ConstructionSite[]; onClose: () => void }) {
  const { language } = useLanguage();
  const decimal = new Intl.NumberFormat(language, { useGrouping: false, maximumFractionDigits: 2 });
  const amount = (value: number | null | undefined) => value == null ? '' : decimal.format(value);
  const initialRows = sites.map(site => ({
    id: site.id,
    values: {
      name: site.name,
      address: site.address ?? '',
      manager: site.manager_name ?? '',
      status: site.status,
      client: site.client_name ?? '',
      start: site.start_date ?? '',
      end: site.expected_end_date ?? '',
      cost: amount(site.cost_budget ?? site.budget),
      contract: amount(site.contracted_value),
      description: site.description ?? '',
    },
  }));
  return <TableExportPreview title="Pré-visualização da tabela de obras" tableLabel="Tabela editável de obras"
    fileStem="obras" columns={exportColumns} initialRows={initialRows} onClose={onClose} />;
}

export function SitesDirectory({ sites, filters, onFiltersChange, onCreate, onOpen, onEdit, onDelete, onDeleteSelected, deleting }: {
  sites: ConstructionSite[];
  filters: SiteDirectoryFilters;
  onFiltersChange: (filters: SiteDirectoryFilters) => void;
  onCreate: () => void;
  onOpen: (site: ConstructionSite) => void;
  onEdit: (site: ConstructionSite) => void;
  onDelete: (id: string) => void;
  onDeleteSelected: (ids: string[]) => void;
  deleting?: boolean;
}) {
  const { t, language } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [exportOpen, setExportOpen] = useState(false);
  const search = useDebounce(filters.search, 250);
  const number = new Intl.NumberFormat(language);
  const stats = useMemo(() => {
    const counts = { ativa: 0, pausada: 0, concluida: 0 };
    for (const site of sites) counts[site.status]++;
    return [
      { label: 'Total de obras', value: sites.length, Icon: Building2 },
      { label: 'Obras ativas', value: counts.ativa, Icon: Building2 },
      { label: 'Obras pausadas', value: counts.pausada, Icon: PauseCircle },
      { label: 'Obras concluídas', value: counts.concluida, Icon: CheckCircle2 },
    ];
  }, [sites]);

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(language);
    const collator = new Intl.Collator(language);
    return sites.filter(site => (
      (filters.status === 'all' || site.status === filters.status) &&
      (!query || [site.name, site.share_code, site.address, site.manager_name].some(value => value?.toLocaleLowerCase(language).includes(query)))
    )).sort((a, b) => {
      switch (filters.sort) {
        case 'name-desc': return collator.compare(b.name, a.name);
        case 'code-asc': return collator.compare(a.share_code, b.share_code);
        case 'status': return collator.compare(a.status, b.status);
        default: return collator.compare(a.name, b.name);
      }
    });
  }, [sites, search, filters.status, filters.sort, language]);
  const selection = useExportSelection(visible);
  const hasFilters = Boolean(filters.search.trim() || filters.status !== 'all' || filters.sort !== 'name-asc');
  const empty = t(hasFilters ? 'Nenhuma obra encontrada com os filtros selecionados.' : 'Ainda não há obras registadas.');

  function update(patch: Partial<SiteDirectoryFilters>) {
    onFiltersChange({ ...filters, ...patch });
  }

  function checkbox(site: ConstructionSite) {
    return <input type="checkbox" checked={selection.selectedIds.has(site.id)}
      aria-label={t('Selecionar {name}', { name: site.name })}
      onChange={event => selection.select(site, event.target.checked)} />;
  }

  function name(site: ConstructionSite) {
    return <button type="button" className="management-directory-name" onClick={() => onOpen(site)}>
      <span className="management-directory-avatar"><Building2 size={17} aria-hidden="true" /></span>
      <strong>{site.name}</strong>
    </button>;
  }

  function status(site: ConstructionSite) {
    return <span className={`badge-flat ${stateStyles[site.status]}`}>{t(stateLabels[site.status])}</span>;
  }

  function actions(site: ConstructionSite) {
    return <DirectoryActions label={t('Ações de {name}', { name: site.name })} actions={[
      { label: t('Detalhes'), icon: <Eye size={16} aria-hidden="true" />, onSelect: () => onOpen(site) },
      { label: t('Editar'), icon: <Edit2 size={16} aria-hidden="true" />, onSelect: () => onEdit(site) },
      { label: t('Remover Obra'), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onSelect: () => onDelete(site.id) },
    ]} />;
  }

  return (
    <section className="management-directory" aria-label={t('Obras')}>
      <dl className="content-panel management-directory-stats">
        {stats.map(({ label, value, Icon }) => <div key={label}>
          <dt><Icon size={16} aria-hidden="true" />{t(label)}</dt>
          <dd>{number.format(value)}</dd>
        </div>)}
      </dl>
      <div className="content-panel management-directory-toolbar">
        <p><Building2 size={16} aria-hidden="true" />{t('Obras apresentadas')} <strong>{number.format(visible.length)}</strong>
          <span className="management-directory-selection" role="status">{selection.selected.length > 0 &&
            t('Selecionados ({count})', { count: number.format(selection.selected.length) })}</span>
        </p>
        <div className="management-directory-controls">
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" data-filters-active={hasFilters}
            onClick={() => {
              const element = dialog.current;
              if (!element || element.open) return;
              element.showModal();
              element.querySelector('input')?.focus();
            }}>
            <Filter size={16} aria-hidden="true" />{t('Filtros')}
          </button>
          {selection.selected.length > 0 && <button type="button" className="btn-flat-danger" disabled={deleting}
            onClick={() => onDeleteSelected(selection.selected.map(site => site.id))}>
            <Trash2 size={16} aria-hidden="true" />{t('Excluir selecionados')}
          </button>}
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" disabled={!visible.length} onClick={() => setExportOpen(true)}>
            <Download size={16} aria-hidden="true" />{t('Exportar dados')}
          </button>
          <button type="button" className="btn-flat-primary" onClick={onCreate}>
            <Plus size={16} aria-hidden="true" />{t('Nova Obra')}
          </button>
        </div>
      </div>

      <dialog ref={dialog} className="management-filters-dialog" aria-labelledby={titleId}>
        <header className="management-filters-header">
          <h2 id={titleId}><Filter size={18} aria-hidden="true" />{t('Filtros')}</h2>
          <button type="button" className="btn-flat-secondary" aria-label={t('Fechar')} onClick={() => dialog.current?.close()}>
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <div className="management-filters-fields">
          <label className="management-filters-wide">
            <span>{t('Pesquisar obras')}</span>
            <input type="search" placeholder={t('Pesquisar por nome, código, morada...')} value={filters.search}
              onChange={event => update({ search: event.target.value })} />
          </label>
          <label>
            <span>{t('Estado')}</span>
            <select value={filters.status} onChange={event => update({ status: event.target.value as SiteDirectoryFilters['status'] })}>
              <option value="all">{t('Todos os Estados')}</option>
              <option value="ativa">{t('Apenas Ativas')}</option>
              <option value="pausada">{t('Apenas Pausadas')}</option>
              <option value="concluida">{t('Apenas Concluídas')}</option>
            </select>
          </label>
          <label>
            <span>{t('Ordenar obras')}</span>
            <select value={filters.sort} onChange={event => update({ sort: event.target.value as SiteDirectoryFilters['sort'] })}>
              <option value="name-asc">{t('Nome (A - Z)')}</option>
              <option value="name-desc">{t('Nome (Z - A)')}</option>
              <option value="code-asc">{t('Código da Obra')}</option>
              <option value="status">{t('Estado da Obra')}</option>
            </select>
          </label>
          <div className="management-filters-wide">
            <p id={titleId + '-view'}>{t('Modo de visualização')}</p>
            <div className="management-directory-view" role="group" aria-labelledby={titleId + '-view'}>
              <button type="button" className="btn-flat-secondary" aria-pressed={filters.view === 'table'} onClick={() => update({ view: 'table' })}>
                <List size={15} aria-hidden="true" />{t('Lista')}
              </button>
              <button type="button" className="btn-flat-secondary" aria-pressed={filters.view === 'cards'} onClick={() => update({ view: 'cards' })}>
                <LayoutGrid size={15} aria-hidden="true" />{t('Cards')}
              </button>
            </div>
          </div>
        </div>
        <footer className="management-filters-footer">
          <button type="button" className="btn-flat-secondary" disabled={!hasFilters}
            onClick={() => update({ search: '', status: 'all', sort: 'name-asc' })}>{t('Limpar Filtros')}</button>
          <button type="button" className="btn-flat-primary" onClick={() => dialog.current?.close()}>{t('Concluir')}</button>
        </footer>
      </dialog>

      {!visible.length ? <p className="content-panel management-directory-empty">{empty}</p> : filters.view === 'table' ? (
        <div className="content-panel management-directory-table">
          <div className="flat-table-wrap" role="region" aria-label={t('Lista de obras')} tabIndex={0}>
            <table className="flat-table">
              <thead><tr>
                <th scope="col" className="management-directory-select">
                  <SelectVisibleRows total={visible.length} count={selection.selected.length} onChange={selection.toggleAll} />
                </th>
                {['Nome da Obra', 'Código', 'Localização', 'Encarregado', 'Estado', 'Ações']
                  .map(heading => <th key={heading} scope="col">{t(heading)}</th>)}
              </tr></thead>
              <tbody>{visible.map(site => (
                <tr key={site.id} className={selection.selectedIds.has(site.id) ? 'management-directory-row-selected' : undefined} onClick={event => {
                  if (event.target instanceof Element && !event.target.closest('button, .management-directory-select')) onOpen(site);
                }}>
                  <td className="management-directory-select">{checkbox(site)}</td>
                  <td className="management-directory-primary-cell">{name(site)}</td><td><span className="badge-flat primary">{site.share_code}</span></td>
                  <td>{site.address || '—'}</td><td>{site.manager_name || '—'}</td>
                  <td>{status(site)}</td><td>{actions(site)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="management-directory-cards">
          {visible.map(site => <article key={site.id} className={`content-panel${selection.selectedIds.has(site.id) ? ' management-directory-row-selected' : ''}`}>
            <header><span className="management-directory-select">{checkbox(site)}</span>{name(site)}{actions(site)}</header>
            <div>{status(site)} <span className="badge-flat primary">{site.share_code}</span></div>
            <dl>
              <div><dt>{t('Localização')}</dt><dd>{site.address || '—'}</dd></div>
              <div><dt>{t('Encarregado')}</dt><dd>{site.manager_name || '—'}</dd></div>
            </dl>
          </article>)}
        </div>
      )}
      {exportOpen && <SiteExportPreview sites={selection.rowsForExport} onClose={() => setExportOpen(false)} />}
    </section>
  );
}
