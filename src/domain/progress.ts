import { addDays, addMonths, addWeeks, addYears, differenceInCalendarWeeks, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { toDateKey } from './dates';
import { isNegativesOnly } from './rounds';
import { isSetLogged } from './session';
import { sessionCountsAsDone } from './rotation';
import type { Activity, DateKey, ID, Session, SetEntry, Timestamp } from './types';

/** Weeks start on Sunday (training days default to Sun–Thu). */
const WEEK = { weekStartsOn: 0 } as const;

/** Workouts that count: not deleted, at least one logged set. Oldest first. */
export function countedSessions(sessions: readonly Session[]): Session[] {
  return sessions.filter((s) => sessionCountsAsDone(s)).sort((a, b) => (a.startedAt < b.startedAt ? -1 : 1));
}

/** Number of workouts per date. */
export function countByDate(sessions: readonly Session[]): Map<DateKey, number> {
  const m = new Map<DateKey, number>();
  for (const s of countedSessions(sessions)) m.set(s.date, (m.get(s.date) ?? 0) + 1);
  return m;
}

/** Number of other activities (running, yoga, ...) per date. */
export function activityCountByDate(activities: readonly Activity[]): Map<DateKey, number> {
  const m = new Map<DateKey, number>();
  for (const a of activities) if (!a.deletedAt) m.set(a.date, (m.get(a.date) ?? 0) + 1);
  return m;
}

const NONE = new Map<DateKey, number>();

export function weekStartOf(date: DateKey): DateKey {
  return toDateKey(startOfWeek(parseISO(date), WEEK));
}

export interface WeekCount {
  weekStart: DateKey;
  count: number;
  /** Other activities that week. */
  activities: number;
}

/** Workouts per week for the last `weeks` weeks, oldest first, ending with this week. */
export function weeklyCounts(
  byDate: Map<DateKey, number>,
  today: DateKey,
  weeks = 12,
  activitiesByDate: Map<DateKey, number> = NONE,
): WeekCount[] {
  const thisWeek = startOfWeek(parseISO(today), WEEK);
  const out: WeekCount[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = addWeeks(thisWeek, -i);
    let count = 0;
    let activities = 0;
    for (let d = 0; d < 7; d++) {
      const key = toDateKey(addDays(start, d));
      count += byDate.get(key) ?? 0;
      activities += activitiesByDate.get(key) ?? 0;
    }
    out.push({ weekStart: toDateKey(start), count, activities });
  }
  return out;
}

export interface CalendarDay {
  date: DateKey;
  count: number;
  activities: number;
  future: boolean;
}

/** Calendar grid: `weeks` columns of 7 days (Sun → Sat), oldest first, ending with this week. */
export function calendarWeeks(
  byDate: Map<DateKey, number>,
  today: DateKey,
  weeks = 17,
  activitiesByDate: Map<DateKey, number> = NONE,
): CalendarDay[][] {
  const first = addWeeks(startOfWeek(parseISO(today), WEEK), -(weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = toDateKey(addDays(first, w * 7 + d));
      return { date, count: byDate.get(date) ?? 0, activities: activitiesByDate.get(date) ?? 0, future: date > today };
    }),
  );
}

// ---------------------------------------------------------------------------
// Per-exercise history
// ---------------------------------------------------------------------------

/** A set's result; for per-side exercises the weaker side (both must reach the target). */
export function setResult(s: SetEntry, unilateral: boolean): number {
  if (!unilateral) return s.value ?? 0;
  const sides = [s.left, s.right].filter((v): v is number => typeof v === 'number');
  return sides.length ? Math.min(...sides) : 0;
}

export interface ExercisePoint {
  sessionId: ID;
  date: DateKey;
  startedAt: Timestamp;
  /** Sum of all logged sets (reps or seconds). */
  total: number;
  /** Best single set. */
  best: number;
  /** Sum of the target in effect that day. */
  targetTotal: number;
  sets: SetEntry[];
  target: number[];
}

