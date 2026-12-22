import { describe, expect, it } from 'vitest';
import { followsPlan, hitAllTargets, increaseHint, ordinal, sessionsWithoutChange } from './progression';
import { createSession, finishSession, logSet, removeExercise, swapExercise } from './session';
import type { Exercise, Session, WorkoutTemplate } from './types';

describe('hitAllTargets', () => {
  it('needs every planned set; more is fine, extra sets are ignored', () => {
    expect(hitAllTargets([4, 4], [{ value: 4 }, { value: 6 }, { value: 1 }], false)).toBe(true);
    expect(hitAllTargets([4, 4], [{ value: 4 }, { value: 3 }], false)).toBe(false);
    expect(hitAllTargets([4, 4], [{ value: 9 }], false)).toBe(false);
    expect(hitAllTargets([4, 4], [{ value: 4 }, { value: null }], false)).toBe(false);
    expect(hitAllTargets([], [], false)).toBe(false);
  });

  it('needs both sides for unilateral exercises', () => {
    expect(hitAllTargets([4], [{ left: 4, right: 5 }], true)).toBe(true);
    expect(hitAllTargets([4], [{ left: 4, right: 3 }], true)).toBe(false);
    expect(hitAllTargets([4], [{ left: 4, right: null }], true)).toBe(false);
    expect(hitAllTargets([4], [{ value: 10 }], true)).toBe(false);
  });
});

describe('sessions without a change', () => {
  const now = '2026-12-01T08:00:00.000Z';
  const ex = (id: string): Exercise => ({
    id, name: id, kind: 'reps', unilateral: false, step: 1, archived: false, createdAt: now, updatedAt: now,
  });
  const pull = ex('pull');
  const row = ex('row');
  const byId = new Map([pull, row].map((e) => [e.id, e]));
  const plan: WorkoutTemplate = {
    id: 't', code: 'A', name: 'Pull', warmup: [], createdAt: now, updatedAt: now,
    exercises: [
      { id: 'r1', exerciseId: 'pull', target: [5, 5], negatives: [2, 2] },
      { id: 'r2', exerciseId: 'row', target: [8] },
    ],
  };
  const withTarget = (target: number[]): WorkoutTemplate => ({
    ...plan, exercises: [{ ...plan.exercises[0], target }, plan.exercises[1]],
  });
  /** A finished session on day `d`, with the row exercise logged. */
  const done = (d: number, t = plan, edit: (s: Session) => Session = (s) => s): Session => {
    const at = `2026-12-${String(d).padStart(2, '0')}T08:00:00.000Z`;
    let s = createSession({ template: t, exerciseById: byId, date: at.slice(0, 10), now: at });
    s = logSet(s, s.exercises[1].id, s.exercises[1].sets[0].id, { value: 3 });
    return finishSession(edit(s), at);
  };
  // The plan's negatives only count when the exercise has them switched on.
  pull.negatives = { max: 4, upSec: 5, downSec: 15 };

  it('counts back to the last change, whatever the order', () => {
    expect(sessionsWithoutChange(plan, [])).toBe(0);
    expect(sessionsWithoutChange(plan, [done(3), done(1), done(2)])).toBe(3);
    expect(sessionsWithoutChange(plan, [done(1), done(2, withTarget([4, 5])), done(3)])).toBe(1);
    expect(sessionsWithoutChange(withTarget([5, 6]), [done(1), done(2), done(3)])).toBe(0);
  });

  it('starts again when negatives change or an exercise is added or removed', () => {
    const past = [done(1), done(2), done(3)];
    const [a, b] = plan.exercises;
    expect(sessionsWithoutChange({ ...plan, exercises: [{ ...a, negatives: [2, 3] }, b] }, past)).toBe(0);
    expect(sessionsWithoutChange({ ...plan, exercises: [a, b, { id: 'r3', exerciseId: 'row', target: [5] }] }, past)).toBe(0);
    expect(sessionsWithoutChange({ ...plan, exercises: [b] }, past)).toBe(0);
  });

  it('ignores other workouts, unfinished or empty sessions, and swaps for one day', () => {
    const swapped = done(2, plan, (s) => swapExercise(s, s.exercises[0].id, row, [9]));
    const removed = done(3, plan, (s) => removeExercise(s, s.exercises[0].id));
    const other = { ...done(4), templateId: 'x' };
    const open: Session = { ...done(5), status: 'in_progress' };
    const deleted = { ...done(6, withTarget([1, 1])), deletedAt: now };
    expect(sessionsWithoutChange(plan, [done(1), swapped, removed, other, open, deleted])).toBe(3);
  });

  it('notices a target changed for one day', () => {
    const s = done(1);
    expect(followsPlan(plan, s)).toBe(true);
    const more = { ...s, exercises: s.exercises.map((e, i) => (i ? { ...e, target: [9] } : e)) };
    expect(followsPlan(plan, more)).toBe(false);
  });

  it('reminds from the 4th session on', () => {
    expect(increaseHint(2)).toBeNull();
    expect(increaseHint(3)).toBe(
      'This will be your 4th session without a change. Consider increasing one of the exercises.',
    );
    expect(increaseHint(4, 'next')).toMatch(/^Next time will be your 5th session/);
    expect([1, 2, 3, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '11th', '12th', '13th', '21st', '22nd']);
  });
});
