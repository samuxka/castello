import { useId, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Briefcase, Camera, KeyRound, Save, Trash2, UserRound, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import { localDateKey } from '../lib/localeFormat';
import { toSafeExternalUrl } from '../lib/urlSafety';
import type { EmployeeProfile } from '../types';
import { JobTitleAutocompleteSelect } from './JobTitleAutocompleteSelect';
import './employeeEditor.css';

type EmployeeDraft = Omit<EmployeeProfile, 'id'> & { id?: string };

export function EmployeeEditor({ employee, existingJobs, onSave, onClose, showCompensation = true, canEditEmail = true, showStatus = true }: {
  employee?: EmployeeProfile;
  existingJobs: string[];
  onSave: (draft: EmployeeDraft) => Promise<void>;
  onClose: () => void;
  showCompensation?: boolean;
  canEditEmail?: boolean;
  showStatus?: boolean;
}) {
  const { t } = useLanguage();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const operation = useRef(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState(() => ({
    fullName: employee?.full_name ?? '',
    email: employee?.email ?? '',
    pin: employee ? employee.access_code ?? '' : String(Math.floor(100000 + Math.random() * 900000)),
    job: employee?.job_title ?? 'Técnico de Obra',
    phone: employee?.phone ?? '',
    rate: String(employee?.hourly_rate ?? '18.50'),
    target: String(employee?.monthly_target_hours ?? 176),
    admission: employee ? employee.admission_date ?? '' : localDateKey(new Date()),
    active: employee?.is_active ?? true,
    photo: employee?.avatar_url ?? '',
  }));
  const avatar = toSafeExternalUrl(form.photo);
  const busy = saving || uploading;

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) {
      element.showModal();
      nameInput.current?.focus({ preventScroll: true });
    }
  }, []);

  function update<K extends keyof typeof form>(field: K, value: (typeof form)[K]) {
    setForm(previous => ({ ...previous, [field]: value }));
  }

  async function changePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || operation.current) return;
    operation.current = true;
    setUploading(true);
    setError('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error(t('Erro ao ler ficheiro de imagem.')));
        reader.readAsDataURL(file);
      });
      update('photo', await uploadImageToCloudinary(base64, 'castello_profiles'));
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? t(cause.message) : t('Não foi possível carregar a foto.'));
    } finally {
      operation.current = false;
      setUploading(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operation.current) return;
    if (form.fullName.trim().length < 2) {
      setError(t('Introduza um nome com pelo menos dois caracteres.'));
      nameInput.current?.focus();
      return;
    }
    operation.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave({
        id: employee?.id,
        full_name: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        access_code: form.pin.trim(),
        role: employee?.role ?? 'funcionario',
        job_title: form.job.trim(),
        phone: form.phone.trim() || null,
        hourly_rate: Number(form.rate),
        monthly_target_hours: Number(form.target),
        admission_date: form.admission || null,
        is_active: form.active,
        avatar_url: form.photo || null,
      });
      dialog.current?.close();
    } catch (cause) {
      setError(cause instanceof Error && cause.message ? t(cause.message) : t('Não foi possível gravar o funcionário.'));
    } finally {
      operation.current = false;
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialog} className="employee-editor" aria-labelledby={id + '-title'} onClose={onClose}
      onCancel={event => { if (operation.current) event.preventDefault(); }}>
      <header className="employee-editor-header">
        <span className="employee-editor-header-icon"><UserRound size={23} aria-hidden="true" /></span>
        <h2 id={id + '-title'}>{t(employee ? 'Editar funcionário' : 'Novo Funcionário')}</h2>
        <button type="button" className="btn-flat-secondary employee-editor-close" aria-label={t('Fechar')}
          disabled={busy} onClick={() => dialog.current?.close()}><X size={18} aria-hidden="true" /></button>
      </header>
      <form onSubmit={submit} aria-busy={busy}>
        <div className="employee-editor-body">
          <div className="employee-editor-photo">
            <span className="employee-editor-avatar" aria-hidden="true">
              {avatar ? <img src={avatar} alt="" /> : form.fullName.trim()[0]?.toUpperCase() || <UserRound size={25} />}
            </span>
            <div className="employee-editor-photo-actions">
              <button type="button" className="btn-flat-secondary" disabled={busy} onClick={() => photoInput.current?.click()}>
                <Camera size={16} aria-hidden="true" />
                {t(uploading ? 'A enviar...' : avatar ? 'Substituir Foto' : 'Adicionar foto')}
              </button>
              <input ref={photoInput} type="file" accept="image/*" hidden onChange={changePhoto} />
              {avatar && <button type="button" className="btn-flat-secondary employee-editor-remove" disabled={busy}
                onClick={() => update('photo', '')}><Trash2 size={15} aria-hidden="true" />{t('Remover')}</button>}
            </div>
          </div>
          <fieldset className="employee-editor-group" disabled={saving}>
            <legend><UserRound size={16} aria-hidden="true" />{t('Identificação')}</legend>
            <div className="employee-editor-fields">
              <div className="flat-form-group employee-editor-wide">
                <label htmlFor={id + '-name'}>{t('Nome Completo *')}</label>
                <input ref={nameInput} id={id + '-name'} required minLength={2} autoComplete="name" value={form.fullName}
                  onChange={event => update('fullName', event.target.value)} />
              </div>
              <div className="flat-form-group">
                <label htmlFor={id + '-job'}>{t('Cargo')}</label>
                <JobTitleAutocompleteSelect inputId={id + '-job'} value={form.job} onChange={value => update('job', value)}
                  existingJobs={existingJobs} placeholder={t('Digite o cargo...')} />
              </div>
              <div className="flat-form-group">
                <label htmlFor={id + '-phone'}>{t('Telefone')}</label>
                <input id={id + '-phone'} type="tel" autoComplete="tel" value={form.phone} placeholder="+351"
                  onChange={event => update('phone', event.target.value)} />
              </div>
            </div>
          </fieldset>
          <fieldset className="employee-editor-group" disabled={saving}>
            <legend><KeyRound size={16} aria-hidden="true" />{t('Acesso à app')}</legend>
            <div className="employee-editor-fields">
              <div className="flat-form-group">
                <label htmlFor={id + '-email'}>{t('E-mail (Login App) *')}</label>
                <input id={id + '-email'} type="email" required autoComplete="email" value={form.email} readOnly={!canEditEmail}
                  onChange={event => update('email', event.target.value)} />
              </div>
              {(!employee || employee.access_code) && <div className="flat-form-group">
                <label htmlFor={id + '-pin'}>{t(employee ? 'PIN / Código de Acesso (Bloqueado)' : 'PIN / Código de Acesso *')}</label>
                <input id={id + '-pin'} type={employee ? 'password' : 'text'} autoComplete="off" inputMode="numeric"
                  required={!employee} readOnly={Boolean(employee)} value={form.pin}
                  onChange={event => update('pin', event.target.value)} />
              </div>}
            </div>
          </fieldset>
          <fieldset className="employee-editor-group" disabled={saving}>
            <legend><Briefcase size={16} aria-hidden="true" />{t('Condições de trabalho')}</legend>
            <div className="employee-editor-fields">
              <div className="flat-form-group">
                <label htmlFor={id + '-date'}>{t('Data de Admissão')}</label>
                <input id={id + '-date'} type="date" required={!employee} value={form.admission}
                  onChange={event => update('admission', event.target.value)} />
              </div>
              {showStatus && <div className="flat-form-group">
                <label htmlFor={id + '-status'}>{t('Estado')}</label>
                <select id={id + '-status'} value={form.active ? 'active' : 'inactive'}
                  onChange={event => update('active', event.target.value === 'active')}>
                  <option value="active">{t('Ativo')}</option><option value="inactive">{t('Inativo')}</option>
                </select>
              </div>}
              {showCompensation && <div className="flat-form-group">
                <label htmlFor={id + '-rate'}>{t('Taxa Horária (€ / hora)')}</label>
                <input id={id + '-rate'} type="number" step="0.01" min={0} required value={form.rate}
                  onChange={event => update('rate', event.target.value)} />
              </div>}
              {showCompensation && <div className="flat-form-group">
                <label htmlFor={id + '-target'}>{t('Meta Mensal (horas)')}</label>
                <input id={id + '-target'} type="number" min={0} required value={form.target}
                  onChange={event => update('target', event.target.value)} />
              </div>}
            </div>
          </fieldset>
        </div>
        <footer className="employee-editor-footer">
          {error && <p className="employee-editor-error" role="alert">{error}</p>}
          <div className="employee-editor-footer-actions">
            <button type="button" className="btn-flat-secondary" disabled={busy} onClick={() => dialog.current?.close()}>{t('Cancelar')}</button>
            <button type="submit" className="btn-flat-primary" disabled={busy}>
              <Save size={16} aria-hidden="true" />{t(saving ? 'Gravando Alterações...' : employee ? 'Salvar Alterações' : 'Criar funcionário')}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
