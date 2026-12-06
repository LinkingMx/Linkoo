import { t, tc } from './i18n.ts';
export type ScheduleFrequency = 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly' | 'custom';
export const scheduleWeekDays = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export function readSchedule(cron: string) {
  const match = /^(\d{1,2})\s+(\d{1,2})\s+(\*|\d{1,2})\s+\*\s+(\*|1-5|0,6|6,0|6-7|[0-7])$/.exec(
    cron.trim(),
  );
  if (!match || Number(match[1]) > 59 || Number(match[2]) > 23)
    return { frequency: 'custom' as ScheduleFrequency, time: '09:00', day: '1' };
  const [, minute, hour, date, weekday] = match;
  const frequency: ScheduleFrequency =
    date !== '*'
      ? weekday === '*' && Number(date) >= 1 && Number(date) <= 31
        ? 'monthly'
        : 'custom'
      : weekday === '*'
        ? 'daily'
        : weekday === '1-5'
          ? 'weekdays'
          : ['0,6', '6,0', '6-7'].includes(weekday)
            ? 'weekends'
            : 'weekly';
  return {
    frequency,
    time: `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`,
    day:
      frequency === 'monthly'
        ? String(Number(date))
        : frequency === 'weekly'
          ? String(Number(weekday) % 7)
          : '1',
  };
}

function weekdayName(day: number) {
  switch (day) {
    case 0:
      return tc('weekday in a sentence', 'Sunday');
    case 1:
      return tc('weekday in a sentence', 'Monday');
    case 2:
      return tc('weekday in a sentence', 'Tuesday');
    case 3:
      return tc('weekday in a sentence', 'Wednesday');
    case 4:
      return tc('weekday in a sentence', 'Thursday');
    case 5:
      return tc('weekday in a sentence', 'Friday');
    default:
      return tc('weekday in a sentence', 'Saturday');
  }
}

export function scheduleLabel(
  cron: string,
  formatClock: (value: string) => string = (value) => value,
) {
  const value = readSchedule(cron);
  if (value.frequency !== 'custom') {
    const frequency =
      value.frequency === 'daily'
        ? t('Every day')
        : value.frequency === 'weekdays'
          ? t('Every weekday')
          : value.frequency === 'weekends'
            ? t('Every Saturday and Sunday')
            : value.frequency === 'monthly'
              ? Number(value.day) > 28
                ? t('Day {day} of each month that has that day', { day: value.day })
                : t('Day {day} of every month', { day: value.day })
              : t('Every {day}', { day: weekdayName(Number(value.day)) });
    return t('{frequency} at {time}', { frequency, time: formatClock(value.time) });
  }
  const fields = cron.trim().split(/\s+/);
  if (fields.length !== 5) return t('Custom timing');
  const [minute, hour, day, month, weekday] = fields;
  if (day === '*' && month === '*' && weekday === '*') {
    if (hour === '*') {
      const interval = minute === '*' ? 1 : Number(/^\*\/(\d{1,2})$/.exec(minute)?.[1]);
      if (interval > 0 && interval < 60 && 60 % interval === 0)
        return interval === 1 ? t('Every minute') : t('Every {interval} minutes', { interval });
      if (/^\d{1,2}$/.test(minute) && Number(minute) < 60)
        return Number(minute) === 0
          ? t('Every hour')
          : t('Every hour at :{minute}', { minute: minute.padStart(2, '0') });
    }
    const interval = Number(/^\*\/(\d{1,2})$/.exec(hour)?.[1]);
    if (minute === '0' && interval > 0 && interval < 24 && 24 % interval === 0)
      return interval === 1 ? t('Every hour') : t('Every {interval} hours', { interval });
  }
  return t('Custom timing');
}
