import { activityType, allActivityTypes, formatPace, paceSecPerKm } from './activities';
import { countedSessions } from './progress';
import { isNegativesOnly } from './rounds';
import { isSetLogged } from './session';
import { planIndex } from './superset';
import type { Activity, Exercise, Session, StepsEntry, WeightEntry, WorkoutTemplate } from './types';

/**
 * Spreadsheet (CSV) export. Each builder returns the file's text; files open
 * in Excel and Google Sheets. One row per logged set / activity / weight entry.
 */

type Cell = string | number | null | undefined;

/** Quotes a cell when needed: commas, quotes, line breaks, or a leading formula character. */
export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Text starting with = + - @ would run as a formula in Excel; numbers are fine.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Rows to CSV text, with a byte-order mark so Excel reads it as UTF-8. */
export function toCsv(rows: Cell[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** 1805 → "0:30:05" (a format spreadsheets read as a time). */
export function hms(sec: number): string {
  const s = Math.round(sec);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

const notDeleted = <T extends { deletedAt?: string | null }>(x: T) => !x.deletedAt;

export function workoutsCsv(
  sessions: readonly Session[],
  exercises: readonly Exercise[],
  templates: readonly WorkoutTemplate[],
): string {
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const tplById = new Map(templates.map((t) => [t.id, t]));
  const rows: Cell[][] = [
    ['Date', 'Workout', 'Exercise', 'Unit', 'Set', 'Target', 'Done', 'Left', 'Right', 'Target hit', 'Exercise notes', 'Effort (1-10)', 'Workout notes'],
  ];
  for (const s of countedSessions(sessions)) {
    const tpl = tplById.get(s.templateId);
    const workout = tpl ? `${tpl.code} · ${tpl.name}` : '';
    for (const se of s.exercises) {
      const ex = exById.get(se.exerciseId);
      const negativesOnly = isNegativesOnly(se);
      const unit = negativesOnly ? 'negatives' : ex?.kind === 'hold' ? 'seconds' : 'reps';
      let n = 0;
      se.sets.forEach((set, i) => {
        if (!isSetLogged(set)) return;
        n++;
        const planned = negativesOnly ? se.negatives! : se.target;
        const target = planned.length ? planned[planIndex(se, i)] : null;
        const done = negativesOnly ? (set.negatives ?? 0) : set.value;
        const result = negativesOnly ? (set.negatives ?? 0) : ex?.unilateral ? Math.min(set.left ?? 0, set.right ?? 0) : (set.value ?? 0);
        rows.push([
          s.date,
          workout,
          ex?.name ?? '(deleted exercise)',
          unit,
          se.round ?? n,
          target,
          ex?.unilateral ? null : done,
          ex?.unilateral ? set.left : null,
          ex?.unilateral ? set.right : null,
          target === null ? null : result >= target ? 'yes' : 'no',
          n === 1 ? se.notes : null,
          s.rpe,
          s.notes,
        ]);
      });
    }
  }
  return toCsv(rows);
}

export function activitiesCsv(activities: readonly Activity[]): string {
  const fields = allActivityTypes().flatMap((t) => t.fields).filter(
    (f, i, all) => all.findIndex((g) => g.key === f.key) === i,
  );
  const rows: Cell[][] = [
    [
      'Date',
      'Activity',
      'Duration',
      'Minutes',
      ...fields.map((f) => (f.unit ? `${f.label} (${f.unit})` : f.label)),
      'Pace (min/km)',
      'Notes',
    ],
  ];
  const list = activities.filter(notDeleted).sort((a, b) => (a.date + a.createdAt < b.date + b.createdAt ? -1 : 1));
  for (const a of list) {
    const km = typeof a.data.distanceKm === 'number' && a.data.distanceKm > 0 ? a.data.distanceKm : null;
    const pace = paceSecPerKm(a.durationSec, km);
    rows.push([
      a.date,
      activityType(a.typeId).name,
      hms(a.durationSec),
      Math.round((a.durationSec / 60) * 10) / 10,
      ...fields.map((f) => a.data[f.key]),
      pace ? formatPace(pace) : null,
      a.notes,
    ]);
  }
  return toCsv(rows);
}

export function weightsCsv(weights: readonly WeightEntry[]): string {
  const list = weights.filter(notDeleted).sort((a, b) => (a.date < b.date ? -1 : 1));
  return toCsv([['Date', 'Weight (kg)'], ...list.map((w) => [w.date, w.kg])]);
}

export function stepsCsv(steps: readonly StepsEntry[]): string {
  const list = steps.filter(notDeleted).sort((a, b) => (a.date < b.date ? -1 : 1));
  return toCsv([['Date', 'Steps'], ...list.map((s) => [s.date, s.steps])]);
}
