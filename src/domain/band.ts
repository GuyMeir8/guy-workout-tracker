/**
 * The rubber band that helps with pull-ups: how many loops it has (kept from
 * one pull workout to the next until changed) and whether it hangs slightly
 * left or slightly right, which swaps every pull workout.
 */

import { isSetLogged, otherSide } from './session';
import type { BandSetup, Session, WorkoutTemplate } from './types';

/** Loops shown the very first time. */
export const FIRST_LOOPS = 1;

/** Pull workouts are the ones with "pull" in their name. */
export const usesBand = (t: Pick<WorkoutTemplate, 'name'> | undefined) => !!t && /\bpull\b/i.test(t.name);

/**
 * The band for this workout, or null if it has none. Fixed in `Session.band`
 * once a set is logged (or it's changed by hand).
 */
export function bandFor(
  session: Session,
  template: Pick<WorkoutTemplate, 'name'> | undefined,
  sessions: readonly Session[],
): BandSetup | null {
  if (session.band) return session.band;
  if (session.status !== 'in_progress' || !usesBand(template)) return null;
  let last: Session | undefined;
  for (const s of sessions) {
    if (s.id === session.id || s.deletedAt || !s.band || s.startedAt >= session.startedAt) continue;
    if (!s.exercises.some((e) => e.sets.some(isSetLogged))) continue;
    if (!last || s.startedAt > last.startedAt) last = s;
  }
  if (!last?.band) return { loops: FIRST_LOOPS, side: 'left' };
  return { loops: last.band.nextLoops ?? last.band.loops, side: otherSide(last.band.side) };
}

export const formatLoops = (n: number) => `${n} ${n === 1 ? 'loop' : 'loops'}`;
