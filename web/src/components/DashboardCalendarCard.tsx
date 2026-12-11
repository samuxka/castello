import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { localDateKey, weekdayLabels } from '../lib/localeFormat';
import { getCalendarEvents } from '../lib/supabase';
import type { CalendarEvent } from '../types';

export function DashboardCalendarCard({ companyId, onOpenCalendar }: {
  companyId: string;
  onOpenCalendar: (eventId?: string) => void;
}) {
  const { t, language } = useLanguage();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [month, setMonth] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void getCalendarEvents(companyId).then(result => {
      if (active) { setEvents(result); setLoadState('ready'); }
    }).catch(() => { if (active) setLoadState('error'); });
    return () => { active = false; };
  }, [companyId]);

  const today = localDateKey(new Date());
  const upcoming = useMemo(() => {
    const now = new Date();
    const time = now.toTimeString().slice(0, 5);
    return events.filter(event => !event.is_completed && event.status !== 'concluido' && event.status !== 'cancelado'
      && (event.event_date > today || event.event_date === today
        && (event.all_day || !event.start_time || event.start_time.slice(0, 5) >= time)))
      .sort((a, b) => a.event_date.localeCompare(b.event_date) || (a.start_time || '').localeCompare(b.start_time || ''))[0];
  }, [events, today]);

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstDay = new Date(year, monthIndex, 1);
  const blanks = (firstDay.getDay() + 6) % 7;
  const dayCount = new Date(year, monthIndex + 1, 0).getDate();
  const visibleEvents = events.filter(event => event.status !== 'cancelado');
  const days = Array.from({ length: dayCount }, (_, index) => {
    const day = index + 1;
    const date = localDateKey(new Date(year, monthIndex, day));
    return { day, date, events: visibleEvents.filter(event => date >= event.event_date && date <= (event.end_date || event.event_date)) };
  });
  const selected = days.find(day => day.date === selectedDay);
  const formatEventDate = (event: CalendarEvent) => new Date(event.event_date + 'T12:00:00')
    .toLocaleDateString(language, { day: 'numeric', month: 'short' });
  function changeMonth(offset: number) {
    setMonth(new Date(year, monthIndex + offset, 1));
    setSelectedDay(null);
  }

  return (
    <section className="content-panel dashboard-card dashboard-calendar">
      <div className="dashboard-card-heading">
        <h2><CalendarDays size={18} aria-hidden="true" />{t('Calendário')}</h2>
        <button type="button" className="dashboard-icon-button" onClick={() => onOpenCalendar()}
          aria-label={t('Abrir calendário')} title={t('Abrir calendário')}><ArrowUpRight size={17} /></button>
      </div>
      <div className="dashboard-next-event">
        <span>{t('Próximo evento')}</span>
        {upcoming ? <button type="button" onClick={() => onOpenCalendar(upcoming.id)}>
          <strong>{upcoming.title}</strong>
          <small>{formatEventDate(upcoming)}{!upcoming.all_day && upcoming.start_time ? ' · ' + upcoming.start_time.slice(0, 5) : ''}</small>
        </button> : <strong>{t(loadState === 'loading' ? 'A carregar…' : loadState === 'error'
          ? 'Não foi possível carregar os eventos.' : 'Nenhum evento próximo.')}</strong>}
      </div>
      <div className="dashboard-calendar-heading">
        <button type="button" className="dashboard-icon-button" onClick={() => changeMonth(-1)}
          aria-label={t('Mês anterior')}><ChevronLeft size={17} /></button>
        <strong aria-live="polite">{month.toLocaleDateString(language, { month: 'long', year: 'numeric' })}</strong>
        <button type="button" className="dashboard-icon-button" onClick={() => changeMonth(1)}
          aria-label={t('Próximo mês')}><ChevronRight size={17} /></button>
      </div>
      <div className="dashboard-calendar-grid">
        {weekdayLabels(language).map((label, index) => <span className="dashboard-calendar-weekday" key={index}>{label}</span>)}
        {Array.from({ length: blanks }, (_, index) => <span key={'blank-' + index} aria-hidden="true" />)}
        {days.map(day => <button type="button" key={day.date} aria-current={day.date === today ? 'date' : undefined}
          aria-pressed={day.date === selectedDay} data-events={day.events.length > 0}
          aria-label={new Date(day.date + 'T12:00:00').toLocaleDateString(language, { dateStyle: 'long' })
            + (day.events.length ? ' · ' + t('{count} eventos', { count: day.events.length }) : '')}
          onClick={() => setSelectedDay(day.date === selectedDay ? null : day.date)}>{day.day}</button>)}
      </div>
      {selected && <div className="dashboard-calendar-agenda">
        {selected.events.length ? selected.events.map(event => <button type="button" key={event.id} onClick={() => onOpenCalendar(event.id)}>
          {event.title}<ArrowUpRight size={14} aria-hidden="true" />
        </button>) : <span>{t('Nenhum evento neste dia.')}</span>}
      </div>}
    </section>
  );
}
