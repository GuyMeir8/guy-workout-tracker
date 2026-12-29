import { describe, expect, it } from 'vitest';
import {
  addExercise,
  addSet,
  allSetsDone,
  halfDoneSide,
  isSetDone,
  toggleWarmupSide,
  clearSet,
  createSession,
  defaultTargetFor,
  finishSession,
  formatResult,
  isSetLogged,
  lastResultFor,
  logSet,
  loggedSetCount,
  removeExercise,
  removeSet,
  swapExercise,
  targetForSet,
  toggleWarmup,
} from './session';
import { buildSeed } from '../db/seed';
import type { Exercise, Session } from './types';

const { exercises, templates } = buildSeed();
const exerciseById = new Map(exercises.map((e) => [e.id, e]));
const byName = (name: string) => exercises.find((e) => e.name === name)!;
const templateB = templates.find((t) => t.code === 'B')!;

function startB(at = '2026-12-20T05:00:00.000Z'): Session {
  return createSession({ template: templateB, exerciseById, date: at.slice(0, 10), now: at });
}

describe('createSession', () => {
  it('copies the workout exercises, targets and an empty set per planned set', () => {
    const s = startB();
    expect(s.status).toBe('in_progress');
    expect(s.templateId).toBe(templateB.id);
    expect(s.exercises.map((e) => e.exerciseId)).toEqual(templateB.exercises.map((e) => e.exerciseId));
    for (const [i, e] of s.exercises.entries()) {
      expect(e.target).toEqual(templateB.exercises[i].target);
      expect(e.sets).toHaveLength(e.target.length);
      expect(e.sets.some(isSetLogged)).toBe(false);
    }
  });

  it('does not share target arrays with the workout', () => {
    const s = startB();
    s.exercises[0].target[0] = 99;
    expect(templateB.exercises[0].target[0]).not.toBe(99);
  });
});

describe('logging sets', () => {
  it('logs, edits and clears a set', () => {
    let s = startB();
    const ex = s.exercises[0];
    s = logSet(s, ex.id, ex.sets[1].id, { value: 6 });
    expect(s.exercises[0].sets[1].value).toBe(6);
    expect(loggedSetCount(s)).toBe(1);
    s = logSet(s, ex.id, ex.sets[1].id, { value: 7 });
    expect(s.exercises[0].sets[1].value).toBe(7);
    s = clearSet(s, ex.id, ex.sets[1].id);
    expect(isSetLogged(s.exercises[0].sets[1])).toBe(false);
  });

  it('logs left and right for a per-side exercise', () => {
    let s = startB();
    const plank = s.exercises.find((e) => e.exerciseId === byName('Side plank').id)!;
    s = logSet(s, plank.id, plank.sets[0].id, { left: 25, right: 20 });
    const set = s.exercises.find((e) => e.id === plank.id)!.sets[0];
    expect(set).toMatchObject({ left: 25, right: 20 });
    expect(set.value).toBeUndefined();
  });

  it('logs and undoes one side at a time', () => {
    let s = startB();
    const plank = s.exercises.find((e) => e.exerciseId === byName('Side plank').id)!;
    s = { ...s, exercises: [{ ...plank, target: [20], sets: [plank.sets[0]] }] };
    const set = () => s.exercises[0].sets[0];
    s = logSet(s, plank.id, set().id, { left: 25 });
    expect(set()).toEqual({ id: set().id, left: 25 });
    expect(halfDoneSide(set())).toBe('left');
    expect(isSetDone(set())).toBe(false);
    expect(allSetsDone(s)).toBe(false);
    s = logSet(s, plank.id, set().id, { right: 20 });
    expect(set()).toEqual({ id: set().id, left: 25, right: 20 });
    expect(allSetsDone(s)).toBe(true);
    s = clearSet(s, plank.id, set().id, 'left');
    expect(set()).toEqual({ id: set().id, right: 20 });
    s = clearSet(s, plank.id, set().id, 'right');
    expect(set()).toEqual({ id: set().id });
  });

  it('does not change the original session', () => {
    const s = startB();
    logSet(s, s.exercises[0].id, s.exercises[0].sets[0].id, { value: 5 });
    expect(loggedSetCount(s)).toBe(0);
  });

  it('adds and removes sets', () => {
    let s = startB();
    const ex = s.exercises[0];
    s = addSet(s, ex.id);
    expect(s.exercises[0].sets).toHaveLength(4);
    s = removeSet(s, ex.id, ex.sets[0].id);
    expect(s.exercises[0].sets).toHaveLength(3);
    expect(s.exercises[0].sets[0].id).toBe(ex.sets[1].id);
  });
});

