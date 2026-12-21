import type { DBCore, DBCoreTable, Dexie, Middleware, Transaction } from 'dexie';
import { nowIso } from '../domain/ids';

/**
 * Change tracking for sync.
 *
 * Every record written by the app itself is stamped with:
 * - `_dirty: 1`: not uploaded yet (records with no mark, saved before sync
 *   existed, count as not uploaded too; only `_dirty: 0` means uploaded);
 * - `_rev`: a counter that goes up on every local write, so the uploader
 *   can tell whether a record changed again while it was being uploaded;
 * - a fresh `updatedAt`, used to settle conflicts (newest wins).
 *
 * Writes made by the sync engine (records downloaded from the cloud, or the
 * "uploaded" mark) run in a transaction flagged with `markSyncTransaction`
 * and are left untouched.
 */

/** Tables that are synced. Each maps to users/{uid}/{table} in Firestore. */
export const SYNCED_TABLES = ['exercises', 'templates', 'sessions', 'activities', 'weights', 'steps', 'settings'] as const;
export type SyncedTable = (typeof SYNCED_TABLES)[number];

export interface SyncMeta {
  _dirty?: 0 | 1;
  _rev?: number;
}

const FROM_SYNC = Symbol('fromSync');
const synced = new Set<string>(SYNCED_TABLES);

type Listener = (table: SyncedTable) => void;
let listener: Listener | null = null;

/** Called after every local write to a synced table (the uploader uses it). */
export function onLocalChange(fn: Listener | null) {
  listener = fn;
}

/** Marks a Dexie transaction as made by the sync engine. Call it first thing inside the transaction. */
export function markSyncTransaction(tx: Transaction) {
  (tx.idbtrans as unknown as Record<symbol, boolean>)[FROM_SYNC] = true;
}

function stamp(value: Record<string, unknown> & SyncMeta, now: string) {
  return { ...value, updatedAt: now, _dirty: 1 as const, _rev: (value._rev ?? 0) + 1 };
}

export const syncTrackingMiddleware: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'syncTracking',
  create(down) {
    return {
      ...down,
      table(name) {
        const table = down.table(name);
        if (!synced.has(name)) return table;
        const wrapped: DBCoreTable = {
          ...table,
          mutate(req) {
            const fromSync = (req.trans as unknown as Record<symbol, boolean>)[FROM_SYNC];
            if (fromSync) return table.mutate(req);
            if (req.type === 'add' || req.type === 'put') {
              const now = nowIso();
              req = { ...req, values: req.values.map((v) => stamp(v, now)) };
            }
            return table.mutate(req).then((res) => {
              listener?.(name as SyncedTable);
              return res;
            });
          },
        };
        return wrapped;
      },
    };
  },
};

export function installSyncTracking(db: Dexie) {
  db.use(syncTrackingMiddleware);
}

/** Removes the sync bookkeeping fields before a record is uploaded. */
export function stripSyncMeta<T extends SyncMeta>(record: T): Omit<T, '_dirty' | '_rev'> {
  const { _dirty, _rev, ...rest } = record;
  return rest;
}
