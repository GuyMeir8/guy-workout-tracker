/** The graph on the end-of-workout page: how much of each exercise was done, workout by workout. */

import { countedSessions, setResult } from './progress';
import { isNegativesOnly } from './rounds';
import { isSetLogged } from './session';
import type { DateKey, Exercise, ID, Session, WorkoutTemplate } from './types';

/** Workouts shown at most, newest last. */
export const TREND_SESSIONS = 12;

export interface TrendLine {
  key: string;
  name: string;
  /** Reps, negatives or seconds in each workout, all sets together; null = not done that day. */
  values: (number | null)[];
}

export interface Trends {
  dates: DateKey[];
  reps: TrendLine[];
  /** Holds, in seconds: a different scale, so a graph of their own. */
  seconds: TrendLine[];
}

/**
 * This workout and the ones before it from the same plan. Exercises follow the
 * plan's order (then any extras of today), so each keeps its colour.
 */
export function workoutTrends(
  session: Session,
  template: Pick<WorkoutTemplate, 'exercises'> | undefined,
  sessions: readonly Session[],
  exerciseById: ReadonlyMap<ID, Exercise>,
): Trends {
  const shown = countedSessions(sessions)
    .filter(
      (s) =>
        s.id === session.id ||
        (s.templateId === session.templateId && s.status === 'completed' && s.startedAt < session.startedAt),
    )
    .slice(-TREND_SESSIONS);
  const trends: Trends = { dates: shown.map((s) => s.date), reps: [], seconds: [] };

  const ids = new Set([...(template?.exercises ?? []), ...session.exercises].map((r) => r.exerciseId));
  for (const id of ids) {
    const exercise = exerciseById.get(id);
    if (!exercise) continue;
    const amounts = (negatives: boolean) =>
      shown.map((s) => {
        const rows = s.exercises.filter((r) => r.exerciseId === id && (negatives ? r.negatives : !isNegativesOnly(r)));
        const sets = rows.flatMap((r) => r.sets.filter(isSetLogged));
        if (!sets.length) return null;
        return sets.reduce((sum, x) => sum + (negatives ? (x.negatives ?? 0) : setResult(x, exercise.unilateral)), 0);
      });
    const main = amounts(false);
    if (main.some((v) => v !== null))
      (exercise.kind === 'hold' ? trends.seconds : trends.reps).push({
        key: id,
        name: exercise.name + (exercise.unilateral ? ' (per side)' : ''),
        values: main,
      });
    const negs = amounts(true);
    if (negs.some((v) => v))
      trends.reps.push({
        key: `${id}-neg`,
        name: /negative/i.test(exercise.name) ? exercise.name : `${exercise.name} (negatives)`,
        values: negs,
      });
  }
  return trends;
}
