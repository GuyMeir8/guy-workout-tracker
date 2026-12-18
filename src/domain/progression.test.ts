import { describe, expect, it } from 'vitest';
import {
  hitAllTargets,
  incrementTarget,
  suggestNextTarget,
  type SetResult,
} from './progression';

const reps = { unilateral: false, step: 1 };
const holds = { unilateral: false, step: 5 };
const perSide = { unilateral: true, step: 1 };

/** Logs every set exactly at target (bilateral). */
const asPlanned = (target: number[]): SetResult[] => target.map((value) => ({ value }));

/** Simulates n sessions in a row where every set is done exactly as planned. */
function progress(start: number[], sessions: number, step: number): number[][] {
  const seen = [start];
  let target = start;
  for (let i = 0; i < sessions; i++) {
    target = suggestNextTarget(target, asPlanned(target), { unilateral: false, step }).target;
    seen.push(target);
  }
  return seen;
}

describe('incrementTarget', () => {
  it('adds to the last set below the highest value', () => {
    expect(incrementTarget([4, 4, 5], 1)).toEqual([4, 5, 5]);
    expect(incrementTarget([4, 5, 5], 1)).toEqual([5, 5, 5]);
  });

  it('adds to the final set when all sets are equal', () => {
    expect(incrementTarget([4, 4, 4], 1)).toEqual([4, 4, 5]);
    expect(incrementTarget([7], 1)).toEqual([8]);
  });

  it('handles uneven targets', () => {
    expect(incrementTarget([5, 4, 4], 1)).toEqual([5, 4, 5]);
    expect(incrementTarget([5, 4, 5], 1)).toEqual([5, 5, 5]);
  });

  it('does not change the input array', () => {
    const t = [4, 4, 4];
    incrementTarget(t, 1);
    expect(t).toEqual([4, 4, 4]);
  });

  it('returns an empty target unchanged', () => {
    expect(incrementTarget([], 1)).toEqual([]);
  });
});

describe('suggestNextTarget: reps', () => {
  it('follows 4,4,4 → 4,4,5 → 4,5,5 → 5,5,5 → 5,5,6 → 5,6,6 → 6,6,6', () => {
    expect(progress([4, 4, 4], 6, 1)).toEqual([
      [4, 4, 4],
      [4, 4, 5],
      [4, 5, 5],
      [5, 5, 5],
      [5, 5, 6],
      [5, 6, 6],
      [6, 6, 6],
    ]);
  });

  it('keeps the target when any set is missed', () => {
    const r = suggestNextTarget([4, 4, 5], [{ value: 4 }, { value: 4 }, { value: 4 }], reps);
    expect(r).toEqual({ target: [4, 4, 5], progressed: false });
  });

  it('keeps the target when fewer sets were done than planned', () => {
    const r = suggestNextTarget([4, 4, 4], [{ value: 6 }, { value: 6 }], reps);
    expect(r.progressed).toBe(false);
    expect(r.target).toEqual([4, 4, 4]);
  });

  it('treats a set with no value as missed', () => {
    const r = suggestNextTarget([4, 4, 4], [{ value: 4 }, { value: null }, { value: 4 }], reps);
    expect(r.progressed).toBe(false);
  });

  it('beating the target still moves it by only one step', () => {
    const r = suggestNextTarget([4, 4, 4], [{ value: 6 }, { value: 6 }, { value: 5 }], reps);
    expect(r).toEqual({ target: [4, 4, 5], progressed: true });
  });

  it('ignores extra sets beyond the plan', () => {
    const r = suggestNextTarget([4, 4], [{ value: 4 }, { value: 4 }, { value: 1 }], reps);
    expect(r.target).toEqual([4, 5]);
  });

  it('uses a custom step size', () => {
    const r = suggestNextTarget([10, 10], asPlanned([10, 10]), { unilateral: false, step: 2 });
    expect(r.target).toEqual([10, 12]);
  });

  it('never progresses an empty target', () => {
    expect(suggestNextTarget([], [], reps)).toEqual({ target: [], progressed: false });
  });
});

describe('suggestNextTarget: timed holds', () => {
  it('follows 20,20,20 → 20,20,25 → 20,25,25 → 25,25,25 → 25,25,30', () => {
    expect(progress([20, 20, 20], 4, holds.step)).toEqual([
      [20, 20, 20],
      [20, 20, 25],
      [20, 25, 25],
      [25, 25, 25],
      [25, 25, 30],
    ]);
  });

  it('keeps the target if a hold is a second short', () => {
    const r = suggestNextTarget([20, 20, 25], [{ value: 20 }, { value: 20 }, { value: 24 }], holds);
    expect(r.target).toEqual([20, 20, 25]);
  });
});

describe('suggestNextTarget: unilateral', () => {
  it('progresses when both sides hit every set', () => {
    const sets = [
      { left: 4, right: 4 },
      { left: 4, right: 4 },
      { left: 4, right: 5 },
    ];
    expect(suggestNextTarget([4, 4, 4], sets, perSide)).toEqual({
      target: [4, 4, 5],
      progressed: true,
    });
  });

  it('keeps the target when one side misses', () => {
    const sets = [
      { left: 4, right: 4 },
      { left: 4, right: 3 },
      { left: 5, right: 5 },
    ];
    expect(suggestNextTarget([4, 4, 4], sets, perSide).progressed).toBe(false);
  });

  it('keeps the target when one side is not logged', () => {
    const sets = [
      { left: 4, right: 4 },
      { left: 4, right: 4 },
      { left: 4, right: null },
    ];
    expect(suggestNextTarget([4, 4, 4], sets, perSide).progressed).toBe(false);
  });

  it('ignores a bilateral value for a unilateral exercise', () => {
    expect(hitAllTargets([4], [{ value: 10 }], true)).toBe(false);
  });

  it('runs the full sequence for a unilateral hold', () => {
    let target = [20, 20, 20];
    const seen = [target];
    for (let i = 0; i < 3; i++) {
      const sets = target.map((t) => ({ left: t, right: t }));
      target = suggestNextTarget(target, sets, { unilateral: true, step: 5 }).target;
      seen.push(target);
    }
    expect(seen).toEqual([
      [20, 20, 20],
      [20, 20, 25],
      [20, 25, 25],
      [25, 25, 25],
    ]);
  });
});
