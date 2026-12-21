/**
 * End-of-workout review: what each exercise suggests as the next target,
 * and how the chosen targets are written back to the workout plan.
 */

import { suggestNextTarget } from './progression';
import { negativesOf, suggestNegTarget } from './negatives';
import { isSetLogged } from './session';
import type { Exercise, ID, Session, SessionExercise, WorkoutTemplate } from './types';

export type ReviewOutcome =
  | 'progressed' // every planned set hit: target goes up one step
  | 'missed' // something logged, but not every planned set hit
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
  /** Suggested next target (same as today's target unless progressed). */
  suggested: number[];
  /** Suggested next negatives, for exercises with negatives. */
  suggestedNegatives?: number[];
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
    const neg = negativesOf(exercise);
    const negSuggestion = neg && item.negatives ? suggestNegTarget(item.target, item.negatives, item.sets, neg.max) : null;
    const { target, progressed } =
      negSuggestion ??
      suggestNextTarget(item.target, item.sets, {
        unilateral: exercise.unilateral,
        step: exercise.step,
      });
    out.push({
      item,
      exercise,
      outcome: progressed ? 'progressed' : item.sets.some(isSetLogged) ? 'missed' : 'not_done',
      templateExerciseId: inPlan ? item.templateExerciseId : undefined,
      suggested: target,
      ...(negSuggestion ? { suggestedNegatives: negSuggestion.negatives } : {}),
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
