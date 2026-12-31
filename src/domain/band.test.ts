import { describe, expect, it } from 'vitest';
import { bandFor, usesBand } from './band';
import { createSession, finishSession, logSet } from './session';
import type { BandSetup, Exercise, Session, WorkoutTemplate } from './types';

const at = (day: number) => `2026-12-${day}T08:00:00.000Z`;
const meta = { createdAt: at(10), updatedAt: at(10) };
const pullup: Exercise = { id: 'pu', name: 'Pull-ups', kind: 'reps', unilateral: false, step: 1, archived: false, ...meta };
const pull: WorkoutTemplate = {
  id: 't', code: 'B', name: 'Pull', warmup: [], exercises: [{ id: 'r', exerciseId: 'pu', target: [5] }], ...meta,
};
const start = (day: number) =>
  createSession({ template: pull, exerciseById: new Map([['pu', pullup]]), date: `2026-12-${day}`, now: at(day) });
const done = (day: number, band: BandSetup): Session => {
  const s = start(day);
  return finishSession({ ...logSet(s, s.exercises[0].id, s.exercises[0].sets[0].id, { value: 5 }), band });
};

describe('rubber band', () => {
  it('is only for pull workouts', () => {
    expect(['Pull', 'Pull + Core', 'Push', 'Lower body'].map((name) => usesBand({ name }))).toEqual([true, true, false, false]);
    expect(bandFor(start(20), { name: 'Push' }, [])).toBeNull();
  });

  it('keeps the loops and swaps the side every pull workout', () => {
    expect(bandFor(start(20), pull, [])).toEqual({ loops: 1, side: 'left' });
    const a = done(20, { loops: 3, side: 'left' });
    expect(bandFor(start(23), pull, [a])).toEqual({ loops: 3, side: 'right' });
    expect(bandFor(start(26), pull, [done(23, { loops: 3, side: 'right' }), a])).toEqual({ loops: 3, side: 'left' });
  });

  it('uses the loops chosen at the end of the last one', () => {
    expect(bandFor(start(23), pull, [done(20, { loops: 3, side: 'left', nextLoops: 2 })])).toEqual({ loops: 2, side: 'right' });
  });

  it('ignores deleted, empty and later workouts, and keeps its own', () => {
    const others: Session[] = [
      { ...done(20, { loops: 9, side: 'left' }), deletedAt: at(20) },
      { ...start(21), band: { loops: 8, side: 'left' } },
      done(25, { loops: 7, side: 'left' }),
    ];
    expect(bandFor(start(23), pull, others)).toEqual({ loops: 1, side: 'left' });
    expect(bandFor(done(20, { loops: 4, side: 'right' }), pull, others)).toEqual({ loops: 4, side: 'right' });
    expect(bandFor(finishSession(start(20)), pull, [])).toBeNull();
  });
});
