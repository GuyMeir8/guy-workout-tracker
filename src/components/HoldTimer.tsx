import { useEffect, useRef, useState } from 'react';
import { alarm, tick } from '../lib/feedback';
import { useNow } from '../hooks/useNow';
import type { SetValues } from '../domain/session';

interface HoldTimerProps {
  target: number;
  unilateral: boolean;
  onDone: (values: SetValues) => void;
  onCancel: () => void;
}

type Phase = 'ready' | 'countdown' | 'running';
const LEAD_IN_MS = 3000;

/**
 * Hold timer: 3-second lead-in, then counts up. Shows time left until the
 * target, beeps and vibrates when it's reached, and keeps counting so
 * you can go past it. Stop logs the seconds held. For per-side exercises
 * it runs left, then right.
 */
export function HoldTimer({ target, unilateral, onDone, onCancel }: HoldTimerProps) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [startAt, setStartAt] = useState(0);
  const [leftResult, setLeftResult] = useState<number | null>(null);
  const now = useNow(100, phase !== 'ready');
  const lastCue = useRef<number | null>(null);

  const side = unilateral ? (leftResult === null ? 'Left' : 'Right') : null;
  const msFromStart = now - startAt;
  const elapsed = phase === 'running' ? Math.max(0, msFromStart / 1000) : 0;
  const countdown = Math.ceil(-msFromStart / 1000);

  // Lead-in ticks, switch to running, target alarm.
  useEffect(() => {
    if (phase === 'countdown') {
      if (msFromStart >= 0) {
        setPhase('running');
        lastCue.current = null;
      } else if (countdown !== lastCue.current) {
        lastCue.current = countdown;
        tick();
      }
    } else if (phase === 'running' && elapsed >= target && lastCue.current !== -1) {
      lastCue.current = -1;
      alarm();
    }
  }, [phase, msFromStart, countdown, elapsed, target]);

  const start = () => {
    setStartAt(Date.now() + LEAD_IN_MS);
    lastCue.current = null;
    setPhase('countdown');
  };

  const stop = () => {
    const seconds = Math.floor(elapsed);
    if (unilateral && leftResult === null) {
      setLeftResult(seconds);
      setPhase('ready');
    } else if (unilateral) {
      onDone({ left: leftResult ?? 0, right: seconds });
    } else {
      onDone({ value: seconds });
    }
  };

  const progress = Math.min(1, elapsed / Math.max(1, target));
  const reached = phase === 'running' && elapsed >= target;
  const R = 88;
  const C = 2 * Math.PI * R;

  let big: string;
  let caption: string;
  if (phase === 'countdown') {
    big = String(countdown);
    caption = 'Get ready';
  } else if (phase === 'running') {
    big = String(Math.floor(elapsed));
    caption = reached ? `Target reached · +${Math.floor(elapsed - target)} s` : `${Math.ceil(target - elapsed)} s to go`;
  } else {
    big = String(target);
    caption = 'Target (seconds)';
  }

  return (
    <div className="flex flex-col items-center">
      {side && (
        <p className="text-sm font-semibold tracking-widest text-accent uppercase">
          {side} side
          {leftResult !== null && <span className="ml-2 font-normal text-muted normal-case">Left: {leftResult} s</span>}
        </p>
      )}

      <div className="relative my-4 grid h-52 w-52 place-items-center">
        <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="100" cy="100" r={R} fill="none" stroke="var(--line)" strokeWidth="8" />
          <circle
            cx="100"
            cy="100"
            r={R}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            style={{ transition: 'stroke-dashoffset 100ms linear' }}
          />
        </svg>
        <div className="text-center">
          <div className={`text-6xl font-semibold tabular-nums ${reached ? 'text-accent' : ''}`}>{big}</div>
          <div className="mt-1 text-sm text-muted">{caption}</div>
        </div>
      </div>

      {phase === 'ready' ? (
        <button
          type="button"
          onClick={start}
          className="h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg active:opacity-90"
        >
          Start{side ? ` ${side.toLowerCase()} side` : ''}
        </button>
      ) : (
        <button
          type="button"
          onClick={stop}
          disabled={phase === 'countdown'}
          className="h-14 w-full rounded-2xl bg-fg text-base font-semibold text-bg active:opacity-90 disabled:opacity-40"
        >
          Stop
        </button>
      )}
      <button type="button" onClick={onCancel} className="mt-2 h-12 w-full text-sm font-medium text-muted">
        Cancel
      </button>
    </div>
  );
}
