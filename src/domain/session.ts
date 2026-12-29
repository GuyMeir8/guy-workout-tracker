/**
 * Pure functions for creating and changing a workout session.
 * Each returns a new Session; nothing here touches the database.
 */

import { newId, nowIso } from './ids';
import { fitNegatives, formatNegResult, negativesOf } from './negatives';
import { canHaveNegatives, isNegativesOnly, tidyRounds } from './rounds';
import { isSkipped } from './superset';
import type {
  DateKey,
  Exercise,
  ExerciseKind,
  ID,
  Session,
  SessionExercise,
  SetEntry,
  Side,
  Timestamp,
  WorkoutTemplate,
} from './types';

/** Target used for an exercise that isn't in any workout yet. */
export const PLACEHOLDER_TARGET: Record<ExerciseKind, number[]> = {
  reps: [5, 5, 5],
  hold: [20, 20, 20],
};

/** Values logged for one set: one number, or one per side. A side left out keeps what it had. */
export type SetValues = { value: number; negatives?: number } | { left?: number; right?: number };

export const otherSide = (side: Side): Side => (side === 'left' ? 'right' : 'left');

const emptySet = (): SetEntry => ({ id: newId() });

export function isSetLogged(s: SetEntry): boolean {
  return typeof s.value === 'number' || typeof s.left === 'number' || typeof s.right === 'number';
}

/** Per side: the side already logged while the other one still has to be done, else null. */
export function halfDoneSide(s: SetEntry): Side | null {
  const left = typeof s.left === 'number';
  const right = typeof s.right === 'number';
  return left === right ? null : left ? 'left' : 'right';
}

/** Logged, and for per-side exercises on both sides. */
export const isSetDone = (s: SetEntry): boolean => isSetLogged(s) && !halfDoneSide(s);

/** True once every set is done, leaving out those the plan skips (0): only stretches can be left. */
export function allSetsDone(s: Session): boolean {
  return s.exercises.every((e) => e.sets.every((set, i) => isSetDone(set) || isSkipped(e, i)));
}

/** Target for set `index`; extra sets beyond the plan reuse the last value. */
export function targetForSet(target: readonly number[], index: number): number {
  if (target.length === 0) return 0;
  return target[Math.min(index, target.length - 1)];
}

export function createSession(args: {
  template: WorkoutTemplate;
  exerciseById: ReadonlyMap<ID, Exercise>;
  date: DateKey;
  now?: Timestamp;
}): Session {
  const now = args.now ?? nowIso();
  return {
    id: newId(),
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    date: args.date,
    templateId: args.template.id,
    status: 'in_progress',
    startedAt: now,
    finishedAt: null,
    warmupDone: [],
    exercises: tidyRounds(args.template.exercises
      .filter((te) => args.exerciseById.has(te.exerciseId))
      .map((te) => {
        const row: SessionExercise = {
          id: newId(),
          exerciseId: te.exerciseId,
          templateExerciseId: te.id,
          target: [...te.target],
          sets: te.target.map(emptySet),
        };
        // Superset training extras, only when the plan has them.
        if (te.round) {
          row.round = te.round;
          if (te.negatives) row.negatives = [...te.negatives];
        } else if (negativesOf(args.exerciseById.get(te.exerciseId)))
          row.negatives = fitNegatives(te.negatives, te.target.length);
        if (te.supersetWithPrev) row.supersetWithPrev = true;
        return row;
      })),
    notes: '',
    rpe: null,
  };
}

function mapExercise(s: Session, exId: ID, fn: (e: SessionExercise) => SessionExercise): Session {
  return { ...s, exercises: s.exercises.map((e) => (e.id === exId ? fn(e) : e)) };
}

function mapSet(s: Session, exId: ID, setId: ID, fn: (set: SetEntry) => SetEntry): Session {
  return mapExercise(s, exId, (e) => ({
    ...e,
    sets: e.sets.map((set) => (set.id === setId ? fn(set) : set)),
  }));
}

