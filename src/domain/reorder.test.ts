import { describe, expect, it } from 'vitest';
import { dropIndex, shiftFor } from './reorder';

const middles = [25, 85, 145, 205]; // four 50px items, 10px apart

describe('dropIndex', () => {
  it('stays put when barely moved', () => {
    expect(dropIndex(middles, 1, 90)).toBe(1);
  });
  it('moves down past items whose middle it crosses', () => {
    expect(dropIndex(middles, 0, 150)).toBe(2);
    expect(dropIndex(middles, 0, 500)).toBe(3);
  });
  it('moves up', () => {
    expect(dropIndex(middles, 3, 80)).toBe(1);
    expect(dropIndex(middles, 3, -40)).toBe(0);
  });
});

describe('shiftFor', () => {
  it('moves the items in between out of the way', () => {
    expect([0, 1, 2, 3].map((i) => shiftFor(i, 0, 2))).toEqual([0, -1, -1, 0]);
    expect([0, 1, 2, 3].map((i) => shiftFor(i, 3, 1))).toEqual([0, 1, 1, 0]);
    expect([0, 1, 2, 3].map((i) => shiftFor(i, 2, 2))).toEqual([0, 0, 0, 0]);
  });
});
