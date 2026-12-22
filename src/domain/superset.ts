/** Superset training helpers (Guy's options; off unless switched on in Settings). */

import type { Session, SessionExercise, Settings, TemplateExercise } from './types';

export const DEFAULT_SUPERSET_REST_SEC = 30;

export const supersetRestOf = (s: Pick<Settings, 'supersetRestSec'> | undefined) =>
  s?.supersetRestSec ?? DEFAULT_SUPERSET_REST_SEC;

type Amounts = Pick<TemplateExercise, 'target' | 'negatives'>;

/** True if the plan says 0 for set `index` (and no negatives): the exercise sits that set out. */
export function isSkipped(row: Amounts, index: number): boolean {
  return row.target[index] === 0 && !row.negatives?.[index];
}

/** True if every set is 0. */
export const allSkipped = (row: Amounts) => row.target.length > 0 && row.target.every((_, i) => isSkipped(row, i));

/** Which planned set gives set `index` its numbers: extra sets repeat the last one that isn't skipped. */
export function planIndex(row: Amounts, index: number): number {
  if (index < row.target.length) return index;
  for (let i = row.target.length - 1; i >= 0; i--) if (!isSkipped(row, i)) return i;
  return Math.max(0, row.target.length - 1);
}

/**
 * The exercise that follows `exId` inside its superset, if any: logging a
 * set of `exId` then means a short rest and "Next: …" instead of a full rest.
 * Exercises that sit out set `setIndex` are passed over.
 */
export function nextInSuperset(session: Session, exId: string, setIndex = 0): SessionExercise | undefined {
  const i = session.exercises.findIndex((e) => e.id === exId);
  if (i < 0) return undefined;
  for (const e of session.exercises.slice(i + 1)) {
    if (!e.supersetWithPrev) return undefined;
    if (!isSkipped(e, setIndex)) return e;
  }
  return undefined;
}

/** The first exercise of the next set, when `exId` ends a set defined on its own. */
export function nextRoundStart(session: Session, exId: string): SessionExercise | undefined {
  const i = session.exercises.findIndex((e) => e.id === exId);
  if (i < 0 || !session.exercises[i].round) return undefined;
  const next = session.exercises.slice(i + 1).find((e) => !e.round || !isSkipped(e, 0));
  return next?.round && next.round !== session.exercises[i].round ? next : undefined;
}

/** True if the exercise is part of a superset (linked above or below). */
export function inSuperset(session: Session, exId: string): boolean {
  const i = session.exercises.findIndex((e) => e.id === exId);
  return i >= 0 && (!!session.exercises[i].supersetWithPrev || !!session.exercises[i + 1]?.supersetWithPrev);
}
