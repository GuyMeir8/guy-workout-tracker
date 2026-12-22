import { db, SCHEMA_VERSION } from './db';
import { nowIso } from '../domain/ids';
import { cleanRotation, copyWarmupInto, newExercise, newTemplate, nextTemplateCode, type WarmupList } from '../domain/editing';
import { buildBackup, BACKUP_TABLES, type Backup, type BackupTable } from '../domain/backup';
import type { Exercise, ID, WarmupItem, WorkoutTemplate } from '../domain/types';

/** Database actions for the editors (workouts, exercises, rotation) and backups. */

export async function updateTemplate(id: ID, change: (t: WorkoutTemplate) => WorkoutTemplate): Promise<void> {
  await db.transaction('rw', db.templates, async () => {
    const t = await db.templates.get(id);
    if (t) await db.templates.put(change(t));
  });
}

/** Creates an empty workout, adds it to the end of the rotation, and returns its id. */
export async function createTemplate(): Promise<ID> {
  return db.transaction('rw', db.templates, db.settings, async () => {
    const templates = await db.templates.toArray();
    const t = newTemplate(nextTemplateCode(templates));
    await db.templates.add(t);
    const settings = await db.settings.get('settings');
    if (settings) await db.settings.put({ ...settings, rotation: [...settings.rotation, t.id] });
    return t.id;
  });
}

/** Deletes a workout (kept as a tombstone so history still shows its name) and drops it from the rotation. */
export async function deleteTemplate(id: ID): Promise<void> {
  await db.transaction('rw', db.templates, db.settings, async () => {
    const t = await db.templates.get(id);
    if (!t) return;
    await db.templates.put({ ...t, deletedAt: nowIso() });
    const settings = await db.settings.get('settings');
    if (settings) {
      const templates = await db.templates.toArray();
      await db.settings.put({ ...settings, rotation: cleanRotation(settings.rotation, templates) });
    }
  });
}

/** Copies a warm-up or list of stretches into every other workout (not deleted ones), replacing theirs. */
export async function copyWarmupToOthers(fromId: ID, items: WarmupItem[], list: WarmupList = 'warmup'): Promise<void> {
  await db.transaction('rw', db.templates, async () => {
    const others = (await db.templates.toArray()).filter((t) => t.id !== fromId && !t.deletedAt);
    for (const t of others) await db.templates.put(copyWarmupInto(t, items, list));
  });
}

export async function updateExercise(id: ID, changes: Partial<Omit<Exercise, 'id'>>): Promise<void> {
  await db.exercises.update(id, changes);
}

export async function createExercise(name: string): Promise<ID> {
  const e = newExercise(name.trim() || 'New exercise');
  await db.exercises.add(e);
  return e.id;
}

// --- Backup -----------------------------------------------------------------------

export async function exportBackup(): Promise<Backup> {
  const entries = await Promise.all(BACKUP_TABLES.map(async (t) => [t, await db.table(t).toArray()] as const));
  return buildBackup(Object.fromEntries(entries) as Record<BackupTable, object[]>, SCHEMA_VERSION);
}

/** Saves text as a file (lands in Downloads on Android). */
export function downloadFile(name: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Saves the backup as a file. */
export function downloadBackup(backup: Backup) {
  downloadFile(`workout-backup-${backup.exportedAt.slice(0, 10)}.json`, JSON.stringify(backup, null, 1), 'application/json');
}

/**
 * Restores a backup by adding its records, replacing ones with the same id.
 * Nothing that isn't in the backup is deleted. Restored records count as
 * changes, so they upload to the signed-in account.
 */
export async function importBackup(backup: Backup): Promise<void> {
  const tables = BACKUP_TABLES.map((t) => db.table(t));
  await db.transaction('rw', tables, async () => {
    for (const t of BACKUP_TABLES) {
      const rows = backup.data[t];
      if (!rows.length) continue;
      if (t === 'weights' || t === 'steps') {
        // One entry per day: a backup entry replaces this device's entry for that day.
        for (const w of rows) {
          await db.table(t).where('date').equals(w.date as string).and((x) => x.id !== w.id).delete();
        }
      }
      await db.table(t).bulkPut(rows);
    }
  });
}

