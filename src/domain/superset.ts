/** Superset training helpers (Guy's options; off unless switched on in Settings). */

import type { Session, Settings } from './types';

export const DEFAULT_SUPERSET_REST_SEC = 30;

export const supersetRestOf = (s: Pick<Settings, 'supersetRestSec'> | undefined) =>
  s?.supersetRestSec ?? DEFAULT_SUPERSET_REST_SEC;

/**
 * The exercise that follows `exId` inside its superset, if any: logging a
 * set of `exId` then means a short rest and "Next: …" instead of a full rest.
 */
export function nextInSuperset(session: Session, exId: string): Session['exercises'][number] | undefined {
  const i = session.exercises.findIndex((e) => e.id === exId);
  const next = session.exercises[i + 1];
  return i >= 0 && next?.supersetWithPrev ? next : undefined;
}

/** True if the exercise is part of a superset (linked above or below). */
export function inSuperset(session: Session, exId: string): boolean {
  const i = session.exercises.findIndex((e) => e.id === exId);
  return i >= 0 && (!!session.exercises[i].supersetWithPrev || !!session.exercises[i + 1]?.supersetWithPrev);
}
