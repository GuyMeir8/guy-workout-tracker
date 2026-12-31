import { useState } from 'react';
import { formatLoops } from '../domain/band';
import type { BandSetup, Side } from '../domain/types';
import { Sheet } from './Sheet';
import { Stepper } from './Stepper';

/** The bar from the front, its middle marked, with the band looped left or right of it. */
function BandPicture({ side }: { side: Side }) {
  const x = side === 'left' ? 24 : 40;
  return (
    <svg width="64" height="44" viewBox="0 0 64 44" fill="none" strokeLinecap="round" className="shrink-0" aria-hidden="true">
      <path d="M3 8h58" stroke="var(--fg)" strokeWidth="3" />
      <path d="M32 15v26" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="2 4" />
      <path d={`M${x - 2} 5C${x - 6} 20 ${x - 5} 40 ${x} 40S${x + 6} 20 ${x + 2} 5Z`} stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

/** Pull workouts: the rubber band's loops, and which way it hangs today. */
export function BandCard({ band, onChange }: { band: BandSetup; onChange: (b: BandSetup) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-label="Rubber band" className="flex items-center gap-3 rounded-3xl bg-surface p-4">
      <span className={band.side === 'left' ? 'text-accent' : 'text-amber-400'}>
        <BandPicture side={band.side} />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm text-muted">Rubber band</h3>
        <p className="text-lg leading-tight font-semibold tabular-nums">{formatLoops(band.loops)}</p>
        <p className={`text-sm font-semibold ${band.side === 'left' ? 'text-accent' : 'text-amber-400'}`}>
          Slightly {band.side} today
        </p>
      </div>
      <button
        type="button"
        aria-label="Change rubber band"
        onClick={() => setOpen(true)}
        className="h-11 shrink-0 rounded-xl border border-edge px-3 text-sm font-medium text-muted active:bg-surface-2"
      >
        Change
      </button>

      <Sheet open={open} title="Rubber band today" onClose={() => setOpen(false)}>
        <div className="flex items-center justify-between">
          <span className="font-medium">Loops</span>
          <Stepper value={band.loops} onChange={(loops) => onChange({ ...band, loops })} ariaLabel="loops" />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          {(['left', 'right'] as const).map((side) => (
            <button
              key={side}
              type="button"
              aria-pressed={band.side === side}
              onClick={() => onChange({ ...band, side })}
              className={`h-12 rounded-xl border font-medium ${
                band.side === side ? 'border-accent bg-accent-soft text-accent' : 'border-edge text-muted active:bg-surface-2'
              }`}
            >
              Slightly {side}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted">
          The loops stay the same for your next pull workouts. The side swaps by itself every time.
        </p>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-4 h-12 w-full rounded-xl bg-accent font-semibold text-accent-fg"
        >
          Done
        </button>
      </Sheet>
    </section>
  );
}
