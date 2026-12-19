import { describe, expect, it } from 'vitest';
import { buildSeed } from '../db/seed';
import { applyTargets, buildReview, sameTarget } from './review';
import { addExercise, createSession, logSet, swapExercise } from './session';
import type { Session } from './types';

const { exercises, templates } = buildSeed();
const exerciseById = new Map(exercises.map((e) => [e.id, e]));
const byName = (name: string) => exercises.find((e) => e.name === name)!;
const templateB = templates.find((t) => t.code === 'B')!;
const at = '2026-12-20T05:00:00.000Z';

function startB(): Session {
  return createSession({ template: templateB, exerciseById, date: at.slice(0, 10), now: at });
}

/** Logs every planned set of exercise `name` with `values` (per set). */
function logAll(s: Session, name: string, values: number[], perSide = false): Session {
  const ex = s.exercises.find((e) => e.exerciseId === byName(name).id)!;
  ex.sets.forEach((set, i) => {
    if (values[i] === undefined) return;
    s = logSet(s, ex.id, set.id, perSide ? { left: values[i], right: values[i] } : { value: values[i] });
  });
  return s;
}

describe('buildReview', () => {
  it('suggests one step up when every set hits the target', () => {
    let s = startB(); // chin-ups target 5,5,5
    s = logAll(s, 'Chin-ups', [5, 6, 5]);
    const r = buildReview(s, templateB, exerciseById).find((x) => x.exercise.name === 'Chin-ups')!;
    expect(r.outcome).toBe('progressed');
    expect(r.suggested).toEqual([5, 5, 6]);
    expect(r.templateExerciseId).toBe(templateB.exercises[0].id);
  });

  it('keeps the target after a miss, and for exercises not done at all', () => {
    let s = startB();
    s = logAll(s, 'Chin-ups', [5, 4, 5]);
    const review = buildReview(s, templateB, exerciseById);
    const chin = review.find((x) => x.exercise.name === 'Chin-ups')!;
    expect(chin.outcome).toBe('missed');
    expect(chin.suggested).toEqual([5, 5, 5]);
    const crunch = review.find((x) => x.exercise.name === 'Crunch')!;
    expect(crunch.outcome).toBe('not_done');
    expect(crunch.suggested).toEqual([5, 5, 5]);
  });

  it('holds move up by 5 s, per side for unilateral exercises', () => {
    let s = startB();
    s = logAll(s, 'Side plank', [20, 20, 25], true);
    const r = buildReview(s, templateB, exerciseById).find((x) => x.exercise.name === 'Side plank')!;
    expect(r.suggested).toEqual([20, 20, 25]);
  });

  it('never updates the plan for swapped or added exercises', () => {
    let s = startB();
    const rows = s.exercises.find((e) => e.exerciseId === byName('Horizontal rows').id)!;
    s = swapExercise(s, rows.id, byName('Pull-ups'), [5, 5, 5]);
    s = addExercise(s, byName('Push-ups'), [5, 5, 5]);
    s = logAll(s, 'Pull-ups', [5, 5, 5]);
    s = logAll(s, 'Push-ups', [5, 5, 5]);
    const review = buildReview(s, templateB, exerciseById);
    const pull = review.find((x) => x.exercise.name === 'Pull-ups')!;
    const push = review.find((x) => x.exercise.name === 'Push-ups')!;
    expect(pull.outcome).toBe('progressed');
    expect(pull.templateExerciseId).toBeUndefined();
    expect(push.templateExerciseId).toBeUndefined();
  });

  it('does not offer to update a plan row that no longer exists', () => {
    let s = startB();
    s = logAll(s, 'Chin-ups', [5, 5, 5]);
    const edited = { ...templateB, exercises: templateB.exercises.slice(1) };
    const chin = buildReview(s, edited, exerciseById).find((x) => x.exercise.name === 'Chin-ups')!;
    expect(chin.templateExerciseId).toBeUndefined();
  });
});

describe('applyTargets', () => {
  it('updates only the listed rows and copies the arrays', () => {
    const row = templateB.exercises[0];
    const chosen = [6, 6, 7];
    const next = applyTargets(templateB, new Map([[row.id, chosen]]));
    expect(next.exercises[0].target).toEqual([6, 6, 7]);
    expect(next.exercises.slice(1)).toEqual(templateB.exercises.slice(1));
    chosen[0] = 99;
    expect(next.exercises[0].target[0]).toBe(6);
    expect(templateB.exercises[0].target).toEqual([5, 5, 5]);
  });

  it('ignores empty targets', () => {
    const next = applyTargets(templateB, new Map([[templateB.exercises[0].id, []]]));
    expect(next.exercises[0].target).toEqual([5, 5, 5]);
  });
});

it('sameTarget compares values and length', () => {
  expect(sameTarget([5, 5], [5, 5])).toBe(true);
  expect(sameTarget([5, 5], [5, 5, 5])).toBe(false);
  expect(sameTarget([5, 6], [5, 5])).toBe(false);
});
