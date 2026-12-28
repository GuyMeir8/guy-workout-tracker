import { describe, expect, it } from 'vitest';
import { addExercise, allSetsDone, createSession, finishSession, logSet } from './session';
import { TREND_SESSIONS, workoutTrends } from './trends';
import type { Exercise, Session, TemplateExercise, WorkoutTemplate } from './types';

const at = (day: number) => `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`;
const ex = (id: string, name: string, extra: Partial<Exercise> = {}): Exercise => ({
  id, name, kind: 'reps', unilateral: false, step: 1, archived: false, createdAt: at(1), updatedAt: at(1), ...extra,
});
const byId = new Map(
  [ex('pull', 'Pull-ups'), ex('neg', 'Negative Pull-Up'), ex('hang', 'Hang', { kind: 'hold' }), ex('push', 'Push-ups')].map(
    (e) => [e.id, e],
  ),
);
const plan = (exercises: TemplateExercise[]): WorkoutTemplate => ({
  id: 't', code: 'B', name: 'Pull', warmup: [], createdAt: at(1), updatedAt: at(1), exercises,
});
const pull = plan([
  { id: 'a', exerciseId: 'pull', target: [3], round: 1 },
  { id: 'b', exerciseId: 'neg', target: [0], round: 1, supersetWithPrev: true },
  { id: 'c', exerciseId: 'pull', target: [3], round: 2 },
  { id: 'd', exerciseId: 'neg', target: [0], negatives: [1], round: 2, supersetWithPrev: true },
  { id: 'e', exerciseId: 'hang', target: [20] },
]);
const start = (day: number) =>
  createSession({ template: pull, exerciseById: byId, date: at(day).slice(0, 10), now: at(day) });
const log = (s: Session, row: number, value: number, negatives?: number) =>
  logSet(s, s.exercises[row].id, s.exercises[row].sets[0].id, { value, negatives });
const done = (day: number, reps: number) =>
  finishSession(log(log(log(log(start(day), 0, reps), 2, 3), 3, 0, 2), 4, 25));

describe('reps per workout', () => {
  it('adds up each exercise, with holds and negatives apart', () => {
    const today = done(8, 4);
    const t = workoutTrends(today, pull, [today, done(5, 3)], byId);
    expect(t.dates).toEqual(['2026-12-05', '2026-12-08']);
    expect(t.reps.map((l) => [l.name, l.values])).toEqual([
      ['Pull-ups', [6, 7]],
      ['Negative Pull-Up', [2, 2]],
    ]);
    expect(t.seconds.map((l) => [l.name, l.values])).toEqual([['Hang', [25, 25]]]);
  });

  it('leaves gaps for days without the exercise, and skips later, deleted and other workouts', () => {
    let today = addExercise(done(8, 4), byId.get('push')!, [5]);
    today = log(today, today.exercises.length - 1, 5);
    const others = [
      done(5, 3),
      done(9, 9),
      { ...done(6, 9), deletedAt: at(6) },
      { ...done(7, 9), templateId: 'other' },
    ];
    const t = workoutTrends(today, pull, [today, ...others], byId);
    expect(t.dates).toHaveLength(2);
    expect(t.reps.find((l) => l.name === 'Push-ups')!.values).toEqual([null, 5]);
  });

  it('shows the latest workouts only', () => {
    const all = Array.from({ length: 15 }, (_, i) => done(i + 1, i));
    const t = workoutTrends(all[14], pull, all, byId);
    expect(t.dates).toHaveLength(TREND_SESSIONS);
    expect(t.dates.at(-1)).toBe('2026-12-15');
  });
});

describe('all sets done', () => {
  it('is true once everything but the skipped rows is logged', () => {
    let s = log(log(log(start(8), 0, 3), 2, 3), 4, 20);
    expect(allSetsDone(s)).toBe(false);
    s = log(s, 3, 0, 1);
    expect(allSetsDone(s)).toBe(true);
    expect(allSetsDone(addExercise(s, byId.get('push')!, [5]))).toBe(false);
  });
});
