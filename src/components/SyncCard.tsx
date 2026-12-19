import { useState } from 'react';
import { useNavigate } from 'react-router';
import { formatDistanceToNowStrict } from 'date-fns';
import { loadSyncEngine, setSyncState, useSyncState, type SyncState } from '../sync/status';
import { useNow } from '../hooks/useNow';
import { Sheet } from './Sheet';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function statusLine(s: SyncState, now: number): { text: string; tone: 'ok' | 'busy' | 'warn' | 'bad' } {
  switch (s.phase) {
    case 'syncing':
      return { text: 'Syncing…', tone: 'busy' };
    case 'offline':
      return { text: "Offline. Changes are saved on this phone and upload when you're back online.", tone: 'warn' };
    case 'error':
      return { text: s.error ?? 'Sync problem', tone: 'bad' };
    case 'synced': {
      const ago =
        s.lastSyncedAt && now - s.lastSyncedAt > 60_000
          ? `${formatDistanceToNowStrict(s.lastSyncedAt)} ago`
          : 'just now';
      return { text: `Backed up · ${ago}`, tone: 'ok' };
    }
    default:
      return { text: '', tone: 'busy' };
  }
}

const DOT = { ok: 'bg-accent', busy: 'bg-muted animate-pulse', warn: 'bg-amber-400', bad: 'bg-red-400' };

/** Settings card: Google sign-in and backup status. */
export function SyncCard() {
  const s = useSyncState();
  const navigate = useNavigate();
  const backendLine = s.backend && (
    <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-xs text-muted">
      <span className="min-w-0">
        {s.backend.own ? (
          <>
            Your own Firebase: <span className="break-all text-fg">{s.backend.projectId}</span>
          </>
        ) : (
          'Default backup (invited accounts only)'
        )}
      </span>
      <button type="button" onClick={() => navigate('/own-firebase')} className="h-9 shrink-0 font-medium text-accent">
        {s.backend.own ? 'Change' : 'Use your own Firebase'}
      </button>
    </div>
  );
  const now = useNow(30_000, s.phase === 'synced');
  const [busy, setBusy] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [outError, setOutError] = useState<string | null>(null);

  const signIn = async () => {
    setBusy(true);
    setSyncState({ error: null });
    try {
      await (await loadSyncEngine()).signIn();
    } catch {
      // message is shown from the sync state
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    setBusy(true);
    setOutError(null);
    try {
      await (await loadSyncEngine()).signOut();
      setConfirmOut(false);
    } catch (err) {
      setOutError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (s.phase === 'loading') {
    return <div className="h-24 animate-pulse rounded-2xl bg-surface" />;
  }

  if (!s.user) {
    return (
      <div className="rounded-2xl bg-surface p-4">
        <p className="text-sm text-muted">
          Sign in to back up your workouts to your Google account. If something happens to your phone, sign in again
          and everything comes back.
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={signIn}
          className="mt-4 flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-fg font-medium text-bg disabled:opacity-60"
        >
          <GoogleIcon />
          {busy ? 'Signing in…' : 'Sign in with Google'}
        </button>
        {s.error && <p className="mt-3 text-sm text-red-400">{s.error}</p>}
        {backendLine}
      </div>
    );
  }

  const line = statusLine(s, now);
  const initial = (s.user.name ?? s.user.email ?? '?').charAt(0).toUpperCase();

  return (
    <div className="rounded-2xl bg-surface p-4">
      <div className="flex items-center gap-3">
        {s.user.photoURL ? (
          <img src={s.user.photoURL} alt="" referrerPolicy="no-referrer" className="h-10 w-10 rounded-full" />
        ) : (
          <span className="grid h-10 w-10 place-items-center rounded-full bg-accent-soft font-semibold text-accent">
            {initial}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{s.user.name ?? s.user.email}</p>
          {s.user.name && <p className="truncate text-xs text-muted">{s.user.email}</p>}
        </div>
      </div>
      <p className="mt-3 flex items-start gap-2 text-sm text-muted">
        <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[line.tone]}`} />
        <span>{line.text}</span>
      </p>
      <button
        type="button"
        onClick={() => {
          setOutError(null);
          setConfirmOut(true);
        }}
        className="mt-4 h-11 w-full rounded-xl bg-surface-2 text-sm font-medium active:bg-line"
      >
        Sign out
      </button>
      {backendLine}

      <Sheet open={confirmOut} title="Sign out?" onClose={() => !busy && setConfirmOut(false)}>
        <p className="text-sm text-muted">
          Your workouts stay safe in your Google account. They'll be removed from this phone until you sign in again.
        </p>
        {outError && <p className="mt-3 text-sm text-red-400">{outError}</p>}
        <div className="mt-5 grid gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={signOut}
            className="h-12 rounded-xl bg-red-500/15 font-medium text-red-400 disabled:opacity-60"
          >
            {busy ? 'Uploading and signing out…' : 'Sign out'}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmOut(false)}
            className="h-12 rounded-xl bg-surface-2 font-medium"
          >
            Cancel
          </button>
        </div>
      </Sheet>
    </div>
  );
}
