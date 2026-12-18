import { MinusIcon, PlusIcon } from './icons';

interface StepperProps {
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  /** Shown before the number, e.g. "L". */
  label?: string;
  /** Dimmed: a suggested value that hasn't been logged yet. */
  pending?: boolean;
  ariaLabel: string;
}

/** − value + control with large tap targets. */
export function Stepper({ value, onChange, step = 1, min = 0, label, pending, ariaLabel }: StepperProps) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={ariaLabel}>
      {label && <span className="w-4 text-xs font-semibold text-muted">{label}</span>}
      <button
        type="button"
        aria-label={`Decrease ${ariaLabel}`}
        onClick={() => onChange(Math.max(min, value - step))}
        className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-muted transition-colors active:bg-line active:text-fg"
      >
        <MinusIcon width={20} height={20} />
      </button>
      <span
        className={`w-11 text-center text-xl font-semibold tabular-nums transition-colors ${
          pending ? 'text-fg/45' : 'text-fg'
        }`}
        aria-live="polite"
      >
        {value}
      </span>
      <button
        type="button"
        aria-label={`Increase ${ariaLabel}`}
        onClick={() => onChange(value + step)}
        className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-muted transition-colors active:bg-line active:text-fg"
      >
        <PlusIcon width={20} height={20} />
      </button>
    </div>
  );
}
