/**
 * End-of-workout review: whether each exercise reached its target,
 * and how the chosen targets are written back to the workout plan.
 */

import { hitAllTargets } from './progression';
import { hitAllNegTargets } from './negatives';
import { isNegativesOnly, rowNegatives } from './rounds';
import { isSetLogged } from './session';
import { allSkipped } from './superset';
import type { Exercise, ID, Session, SessionExercise, WorkoutTemplate } from './types';

export type ReviewOutcome =
  | 'hit' // every planned set reached its target
  | 'missed' // something logged, but not every planned set hit
  | 'skipped' // planned as 0 in every set, and nothing logged
  | 'not_done'; // nothing logged for this exercise

export interface ReviewItem {
  item: SessionExercise;
  exercise: Exercise;
  outcome: ReviewOutcome;
  /**
   * The workout-plan row whose target can be updated. Absent for exercises
   * that were swapped in or added for today only: those never change the plan.
   */
  templateExerciseId?: ID;
  /** Next time's target unless the user changes it: the same as today's. */
  next: number[];
  /** The same for negatives, for exercises with negatives. */
  nextNegatives?: number[];
}

function reachedTarget(item: SessionExercise, exercise: Exercise): boolean {
  if (isNegativesOnly(item)) {
    const done = item.sets.map((s) => ({ value: isSetLogged(s) ? (s.negatives ?? 0) : null }));
    return hitAllTargets(item.negatives!, done, false);
  }
  const neg = rowNegatives(exercise, item);
  return neg
    ? hitAllNegTargets(item.target, item.negatives, item.sets, neg.max)
    : hitAllTargets(item.target, item.sets, exercise.unilateral);
}

export function buildReview(
  session: Session,
  template: WorkoutTemplate | undefined,
  exerciseById: ReadonlyMap<ID, Exercise>,
): ReviewItem[] {
  const rows = new Set(template?.exercises.map((te) => te.id) ?? []);
  const out: ReviewItem[] = [];
  for (const item of session.exercises) {
    const exercise = exerciseById.get(item.exerciseId);
    if (!exercise) continue;
    const inPlan =
      !!item.templateExerciseId && !item.swappedFromExerciseId && rows.has(item.templateExerciseId);
    const logged = item.sets.some(isSetLogged);
    out.push({
      item,
      exercise,
      outcome: reachedTarget(item, exercise) ? 'hit' : logged ? 'missed' : allSkipped(item) ? 'skipped' : 'not_done',
      templateExerciseId: inPlan ? item.templateExerciseId : undefined,
      next: [...item.target],
      ...(rowNegatives(exercise, item) ? { nextNegatives: [...item.negatives!] } : {}),
    });
  }
  return out;
}

/** Writes the chosen targets into the workout plan. Rows not listed keep their target. */
export function applyTargets(
  template: WorkoutTemplate,
  targets: ReadonlyMap<ID, readonly number[]>,
  negatives?: ReadonlyMap<ID, readonly number[]>,
): WorkoutTemplate {
  return {
    ...template,
    exercises: template.exercises.map((te) => {
      const t = targets.get(te.id);
      if (!t || t.length === 0) return te;
      const n = negatives?.get(te.id);
      return n ? { ...te, target: [...t], negatives: [...n] } : { ...te, target: [...t] };
    }),
  };
}

export function sameTarget(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
