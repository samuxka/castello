export function weekdayLabels(locale: string, mondayFirst = true): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const firstDay = mondayFirst ? 1 : 0;
  return Array.from({ length: 7 }, (_, index) =>
    formatter.format(new Date(Date.UTC(2024, 0, index + firstDay))).replace(/\.$/, ''));
}
