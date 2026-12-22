import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  initializeFirestore,
  onSnapshot,
  writeBatch,
  type Firestore,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../db/db';
import { ensureSeeded } from '../db/seed';
import { SYNCED_TABLES, onLocalChange, stripSyncMeta, type SyncedTable } from '../db/syncTracking';
import { activeConfig, setOwnConfig, type FirebaseWebConfig } from './backend';
import { firstSyncAction } from './merge';
import {
  applyRemote,
  clearLocal,
  collectDirty,
  localHasUserData,
  markUploaded,
  replaceAll,
  type RemoteRecord,
} from './local';
import { setSyncState } from './status';

/**
 * Sync engine: Google sign-in plus two-way sync between this device's
 * IndexedDB and Firestore.
 *
 * Data lives at users/{uid}/{table}/{id}; the security rules only let a
 * signed-in person read and write their own users/{uid} folder.
 *
 * - Download: a live listener per table. Incoming records are merged with
 *   the rules in merge.ts (newest change wins).
 * - Upload: local writes are marked dirty (db/syncTracking.ts); a short
 *   while after a change, all dirty records are uploaded in a batch and
 *   marked clean. Offline, they simply stay dirty until the next try.
 * - The device's IndexedDB stays the source the app reads from, so the app
 *   works the same offline.
 */

const UID_KEY = 'guy.sync.uid';
const PUSH_DELAY_MS = 1500;
const BATCH_LIMIT = 400;

let auth: Auth;
let fs: Firestore;
let started = false;
let usingOwn = false;
/** Shown after an automatic sign-out (e.g. an account that isn't invited). */
let signOutReason: string | null = null;
let currentUid: string | null = null;
let unsubscribers: Unsubscribe[] = [];
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let pushing: Promise<void> | null = null;
let pushAgain = false;
let ready = false; // first download done; uploads wait for it

function toSyncUser(u: User) {
  return { name: u.displayName, email: u.email, photoURL: u.photoURL };
}

const NOT_INVITED =
  "This Google account isn't invited to the default backup. To back up your own data, use your own Firebase (below).";

function describeError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  if (code === 'auth/unauthorized-domain') return 'This web address is not allowed to sign in (Firebase "Authorized domains").';
  if (code === 'auth/popup-blocked') return 'The sign-in window was blocked. Allow pop-ups and try again.';
  if (code === 'auth/network-request-failed') return 'No internet connection.';
  if (code === 'permission-denied') return 'The cloud refused access (check the Firestore security rules).';
  return (err as Error)?.message ?? String(err);
}

/** Starts the engine once per app load. */
export function startSync() {
  if (started) return;
  started = true;
  const { config, own } = activeConfig();
  usingOwn = own;
  setSyncState({ backend: { own, projectId: config.projectId } });
  const app = initializeApp(config, 'guy-workout-tracker');
  auth = getAuth(app);
  fs = initializeFirestore(app, { ignoreUndefinedProperties: true });

  onLocalChange(() => schedulePush());
  window.addEventListener('online', () => schedulePush(0));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') schedulePush(0);
  });

  onAuthStateChanged(auth, (user) => {
    if (user) void begin(user);
    else {
      stopListening();
      currentUid = null;
      setSyncState({ phase: 'signed_out', user: null, error: signOutReason });
      signOutReason = null;
    }
  });
}

export async function signIn(): Promise<void> {
  startSync();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
    setSyncState({ error: describeError(err) });
    throw err;
  }
}

/**
 * Signs out. Uploads anything pending first; refuses if that fails, so
 * nothing is lost. Then removes the account's data from this device and
 * puts the starter routine back.
 */
/**
 * Switches this device to another Firebase project (own config, or null for
 * the default). Data on the device is kept and uploads to the new project
 * after signing in there. Reloads the app.
 */
export async function switchBackend(config: FirebaseWebConfig | null): Promise<void> {
  if (started && auth.currentUser) {
    await flushUploads(8_000);
    stopListening();
    await fbSignOut(auth);
  }
  localStorage.removeItem(UID_KEY);
  setOwnConfig(config);
  location.reload();
}

export async function signOut(): Promise<void> {
  await flushUploads(10_000);
  if ((await collectDirty(db)).length > 0) {
    throw new Error("Some changes haven't been uploaded yet. Connect to the internet and try again.");
  }
  stopListening();
  await fbSignOut(auth);
  currentUid = null;
  localStorage.removeItem(UID_KEY);
  await clearLocal(db);
  await ensureSeeded(db);
}

function stopListening() {
  unsubscribers.forEach((u) => u());
  unsubscribers = [];
  ready = false;
  clearTimeout(pushTimer);
}

