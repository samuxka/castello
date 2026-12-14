import { useLanguage } from '../context/LanguageContext';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, Bell, ChevronDown, LogOut, Moon, Search, Sun, UserRound } from 'lucide-react';
import type { ThemeMode } from '../types';
import { searchCompany, indexSearch, SearchResult } from '../lib/globalSearch';
import { supabase } from '../lib/supabase';
import { toSafeExternalUrl } from '../lib/urlSafety';
import './adminTopbar.css';

export function usePanelIdentity(profileName?: string, fallbackEmail?: string, profilePhone?: string | null) {
  const [user, setUser] = useState<{ id?: string; name?: string; email?: string; phone?: string; avatar?: string; avatarOverride?: string | null }>({});
  const [profile, setProfile] = useState<{ id: string; name?: string; avatar?: string }>();
  const [savedProfile, setSavedProfile] = useState<{ id?: string; name: string; phone: string; avatar?: string }>();
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let active = true;
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const metadata = session?.user.user_metadata;
      const name = metadata?.full_name || metadata?.name || metadata?.given_name;
      const avatar = metadata?.avatar_url || metadata?.picture;
      setUser({
        id: session?.user.id,
        email: session?.user.email,
        phone: typeof metadata?.castello_profile_phone === 'string' ? metadata.castello_profile_phone : undefined,
        name: typeof name === 'string' ? name : undefined,
        avatar: typeof avatar === 'string' ? avatar : undefined,
        avatarOverride: typeof metadata?.castello_profile_avatar === 'string'
          ? metadata.castello_profile_avatar : metadata?.castello_profile_avatar === null ? null : undefined,
      });
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if (!supabase || !user.id) return;
    const id = user.id;
    let active = true;
    void supabase.from('profiles').select('full_name,avatar_url').eq('auth_user_id', id)
      .maybeSingle().then(({ data }) => {
        if (active && data) setProfile({ id, name: data.full_name, avatar: data.avatar_url });
      });
    return () => { active = false; };
  }, [user.id]);
  const ownProfile = profile?.id === user.id ? profile : undefined;
  const edited = savedProfile?.id === user.id ? savedProfile : undefined;
  const email = user.email || fallbackEmail || '';
  const fullName = edited?.name || profileName?.trim() || user.name?.trim()
    || ownProfile?.name?.trim() || email.split('@')[0] || 'Usuário';
  return {
    name: fullName.split(/\s+/)[0],
    fullName,
    email,
    phone: edited?.phone ?? profilePhone ?? user.phone ?? '',
    avatar: edited?.avatar !== undefined ? toSafeExternalUrl(edited.avatar)
      : user.avatarOverride !== undefined ? toSafeExternalUrl(user.avatarOverride)
        : toSafeExternalUrl(ownProfile?.avatar) || toSafeExternalUrl(user.avatar),
    onSaved: (name: string, phone: string, avatar?: string) => setSavedProfile(previous => ({
      id: user.id, name, phone, avatar: avatar ?? (previous?.id === user.id ? previous?.avatar : undefined),
    })),
  };
}

interface AdminTopbarProps {
  title: string;
  identity: Pick<ReturnType<typeof usePanelIdentity>, 'name' | 'avatar'>;
  results: SearchResult[];
  onSearchOpen?: () => void;
  loading?: boolean;
  onOpenProfile?: () => void;
  onOpenNotifications?: () => void;
  unreadNotifications?: number;
  theme: ThemeMode;
  onTheme: () => void;
  onLogout: () => void;
  navigationToggle?: ReactNode;
}

