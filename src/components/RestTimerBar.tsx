import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { scheduleCue, vibrateCue } from '../lib/feedback';
import { PictureInPicture2 } from 'lucide-react';
import {
  closeTimerPip,
  openTimerPip,
  pipOpen,
  pipSupported,
  setPipKeepOpen,
  setPipUserCloseHandler,
  type PipFrame,
} from '../lib/timerPip';
import { popOutWanted, setPopOutWanted } from '../lib/restTimerStore';
import { askNotificationPermission, notificationsSupported, setBackgroundTimer } from '../lib/backgroundTimer';
import { formatClock, useNow } from '../hooks/useNow';

interface RestTimerBarProps {
  /** When the rest ends (ms since epoch). */
  endsAt: number;
  totalSec: number;
  onAdjust: (deltaSec: number) => void;
  onDismiss: () => void;
  /** Superset training: the exercise that comes next, shown with the time. */
  next?: string;
  /** A short pause to change sides instead of a rest. */
  switching?: boolean;
  /**
   * The pop-out stays open when you come back to the app,
   * and after a refresh it reopens on your next tap.
   */
  keepPopOut?: boolean;
}

const ASKED_KEY = 'guy.timerAlerts.asked';
const WARN_SEC = 10;

/**
 * Floating rest countdown. Beeps and vibrates at zero, then hides itself.
 * While you're in another app it shows as a phone notification and still
 * beeps at zero.
 */