async function begin(user: User) {
  if (currentUid === user.uid) return;
  stopListening();
  currentUid = user.uid;
  setSyncState({ phase: 'syncing', user: toSyncUser(user), error: null });

  // Signed-in account differs from the one this device last synced with
  // (normally prevented by sign-out clearing the device): start clean so one
  // person's data never uploads into another's account.
  const previousUid = localStorage.getItem(UID_KEY);
  if (previousUid && previousUid !== user.uid) {
    await clearLocal(db);
    await ensureSeeded(db);
    localStorage.removeItem(UID_KEY);
  }

  const firstSnapshots = new Map<SyncedTable, RemoteRecord[]>();
  const early: [SyncedTable, QuerySnapshot][] = []; // changes that arrive while the first download is processed
  let resolveFirst!: () => void;
  const allFirst = new Promise<void>((r) => (resolveFirst = r));

  for (const table of SYNCED_TABLES) {
    const ref = collection(fs, 'users', user.uid, table);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (currentUid !== user.uid) return;
        if (!firstSnapshots.has(table)) {
          // Offline, Firestore may report an empty list from its cache; only
          // a real answer from the server counts for the first download.
          if (snap.metadata.fromCache) return;
          firstSnapshots.set(table, snap.docs.map((d) => d.data() as RemoteRecord));
          if (firstSnapshots.size === SYNCED_TABLES.length) resolveFirst();
          return;
        }
        if (ready) void applyChanges(table, snap);
        else early.push([table, snap]);
      },
      (err) => {
        console.error('Sync listener error', err);
        if ((err as { code?: string }).code === 'permission-denied' && !usingOwn && currentUid === user.uid) {
          // Not one of the invited accounts: sign out again, keeping this
          // device's data, and point to the own-Firebase option.
          signOutReason = NOT_INVITED;
          stopListening();
          void fbSignOut(auth);
          return;
        }
        setSyncState({ phase: 'error', error: describeError(err) });
      },
    );
    unsubscribers.push(unsub);
  }

  if (!navigator.onLine) setSyncState({ phase: 'offline' });
  await allFirst;
  if (currentUid !== user.uid) return;

  try {
    if (localStorage.getItem(UID_KEY) !== user.uid) {
      const action = firstSyncAction({
        remoteHasData: (firstSnapshots.get('settings') ?? []).length > 0,
        localHasUserData: await localHasUserData(db),
      });
      if (action === 'replace') {
        await replaceAll(db, Object.fromEntries(firstSnapshots) as Record<SyncedTable, RemoteRecord[]>);
      } else {
        for (const [table, records] of firstSnapshots) await applyRemote(db, table, records);
      }
      localStorage.setItem(UID_KEY, user.uid);
    } else {
      for (const [table, records] of firstSnapshots) await applyRemote(db, table, records);
    }
    ready = true;
    for (const [table, snap] of early.splice(0)) await applyChanges(table, snap);
    await runPush();
  } catch (err) {
    console.error('Sync failed', err);
    setSyncState({ phase: 'error', error: describeError(err) });
  }
}

async function applyChanges(table: SyncedTable, snap: QuerySnapshot) {
  const incoming = snap
    .docChanges()
    .filter((c) => c.type !== 'removed' && !c.doc.metadata.hasPendingWrites)
    .map((c) => c.doc.data() as RemoteRecord);
  try {
    await applyRemote(db, table, incoming);
  } catch (err) {
    console.error('Applying cloud changes failed', err);
  }
}

function schedulePush(delay = PUSH_DELAY_MS) {
  if (!ready) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void runPush(), delay);
}

/** Uploads all dirty records; runs one upload at a time. */
function runPush(): Promise<void> {
  if (pushing) {
    pushAgain = true;
    return pushing;
  }
  pushing = (async () => {
    try {
      do {
        pushAgain = false;
        await pushOnce();
      } while (pushAgain);
    } finally {
      pushing = null;
    }
  })();
  return pushing;
}

async function pushOnce() {
  const uid = currentUid;
  if (!uid || !ready) return;
  const dirty = await collectDirty(db);
  if (dirty.length === 0) {
    setSyncState({ phase: 'synced', lastSyncedAt: Date.now(), error: null });
    return;
  }
  setSyncState({ phase: navigator.onLine ? 'syncing' : 'offline' });
  try {
    for (let i = 0; i < dirty.length; i += BATCH_LIMIT) {
      const chunk = dirty.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(fs);
      for (const { table, record } of chunk) {
        batch.set(doc(fs, 'users', uid, table, record.id), stripSyncMeta(record));
      }
      // Resolves once the server has the data (waits while offline).
      await batch.commit();
      await markUploaded(db, chunk);
    }
    if (currentUid === uid) setSyncState({ phase: 'synced', lastSyncedAt: Date.now(), error: null });
  } catch (err) {
    console.error('Upload failed', err);
    setSyncState({ phase: 'error', error: describeError(err) });
  }
}

/** Waits for pending uploads, up to `timeoutMs`. */
async function flushUploads(timeoutMs: number) {
  if (!ready) return;
  clearTimeout(pushTimer);
  await Promise.race([runPush(), new Promise((r) => setTimeout(r, timeoutMs))]);
}
