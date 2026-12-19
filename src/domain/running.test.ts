import { describe, expect, it } from 'vitest';
import { distanceOptions, formatTime, longestSince, roundDistance, runsOf, timesForDistance } from './running';
import type { Activity } from './types';

const run = (date: string, km: number | null, sec: number, typeId = 'run', deletedAt: string | null = null): Activity => ({
  id: `${date}-${km}`,
  date,
  typeId,
  durationSec: sec,
  data: km === null ? {} : { distanceKm: km },
  createdAt: `${date}T06:00:00.000Z`,
  updatedAt: '',
  deletedAt,
});

const runs = runsOf([
  run('2026-12-10', 5.2, 1872),
  run('2026-11-01', 5, 1950),
  run('2026-11-20', 10, 4000),
  run('2026-11-25', 7, 2800),
  run('2026-12-01', null, 1800),
  run('2026-12-02', 5, 1700, 'yoga'),
  run('2026-12-03', 5, 1500, 'run', '2026-12-03'),
  run('2026-12-12', 4.9, 1800),
]);

describe('running progress', () => {
  it('keeps runs with a distance, oldest first', () => {
    expect(runs.map((r) => r.date)).toEqual(['2026-11-01', '2026-11-20', '2026-11-25', '2026-12-10', '2026-12-12']);
  });

  it('times for a distance: close runs only, adjusted to the exact distance', () => {
    const pts = timesForDistance(runs, 5);
    expect(pts.map((p) => [p.run.date, p.sec, p.bestSoFar])).toEqual([
      ['2026-11-01', 1950, 1950],
      ['2026-12-10', 1800, 1800],
      ['2026-12-12', 1837, 1800],
    ]);
    expect(timesForDistance(runs, 10).map((p) => p.sec)).toEqual([4000]);
  });

  it('longest run since a date', () => {
    expect(longestSince(runs, '2026-11-21').map((p) => [p.run.km, p.bestSoFar])).toEqual([
      [7, 7],
      [5.2, 7],
      [4.9, 7],
    ]);
    expect(longestSince(runs, null).at(-1)?.bestSoFar).toBe(10);
  });

  it('formats times', () => {
    expect(formatTime(1805)).toBe('30:05');
    expect(formatTime(3725)).toBe('1:02:05');
  });
});

describe('distance options', () => {
  it('rounds a run to a distance', () => {
    expect([roundDistance(6.1), roundDistance(12.3), roundDistance(15.8), roundDistance(3.24)]).toEqual([6, 12.5, 16, 3.2]);
  });

  it("adds every distance actually run to the user's own", () => {
    const rs = runsOf([run('2026-12-01', 6.1, 2200), run('2026-12-03', 5.9, 2150), run('2026-12-05', 5.1, 1800), run('2026-12-07', 12.1, 4500)]);
    expect(distanceOptions(rs, [5, 10])).toEqual([
      { km: 5, count: 1, saved: true },
      { km: 6, count: 2, saved: false },
      { km: 10, count: 0, saved: true },
      { km: 12, count: 1, saved: false },
    ]);
  });
});
