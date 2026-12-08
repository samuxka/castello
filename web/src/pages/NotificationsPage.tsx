import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { client, rpc } from '../lib/access';

const pageSize = 20;
type Notification = { id: string; title: string; content: string; created_at: string };

export function NotificationsPage({ companyId, profileId }: { companyId: string; profileId?: string }) {
  const { t, language } = useLanguage();
  const [page, setPage] = useState(0);
  const [rows, setRows] = useState<Notification[] | null>(null);
  const [reads, setReads] = useState<string[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const loading = rows === null;

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const start = page * pageSize;
        const { data, error } = await client().from('company_notifications')
          .select('id,title,content,created_at')
          .eq('company_id', companyId)
          .not('id', 'like', 'settings_%')
          .not('title', 'like', '__CASTELLO%')
          .order('created_at', { ascending: false }).order('id')
          .range(start, start + pageSize);
        if (error) throw error;
        let readIds: string[] = [];
        if (profileId && data?.length) {
          const result = await client().from('notification_reads').select('notification_id')
            .eq('profile_id', profileId).in('notification_id', data.map(row => row.id));
          if (result.error) throw result.error;
          readIds = result.data.map(row => row.notification_id);
        }
        if (!active) return;
        setReads(readIds);
        setRows(data ?? []);
      } catch {
        if (!active) return;
        setError('Não foi possível carregar as notificações.');
        setRows([]);
      }
    }
    void load();
    return () => { active = false; };
  }, [companyId, profileId, page]);

  async function markAsRead(id: string) {
    setSaving(id);
    setError('');
    try {
      await rpc('mark_notification_read', { p_id: id });
      setReads(previous => [...previous, id]);
    } catch {
      setError('Não foi possível marcar a notificação como lida.');
    } finally {
      setSaving(null);
    }
  }

  function navigate(next: number) {
    setError('');
    setRows(null);
    setPage(next);
  }

  return <section className="content-panel access-panel" aria-label={t('Notificações')} aria-busy={loading}>
    {error && <p role="alert">{t(error)}</p>}
    {loading && <p role="status">{t('A carregar notificações…')}</p>}
    {!loading && !rows.length && !error && <p>{t('Nenhuma notificação encontrada.')}</p>}
    {rows?.slice(0, pageSize).map(row => <article className="account-notification" key={row.id}>
      <header>
        <h2>{row.title}</h2>
        {row.created_at && <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString(language)}</time>}
      </header>
      <p>{row.content}</p>
      {profileId && (reads.includes(row.id) ? <span>{t('Lida')}</span> :
        <button type="button" className="btn-flat-secondary" disabled={saving !== null}
          onClick={() => void markAsRead(row.id)}>{t('Marcar como lida')}</button>)}
    </article>)}
    {(page > 0 || (rows?.length ?? 0) > pageSize) && <div className="access-toolbar">
      <button type="button" className="btn-flat-secondary" disabled={page === 0 || loading || saving !== null}
        onClick={() => navigate(page - 1)}>{t('Anterior')}</button>
      <button type="button" className="btn-flat-secondary" disabled={(rows?.length ?? 0) <= pageSize || saving !== null}
        onClick={() => navigate(page + 1)}>{t('Seguinte')}</button>
    </div>}
  </section>;
}
