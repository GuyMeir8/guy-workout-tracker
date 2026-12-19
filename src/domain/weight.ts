import { addDays, addMonths, addYears, parseISO } from 'date-fns';
import { toDateKey } from './dates';
import type { DateKey, WeightEntry } from './types';

/** One entry per day, so the id comes from the date: two phones can't create duplicates. */
export function weightId(date: DateKey): string {
  return `weight-${date}`;
}

/** Live entries, oldest first. */
export function sortedWeights(entries: readonly WeightEntry[]): WeightEntry[] {
  return entries.filter((w) => !w.deletedAt).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** Current weight: the average of the last 3 entries. */
export function currentWeight(entries: readonly WeightEntry[]): number | null {
  const last = sortedWeights(entries).slice(-3);
  return last.length ? round1(last.reduce((s, w) => s + w.kg, 0) / last.length) : null;
}

export function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export interface WeightPoint {
  date: DateKey;
  kg: number;
  /** Average of the entries in the 7 days ending on this date. */
  avg: number;
}

export function withMovingAverage(entries: readonly WeightEntry[], days = 7): WeightPoint[] {
  const sorted = sortedWeights(entries);
  return sorted.map((w) => {
    const from = toDateKey(addDays(parseISO(w.date), -(days - 1)));
    const win = sorted.filter((x) => x.date >= from && x.date <= w.date);
    return { date: w.date, kg: w.kg, avg: round1(win.reduce((s, x) => s + x.kg, 0) / win.length) };
  });
}

export type WeightRange = '1M' | '3M' | '6M' | '1Y' | 'All';
export const WEIGHT_RANGES: WeightRange[] = ['1M', '3M', '6M', '1Y', 'All'];

export function rangeStart(range: WeightRange, today: DateKey): DateKey | null {
  const d = parseISO(today);
  switch (range) {
    case '1M':
      return toDateKey(addMonths(d, -1));
    case '3M':
      return toDateKey(addMonths(d, -3));
    case '6M':
      return toDateKey(addMonths(d, -6));
    case '1Y':
      return toDateKey(addYears(d, -1));
    default:
      return null;
  }
}

/** Points in the range; the average still uses entries from just before it. */
export function pointsInRange(points: readonly WeightPoint[], range: WeightRange, today: DateKey): WeightPoint[] {
  const from = rangeStart(range, today);
  return from ? points.filter((p) => p.date >= from) : [...points];
}
