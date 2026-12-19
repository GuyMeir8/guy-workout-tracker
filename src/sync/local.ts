import type { Table } from 'dexie';
import type { WorkoutDB } from '../db/db';
import { SYNCED_TABLES, markSyncTransaction, type SyncedTable } from '../db/syncTracking';
import { shouldApplyRemote, type SyncRecord } from './merge';

/**
 * Local side of sync: reading and writing this device's IndexedDB on behalf
 * of the sync engine. No Firebase code here, so it can be unit-tested.
 */

export type RemoteRecord = SyncRecord & Record<string, unknown>;
export interface DirtyItem {
  table: SyncedTable;
  record: RemoteRecord;
}

function tableOf(db: WorkoutDB, name: SyncedTable) {
  return db.table(name) as Table<RemoteRecord, string>;
}

function allTables(db: WorkoutDB) {
  return SYNCED_TABLES.map((t) => db.table(t));
}

const clean = (remote: RemoteRecord, rev: number | undefined): RemoteRecord => ({
  ...remote,
  _dirty: 0,
  _rev: rev ?? 0,
});

/** Saves downloaded records where the merge rules say so. Returns how many were written. */
export async function applyRemote(db: WorkoutDB, table: SyncedTable, remotes: RemoteRecord[]): Promise<number> {
  if (!remotes.length) return 0;
  const t = tableOf(db, table);
  let written = 0;
  await db.transaction('rw', t, async (tx) => {
    markSyncTransaction(tx);
    const locals = await t.bulkGet(remotes.map((r) => r.id));
    for (let i = 0; i < remotes.length; i++) {
      const local = locals[i];
      if (!shouldApplyRemote(local, remotes[i])) continue;
      try {
        await t.put(clean(remotes[i], local?._rev));
        written++;
      } catch (err) {
        // e.g. two weight entries for the same day from different devices.
        console.warn(`Sync: skipped ${table}/${remotes[i].id}`, err);
      }
    }
  });
  return written;
}

/** Replaces everything on this device with the account's data. */
export async function replaceAll(db: WorkoutDB, data: Record<SyncedTable, RemoteRecord[]>): Promise<void> {
  await db.transaction('rw', allTables(db), async (tx) => {
    markSyncTransaction(tx);
    for (const name of SYNCED_TABLES) {
      const t = tableOf(db, name);
      await t.clear();
      await t.bulkPut(data[name].map((r) => clean(r, 0)));
    }
  });
}

/** Deletes all synced data from this device (used on sign-out). */
export async function clearLocal(db: WorkoutDB): Promise<void> {
  await db.transaction('rw', allTables(db), async (tx) => {
    markSyncTransaction(tx);
    for (const name of SYNCED_TABLES) await tableOf(db, name).clear();
  });
}

/** Records changed on this device and not uploaded yet. */
export async function collectDirty(db: WorkoutDB): Promise<DirtyItem[]> {
  const out: DirtyItem[] = [];
  for (const table of SYNCED_TABLES) {
    const rows = await tableOf(db, table)
      .filter((r) => r._dirty !== 0) // includes records saved before sync existed
      .toArray();
    for (const record of rows) out.push({ table, record });
  }
  return out;
}

/**
 * Marks uploaded records as clean, unless they changed again while the
 * upload was running (their `_rev` moved on); those stay dirty and go up
 * with the next upload.
 */
export async function markUploaded(db: WorkoutDB, items: DirtyItem[]): Promise<void> {
  await db.transaction('rw', allTables(db), async (tx) => {
    markSyncTransaction(tx);
    for (const { table, record } of items) {
      const t = tableOf(db, table);
      const current = await t.get(record.id);
      if (current && current._rev === record._rev) await t.put({ ...current, _dirty: 0 });
    }
  });
}

/** True if this device has anything the person logged (not just the starter routine). */
export async function localHasUserData(db: WorkoutDB): Promise<boolean> {
  const counts = await Promise.all([db.sessions.count(), db.activities.count(), db.weights.count()]);
  return counts.some((n) => n > 0);
}
