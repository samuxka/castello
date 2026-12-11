import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Boxes, Building2, Download, Edit2, Filter, LayoutGrid, List, Package, Plus, Save, Trash2, Wrench, X } from 'lucide-react';
import { DirectoryActions } from '../components/DirectoryActions';
import { SelectVisibleRows } from '../components/SelectVisibleRows';
import { CardsGridSkeleton, TableRowsSkeleton } from '../components/Skeletons';
import { TableExportPreview, type ExportColumn } from '../components/TableExportPreview';
import { customConfirm, customAlert } from '../context/DialogContext';
import { useLanguage } from '../context/LanguageContext';
import { useExportSelection } from '../hooks/useExportSelection';
import { deleteInventoryItem, getInventoryItems, saveInventoryItem } from '../lib/supabase';
import type { ConstructionSite, InventoryCategory, InventoryCondition, InventoryItem } from '../types';
import '../components/managementDirectory.css';
import './inventoryPage.css';

const categories: Record<InventoryCategory, string> = {
  ferramentas: 'Ferramentas',
  maquinas_equipamentos: 'Máquinas & Equipamentos',
  materiais_consumiveis: 'Materiais & Consumíveis',
  seguranca_epis: 'Segurança & EPIs',
  outros: 'Outros',
};
const conditions: Record<InventoryCondition, string> = {
  novo: 'Novo', bom: 'Bom Estado', manutencao: 'Manutenção', danificado: 'Danificado',
};
const conditionStyles: Record<InventoryCondition, string> = {
  novo: 'success', bom: 'primary', manutencao: 'warning', danificado: 'danger',
};
const exportColumns: ExportColumn[] = [
  { field: 'name', label: 'Item / Equipamento', wide: true },
  { field: 'category', label: 'Categoria', options: categories },
  { field: 'serial', label: 'Nº de série' },
  { field: 'total', label: 'Quantidade total', type: 'decimal' },
  { field: 'allocated', label: 'Em Obra (Alocado)', type: 'decimal' },
  { field: 'available', label: 'Disponíveis no Armazém', type: 'decimal' },
  { field: 'site', label: 'Obra Associada', wide: true },
  { field: 'condition', label: 'Estado', options: conditions },
  { field: 'price', label: 'Valor Unitário (€)', type: 'decimal' },
  { field: 'location', label: 'Localização', wide: true },
];

interface InventoryPageProps {
  searchItemId?: string;
  onSearchItemCleared?: () => void;
  companyId?: string;
  sites: ConstructionSite[];
  showNotice: (msg: string) => void;
}

