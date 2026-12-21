import { describe, expect, it } from 'vitest';
import {
  formatNegTarget,
  negativesDoneAt,
  negativesOf,
  negPhaseAt,
  negSetHit,
  suggestNegTarget,
} from './negatives';

const sets = (...pairs: [number, number][]) => pairs.map(([value, negatives], i) => ({ id: String(i), value, negatives }));

describe('suggestNegTarget', () => {
  it('adds one negative to one set when every set is hit', () => {
    expect(suggestNegTarget([3, 3, 3], [2, 2, 2], sets([3, 2], [3, 2], [3, 2]), 4)).toEqual({
      target: [3, 3, 3],
      negatives: [2, 2, 3],
      progressed: true,
    });
  });

  it('turns max negatives into a real rep with 0 negatives', () => {
    expect(suggestNegTarget([3, 3, 3], [4, 4, 4], sets([3, 4], [3, 4], [3, 4]), 4)).toEqual({
      target: [3, 3, 4],
      negatives: [4, 4, 0],
      progressed: true,
    });
  });

  it('fills the lower sets first', () => {
    const r = suggestNegTarget([3, 3, 4], [4, 4, 0], sets([3, 4], [3, 4], [4, 0]), 4);
    expect(r.target).toEqual([3, 4, 4]);
    expect(r.negatives).toEqual([4, 0, 0]);
  });

  it('keeps the target when a set is missed', () => {
    const r = suggestNegTarget([3, 3], [2, 2], sets([3, 2], [3, 1]), 4);
    expect(r).toEqual({ target: [3, 3], negatives: [2, 2], progressed: false });
  });

  it('counts an extra real rep as a hit', () => {
    expect(negSetHit({ id: 'a', value: 4, negatives: 0 }, 3, 2, 4)).toBe(true);
    expect(negSetHit({ id: 'a', value: 3, negatives: 9 }, 4, 0, 4)).toBe(false);
  });

  it('starts negatives at 0 when none were planned', () => {
    const r = suggestNegTarget([3], undefined, sets([3, 0]), 4);
    expect(r.negatives).toEqual([1]);
  });
});

describe('negatives helpers', () => {
  it('formats targets', () => {
    expect(formatNegTarget([3, 3, 3], [2, 2, 2])).toBe('3 × 3+2');
    expect(formatNegTarget([3, 3, 4], [4, 4, 0])).toBe('3+4 · 3+4 · 4');
  });

  it('only allows negatives on reps exercises done with both sides', () => {
    const n = { max: 4, upSec: 5, downSec: 15 };
    expect(negativesOf({ kind: 'reps', unilateral: false, negatives: n })).toBe(n);
    expect(negativesOf({ kind: 'hold', unilateral: false, negatives: n })).toBeNull();
    expect(negativesOf({ kind: 'reps', unilateral: true, negatives: n })).toBeNull();
    expect(negativesOf({ kind: 'reps', unilateral: false })).toBeNull();
  });

  it('walks through up and down phases', () => {
    const at = (s: number) => negPhaseAt(0, 2, 5, 15, s * 1000);
    expect(at(0)).toMatchObject({ kind: 'up', rep: 0, endsAt: 5000 });
    expect(at(5)).toMatchObject({ kind: 'down', rep: 0, endsAt: 20000 });
    expect(at(21)).toMatchObject({ kind: 'up', rep: 1, endsAt: 25000 });
    expect(at(40)).toMatchObject({ kind: 'done', rep: 2 });
    expect(negativesDoneAt(0, 2, 5, 15, 19000)).toBe(0);
    expect(negativesDoneAt(0, 2, 5, 15, 30000)).toBe(1);
    expect(negativesDoneAt(0, 2, 5, 15, 99000)).toBe(2);
  });
});
