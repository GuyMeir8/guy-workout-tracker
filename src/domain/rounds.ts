/**
 * Set-by-set supersets (superset training): "Set 1: 5 pull-ups, 4 chin-ups,
 * 3 negatives. Set 2: something else."
 *
 * Every exercise of every set is its own row with a one-value target and a
 * `round` number (1 = Set 1). Rows of a round are also linked with
 * `supersetWithPrev`, so rests work as in any superset and the data stays
 * readable by an app that doesn't know about rounds.
 * Rows with a round always come before the workout's other exercises.
 */

import { newId } from './ids';
import { fitNegatives, negativesOf } from './negatives';
import { allSkipped, isSkipped } from './superset';
import { DEFAULT_NEGATIVES } from './types';
import type { Exercise, ID, NegativesConfig, TemplateExercise, WorkoutTemplate } from './types';

interface RoundRow {
  id: ID;
  round?: number;
  supersetWithPrev?: boolean;
}

export interface Round<T> {
  round: number;
  rows: T[];
}

export const hasRounds = (rows: readonly RoundRow[]) => rows.some((r) => r.round);

/** The sets in order, each with its rows. */
export function roundsOf<T extends RoundRow>(rows: readonly T[]): Round<T>[] {
  const byRound = new Map<number, T[]>();
  for (const r of rows) if (r.round) byRound.set(r.round, [...(byRound.get(r.round) ?? []), r]);
  return [...byRound].sort(([a], [b]) => a - b).map(([round, list]) => ({ round, rows: list }));
}

/** The rows that aren't part of a set: the workout's ordinary exercises. */
export const otherRows = <T extends RoundRow>(rows: readonly T[]): T[] => rows.filter((r) => !r.round);

function link<T extends RoundRow>(row: T, on: boolean): T {
  if (!!row.supersetWithPrev === on) return row;
  const { supersetWithPrev: _drop, ...rest } = row;
  return (on ? { ...rest, supersetWithPrev: true } : rest) as T;
}

/** Numbers the sets 1, 2, 3…, links the rows inside each, and puts them first. */
export function joinRounds<T extends RoundRow>(rounds: readonly (readonly T[])[], others: readonly T[]): T[] {
  const sets = rounds.filter((r) => r.length > 0);
  if (sets.length === 0) return [...others];
  return [
    ...sets.flatMap((rows, i) => rows.map((row, j) => link({ ...row, round: i + 1 }, j > 0))),
    ...others.map((row, i) => (i === 0 ? link(row, false) : row)),
  ];
}

/** Repairs numbering and links after rows were removed. Lists without sets are returned as they are. */
export function tidyRounds<T extends RoundRow>(rows: T[]): T[] {
  return hasRounds(rows) ? joinRounds(roundsOf(rows).map((r) => r.rows), otherRows(rows)) : rows;
}

// --- Reps, negatives, or both ------------------------------------------------

export type StepMode = 'reps' | 'negatives' | 'both';

type StepValues = Pick<TemplateExercise, 'target' | 'negatives'>;

/** Only reps exercises done with both sides together can have negatives. */
export const canHaveNegatives = (e: Pick<Exercise, 'kind' | 'unilateral'>) => e.kind === 'reps' && !e.unilateral;

export function stepMode(row: StepValues): StepMode {
  if (!row.negatives) return 'reps';
  return row.target.every((t) => t === 0) ? 'negatives' : 'both';
}

export const isNegativesOnly = (row: StepValues) => stepMode(row) === 'negatives';

/**
 * Negatives settings for a row, or null if it has none. In a set, negatives
 * are chosen per row, so the exercise itself doesn't need them switched on.
 */
export function rowNegatives(
  e: Exercise | undefined,
  row: Pick<TemplateExercise, 'negatives' | 'round'>,
): NegativesConfig | null {
  if (!e || !row.negatives) return null;
  return negativesOf(e) ?? (row.round && canHaveNegatives(e) ? DEFAULT_NEGATIVES : null);
}

/** Switches a row between reps, negatives and both, keeping its numbers where it can. */
export function withMode<T extends StepValues>(row: T, mode: StepMode): T {
  const { negatives, ...rest } = row;
  const reps = row.target[0] || 3;
  const negs = negatives?.[0] || 3;
  if (mode === 'reps') return { ...rest, target: [reps] } as T;
  return { ...rest, target: [mode === 'negatives' ? 0 : reps], negatives: [negs] } as T;
}

/** One row's amount: "5", "3 negatives", "3 + 2 negatives", "20 s", "5 / side", or "skip" for 0. */
export function formatStep(e: Exercise, row: StepValues): string {
  if (isSkipped(row, 0)) return 'skip';
  const reps = `${row.target[0] ?? 0}${e.kind === 'hold' ? ' s' : ''}${e.unilateral ? ' / side' : ''}`;
  const negs = row.negatives?.[0] ?? 0;
  const negText = `${negs} negative${negs === 1 ? '' : 's'}`;
  if (isNegativesOnly(row)) return negText;
  return negs ? `${reps} + ${negText}` : reps;
}

