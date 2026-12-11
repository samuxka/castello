import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Edit2, ExternalLink, Filter, LayoutGrid, List, Plus, Save, Trash2, Truck, Upload, Wrench, X } from 'lucide-react';
import { DirectoryActions } from '../components/DirectoryActions';
import { SelectVisibleRows } from '../components/SelectVisibleRows';
import { CardsGridSkeleton, TableRowsSkeleton } from '../components/Skeletons';
import { TableExportPreview, type ExportColumn } from '../components/TableExportPreview';
import { customConfirm, customAlert } from '../context/DialogContext';
import { useLanguage } from '../context/LanguageContext';
import { useExportSelection } from '../hooks/useExportSelection';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import { deleteVehicle, getVehicles, saveVehicle } from '../lib/supabase';
import { toSafeExternalUrl } from '../lib/urlSafety';
import type { ConstructionSite, EmployeeProfile, Vehicle, VehicleStatus, VehicleType } from '../types';
import '../components/managementDirectory.css';
import './vehiclesPage.css';

const vehicleTypes: Record<VehicleType, string> = {
  furgao: 'Furgão Fechado',
  caixa_aberta: 'Caixa Aberta',
  pickup: 'Pick-up',
  passageiros: 'Mista (Passageiros)',
  comercial_ligeiro: 'Ligeiro Comercial',
};
const vehicleStatuses: Record<VehicleStatus, string> = {
  em_servico: 'Em Serviço',
  em_manutencao: 'Na Oficina',
  parada: 'Parada / Reserva',
};
const statusStyles: Record<VehicleStatus, string> = {
  em_servico: 'success', em_manutencao: 'warning', parada: 'primary',
};
const sortOptions = {
  'plate-asc': 'Matrícula (A - Z)',
  'brand-asc': 'Marca / Modelo (A - Z)',
  'km-desc': 'KM Atual (Maior)',
  'km-asc': 'KM Atual (Menor)',
  'year-desc': 'Ano (Mais Recente)',
};
type VehicleSort = keyof typeof sortOptions;

const exportColumns: ExportColumn[] = [
  { field: 'plate', label: 'Matrícula' },
  { field: 'brand', label: 'Marca' },
  { field: 'model', label: 'Modelo' },
  { field: 'year', label: 'Ano de Fabrico', type: 'decimal' },
  { field: 'type', label: 'Tipo de Carrinha', options: vehicleTypes },
  { field: 'fuel', label: 'Combustível' },
  { field: 'km', label: 'KM Atual', type: 'decimal' },
  { field: 'driver', label: 'Condutor Atribuído', wide: true },
  { field: 'site', label: 'Obra Alocada', wide: true },
  { field: 'status', label: 'Estado', options: vehicleStatuses },
  { field: 'inspection', label: 'Próxima Inspeção Periódica', type: 'date' },
  { field: 'insurance', label: 'Vencimento do Seguro', type: 'date' },
  { field: 'maintenance', label: 'Revisão aos (KM)', type: 'decimal' },
];

interface VehiclesPageProps {
  companyId?: string;
  sites: ConstructionSite[];
  employees: EmployeeProfile[];
  onSelectVehicle?: (v: Vehicle) => void;
  showNotice: (msg: string) => void;
}

