import { describe, expect, it } from 'vitest';
import { averageSteps, formatSteps, stepsBars, stepsRangeStart } from './steps';
import type { StepsEntry } from './types';

const e = (date: string, steps: number, deleted = false): StepsEntry => ({
  id: `steps-${date}`,
  date,
  steps,
  createdAt: '',
  updatedAt: '',
  deletedAt: deleted ? 'x' : null,
});

describe('steps', () => {
  it('shows a bar per day for the last week, empty days as 0', () => {
    const bars = stepsBars([e('2026-12-20', 8000), e('2026-12-21', 10000), e('2026-12-18', 5000, true)], '1W', '2026-12-21');
    expect(bars).toHaveLength(7);
    expect(bars[0].start).toBe('2026-12-15');
    expect(bars.at(-2)).toEqual({ start: '2026-12-20', steps: 8000, days: 1 });
    expect(bars.find((b) => b.start === '2026-12-18')!.steps).toBe(0);
  });

  it('averages logged days per week for 3 months', () => {
    const bars = stepsBars([e('2026-12-14', 6000), e('2026-12-16', 10000)], '3M', '2026-12-21');
    const week = bars.find((b) => b.start === '2026-12-14')!;
    expect(week).toEqual({ start: '2026-12-14', steps: 8000, days: 2 });
    expect(bars.at(-1)!.start).toBe('2026-12-21'); // this week (Monday)
  });

  it('averages a period', () => {
    const list = [e('2026-12-01', 4000), e('2026-12-10', 8000), e('2026-11-01', 99999)];
    expect(averageSteps(list, stepsRangeStart('1M', '2026-12-21'), '2026-12-21')).toBe(6000);
    expect(averageSteps([], '2026-12-01', '2026-12-21')).toBeNull();
  });

  it('formats with a thousands separator', () => {
    expect(formatSteps(12345)).toBe('12,345');
  });
});
