import { supabase, decodeTaskMobileRow } from './supabase';
import { SiteTask } from '../types';

export async function fetchSiteTasks(siteId: string): Promise<SiteTask[]> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('site_tasks')
        .select('*')
        .eq('site_id', siteId)
        .order('created_at', { ascending: false });
      if (!error && data) {
        return (data as any[]).map(decodeTaskMobileRow) as SiteTask[];
      }
    } catch (e) {
      console.warn('Erro ao carregar tarefas da obra:', e);
    }
  }
  return [];
}

export { completeTaskByWorker } from './supabase';