/** One point per workout in which the exercise was logged, oldest first. */
export function exerciseHistory(exerciseId: ID, unilateral: boolean, sessions: readonly Session[]): ExercisePoint[] {
  const out: ExercisePoint[] = [];
  for (const s of countedSessions(sessions)) {
    // Charts count real reps, so rows with only negatives are left out.
    const rows = s.exercises.filter((e) => e.exerciseId === exerciseId && !isNegativesOnly(e));
    const sets = rows.flatMap((e) => e.sets.filter(isSetLogged));
    if (!sets.length) continue;
    const results = sets.map((x) => setResult(x, unilateral));
    const target = rows.flatMap((e) => e.target);
    out.push({
      sessionId: s.id,
      date: s.date,
      startedAt: s.startedAt,
      total: results.reduce((a, b) => a + b, 0),
      best: Math.max(...results),
      targetTotal: target.reduce((a, b) => a + b, 0),
      sets,
      target,
    });
  }
  return out;
}

/** Exercise ids that appear in any counted workout, with how many times. */
export function loggedExerciseCounts(sessions: readonly Session[]): Map<ID, number> {
  const m = new Map<ID, number>();
  for (const s of countedSessions(sessions)) {
    const ids = new Set(s.exercises.filter((e) => !isNegativesOnly(e) && e.sets.some(isSetLogged)).map((e) => e.exerciseId));
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return m;
}

// ---------------------------------------------------------------------------
// Time period for the Progress tab
// ---------------------------------------------------------------------------

export type ProgressRange = '1W' | '1M' | '3M' | '6M' | '1Y' | 'All';
export const PROGRESS_RANGES: ProgressRange[] = ['1W', '1M', '3M', '6M', '1Y', 'All'];
export const RANGE_NAMES: Record<ProgressRange, string> = {
  '1W': 'last 7 days',
  '1M': 'last month',
  '3M': 'last 3 months',
  '6M': 'last 6 months',
  '1Y': 'last year',
  All: 'all time',
};

/** First day of the period. "All" starts at the earliest date given (or today). */
export function progressRangeStart(range: ProgressRange, today: DateKey, earliest: DateKey | null = null): DateKey {
  const d = parseISO(today);
  switch (range) {
    case '1W':
      return toDateKey(addDays(d, -6));
    case '1M':
      return toDateKey(addDays(addMonths(d, -1), 1));
    case '3M':
      return toDateKey(addDays(addMonths(d, -3), 1));
    case '6M':
      return toDateKey(addDays(addMonths(d, -6), 1));
    case '1Y':
      return toDateKey(addDays(addYears(d, -1), 1));
    default:
      return earliest && earliest < today ? earliest : today;
  }
}

/** Number of calendar weeks (Sunday-first) from `start` to `today`, at least 1. */
export function weeksBetween(start: DateKey, today: DateKey): number {
  return Math.max(1, differenceInCalendarWeeks(parseISO(today), parseISO(start), WEEK) + 1);
}

export type BarUnit = 'day' | 'week' | 'month';

export interface PeriodCount {
  /** First day of the day / week / month. */
  start: DateKey;
  count: number;
  activities: number;
}

/** Bar size for a period: days for a week, weeks up to ~6 months, months beyond. */
export function barUnitFor(start: DateKey, today: DateKey): BarUnit {
  const weeks = weeksBetween(start, today);
  return weeks <= 2 ? 'day' : weeks <= 27 ? 'week' : 'month';
}

/** Workouts and activities per day, week or month from `start` to `today`, oldest first. */
export function periodCounts(
  byDate: Map<DateKey, number>,
  activitiesByDate: Map<DateKey, number>,
  start: DateKey,
  today: DateKey,
  unit: BarUnit,
): PeriodCount[] {
  const keyOf = (date: DateKey) =>
    unit === 'day' ? date : unit === 'week' ? weekStartOf(date) : toDateKey(startOfMonth(parseISO(date)));
  const out: PeriodCount[] = [];
  const index = new Map<DateKey, PeriodCount>();
  for (let d = parseISO(start); toDateKey(d) <= today; d = addDays(d, 1)) {
    const date = toDateKey(d);
    const k = keyOf(date);
    let p = index.get(k);
    if (!p) {
      p = { start: k, count: 0, activities: 0 };
      index.set(k, p);
      out.push(p);
    }
    p.count += byDate.get(date) ?? 0;
    p.activities += activitiesByDate.get(date) ?? 0;
  }
  return out;
}
