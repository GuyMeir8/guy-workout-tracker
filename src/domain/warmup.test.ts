import { describe, expect, it } from 'vitest';
import { warmupPhaseAt, warmupPhases } from './warmup';

describe('warm-up timer', () => {
  const at = (sec: number, perSide: boolean) => {
    const p = warmupPhaseAt(warmupPhases(1000, 30, perSide), 1000 + sec * 1000);
    return p.side ? `${p.kind} ${p.side}` : p.kind;
  };

  it('per side: ready, left, switch, right, done', () => {
    expect(at(0, true)).toBe('ready left');
    expect(at(3, true)).toBe('hold left');
    expect(at(32.9, true)).toBe('hold left');
    expect(at(33, true)).toBe('switch right');
    expect(at(38, true)).toBe('hold right');
    expect(at(67.9, true)).toBe('hold right');
    expect(at(68, true)).toBe('done');
  });

  it('plain seconds: ready, one hold, done', () => {
    expect(at(2.9, false)).toBe('ready');
    expect(at(3, false)).toBe('hold');
    expect(at(33, false)).toBe('done');
  });

  it('is done after a long time away', () => {
    expect(at(9999, true)).toBe('done');
  });
});
