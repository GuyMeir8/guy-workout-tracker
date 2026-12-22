/**
 * Pure helpers for editing workouts (templates), the rotation and a
 * session's targets. Each returns a new value; nothing here touches the
 * database.
 */

import { newId, nowIso } from './ids';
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
  return { ...t, exercises: t.exercises.filter((e) => e.id !== rowId) };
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

export function addWarmup(t: WorkoutTemplate, label: string, detail?: string): WorkoutTemplate {
  const item: WarmupItem = { id: newId(), label, ...(detail ? { detail } : {}) };
  return { ...t, warmup: [...t.warmup, item] };
}

export function updateWarmup(t: WorkoutTemplate, id: ID, label: string, detail?: string): WorkoutTemplate {
  return {
    ...t,
    warmup: t.warmup.map((w) => (w.id === id ? { id, label, ...(detail ? { detail } : {}) } : w)),
  };
}

/**
 * Gives `t` a copy of `warmup` (new ids, so each workout's warm-up can be
 * edited on its own afterwards). Replaces the warm-up it had.
 */
export function copyWarmupInto(t: WorkoutTemplate, warmup: WarmupItem[]): WorkoutTemplate {
  return {
    ...t,
    warmup: warmup.map((w) => ({ id: newId(), label: w.label, ...(w.detail ? { detail: w.detail } : {}) })),
  };
}

export function removeWarmup(t: WorkoutTemplate, id: ID): WorkoutTemplate {
  return { ...t, warmup: t.warmup.filter((w) => w.id !== id) };
}

export function moveWarmup(t: WorkoutTemplate, id: ID, delta: number): WorkoutTemplate {
  const i = t.warmup.findIndex((w) => w.id === id);
  return { ...t, warmup: moveItem(t.warmup, i, i + delta) };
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
