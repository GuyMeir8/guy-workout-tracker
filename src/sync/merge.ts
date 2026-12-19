import type { SyncMeta } from '../db/syncTracking';

/** The fields the merge rules look at. */
export type SyncRecord = SyncMeta & { id: string; updatedAt: string };

/**
 * Whether a record downloaded from the cloud should replace the copy on this
 * device.
 * - Nothing here yet: take it.
 * - The local copy is already uploaded: the cloud copy is the truth, so take
 *   it unless it is identical.
 * - The local copy has changes not uploaded yet: newest `updatedAt` wins.
 */
export function shouldApplyRemote(local: SyncRecord | undefined, remote: SyncRecord): boolean {
  if (!local) return true;
  // Only records explicitly marked uploaded (0) count as clean; records saved
  // before sync existed have no mark and are treated as not uploaded.
  if (local._dirty === 0) return remote.updatedAt !== local.updatedAt;
  return remote.updatedAt > local.updatedAt;
}

export type FirstSyncAction = 'replace' | 'merge';

/**
 * What to do the first time an account syncs on this device.
 * - The account already has data and this device only has the starter
 *   routine (no workouts, activities or weights): replace the starter data
 *   with the account's data, so there are no duplicate exercises or workouts.
 * - Otherwise keep everything: local records upload, cloud records download.
 */
export function firstSyncAction(opts: { remoteHasData: boolean; localHasUserData: boolean }): FirstSyncAction {
  return opts.remoteHasData && !opts.localHasUserData ? 'replace' : 'merge';
}
