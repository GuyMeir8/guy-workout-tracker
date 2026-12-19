import type { Activity, DateKey } from './types';

export interface Run {
  id: string;
  date: DateKey;
  km: number;
  sec: number;
  /** Tie-breaker for two runs on one day. */
  createdAt: string;
}

/** Runs with a distance and a time, oldest first. */
export function runsOf(activities: readonly Activity[]): Run[] {
  return activities
    .filter((a) => !a.deletedAt && a.typeId === 'run' && typeof a.data.distanceKm === 'number' && a.data.distanceKm > 0 && a.durationSec > 0)
    .map((a) => ({ id: a.id, date: a.date, km: a.data.distanceKm as number, sec: a.durationSec, createdAt: a.createdAt }))
    .sort((a, b) => (a.date + a.createdAt < b.date + b.createdAt ? -1 : 1));
}

/** How far a run's distance may be from the chosen distance and still count (5%: 4.75–5.25 km for 5 km). */
export const DISTANCE_TOLERANCE = 0.05;

export interface DistancePoint {
  run: Run;
  /** Time for exactly the chosen distance, from this run's pace. */
  sec: number;
  /** Fastest time up to and including this run. */
  bestSoFar: number;
}

/** Runs close to `km`, with their time adjusted to exactly `km`. */
export function timesForDistance(runs: readonly Run[], km: number, tolerance = DISTANCE_TOLERANCE): DistancePoint[] {
  let best = Infinity;
  return runs
    .filter((r) => Math.abs(r.km - km) <= km * tolerance + 1e-9)
    .map((run) => {
      const sec = Math.round((run.sec * km) / run.km);
      best = Math.min(best, sec);
      return { run, sec, bestSoFar: best };
    });
}

export interface LongestPoint {
  run: Run;
  /** Longest distance up to and including this run (within the period). */
  bestSoFar: number;
}

/** Runs from `since` (or all), each with the longest distance so far. */
export function longestSince(runs: readonly Run[], since: DateKey | null): LongestPoint[] {
  let best = 0;
  return runs
    .filter((r) => !since || r.date >= since)
    .map((run) => {
      best = Math.max(best, run.km);
      return { run, bestSoFar: best };
    });
}

/** 1805 → "30:05", 3725 → "1:02:05" */
export function formatTime(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const DEFAULT_RUN_DISTANCES = [5, 10];
