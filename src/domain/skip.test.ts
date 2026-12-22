import { describe, expect, it } from 'vitest';
import { workoutsCsv } from './csv';
import { buildReview } from './review';
import { roundsOf, splitSupersetIntoRounds } from './rounds';
import { addSet, createSession, finishSession, logSet } from './session';
import { allSkipped, isSkipped, nextInSuperset, nextRoundStart, planIndex } from './superset';
import type { Exercise, Session, TemplateExercise, WorkoutTemplate } from './types';

const now = '2026-12-22T08:00:00.000Z';
const ex = (id: string, extra: Partial<Exercise> = {}): Exercise => ({
  id, name: id, kind: 'reps', unilateral: false, step: 1, archived: false, createdAt: now, updatedAt: now, ...extra,
});
const byId = new Map(
  [ex('pull', { negatives: { max: 4, upSec: 5, downSec: 15 } }), ex('chin'), ex('slow')].map((e) => [e.id, e]),
);
const plan = (exercises: TemplateExercise[]): WorkoutTemplate => ({
  id: 't', code: 'A', name: 'Pull', warmup: [], createdAt: now, updatedAt: now, exercises,
});
const start = (t: WorkoutTemplate) => createSession({ template: t, exerciseById: byId, date: '2026-12-22', now });
const log = (s: Session, row: number, set: number, value: number, negatives?: number) =>
  logSet(s, s.exercises[row].id, s.exercises[row].sets[set].id, { value, negatives });

/** Chin-ups every set, slow pull-ups only in the last one. */
const superset = plan([
  { id: 'r1', exerciseId: 'chin', target: [5, 5, 5] },
  { id: 'r2', exerciseId: 'slow', target: [0, 0, 1], supersetWithPrev: true },
]);

describe('a target of 0 skips that set', () => {
  it('counts 0 as skipped only without negatives', () => {
    expect(isSkipped({ target: [0, 0], negatives: [0, 1] }, 0)).toBe(true);
    expect(isSkipped({ target: [0, 0], negatives: [0, 1] }, 1)).toBe(false);
    expect(isSkipped({ target: [0] }, 1)).toBe(false);
    expect(allSkipped({ target: [0, 0] })).toBe(true);
    expect(planIndex({ target: [5, 5, 0] }, 3)).toBe(1);
  });

  it('only moves on to the exercise in the sets that have it', () => {
    const s = start(superset);
    const chin = s.exercises[0].id;
    expect(nextInSuperset(s, chin, 0)).toBeUndefined();
    expect(nextInSuperset(s, chin, 2)?.exerciseId).toBe('slow');
  });

  it('reaches the target without logging the skipped sets', () => {
    const s = start(superset);
    expect(buildReview(s, superset, byId)[1].outcome).toBe('not_done');
    const [, r] = buildReview(log(s, 1, 2, 1), superset, byId);
    expect(r.outcome).toBe('hit');
    expect(r.next).toEqual([0, 0, 1]);
  });

  it('works for negatives in the last set only', () => {
    const t = plan([{ id: 'r1', exerciseId: 'pull', target: [0, 0, 0], negatives: [0, 0, 1] }]);
    expect(buildReview(log(start(t), 0, 2, 0, 1), t, byId)[0].outcome).toBe('hit');
    const mixed = plan([{ id: 'r1', exerciseId: 'pull', target: [3, 0, 0], negatives: [0, 0, 1] }]);
    const s = log(start(mixed), 0, 0, 3);
    expect(buildReview(s, mixed, byId)[0].outcome).toBe('missed');
    expect(buildReview(log(s, 0, 2, 0, 1), mixed, byId)[0].outcome).toBe('hit');
  });

  it('is never a hit when every set is 0', () => {
    const t = plan([{ id: 'r1', exerciseId: 'chin', target: [0, 0] }]);
    expect(buildReview(start(t), t, byId)[0].outcome).toBe('skipped');
  });

  it('gives an extra set the last real target in the export', () => {
    const t = plan([{ id: 'r1', exerciseId: 'chin', target: [5, 0] }]);
    let s = start(t);
    s = addSet(s, s.exercises[0].id);
    s = finishSession(log(s, 0, 2, 4), now);
    expect(workoutsCsv([s], [...byId.values()], [t])).toContain('chin,reps,1,5,4,,,no');
  });

  it('passes over 0 in sets defined one by one', () => {
    const s = start(
      plan([
        { id: 'a', exerciseId: 'chin', target: [5], round: 1 },
        { id: 'b', exerciseId: 'slow', target: [0], round: 1, supersetWithPrev: true },
        { id: 'c', exerciseId: 'slow', target: [0], round: 2 },
        { id: 'd', exerciseId: 'chin', target: [4], round: 2, supersetWithPrev: true },
      ]),
    );
    const first = s.exercises[0].id;
    expect(nextInSuperset(s, first)).toBeUndefined();
    expect(nextRoundStart(s, first)?.templateExerciseId).toBe('d');
  });

  it('leaves skipped exercises out when a superset is split into sets', () => {
    const t = splitSupersetIntoRounds(superset, 'r2', byId);
    expect(roundsOf(t.exercises).map((r) => r.rows.map((x) => x.exerciseId))).toEqual([['chin'], ['chin'], ['chin', 'slow']]);
  });
});