export function logSet(s: Session, exId: ID, setId: ID, values: SetValues): Session {
  return mapSet(s, exId, setId, (set) => {
    if ('value' in values)
      return typeof values.negatives === 'number'
        ? { id: set.id, value: values.value, negatives: values.negatives }
        : { id: set.id, value: values.value };
    const next: SetEntry = { id: set.id };
    const left = values.left ?? set.left;
    const right = values.right ?? set.right;
    if (typeof left === 'number') next.left = left;
    if (typeof right === 'number') next.right = right;
    return next;
  });
}

/** Undoes a set, or only one side of it. */
export function clearSet(s: Session, exId: ID, setId: ID, side?: Side): Session {
  return mapSet(s, exId, setId, (set) => {
    const kept = side && set[otherSide(side)];
    return side && typeof kept === 'number' ? { id: set.id, [otherSide(side)]: kept } : { id: set.id };
  });
}

export function addSet(s: Session, exId: ID): Session {
  return mapExercise(s, exId, (e) => ({ ...e, sets: [...e.sets, emptySet()] }));
}

export function removeSet(s: Session, exId: ID, setId: ID): Session {
  return mapExercise(s, exId, (e) => ({ ...e, sets: e.sets.filter((set) => set.id !== setId) }));
}

/** Adds an exercise for this session only (the workout itself is unchanged). */
export function addExercise(
  s: Session,
  exercise: Exercise,
  target: readonly number[],
  negatives?: readonly number[],
): Session {
  const added: SessionExercise = {
    id: newId(),
    exerciseId: exercise.id,
    target: [...target],
    sets: target.map(emptySet),
  };
  if (negatives) added.negatives = [...negatives];
  return { ...s, exercises: [...s.exercises, added] };
}

/**
 * Swaps an exercise inside a set for this session only: one value, kept from
 * the old exercise when both are counted the same way.
 */
export function swapInRound(s: Session, exId: ID, from: Exercise, to: Exercise, fallback: number): Session {
  const row = s.exercises.find((e) => e.id === exId);
  if (!row) return s;
  const same = from.kind === to.kind && from.unilateral === to.unilateral;
  const negatives = same && canHaveNegatives(to) ? row.negatives : undefined;
  return swapExercise(s, exId, to, same ? row.target : [fallback], negatives);
}

/** Replaces an exercise for this session only. Logged sets are cleared. */
export function swapExercise(
  s: Session,
  exId: ID,
  exercise: Exercise,
  target: readonly number[],
  negatives?: readonly number[],
): Session {
  return mapExercise(s, exId, (e) => {
    const original = e.swappedFromExerciseId ?? e.exerciseId;
    const { negatives: _old, ...rest } = e;
    return {
      ...rest,
      ...(negatives ? { negatives: [...negatives] } : {}),
      exerciseId: exercise.id,
      // Swapping back to the original undoes the swap.
      swappedFromExerciseId: exercise.id === original ? undefined : original,
      target: [...target],
      sets: target.map(emptySet),
    };
  });
}

export function removeExercise(s: Session, exId: ID): Session {
  return { ...s, exercises: tidyRounds(s.exercises.filter((e) => e.id !== exId)) };
}

export function toggleWarmup(s: Session, itemId: ID): Session {
  const done = s.warmupDone.includes(itemId)
    ? s.warmupDone.filter((id) => id !== itemId)
    : [...s.warmupDone, itemId];
  return { ...s, warmupDone: done };
}

const sideKey = (itemId: ID, side: Side) => `${itemId}:${side}`;

export const isWarmupSideDone = (doneIds: readonly ID[], itemId: ID, side: Side): boolean =>
  doneIds.includes(itemId) || doneIds.includes(sideKey(itemId, side));

/** Ticks one side of a warm-up item on or off; with both sides on, the item itself is done. */
export function toggleWarmupSide(s: Session, itemId: ID, side: Side): Session {
  const other = otherSide(side);
  const on = !isWarmupSideDone(s.warmupDone, itemId, side);
  const otherOn = isWarmupSideDone(s.warmupDone, itemId, other);
  const rest = s.warmupDone.filter((id) => id !== itemId && id !== sideKey(itemId, side) && id !== sideKey(itemId, other));
  if (on && otherOn) rest.push(itemId);
  else if (on) rest.push(sideKey(itemId, side));
  else if (otherOn) rest.push(sideKey(itemId, other));
  return { ...s, warmupDone: rest };
}

