import { useEffect, useId, useRef, useState } from 'react';
import { Menu, PanelLeftClose, PanelLeftOpen, X, type LucideIcon } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { toSafeExternalUrl } from '../lib/urlSafety';
import './adminNavigation.css';

export interface AdminNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: LucideIcon;
  placement?: 'footer';
}

export function useAdminDrawer() {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  function show() {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    setOpen(true);
  }

  return { id, dialog, open, setOpen, show };
}

type AdminDrawer = ReturnType<typeof useAdminDrawer>;

export function AdminNavigationToggle({ drawer }: { drawer: AdminDrawer }) {
  const { t } = useLanguage();
  return <button type="button" className="admin-navigation-toggle admin-sidebar-icon-button"
    aria-label={t('Abrir menu lateral')} aria-haspopup="dialog" aria-controls={drawer.id}
    aria-expanded={drawer.open} onClick={event => {
      event.currentTarget.focus();
      drawer.show();
    }}>
    <Menu size={20} aria-hidden="true" />
  </button>;
}

const sidebarStorageKey = 'castello_sidebar_collapsed';
const defaultLogo = '/brand/castelo-icon-blue.webp';

export function AdminNavigation<T extends string>({ companyName, logoUrl, items, active, onNavigate, drawer }: {
  companyName: string;
  logoUrl?: string | null;
  items: readonly AdminNavItem<T>[];
  active?: T;
  onNavigate: (id: T) => void;
  drawer: AdminDrawer;
}) {
  const { t } = useLanguage();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem(sidebarStorageKey) === 'true'; }
    catch { return false; }
  });
  const [brokenLogo, setBrokenLogo] = useState<string | null>(null);
  const candidate = toSafeExternalUrl(logoUrl);
  const logo = candidate && candidate !== brokenLogo ? candidate : null;
  const footer = items.filter(item => item.placement === 'footer');
  const links = items.filter(item => item.placement !== 'footer');
  const panelLabel = t('Páginas do painel');
  const desktopNavId = useId();
  const { dialog, open } = drawer;

  useEffect(() => {
    if (!open) return;
    const mobileViewport = window.matchMedia('(max-width: 900px)');
    function closeOnDesktop() {
      if (!mobileViewport.matches) dialog.current?.close();
    }
    closeOnDesktop();
    mobileViewport.addEventListener('change', closeOnDesktop);
    return () => mobileViewport.removeEventListener('change', closeOnDesktop);
  }, [dialog, open]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    try { localStorage.setItem(sidebarStorageKey, String(next)); } catch {}
  }

  function brandMark() {
    return <span className="admin-sidebar-logo" data-custom={Boolean(logo)}>
      <img src={logo || defaultLogo} alt="" width={36} height={36} decoding="async"
        onError={() => { if (logo) setBrokenLogo(logo); }} />
    </span>;
  }

  function brand() {
    return <div className="admin-sidebar-brand">
      {brandMark()}
      <strong title={companyName}>{companyName}</strong>
    </div>;
  }

  function renderNavItem({ id, label, icon: Icon }: AdminNavItem<T>, mobile: boolean) {
    return <button key={id} type="button" className="admin-sidebar-item" aria-current={active === id ? 'page' : undefined}
      aria-label={t(label)} title={t(label)} onClick={() => {
        if (mobile) dialog.current?.close();
        onNavigate(id);
      }}>
      <Icon size={18} aria-hidden="true" /><span>{t(label)}</span>
    </button>;
  }

  function navigation(mobile: boolean) {
    return <nav className="admin-sidebar-nav" id={mobile ? undefined : desktopNavId} aria-label={panelLabel}>
      <div className="admin-sidebar-links">{links.map(item => renderNavItem(item, mobile))}</div>
      {footer.length > 0 && <div className="admin-sidebar-footer">{footer.map(item => renderNavItem(item, mobile))}</div>}
    </nav>;
  }

  return <>
    <aside className="admin-sidebar" data-collapsed={collapsed}>
      <div className="admin-sidebar-header">
        {collapsed ? <button type="button" className="admin-sidebar-expand" onClick={toggleCollapsed}
          aria-label={t('Expandir menu lateral')} title={t('Expandir menu lateral')} aria-controls={desktopNavId} aria-expanded={false}>
          {brandMark()}
          <span className="admin-sidebar-expand-icon"><PanelLeftOpen size={19} aria-hidden="true" /></span>
        </button> : <>
          {brand()}
          <button type="button" className="admin-sidebar-icon-button" onClick={toggleCollapsed}
            aria-label={t('Recolher menu lateral')} title={t('Recolher menu lateral')} aria-controls={desktopNavId} aria-expanded={true}>
            <PanelLeftClose size={17} aria-hidden="true" />
          </button>
        </>}
      </div>
      {navigation(false)}
    </aside>
    <dialog id={drawer.id} ref={dialog} className="admin-sidebar-drawer" aria-label={panelLabel}
      onClose={() => drawer.setOpen(false)}
      onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className="admin-sidebar-drawer-content">
        <div className="admin-sidebar-header">{brand()}
          <button type="button" className="admin-sidebar-icon-button" onClick={() => dialog.current?.close()}
            aria-label={t('Fechar menu lateral')} autoFocus>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        {navigation(true)}
      </div>
    </dialog>
  </>;
}
