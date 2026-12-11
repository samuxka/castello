import { useLanguage } from '../context/LanguageContext';

export function SelectVisibleRows({ total, count, onChange }: { total: number; count: number; onChange: () => void }) {
  const { t } = useLanguage();
  const allSelected = total > 0 && total === count;
  return <input type="checkbox" checked={allSelected} disabled={!total}
    ref={element => { if (element) element.indeterminate = count > 0 && !allSelected; }}
    aria-label={t(allSelected ? 'Desmarcar todos' : 'Selecionar todos')} onChange={onChange} />;
}
