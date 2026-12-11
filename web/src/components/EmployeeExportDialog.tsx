import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { localDateKey } from '../lib/localeFormat';
import type { EmployeeProfile } from '../types';

const columns = [
  { field: 'name', label: 'Nome', type: 'text' },
  { field: 'job', label: 'Cargo', type: 'text' },
  { field: 'status', label: 'Estado', type: 'select' },
  { field: 'admission', label: 'Admissão', type: 'date' },
  { field: 'email', label: 'E-mail', type: 'email' },
  { field: 'phone', label: 'Contacto', type: 'tel' },
  { field: 'rate', label: 'Taxa Horária (€)', type: 'text' },
  { field: 'target', label: 'Meta mensal (horas)', type: 'text' },
] as const;

type Field = typeof columns[number]['field'];
type ExportRow = Record<Field, string> & { id: string };

function escapeCsvCell(value: string) {
  const formula = /^[\t\r\n]/.test(value) || /^[=+\-@＝＋－＠]/.test(value.trimStart());
  const safeValue = formula ? "'" + value : value;
  return '"' + safeValue.replace(/"/g, '""') + '"';
}

export function EmployeeExportDialog({ employees, onClose }: { employees: EmployeeProfile[]; onClose: () => void }) {
  const { t, language } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [rows, setRows] = useState<ExportRow[]>(() => {
    const number = new Intl.NumberFormat(language, { useGrouping: false, maximumFractionDigits: 20 });
    return employees.map(employee => ({
      id: employee.id,
      name: employee.full_name,
      job: employee.job_title ?? '',
      status: employee.is_active ? 'active' : 'inactive',
      admission: employee.admission_date || employee.created_at?.slice(0, 10) || '',
      email: employee.email ?? '',
      phone: employee.phone ?? '',
      rate: employee.hourly_rate == null ? '' : number.format(employee.hourly_rate),
      target: employee.monthly_target_hours == null ? '' : number.format(employee.monthly_target_hours),
    }));
  });

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  function editRow(index: number, field: Field, value: string) {
    setRows(previous => previous.map((row, i) => i === index ? { ...row, [field]: value } : row));
  }

  function exportRows() {
    const delimiter = language.startsWith('en') ? ',' : ';';
    const lines = [
      columns.map(column => t(column.label)),
      ...rows.map(row => columns.map(({ field }) => field === 'status'
        ? t(row.status === 'active' ? 'Ativo' : 'Inativo')
        : row[field])),
    ].map(line => line.map(escapeCsvCell).join(delimiter));
    const blob = new Blob(['\uFEFF', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${t('funcionarios')}-${localDateKey(new Date())}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    dialog.current?.close();
  }

  return (
    <dialog ref={dialog} className="employee-export-dialog" aria-labelledby={titleId} aria-describedby={descriptionId} onClose={onClose}>
      <header className="employee-export-header">
        <div>
          <h2 id={titleId}>{t('Pré-visualização da tabela de funcionários')}</h2>
          <p id={descriptionId}>{t('Edite os campos na tabela. As alterações aplicam-se apenas ao ficheiro exportado.')}</p>
        </div>
        <button type="button" className="employee-directory-icon" aria-label={t('Fechar')} onClick={() => dialog.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="employee-export-table" tabIndex={0} role="region" aria-label={t('Tabela editável de funcionários')}>
        <table className="flat-table">
          <thead><tr>{columns.map(column => <th key={column.field} scope="col">{t(column.label)}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={row.id}>
              {columns.map(({ field, label, type }) => {
                const accessibleLabel = t('{field}, linha {number}', { field: t(label), number: index + 1 });
                return <td key={field}>
                  {type === 'select' ? (
                    <select aria-label={accessibleLabel} value={row[field]} onChange={event => editRow(index, field, event.target.value)}>
                      <option value="active">{t('Ativo')}</option>
                      <option value="inactive">{t('Inativo')}</option>
                    </select>
                  ) : (
                    <input type={type} aria-label={accessibleLabel} value={row[field]}
                      inputMode={field === 'rate' || field === 'target' ? 'decimal' : undefined}
                      onChange={event => editRow(index, field, event.target.value)} />
                  )}
                </td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <footer className="employee-export-footer">
        <button type="button" className="btn-flat-secondary" onClick={() => dialog.current?.close()}>{t('Cancelar')}</button>
        <button type="button" className="btn-flat-primary" onClick={exportRows}>
          <Download size={16} aria-hidden="true" />{t('Exportar CSV')}
        </button>
      </footer>
    </dialog>
  );
}
