/**
 * Rotation logic: which workout is up next.
 *
 * The next workout is the one done least recently, so a skipped or swapped
 * workout comes up next and gaps between repeats stay as even as possible.
 * Ties (workouts never done) are broken by rotation order, starting after
 * the most recently done workout. Weekdays and skipped days don't matter.
 *
 * Examples with rotation A, B, C:
 *   nothing done      → A
 *   A                 → B
 *   A, B, C           → A
 *   A, then C (not B) → B   (B is now the longest-waiting)
 *   first ever is B   → C
 */

import type { ID, Session, Timestamp } from './types';

export interface CompletedWorkout {
  templateId: ID;
  /** When it was done; used only to order workouts. */
  at: Timestamp;
}

export function nextInRotation(
  rotation: readonly ID[],
  history: readonly CompletedWorkout[],
): ID | null {
  if (rotation.length === 0) return null;

  const inRotation = new Set(rotation);
  const lastDone = new Map<ID, Timestamp>();
  let mostRecent: CompletedWorkout | null = null;

  for (const h of history) {
    if (!inRotation.has(h.templateId)) continue;
    const prev = lastDone.get(h.templateId);
    if (prev === undefined || h.at > prev) lastDone.set(h.templateId, h.at);
    if (mostRecent === null || h.at > mostRecent.at) mostRecent = h;
  }

  // Walk the rotation starting after the most recently done workout, so that
  // ties are resolved in rotation order from where you left off.
  const start = mostRecent ? rotation.indexOf(mostRecent.templateId) + 1 : 0;
  const ordered = rotation.map((_, i) => rotation[(start + i) % rotation.length]);

  let best = ordered[0];
  for (const id of ordered) {
    const a = lastDone.get(id);
    const b = lastDone.get(best);
    if (a === undefined && b === undefined) continue; // tie: keep earlier in order
    if (a === undefined || (b !== undefined && a < b)) best = id;
  }
  return best;
}

/** A session counts as done once at least one set has been logged. */
export function sessionCountsAsDone(session: Pick<Session, 'exercises' | 'deletedAt'>): boolean {
  if (session.deletedAt) return false;
  return session.exercises.some((ex) =>
    ex.sets.some(
      (s) => typeof s.value === 'number' || typeof s.left === 'number' || typeof s.right === 'number',
    ),
  );
}

export function rotationHistory(sessions: readonly Session[]): CompletedWorkout[] {
  return sessions
    .filter(sessionCountsAsDone)
    .map((s) => ({ templateId: s.templateId, at: s.startedAt }));
}
