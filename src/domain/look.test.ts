import { describe, expect, it } from 'vitest';
import { firstLook, hasLook, looksBySet } from './look';
import { createSession, finishSession, logSet } from './session';
import type { Exercise, Look, Session, TemplateExercise } from './types';

const at = (day: number) => `2026-12-${day}T08:00:00.000Z`;
const ex = (id: string, name: string): Exercise => ({
  id, name, kind: 'reps', unilateral: false, step: 1, archived: false, createdAt: at(10), updatedAt: at(10),
});
const byId = new Map([ex('dip', 'Dips'), ex('push', 'Push-ups')].map((e) => [e.id, e]));
const start = (day: number, exercises: TemplateExercise[] = [{ id: 'r', exerciseId: 'dip', target: [5, 5, 5] }]) =>
  createSession({
    template: { id: 't', code: 'A', name: 'Push', warmup: [], createdAt: at(10), updatedAt: at(10), exercises },
    exerciseById: byId, date: `2026-12-${day}`, now: at(day),
  });
const done = (s: Session, lookFirst: Look) =>
  finishSession({ ...logSet(s, s.exercises[0].id, s.exercises[0].sets[0].id, { value: 5 }), lookFirst });
const looks = (s: Session, others: Session[] = []) => [...looksBySet(s, firstLook(s, others, byId), byId).values()];

describe('look in / look out for dips', () => {
  it('is only for dips', () => {
    expect(['Dips', 'Dip', 'Negative dips', 'Push-ups', 'Dipper'].map((name) => hasLook({ name }))).toEqual([
      true, true, true, false, false,
    ]);
    expect(looks(start(20, [{ id: 'r', exerciseId: 'push', target: [5] }]))).toEqual([]);
  });

  it('alternates within a workout and starts the other way next time', () => {
    const a = start(20);
    expect(looks(a)).toEqual(['in', 'out', 'in']);
    const b = start(23);
    expect(looks(b, [done(a, 'in'), b])).toEqual(['out', 'in', 'out']);
    expect(looks(start(26), [done(b, 'out'), done(a, 'in')])).toEqual(['in', 'out', 'in']);
  });

  it('swaps the start with an even number of sets too', () => {
    const two = [{ id: 'r', exerciseId: 'dip', target: [5, 5] }];
    expect(looks(start(23, two), [done(start(20, two), 'in')])).toEqual(['out', 'in']);
  });

  it('ignores deleted workouts, ones without dips done, and later ones', () => {
    const others: Session[] = [
      { ...done(start(20), 'in'), deletedAt: at(20) },
      { ...start(21), lookFirst: 'in' },
      done(start(25), 'in'),
    ];
    expect(looks(start(23), others)).toEqual(['in', 'out', 'in']);
  });

  it('counts across sets defined one by one, passing over skipped ones', () => {
    const s = start(20, [
      { id: 'a', exerciseId: 'dip', target: [5], round: 1 },
      { id: 'b', exerciseId: 'push', target: [5], round: 1, supersetWithPrev: true },
      { id: 'c', exerciseId: 'dip', target: [0], round: 2 },
      { id: 'd', exerciseId: 'dip', target: [5], round: 3 },
    ]);
    expect(looks(s)).toEqual(['in', 'out']);
  });

  it('shows nothing on old finished workouts, and keeps a stored start', () => {
    expect(looks(finishSession(start(20)))).toEqual([]);
    expect(looks(done(start(20), 'out'))).toEqual(['out', 'in', 'out']);
  });
});
