import { useSyncExternalStore } from 'react';

/**
 * Sync status shown in the UI. Kept apart from the sync engine so screens
 * can read it without loading Firebase.
 */

export type SyncPhase =
  | 'loading' // finding out whether someone is signed in
  | 'signed_out'
  | 'syncing'
  | 'synced'
  | 'offline' // changes wait on this device until the connection is back
  | 'error';

export interface SyncUser {
  name: string | null;
  email: string | null;
  photoURL: string | null;
}

export interface SyncState {
  phase: SyncPhase;
  user: SyncUser | null;
  lastSyncedAt: number | null;
  error: string | null;
  /** Which Firebase project this device uses (known once the engine starts). */
  backend: { own: boolean; projectId: string } | null;
}

let state: SyncState = { phase: 'loading', user: null, lastSyncedAt: null, error: null, backend: null };
const listeners = new Set<() => void>();

export function getSyncState(): SyncState {
  return state;
}

export function setSyncState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribe, getSyncState);
}

/** Loads the sync engine (and Firebase) on demand. */
export const loadSyncEngine = () => import('./engine');
