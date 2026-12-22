/**
 * Targets never go up on their own: the user decides. This only tells whether
 * a target was reached, and how long a workout has stayed the same.
 *
 * - A target is hit when every planned set reached it; extra sets are ignored,
 *   and so are sets planned as 0 (the exercise sits them out).
 * - Unilateral: a set only counts as hit when both sides reach the target.
 */

import { sessionCountsAsDone } from './rotation';
import type { Session, SessionExercise, TemplateExercise, WorkoutTemplate } from './types';

/** What was logged for one set; `null`/missing means not done. */
export interface SetResult {
  value?: number | null;
  left?: number | null;
  right?: number | null;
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
  if (!target.some((t) => t > 0)) return false;
  return target.every((t, i) => {
    if (t === 0) return true;
    const s = sets[i];
    if (!s) return false;
    return unilateral ? reached(s.left, t) && reached(s.right, t) : reached(s.value, t);
  });
}

// --- Sessions without a change ---------------------------------------------------

/** After this many sessions with the same targets, suggest increasing something. */
export const SAME_TARGET_SESSIONS = 3;

function sameNumbers(a: readonly number[], b: readonly number[]): boolean {
  const n = Math.max(a.length, b.length);
  return Array.from({ length: n }, (_, i) => a[i] === b[i]).every(Boolean);
}

/** Missing negatives are the same as zeros. */
const sameAmounts = (plan: TemplateExercise, done: SessionExercise) =>
  sameNumbers(plan.target, done.target) &&
  plan.target.every((_, i) => (plan.negatives?.[i] ?? 0) === (done.negatives?.[i] ?? 0));

/**
 * True if the session was done with the plan as it is now. Exercises swapped
 * or added just for that day don't count as a change to the plan.
 */
export function followsPlan(plan: WorkoutTemplate, session: Session): boolean {
  const rows = new Map(plan.exercises.map((r) => [r.id, r]));
  return session.exercises.every((e) => {
    if (!e.templateExerciseId) return true;
    const row = rows.get(e.templateExerciseId);
    return !!row && (!!e.swappedFromExerciseId || sameAmounts(row, e));
  });
}

/** How many of the latest finished sessions of this workout, in a row, had today's plan. */
export function sessionsWithoutChange(plan: WorkoutTemplate, sessions: readonly Session[]): number {
  const past = sessions
    .filter((s) => s.templateId === plan.id && s.status === 'completed' && sessionCountsAsDone(s))
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  const idsOf = (s: Session) => s.exercises.map((e) => e.templateExerciseId);
  let count = 0;
  for (const s of past) {
    if (!followsPlan(plan, s)) break;
    // A plan row missing here was only removed for the day if an earlier session had it; otherwise it's new.
    const known = new Set(past.slice(count).flatMap(idsOf));
    if (plan.exercises.some((r) => !known.has(r.id))) break;
    count++;
  }
  return count;
}

/** 4 → "4th". */
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
}

/**
 * The reminder to increase something, or null while it's too early.
 * `unchanged` is the number of finished sessions without a change.
 */
export function increaseHint(unchanged: number, when: 'now' | 'next' = 'now'): string | null {
  if (unchanged < SAME_TARGET_SESSIONS) return null;
  const start = when === 'now' ? 'This' : 'Next time';
  return `${start} will be your ${ordinal(unchanged + 1)} session without a change. Consider increasing one of the exercises.`;
}
