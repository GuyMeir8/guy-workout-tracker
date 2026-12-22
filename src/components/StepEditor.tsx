import { useState } from 'react';
import { canHaveNegatives, stepMode, withMode, type StepMode } from '../domain/rounds';
import { DEFAULT_NEGATIVES, type Exercise } from '../domain/types';
import { isSkipped } from '../domain/superset';
import { Stepper } from './Stepper';
import { Segmented } from './ui';

interface StepEditorProps {
  exercise: Exercise;
  target: number[];
  negatives?: number[];
  onChange: (values: { target: number[]; negatives?: number[] }) => void;
  /** Also offer the choice between reps, negatives and both. */
  chooseMode?: boolean;
  /** Change per tap, if not 1 rep or 5 seconds. */
  step?: number;
  label: string;
}

const MODES: { value: StepMode; label: string }[] = [
  { value: 'reps', label: 'Reps' },
  { value: 'negatives', label: 'Negatives' },
  { value: 'both', label: 'Both' },
];

/** Amount of one exercise in one set: reps or seconds, negatives, or reps followed by negatives. */
export function StepEditor({ exercise, target, negatives, onChange, chooseMode, step: stepProp, label }: StepEditorProps) {
  const row = { target, negatives };
  const mode = stepMode(row);
  const smallest = exercise.kind === 'hold' ? 5 : 1;
  const step = stepProp ?? smallest;
  const unit = exercise.kind === 'hold' ? 'Seconds' : 'Reps';
  const max = (exercise.negatives ?? DEFAULT_NEGATIVES).max;
  const negs = negatives?.[0] ?? 0;
  // Without the reps/negatives choice, lowering the reps to 0 must not hide them.
  const [hadReps] = useState(mode !== 'negatives');
  const showReps = mode !== 'negatives' || (!chooseMode && hadReps);

  return (
    <div className="space-y-2">
      {chooseMode && canHaveNegatives(exercise) && (
        <Segmented<StepMode> value={mode} options={MODES} onChange={(m) => onChange(withMode(row, m))} />
      )}
      {showReps && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted">
            {unit}
            {exercise.unilateral ? ' per side' : ''}
          </span>
          <Stepper
            value={target[0] ?? smallest}
            step={step}
            min={0}
            onChange={(v) => onChange({ ...(negatives ? { negatives } : {}), target: [v] })}
            ariaLabel={`${label} ${unit.toLowerCase()}`}
          />
        </div>
      )}
      {mode !== 'reps' && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted">Negatives</span>
          <Stepper
            value={negs}
            min={0}
            onChange={(v) => onChange({ target, negatives: [mode === 'both' ? Math.min(v, Math.max(max, negs)) : v] })}
            ariaLabel={`${label} negatives`}
          />
        </div>
      )}
      {isSkipped(row, 0) && <p className="text-xs text-muted">0 means you skip this exercise in this set.</p>}
    </div>
  );
}
