import type { KeyboardEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import '../pages/settings.css';
import { useLanguage } from '../context/LanguageContext';

interface Tab<T extends string> {
  id: T;
  label: string;
  icon: LucideIcon;
}

export function SettingsTabs<T extends string>({ scope, label, tabs, active, onChange, compact = false }: {
  scope: string;
  label: string;
  tabs: readonly Tab<T>[];
  active: T;
  onChange: (tab: T) => void;
  compact?: boolean;
}) {
  const { t } = useLanguage();
  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(tabs[next].id);
    document.getElementById(scope + '-tab-' + tabs[next].id)?.focus();
  }

  return <div className={compact ? 'settings-tabs settings-tabs--compact' : 'settings-tabs'} role="tablist" aria-label={t(label)}>
    {tabs.map(({ id, label, icon: Icon }, index) => <button
      key={id} type="button" role="tab" id={scope + '-tab-' + id}
      aria-controls={scope + '-panel-' + id} aria-selected={active === id} tabIndex={active === id ? 0 : -1}
      onClick={() => onChange(id)} onKeyDown={event => navigate(event, index)}
    ><Icon size={16} aria-hidden="true" />{t(label)}</button>)}
  </div>;
}
