import { describe, expect, it } from 'vitest';
import { createSession, formatResult, logSet } from './session';
import { buildReview, applyTargets } from './review';
import { inSuperset, nextInSuperset } from './superset';
import type { Exercise, WorkoutTemplate } from './types';

const now = '2026-12-21T08:00:00.000Z';
const ex = (id: string, extra: Partial<Exercise> = {}): Exercise => ({
  id,
  name: id,
  kind: 'reps',
  unilateral: false,
  step: 1,
  archived: false,
  createdAt: now,
  updatedAt: now,
  ...extra,
});
const pull = ex('pull', { negatives: { max: 4, upSec: 5, downSec: 15 } });
const chin = ex('chin');
const push = ex('push');
const byId = new Map([pull, chin, push].map((e) => [e.id, e]));

const template: WorkoutTemplate = {
  id: 't',
  code: 'A',
  name: 'Pull',
  warmup: [],
  createdAt: now,
  updatedAt: now,
  startWithRun: true,
  exercises: [
    { id: 'r1', exerciseId: 'pull', target: [3, 3], negatives: [2, 2] },
    { id: 'r2', exerciseId: 'chin', target: [5, 5], supersetWithPrev: true },
    { id: 'r3', exerciseId: 'push', target: [8] },
  ],
};

describe('superset training sessions', () => {
  const s = createSession({ template, exerciseById: byId, date: '2026-12-21', now });

  it('copies negatives and superset links from the plan', () => {
    expect(s.exercises[0].negatives).toEqual([2, 2]);
    expect(s.exercises[1].supersetWithPrev).toBe(true);
    expect(s.exercises[1].negatives).toBeUndefined();
    expect(s.exercises[2].supersetWithPrev).toBeUndefined();
  });

  it('finds the next exercise of a superset', () => {
    expect(nextInSuperset(s, s.exercises[0].id)?.exerciseId).toBe('chin');
    expect(nextInSuperset(s, s.exercises[1].id)).toBeUndefined();
    expect(inSuperset(s, s.exercises[0].id)).toBe(true);
    expect(inSuperset(s, s.exercises[1].id)).toBe(true);
    expect(inSuperset(s, s.exercises[2].id)).toBe(false);
  });

  it('logs negatives and suggests the next step in the review', () => {
    const [a, b] = s.exercises[0].sets;
    let done = logSet(s, s.exercises[0].id, a.id, { value: 3, negatives: 2 });
    done = logSet(done, s.exercises[0].id, b.id, { value: 3, negatives: 2 });
    expect(formatResult(done.exercises[0].sets, false)).toBe('3+2 · 3+2');
    const [r] = buildReview(done, template, byId);
    expect(r.outcome).toBe('progressed');
    expect(r.suggested).toEqual([3, 3]);
    expect(r.suggestedNegatives).toEqual([2, 3]);
    const next = applyTargets(template, new Map([['r1', r.suggested]]), new Map([['r1', r.suggestedNegatives!]]));
    expect(next.exercises[0]).toMatchObject({ target: [3, 3], negatives: [2, 3] });
    expect(next.exercises[1]).toBe(template.exercises[1]);
  });

  it('leaves plans without superset training exactly as before', () => {
    const plain: WorkoutTemplate = { ...template, startWithRun: undefined, exercises: [{ id: 'r3', exerciseId: 'push', target: [8] }] };
    const p = createSession({ template: plain, exerciseById: byId, date: '2026-12-21', now });
    expect(Object.keys(p.exercises[0]).sort()).toEqual(['exerciseId', 'id', 'sets', 'target', 'templateExerciseId']);
    const logged = logSet(p, p.exercises[0].id, p.exercises[0].sets[0].id, { value: 8 });
    expect(logged.exercises[0].sets[0]).toEqual({ id: p.exercises[0].sets[0].id, value: 8 });
  });
});
