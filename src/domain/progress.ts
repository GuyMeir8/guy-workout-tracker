import { addDays, addWeeks, parseISO, startOfWeek } from 'date-fns';
import { toDateKey } from './dates';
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
    const rows = s.exercises.filter((e) => e.exerciseId === exerciseId);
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
    const ids = new Set(s.exercises.filter((e) => e.sets.some(isSetLogged)).map((e) => e.exerciseId));
    for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  }
  return m;
}
