import { useState } from 'react';

export function useExportSelection<T extends { id: string }>(visible: T[]) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const selected = visible.filter(row => selectedIds.has(row.id));
  const allSelected = visible.length > 0 && selected.length === visible.length;

  function setSelected(rows: { id: string }[], checked: boolean) {
    setSelectedIds(previous => {
      const next = new Set(previous);
      for (const { id } of rows) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }

  return {
    selectedIds,
    selected,
    rowsForExport: selected.length ? selected : visible,
    toggleAll: () => setSelected(visible, !allSelected),
    select: (row: T, checked: boolean) => setSelected([row], checked),
  };
}
