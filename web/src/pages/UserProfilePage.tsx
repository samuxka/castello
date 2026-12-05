import { useLanguage } from '../context/LanguageContext';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Camera, Mail, Save, UserRound } from 'lucide-react';
import type { usePanelIdentity } from '../components/AdminTopbar';
import { client, rpc, type Member } from '../lib/access';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import { IMAGE_MIME_TYPES, validateUploadFile } from '../lib/urlSafety';
import './userProfile.css';

const avatarMaxMb = 5;

async function toDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Não foi possível ler a foto.'));
    reader.readAsDataURL(file);
  });
}

export function UserProfilePage({ identity, member, onBack }: {
  identity: ReturnType<typeof usePanelIdentity>;
  member?: Member | null;
  onBack: () => void;
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(identity.fullName);
  const [phone, setPhone] = useState(identity.phone);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>();
  const [removed, setRemoved] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const edited = useRef({ name: false, phone: false });

  useEffect(() => {
    if (!edited.current.name) setName(identity.fullName);
    if (!edited.current.phone) setPhone(identity.phone);
  }, [identity.fullName, identity.phone]);

  useEffect(() => {
    if (!file) { setPreview(undefined); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    if (!cleanName) { setNotice({ text: 'Informe o seu nome.', error: true }); return; }
    setSaving(true);
    setNotice(undefined);
    try {
      const avatar = file ? await uploadImageToCloudinary(await toDataUrl(file), 'castello_personal_avatar')
        : removed ? '' : undefined;
      if (member?.active) {
        await rpc('save_personal_details', { p_name: cleanName, p_phone: cleanPhone });
        identity.onSaved(cleanName, cleanPhone);
      }
      if (!member?.active || avatar !== undefined) {
        const data = member?.active ? {} : { full_name: cleanName, castello_profile_phone: cleanPhone };
        const { error } = await client().auth.updateUser({ data: {
          ...data, ...(avatar === undefined ? {} : { castello_profile_avatar: avatar }),
        } });
        if (error) throw error;
      }
      identity.onSaved(cleanName, cleanPhone, avatar);
      setName(cleanName);
      setPhone(cleanPhone);
      setFile(null);
      setRemoved(false);
      setNotice({ text: 'Perfil atualizado.' });
    } catch (error) {
      setNotice({ text: (error as Error).message, error: true });
    } finally { setSaving(false); }
  }

  const photo = preview || (removed ? null : identity.avatar);
  return <section className="user-profile" aria-label={t("Meu perfil")}>
    <button type="button" className="btn-flat-secondary user-profile-back" onClick={onBack} disabled={saving}>
      <ArrowLeft size={16} aria-hidden="true" /> {t("Voltar")}
    </button>
    <form className="content-panel user-profile-card" onSubmit={save}>
      <div className="user-profile-photo-row">
        <div className="user-profile-avatar">
          {photo && photo !== failedPhoto ? <img src={photo} alt={t("Sua foto de perfil")} referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)} />
            : <UserRound size={32} aria-hidden="true" />}
        </div>
        <div>
          <h2>{t("Foto de perfil")}</h2>
          <p>JPG, PNG ou WebP de até {avatarMaxMb} MB.</p>
          <div className="user-profile-actions">
            <label className="btn-flat-secondary user-profile-upload">
              <Camera size={15} aria-hidden="true" /> {photo ? t("Alterar foto") : t("Adicionar foto")}
              <input type="file" accept={IMAGE_MIME_TYPES.join(',')} disabled={saving} onChange={event => {
                const chosen = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                if (!chosen) return;
                const validation = validateUploadFile(chosen, { maxSizeMb: avatarMaxMb, allowedMimeTypes: IMAGE_MIME_TYPES });
                if (!validation.valid) { setNotice({ text: validation.error, error: true }); return; }
                setFile(chosen);
                setRemoved(false);
                setNotice(undefined);
              }} />
            </label>
            {photo && <button type="button" className="btn-flat-secondary" disabled={saving} onClick={() => {
              setFile(null);
              setRemoved(true);
            }}>{t("Remover foto")}</button>}
          </div>
        </div>
      </div>
      <div className="user-profile-fields">
        <label>{t("Nome completo")}<input name="name" autoComplete="name" required maxLength={200} disabled={saving}
          value={name} onChange={event => { edited.current.name = true; setName(event.target.value); }} /></label>
        <label>{t("Telefone")}<input name="phone" type="tel" autoComplete="tel" maxLength={35} disabled={saving}
          value={phone} onChange={event => { edited.current.phone = true; setPhone(event.target.value); }} /></label>
        <label>{t("E-mail de acesso")}<span className="user-profile-email"><Mail size={15} aria-hidden="true" />
          <input type="email" autoComplete="email" value={identity.email} readOnly /></span></label>
      </div>
      <div className="user-profile-save">
        {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'user-profile-error' : 'user-profile-success'}>{notice.text}</p>}
        <button type="submit" className="btn-flat-primary" disabled={saving}><Save size={16} aria-hidden="true" />
          {saving ? t("Salvando…") : t("Salvar alterações")}</button>
      </div>
    </form>
  </section>;
}