describe('changing exercises for this session only', () => {
  const pullup = byName('Pull-ups');

  it('adds an exercise with its own target', () => {
    const s = addExercise(startB(), pullup, [4, 4]);
    const added = s.exercises.at(-1)!;
    expect(added).toMatchObject({ exerciseId: pullup.id, target: [4, 4] });
    expect(added.templateExerciseId).toBeUndefined();
    expect(added.sets).toHaveLength(2);
  });

  it('swaps an exercise and remembers the original', () => {
    let s = startB();
    const chin = s.exercises[0];
    s = logSet(s, chin.id, chin.sets[0].id, { value: 5 });
    s = swapExercise(s, chin.id, pullup, [3, 3, 3]);
    const swapped = s.exercises[0];
    expect(swapped).toMatchObject({
      exerciseId: pullup.id,
      swappedFromExerciseId: byName('Chin-ups').id,
      templateExerciseId: chin.templateExerciseId,
      target: [3, 3, 3],
    });
    expect(swapped.sets.some(isSetLogged)).toBe(false);
  });

  it('swapping back to the original clears the swap', () => {
    let s = startB();
    const chin = s.exercises[0];
    s = swapExercise(s, chin.id, pullup, [3, 3, 3]);
    s = swapExercise(s, chin.id, byName('Chin-ups'), [5, 5, 5]);
    expect(s.exercises[0].swappedFromExerciseId).toBeUndefined();
  });

  it('removes an exercise', () => {
    const s = startB();
    expect(removeExercise(s, s.exercises[0].id).exercises).toHaveLength(s.exercises.length - 1);
  });
});

describe('other session changes', () => {
  it('ticks warm-up items on and off', () => {
    let s = startB();
    const item = templateB.warmup[0].id;
    s = toggleWarmup(s, item);
    expect(s.warmupDone).toEqual([item]);
    s = toggleWarmup(s, item);
    expect(s.warmupDone).toEqual([]);
  });

  it('ticks warm-up items one side at a time', () => {
    let s = toggleWarmupSide(startB(), 'calf', 'left');
    expect(s.warmupDone).toEqual(['calf:left']);
    s = toggleWarmupSide(s, 'calf', 'right');
    expect(s.warmupDone).toEqual(['calf']);
    s = toggleWarmupSide(s, 'calf', 'left');
    expect(s.warmupDone).toEqual(['calf:right']);
    expect(toggleWarmupSide(s, 'calf', 'right').warmupDone).toEqual([]);
  });

  it('finishes a session', () => {
    const s = finishSession(startB(), '2026-12-20T06:00:00.000Z');
    expect(s).toMatchObject({ status: 'completed', finishedAt: '2026-12-20T06:00:00.000Z' });
  });
});

describe('targetForSet', () => {
  it('uses the planned value, or the last one for extra sets', () => {
    expect(targetForSet([4, 4, 5], 2)).toBe(5);
    expect(targetForSet([4, 4, 5], 4)).toBe(5);
    expect(targetForSet([], 0)).toBe(0);
  });
});

describe('defaultTargetFor', () => {
  it("uses the exercise's target from a workout", () => {
    expect(defaultTargetFor(byName('Push-ups'), templates)).toEqual([5, 5, 5]);
  });
  it('falls back to a placeholder by type', () => {
    const hold: Exercise = { ...byName('Hollow body hold'), id: 'not-in-any-workout' };
    expect(defaultTargetFor(hold, templates)).toEqual([20, 20, 20]);
  });
});

describe('lastResultFor', () => {
  const chinId = byName('Chin-ups').id;

  function logged(at: string, values: number[]): Session {
    let s = startB(at);
    const chin = s.exercises[0];
    values.forEach((v, i) => (s = logSet(s, chin.id, chin.sets[i].id, { value: v })));
    return s;
  }

  it('returns the logged sets from the most recent other session', () => {
    const older = logged('2026-12-13T05:00:00.000Z', [4, 4, 4]);
    const newer = logged('2026-12-16T05:00:00.000Z', [5, 5]);
    const current = logged('2026-12-20T05:00:00.000Z', [6]);
    const last = lastResultFor(chinId, [older, current, newer], current.id);
    expect(last?.date).toBe('2026-12-16');
    expect(last?.sets.map((s) => s.value)).toEqual([5, 5]);
  });

  it('skips sessions where the exercise was not logged, and deleted sessions', () => {
    const older = logged('2026-12-13T05:00:00.000Z', [4, 4, 4]);
    const empty = startB('2026-12-15T05:00:00.000Z');
    const deleted = { ...logged('2026-12-16T05:00:00.000Z', [9]), deletedAt: '2026-12-16T07:00:00.000Z' };
    expect(lastResultFor(chinId, [older, empty, deleted])?.date).toBe('2026-12-13');
  });

  it('returns null when never done', () => {
    expect(lastResultFor(chinId, [])).toBeNull();
  });
});

describe('formatResult', () => {
  it('formats both kinds', () => {
    expect(formatResult([{ id: 'a', value: 5 }, { id: 'b', value: 6 }], false)).toBe('5 · 6');
    expect(formatResult([{ id: 'a', left: 5, right: 4 }], true)).toBe('5/4');
  });
});
