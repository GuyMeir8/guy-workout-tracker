import { describe, expect, it } from 'vitest';
import { workoutsCsv } from './csv';
import { removeTemplateExercise } from './editing';
import { exerciseHistory, loggedExerciseCounts } from './progress';
import { applyTargets, buildReview } from './review';
import {
  addToRound,
  copyLastRound,
  endsSuperset,
  formatStep,
  moveInRound,
  planSummary,
  removeRound,
  roundsOf,
  setStep,
  splitSupersetIntoRounds,
  withMode,
} from './rounds';
import { createSession, defaultTargetFor, finishSession, lastResultForRow, loggedSetCount, logSet, removeExercise, swapInRound } from './session';
import { nextInSuperset, nextRoundStart } from './superset';
import type { Exercise, Session, WorkoutTemplate } from './types';

const now = '2026-12-22T08:00:00.000Z';
const ex = (id: string, extra: Partial<Exercise> = {}): Exercise => ({
  id, name: id, kind: 'reps', unilateral: false, step: 1, archived: false, createdAt: now, updatedAt: now, ...extra,
});
const pull = ex('pull'); // negatives not switched on for the exercise itself
const chin = ex('chin');
const row = ex('row');
const hang = ex('hang', { kind: 'hold', step: 5 });
const byId = new Map([pull, chin, row, hang].map((e) => [e.id, e]));

const base: WorkoutTemplate = {
  id: 't', code: 'A', name: 'Pull', warmup: [], createdAt: now, updatedAt: now,
  exercises: [{ id: 'o1', exerciseId: 'row', target: [8, 8] }],
};
/** Set 1: 5 pull, 4 chin, 3 negatives. Set 2: 4 pull, 20 s hang. Then rows. */
function plan(): WorkoutTemplate {
  let t = addToRound(base, 1, 'pull', 5);
  t = addToRound(t, 1, 'chin', 4);
  t = addToRound(t, 1, 'pull', 3);
  t = setStep(t, t.exercises[2].id, withMode({ target: [3] }, 'negatives'));
  t = addToRound(t, 2, 'pull', 4);
  return addToRound(t, 2, 'hang', 20);
}
const shape = (t: { exercises: { exerciseId: string; round?: number; supersetWithPrev?: boolean }[] }) =>
  t.exercises.map((r) => `${r.round ?? '-'}${r.supersetWithPrev ? '+' : ' '}${r.exerciseId}`);
const start = (t: WorkoutTemplate, at = now) => createSession({ template: t, exerciseById: byId, date: at.slice(0, 10), now: at });
/** Logs exactly the target of every set row, except the rows in `skip`. */
function logRounds(s: Session, skip: number[] = []): Session {
  s.exercises.forEach((r, i) => {
    if (!r.round || skip.includes(i)) return;
    s = logSet(s, r.id, r.sets[0].id, { value: r.target[0], ...(r.negatives ? { negatives: r.negatives[0] } : {}) });
  });
  return s;
}

describe('editing sets one by one', () => {
  it('keeps sets first, numbered and linked', () => {
    const t = plan();
    expect(shape(t)).toEqual(['1 pull', '1+chin', '1+pull', '2 pull', '2+hang', '- row']);
    expect(t.exercises.slice(0, 5).map((r) => formatStep(byId.get(r.exerciseId)!, r))).toEqual([
      '5', '4', '3 negatives', '4', '20 s',
    ]);
    expect(planSummary(t)).toBe('2 sets · 4 exercises');
    expect(base.exercises).toHaveLength(1);
  });

  it('copies the last set with its own ids and numbers', () => {
    const t = copyLastRound(plan());
    const [, second, third] = roundsOf(t.exercises);
    expect(third.rows.map((r) => r.target)).toEqual([[4], [20]]);
    expect(new Set(t.exercises.map((r) => r.id)).size).toBe(t.exercises.length);
    const changed = setStep(t, third.rows[0].id, { target: [2] });
    expect(changed.exercises.find((r) => r.id === second.rows[0].id)!.target).toEqual([4]);
  });

  it('repairs numbers and links after moving and removing', () => {
    const t = plan();
    expect(shape(moveInRound(t, 1, 0, 1))).toEqual(['1 chin', '1+pull', '1+pull', '2 pull', '2+hang', '- row']);
    expect(shape(removeRound(t, 1))).toEqual(['1 pull', '1+hang', '- row']);
    expect(shape(removeTemplateExercise(t, t.exercises[3].id))[3]).toBe('2 hang');
    expect(shape(removeRound(removeRound(t, 1), 1))).toEqual(['- row']);
  });

  it('splits an ordinary superset into sets', () => {
    const t: WorkoutTemplate = {
      ...base,
      exercises: [
        { id: 'a', exerciseId: 'pull', target: [5, 4, 3] },
        { id: 'b', exerciseId: 'chin', target: [4, 4], supersetWithPrev: true },
        { id: 'c', exerciseId: 'row', target: [8] },
      ],
    };
    expect(endsSuperset(t.exercises, 1)).toBe(true);
    expect(endsSuperset(t.exercises, 0)).toBe(false);
    const s = splitSupersetIntoRounds(t, 'b', byId);
    expect(shape(s)).toEqual(['1 pull', '1+chin', '2 pull', '2+chin', '3 pull', '- row']);
    expect(s.exercises.map((r) => r.target)).toEqual([[5], [4], [4], [4], [3], [8]]);
    expect(s.exercises.some((r) => ['a', 'b'].includes(r.id))).toBe(false);
  });

  it('is not used as the default target of an ordinary exercise', () => {
    expect(defaultTargetFor(pull, [plan()])).toEqual([5, 5, 5]);
  });
});

