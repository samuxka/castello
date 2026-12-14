import { useCallback, useEffect, useState } from 'react';
import { rpc } from './access';

type NotificationSummary = { unread: number; pendingTasks: number; latest: string | null };
const emptySummary: NotificationSummary = { unread: 0, pendingTasks: 0, latest: null };

export function usePanelNotifications(companyId?: string, profileId?: string) {
  const scope = companyId && profileId ? companyId + ':' + profileId : null;
  const [snapshot, setSnapshot] = useState<{ scope: string; summary: NotificationSummary }>();
  const [request, setRequest] = useState(0);
  const refresh = useCallback(() => setRequest(value => value + 1), []);

  useEffect(() => {
    if (!scope) return;
    let active = true;
    let loading = false;

    async function load() {
      if (!scope || loading || document.visibilityState === 'hidden') return;
      loading = true;
      try {
        const summary = await rpc<NotificationSummary>('panel_notification_summary');
        if (active) setSnapshot({ scope, summary });
      } catch {
        // Keep the last count and retry on the next interval or when the tab regains focus.
      } finally {
        loading = false;
      }
    }

    void load();
    const timer = window.setInterval(load, 20_000);
    window.addEventListener('focus', load);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', load);
    };
  }, [scope, request]);

  const summary = snapshot?.scope === scope ? snapshot.summary : emptySummary;
  const revision = [summary.latest, summary.unread, summary.pendingTasks].join(':');
  return { ...summary, revision, refresh };
}
