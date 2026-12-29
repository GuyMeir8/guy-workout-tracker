import { useState } from 'react';
import { Timer } from 'lucide-react';
import { isWarmupSideDone } from '../domain/session';
import type { ID, Side, WarmupItem } from '../domain/types';
import { parseWarmupAmount } from '../domain/warmup';
import { CheckIcon, ChevronIcon } from './icons';

interface WarmupCardProps {
  title: string;
  items: WarmupItem[];
  doneIds: ID[];
  onToggle: (id: ID) => void;
  /** Ticks one side of an item in reps per side. */
  onToggleSide: (id: ID, side: Side) => void;
  /** Opens the timer (items in seconds only). */
  onTimer: (id: ID) => void;
}

/** A checklist on the workout screen (warm-up or stretches). Folds up once everything is done. */
export function WarmupCard({ title, items, doneIds, onToggle, onToggleSide, onTimer }: WarmupCardProps) {
  const [open, setOpen] = useState<boolean | null>(null);
  if (items.length === 0) return null;
  const doneCount = items.filter((w) => doneIds.includes(w.id)).length;
  const complete = doneCount === items.length;
  const show = open ?? !complete;

  return (
    <section className="rounded-3xl bg-surface">
      <button
        type="button"
        onClick={() => setOpen(!show)}
        aria-expanded={show}
        className="flex h-14 w-full items-center gap-2 px-4 text-left"
      >
        <span className="flex-1 font-semibold">{title}</span>
        <span className={`text-sm tabular-nums ${complete ? 'text-accent' : 'text-muted'}`}>
          {doneCount}/{items.length}
        </span>
        <ChevronIcon
          width={20}
          height={20}
          className={`text-muted transition-transform ${show ? 'rotate-180' : ''}`}
        />
      </button>
      {show && (
        <ul className="px-2 pb-2">
          {items.map((w) => {
            const done = doneIds.includes(w.id);
            const amount = parseWarmupAmount(w.detail);
            const timed = amount.unit === 'sec' && !!amount.value;
            const toggle = () => onToggle(w.id);
            const box = (
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg border transition-colors ${
                  done ? 'border-accent bg-accent text-accent-fg' : 'border-edge'
                }`}
              >
                {done && <CheckIcon width={16} height={16} />}
              </span>
            );
            const label = <span className={`flex-1 ${done ? 'text-muted line-through' : ''}`}>{w.label}</span>;
            // In seconds: the box ticks it off, the rest of the row opens the timer.
            if (timed)
              return (
                <li key={w.id} className="flex items-stretch">
                  <button
                    type="button"
                    aria-pressed={done}
                    aria-label={`${w.label} done`}
                    onClick={toggle}
                    className="grid min-h-12 w-11 shrink-0 place-items-center rounded-2xl active:bg-surface-2"
                  >
                    {box}
                  </button>
                  <button
                    type="button"
                    aria-label={`Start timer for ${w.label}, ${w.detail}`}
                    onClick={() => onTimer(w.id)}
                    className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl py-2 pr-2 pl-1 text-left active:bg-surface-2"
                  >
                    {label}
                    <span className="flex shrink-0 items-center gap-1.5 rounded-lg border border-edge px-2 py-1 text-sm text-accent">
                      <Timer size={16} strokeWidth={1.75} aria-hidden="true" />
                      {w.detail}
                    </span>
                  </button>
                </li>
              );
            // Reps per side: a box for each side.
            if (amount.perSide)
              return (
                <li key={w.id} className="flex min-h-12 items-center gap-1 pr-2">
                  {(['left', 'right'] as const).map((side) => {
                    const on = isWarmupSideDone(doneIds, w.id, side);
                    return (
                      <button
                        key={side}
                        type="button"
                        aria-pressed={on}
                        aria-label={`${w.label} ${side} done`}
                        onClick={() => onToggleSide(w.id, side)}
                        className="grid min-h-12 w-11 shrink-0 place-items-center rounded-2xl active:bg-surface-2"
                      >
                        <span
                          className={`grid h-8 w-8 place-items-center rounded-lg border text-sm font-semibold transition-colors ${
                            on ? 'border-accent bg-accent text-accent-fg' : 'border-edge text-muted'
                          }`}
                        >
                          {on ? <CheckIcon width={16} height={16} /> : side === 'left' ? 'L' : 'R'}
                        </span>
                      </button>
                    );
                  })}
                  <span className="flex min-w-0 flex-1 pl-1">{label}</span>
                  <span className="shrink-0 text-sm text-muted">{w.detail}</span>
                </li>
              );
            return (
              <li key={w.id}>
                <button
                  type="button"
                  aria-pressed={done}
                  onClick={toggle}
                  className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-2 py-2 text-left active:bg-surface-2"
                >
                  {box}
                  {label}
                  {w.detail && <span className="text-sm text-muted">{w.detail}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
