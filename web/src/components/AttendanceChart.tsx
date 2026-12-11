import { useMemo } from 'react';
import { UserCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { localDateKey } from '../lib/localeFormat';
import type { EmployeeProfile, TimeEntry } from '../types';

export function AttendanceChart({ employees, entries }: { employees: EmployeeProfile[]; entries: TimeEntry[] }) {
  const { t, language } = useLanguage();
  const active = useMemo(() => new Set(employees.filter(person => person.is_active !== false).map(person => person.id)), [employees]);
  const today = new Date();
  const dates = Array.from({ length: 7 }, (_, index) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + index));
  const presentByDay = new Map(dates.map(date => [localDateKey(date), new Set<string>()]));
  for (const entry of entries) {
    if (entry.entry_type !== 'entrada' || entry.status === 'rejeitado' || !active.has(entry.employee_id)) continue;
    const date = new Date(entry.recorded_at);
    const dateKey = entry.work_date || (Number.isNaN(date.getTime()) ? '' : localDateKey(date));
    presentByDay.get(dateKey)?.add(entry.employee_id);
  }

  return (
    <section className="content-panel dashboard-card dashboard-attendance">
      <div className="dashboard-card-heading">
        <h2><UserCheck size={18} aria-hidden="true" />{t('Assiduidade')}</h2>
        <span>{t('Últimos 7 dias')}</span>
      </div>
      <p>{t('Percentagem de funcionários ativos com picagem de entrada')}</p>
      <div className="dashboard-attendance-chart">
        <div className="dashboard-attendance-axis" aria-hidden="true"><span>100%</span><span>50%</span><span>0%</span></div>
        <ul className="dashboard-attendance-bars">
          {dates.map(date => {
            const key = localDateKey(date);
            const count = presentByDay.get(key)?.size ?? 0;
            const rate = active.size ? Math.round(count / active.size * 100) : 0;
            return <li key={key} title={`${date.toLocaleDateString(language)} · ${count}/${active.size} · ${rate}%`}>
              <div className="dashboard-attendance-track">
                <span className="dashboard-attendance-bar" style={{ height: rate + '%' }} aria-hidden="true" />
              </div>
              <span className="dashboard-attendance-value">{rate}%</span>
              <time dateTime={key}>{date.toLocaleDateString(language, { weekday: 'short' }).replace('.', '')}</time>
            </li>;
          })}
        </ul>
      </div>
    </section>
  );
}
