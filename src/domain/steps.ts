import { addDays, format, parseISO, startOfMonth, startOfWeek, subMonths, subYears } from 'date-fns';
import type { DateKey, StepsEntry } from './types';

export function stepsId(date: DateKey): string {
  return `steps-${date}`;
}

export const STEPS_RANGES = ['1W', '1M', '3M', '1Y'] as const;
export type StepsRange = (typeof STEPS_RANGES)[number];

/** One bar: a day, or the average of the logged days in a week or month. */
export interface StepsBar {
  start: DateKey;
  /** Steps (a day) or average steps per logged day (a week or month); 0 = nothing logged. */
  steps: number;
  /** Logged days in the bar. */
  days: number;
}

export type StepsUnit = 'day' | 'week' | 'month';

const key = (d: Date): DateKey => format(d, 'yyyy-MM-dd');

export function stepsUnit(range: StepsRange): StepsUnit {
  return range === '1W' || range === '1M' ? 'day' : range === '3M' ? 'week' : 'month';
}

export function stepsRangeStart(range: StepsRange, today: DateKey): DateKey {
  const t = parseISO(today);
  switch (range) {
    case '1W':
      return key(addDays(t, -6));
    case '1M':
      return key(addDays(subMonths(t, 1), 1));
    case '3M':
      return key(startOfWeek(addDays(subMonths(t, 3), 1), { weekStartsOn: 1 }));
    case '1Y':
      return key(startOfMonth(addDays(subYears(t, 1), 1)));
  }
}

export const liveSteps = (entries: readonly StepsEntry[]) =>
  entries.filter((e) => !e.deletedAt).sort((a, b) => (a.date < b.date ? -1 : 1));

/** Bars for the range, oldest first, including empty days/weeks/months. */
export function stepsBars(entries: readonly StepsEntry[], range: StepsRange, today: DateKey): StepsBar[] {
  const unit = stepsUnit(range);
  const from = stepsRangeStart(range, today);
  const byDate = new Map(liveSteps(entries).map((e) => [e.date, e.steps]));
  const bars: StepsBar[] = [];
  const bucketOf = (d: Date) =>
    unit === 'day' ? key(d) : unit === 'week' ? key(startOfWeek(d, { weekStartsOn: 1 })) : key(startOfMonth(d));
  const sums = new Map<DateKey, { total: number; days: number }>();
  for (let d = parseISO(from); key(d) <= today; d = addDays(d, 1)) {
    const b = bucketOf(d);
    if (!sums.has(b)) {
      sums.set(b, { total: 0, days: 0 });
      bars.push({ start: b, steps: 0, days: 0 });
    }
    const n = byDate.get(key(d));
    if (n !== undefined) {
      const s = sums.get(b)!;
      s.total += n;
      s.days += 1;
    }
  }
  for (const bar of bars) {
    const s = sums.get(bar.start)!;
    bar.days = s.days;
    bar.steps = s.days ? Math.round(s.total / s.days) : 0;
  }
  return bars;
}

/** Average steps per logged day in the range, or null when nothing is logged. */
export function averageSteps(entries: readonly StepsEntry[], from: DateKey, to: DateKey): number | null {
  const list = liveSteps(entries).filter((e) => e.date >= from && e.date <= to);
  return list.length ? Math.round(list.reduce((s, e) => s + e.steps, 0) / list.length) : null;
}

/** 8432 → "8,432". */
export const formatSteps = (n: number) => n.toLocaleString('en-US');
