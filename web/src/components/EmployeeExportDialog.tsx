import { useLanguage } from '../context/LanguageContext';
import type { EmployeeProfile } from '../types';
import { TableExportPreview, type ExportColumn } from './TableExportPreview';

const columns: ExportColumn[] = [
  { field: 'name', label: 'Nome', wide: true },
  { field: 'job', label: 'Cargo', wide: true },
  { field: 'status', label: 'Estado', options: { active: 'Ativo', inactive: 'Inativo' } },
  { field: 'admission', label: 'Admissão', type: 'date' },
  { field: 'email', label: 'E-mail', type: 'email', wide: true },
  { field: 'phone', label: 'Contacto', type: 'tel', wide: true },
  { field: 'rate', label: 'Taxa Horária (€)', type: 'decimal' },
  { field: 'target', label: 'Meta mensal (horas)', type: 'decimal' },
];

export function EmployeeExportDialog({ employees, onClose }: { employees: EmployeeProfile[]; onClose: () => void }) {
  const { t, language } = useLanguage();
  const number = new Intl.NumberFormat(language, { useGrouping: false, maximumFractionDigits: 20 });
  const initialRows = employees.map(employee => ({
    id: employee.id,
    values: {
      name: employee.full_name,
      job: employee.job_title ?? '',
      status: employee.is_active ? 'active' : 'inactive',
      admission: employee.admission_date || employee.created_at?.slice(0, 10) || '',
      email: employee.email ?? '',
      phone: employee.phone ?? '',
      rate: employee.hourly_rate == null ? '' : number.format(employee.hourly_rate),
      target: employee.monthly_target_hours == null ? '' : number.format(employee.monthly_target_hours),
    },
  }));

  return <TableExportPreview title="Pré-visualização da tabela de funcionários" tableLabel="Tabela editável de funcionários"
    fileStem={t('funcionarios')} columns={columns} initialRows={initialRows} onClose={onClose} />;
}
