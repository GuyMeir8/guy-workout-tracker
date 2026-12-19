import { describe, expect, it } from 'vitest';
import { calendarWeeks, countByDate, exerciseHistory, loggedExerciseCounts, setResult, weekStartOf, weeklyCounts } from './progress';
import type { Session, SessionExercise } from './types';

let n = 0;
function session(date: string, exercises: SessionExercise[], extra: Partial<Session> = {}): Session {
  n++;
  return {
    id: `s${n}`,
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`,
    date,
    templateId: 't',
    status: 'completed',
    startedAt: `${date}T08:00:00.000Z`,
    warmupDone: [],
    exercises,
    ...extra,
  };
}
const ex = (exerciseId: string, values: (number | null)[], target: number[]): SessionExercise => ({
  id: `e${++n}`,
  exerciseId,
  target,
  sets: values.map((value, i) => ({ id: `x${n}-${i}`, value })),
});

describe('weeks and calendar', () => {
  it('weeks start on Sunday', () => {
    expect(weekStartOf('2026-12-19')).toBe('2026-12-13'); // Saturday
    expect(weekStartOf('2026-12-13')).toBe('2026-12-13'); // Sunday
  });

  it('counts workouts per week and ignores empty or deleted ones', () => {
    const byDate = countByDate([
      session('2026-12-14', [ex('a', [5], [5])]),
      session('2026-12-14', [ex('a', [5], [5])]),
      session('2026-12-08', [ex('a', [5], [5])]),
      session('2026-12-15', [ex('a', [null], [5])]),
      session('2026-12-16', [ex('a', [5], [5])], { deletedAt: '2026-12-16T09:00:00.000Z' }),
    ]);
    const weeks = weeklyCounts(byDate, '2026-12-19', 3, new Map([['2026-12-18', 1]]));
    expect(weeks).toEqual([
      { weekStart: '2026-11-29', count: 0, activities: 0 },
      { weekStart: '2026-12-06', count: 1, activities: 0 },
      { weekStart: '2026-12-13', count: 2, activities: 1 },
    ]);
  });

  it('builds a Sunday-first grid ending this week', () => {
    const grid = calendarWeeks(new Map([['2026-12-15', 1]]), '2026-12-16', 2);
    expect(grid).toHaveLength(2);
    expect(grid[0][0].date).toBe('2026-12-06');
    expect(grid[1][2]).toEqual({ date: '2026-12-15', count: 1, activities: 0, future: false });
    expect(grid[1][6].future).toBe(true);
  });
});

describe('exercise history', () => {
  it('uses the weaker side for per-side exercises', () => {
    expect(setResult({ id: '1', left: 8, right: 6 }, true)).toBe(6);
    expect(setResult({ id: '1', left: 8, right: null }, true)).toBe(8);
    expect(setResult({ id: '1', value: 9 }, false)).toBe(9);
  });

  it('gives one point per workout, oldest first, with totals and targets', () => {
    const sessions = [
      session('2026-12-10', [ex('push', [6, 6, 5], [6, 6, 6]), ex('dip', [4], [4])]),
      session('2026-12-03', [ex('push', [5, 5, null], [5, 5, 5])]),
      session('2026-12-12', [ex('dip', [5], [5])]),
    ];
    const pts = exerciseHistory('push', false, sessions);
    expect(pts.map((p) => [p.date, p.total, p.best, p.targetTotal])).toEqual([
      ['2026-12-03', 10, 5, 15],
      ['2026-12-10', 17, 6, 18],
    ]);
    expect(loggedExerciseCounts(sessions)).toEqual(new Map([['push', 2], ['dip', 2]]));
  });
});
