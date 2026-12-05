import { useLanguage } from '../context/LanguageContext';
import { useState } from 'react';
import { LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Sun, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { toSafeExternalUrl } from '../lib/urlSafety';

export interface AdminNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
}

export function AdminNavigation<T extends string>({ companyName, logoUrl, items, active, onNavigate, theme, onTheme, onLogout }: {
  companyName: string;
  logoUrl?: string | null;
  items: readonly AdminNavItem<T>[];
  active?: T;
  onNavigate: (id: T) => void;
  theme: 'light' | 'dark';
  onTheme: () => void;
  onLogout: () => void;
}) {
  const { t } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('castello_sidebar_collapsed') === 'true'; }
    catch { return false; }
  });
  const iconOnly = collapsed && !mobileOpen;
  const logo = toSafeExternalUrl(logoUrl);
  const themeLabel = t(theme === 'dark' ? 'Tema Escuro' : 'Tema Claro');
  const collapseLabel = t(collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral');
  function toggleCollapsed() {
    setCollapsed(!collapsed);
    try { localStorage.setItem('castello_sidebar_collapsed', String(!collapsed)); } catch {}
  }
  function brand(size: number, labels: boolean) {
    return <>
      <div className="brand-logo-flat" title={companyName}
        style={{ width: size, height: size, overflow: 'hidden', padding: 0, flexShrink: 0 }}>
        <img src={logo || '/logo.webp'} alt="" width={size} height={size} decoding="async"
          style={{ width: '100%', height: '100%', objectFit: logo ? 'cover' : 'contain' }} />
      </div>
      {labels && <div style={{ minWidth: 0 }}>
        <div className="brand-text-name" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{companyName}</div>
        <div className="brand-text-sub">castello</div>
      </div>}
    </>;
  }
  const themeIcon = theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />;

  return <>
    <header className="mobile-topbar">
      <div className="mobile-brand">{brand(34, true)}</div>
      <div className="mobile-actions">
        <button type="button" className="theme-toggle-btn" onClick={onTheme} aria-label={t("Alternar tema")}>{themeIcon}</button>
        <button type="button" className="btn-flat-secondary" onClick={() => setMobileOpen(!mobileOpen)}
          aria-label="Menu" aria-expanded={mobileOpen}>{mobileOpen ? <X size={18} /> : <Menu size={18} />}</button>
      </div>
    </header>
    <div className={`sidebar-backdrop ${mobileOpen ? 'active' : ''}`} onClick={() => setMobileOpen(false)} />
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''} ${iconOnly ? 'collapsed' : ''}`}>
      <div className="sidebar-content">
        <div className="brand-section">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: iconOnly ? 'none' : 1 }}>
            {brand(38, !iconOnly)}
          </div>
          <button type="button" className="sidebar-collapse-btn" onClick={toggleCollapsed} title={collapseLabel} aria-label={collapseLabel}>
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
          <button type="button" className="sidebar-close-btn" onClick={() => setMobileOpen(false)} aria-label={t("Fechar menu lateral")}><X size={16} /></button>
        </div>
        <nav className="nav-list" aria-label={t("Páginas do painel")}>
          {items.map(({ id, label, icon: Icon }) => <button key={id} type="button"
            className={`nav-item ${active === id ? 'active' : ''}`} aria-current={active === id ? 'page' : undefined}
            title={t(label)} onClick={() => { onNavigate(id); setMobileOpen(false); }}>
            <Icon size={18} style={{ flexShrink: 0 }} /><span className="nav-label">{t(label)}</span>
          </button>)}
        </nav>
      </div>
      <div className="sidebar-bottom">
        <button type="button" className="theme-toggle-btn" onClick={onTheme} title={t("Alternar tema")}>
          {!iconOnly && <span>{themeLabel}</span>}{themeIcon}
        </button>
        <button type="button" className="btn-flat-secondary" onClick={onLogout} title={t("Sair da Firma")}
          style={{ width: '100%', justifyContent: 'center', gap: 6, fontSize: 12, padding: iconOnly ? '8px' : undefined }}>
          <LogOut size={14} />{!iconOnly && <span>{t("Sair da Firma")}</span>}
        </button>
      </div>
    </aside>
  </>;
}
