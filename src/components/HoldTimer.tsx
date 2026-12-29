import { useEffect, useRef, useState } from 'react';
import { scheduleCue, vibrateCue } from '../lib/feedback';
import { setBackgroundTimer } from '../lib/backgroundTimer';
import { useNow } from '../hooks/useNow';
import type { SetValues } from '../domain/session';
import type { Side } from '../domain/types';

interface HoldTimerProps {
  target: number;
  unilateral: boolean;
  /** Per side: time only this side (the other one is already logged). */
  only?: Side;
  onDone: (values: SetValues) => void;
  onCancel: () => void;
}

type Phase = 'ready' | 'countdown' | 'running';
type Cue = 'go' | 'ten' | 'end';
const LEAD_IN_MS = 3000;
const WARNING_AT = 10;

/**
 * Hold timer: 3-second lead-in, then counts down from the target to 0.
 * Sounds: a long beep when the hold starts, two short beeps with 10 seconds
 * left, and a rising alarm at 0. After 0 it keeps counting (+1, +2 ...) so
 * you can hold longer. Stop logs the total seconds held. For per-side
 * exercises it runs left, then right.
 */
export function HoldTimer({ target, unilateral, only, onDone, onCancel }: HoldTimerProps) {
  const [phase, setPhase] = useState<Phase>('ready');
  const [startAt, setStartAt] = useState(0);
  const [leftResult, setLeftResult] = useState<number | null>(null);
  const now = useNow(100, phase !== 'ready');
  const lastTick = useRef<number | null>(null);
  const cues = useRef(new Set<Cue>());
  // Sounds are queued when the hold starts, so they play on time even in another app.
  const queued = useRef<(() => void)[]>([]);
  const clearQueued = () => {
    queued.current.forEach((cancel) => cancel());
    queued.current = [];
    setBackgroundTimer(null);
  };
  useEffect(() => clearQueued, []);

  const side = unilateral ? ((only ?? (leftResult === null ? 'left' : 'right')) === 'left' ? 'Left' : 'Right') : null;
  const msFromStart = now - startAt;
  const elapsed = phase === 'running' ? Math.max(0, msFromStart / 1000) : 0;
  const remaining = target - elapsed;
  const leadIn = Math.ceil(-msFromStart / 1000);

  // Sounds: lead-in ticks, start, 10 s left, end.
  useEffect(() => {
    const once = (cue: Cue, play: () => void) => {
      if (cues.current.has(cue)) return;
      cues.current.add(cue);
      play();
    };
    if (phase === 'countdown') {
      if (msFromStart >= 0) {
        setPhase('running');
        once('go', () => vibrateCue('go'));
      } else if (leadIn <= LEAD_IN_MS / 1000 && leadIn !== lastTick.current) {
        // (The guard skips one stale frame right after Start.)
        lastTick.current = leadIn;
        vibrateCue('tick');
      }
    } else if (phase === 'running') {
      if (remaining <= 0) once('end', () => vibrateCue('alarm'));
      // Only warn if the hold is longer than 10 s (otherwise it clashes with the start beep).
      else if (target > WARNING_AT && remaining <= WARNING_AT) once('ten', () => vibrateCue('warning'));
    }
  }, [phase, msFromStart, leadIn, remaining, target]);

  const start = () => {
    const at = Date.now() + LEAD_IN_MS;
    const endsAt = at + target * 1000;
    clearQueued();
    queued.current = [
      ...[3, 2, 1].map((n) => scheduleCue('tick', at - n * 1000)),
      scheduleCue('go', at),
      ...(target > WARNING_AT ? [scheduleCue('warning', endsAt - WARNING_AT * 1000)] : []),
      scheduleCue('alarm', endsAt),
    ];
    setBackgroundTimer({ label: 'Hold', endsAt, doneTitle: 'Hold target reached', doneBody: `${target} s – stop when you're done.` });
    setStartAt(at);
    lastTick.current = null;
    cues.current = new Set();
    setPhase('countdown');
  };

  const stop = () => {
    clearQueued();
    const seconds = Math.floor(elapsed);
    if (unilateral && only) {
      onDone(only === 'left' ? { left: seconds } : { right: seconds });
    } else if (unilateral && leftResult === null) {
      setLeftResult(seconds);
      setPhase('ready');
    } else if (unilateral) {
      onDone({ left: leftResult ?? 0, right: seconds });
    } else {
      onDone({ value: seconds });
    }
  };

  const over = phase === 'running' && remaining <= 0;
  const warn = phase === 'running' && !over && remaining <= WARNING_AT;
  // The ring empties as time runs down.
  const fraction = phase === 'running' ? Math.max(0, remaining) / Math.max(1, target) : 1;
  const R = 88;
  const C = 2 * Math.PI * R;

  let big: string;
  let caption: string;
  if (phase === 'countdown') {
    big = String(Math.min(leadIn, LEAD_IN_MS / 1000));
    caption = 'Get ready';
  } else if (phase === 'running') {
    big = over ? `+${Math.floor(-remaining)}` : String(Math.ceil(remaining));
    caption = over ? `Target reached · ${Math.floor(elapsed)} s held` : `of ${target} s`;
  } else {
    big = String(target);
    caption = 'seconds';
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
            stroke={warn ? '#fbbf24' : 'var(--accent)'}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fraction)}
            style={{ transition: 'stroke-dashoffset 100ms linear, stroke 200ms' }}
          />
        </svg>
        <div className="text-center" aria-live="off">
          <div
            className={`text-6xl font-semibold tabular-nums transition-colors ${
              over ? 'text-accent' : warn ? 'text-amber-400' : ''
            }`}
          >
            {big}
          </div>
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
