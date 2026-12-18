import { describe, expect, it } from 'vitest';
import { formatTarget } from './format';

describe('formatTarget', () => {
  it('collapses equal sets', () => {
    expect(formatTarget([5, 5, 5], 'reps', false)).toBe('3 × 5');
  });
  it('lists uneven sets', () => {
    expect(formatTarget([5, 5, 6], 'reps', false)).toBe('5 · 5 · 6');
  });
  it('adds units and per-side', () => {
    expect(formatTarget([20, 20, 20], 'hold', true)).toBe('3 × 20 s / side');
  });
  it('handles an empty target', () => {
    expect(formatTarget([], 'reps', false)).toBe('—');
  });
});