export function VehiclesPage({ companyId, sites, employees, onSelectVehicle, showNotice }: VehiclesPageProps) {
  const { t, language } = useLanguage();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtros e busca
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<VehicleSort>('plate-asc');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [exportOpen, setExportOpen] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const filtersDialog = useRef<HTMLDialogElement>(null);
  const filtersId = useId();

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);

  // Form states
  const [licensePlate, setLicensePlate] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState<string>('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('furgao');
  const [currentKm, setCurrentKm] = useState<number>(0);
  const [assignedDriverId, setAssignedDriverId] = useState('');
  const [assignedSiteId, setAssignedSiteId] = useState('');
  const [nextInspectionDate, setNextInspectionDate] = useState('');
  const [nextMaintenanceKm, setNextMaintenanceKm] = useState<string>('');
  const [insuranceExpiryDate, setInsuranceExpiryDate] = useState('');
  const [status, setStatus] = useState<VehicleStatus>('em_servico');
  const [fuelType, setFuelType] = useState('Gasóleo (Diesel)');
  const [photoUrl, setPhotoUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = reader.result as string;
          const url = await uploadImageToCloudinary(base64, 'castello_vehicles');
          setPhotoUrl(url);
          showNotice('Foto da carrinha carregada com sucesso!');
        } catch (err: any) {
          alert('Erro ao enviar imagem: ' + (err.message || 'Tente novamente.'));
        } finally {
          setUploadingPhoto(false);
        }
      };
      reader.readAsDataURL(file);
    } catch {
      setUploadingPhoto(false);
      alert('Erro ao ler ficheiro de imagem.');
    }
  };

  const loadVehicles = async () => {
    setLoadError(false);
    setLoading(true);
    try {
      const data = await getVehicles(companyId);
      setVehicles(data);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVehicles();
  }, [companyId]);

  const openNewVehicleModal = () => {
    setEditingVehicle(null);
    setLicensePlate('');
    setBrand('');
    setModel('');
    setYear(String(new Date().getFullYear()));
    setVehicleType('furgao');
    setCurrentKm(0);
    setAssignedDriverId('');
    setAssignedSiteId('');
    setNextInspectionDate('');
    setNextMaintenanceKm('');
    setInsuranceExpiryDate('');
    setStatus('em_servico');
    setFuelType('Gasóleo (Diesel)');
    setPhotoUrl('');
    setNotes('');
    setModalOpen(true);
  };

  const openEditVehicleModal = (v: Vehicle) => {
    setEditingVehicle(v);
    setLicensePlate(v.license_plate);
    setBrand(v.brand);
    setModel(v.model);
    setYear(v.year ? String(v.year) : '');
    setVehicleType(v.vehicle_type);
    setCurrentKm(v.current_km);
    setAssignedDriverId(v.assigned_driver_id || '');
    setAssignedSiteId(v.assigned_site_id || '');
    setNextInspectionDate(v.next_inspection_date || '');
    setNextMaintenanceKm(v.next_maintenance_km ? String(v.next_maintenance_km) : '');
    setInsuranceExpiryDate(v.insurance_expiry_date || '');
    setStatus(v.status);
    setFuelType(v.fuel_type || 'Gasóleo (Diesel)');
    setPhotoUrl(v.photo_url || '');
    setNotes(v.notes || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licensePlate.trim() || !brand.trim() || !model.trim()) {
      alert('Preencha os campos obrigatórios (Matrícula, Marca e Modelo).');
      return;
    }

    setSaving(true);
    try {
      const driver = employees.find((emp) => emp.id === assignedDriverId);
      const site = sites.find((s) => s.id === assignedSiteId);

      await saveVehicle(
        {
          id: editingVehicle?.id,
          license_plate: licensePlate.trim().toUpperCase(),
          brand: brand.trim(),
          model: model.trim(),
          year: year ? Number(year) : null,
          vehicle_type: vehicleType,
          current_km: Number(currentKm) || 0,
          assigned_driver_id: assignedDriverId || null,
          assigned_driver_name: driver ? driver.full_name : null,
          assigned_site_id: assignedSiteId || null,
          assigned_site_name: site ? site.name : null,
          next_inspection_date: nextInspectionDate || null,
          next_maintenance_km: nextMaintenanceKm ? Number(nextMaintenanceKm) : null,
          insurance_expiry_date: insuranceExpiryDate || null,
          status,
          fuel_type: fuelType,
          photo_url: photoUrl.trim() || null,
          notes: notes.trim() || null,
        },
        companyId
      );

      setModalOpen(false);
      await loadVehicles();
      showNotice(editingVehicle ? 'Carrinha atualizada com sucesso!' : 'Nova carrinha cadastrada na frota!');
    } catch (err: any) {
      alert('Erro ao salvar carrinha: ' + (err.message || 'Tente novamente.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (targets: Vehicle[]) => {
    if (!targets.length || deletingRef.current) return;
    deletingRef.current = true;
    setDeleting(true);
    try {
      const confirmed = await customConfirm({
        title: t('Excluir da frota'),
        message: targets.length === 1
          ? t('Deseja excluir a carrinha {name} da frota?', { name: targets[0].license_plate })
          : t('Deseja excluir os {count} registos selecionados? Esta operação é permanente.', { count: targets.length }),
        type: 'danger',
        confirmText: t('Excluir'),
        cancelText: t('Cancelar'),
      });
      if (!confirmed) return;

      const removed = new Set<string>();
      const failures: string[] = [];
      for (const vehicle of targets) {
        try {
          await deleteVehicle(vehicle.id, companyId);
          removed.add(vehicle.id);
          selection.select(vehicle, false);
        } catch (error) {
          const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
            ? t(error.message) : t('Erro ao excluir.');
          failures.push(vehicle.license_plate + ' · ' + message);
        }
      }

      if (removed.size) {
        setVehicles(previous => previous.filter(vehicle => !removed.has(vehicle.id)));
        showNotice(t(removed.size === 1 ? 'Carrinha removida da frota.' : '{count} registos excluídos.', { count: removed.size }));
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
    return vehicles.filter(vehicle =>
      (!query || [vehicle.license_plate, vehicle.brand, vehicle.model, vehicle.assigned_driver_name, vehicle.assigned_site_name]
        .some(value => value?.toLocaleLowerCase(language).includes(query))) &&
      (statusFilter === 'all' || vehicle.status === statusFilter) &&
      (typeFilter === 'all' || vehicle.vehicle_type === typeFilter)
    ).sort((a, b) => {
      switch (sortBy) {
        case 'brand-asc': return collator.compare(a.brand + ' ' + a.model, b.brand + ' ' + b.model);
        case 'km-desc': return b.current_km - a.current_km;
        case 'km-asc': return a.current_km - b.current_km;
        case 'year-desc': return (b.year ?? 0) - (a.year ?? 0);
        default: return collator.compare(a.license_plate, b.license_plate);
      }
    });
  }, [vehicles, search, language, statusFilter, typeFilter, sortBy]);
  const selection = useExportSelection(visible);
  const hasFilters = Boolean(search.trim() || statusFilter !== 'all' || typeFilter !== 'all' || sortBy !== 'plate-asc');
  const number = new Intl.NumberFormat(language);
  const date = new Intl.DateTimeFormat(language, { timeZone: 'UTC' });
  const inspectionCutoff = new Date();
  inspectionCutoff.setDate(inspectionCutoff.getDate() + 30);
  const inspectionDue = (vehicle: Vehicle) => Boolean(vehicle.next_inspection_date
    && new Date(vehicle.next_inspection_date) <= inspectionCutoff);

  const stats = [
    { label: 'Frota Total', Icon: Truck, value: vehicles.length },
    { label: 'Em Serviço Ativo', Icon: CheckCircle2, value: vehicles.filter(vehicle => vehicle.status === 'em_servico').length },
    { label: 'Na Oficina / Revisão', Icon: Wrench, value: vehicles.filter(vehicle => vehicle.status === 'em_manutencao').length },
    { label: 'Inspeções a vencer ou atrasadas', Icon: AlertTriangle, value: vehicles.filter(inspectionDue).length },
  ];
  const emptyLabel = t(hasFilters ? 'Nenhuma carrinha corresponde aos filtros.' : 'Ainda não há carrinhas na frota.');

  function clearFilters() {
    setSearch('');
    setStatusFilter('all');
    setTypeFilter('all');
    setSortBy('plate-asc');
  }

  function openVehicle(vehicle: Vehicle) {
    if (onSelectVehicle) onSelectVehicle(vehicle);
    else openEditVehicleModal(vehicle);
  }

  function vehicleName(vehicle: Vehicle) {
    const photo = toSafeExternalUrl(vehicle.photo_url);
    return <button type="button" className="management-directory-name" onClick={() => openVehicle(vehicle)}>
      <span className="management-directory-avatar">
        {photo ? <img src={photo} alt="" loading="lazy" /> : <Truck size={17} aria-hidden="true" />}
      </span>
      <span><strong>{vehicle.brand} {vehicle.model}</strong>
        <small>{vehicle.license_plate}{vehicle.year ? ' · ' + vehicle.year : ''}</small>
      </span>
    </button>;
  }

  function statusBadge(vehicle: Vehicle) {
    return <span className={'badge-flat ' + (statusStyles[vehicle.status] ?? 'primary')}>
      {t(vehicleStatuses[vehicle.status] ?? vehicle.status)}
    </span>;
  }

  function inspection(vehicle: Vehicle) {
    const value = vehicle.next_inspection_date && new Date(vehicle.next_inspection_date);
    return value && Number.isFinite(value.getTime()) ? (
      <span className={inspectionDue(vehicle) ? 'vehicle-inspection-due' : undefined}>
        {inspectionDue(vehicle) && <AlertTriangle size={13} aria-label={t('Inspeções a vencer ou atrasadas')} />}
        <time dateTime={vehicle.next_inspection_date ?? undefined}>{date.format(value)}</time>
      </span>
    ) : '—';
  }

  function insurance(vehicle: Vehicle) {
    const value = vehicle.insurance_expiry_date && new Date(vehicle.insurance_expiry_date);
    return value && Number.isFinite(value.getTime()) ? date.format(value) : '—';
  }

  function actions(vehicle: Vehicle) {
    return <DirectoryActions label={t('Ações de {name}', { name: vehicle.license_plate })} actions={[
      ...(onSelectVehicle ? [{ label: t('Detalhes & Inventário'), icon: <ExternalLink size={16} aria-hidden="true" />, onSelect: () => openVehicle(vehicle) }] : []),
      { label: t('Editar'), icon: <Edit2 size={16} aria-hidden="true" />, onSelect: () => openEditVehicleModal(vehicle) },
      { label: t('Excluir Carrinha'), icon: <Trash2 size={16} aria-hidden="true" />, danger: true, onSelect: () => handleDelete([vehicle]) },
    ]} />;
  }

  function checkbox(vehicle: Vehicle) {
    return <input type="checkbox" checked={selection.selectedIds.has(vehicle.id)}
      aria-label={t('Selecionar {name}', { name: vehicle.license_plate })}
      onChange={event => selection.select(vehicle, event.target.checked)} />;
  }

  return (
    <section className="management-directory vehicles-directory" aria-label={t('Carrinhas')}>
      <dl className="content-panel management-directory-stats" aria-busy={loading}>
        {stats.map(({ label, Icon, value }) => <div key={label}>
          <dt><Icon size={16} aria-hidden="true" />{t(label)}</dt>
          <dd>{loading && !vehicles.length ? '—' : number.format(value)}</dd>
        </div>)}
      </dl>

      <div className="content-panel management-directory-toolbar">
        <p><Truck size={16} aria-hidden="true" />{t('Carrinhas apresentadas')} <strong>{number.format(visible.length)}</strong>
          <span className="management-directory-selection" role="status">{selection.selected.length > 0 &&
            t('Selecionados ({count})', { count: number.format(selection.selected.length) })}</span>
        </p>
        <div className="management-directory-controls">
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" data-filters-active={hasFilters} onClick={() => {
            const dialog = filtersDialog.current;
            if (!dialog || dialog.open) return;
            dialog.showModal();
            dialog.querySelector('input')?.focus();
          }}>
            <Filter size={16} aria-hidden="true" />{t('Filtros')}
          </button>
          {selection.selected.length > 0 && <button type="button" className="btn-flat-danger" disabled={loading || deleting}
            onClick={() => handleDelete(selection.selected)}>
            <Trash2 size={16} aria-hidden="true" />{t('Excluir selecionados')}
          </button>}
          <button type="button" className="btn-flat-secondary" aria-haspopup="dialog" disabled={loading || deleting || !visible.length}
            onClick={() => setExportOpen(true)}>
            <Download size={16} aria-hidden="true" />{t('Exportar dados')}
          </button>
          <button type="button" className="btn-flat-primary" onClick={openNewVehicleModal}>
            <Plus size={16} aria-hidden="true" />{t('Nova Carrinha')}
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
            <span>{t('Pesquisar na frota')}</span>
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} />
          </label>
          <label><span>{t('Tipo de Carrinha')}</span>
            <select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
              <option value="all">{t('Todos os Tipos de Carrinha')}</option>
              {Object.entries(vehicleTypes).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          <label><span>{t('Estado')}</span>
            <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
              <option value="all">{t('Todos os Estados')}</option>
              {Object.entries(vehicleStatuses).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
            </select>
          </label>
          <label><span>{t('Ordenação')}</span>
            <select value={sortBy} onChange={event => setSortBy(event.target.value as VehicleSort)}>
              {Object.entries(sortOptions).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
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

      {loadError && <p className="content-panel vehicles-load-error" role="status">
        <AlertTriangle size={16} aria-hidden="true" />{t('Não foi possível carregar a frota.')}
        <button type="button" className="btn-flat-secondary" onClick={loadVehicles}>{t('Tentar novamente')}</button>
      </p>}

      {viewMode === 'table' ? (
        <div className="content-panel management-directory-table vehicles-table">
          <div className="flat-table-wrap" role="region" aria-label={t('Lista de carrinhas')} tabIndex={0} aria-busy={loading}>
            <table className="flat-table">
              <thead><tr>
                <th scope="col" className="management-directory-select">
                  <SelectVisibleRows total={loading ? 0 : visible.length} count={selection.selected.length} onChange={selection.toggleAll} />
                </th>
                {['Carrinha / Matrícula', 'Tipo & Combustível', 'Condutor Atribuído', 'Obra Alocada', 'KM Atual', 'Prazos & Inspeção', 'Estado', 'Ações']
                  .map(label => <th key={label} scope="col">{t(label)}</th>)}
              </tr></thead>
              <tbody>
                {loading ? <TableRowsSkeleton rows={5} cols={9} /> : !visible.length ? (
                  <tr><td className="management-directory-empty" colSpan={9}>{emptyLabel}</td></tr>
                ) : visible.map(vehicle => (
                  <tr key={vehicle.id} className={selection.selectedIds.has(vehicle.id) ? 'management-directory-row-selected' : undefined}>
                    <td className="management-directory-select">{checkbox(vehicle)}</td>
                    <td className="management-directory-primary-cell">{vehicleName(vehicle)}</td>
                    <td>{t(vehicleTypes[vehicle.vehicle_type] ?? vehicle.vehicle_type)}<small>{vehicle.fuel_type ? t(vehicle.fuel_type) : '—'}</small></td>
                    <td>{vehicle.assigned_driver_name || t('Sem motorista fixo')}</td>
                    <td>{vehicle.assigned_site_name || t('Sede / Apoio Geral')}</td>
                    <td><strong className="vehicle-mileage">{number.format(vehicle.current_km)} km</strong>
                      {vehicle.next_maintenance_km != null && <small>{t('Revisão aos {km} km', { km: number.format(vehicle.next_maintenance_km) })}</small>}
                    </td>
                    <td>{inspection(vehicle)}
                      {vehicle.insurance_expiry_date && <small>{t('Seguro até {date}', { date: insurance(vehicle) })}</small>}
                    </td>
                    <td>{statusBadge(vehicle)}</td><td>{actions(vehicle)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : loading ? <CardsGridSkeleton count={6} /> : !visible.length ? (
        <p className="content-panel management-directory-empty">{emptyLabel}</p>
      ) : (
        <div className="management-directory-cards vehicles-cards">
          {visible.map(vehicle => <article key={vehicle.id}
            className={'content-panel' + (selection.selectedIds.has(vehicle.id) ? ' management-directory-row-selected' : '')}>
            <header><span className="management-directory-select">{checkbox(vehicle)}</span>{vehicleName(vehicle)}{actions(vehicle)}</header>
            <div className="vehicle-card-meta"><span>{t(vehicleTypes[vehicle.vehicle_type] ?? vehicle.vehicle_type)}{vehicle.fuel_type && ' · ' + t(vehicle.fuel_type)}</span>{statusBadge(vehicle)}</div>
            <dl>
              <div><dt>{t('Condutor Atribuído')}</dt><dd>{vehicle.assigned_driver_name || t('Sem motorista fixo')}</dd></div>
              <div><dt>{t('Obra Alocada')}</dt><dd>{vehicle.assigned_site_name || t('Sede / Apoio Geral')}</dd></div>
              <div><dt>{t('KM Atual')}</dt><dd>{number.format(vehicle.current_km)} km
                {vehicle.next_maintenance_km != null && <small>{t('Revisão aos {km} km', { km: number.format(vehicle.next_maintenance_km) })}</small>}
              </dd></div>
              <div><dt>{t('Próxima Inspeção Periódica')}</dt><dd>{inspection(vehicle)}</dd></div>
              {vehicle.insurance_expiry_date && <div><dt>{t('Vencimento do Seguro')}</dt><dd>{insurance(vehicle)}</dd></div>}
            </dl>
          </article>)}
        </div>
      )}

      {exportOpen && <TableExportPreview title="Pré-visualização da frota" tableLabel="Tabela editável da frota"
        fileStem="carrinhas_castello" columns={exportColumns} onClose={() => setExportOpen(false)}
        initialRows={selection.rowsForExport.map(vehicle => ({
          id: vehicle.id,
          values: {
            plate: vehicle.license_plate, brand: vehicle.brand, model: vehicle.model, year: String(vehicle.year ?? ''),
            type: vehicle.vehicle_type, fuel: vehicle.fuel_type ? t(vehicle.fuel_type) : '', km: String(vehicle.current_km),
            driver: vehicle.assigned_driver_name ?? '', site: vehicle.assigned_site_name ?? '', status: vehicle.status,
            inspection: vehicle.next_inspection_date ?? '', insurance: vehicle.insurance_expiry_date ?? '',
            maintenance: String(vehicle.next_maintenance_km ?? ''),
          },
        }))} />}

      {/* Modal de Adicionar / Editar Carrinha */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: 12,
              width: '100%',
              maxWidth: 600,
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              boxShadow: '0 10px 40px rgba(0,0,0,0.3)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '18px 24px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Truck size={20} color="var(--primary)" />
                <h2 style={{ fontSize: 17, fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
                  {editingVehicle ? t("Editar Carrinha da Frota") : t("Cadastrar Nova Carrinha")}
                </h2>
              </div>
              <button
                type="button"
                aria-label={t('Fechar')}
                onClick={() => setModalOpen(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="vehicle-editor-form">
              <div className="vehicle-editor-grid vehicle-editor-grid-three">
                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Matrícula / Placa *")}</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: 45-AB-89"
                    value={licensePlate}
                    onChange={(e) => setLicensePlate(e.target.value)}
                    style={{ padding: '10px 12px', textTransform: 'uppercase', fontFamily: 'monospace', fontWeight: 700 }}
                  />
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Marca *")}</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Renault, Ford, Toyota"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  />
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Modelo *")}</label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Master, Transit, Hilux"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  />
                </div>
              </div>

              <div className="vehicle-editor-grid vehicle-editor-grid-three">
                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Tipo de Carrinha")}</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                    style={{ padding: '10px 12px' }}
                  >
                    <option value="furgao">{t("Furgão Fechado")}</option>
                    <option value="caixa_aberta">{t("Caixa Aberta")}</option>
                    <option value="pickup">{t("Pick-up / Caixa Longa")}</option>
                    <option value="passageiros">{t("Mista (Passageiros)")}</option>
                    <option value="comercial_ligeiro">{t("Ligeiro Comercial")}</option>
                  </select>
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Ano de Fabrico")}</label>
                  <input
                    type="number"
                    placeholder="Ex: 2022"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  />
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("KM Atual *")}</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={currentKm}
                    onChange={(e) => setCurrentKm(Number(e.target.value))}
                    style={{ padding: '10px 12px' }}
                  />
                </div>
              </div>

              <div className="vehicle-editor-grid">
                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Motorista / Condutor Habitual")}</label>
                  <select
                    value={assignedDriverId}
                    onChange={(e) => setAssignedDriverId(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  >
                    <option value="">{t("Nenhum (Sem condutor fixo)")}</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name} ({emp.job_title})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Obra Atual Atribuída")}</label>
                  <select
                    value={assignedSiteId}
                    onChange={(e) => setAssignedSiteId(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  >
                    <option value="">{t("Apoio Geral / Sede da empresa")}</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="vehicle-editor-grid vehicle-editor-grid-three">
                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Próxima Inspeção Periódica")}</label>
                  <input
                    type="date"
                    value={nextInspectionDate}
                    onChange={(e) => setNextInspectionDate(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  />
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Revisão aos (KM)")}</label>
                  <input
                    type="number"
                    placeholder="Ex: 120000"
                    value={nextMaintenanceKm}
                    onChange={(e) => setNextMaintenanceKm(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  />
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Vencimento do Seguro")}</label>
                  <input
                    type="date"
                    value={insuranceExpiryDate}
                    onChange={(e) => setInsuranceExpiryDate(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  />
                </div>
              </div>

              <div className="vehicle-editor-grid">
                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Combustível")}</label>
                  <select
                    value={fuelType}
                    onChange={(e) => setFuelType(e.target.value)}
                    style={{ padding: '10px 12px' }}
                  >
                    <option value="Gasóleo (Diesel)">{t("Gasóleo (Diesel)")}</option>
                    <option value="Gasolina">{t("Gasolina")}</option>
                    <option value="Elétrico">{t("Elétrico")}</option>
                    <option value="Híbrido">{t("Híbrido")}</option>
                    <option value="GPL">{t("GPL")}</option>
                  </select>
                </div>

                <div className="flat-form-group">
                  <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Estado / Status")}</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as VehicleStatus)}
                    style={{ padding: '10px 12px' }}
                  >
                    <option value="em_servico">{t("Em Serviço Ativo")}</option>
                    <option value="em_manutencao">{t("Na Oficina / Revisão")}</option>
                    <option value="parada">{t("Parada / Em Reserva")}</option>
                  </select>
                </div>
              </div>

              <div className="flat-form-group">
                <label style={{ fontSize: 12, fontWeight: 700, marginBottom: 6, display: 'block' }}>
                  {t("Foto da Carrinha (Upload)")}
                </label>

                {photoUrl ? (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 14,
                      padding: '10px 14px',
                      borderRadius: 8,
                      backgroundColor: 'var(--bg-card-subtle)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <img
                      src={photoUrl}
                      alt={t("Prévia Carrinha")}
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 8,
                        objectFit: 'cover',
                        border: '2px solid var(--primary)',
                        flexShrink: 0,
                      }}
                    />
                    <div className="vehicle-editor-photo-content">
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-main)' }}>
                        Foto carregada com sucesso
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        A foto está pronta e será gravada com a carrinha.
                      </div>
                      <div className="vehicle-editor-photo-actions">
                        <label
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            color: 'var(--primary)',
                            cursor: uploadingPhoto ? 'not-allowed' : 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 4,
                            backgroundColor: 'var(--primary-subtle)',
                            border: '1px solid var(--border-color)',
                          }}
                        >
                          <Upload size={12} />
                          {uploadingPhoto ? t("A enviar...") : t("Substituir Foto")}
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: 'none' }}
                            disabled={uploadingPhoto}
                            onChange={handleFileUpload}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setPhotoUrl('')}
                          className="btn-flat-secondary"
                          style={{ padding: '3px 8px', fontSize: 11, color: 'var(--danger)' }}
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
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      padding: '20px 16px',
                      borderRadius: 8,
                      border: '2px dashed var(--border-color)',
                      backgroundColor: 'var(--bg-card-subtle)',
                      cursor: uploadingPhoto ? 'not-allowed' : 'pointer',
                      textAlign: 'center',
                      transition: 'border-color 0.2s',
                    }}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      disabled={uploadingPhoto}
                      onChange={handleFileUpload}
                    />
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        backgroundColor: 'var(--primary-subtle)',
                        color: 'var(--primary)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {uploadingPhoto ? (
                        <div style={{ width: 18, height: 18, border: '2px solid var(--primary)', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                      ) : (
                        <Upload size={18} />
                      )}
                    </div>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>
                        {uploadingPhoto ? t("A enviar imagem para a nuvem...") : t("Clique para carregar a foto da carrinha")}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                        PNG, JPG ou WEBP (Upload direto do computador/telemóvel)
                      </div>
                    </div>
                  </label>
                )}
              </div>

              <div className="flat-form-group">
                <label style={{ fontSize: 12, fontWeight: 700 }}>{t("Observações / Histórico de Reparos")}</label>
                <textarea
                  rows={2}
                  placeholder="Informações sobre pneus, trocas recentes, avarias ou número da apólice..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  style={{ padding: '8px 12px', resize: 'none' }}
                />
              </div>

              <div className="vehicle-editor-actions">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-flat-secondary"
                  style={{ padding: '10px 16px', fontSize: 13 }}
                >
                  {t("Cancelar")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-flat-primary"
                  style={{ padding: '10px 20px', fontSize: 13, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Save size={16} />
                  {saving ? t("Salvando...") : t("Salvar Carrinha")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

