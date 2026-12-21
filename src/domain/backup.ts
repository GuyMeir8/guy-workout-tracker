/**
 * Backup file format (JSON export / import).
 *
 * {
 *   "app": "workout-tracker",
 *   "schemaVersion": 1,
 *   "exportedAt": "2026-12-19T10:00:00.000Z",
 *   "data": { "exercises": [...], "templates": [...], "sessions": [...],
 *             "activities": [...], "weights": [...], "settings": [...] }
 * }
 */

export const BACKUP_APP = 'workout-tracker';
export const BACKUP_TABLES = ['exercises', 'templates', 'sessions', 'activities', 'weights', 'steps', 'settings'] as const;
export type BackupTable = (typeof BACKUP_TABLES)[number];

type Row = Record<string, unknown> & { id: string };
export type BackupData = Record<BackupTable, Row[]>;

export interface Backup {
  app: typeof BACKUP_APP;
  schemaVersion: number;
  exportedAt: string;
  data: BackupData;
}

/** Fields used only for sync bookkeeping; never written to a backup. */
const PRIVATE_FIELDS = ['_dirty', '_rev'];

export function buildBackup(data: Record<BackupTable, readonly object[]>, schemaVersion: number, now = new Date()): Backup {
  const clean = (rows: readonly object[]) =>
    rows.map((r) => {
      const copy = { ...(r as Row) };
      for (const f of PRIVATE_FIELDS) delete copy[f];
      return copy;
    });
  return {
    app: BACKUP_APP,
    schemaVersion,
    exportedAt: now.toISOString(),
    data: Object.fromEntries(BACKUP_TABLES.map((t) => [t, clean(data[t])])) as BackupData,
  };
}

export class BackupError extends Error {}

/** Reads and checks a backup file's text. Throws BackupError with a readable message. */
export function parseBackup(text: string, maxSchemaVersion: number): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError("This file isn't a backup (it isn't valid JSON).");
  }
  const b = raw as Partial<Backup> | null;
  if (!b || typeof b !== 'object' || b.app !== BACKUP_APP || typeof b.data !== 'object' || !b.data) {
    throw new BackupError("This file isn't a Workout Tracker backup.");
  }
  if (typeof b.schemaVersion !== 'number' || b.schemaVersion > maxSchemaVersion) {
    throw new BackupError('This backup was made by a newer version of the app. Update the app and try again.');
  }
  const data = {} as BackupData;
  for (const t of BACKUP_TABLES) {
    const rows = (b.data as Partial<Record<BackupTable, unknown>>)[t] ?? [];
    if (!Array.isArray(rows) || rows.some((r) => !r || typeof r !== 'object' || typeof (r as Row).id !== 'string')) {
      throw new BackupError(`The backup's "${t}" list is damaged.`);
    }
    data[t] = (rows as Row[]).map((r) => {
      const copy = { ...r };
      for (const f of PRIVATE_FIELDS) delete copy[f];
      return copy;
    });
  }
  if (data.settings.length > 1 || data.settings.some((s) => s.id !== 'settings')) {
    throw new BackupError("The backup's settings are damaged.");
  }
  return { app: BACKUP_APP, schemaVersion: b.schemaVersion, exportedAt: String(b.exportedAt ?? ''), data };
}

/** "3 workouts, 13 exercises, 2 weight entries" style summary. */
export function describeBackup(b: Backup): string {
  const sessions = b.data.sessions.filter((s) => !s.deletedAt).length;
  const exercises = b.data.exercises.filter((e) => !e.deletedAt).length;
  const parts = [
    `${sessions} logged workout${sessions === 1 ? '' : 's'}`,
    `${exercises} exercise${exercises === 1 ? '' : 's'}`,
  ];
  if (b.data.activities.length) parts.push(`${b.data.activities.length} activities`);
  if (b.data.weights.length) parts.push(`${b.data.weights.length} weight entries`);
  if (b.data.steps.length) parts.push(`${b.data.steps.length} step counts`);
  return parts.join(', ');
}
