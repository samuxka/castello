import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Download, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { downloadCsv } from '../lib/downloadCsv';
import './tableExportPreview.css';

export type ExportColumn = {
  field: string;
  label: string;
  type?: 'text' | 'date' | 'email' | 'tel' | 'decimal' | 'textarea';
  options?: Readonly<Record<string, string>>;
  wide?: boolean;
};

export type ExportPreviewRow = { id: string; values: Record<string, string> };

export function TableExportPreview({ title, tableLabel, fileStem, columns, initialRows, onClose }: {
  title: string;
  tableLabel: string;
  fileStem: string;
  columns: readonly ExportColumn[];
  initialRows: ExportPreviewRow[];
  onClose: () => void;
}) {
  const { t, language } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [rows, setRows] = useState(initialRows);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  function editRow(index: number, field: string, value: string) {
    setRows(previous => previous.map((row, i) => i === index ? { ...row, values: { ...row.values, [field]: value } } : row));
  }

  function exportRows() {
    downloadCsv(fileStem, language, [
      columns.map(column => t(column.label)),
      ...rows.map(({ values }) => columns.map(({ field, options }) => {
        const value = values[field] ?? '';
        return options?.[value] ? t(options[value]) : value;
      })),
    ]);
    dialog.current?.close();
  }

  return (
    <dialog ref={dialog} className="export-preview" aria-labelledby={titleId} aria-describedby={descriptionId} onClose={onClose}>
      <header className="export-preview-header">
        <div>
          <h2 id={titleId}>{t(title)}</h2>
          <p id={descriptionId}>{t('Edite os campos na tabela. As alterações aplicam-se apenas ao ficheiro exportado.')}</p>
        </div>
        <button type="button" className="btn-flat-secondary export-preview-close" aria-label={t('Fechar')} onClick={() => dialog.current?.close()}>
          <X size={20} aria-hidden="true" />
        </button>
      </header>
      <div className="export-preview-table" tabIndex={0} role="region" aria-label={t(tableLabel)}>
        <table className="flat-table">
          <thead><tr>{columns.map(column => <th key={column.field} scope="col">{t(column.label)}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => (
            <tr key={row.id}>
              {columns.map(({ field, label, type, options, wide }) => {
                const fieldProps = {
                  'aria-label': t('{field}, linha {number}', { field: t(label), number: index + 1 }),
                  value: row.values[field] ?? '',
                };
                return <td key={field} className={wide ? 'export-preview-wide' : undefined}>
                  {options ? (
                    <select {...fieldProps} onChange={event => editRow(index, field, event.target.value)}>
                      {Object.entries(options).map(([value, name]) => <option key={value} value={value}>{t(name)}</option>)}
                    </select>
                  ) : type === 'textarea' ? (
                    <textarea {...fieldProps} rows={2} onChange={event => editRow(index, field, event.target.value)} />
                  ) : (
                    <input {...fieldProps} type={type === 'decimal' ? 'text' : type ?? 'text'}
                      inputMode={type === 'decimal' ? 'decimal' : undefined}
                      onChange={event => editRow(index, field, event.target.value)} />
                  )}
                </td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      <footer className="export-preview-footer">
        <button type="button" className="btn-flat-secondary" onClick={() => dialog.current?.close()}>{t('Cancelar')}</button>
        <button type="button" className="btn-flat-primary" onClick={exportRows}>
          <Download size={16} aria-hidden="true" />{t('Exportar CSV')}
        </button>
      </footer>
    </dialog>
  );
}
