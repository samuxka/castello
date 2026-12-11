import { localDateKey } from './localeFormat';

function escapeCsvCell(value: string) {
  const formula = /^[\t\r\n]/.test(value) || /^[=+\-@＝＋－＠]/.test(value.trimStart());
  const safeValue = formula ? "'" + value : value;
  return '"' + safeValue.replace(/"/g, '""') + '"';
}

export function downloadCsv(fileStem: string, language: string, rows: string[][]) {
  const delimiter = language.startsWith('en') ? ',' : ';';
  const lines = rows.map(row => row.map(escapeCsvCell).join(delimiter));
  const blob = new Blob(['\uFEFF', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${fileStem}-${localDateKey(new Date())}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
