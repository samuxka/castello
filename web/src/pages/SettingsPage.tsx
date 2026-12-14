import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowUpRight, Building2, Check, DatabaseBackup, FileText, Image as ImageIcon, KeyRound, Languages, Loader2, Lock, LogOut, Mail, Moon, Palette, Save, ShieldCheck, Sun, Trash2, Upload, type LucideIcon } from 'lucide-react';
import { Company, ThemeColor, ThemeMode } from '../types';
import {
  changeCompanyPassword,
  deleteCompanyAccount,
  getSavedTheme,
  supabase,
  updateCompanyProfile,
} from '../lib/supabase';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import { IMAGE_MIME_TYPES, toSafeExternalUrl, validateUploadFile } from '../lib/urlSafety';

import { CompanyBackupSettings } from './CompanyBackupSettings';
import { AccessSettings } from './AccessSettings';
import { useMember } from '../lib/access';
import { SettingsTabs } from '../components/SettingsTabs';
import { GoogleConnection, hasPendingGoogleConnection } from '../components/GoogleConnection';
import { PasswordStrength } from '../components/PasswordStrength';
import { meetsPasswordRequirements, PASSWORD_REQUIREMENTS_MESSAGE } from '../lib/passwordPolicy';
import { LanguageSelect, useLanguage } from '../context/LanguageContext';

const settingsTabs = [
  { id: 'empresa', label: 'Empresa', icon: Building2 },
  { id: 'acessos', label: 'Usuários e acessos', icon: ShieldCheck },
  { id: 'aparencia', label: 'Preferências', icon: Palette },
  { id: 'seguranca', label: 'Segurança', icon: Lock },
  { id: 'backups', label: 'Backups', icon: DatabaseBackup },
] as const;
type SettingsTab = typeof settingsTabs[number]['id'];

interface SettingsPageProps {
  company: Company;
  themeMode: ThemeMode;
  onThemeModeChange: (mode: ThemeMode) => Promise<void>;
  onCompanyUpdated: (updated: Company) => void;
  onAccountDeleted: () => void;
  onLogout: () => void;
  navigationToggle?: ReactNode;
  showNotice: (msg: string) => void;
}

const themeColors: { id: ThemeColor; name: string; lightHex: string; darkHex: string }[] = [
  { id: 'azul', name: 'Azul', lightHex: '#0015d4', darkHex: '#A9C3F4' },
  { id: 'vermelho', name: 'Vermelho', lightHex: '#dc2626', darkHex: '#F2A5A9' },
  { id: 'verde', name: 'Verde', lightHex: '#16a34a', darkHex: '#8AD5AD' },
  { id: 'amarelo', name: 'Amarelo', lightHex: '#d97706', darkHex: '#EBC585' },
  { id: 'laranja', name: 'Laranja', lightHex: '#ea580c', darkHex: '#F2AD85' },
];

function SettingsCardHeading({ icon: Icon, title, description, id }: {
  icon: LucideIcon;
  title: string;
  description?: string;
  id?: string;
}) {
  return <header className="settings-card-heading">
    <span className="settings-card-icon"><Icon size={20} aria-hidden="true" /></span>
    <div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div>
  </header>;
}

