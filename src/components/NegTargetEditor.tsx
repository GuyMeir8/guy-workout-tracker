import { fitNegatives } from '../domain/negatives';
import { useSettings } from '../hooks/useAppData';
import { MinusIcon, PlusIcon } from './icons';

interface NegTargetEditorProps {
  target: number[];
  negatives: number[] | undefined;
  /** Most negatives per set. */
  max: number;
  onChange: (target: number[], negatives: number[]) => void;
  label: string;
}

const MAX_SETS = 8;

function Mini({
  value,
  min,
  maxValue,
  unit,
  label,
  onChange,
}: {
  value: number;
  min: number;
  maxValue?: number;
  unit: string;
  label: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex w-full flex-col items-center">
      <button
        type="button"
        aria-label={`${label}: more`}
        disabled={maxValue !== undefined && value >= maxValue}
        onClick={() => onChange(value + 1)}
        className="grid h-8 w-full place-items-center text-muted active:text-fg disabled:opacity-30"
      >
        <PlusIcon width={16} height={16} />
      </button>
      <span className="text-lg leading-6 font-semibold tabular-nums" aria-live="polite">
        {value}
      </span>
      <span className="text-[10px] leading-3 text-muted">{unit}</span>
      <button
        type="button"
        aria-label={`${label}: less`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="grid h-8 w-full place-items-center text-muted active:text-fg disabled:opacity-30"
      >
        <MinusIcon width={16} height={16} />
      </button>
    </div>
  );
}

/** Target editor for exercises with negatives: reps and negatives per set ("3+2"). */
export function NegTargetEditor({ target, negatives, max, onChange, label }: NegTargetEditorProps) {
  // 0 reps = only negatives, or sitting that set out (superset training).
  const min = useSettings()?.supersetTraining ? 0 : 1;
  const negs = fitNegatives(negatives, target.length);
  const set = (i: number, reps: number, neg: number) =>
    onChange(
      target.map((x, j) => (j === i ? Math.max(min, reps) : x)),
      negs.map((x, j) => (j === i ? Math.min(max, Math.max(0, neg)) : x)),
    );

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {target.map((r, i) => (
          <div key={i} className="flex w-14 flex-col items-center rounded-2xl bg-surface-2 py-1">
            <Mini value={r} min={min} unit="reps" label={`Set ${i + 1} reps`} onChange={(v) => set(i, v, negs[i])} />
            <span className="my-0.5 h-px w-8 bg-line" />
            <Mini
              value={negs[i]}
              min={0}
              maxValue={max}
              unit="neg"
              label={`Set ${i + 1} negatives`}
              onChange={(v) => set(i, r, v)}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-4 text-sm">
        <button
          type="button"
          disabled={target.length >= MAX_SETS}
          onClick={() => onChange([...target, target.at(-1) ?? 1], [...negs, negs.at(-1) ?? 0])}
          className="h-9 font-medium text-accent disabled:opacity-40"
        >
          + Add set
        </button>
        <button
          type="button"
          disabled={target.length <= 1}
          onClick={() => onChange(target.slice(0, -1), negs.slice(0, -1))}
          className="h-9 font-medium text-muted disabled:opacity-40"
        >
          − Remove set
        </button>
      </div>
    </div>
  );
}
