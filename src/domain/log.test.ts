import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { activitySummary, formatDuration, formatPace, paceSecPerKm } from './activities';
import { currentWeight, pointsInRange, weightId, withMovingAverage } from './weight';
import type { WeightEntry } from './types';
import { db } from '../db/db';
import { deleteWeight, saveActivity, saveWeight } from '../db/log';

const w = (date: string, kg: number, deletedAt: string | null = null): WeightEntry => ({
  id: weightId(date),
  date,
  kg,
  createdAt: '',
  updatedAt: '',
  deletedAt,
});

describe('activities', () => {
  it('calculates pace and formats durations', () => {
    expect(paceSecPerKm(1850, 5)).toBe(370);
    expect(formatPace(370)).toBe('6:10');
    expect(paceSecPerKm(1850, null)).toBeNull();
    expect(formatDuration(1500)).toBe('25 min');
    expect(formatDuration(3930)).toBe('1 h 5 min');
    expect(formatDuration(3600)).toBe('1 h');
    expect(formatDuration(95)).toBe('1 min 35 s');
  });

  it('summarises a run and a yoga session', () => {
    expect(activitySummary({ typeId: 'run', durationSec: 1850, data: { distanceKm: 5 } })).toEqual({
      title: 'Running',
      details: '30 min · 5 km · 6:10 /km',
    });
    expect(activitySummary({ typeId: 'yoga', durationSec: 2700, data: { style: 'Yin' } }).details).toBe('45 min · Yin');
  });
});

describe('weight', () => {
  const entries = [w('2026-12-01', 80), w('2026-12-05', 79), w('2026-12-06', 78.4), w('2026-12-07', 78.9), w('2026-12-08', 70, '2026-12-08')];

  it('current weight is the average of the last 3 entries', () => {
    expect(currentWeight(entries)).toBe(78.8);
    expect(currentWeight([])).toBeNull();
  });

  it('7-day average uses entries in the 7 days up to each date', () => {
    const pts = withMovingAverage(entries);
    expect(pts.map((p) => p.avg)).toEqual([80, 79.5, 79.1, 79.1]);
    expect(pointsInRange(pts, '1M', '2027-01-04').map((p) => p.date)).toEqual(['2026-12-05', '2026-12-06', '2026-12-07']);
    expect(pointsInRange(pts, 'All', '2027-01-04')).toHaveLength(4);
  });

  it('stores one entry per day and moves entries between dates', async () => {
    await db.weights.clear();
    await saveWeight('2026-12-10', 80);
    await saveWeight('2026-12-10', 79.5);
    expect((await db.weights.toArray()).map((x) => [x.id, x.kg])).toEqual([['weight-2026-12-10', 79.5]]);
    await saveWeight('2026-12-11', 79.4, '2026-12-10');
    expect(currentWeight(await db.weights.toArray())).toBe(79.4);
    await deleteWeight('2026-12-11');
    await saveWeight('2026-12-11', 79);
    expect(currentWeight(await db.weights.toArray())).toBe(79);
  });

  it('saves activities', async () => {
    const id = await saveActivity({ date: '2026-12-10', typeId: 'run', durationSec: 1800, data: { distanceKm: 5 } });
    await saveActivity({ date: '2026-12-10', typeId: 'run', durationSec: 1700, data: { distanceKm: 5 } }, id);
    expect((await db.activities.get(id))?.durationSec).toBe(1700);
  });
});
