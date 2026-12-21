/**
 * Negatives (superset training): a set is real reps plus negatives, e.g.
 * 3 pull-ups + 2 negatives, written "3+2".
 *
 * Progression climbs one small step at a time: +1 negative on one set when
 * every set hits its target; once a set has the most negatives allowed, its
 * next step is +1 real rep with negatives back to 0.
 * With max 4: 3+2 → 3+3 → 3+4 → 4+0 → 4+1 …
 */

import { incrementTarget } from './progression';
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

/** One number per (reps, negatives) pair, so pairs can be compared and stepped. */
export function negLevel(reps: number, negs: number, max: number): number {
  return reps * (max + 1) + Math.min(Math.max(0, negs), max);
}

export function fromNegLevel(level: number, max: number): { reps: number; negs: number } {
  return { reps: Math.floor(level / (max + 1)), negs: level % (max + 1) };
}

/** True if the set reached its target: more real reps, or the same reps and enough negatives. */
export function negSetHit(set: SetEntry | undefined, reps: number, negs: number, max: number): boolean {
  if (!set || typeof set.value !== 'number') return false;
  return negLevel(set.value, set.negatives ?? 0, max) >= negLevel(reps, negs, max);
}

export interface NegSuggestion {
  target: number[];
  negatives: number[];
  progressed: boolean;
}

/** Next target: one step up if every planned set was hit, otherwise the same. */
export function suggestNegTarget(
  target: readonly number[],
  negatives: readonly number[] | undefined,
  sets: readonly SetEntry[],
  max: number,
): NegSuggestion {
  const negs = fitNegatives(negatives, target.length);
  const hit = target.length > 0 && target.every((r, i) => negSetHit(sets[i], r, negs[i], max));
  if (!hit) return { target: [...target], negatives: negs, progressed: false };
  const next = incrementTarget(
    target.map((r, i) => negLevel(r, negs[i], max)),
    1,
  ).map((l) => fromNegLevel(l, max));
  return { target: next.map((x) => x.reps), negatives: next.map((x) => x.negs), progressed: true };
}

/** "3+2", or just "3" when there are no negatives. */
export function formatNegPair(reps: number | null | undefined, negs: number | null | undefined): string {
  const r = typeof reps === 'number' ? String(reps) : '–';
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