export function AdminTopbar({
  title, identity, results, onSearchOpen, loading, onOpenProfile, onOpenNotifications,
  unreadNotifications = 0, theme, onTheme, onLogout, navigationToggle,
}: AdminTopbarProps) {
  const { t, language } = useLanguage();
  const hasUnread = Boolean(onOpenNotifications && unreadNotifications > 0);
  const count = new Intl.NumberFormat(language).format(unreadNotifications);
  const unreadLabel = t("{count} notificações não lidas", { count });
  const search = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const profileMenuId = useId();
  const profileMenu = useRef<HTMLDivElement>(null);
  const profileTrigger = useRef<HTMLButtonElement>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const [brokenAvatar, setBrokenAvatar] = useState<string | null>(null);
  const index = useMemo(() => indexSearch(results), [results]);
  const matches = useMemo(() => searchCompany(index, query), [index, query]);
  const active = matches[highlight];
  const ThemeIcon = theme === 'dark' ? Sun : Moon;

  function openAccountPage(openPage: () => void) {
    setProfileOpen(false);
    profileTrigger.current?.focus();
    openPage();
  }

  useEffect(() => {
    if (!profileOpen) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !profileMenu.current?.contains(event.target)) setProfileOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [profileOpen]);

  useEffect(() => {
    function focusShortcut(event: KeyboardEvent) {
      const target = event.target instanceof Element ? event.target : null;
      if (event.defaultPrevented || event.isComposing || event.repeat || event.key.toLowerCase() !== 'k'
        || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey
        || target?.closest('input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]')
        || document.querySelector('dialog[open], [aria-modal=true], .flat-modal-backdrop')) return;
      event.preventDefault();
      input.current?.focus();
    }
    document.addEventListener('keydown', focusShortcut);
    return () => document.removeEventListener('keydown', focusShortcut);
  }, []);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !search.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useEffect(() => {
    if (open && active) document.getElementById(listId + '-' + highlight)?.scrollIntoView?.({ block: 'nearest' });
  }, [open, active, listId, highlight]);

  function select(result: SearchResult) {
    setOpen(false);
    setQuery('');
    setHighlight(-1);
    input.current?.blur();
    result.open();
  }

  return <header className="admin-topbar" aria-label={t("Barra do painel")}>
    <div className="admin-topbar-leading">
      {navigationToggle}
      <h1 className="admin-topbar-title" title={title}>{title}</h1>
    </div>
    <div className="admin-topbar-search" ref={search} role="search">
      <div className="admin-search-input">
        <Search size={17} aria-hidden="true" />
        <input ref={input} type="search" role="combobox" aria-label={t("Pesquisar na empresa")} aria-keyshortcuts="K"
          aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
          aria-activedescendant={open && active ? listId + '-' + highlight : undefined}
          placeholder={t("Pesquisar na empresa…")} autoComplete="off" maxLength={120} value={query}
          onFocus={() => { setOpen(true); onSearchOpen?.(); }}
          onClick={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onChange={event => { setQuery(event.target.value); setHighlight(-1); setOpen(true); }}
          onKeyDown={event => {
            if (event.key === 'Escape' && open) { event.preventDefault(); input.current?.blur(); return; }
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              if (!matches.length) return;
              setHighlight(event.key === 'ArrowDown'
                ? (highlight + 1) % matches.length
                : highlight <= 0 ? matches.length - 1 : highlight - 1);
            }
            if (event.key === 'Enter' && open && matches.length) { event.preventDefault(); select(active ?? matches[0]); }
          }} />
        <kbd aria-hidden="true">K</kbd>
      </div>
      {open && <div className="admin-search-dropdown">
        <ul id={listId} role="listbox" aria-label={t("Resultados da pesquisa")}>
          {matches.map((result, index) => <li key={result.key} id={listId + '-' + index} role="option"
            aria-selected={highlight === index} onPointerDown={event => event.preventDefault()}
            onMouseEnter={() => setHighlight(index)} onClick={() => select(result)}>
            <span className="admin-search-result-text">
              <strong>{result.title}</strong>
              <small>{result.category}{result.detail && ' · ' + result.detail}</small>
            </span>
            <ArrowUpRight size={15} aria-hidden="true" />
          </li>)}
        </ul>
        <div className="admin-search-status" role="status">
          {!query.trim() ? t("Pesquise por nome, título ou referência.") : loading ? t("A carregar resultados…")
            : matches.length ? `${matches.length} resultados` : t("Nenhum resultado encontrado.")}
        </div>
      </div>}
    </div>
    <div className="admin-topbar-actions">
      <button type="button" className="admin-topbar-theme" onClick={onTheme} aria-label={t('Alternar tema')}
        aria-pressed={theme === 'dark'} title={t(theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro')}>
        <ThemeIcon size={18} aria-hidden="true" />
      </button>
      <div className="admin-profile-menu" ref={profileMenu}
      onPointerEnter={event => { if (event.pointerType === 'mouse') setProfileOpen(true); }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && !event.currentTarget.contains(document.activeElement)) setProfileOpen(false);
      }}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setProfileOpen(false); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && profileOpen) {
          event.preventDefault();
          setProfileOpen(false);
          profileTrigger.current?.focus();
        }
      }}>
      <button type="button" className="admin-topbar-user" ref={profileTrigger}
        aria-label={[identity.name, t('Menu da conta'), hasUnread && unreadLabel].filter(Boolean).join(' · ')} aria-expanded={profileOpen} aria-controls={profileOpen ? profileMenuId : undefined}
        onClick={event => setProfileOpen(event.detail && window.matchMedia('(hover: hover)').matches ? true : !profileOpen)}>
        <span className="admin-topbar-avatar" aria-hidden="true">
          {identity.avatar && brokenAvatar !== identity.avatar
            ? <img src={identity.avatar} alt="" referrerPolicy="no-referrer" onError={() => setBrokenAvatar(identity.avatar)} />
            : identity.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="admin-topbar-user-name" title={identity.name}>{identity.name}</span>
        <ChevronDown className="admin-profile-chevron" size={14} aria-hidden="true" />
        {hasUnread && <span className="admin-profile-notification-dot" aria-hidden="true" />}
      </button>
      {profileOpen && <div className="admin-profile-dropdown" id={profileMenuId}>
        {onOpenProfile && <button type="button" onClick={() => openAccountPage(onOpenProfile)}>
          <UserRound size={16} aria-hidden="true" /> {t("Meu perfil")}
        </button>}
        {onOpenNotifications && <button type="button" onClick={() => openAccountPage(onOpenNotifications)}
          aria-label={hasUnread ? unreadLabel : t("Notificações")}>
          <Bell size={16} aria-hidden="true" /> {t("Notificações")}
          {hasUnread && <span className="admin-profile-notification-count" aria-hidden="true">{count}</span>}
        </button>}
        <div className="admin-profile-session">
          <button type="button" onClick={() => openAccountPage(onLogout)}>
            <LogOut size={16} aria-hidden="true" /> {t('Encerrar sessão')}
          </button>
        </div>
      </div>}
      </div>
    </div>
  </header>;
}
