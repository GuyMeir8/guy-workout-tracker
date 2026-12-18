/**
 * Progression rule: how the next session's target is suggested.
 *
 * - Hit the target on every planned set → add one step to the last set that
 *   is below the highest value (4,4,4 → 4,4,5 → 4,5,5 → 5,5,5 → 5,5,6 ...).
 * - Miss any set (including doing fewer sets) → keep the same target.
 * - Unilateral: a set only counts as hit when both sides reach the target.
 * - Doing more than the target still counts as a hit, but the target only
 *   moves by one step.
 */

/** What was logged for one set; `null`/missing means not done. */
export interface SetResult {
  value?: number | null;
  left?: number | null;
  right?: number | null;
}

export interface ProgressionOptions {
  unilateral: boolean;
  /** Reps or seconds to add (default 1 rep / 5 s, set per exercise). */
  step: number;
}

export interface TargetSuggestion {
  target: number[];
  /** True if every set hit the target, so the target moved up. */
  progressed: boolean;
}

function reached(actual: number | null | undefined, target: number): boolean {
  return typeof actual === 'number' && actual >= target;
}

/** True if every planned set reached its target. Extra sets are ignored. */
export function hitAllTargets(
  target: readonly number[],
  sets: readonly SetResult[],
  unilateral: boolean,
): boolean {
  if (target.length === 0) return false;
  return target.every((t, i) => {
    const s = sets[i];
    if (!s) return false;
    return unilateral ? reached(s.left, t) && reached(s.right, t) : reached(s.value, t);
  });
}

/**
 * Adds `step` to the last set whose value is below the highest value.
 * If all sets are equal, adds it to the final set.
 */
export function incrementTarget(target: readonly number[], step: number): number[] {
  const next = [...target];
  if (next.length === 0) return next;
  const max = Math.max(...next);
  let i = next.length - 1;
  while (i >= 0 && next[i] >= max) i--;
  const index = i >= 0 ? i : next.length - 1;
  next[index] += step;
  return next;
}

export function suggestNextTarget(
  target: readonly number[],
  sets: readonly SetResult[],
  { unilateral, step }: ProgressionOptions,
): TargetSuggestion {
  if (hitAllTargets(target, sets, unilateral)) {
    return { target: incrementTarget(target, step), progressed: true };
  }
  return { target: [...target], progressed: false };
}