describe('a workout with sets', () => {
  it('copies the sets and knows what comes next', () => {
    const s = start(plan());
    expect(shape(s)).toEqual(shape(plan()));
    expect(s.exercises[2]).toMatchObject({ target: [0], negatives: [3] });
    expect(nextInSuperset(s, s.exercises[0].id)).toBe(s.exercises[1]);
    expect(nextRoundStart(s, s.exercises[0].id)).toBeUndefined();
    expect(nextInSuperset(s, s.exercises[2].id)).toBeUndefined();
    expect(nextRoundStart(s, s.exercises[2].id)).toBe(s.exercises[3]);
    expect(nextRoundStart(s, s.exercises[4].id)).toBeUndefined();
    expect(shape(removeExercise(s, s.exercises[0].id))[0]).toBe('1 chin');
  });

  it('counts a set once, however many exercises it has', () => {
    let s = logRounds(start(plan()));
    expect(loggedSetCount(s)).toBe(2);
    s = logSet(s, s.exercises[5].id, s.exercises[5].sets[0].id, { value: 8 });
    expect(loggedSetCount(s)).toBe(3);
  });

  it('swaps one exercise, keeping the number when it is counted the same way', () => {
    const s = start(plan());
    expect(swapInRound(s, s.exercises[2].id, pull, chin, 9).exercises[2]).toMatchObject({
      exerciseId: 'chin', target: [0], negatives: [3], round: 1, supersetWithPrev: true,
    });
    const hold = swapInRound(s, s.exercises[2].id, pull, hang, 15).exercises[2];
    expect(hold.target).toEqual([15]);
    expect(hold.negatives).toBeUndefined();
  });

  it('keeps every target as it was and tells which ones were hit', () => {
    const t = plan();
    const r = buildReview(logRounds(start(t), [3]), t, byId);
    expect(r.map((x) => x.outcome)).toEqual(['hit', 'hit', 'hit', 'not_done', 'hit', 'not_done']);
    expect(r.map((x) => x.next)).toEqual(t.exercises.map((x) => x.target));
    expect(r[2].nextNegatives).toEqual([3]);
    expect(r[0].nextNegatives).toBeUndefined();
  });

  it('misses a negatives row when fewer were done', () => {
    const t = plan();
    let s = logRounds(start(t));
    s = logSet(s, s.exercises[2].id, s.exercises[2].sets[0].id, { value: 0, negatives: 2 });
    expect(buildReview(s, t, byId)[2].outcome).toBe('missed');
  });

  it('writes a changed target back to its own set', () => {
    const t = plan();
    const id = t.exercises[2].id;
    const next = applyTargets(t, new Map([[id, [0]]]), new Map([[id, [4]]]));
    expect(shape(next)).toEqual(shape(t));
    expect(next.exercises[2]).toMatchObject({ target: [0], negatives: [4] });
  });

  it('shows the last result of the same row', () => {
    const t = plan();
    const old = logRounds(start(t, '2026-12-20T08:00:00.000Z'));
    const s = start(t);
    expect(lastResultForRow(s.exercises[3], [old, s], s.id)?.sets.map((x) => x.value)).toEqual([4]);
    expect(lastResultForRow(s.exercises[2], [old, s], s.id)?.sets[0].negatives).toBe(3);
    const added = start(addToRound(t, 2, 'chin', 6));
    expect(lastResultForRow(added.exercises[5], [old], added.id)?.sets.map((x) => x.value)).toEqual([4]);
  });

  it('charts real reps only and exports negatives as negatives', () => {
    const s = finishSession(logRounds(start(plan())));
    expect(exerciseHistory('pull', false, [s])[0]).toMatchObject({ total: 9, targetTotal: 9, best: 5 });
    const onlyNegatives = finishSession(logRounds(start(plan()), [0, 1, 3, 4]));
    expect(exerciseHistory('pull', false, [onlyNegatives])).toEqual([]);
    expect(loggedExerciseCounts([onlyNegatives]).size).toBe(0);
    expect(workoutsCsv([s], [...byId.values()], [plan()])).toContain('pull,negatives,1,3,3,,,yes');
  });
});
