import { useEffect, useState, type FormEvent } from 'react';
import { Download, RefreshCw, Save } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';

const frequencies = {
  disabled: 'Desativado',
  daily: 'Diariamente',
  weekly: 'Semanalmente',
  fortnightly: 'Quinzenalmente (a cada 15 dias)',
  monthly: 'Mensalmente',
  quarterly: 'Trimestralmente',
  semiannual: 'Semestralmente',
  annual: 'Anualmente',
} as const;

type Frequency = keyof typeof frequencies;
type BackupSettings = {
  frequency: Frequency;
  next_run_at: string | null;
  failed_at: string | null;
};
type Snapshot = { created_at: string };

function downloadFile(file: Blob, createdAt: string, extension: 'sql' | 'zip') {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = `castello-backup-${new Date(createdAt).toISOString().replace(/:/g, '-')}.${extension}`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CompanyBackupSettings({ companyId }: { companyId: string }) {
  const { language, t } = useLanguage();
  const [settings, setSettings] = useState<BackupSettings | null>(null);
  const [frequency, setFrequency] = useState<Frequency>('disabled');
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [makingBackup, setMakingBackup] = useState(false);
  const [manualResult, setManualResult] = useState<number | null>(null);
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      setSaved(false);
      try {
        if (!supabase) throw new Error();
        const [config, history] = await Promise.all([
          supabase.from('company_backup_settings').select('frequency,next_run_at,failed_at').eq('company_id', companyId).maybeSingle(),
          supabase.from('company_backup_snapshots').select('created_at').eq('company_id', companyId).order('created_at', { ascending: false }),
        ]);
        if (config.error || history.error) throw new Error();
        if (!active) return;
        const current: BackupSettings = config.data ?? { frequency: 'disabled', next_run_at: null, failed_at: null };
        setSettings(current);
        setFrequency(current.frequency);
        setSnapshots(history.data);
      } catch {
        if (active) setError('Não foi possível carregar os backups.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [companyId, reload]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || saving || !settings || settings.frequency === frequency || !supabase) return;
    setSaving(true);
    setSaved(false);
    setError('');
    try {
      const result = await supabase.from('company_backup_settings')
        .upsert({ company_id: companyId, frequency }, { onConflict: 'company_id' })
        .select('frequency,next_run_at,failed_at').single();
      if (result.error) throw result.error;
      setSettings(result.data);
      setSaved(true);
    } catch {
      setError('Não foi possível guardar a frequência dos backups.');
    } finally {
      setSaving(false);
    }
  }

  async function backupNow() {
    if (!supabase || makingBackup) return;
    setMakingBackup(true);
    setError('');
    setManualResult(null);
    try {
      const { makeCompanyBackup } = await import('../lib/companyBackup');
      const { file, createdAt, unavailable } = await makeCompanyBackup(supabase, companyId);
      downloadFile(file, createdAt, 'zip');
      setManualResult(unavailable);
    } catch {
      setError('Não foi possível gerar o backup.');
    } finally {
      setMakingBackup(false);
    }
  }

  async function download(createdAt: string) {
    if (!supabase || downloading) return;
    setDownloading(createdAt);
    setError('');
    try {
      const result = await supabase.from('company_backup_snapshots').select('data')
        .eq('company_id', companyId).eq('created_at', createdAt).single();
      if (result.error) throw result.error;
      const { companyBackupSql } = await import('../lib/companyBackupSql');
      const file = new Blob([companyBackupSql(result.data.data, companyId)], { type: 'application/sql;charset=utf-8' });
      downloadFile(file, createdAt, 'sql');
    } catch {
      setError('Não foi possível descarregar o backup.');
    } finally {
      setDownloading(null);
    }
  }

  return <>
    <p className="settings-muted">{t('O backup manual descarrega um ZIP com os dados em SQL e os ficheiros organizados por categoria.')}</p>
    <p className="settings-muted">{t('Senhas, PINs, tokens e chaves ficam fora das cópias.')}</p>
    <div>
      <button type="button" className="btn-flat-primary" disabled={makingBackup || !supabase}
        aria-busy={makingBackup} onClick={() => void backupNow()}>
        <Download size={16} aria-hidden="true" />
        {t(makingBackup ? 'A preparar o backup…' : 'Fazer backup agora')}
      </button>
    </div>
    {manualResult !== null && <p role="status">{manualResult
      ? t('Backup descarregado. Ficheiros indisponíveis: {count}. Consulte ficheiros.csv.', { count: manualResult })
      : t('Backup descarregado.')}</p>}
    <form className="settings-form" onSubmit={save} aria-busy={loading || saving}>
      <label className="flat-form-group">
        {t('Frequência do backup')}
        <select value={frequency} disabled={loading || saving || !settings} onChange={event => {
          const value = event.currentTarget.value;
          if (Object.prototype.hasOwnProperty.call(frequencies, value)) setFrequency(value as Frequency);
          setSaved(false);
        }}>
          {Object.entries(frequencies).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
        </select>
      </label>
      {settings?.next_run_at && <p className="settings-muted">
        {settings.failed_at ? t('A última tentativa falhou. O sistema vai tentar novamente.') :
          t('Próximo backup previsto para {date}', { date: date.format(new Date(settings.next_run_at)) })}
      </p>}
      <div className="settings-form-actions">
        <button type="button" className="btn-flat-secondary" disabled={loading || saving} onClick={() => setReload(value => value + 1)}>
          <RefreshCw size={16} aria-hidden="true" />{t('Atualizar lista de backups')}
        </button>
        <button type="submit" className="btn-flat-primary" disabled={loading || saving || !settings || settings.frequency === frequency}>
          <Save size={16} aria-hidden="true" />{t('Guardar frequência')}
        </button>
      </div>
    </form>
    {saved && <p role="status">{t('Frequência guardada.')}</p>}
    {error && <p role="alert">{t(error)}</p>}
    <h3>{t('Backups disponíveis')}</h3>
    <p className="settings-muted">{t('Pode descarregar as últimas três cópias em SQL.')}</p>
    {!loading && settings && !snapshots.length && <p className="settings-muted">{t('Ainda não há backups disponíveis.')}</p>}
    {snapshots.map(snapshot => <button key={snapshot.created_at} type="button"
      className="btn-flat-secondary" disabled={downloading !== null}
      onClick={() => void download(snapshot.created_at)}>
      <Download size={16} aria-hidden="true" />
      {t('Descarregar backup de {date}', { date: date.format(new Date(snapshot.created_at)) })}
    </button>)}
  </>;
}
