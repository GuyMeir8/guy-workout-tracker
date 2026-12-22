/**
 * Negatives (superset training): a set is real reps plus negatives, e.g.
 * 3 pull-ups + 2 negatives, written "3+2".
 *
 * Targets never go up on their own. When checking whether a set reached its
 * target, an extra real rep is worth more than any number of negatives.
 */

import type { Exercise, NegativesConfig, SetEntry } from './types';

/** The exercise's negatives settings, or null if it has none (or can't have them). */
export function negativesOf(e: Pick<Exercise, 'kind' | 'unilateral' | 'negatives'> | undefined): NegativesConfig | null {
  if (!e?.negatives || e.kind !== 'reps' || e.unilateral) return null;
  return e.negatives;
}

/** Negatives target for set `index` (0 if none planned). */
export function negTargetForSet(negs: readonly number[] | undefined, index: number): number {
  if (!negs || negs.length === 0) return 0;
  return negs[Math.min(index, negs.length - 1)] ?? 0;
}

/** Negatives list the same length as the reps target (missing sets get 0). */
export function fitNegatives(negs: readonly number[] | undefined, length: number): number[] {
  return Array.from({ length }, (_, i) => negs?.[i] ?? 0);
}

/** One number per (reps, negatives) pair, so pairs can be compared. */
export function negLevel(reps: number, negs: number, max: number): number {
  return reps * (max + 1) + Math.min(Math.max(0, negs), max);
}

/** True if the set reached its target: more real reps, or the same reps and enough negatives. */
export function negSetHit(set: SetEntry | undefined, reps: number, negs: number, max: number): boolean {
  if (!set || typeof set.value !== 'number') return false;
  return negLevel(set.value, set.negatives ?? 0, max) >= negLevel(reps, negs, max);
}

/** True if every planned set reached its reps and negatives. Sets planned as 0 with no negatives are ignored. */
export function hitAllNegTargets(
  target: readonly number[],
  negatives: readonly number[] | undefined,
  sets: readonly SetEntry[],
  max: number,
): boolean {
  const planned = target.map((r, i) => r > 0 || (negatives?.[i] ?? 0) > 0);
  return planned.some(Boolean) && target.every((r, i) => !planned[i] || negSetHit(sets[i], r, negatives?.[i] ?? 0, max));
}

/** "3+2", just "3" when there are no negatives, or "2 neg" when there are only negatives. */
export function formatNegPair(reps: number | null | undefined, negs: number | null | undefined): string {
  const r = typeof reps === 'number' ? String(reps) : '–';
  if (negs && reps === 0) return `${negs} neg`;
  return negs ? `${r}+${negs}` : r;
}

/** "3 × 3+2" or "3+2 · 3+2 · 3+3". */
export function formatNegTarget(target: readonly number[], negatives: readonly number[] | undefined): string {
  if (target.length === 0) return '—';
  const pairs = target.map((r, i) => formatNegPair(r, negTargetForSet(negatives, i)));
  return pairs.every((p) => p === pairs[0]) ? `${pairs.length} × ${pairs[0]}` : pairs.join(' · ');
}

export function formatNegResult(sets: readonly SetEntry[]): string {
  return sets.map((s) => formatNegPair(s.value, s.negatives)).join(' · ');
}

// ---------------------------------------------------------------------------
// Guided negatives: get up, lower slowly, repeat.
// ---------------------------------------------------------------------------

export type NegPhase =
  | { kind: 'up' | 'down'; rep: number; endsAt: number; total: number }
  | { kind: 'done'; rep: number; endsAt: number; total: number };

/** Where a guided run of `count` negatives is at time `now` (all times in ms). */
export function negPhaseAt(startAt: number, count: number, upSec: number, downSec: number, now: number): NegPhase {
  const up = upSec * 1000;
  const down = downSec * 1000;
  const cycle = up + down;
  const end = startAt + count * cycle;
  if (now >= end || count <= 0) return { kind: 'done', rep: count, endsAt: end, total: 0 };
  const rep = Math.floor((now - startAt) / cycle);
  const repStart = startAt + rep * cycle;
  return now < repStart + up
    ? { kind: 'up', rep, endsAt: repStart + up, total: upSec }
    : { kind: 'down', rep, endsAt: repStart + cycle, total: downSec };
}

/** Negatives fully lowered by time `now`. */
export function negativesDoneAt(startAt: number, count: number, upSec: number, downSec: number, now: number): number {
  const cycle = (upSec + downSec) * 1000;
  return Math.max(0, Math.min(count, Math.floor((now - startAt) / cycle)));
}
