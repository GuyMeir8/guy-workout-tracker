import { useSettings } from '../hooks/useAppData';
import { MinusIcon, PlusIcon } from './icons';

interface TargetEditorProps {
  value: number[];
  onChange: (next: number[]) => void;
  /** Change per tap: 1 rep or 5 seconds. */
  step: number;
  /** Shown under each number, e.g. "s". */
  unit?: string;
  label: string;
}

const MAX_SETS = 8;

/** Edits a target set by set: a small +/− column per set, plus add/remove set. */
export function TargetEditor({ value, onChange, step, unit, label }: TargetEditorProps) {
  // 0 = the exercise sits that set out (superset training).
  const min = useSettings()?.supersetTraining ? 0 : step;
  const setAt = (i: number, v: number) => onChange(value.map((x, j) => (j === i ? Math.max(min, v) : x)));

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {value.map((v, i) => (
          <div key={i} className="flex w-14 flex-col items-center rounded-2xl bg-surface-2 py-1">
            <button
              type="button"
              aria-label={`Set ${i + 1}: more`}
              onClick={() => setAt(i, v + step)}
              className="grid h-9 w-full place-items-center text-muted active:text-fg"
            >
              <PlusIcon width={18} height={18} />
            </button>
            <span className="text-lg leading-6 font-semibold tabular-nums" aria-live="polite">
              {v}
            </span>
            {unit && <span className="text-[10px] leading-3 text-muted">{unit}</span>}
            <button
              type="button"
              aria-label={`Set ${i + 1}: less`}
              disabled={v <= min}
              onClick={() => setAt(i, v - step)}
              className="grid h-9 w-full place-items-center text-muted active:text-fg disabled:opacity-30"
            >
              <MinusIcon width={18} height={18} />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-4 text-sm">
        <button
          type="button"
          disabled={value.length >= MAX_SETS}
          onClick={() => onChange([...value, value[value.length - 1] ?? step])}
          className="h-9 font-medium text-accent disabled:opacity-40"
        >
          + Add set
        </button>
        <button
          type="button"
          disabled={value.length <= 1}
          onClick={() => onChange(value.slice(0, -1))}
          className="h-9 font-medium text-muted disabled:opacity-40"
        >
          − Remove set
        </button>
      </div>
    </div>
  );
}
