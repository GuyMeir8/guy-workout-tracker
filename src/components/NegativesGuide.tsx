import { useEffect, useRef, useState } from 'react';
import { negativesDoneAt, negPhaseAt } from '../domain/negatives';
import type { NegativesConfig } from '../domain/types';
import { scheduleCue, unlockAudio, vibrateCue, type Cue } from '../lib/feedback';
import { setBackgroundTimer } from '../lib/backgroundTimer';
import { useNow } from '../hooks/useNow';
import { Stepper } from './Stepper';

interface NegativesGuideProps {
  exerciseName: string;
  reps: number;
  negatives: number;
  config: NegativesConfig;
  onCancel: () => void;
  /** Called once the set is over, with what was done. */
  onDone: (values: { value: number; negatives: number }) => void;
}

/**
 * Guided set with negatives: "Do 3 pull-ups" → you tap Done → for each
 * negative, a "Get up" countdown then a "Lower slowly" countdown, with beeps
 * (two short = get up, one long = lower, two rising = finished).
 */
export function NegativesGuide({ exerciseName, reps: targetReps, negatives, config, onCancel, onDone }: NegativesGuideProps) {
  const [reps, setReps] = useState(targetReps);
  const [count, setCount] = useState(negatives);
  const [startAt, setStartAt] = useState<number | null>(null);
  const now = useNow(100);
  const finished = useRef(false);
  const { upSec, downSec } = config;
  const negativesOnly = targetReps === 0;

  const phase = startAt === null ? null : negPhaseAt(startAt, count, upSec, downSec, now);

  // Sounds are queued ahead so they play on time even with the screen off or in another app.
  useEffect(() => {
    if (startAt === null) return;
    const cycle = (upSec + downSec) * 1000;
    const cues: [Cue, number][] = [];
    for (let k = 0; k < count; k++) {
      const up = startAt + k * cycle;
      const down = up + upSec * 1000;
      const end = down + downSec * 1000;
      cues.push(['warning', up]);
      for (let s = 3; s >= 1; s--) if (down - s * 1000 > up) cues.push(['tick', down - s * 1000]);
      cues.push(['go', down]);
      for (let s = 3; s >= 1; s--) if (end - s * 1000 > down) cues.push(['tick', end - s * 1000]);
    }
    const endsAt = startAt + count * cycle;
    cues.push(['alarm', endsAt]);
    const cancels = cues.map(([cue, at]) => scheduleCue(cue, at));
    setBackgroundTimer({
      label: 'Negatives',
      endsAt,
      doneTitle: 'Negatives done',
      doneBody: 'Tap to go back to your workout',
    });
    return () => {
      cancels.forEach((c) => c());
      setBackgroundTimer(null);
    };
  }, [startAt, count, upSec, downSec]);

  // Vibrate on each change of phase (sound is already queued).
  const lastPhase = useRef<string | null>(null);
  const key = phase ? `${phase.kind}-${phase.rep}` : null;
  useEffect(() => {
    if (!phase || key === lastPhase.current) return;
    lastPhase.current = key;
    vibrateCue(phase.kind === 'up' ? 'warning' : phase.kind === 'down' ? 'go' : 'alarm');
  }, [key, phase]);

  const finish = (negs: number) => {
    if (finished.current) return;
    finished.current = true;
    onDone({ value: reps, negatives: negs });
  };

  useEffect(() => {
    if (phase?.kind === 'done') finish(count);
  });

  const start = () => {
    unlockAudio();
    if (count === 0) return finish(0);
    setStartAt(Date.now());
  };

  // Step 1: the real reps.
  if (!phase) {
    return (
      <div className="flex flex-col items-center text-center">
        <p className="text-sm text-muted">Do</p>
        <p className="mt-1 text-6xl font-semibold tabular-nums">{negativesOnly ? count : reps}</p>
        <p className="mt-1 text-lg">
          {exerciseName}
          {negativesOnly && ` – negative${count === 1 ? '' : 's'}`}
        </p>
        {!negativesOnly && (
          <p className="mt-1 text-sm text-muted">
            {count > 0 ? `then ${count} negative${count > 1 ? 's' : ''}` : 'no negatives this set'}
          </p>
        )}

        <div className="mt-5 w-full space-y-2 rounded-2xl bg-surface-2 p-3 text-left">
          {!negativesOnly && (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted">Reps done</span>
              <Stepper value={reps} min={0} onChange={setReps} ariaLabel="reps done" />
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Negatives</span>
            <Stepper value={count} min={negativesOnly ? 1 : 0} onChange={setCount} ariaLabel="negatives to do" />
          </div>
        </div>

        <button
          type="button"
          onClick={start}
          className="mt-4 h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg active:opacity-90"
        >
          {negativesOnly ? 'Start negatives' : count > 0 ? 'Done – start negatives' : 'Done – log set'}
        </button>
        <button type="button" onClick={onCancel} className="mt-2 h-12 w-full text-sm font-medium text-muted">
          Cancel
        </button>
      </div>
    );
  }

  // Step 2: guided negatives.
  const left = Math.max(0, (phase.endsAt - now) / 1000);
  const up = phase.kind === 'up';
  const fraction = phase.total ? left / phase.total : 0;
  const R = 88;
  const C = 2 * Math.PI * R;

  return (
    <div className="flex flex-col items-center text-center">
      <p className="text-sm font-semibold tracking-widest text-accent uppercase">
        Negative {Math.min(phase.rep + 1, count)} of {count}
      </p>

      <div className="relative my-4 grid h-52 w-52 place-items-center">
        <svg viewBox="0 0 200 200" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="100" cy="100" r={R} fill="none" stroke="var(--line)" strokeWidth="8" />
          <circle
            cx="100"
            cy="100"
            r={R}
            fill="none"
            stroke={up ? '#fbbf24' : 'var(--accent)'}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - fraction)}
            style={{ transition: 'stroke-dashoffset 100ms linear, stroke 200ms' }}
          />
        </svg>
        <div aria-live="polite">
          <div className={`text-2xl font-semibold ${up ? 'text-amber-400' : 'text-accent'}`}>
            {phase.kind === 'done' ? 'Done' : up ? 'Get up' : 'Lower slowly'}
          </div>
          <div className="text-6xl font-semibold tabular-nums">{Math.ceil(left)}</div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => finish(negativesDoneAt(startAt!, count, upSec, downSec, Date.now()))}
        className="h-14 w-full rounded-2xl bg-fg text-base font-semibold text-bg active:opacity-90"
      >
        Stop and log
      </button>
      <p className="mt-2 text-xs text-muted">Stopping logs the negatives you finished.</p>
    </div>
  );
}