function openLegalPage(event: React.MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.history.pushState({}, '', event.currentTarget.pathname);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function SettingsPage({
  company,
  themeMode,
  onThemeModeChange,
  onCompanyUpdated,
  onAccountDeleted,
  onLogout,
  navigationToggle,
  showNotice,
}: SettingsPageProps) {
  const member = useMember();
  const { t } = useLanguage();
  const [selectedTab, setSelectedTab] = useState<SettingsTab>(() => hasPendingGoogleConnection() ? 'seguranca' : 'empresa');
  const canManageAccess = member?.role === 'patrao' && member.active;
  const availableTabs = settingsTabs.filter(tab => (tab.id !== 'acessos' && tab.id !== 'backups') || canManageAccess);
  const activeTab = availableTabs.some(tab => tab.id === selectedTab) ? selectedTab : 'empresa';
  // Dados básicos
  const [name, setName] = useState(company.name || '');
  const [phone, setPhone] = useState(company.phone || '');
  const [taxId, setTaxId] = useState(company.tax_id || '');
  const [logoUrl, setLogoUrl] = useState(company.logo_url || '');
  const [unavailableLogo, setUnavailableLogo] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const logoInput = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState('');
  const [companyError, setCompanyError] = useState('');

  // Senha
  const [passwordAccount, setPasswordAccount] = useState<{ email: string; fromGoogle: boolean } | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordVerification, setPasswordVerification] = useState<'required' | 'code-sent' | null>(null);
  const [passwordCode, setPasswordCode] = useState('');
  const [sendingPasswordCode, setSendingPasswordCode] = useState(false);

  useEffect(() => {
    if (activeTab !== 'seguranca') return;

    let active = true;
    setPasswordAccount(null);
    setPasswordError('');

    async function loadPasswordAccount() {
      try {
        const result = await supabase?.auth.getUser();
        const user = result?.data.user;
        if (result?.error || !user?.email) throw new Error();
        if (active) {
          setPasswordAccount({ email: user.email, fromGoogle: user.app_metadata.provider === 'google' });
        }
      } catch {
        if (active) setPasswordError('Não foi possível verificar sua conta. Entre novamente para alterar a senha.');
      }
    }

    void loadPasswordAccount();
    return () => { active = false; };
  }, [activeTab]);

  const [themeColor, setThemeColor] = useState<ThemeColor>(() => company.theme_color || getSavedTheme().color);
  const [savingThemeMode, setSavingThemeMode] = useState(false);
  const [savingThemeColor, setSavingThemeColor] = useState(false);
  const [themeError, setThemeError] = useState('');

  const handleApplyColor = async (color: ThemeColor) => {
    if (savingThemeColor || color === themeColor) return;
    setSavingThemeColor(true);
    setThemeError('');
    try {
      const updated = await updateCompanyProfile(company.id, { theme_color: color });
      setThemeColor(updated.theme_color || color);
      onCompanyUpdated(updated);
    } catch {
      setThemeError('Não foi possível guardar a aparência. Tente novamente.');
    } finally {
      setSavingThemeColor(false);
    }
  };

  const handleApplyMode = async (mode: ThemeMode) => {
    if (savingThemeMode || mode === themeMode) return;
    setSavingThemeMode(true);
    setThemeError('');
    try {
      await onThemeModeChange(mode);
    } catch {
      setThemeError('Não foi possível guardar a aparência. Tente novamente.');
    } finally {
      setSavingThemeMode(false);
    }
  };

  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [deletingCompany, setDeletingCompany] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const handleLogoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || uploadingLogo || saving) return;
    setLogoError('');
    const check = validateUploadFile(file, { maxSizeMb: 5, allowedMimeTypes: IMAGE_MIME_TYPES });
    if (!check.valid) {
      setLogoError(check.error);
      return;
    }

    setUploadingLogo(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Erro ao processar ficheiro de imagem.'));
        reader.onerror = () => reject(new Error('Erro ao processar ficheiro de imagem.'));
        reader.readAsDataURL(file);
      });
      const url = await uploadImageToCloudinary(base64, 'castello_company');
      const updated = await updateCompanyProfile(company.id, { logo_url: url });
      setUnavailableLogo(null);
      setLogoUrl(updated.logo_url ?? '');
      onCompanyUpdated(updated);
      showNotice(t('Logotipo atualizado com sucesso.'));
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : 'Não foi possível enviar o logotipo para a nuvem.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    if (uploadingLogo || saving) return;
    setUploadingLogo(true);
    setLogoError('');
    try {
      const updated = await updateCompanyProfile(company.id, { logo_url: null });
      setLogoUrl(updated.logo_url || '');
      onCompanyUpdated(updated);
      showNotice(t('Logotipo removido com sucesso.'));
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : 'Não foi possível remover o logotipo.');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveCompany = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || uploadingLogo) return;
    setCompanyError('');
    if (!name.trim()) {
      setCompanyError('Por favor, informe o nome da sua empresa.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateCompanyProfile(company.id, {
        name: name.trim(),
        phone: phone.trim() || null,
        tax_id: taxId.trim() || null,
      });
      onCompanyUpdated(updated);
      showNotice(t('Dados da empresa guardados.'));
    } catch (error) {
      setCompanyError(error instanceof Error ? error.message : 'Não foi possível guardar os dados da empresa.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !passwordAccount || savingPassword || sendingPasswordCode) return;
    if (passwordVerification === 'required') return;
    setPasswordError('');

    if (!meetsPasswordRequirements(newPassword)) {
      setPasswordError(PASSWORD_REQUIREMENTS_MESSAGE);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('As senhas digitadas não coincidem.');
      return;
    }

    setSavingPassword(true);
    try {
      if (passwordAccount.fromGoogle) {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
          ...(passwordVerification === 'code-sent' && { nonce: passwordCode.trim() }),
        });
        if (error?.code === 'reauthentication_needed' || error?.code === 'reauth_nonce_missing') {
          setPasswordVerification('required');
          return;
        }
        if (error?.code === 'reauthentication_not_valid' || error?.code === 'otp_expired') {
          setPasswordError('Código inválido ou expirado. Confira o código ou solicite outro.');
          return;
        }
        if (error) throw error;
      } else {
        await changeCompanyPassword(company.id, currentPassword, newPassword);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordVerification(null);
      setPasswordCode('');
      showNotice(t(passwordAccount.fromGoogle ? 'Senha salva. Você já pode entrar com seu e-mail e senha.' : 'Senha alterada com sucesso!'));
    } catch (error) {
      setPasswordError(error instanceof Error ? error.message : 'Não foi possível salvar a senha. Tente novamente.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendPasswordCode = async () => {
    if (!supabase || !passwordAccount?.fromGoogle || savingPassword || sendingPasswordCode) return;

    setSendingPasswordCode(true);
    setPasswordError('');
    try {
      const { error } = await supabase.auth.reauthenticate();
      if (error) throw error;
      setPasswordCode('');
      setPasswordVerification('code-sent');
    } catch {
      setPasswordError('Não foi possível enviar o código. Tente novamente.');
    } finally {
      setSendingPasswordCode(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deletingCompany) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'EXCLUIR') {
      setDeleteError(t('Para confirmar, digite EXCLUIR no campo indicado.'));
      return;
    }

    setDeletingCompany(true);
    setDeleteError('');
    try {
      await deleteCompanyAccount(company.id);
      deleteDialog.current?.close();
      onAccountDeleted();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : 'Tente novamente.');
    } finally {
      setDeletingCompany(false);
    }
  };

  const safeLogoUrl = toSafeExternalUrl(logoUrl);
  const initials = company.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toLocaleUpperCase();
  const theme = themeColors.find(item => item.id === themeColor) ?? themeColors[0];
  const companyBusy = saving || uploadingLogo;
  return (
    <div className="settings-page">
      <header className="settings-heading">
        <div className="settings-heading-title">{navigationToggle}<h1>{t('Configurações')}</h1></div>
        <button type="button" className="btn-flat-secondary settings-logout" onClick={onLogout}>
          <LogOut size={16} aria-hidden="true" />{t('Encerrar sessão')}
        </button>
      </header>
      <SettingsTabs scope="settings" label={t('Configurações')} tabs={availableTabs} active={activeTab} onChange={setSelectedTab} />

      <section id="settings-panel-empresa" role="tabpanel" aria-labelledby="settings-tab-empresa"
        className="settings-content settings-layout" hidden={activeTab !== 'empresa'}>
        <article className="settings-card">
          <SettingsCardHeading icon={Building2} title={t('Dados da empresa')} />
          <form className="settings-form" onSubmit={handleSaveCompany} aria-busy={saving}>
            <div className="settings-fields">
              <label className="flat-form-group settings-field-wide">{t('Nome da empresa')}
                <input required autoComplete="organization" value={name} onChange={event => setName(event.target.value)} />
              </label>
              <label className="flat-form-group">{t('Telefone')}
                <input type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} />
              </label>
              <label className="flat-form-group">{t('NIF')}
                <input value={taxId} onChange={event => setTaxId(event.target.value)} />
              </label>
            </div>
            {companyError && <p className="settings-feedback" role="alert">{t(companyError)}</p>}
            <div className="settings-form-actions">
              <button type="submit" className="btn-flat-primary" disabled={companyBusy}>
                <Save size={16} aria-hidden="true" />{t(saving ? 'A guardar…' : 'Salvar')}
              </button>
            </div>
          </form>
        </article>

        <article className="settings-card">
          <SettingsCardHeading icon={ImageIcon} title={t('Logotipo da empresa')} />
          <div className="settings-logo">
            {safeLogoUrl && safeLogoUrl !== unavailableLogo
              ? <img src={safeLogoUrl} alt={t('Logotipo da empresa')} onError={() => setUnavailableLogo(safeLogoUrl)} />
              : <span aria-hidden="true">{initials || <Building2 size={26} />}</span>}
          </div>
          <div className="settings-logo-actions" aria-busy={uploadingLogo}>
            <button type="button" className="btn-flat-secondary" disabled={companyBusy} onClick={() => logoInput.current?.click()}>
              {uploadingLogo ? <Loader2 className="settings-spinner" size={16} aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
              {t(uploadingLogo ? 'A guardar…' : logoUrl ? 'Substituir Foto' : 'Escolher Foto do Computador')}
            </button>
            <input ref={logoInput} type="file" accept={IMAGE_MIME_TYPES.join(',')} hidden disabled={companyBusy} onChange={handleLogoChange} />
            {logoUrl && <button type="button" className="btn-flat-secondary settings-remove-logo" disabled={companyBusy} onClick={handleRemoveLogo}>
              <Trash2 size={16} aria-hidden="true" />{t('Remover Foto')}
            </button>}
          </div>
          <p className="settings-muted">{t('PNG, JPG ou WebP, até 5 MB.')}</p>
          {logoError && <p className="settings-feedback" role="alert">{t(logoError)}</p>}
        </article>

        <article className="settings-card settings-field-wide settings-legal">
          <SettingsCardHeading icon={FileText} title={t('Documentos legais')} />
          <div className="settings-form-actions">
            <a href="/privacidade" className="btn-flat-secondary" onClick={openLegalPage}>{t('Política de Privacidade')}<ArrowUpRight size={15} aria-hidden="true" /></a>
            <a href="/termos" className="btn-flat-secondary" onClick={openLegalPage}>{t('Termos de Serviço')}<ArrowUpRight size={15} aria-hidden="true" /></a>
          </div>
        </article>
      </section>

      {canManageAccess && <section id="settings-panel-acessos" role="tabpanel" aria-labelledby="settings-tab-acessos"
        className="settings-content settings-content--wide" hidden={activeTab !== 'acessos'}>
        {activeTab === 'acessos' && <AccessSettings />}
      </section>}

      <section id="settings-panel-aparencia" role="tabpanel" aria-labelledby="settings-tab-aparencia"
        className="settings-content settings-layout" hidden={activeTab !== 'aparencia'}>
        <article className="settings-card">
          <SettingsCardHeading icon={Palette} title={t('Tema e cores')} />
          <div className="settings-appearance-group" role="group" aria-labelledby="settings-mode-label" aria-busy={savingThemeMode}>
            <h3 id="settings-mode-label">{t('Tema da interface')}</h3>
            <div className="settings-mode-options">
              {([{ id: 'light', label: 'Claro', icon: Sun }, { id: 'dark', label: 'Escuro', icon: Moon }] as const).map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-pressed={themeMode === id} disabled={savingThemeMode}
                  className="settings-mode-option" onClick={() => handleApplyMode(id)}>
                  <span className="settings-mode-preview" data-mode={id} aria-hidden="true">
                    <span /><span><i /><i style={{ backgroundColor: id === 'dark' ? theme.darkHex : theme.lightHex }} /><i /></span>
                  </span>
                  <span className="settings-mode-caption"><Icon size={16} aria-hidden="true" />{t(label)}
                    {themeMode === id && <Check size={16} className="settings-mode-check" aria-hidden="true" />}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="settings-appearance-group" role="group" aria-labelledby="settings-colors-label" aria-busy={savingThemeColor}>
            <h3 id="settings-colors-label">{t('Cor de destaque')}</h3>
            <div className="settings-color-options">
              {themeColors.map(color => <button key={color.id} type="button" className="settings-color-option"
                aria-pressed={themeColor === color.id} disabled={savingThemeColor} onClick={() => handleApplyColor(color.id)}>
                <span className="settings-color-swatch" style={{ backgroundColor: themeMode === 'dark' ? color.darkHex : color.lightHex }} aria-hidden="true" />
                <span>{t(color.name)}</span>{themeColor === color.id && <Check size={14} aria-hidden="true" />}
              </button>)}
            </div>
          </div>
          {themeError && <p role="alert" className="settings-feedback">{t(themeError)}</p>}
        </article>
        <article className="settings-card">
          <SettingsCardHeading icon={Languages} title={t('Idioma')} />
          <LanguageSelect />
        </article>
      </section>

      {canManageAccess && <section id="settings-panel-backups" role="tabpanel" aria-labelledby="settings-tab-backups"
        className="settings-content settings-layout" hidden={activeTab !== 'backups'}>
        {activeTab === 'backups' && <article className="settings-card">
          <SettingsCardHeading icon={DatabaseBackup} title={t('Backups automáticos')} />
          <CompanyBackupSettings key={company.id} companyId={company.id} />
        </article>}
      </section>}

      <section id="settings-panel-seguranca" role="tabpanel" aria-labelledby="settings-tab-seguranca"
        className="settings-content settings-layout" hidden={activeTab !== 'seguranca'}>
        <article className="settings-card">
          <SettingsCardHeading icon={KeyRound} title={t(passwordAccount?.fromGoogle ? 'Senha de acesso (opcional)' : 'Alterar senha')} />
          {!passwordAccount && !passwordError && <p className="settings-muted" role="status">{t('A verificar sua conta…')}</p>}

          {passwordAccount && <>
            <div className="settings-password-account">
              <Mail size={17} aria-hidden="true" />
              <div><small>{t('E-mail de acesso')}</small><strong>{passwordAccount.email}</strong></div>
            </div>
            {passwordAccount.fromGoogle && <p className="settings-muted">
              {t('Defina uma senha para entrar com este e-mail. Você também pode continuar a entrar com Google.')}
            </p>}
            <form className="settings-form" onSubmit={handleChangePassword} aria-busy={savingPassword || sendingPasswordCode}>
              <div className="settings-fields">
                {!passwordAccount.fromGoogle && <label className="flat-form-group settings-field-wide">{t('Senha Atual')}
                  <input type="password" autoComplete="current-password" required value={currentPassword}
                    onChange={event => setCurrentPassword(event.target.value)} />
                </label>}
                <label className="flat-form-group">{t('Nova Senha')}
                  <input type="password" autoComplete="new-password" required aria-describedby="settings-password-strength"
                    value={newPassword} onChange={event => setNewPassword(event.target.value)} />
                </label>
                <label className="flat-form-group">{t('Confirmar Nova Senha')}
                  <input type="password" autoComplete="new-password" required value={confirmPassword}
                    onChange={event => setConfirmPassword(event.target.value)} />
                </label>
              </div>
              <PasswordStrength id="settings-password-strength" password={newPassword} />
              {passwordVerification && <div className="settings-verification">
                <p role="status">{t(passwordVerification === 'code-sent'
                  ? 'Digite o código de verificação enviado para o seu e-mail.'
                  : 'Confirme seu e-mail para salvar a senha.')}</p>
                {passwordVerification === 'code-sent' && <label className="flat-form-group">{t('Código de verificação')}
                  <input type="text" inputMode="numeric" autoComplete="one-time-code" required value={passwordCode}
                    onChange={event => setPasswordCode(event.target.value)} />
                </label>}
                <button type="button" className="btn-flat-secondary" disabled={savingPassword || sendingPasswordCode} onClick={handleSendPasswordCode}>
                  {t(sendingPasswordCode ? 'A enviar código…' : passwordVerification === 'code-sent' ? 'Reenviar código' : 'Enviar código')}
                </button>
              </div>}
              <div className="settings-form-actions">
                <button type="submit" className="btn-flat-primary" disabled={savingPassword || sendingPasswordCode || passwordVerification === 'required'}>
                  <Lock size={16} aria-hidden="true" />
                  {t(savingPassword ? 'Alterando senha...' : passwordAccount.fromGoogle ? 'Salvar senha' : 'Atualizar Minha Senha')}
                </button>
              </div>
            </form>
          </>}
          {passwordError && <p role="alert" className="settings-feedback">{t(passwordError)}</p>}
        </article>
        <div className="settings-aside">
          {activeTab === 'seguranca' && <GoogleConnection />}
          <article className="settings-card settings-danger-card">
            <SettingsCardHeading icon={Trash2} title={t('Excluir Conta da Empresa')}
              description={t('Exclui permanentemente os dados desta empresa e remove o acesso dos seus membros.')} />
            <div className="settings-form-actions">
              <button type="button" className="btn-flat-danger" onClick={() => {
                setDeleteConfirmText('');
                setDeleteError('');
                deleteDialog.current?.showModal();
                deleteDialog.current?.querySelector('input')?.focus();
              }}>
                <Trash2 size={16} aria-hidden="true" />{t('Excluir Conta')}
              </button>
            </div>
          </article>
        </div>
      </section>

      <dialog ref={deleteDialog} className="settings-delete-dialog" aria-labelledby="delete-company-title" aria-busy={deletingCompany}
        onCancel={event => { if (deletingCompany) event.preventDefault(); }}>
        <form onSubmit={event => { event.preventDefault(); void handleDeleteAccount(); }}>
          <div className="settings-delete-body">
            <SettingsCardHeading icon={AlertTriangle} id="delete-company-title" title={t('Tem certeza que deseja excluir?')} />
            <p>{t('Essa ação não pode ser desfeita. Para confirmar a exclusão da conta de {company}, digite EXCLUIR.', { company: company.name })}</p>
            <p>{t('Seu login também será excluído se você não tiver vínculo com outra empresa.')}</p>
            <label className="flat-form-group">{t('Digite EXCLUIR')}
              <input required type="text" disabled={deletingCompany} autoComplete="off" value={deleteConfirmText}
                onChange={event => setDeleteConfirmText(event.target.value)} />
            </label>
            {deleteError && <p role="alert" className="settings-feedback">{t(deleteError)}</p>}
          </div>
          <div className="settings-delete-actions">
            <button type="button" className="btn-flat-secondary" disabled={deletingCompany} onClick={() => deleteDialog.current?.close()}>{t('Cancelar')}</button>
            <button type="submit" className="btn-flat-danger" disabled={deletingCompany || deleteConfirmText.trim().toUpperCase() !== 'EXCLUIR'}>
              {t(deletingCompany ? 'A excluir empresa…' : 'Confirmar Exclusão')}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
