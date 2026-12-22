/**
 * Pure helpers for editing workouts (templates), the rotation and a
 * session's targets. Each returns a new value; nothing here touches the
 * database.
 */

import { newId, nowIso } from './ids';
import { tidyRounds } from './rounds';
import { isSetLogged } from './session';
import type { Exercise, ID, Session, WarmupItem, WorkoutTemplate } from './types';

/** Moves the item at `from` to `to` (both clamped). */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const next = [...list];
  if (from < 0 || from >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item);
  return next;
}

/** First letter A–Z not used by an active workout; after Z: "W1", "W2"... */
export function nextTemplateCode(templates: readonly WorkoutTemplate[]): string {
  const used = new Set(templates.filter((t) => !t.deletedAt).map((t) => t.code.toUpperCase()));
  for (let c = 65; c <= 90; c++) {
    const code = String.fromCharCode(c);
    if (!used.has(code)) return code;
  }
  let i = 1;
  while (used.has(`W${i}`)) i++;
  return `W${i}`;
}

export function newTemplate(code: string, now = nowIso()): WorkoutTemplate {
  return {
    id: newId(),
    code,
    name: 'New workout',
    warmup: [],
    exercises: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export function newExercise(name: string, now = nowIso()): Exercise {
  return {
    id: newId(),
    name,
    kind: 'reps',
    unilateral: false,
    step: 1,
    archived: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

// --- Workout exercises -------------------------------------------------------

export function addTemplateExercise(t: WorkoutTemplate, exerciseId: ID, target: readonly number[]): WorkoutTemplate {
  return { ...t, exercises: [...t.exercises, { id: newId(), exerciseId, target: [...target] }] };
}

export function removeTemplateExercise(t: WorkoutTemplate, rowId: ID): WorkoutTemplate {
  return { ...t, exercises: tidyRounds(t.exercises.filter((e) => e.id !== rowId)) };
}

export function moveTemplateExercise(t: WorkoutTemplate, rowId: ID, delta: number): WorkoutTemplate {
  const i = t.exercises.findIndex((e) => e.id === rowId);
  return { ...t, exercises: moveItem(t.exercises, i, i + delta) };
}

export function setTemplateTarget(t: WorkoutTemplate, rowId: ID, target: readonly number[]): WorkoutTemplate {
  return { ...t, exercises: t.exercises.map((e) => (e.id === rowId ? { ...e, target: [...target] } : e)) };
}

/** Sets a row's reps and negatives targets together (superset training). */
export function setTemplateNegTarget(
  t: WorkoutTemplate,
  rowId: ID,
  target: readonly number[],
  negatives: readonly number[],
): WorkoutTemplate {
  return {
    ...t,
    exercises: t.exercises.map((e) => (e.id === rowId ? { ...e, target: [...target], negatives: [...negatives] } : e)),
  };
}

/** Links a row to the one above it as a superset, or unlinks it. */
export function setSupersetWithPrev(t: WorkoutTemplate, rowId: ID, on: boolean): WorkoutTemplate {
  return {
    ...t,
    exercises: t.exercises.map((e) => {
      if (e.id !== rowId) return e;
      const { supersetWithPrev: _drop, ...rest } = e;
      return on ? { ...rest, supersetWithPrev: true } : rest;
    }),
  };
}

// --- Warm-up -------------------------------------------------------------------

/** The lists of small items a workout can have: before the exercises, after the run, after the exercises. */
export type WarmupList = 'warmup' | 'stretches' | 'endStretches';

/** The stretches to do after the run; none when the workout doesn't start with one. */
export const stretchesOf = (t: WorkoutTemplate | undefined): WarmupItem[] =>
  (t?.startWithRun ? t.stretches : undefined) ?? [];

function mapList(t: WorkoutTemplate, list: WarmupList, fn: (items: WarmupItem[]) => WarmupItem[]): WorkoutTemplate {
  const items = fn(t[list] ?? []);
  if (list === 'warmup') return { ...t, warmup: items };
  // An empty list is left out, so workouts without stretches look as they always did.
  const { [list]: _drop, ...rest } = t;
  return items.length > 0 ? { ...rest, [list]: items } : rest;
}

export function addWarmup(t: WorkoutTemplate, label: string, detail?: string, list: WarmupList = 'warmup'): WorkoutTemplate {
  const item: WarmupItem = { id: newId(), label, ...(detail ? { detail } : {}) };
  return mapList(t, list, (items) => [...items, item]);
}

export function updateWarmup(
  t: WorkoutTemplate,
  id: ID,
  label: string,
  detail?: string,
  list: WarmupList = 'warmup',
): WorkoutTemplate {
  return mapList(t, list, (items) =>
    items.map((w) => (w.id === id ? { id, label, ...(detail ? { detail } : {}) } : w)),
  );
}

/**
 * Gives `t` a copy of a warm-up or list of stretches (new ids, so each
 * workout's list can be edited on its own afterwards). Replaces the one it had.
 */
export function copyWarmupInto(t: WorkoutTemplate, items: WarmupItem[], list: WarmupList = 'warmup'): WorkoutTemplate {
  return mapList(t, list, () =>
    items.map((w) => ({ id: newId(), label: w.label, ...(w.detail ? { detail: w.detail } : {}) })),
  );
}

export function removeWarmup(t: WorkoutTemplate, id: ID, list: WarmupList = 'warmup'): WorkoutTemplate {
  return mapList(t, list, (items) => items.filter((w) => w.id !== id));
}

export function moveWarmup(t: WorkoutTemplate, id: ID, delta: number, list: WarmupList = 'warmup'): WorkoutTemplate {
  return mapList(t, list, (items) => {
    const i = items.findIndex((w) => w.id === id);
    return moveItem(items, i, i + delta);
  });
}

/** Moves the item at `from` to `to` (drag and drop). */
export function reorderWarmup(t: WorkoutTemplate, from: number, to: number, list: WarmupList = 'warmup'): WorkoutTemplate {
  return mapList(t, list, (items) => moveItem(items, from, to));
}

// --- Rotation --------------------------------------------------------------------

/** Keeps only ids of active workouts, without duplicates, in order. */
export function cleanRotation(rotation: readonly ID[], templates: readonly WorkoutTemplate[]): ID[] {
  const active = new Set(templates.filter((t) => !t.deletedAt).map((t) => t.id));
  return [...new Set(rotation)].filter((id) => active.has(id));
}

export function toggleInRotation(rotation: readonly ID[], id: ID): ID[] {
  return rotation.includes(id) ? rotation.filter((x) => x !== id) : [...rotation, id];
}

// --- Session target ---------------------------------------------------------------

/**
 * Changes today's target for one exercise in a session. The list of sets
 * follows the new number of sets: empty sets are added, and trailing sets
 * are removed only if nothing was logged in them.
 */
export function setSessionTarget(s: Session, exId: ID, target: readonly number[]): Session {
  return {
    ...s,
    exercises: s.exercises.map((e) => {
      if (e.id !== exId) return e;
      const sets = [...e.sets];
      while (sets.length < target.length) sets.push({ id: newId() });
      while (sets.length > target.length && !isSetLogged(sets[sets.length - 1])) sets.pop();
      return { ...e, target: [...target], sets };
    }),
  };
}

/** Today's reps and negatives target for one exercise (superset training). */
export function setSessionNegTarget(
  s: Session,
  exId: ID,
  target: readonly number[],
  negatives: readonly number[],
): Session {
  const next = setSessionTarget(s, exId, target);
  return {
    ...next,
    exercises: next.exercises.map((e) => (e.id === exId ? { ...e, negatives: [...negatives] } : e)),
  };
}
