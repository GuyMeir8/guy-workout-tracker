/**
 * Dips are done facing into the bedroom or out to the hallway, set about.
 * Each workout starts facing the other way than the last one that had dips:
 * in · out · in, then out · in · out.
 */

import { isSetLogged } from './session';
import { isSkipped } from './superset';
import type { Exercise, ID, Look, Session } from './types';

type Exercises = ReadonlyMap<ID, Exercise>;

export const otherLook = (l: Look): Look => (l === 'in' ? 'out' : 'in');

/** Only dips have this ("Dips", "Negative dips"…). */
export const hasLook = (e: Pick<Exercise, 'name'> | undefined) => !!e && /\bdips?\b/i.test(e.name);

const didDips = (s: Session, exercises: Exercises) =>
  s.exercises.some((e) => hasLook(exercises.get(e.exerciseId)) && e.sets.some(isSetLogged));

/**
 * Which way the first set of dips faces, or null for old workouts where it
 * wasn't tracked. Fixed in `Session.lookFirst` once a set of dips is logged.
 */
export function firstLook(session: Session, sessions: readonly Session[], exercises: Exercises): Look | null {
  if (session.lookFirst) return session.lookFirst;
  if (session.status !== 'in_progress') return null;
  let last: Session | undefined;
  for (const s of sessions) {
    if (s.id === session.id || s.deletedAt || !s.lookFirst || s.startedAt >= session.startedAt) continue;
    if ((!last || s.startedAt > last.startedAt) && didDips(s, exercises)) last = s;
  }
  return last?.lookFirst ? otherLook(last.lookFirst) : 'in';
}

/** Which way each set of dips faces, by set id. Sets that are skipped don't count. */
export function looksBySet(session: Session, first: Look | null, exercises: Exercises): Map<ID, Look> {
  const looks = new Map<ID, Look>();
  if (!first) return looks;
  let look = first;
  for (const row of session.exercises) {
    if (!hasLook(exercises.get(row.exerciseId))) continue;
    row.sets.forEach((set, i) => {
      if (isSkipped(row, i) && !isSetLogged(set)) return;
      looks.set(set.id, look);
      look = otherLook(look);
    });
  }
  return looks;
}