export function RestTimerBar({ endsAt, totalSec, onAdjust, onDismiss, next, switching = false, keepPopOut = false }: RestTimerBarProps) {
  const now = useNow(250);
  const title = switching ? 'Switch sides' : 'Rest';
  const doneTitle = switching ? 'Switch done' : 'Rest done';
  const remaining = (endsAt - now) / 1000;
  const done = remaining <= 0;
  const alarmedFor = useRef<number | null>(null);
  const [askAlerts, setAskAlerts] = useState(
    () => notificationsSupported() && Notification.permission === 'default' && !localStorage.getItem(ASKED_KEY),
  );

  // The end beep is queued ahead (so it plays even in the background), plus the notification.
  useEffect(() => {
    if (endsAt <= Date.now()) return;
    const cancels = [scheduleCue('alarm', endsAt)];
    // Two short beeps 10 seconds before the end (if the rest is longer than that).
    if (endsAt - Date.now() > WARN_SEC * 1000) cancels.push(scheduleCue('warning', endsAt - WARN_SEC * 1000));
    setBackgroundTimer({
      label: title,
      endsAt,
      doneTitle: next ? `Go – ${next}` : 'Rest done – go!',
      doneBody: next ? `Time for ${next}.` : 'Time for your next set.',
      warnBefore: WARN_SEC,
    });
    return () => {
      cancels.forEach((c) => c());
      setBackgroundTimer(null);
    };
  }, [endsAt, next, title]);

  // Floating window over other apps (picture-in-picture), opened with the pop-out button.
  const frameFor = useRef<() => PipFrame>(() => ({ label: 'Rest', text: '', progress: 0, done: false }));
  frameFor.current = () => {
    const left = (endsAt - Date.now()) / 1000;
    return left <= 0
      ? { label: doneTitle, text: 'Go!', progress: 1, done: true }
      : { label: title, text: formatClock(left), progress: 1 - left / Math.max(1, totalSec), done: false };
  };
  const [popped, setPopped] = useState(false);
  const popOut = async () => {
    const ok = await openTimerPip(() => frameFor.current());
    setPopped(ok);
    if (ok && keepPopOut) setPopOutWanted(true);
  };

  // Keep the pop-out open in the app, and bring it back after a refresh.
  const [reopenOnTap, setReopenOnTap] = useState(false);
  useEffect(() => {
    if (!keepPopOut) return;
    setPipKeepOpen(true);
    setPipUserCloseHandler(() => {
      setPopOutWanted(false);
      setPopped(false);
    });
    return () => {
      setPipKeepOpen(false);
      setPipUserCloseHandler(null);
    };
  }, [keepPopOut]);
  useEffect(() => {
    if (!keepPopOut || !pipSupported() || pipOpen() || !popOutWanted() || endsAtRef.current <= Date.now()) return;
    // Browsers only open it from a tap, so the next tap anywhere reopens it.
    setReopenOnTap(true);
    let alive = true;
    const onTap = () => {
      // After the tap is handled (a tap on Skip ends the rest first).
      window.setTimeout(() => {
        if (!alive || endsAtRef.current <= Date.now()) return;
        void openTimerPip(() => frameFor.current()).then((ok) => {
          if (alive) {
            setPopped(ok);
            setReopenOnTap(false);
          }
        });
      }, 0);
    };
    document.addEventListener('click', onTap, { capture: true, once: true });
    return () => {
      alive = false;
      document.removeEventListener('click', onTap, { capture: true });
    };
  }, [keepPopOut]);
  useEffect(
    () => () => {
      if (!pipOpen()) return;
      // Skipped: close now. Finished: leave "Go!" up a little longer.
      if ((endsAtRef.current - Date.now()) > 0) void closeTimerPip();
      else window.setTimeout(() => void closeTimerPip(), 6000);
    },
    [],
  );
  const endsAtRef = useRef(endsAt);
  endsAtRef.current = endsAt;

  const answerAlerts = async (allow: boolean) => {
    localStorage.setItem(ASKED_KEY, '1');
    setAskAlerts(false);
    if (allow) await askNotificationPermission();
  };

  const warnedFor = useRef<number | null>(null);
  const warnNow = !done && remaining <= WARN_SEC;
  useEffect(() => {
    if (!warnNow || warnedFor.current === endsAt) return;
    warnedFor.current = endsAt;
    // (Skipped if the rest started with 10 s or less: no beep was queued then either.)
    if (totalSec > WARN_SEC) vibrateCue('warning');
  }, [warnNow, endsAt, totalSec]);

  useEffect(() => {
    if (!done || alarmedFor.current === endsAt) return;
    alarmedFor.current = endsAt;
    vibrateCue('alarm');
    const id = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(id);
  }, [done, endsAt, onDismiss]);

  const progress = Math.min(1, Math.max(0, 1 - remaining / Math.max(1, totalSec)));

  return createPortal(
    <div
      className="animate-sheet-in fixed inset-x-0 bottom-0 z-20 px-3"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.75rem)' }}
      role="timer"
      aria-live="off"
    >
      <div className="relative mx-auto max-w-md overflow-hidden rounded-2xl border border-edge bg-surface-2 shadow-2xl shadow-black/40">
        <div
          className="absolute inset-y-0 left-0 bg-accent-soft"
          style={{ width: `${progress * 100}%`, transition: 'width 250ms linear' }}
        />
        <div className="relative flex h-16 items-center gap-2 pr-2 pl-4">
          <div className="flex-1">
            <div className="truncate text-xs text-muted">
              {done ? doneTitle : title}
              {next ? ` · next: ${next}` : ''}
              {reopenOnTap && !done ? ' · tap to pop out again' : ''}
            </div>
            <div className={`text-2xl font-semibold tabular-nums ${done ? 'text-accent' : ''}`}>
              {done ? 'Go!' : formatClock(remaining)}
            </div>
          </div>
          {!done && !switching && (
            <>
              <button type="button" onClick={() => onAdjust(-15)} className="h-12 w-14 rounded-xl text-sm font-medium text-muted active:bg-line">
                −15
              </button>
              <button type="button" onClick={() => onAdjust(15)} className="h-12 w-14 rounded-xl text-sm font-medium text-muted active:bg-line">
                +15
              </button>
            </>
          )}
          {!done && !switching && pipSupported() && (
            <button
              type="button"
              aria-label="Pop out timer (floats over other apps)"
              onClick={popOut}
              className={`grid h-12 w-11 place-items-center rounded-xl active:bg-line ${popped ? 'text-accent' : 'text-muted'}`}
            >
              <PictureInPicture2 size={20} strokeWidth={1.75} />
            </button>
          )}
          <button type="button" onClick={onDismiss} className="h-12 rounded-xl px-4 text-sm font-semibold active:bg-line">
            {done ? 'OK' : 'Skip'}
          </button>
        </div>
        {askAlerts && !done && (
          <div className="relative flex items-center gap-1 border-t border-line py-1 pr-1 pl-4 text-sm">
            <span className="flex-1 text-muted">Alert me when I'm in another app?</span>
            <button type="button" onClick={() => answerAlerts(true)} className="h-9 rounded-lg px-3 font-semibold text-accent active:bg-line">
              Allow
            </button>
            <button type="button" aria-label="Not now" onClick={() => answerAlerts(false)} className="h-9 w-9 rounded-lg text-lg text-muted active:bg-line">
              ×
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
