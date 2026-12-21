import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WorkoutDB } from '../db/db';
import { ensureSeeded } from '../db/seed';
import { markSyncTransaction, onLocalChange, stripSyncMeta } from '../db/syncTracking';
import { firstSyncAction, shouldApplyRemote } from './merge';
import { applyRemote, clearLocal, collectDirty, localHasUserData, markUploaded, replaceAll, type RemoteRecord } from './local';

let n = 0;
let db: WorkoutDB;
beforeEach(() => {
  db = new WorkoutDB(`sync-test-${++n}`);
});
afterEach(async () => {
  onLocalChange(null);
  await db.delete();
});

const T1 = '2026-12-01T10:00:00.000Z';
const T2 = '2026-12-02T10:00:00.000Z';

describe('merge rules', () => {
  const rec = (updatedAt: string, dirty?: 0 | 1) => ({ id: 'x', updatedAt, _dirty: dirty });

  it('takes a cloud record that is missing here', () => {
    expect(shouldApplyRemote(undefined, rec(T1))).toBe(true);
  });
  it('takes the cloud copy over an uploaded local copy unless identical', () => {
    expect(shouldApplyRemote(rec(T2, 0), rec(T1))).toBe(true);
    expect(shouldApplyRemote(rec(T1, 0), rec(T1))).toBe(false);
  });
  it('with unsaved local changes, the newest change wins', () => {
    expect(shouldApplyRemote(rec(T1, 1), rec(T2))).toBe(true);
    expect(shouldApplyRemote(rec(T2, 1), rec(T1))).toBe(false);
  });
  it('treats a local record with no sync mark (saved before sync existed) as not uploaded', () => {
    expect(shouldApplyRemote(rec(T2), rec(T1))).toBe(false);
    expect(shouldApplyRemote(rec(T1), rec(T2))).toBe(true);
  });
  it('first sync replaces only a starter-only device when the account has data', () => {
    expect(firstSyncAction({ remoteHasData: true, localHasUserData: false })).toBe('replace');
    expect(firstSyncAction({ remoteHasData: true, localHasUserData: true })).toBe('merge');
    expect(firstSyncAction({ remoteHasData: false, localHasUserData: false })).toBe('merge');
    expect(firstSyncAction({ remoteHasData: false, localHasUserData: true })).toBe('merge');
  });
});

describe('change tracking', () => {
  it('marks every local write dirty, bumps its revision and stamps updatedAt', async () => {
    const changed: string[] = [];
    onLocalChange((t) => changed.push(t));
    await db.weights.add({ id: 'w1', date: '2026-12-01', kg: 80, createdAt: T1, updatedAt: T1 });
    let w = (await db.weights.get('w1')) as unknown as RemoteRecord;
    expect(w._dirty).toBe(1);
    expect(w._rev).toBe(1);
    expect(w.updatedAt > T1).toBe(true);

    await db.weights.update('w1', { kg: 79.5 });
    w = (await db.weights.get('w1')) as unknown as RemoteRecord;
    expect(w._rev).toBe(2);
    expect(w.kg).toBe(79.5);
    expect(changed).toEqual(['weights', 'weights']);
  });

  it('seeding marks the starter routine for upload', async () => {
    await ensureSeeded(db);
    const dirty = await collectDirty(db);
    expect(dirty.filter((d) => d.table === 'exercises')).toHaveLength(13);
    expect(dirty.filter((d) => d.table === 'templates')).toHaveLength(3);
    expect(dirty.filter((d) => d.table === 'settings')).toHaveLength(1);
  });

  it('strips the bookkeeping fields before upload', () => {
    expect(stripSyncMeta({ id: 'a', updatedAt: T1, _dirty: 1, _rev: 3 })).toEqual({ id: 'a', updatedAt: T1 });
  });
});

describe('local sync operations', () => {
  it('downloaded records are stored clean and do not count as local changes', async () => {
    const changed: string[] = [];
    onLocalChange((t) => changed.push(t));
    const written = await applyRemote(db, 'weights', [{ id: 'w1', date: '2026-12-01', kg: 80, updatedAt: T1, createdAt: T1 }]);
    expect(written).toBe(1);
    const w = (await db.weights.get('w1')) as unknown as RemoteRecord;
    expect(w._dirty).toBe(0);
    expect(w.updatedAt).toBe(T1); // not re-stamped
    expect(await collectDirty(db)).toEqual([]);
    expect(changed).toEqual([]);
  });

  it('does not overwrite a newer unsaved local change', async () => {
    await db.weights.add({ id: 'w1', date: '2026-12-01', kg: 79, createdAt: T1, updatedAt: T1 });
    const written = await applyRemote(db, 'weights', [{ id: 'w1', date: '2026-12-01', kg: 80, updatedAt: T1, createdAt: T1 }]);
    expect(written).toBe(0);
    expect((await db.weights.get('w1'))!.kg).toBe(79);
  });

  it('uploads records saved before sync existed', async () => {
    await db.transaction('rw', db.exercises, async (tx) => {
      markSyncTransaction(tx); // write without the sync mark, like the old app did
      await db.exercises.add({ id: 'old', name: 'Push-ups', kind: 'reps', unilateral: false, step: 1, archived: false, createdAt: T1, updatedAt: T1 });
    });
    const dirty = await collectDirty(db);
    expect(dirty.map((d) => d.record.id)).toEqual(['old']);
    await markUploaded(db, dirty);
    expect(await collectDirty(db)).toEqual([]);
  });

  it('marks uploaded records clean, but keeps ones edited during the upload dirty', async () => {
    await db.weights.bulkAdd([
      { id: 'a', date: '2026-12-01', kg: 80, createdAt: T1, updatedAt: T1 },
      { id: 'b', date: '2026-12-02', kg: 81, createdAt: T1, updatedAt: T1 },
    ]);
    const dirty = await collectDirty(db);
    await db.weights.update('b', { kg: 82 }); // changed while "uploading"
    await markUploaded(db, dirty);
    const left = await collectDirty(db);
    expect(left.map((d) => d.record.id)).toEqual(['b']);
  });

  it('replaceAll swaps the starter routine for the account data', async () => {
    await ensureSeeded(db);
    const remoteSettings = { id: 'settings', rotation: ['t1'], trainingDays: [1], restTimerSec: 90, theme: 'light', updatedAt: T1 };
    await replaceAll(db, {
      exercises: [],
      templates: [{ id: 't1', code: 'A', name: 'Mine', warmup: [], exercises: [], createdAt: T1, updatedAt: T1 }],
      sessions: [],
      activities: [],
      weights: [],
      steps: [],
      settings: [remoteSettings],
    });
    expect(await db.exercises.count()).toBe(0);
    expect((await db.templates.toArray()).map((t) => t.name)).toEqual(['Mine']);
    expect((await db.settings.get('settings'))!.restTimerSec).toBe(90);
    expect(await collectDirty(db)).toEqual([]);
  });

  it('knows whether the device has anything logged', async () => {
    await ensureSeeded(db);
    expect(await localHasUserData(db)).toBe(false);
    await db.weights.add({ id: 'w', date: '2026-12-01', kg: 80, createdAt: T1, updatedAt: T1 });
    expect(await localHasUserData(db)).toBe(true);
    await clearLocal(db);
    expect(await localHasUserData(db)).toBe(false);
    expect(await db.settings.count()).toBe(0);
  });
});