export function setExerciseNotes(s: Session, exId: ID, notes: string): Session {
  return mapExercise(s, exId, (e) => ({ ...e, notes }));
}

export function finishSession(s: Session, now: Timestamp = nowIso()): Session {
  return { ...s, status: 'completed', finishedAt: now };
}

/** The target an exercise has in a workout, or a placeholder. */
export function defaultTargetFor(exercise: Exercise, templates: readonly WorkoutTemplate[]): number[] {
  for (const t of templates) {
    if (t.deletedAt) continue;
    const te = t.exercises.find((x) => x.exerciseId === exercise.id && !x.round);
    if (te) return [...te.target];
  }
  return [...PLACEHOLDER_TARGET[exercise.kind]];
}

/** The negatives target an exercise has in a workout (undefined if it has no negatives). */
export function defaultNegativesFor(exercise: Exercise, templates: readonly WorkoutTemplate[]): number[] | undefined {
  if (!negativesOf(exercise)) return undefined;
  for (const t of templates) {
    if (t.deletedAt) continue;
    const te = t.exercises.find((x) => x.exerciseId === exercise.id && !x.round);
    if (te) return fitNegatives(te.negatives, te.target.length);
  }
  return fitNegatives(undefined, PLACEHOLDER_TARGET[exercise.kind].length);
}

export interface LastResult {
  date: DateKey;
  sets: SetEntry[];
}

/** Logged sets of this exercise from the most recent other session. */
export function lastResultFor(
  exerciseId: ID,
  sessions: readonly Session[],
  excludeSessionId?: ID,
): LastResult | null {
  const sorted = sessions
    .filter((s) => !s.deletedAt && s.id !== excludeSessionId)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1));
  for (const s of sorted) {
    const sets = s.exercises
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets.filter(isSetLogged));
    if (sets.length > 0) return { date: s.date, sets };
  }
  return null;
}

/**
 * Last result for a row inside a set: the same row of the plan last time, or
 * else (a new row) the exercise's last results.
 */
export function lastResultForRow(
  row: SessionExercise,
  sessions: readonly Session[],
  excludeSessionId?: ID,
): LastResult | null {
  let best: { startedAt: Timestamp; result: LastResult } | null = null;
  for (const s of sessions) {
    if (!row.templateExerciseId || s.deletedAt || s.id === excludeSessionId) continue;
    if (best && s.startedAt <= best.startedAt) continue;
    const same = s.exercises.find(
      (e) =>
        e.templateExerciseId === row.templateExerciseId &&
        e.exerciseId === row.exerciseId &&
        isNegativesOnly(e) === isNegativesOnly(row),
    );
    const sets = same?.sets.filter(isSetLogged) ?? [];
    if (sets.length > 0) best = { startedAt: s.startedAt, result: { date: s.date, sets } };
  }
  if (best) return best.result;
  return isNegativesOnly(row) ? null : lastResultFor(row.exerciseId, sessions, excludeSessionId);
}

/** "5 · 5 · 6" or, per side, "5/5 · 5/4" (left/right). */
export function formatResult(sets: readonly SetEntry[], unilateral: boolean): string {
  if (!unilateral && sets.some((s) => s.negatives)) return formatNegResult(sets);
  const n = (v: number | null | undefined) => (typeof v === 'number' ? String(v) : '–');
  return sets.map((s) => (unilateral ? `${n(s.left)}/${n(s.right)}` : n(s.value))).join(' · ');
}

/** Sets done. A set defined on its own counts once, however many exercises it has. */
export function loggedSetCount(s: Session): number {
  const done = s.exercises.filter((e) => e.round && e.sets.some(isSetLogged));
  const rounds = new Set(done.map((e) => e.round)).size;
  return s.exercises.reduce((sum, e) => sum + (e.round ? 0 : e.sets.filter(isSetLogged).length), rounds);
}
