import { format, parseISO } from 'date-fns';
import type { DateKey, Weekday } from './types';

/** Local calendar date as `YYYY-MM-DD`. */
export function toDateKey(d: Date): DateKey {
  return format(d, 'yyyy-MM-dd');
}

export function todayKey(): DateKey {
  return toDateKey(new Date());
}

export function weekdayOf(key: DateKey): Weekday {
  return parseISO(key).getDay() as Weekday;
}

export function isTrainingDay(key: DateKey, trainingDays: readonly Weekday[]): boolean {
  return trainingDays.includes(weekdayOf(key));
}

export const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