// --- Editing a workout -----------------------------------------------------------

const mapRounds = (
  t: WorkoutTemplate,
  fn: (rounds: TemplateExercise[][]) => TemplateExercise[][],
): WorkoutTemplate => {
  const next = joinRounds(fn(roundsOf(t.exercises).map((r) => r.rows)), otherRows(t.exercises));
  return { ...t, exercises: next };
};

/** Adds a set: a copy of the last one, to change from there. */
export function copyLastRound(t: WorkoutTemplate): WorkoutTemplate {
  return mapRounds(t, (rounds) => {
    const last = rounds.at(-1);
    if (!last) return rounds;
    const copy = last.map((r) => ({
      ...r,
      id: newId(),
      target: [...r.target],
      ...(r.negatives ? { negatives: [...r.negatives] } : {}),
    }));
    return [...rounds, copy];
  });
}

export const removeRound = (t: WorkoutTemplate, round: number) =>
  mapRounds(t, (rounds) => rounds.filter((_, i) => i !== round - 1));

/** Adds an exercise at the end of a set; a round past the last one starts a new set. */
export function addToRound(t: WorkoutTemplate, round: number, exerciseId: ID, value: number): WorkoutTemplate {
  const row: TemplateExercise = { id: newId(), exerciseId, target: [value] };
  return mapRounds(t, (rounds) =>
    round > rounds.length ? [...rounds, [row]] : rounds.map((r, i) => (i === round - 1 ? [...r, row] : r)),
  );
}

export function moveInRound(t: WorkoutTemplate, round: number, from: number, to: number): WorkoutTemplate {
  return mapRounds(t, (rounds) =>
    rounds.map((r, i) => {
      if (i !== round - 1) return r;
      const next = [...r];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    }),
  );
}

/** Changes a row's reps and/or negatives. */
export function setStep(t: WorkoutTemplate, rowId: ID, values: StepValues): WorkoutTemplate {
  return {
    ...t,
    exercises: t.exercises.map((r) => {
      if (r.id !== rowId) return r;
      const { negatives: _drop, ...rest } = r;
      return { ...rest, ...values };
    }),
  };
}

/** The ordinary superset a row belongs to (first to last row), or just the row. */
function supersetAround(rows: readonly TemplateExercise[], rowId: ID): [number, number] {
  let start = rows.findIndex((r) => r.id === rowId);
  let end = start;
  while (start > 0 && rows[start].supersetWithPrev) start--;
  while (rows[end + 1]?.supersetWithPrev) end++;
  return [start, end];
}

/** True for the last row of an ordinary superset of two or more. */
export function endsSuperset(rows: readonly TemplateExercise[], index: number): boolean {
  return index > 0 && !!rows[index].supersetWithPrev && !rows[index + 1]?.supersetWithPrev;
}

/** Turns an ordinary superset (same exercises every set) into sets that can each be changed. */
export function splitSupersetIntoRounds(
  t: WorkoutTemplate,
  rowId: ID,
  exerciseById: ReadonlyMap<ID, Exercise>,
): WorkoutTemplate {
  const others = otherRows(t.exercises);
  const [start, end] = supersetAround(others, rowId);
  if (start < 0) return t;
  const group = others.slice(start, end + 1);
  const count = Math.max(...group.map((r) => r.target.length));
  const neverDone = new Set(group.filter(allSkipped).map((r) => r.exerciseId));
  const added = Array.from({ length: count }, (_, k) =>
    group
      .filter((r) => k < r.target.length)
      .map((r): TemplateExercise => ({
        // New ids: a workout already in progress must not write its old targets into these rows.
        id: newId(),
        exerciseId: r.exerciseId,
        target: [r.target[k]],
        ...(negativesOf(exerciseById.get(r.exerciseId))
          ? { negatives: [fitNegatives(r.negatives, r.target.length)[k]] }
          : {}),
      }))
      // Sets the exercise sat out (0) simply don't get it.
      .filter((r) => !isSkipped(r, 0) || neverDone.has(r.exerciseId)),
  );
  const rest = [...others.slice(0, start), ...others.slice(end + 1)];
  return {
    ...t,
    exercises: joinRounds([...roundsOf(t.exercises).map((r) => r.rows), ...added], rest),
  };
}

/** "3 sets · 4 exercises" or "4 exercises". */
export function planSummary(t: WorkoutTemplate): string {
  const n = new Set(t.exercises.map((r) => r.exerciseId)).size;
  const exercises = `${n} exercise${n === 1 ? '' : 's'}`;
  const sets = roundsOf(t.exercises).length;
  return sets ? `${sets} set${sets === 1 ? '' : 's'} · ${exercises}` : `${t.exercises.length} exercises`;
}
