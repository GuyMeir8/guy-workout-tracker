import { useEffect, useMemo, useRef, useState } from 'react';
import { warmupPhaseAt, warmupPhases, type WarmupPhase } from '../domain/warmup';
import { scheduleCue, unlockAudio, vibrateCue, type Cue } from '../lib/feedback';
import { setBackgroundTimer } from '../lib/backgroundTimer';
import { useNow } from '../hooks/useNow';

interface WarmupTimerProps {
  name: string;
  sec: number;
  perSide: boolean;
  /** Called when the time is up (the timer then shows "Done" briefly before closing). */
  onDone: () => void;
  onClose: () => void;
}

const CLOSE_AFTER_MS = 1500;
const VIBRATE: Record<WarmupPhase['kind'], Cue> = { ready: 'tick', hold: 'go', switch: 'warning', done: 'alarm' };

/**
 * Hands-free timer for a warm-up item in seconds. One tap on Start runs all of
 * it; per side it goes left → time to switch → right. One long beep = hold,
 * two short = switch sides, two rising = finished.
 */
export function WarmupTimer({ name, sec, perSide, onDone, onClose }: WarmupTimerProps) {
  const [startAt, setStartAt] = useState<number | null>(null);
  const now = useNow(100, startAt !== null);
  const phases = useMemo(() => (startAt === null ? null : warmupPhases(startAt, sec, perSide)), [startAt, sec, perSide]);
  const phase = phases && warmupPhaseAt(phases, now);

  // Sounds are queued ahead so they play on time even with the screen off or in another app.
  useEffect(() => {
    if (!phases) return;
    const cues: [Cue, number][] = [];
    for (const p of phases) {
      const from = p.endsAt - p.total * 1000;
      if (p.kind === 'hold') cues.push(['go', from]);
      if (p.kind === 'switch') cues.push(['warning', from]);
      for (let s = 3; s >= 1; s--) {
        const at = p.endsAt - s * 1000;
        if (at > from || p.kind === 'ready') cues.push(['tick', at]);
      }
    }
    const endsAt = phases[phases.length - 1].endsAt;
    cues.push(['alarm', endsAt]);
    const cancels = cues.map(([cue, at]) => scheduleCue(cue, at));
    setBackgroundTimer({
      label: 'Warm-up',
      endsAt,
      doneTitle: `${name} done`,
      doneBody: 'Tap to go back to your workout',
    });
    return () => {
      cancels.forEach((c) => c());
      setBackgroundTimer(null);
    };
  }, [phases, name]);

  const callbacks = useRef({ onDone, onClose });
  callbacks.current = { onDone, onClose };
  const kind = phase?.kind;

  // Vibrate on each step (the sound is already queued).
  useEffect(() => {
    if (kind) vibrateCue(VIBRATE[kind]);
  }, [kind]);

  // Tick the item off, and stay open long enough for the end beep to finish.
  useEffect(() => {
    if (kind !== 'done') return;
    callbacks.current.onDone();
    const id = window.setTimeout(() => callbacks.current.onClose(), CLOSE_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [kind]);

  const start = () => {
    unlockAudio();
    setStartAt(Date.now());
  };

  const left = phase ? Math.min(phase.total, Math.max(0, (phase.endsAt - now) / 1000)) : sec;
  const fraction = !phase ? 1 : phase.total ? left / phase.total : 0;
  const holding = !phase || phase.kind === 'hold' || phase.kind === 'done';
  const heading = !phase
    ? perSide
      ? 'Left, then right'
      : ''
    : phase.kind === 'ready'
      ? 'Get ready'
      : phase.kind === 'switch'
        ? 'Switch sides'
        : phase.kind === 'done'
          ? 'Finished'
          : 'Hold';
  const R = 88;
  const C = 2 * Math.PI * R;

  return (
    <div className="flex flex-col items-center text-center">
      <p className={`min-h-7 text-lg font-semibold ${holding ? 'text-accent' : 'text-amber-400'}`} aria-live="polite">
        {heading}
        {phase?.side && ` · ${phase.side}${phase.kind === 'hold' ? ' side' : ' side next'}`}
      </p>

      <div className="relative my-4 grid h-52 w-52 place-items-center">
        <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="100" cy="100" r={R} fill="none" stroke="var(--line)" strokeWidth="8" />
          <circle
            cx="100"
            cy="100"
            r={R}
            fill="none"
            stroke={holding ? 'var(--accent)' : '#fbbf24'}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fraction)}
            style={{ transition: 'stroke-dashoffset 100ms linear, stroke 200ms' }}
          />
        </svg>
        <div>
          <div className="text-6xl font-semibold tabular-nums">{phase?.kind === 'done' ? '✓' : Math.ceil(left)}</div>
          {!phase && <div className="mt-1 text-sm text-muted">{perSide ? 'seconds per side' : 'seconds'}</div>}
        </div>
      </div>

      {!phase && (
        <button
          type="button"
          onClick={start}
          className="h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg active:opacity-90"
        >
          Start
        </button>
      )}
      <button
        type="button"
        onClick={onClose}
        className="mt-2 h-12 w-full rounded-2xl border border-edge text-sm font-medium text-muted active:bg-surface-2"
      >
        {!phase ? 'Cancel' : phase.kind === 'done' ? 'Close' : 'Stop'}
      </button>
    </div>
  );
}
