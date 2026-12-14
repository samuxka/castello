import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { client, rpc } from '../lib/access';

type Notification = { id: string; title: string; content: string; created_at: string; review_task_id: string | null };
type Props = {
  companyId: string;
  profileId?: string;
  revision: string;
  unread: number;
  target?: { page: number; id?: string } | null;
  onRead: () => void;
  onOpenTask?: (taskId: string) => Promise<void>;
};

export function NotificationsPage({ companyId, profileId, revision, unread, target, onRead, onOpenTask }: Props) {
  const { t, language } = useLanguage();
  const pageSize = target ? 100 : 20;
  const [page, setPage] = useState(target?.page ?? 0);
  const [rows, setRows] = useState<Notification[] | null>(null);
  const [reads, setReads] = useState<string[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');
  const loading = rows === null;

  useEffect(() => {
    if (target?.id && page === target.page && rows) {
      document.getElementById('notification-' + target.id)?.scrollIntoView?.({ block: 'center' });
    }
  }, [target, page, rows]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const start = page * pageSize;
        const { data, error } = await client().from('company_notifications')
          .select('id,title,content,created_at,review_task_id')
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
  }, [companyId, profileId, page, pageSize, revision]);

  async function markAsRead(id?: string) {
    setSaving(id ?? 'all');
    setError('');
    try {
      if (id) {
        await rpc('mark_notification_read', { p_id: id });
        setReads(previous => [...previous, id]);
      } else {
        await rpc('mark_all_notifications_read');
        setReads(rows?.map(row => row.id) ?? []);
      }
      onRead();
    } catch {
      setError(id ? 'Não foi possível marcar a notificação como lida.' : 'Não foi possível marcar todas as notificações como lidas.');
    } finally {
      setSaving(null);
    }
  }

  async function openTask(row: Notification) {
    if (!row.review_task_id || !onOpenTask) return;
    setSaving(row.id);
    setError('');
    try {
      await onOpenTask(row.review_task_id);
    } catch {
      setError('Não foi possível abrir a tarefa.');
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
    {profileId && <div className="access-toolbar">
      <button type="button" className="btn-flat-secondary"
        disabled={loading || saving !== null || (unread === 0 && !rows?.some(row => !reads.includes(row.id)))}
        onClick={() => void markAsRead()}>{t('Marcar tudo como lido')}</button>
    </div>}
    {error && <p role="alert">{t(error)}</p>}
    {loading && <p role="status">{t('A carregar notificações…')}</p>}
    {!loading && !rows.length && !error && <p>{t('Nenhuma notificação encontrada.')}</p>}
    {rows?.slice(0, pageSize).map(row => <article className="account-notification" key={row.id} id={'notification-' + row.id}>
      <header>
        <h2>{row.review_task_id ? t(row.title) : row.title}</h2>
        {row.created_at && <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString(language)}</time>}
      </header>
      <p>{row.content}</p>
      {((row.review_task_id && onOpenTask) || profileId) && <div className="account-notification-actions">
        {row.review_task_id && onOpenTask && <button type="button" className="btn-flat-secondary" disabled={saving !== null}
          onClick={() => void openTask(row)}>{t('Ver tarefa')}</button>}
        {profileId && (reads.includes(row.id) ? <span>{t('Lida')}</span> :
          <button type="button" className="btn-flat-secondary" disabled={saving !== null}
            onClick={() => void markAsRead(row.id)}>{t('Marcar como lida')}</button>)}
      </div>}
    </article>)}
    {(page > 0 || (rows?.length ?? 0) > pageSize) && <div className="access-toolbar">
      <button type="button" className="btn-flat-secondary" disabled={page === 0 || loading || saving !== null}
        onClick={() => navigate(page - 1)}>{t('Anterior')}</button>
      <button type="button" className="btn-flat-secondary" disabled={(rows?.length ?? 0) <= pageSize || saving !== null}
        onClick={() => navigate(page + 1)}>{t('Seguinte')}</button>
    </div>}
  </section>;
}