export function InventoryPage({ companyId, sites, showNotice, searchItemId, onSearchItemCleared }: InventoryPageProps) {
  const { t, language } = useLanguage();
  const filtersDialog = useRef<HTMLDialogElement>(null);
  const editorDialog = useRef<HTMLDialogElement>(null);
  const editorName = useRef<HTMLInputElement>(null);
  const filtersId = useId();
  const editorId = useId();
  const [exportOpen, setExportOpen] = useState(false);
  const deletingRef = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [formError, setFormError] = useState('');

  const [items, setItems] = useState<InventoryItem[]>([]);
  const [focusedItem, setFocusedItem] = useState(searchItemId);
  useEffect(() => setFocusedItem(searchItemId), [searchItemId]);
  const [loading, setLoading] = useState(true);

  // Filtros e busca
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [conditionFilter, setConditionFilter] = useState<string>('all');
  const [siteFilter, setSiteFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'name-asc' | 'name-desc' | 'qty-desc' | 'qty-asc' | 'price-desc'>('name-asc');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  // Modal de criação / edição
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('ferramentas');
  const [serialNumber, setSerialNumber] = useState('');
  const [totalQuantity, setTotalQuantity] = useState(1);
  const [allocatedQuantity, setAllocatedQuantity] = useState(0);
  const [allocatedSiteId, setAllocatedSiteId] = useState('');
  const [condition, setCondition] = useState<InventoryCondition>('bom');
  const [unitPrice, setUnitPrice] = useState<string>('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const loadItems = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const data = await getInventoryItems(companyId);
      setItems(data);
    } catch (error) {
      console.error('Erro ao carregar o inventário:', error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, [companyId]);

  useLayoutEffect(() => {
    const element = editorDialog.current;
    if (modalOpen && element && !element.open) {
      element.showModal();
      editorName.current?.focus({ preventScroll: true });
    }
  }, [modalOpen]);

  const openNewItemModal = () => {
    setFormError('');
    setEditingItem(null);
    setName('');
    setCategory('ferramentas');
    setSerialNumber('');
    setTotalQuantity(1);
    setAllocatedQuantity(0);
    setAllocatedSiteId('');
    setCondition('bom');
    setUnitPrice('');
    setLocation('Armazém Central');
    setNotes('');
    setModalOpen(true);
  };

  const openEditItemModal = (item: InventoryItem) => {
    setFormError('');
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setSerialNumber(item.serial_number || '');
    setTotalQuantity(item.total_quantity);
    setAllocatedQuantity(item.allocated_quantity);
    setAllocatedSiteId(item.allocated_site_id || '');
    setCondition(item.condition);
    setUnitPrice(item.unit_price != null ? String(item.unit_price) : '');
    setLocation(item.location || '');
    setNotes(item.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError(t('Informe o nome do item.'));
      return;
    }

    if (saving) return;
    const price = unitPrice.trim() ? Number(unitPrice.trim().replace(',', '.')) : null;
    if (price !== null && (!Number.isFinite(price) || price < 0)) {
      setFormError(t('Introduza um valor unitário válido.'));
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const selectedSite = sites.find((s) => s.id === allocatedSiteId);
      await saveInventoryItem(
        {
          id: editingItem?.id,
          name: name.trim(),
          category,
          serial_number: serialNumber.trim() || null,
          total_quantity: Number(totalQuantity) || 1,
          allocated_quantity: Number(allocatedQuantity) || 0,
          allocated_site_id: allocatedSiteId || null,
          allocated_site_name: selectedSite ? selectedSite.name : null,
          condition,
          unit_price: price,
          supplier: editingItem?.supplier,
          created_at: editingItem?.created_at,
          location: location.trim() || null,
          notes: notes.trim() || null,
        },
        companyId
      );

      editorDialog.current?.close();
      await loadItems();
      showNotice(t(editingItem ? 'Item atualizado com sucesso!' : 'Novo item adicionado ao inventário!'));
    } catch (error) {
      setFormError(error instanceof Error && error.message ? t(error.message) : t('Não foi possível guardar o item.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (targets: InventoryItem[]) => {
    if (!targets.length || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      const confirmed = await customConfirm({
        title: t('Excluir do Inventário'),
        message: targets.length === 1
          ? t('Deseja excluir {name} do inventário?', { name: targets[0].name })
          : t('Deseja excluir os {count} registos selecionados? Esta operação é permanente.', { count: targets.length }),
        type: 'danger',
        confirmText: t(targets.length === 1 ? 'Excluir Item' : 'Excluir'),
        cancelText: t('Cancelar'),
      });
      if (!confirmed) return;

      const removed = new Set<string>();
      const failures: string[] = [];
      for (const item of targets) {
        try {
          await deleteInventoryItem(item.id, companyId);
          removed.add(item.id);
        } catch (error) {
          const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
            ? t(error.message) : t('Erro ao excluir.');
          failures.push(item.name + ' · ' + message);
        }
      }

      if (removed.size) {
        setItems(previous => previous.filter(item => !removed.has(item.id)));
        await loadItems();
        showNotice(t(removed.size === 1 ? 'Item removido do inventário.' : '{count} registos excluídos.', { count: removed.size }));
      }
      if (failures.length) {
        await customAlert({ type: 'error', title: t('Alguns registos não puderam ser excluídos'), message: failures.join('\n') });
      }
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const visible = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(language);
    const collator = new Intl.Collator(language);
    return items.filter(item => focusedItem ? item.id === focusedItem : (
      (!query || [item.name, item.serial_number, item.location].some(value => value?.toLocaleLowerCase(language).includes(query))) &&
      (categoryFilter === 'all' || item.category === categoryFilter) &&
      (conditionFilter === 'all' || item.condition === conditionFilter) &&
      (siteFilter === 'all' || item.allocated_site_id === siteFilter)
    )).sort((a, b) => {
      switch (sortBy) {
        case 'name-desc': return collator.compare(b.name, a.name);
        case 'qty-desc': return b.total_quantity - a.total_quantity;
        case 'qty-asc': return a.total_quantity - b.total_quantity;
        case 'price-desc': return (b.unit_price ?? 0) - (a.unit_price ?? 0);
        default: return collator.compare(a.name, b.name);
      }
    });
  }, [items, focusedItem, search, categoryFilter, conditionFilter, siteFilter, sortBy, language]);
  const selection = useExportSelection(visible);
  const hasFilters = Boolean(focusedItem || search.trim() || categoryFilter !== 'all' || conditionFilter !== 'all'
    || siteFilter !== 'all' || sortBy !== 'name-asc');
  const quantity = new Intl.NumberFormat(language);
  const decimal = new Intl.NumberFormat(language, { useGrouping: false, maximumFractionDigits: 2 });
  const currency = new Intl.NumberFormat(language, { style: 'currency', currency: 'EUR' });
  const stats = [
    { label: 'Total de Itens', Icon: Boxes, value: items.reduce((sum, item) => sum + (item.total_quantity ?? 0), 0) },
    { label: 'Alocados em Obras', Icon: Building2, value: items.reduce((sum, item) => sum + (item.allocated_quantity ?? 0), 0) },
    { label: 'Disponíveis no Armazém', Icon: Package, value: items.reduce((sum, item) => sum + (item.available_quantity ?? 0), 0) },
    { label: 'Em Manutenção / Danificados', Icon: Wrench, value: items.filter(item => item.condition === 'manutencao' || item.condition === 'danificado').length },
  ];
  const emptyLabel = t(hasFilters ? 'Nenhum item corresponde aos filtros.' : 'Ainda não há itens no armazém.');

  function clearSearchTarget() {
    setFocusedItem(undefined);
    onSearchItemCleared?.();
  }

  function clearFilters() {
    clearSearchTarget();
    setSearch('');
    setCategoryFilter('all');
    setConditionFilter('all');
    setSiteFilter('all');
    setSortBy('name-asc');
  }

  function itemName(item: InventoryItem) {
    return <div className="inventory-item-name">
      <span className="management-directory-avatar"><Boxes size={17} aria-hidden="true" /></span>
      <div>
        <strong>{item.name}</strong>
        <small>{item.serial_number || t('Sem nº série')}{item.unit_price != null && ' · ' + currency.format(item.unit_price)}</small>
      </div>
    </div>;
  }

  function conditionBadge(item: InventoryItem) {
    return <span className={`badge-flat ${conditionStyles[item.condition] ?? 'primary'}`}>{t(conditions[item.condition] ?? item.condition)}</span>;
  }

  function itemLocation(item: InventoryItem) {
    const warehouse = item.location || t('Armazém Central');
    return <div>
      <span>{item.allocated_site_name || warehouse}</span>
      {item.allocated_site_name && item.location && <small>{item.location}</small>}
    </div>;
  }

  function actions(item: InventoryItem) {
    return <DirectoryActions label={t('Ações de {name}', { name: item.name })} actions={[
      { label: t('Editar'), icon: <Edit2 size={16} aria-hidden="true" />, onSelect: () => openEditItemModal(item) },
      { label: t('Excluir Item'), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onSelect: () => handleDelete([item]) },
    ]} />;
  }

  function checkbox(item: InventoryItem) {
    return <input type="checkbox" checked={selection.selectedIds.has(item.id)}
      aria-label={t('Selecionar {name}', { name: item.name })}
      onChange={event => selection.select(item, event.target.checked)} />;
  }

  return (
    <section className="management-directory inventory-directory" aria-label={t('Armazém')}>
      <dl className="content-panel management-directory-stats" aria-busy={loading}>
        {stats.map(({ label, Icon, value }) => <div key={label}>
          <dt><Icon size={16} aria-hidden="true" />{t(label)}</dt>
          <dd>{loading && !items.length ? '—' : quantity.format(value)}</dd>
        </div>)}
      </dl>
      <div className="content-panel management-directory-toolbar">
        <p><Boxes size={16} aria-hidden="true" />{t('Itens apresentados')} <strong>{quantity.format(visible.length)}</strong>
          <span className="management-directory-selection" role="status">{selection.selected.length > 0 &&
            t('Selecionados ({count})', { count: quantity.format(selection.selected.length) })}</span>
        </p>
        <div className="management-directory-controls">
          {focusedItem && <button type="button" className="btn-flat-secondary" onClick={clearSearchTarget}>{t('Todos os itens')}</button>}
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" data-filters-active={hasFilters} onClick={() => {
            const element = filtersDialog.current;
            if (!element || element.open) return;
            element.showModal();
            element.querySelector('input')?.focus();
          }}>
            <Filter size={16} aria-hidden="true" />{t('Filtros')}
          </button>
          {selection.selected.length > 0 && <button type="button" className="btn-flat-danger" disabled={loading || deleting}
            onClick={() => handleDelete(selection.selected)}>
            <Trash2 size={16} aria-hidden="true" />{t('Excluir selecionados')}
          </button>}
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" disabled={loading || !visible.length} onClick={() => setExportOpen(true)}>
            <Download size={16} aria-hidden="true" />{t('Exportar dados')}
          </button>
          <button type="button" className="btn-flat-primary" onClick={openNewItemModal}>
            <Plus size={16} aria-hidden="true" />{t('Novo Item')}
          </button>
        </div>
      </div>

      <dialog ref={filtersDialog} className="management-filters-dialog" aria-labelledby={filtersId}>
        <header className="management-filters-header">
          <h2 id={filtersId}><Filter size={18} aria-hidden="true" />{t('Filtros')}</h2>
          <button type="button" className="btn-flat-secondary" aria-label={t('Fechar')} onClick={() => filtersDialog.current?.close()}>
            <X size={17} aria-hidden="true" />
          </button>
        </header>
        <div className="management-filters-fields">
          <label className="management-filters-wide">
            <span>{t('Pesquisar no armazém')}</span>
            <input type="search" value={search} onChange={event => { clearSearchTarget(); setSearch(event.target.value); }} />
          </label>
          <label><span>{t('Categoria')}</span>
            <select value={categoryFilter} onChange={event => setCategoryFilter(event.target.value)}>
              <option value="all">{t('Todas as Categorias')}</option>
              {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          <label><span>{t('Estado')}</span>
            <select value={conditionFilter} onChange={event => setConditionFilter(event.target.value)}>
              <option value="all">{t('Todos os Estados')}</option>
              {Object.entries(conditions).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          <label><span>{t('Obra Associada')}</span>
            <select value={siteFilter} onChange={event => setSiteFilter(event.target.value)}>
              <option value="all">{t('Todas as Obras')}</option>
              {sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
            </select>
          </label>
          <label><span>{t('Ordenação')}</span>
            <select value={sortBy} onChange={event => setSortBy(event.target.value as typeof sortBy)}>
              <option value="name-asc">{t('Nome (A - Z)')}</option>
              <option value="name-desc">{t('Nome (Z - A)')}</option>
              <option value="qty-desc">{t('Quantidade (Maior)')}</option>
              <option value="qty-asc">{t('Quantidade (Menor)')}</option>
              <option value="price-desc">{t('Preço Unitário (€ Maior)')}</option>
            </select>
          </label>
          <div className="management-filters-wide">
            <p id={filtersId + '-view'}>{t('Modo de visualização')}</p>
            <div className="management-directory-view" role="group" aria-labelledby={filtersId + '-view'}>
              <button type="button" className="btn-flat-secondary" aria-pressed={viewMode === 'table'} onClick={() => setViewMode('table')}>
                <List size={15} aria-hidden="true" />{t('Lista')}
              </button>
              <button type="button" className="btn-flat-secondary" aria-pressed={viewMode === 'cards'} onClick={() => setViewMode('cards')}>
                <LayoutGrid size={15} aria-hidden="true" />{t('Cards')}
              </button>
            </div>
          </div>
        </div>
        <footer className="management-filters-footer">
          <button type="button" className="btn-flat-secondary" disabled={!hasFilters} onClick={clearFilters}>{t('Limpar Filtros')}</button>
          <button type="button" className="btn-flat-primary" onClick={() => filtersDialog.current?.close()}>{t('Concluir')}</button>
        </footer>
      </dialog>

      {loadError && <p className="content-panel inventory-load-error" role="status">
        <AlertTriangle size={16} aria-hidden="true" />{t('Não foi possível carregar o inventário.')}
        <button type="button" className="btn-flat-secondary" onClick={loadItems}>{t('Tentar novamente')}</button>
      </p>}
      {viewMode === 'table' ? (
        <div className="content-panel management-directory-table inventory-table-panel">
          <div className="flat-table-wrap" role="region" aria-label={t('Lista do inventário')} tabIndex={0} aria-busy={loading}>
            <table className="flat-table">
              <thead><tr>
                <th scope="col" className="management-directory-select">
                  <SelectVisibleRows total={loading ? 0 : visible.length} count={selection.selected.length} onChange={selection.toggleAll} />
                </th>
                {['Item / Equipamento', 'Categoria', 'Total', 'Em obra', 'No armazém', 'Localização / Obra', 'Estado', 'Ações']
                  .map(label => <th key={label} scope="col">{t(label)}</th>)}
              </tr></thead>
              <tbody>
                {loading ? <TableRowsSkeleton rows={5} cols={9} /> : !visible.length ? (
                  <tr><td className="inventory-empty-cell" colSpan={9}>{emptyLabel}</td></tr>
                ) : visible.map(item => (
                  <tr key={item.id} className={selection.selectedIds.has(item.id) ? 'management-directory-row-selected' : undefined}
                    data-global-search-match={item.id === focusedItem ? '' : undefined}>
                    <td className="management-directory-select">{checkbox(item)}</td>
                    <td className="management-directory-primary-cell">{itemName(item)}</td><td>{t(categories[item.category] ?? item.category)}</td>
                    <td>{quantity.format(item.total_quantity)}</td><td>{quantity.format(item.allocated_quantity)}</td>
                    <td><strong>{quantity.format(item.available_quantity)}</strong></td>
                    <td>{itemLocation(item)}</td><td>{conditionBadge(item)}</td><td>{actions(item)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : loading ? <CardsGridSkeleton count={6} /> : !visible.length ? (
        <p className="content-panel management-directory-empty">{emptyLabel}</p>
      ) : (
        <div className="management-directory-cards inventory-cards">
          {visible.map(item => <article key={item.id}
            className={`content-panel${selection.selectedIds.has(item.id) ? ' management-directory-row-selected' : ''}`}
            data-global-search-match={item.id === focusedItem ? '' : undefined}>
            <header><span className="management-directory-select">{checkbox(item)}</span>{itemName(item)}{actions(item)}</header>
            <div className="inventory-card-meta"><span>{t(categories[item.category] ?? item.category)}</span>{conditionBadge(item)}</div>
            <dl className="inventory-card-quantities">
              <div><dt>{t('Total')}</dt><dd>{quantity.format(item.total_quantity)}</dd></div>
              <div><dt>{t('Em obra')}</dt><dd>{quantity.format(item.allocated_quantity)}</dd></div>
              <div><dt>{t('No armazém')}</dt><dd>{quantity.format(item.available_quantity)}</dd></div>
            </dl>
            {itemLocation(item)}
          </article>)}
        </div>
      )}

      {modalOpen && <dialog ref={editorDialog} className="inventory-editor" aria-labelledby={editorId}
        onClose={() => setModalOpen(false)} onCancel={event => { if (saving) event.preventDefault(); }}>
        <header className="inventory-editor-header">
          <span className="inventory-editor-icon"><Boxes size={21} aria-hidden="true" /></span>
          <h2 id={editorId}>{t(editingItem ? 'Editar Item do Inventário' : 'Novo Item no Inventário')}</h2>
          <button type="button" className="btn-flat-secondary inventory-editor-close" aria-label={t('Fechar')}
            disabled={saving} onClick={() => editorDialog.current?.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        <form onSubmit={handleSave} aria-busy={saving}>
          <div className="inventory-editor-body">
            <fieldset disabled={saving}>
              <legend>{t('Identificação')}</legend>
              <div className="inventory-editor-grid">
                <label className="flat-form-group inventory-editor-wide">{t('Nome do Item / Equipamento *')}
                  <input ref={editorName} type="text" required value={name} onChange={event => setName(event.target.value)} />
                </label>
                <label className="flat-form-group">{t('Categoria')}
                  <select value={category} onChange={event => setCategory(event.target.value as InventoryCategory)}>
                    {Object.entries(categories).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                  </select>
                </label>
                <label className="flat-form-group">{t('Nº de Série / Patrimônio')}
                  <input type="text" value={serialNumber} onChange={event => setSerialNumber(event.target.value)} />
                </label>
              </div>
            </fieldset>
            <fieldset disabled={saving}>
              <legend>{t('Stock e conservação')}</legend>
              <div className="inventory-editor-grid">
                <label className="flat-form-group">{t('Quantidade Total *')}
                  <input type="number" min={1} required value={totalQuantity} onChange={event => setTotalQuantity(Number(event.target.value))} />
                </label>
                <label className="flat-form-group">{t('Em Obra (Alocado)')}
                  <input type="number" min={0} max={totalQuantity} value={allocatedQuantity} onChange={event => setAllocatedQuantity(Number(event.target.value))} />
                </label>
                <label className="flat-form-group">{t('Estado de Conservação')}
                  <select value={condition} onChange={event => setCondition(event.target.value as InventoryCondition)}>
                    {Object.entries(conditions).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
                  </select>
                </label>
                <label className="flat-form-group">{t('Valor Unitário (€)')}
                  <input inputMode="decimal" value={unitPrice} onChange={event => setUnitPrice(event.target.value)} />
                </label>
              </div>
            </fieldset>
            <fieldset disabled={saving}>
              <legend>{t('Localização / Obra')}</legend>
              <div className="inventory-editor-grid">
                <label className="flat-form-group">{t('Alocar na Obra')}
                  <select value={allocatedSiteId} onChange={event => setAllocatedSiteId(event.target.value)}>
                    <option value="">{t('Sem Obra Alocada')}</option>
                    {sites.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
                  </select>
                </label>
                <label className="flat-form-group">{t('Localização no Armazém / Estante')}
                  <input value={location} onChange={event => setLocation(event.target.value)} />
                </label>
                <label className="flat-form-group inventory-editor-wide">{t('Observações')}
                  <textarea rows={2} value={notes} onChange={event => setNotes(event.target.value)} />
                </label>
              </div>
            </fieldset>
          </div>
          <footer className="inventory-editor-footer">
            {formError && <p className="inventory-editor-error" role="alert">{formError}</p>}
            <div>
              <button type="button" className="btn-flat-secondary" disabled={saving} onClick={() => editorDialog.current?.close()}>{t('Cancelar')}</button>
              <button type="submit" className="btn-flat-primary" disabled={saving}><Save size={16} aria-hidden="true" />{t(saving ? 'Salvando...' : 'Salvar Item')}</button>
            </div>
          </footer>
        </form>
      </dialog>}

      {exportOpen && <TableExportPreview title="Pré-visualização do inventário" tableLabel="Tabela editável do inventário"
        fileStem="inventario_castello" columns={exportColumns} onClose={() => setExportOpen(false)}
        initialRows={selection.rowsForExport.map(item => ({
          id: item.id,
          values: {
            name: item.name, category: item.category, serial: item.serial_number ?? '',
            total: decimal.format(item.total_quantity), allocated: decimal.format(item.allocated_quantity),
            available: decimal.format(item.available_quantity), site: item.allocated_site_name ?? '',
            condition: item.condition, price: item.unit_price == null ? '' : decimal.format(item.unit_price),
            location: item.location ?? '',
          },
        }))} />}
    </section>
  );
}

