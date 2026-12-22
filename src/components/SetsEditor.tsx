import { useState } from 'react';
import { copyLastRound, formatStep, moveInRound, removeRound, roundsOf, setStep } from '../domain/rounds';
import { removeTemplateExercise } from '../domain/editing';
import type { Exercise, WorkoutTemplate } from '../domain/types';
import { SortableList } from './SortableList';
import { StepEditor } from './StepEditor';

const addButton =
  'mt-2 h-11 w-full rounded-2xl border border-dashed border-edge text-sm font-medium text-accent active:bg-accent-soft';
const removeButton =
  'grid h-10 w-9 shrink-0 place-items-center rounded-lg text-xl leading-none text-muted active:bg-line active:text-red-400';

/** Set 1, set 2, set 3… of a workout, each with its own exercises and numbers. */
export function SetsEditor({
  template,
  exerciseById,
  change,
  onAddExercise,
}: {
  template: WorkoutTemplate;
  exerciseById: ReadonlyMap<string, Exercise>;
  change: (fn: (x: WorkoutTemplate) => WorkoutTemplate) => void;
  /** Opens the exercise picker for a set. */
  onAddExercise: (round: number) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const rounds = roundsOf(template.exercises);

  return (
    <div className="space-y-3">
      {rounds.length === 0 && (
        <p className="text-sm text-muted">
          For supersets: choose the exercises and numbers of each set on its own, e.g. set 1 with pull-ups, chin-ups and
          negatives.
        </p>
      )}
      {rounds.map(({ round, rows }) => (
        <section key={round} aria-label={`Set ${round}`} className="rounded-3xl bg-surface p-3">
          <div className="mb-2 flex items-center justify-between pl-1">
            <h3 className="font-semibold">Set {round}</h3>
            <button
              type="button"
              aria-label={`Remove set ${round}`}
              onClick={() => change((x) => removeRound(x, round))}
              className="h-10 rounded-lg px-2 text-sm font-medium text-muted active:text-red-400"
            >
              Remove set
            </button>
          </div>
          <SortableList
            items={rows}
            getKey={(row) => row.id}
            getLabel={(row) => exerciseById.get(row.exerciseId)?.name ?? 'exercise'}
            onMove={(from, to) => change((x) => moveInRound(x, round, from, to))}
            className="space-y-2"
            itemClassName="rounded-2xl bg-surface-2 p-1.5"
            renderItem={(row, handle) => {
              const e = exerciseById.get(row.exerciseId);
              const name = e?.name ?? 'Deleted exercise';
              const expanded = !!e && open === row.id;
              return (
                <>
                  <div className="flex items-center gap-1">
                    {handle}
                    <button
                      type="button"
                      aria-expanded={expanded}
                      disabled={!e}
                      onClick={() => setOpen(expanded ? null : row.id)}
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left active:bg-line"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{name}</span>
                        {e && <span className="block text-sm text-muted tabular-nums">{formatStep(e, row)}</span>}
                      </span>
                      {e && (
                        <span className="shrink-0 text-sm font-medium text-accent">{expanded ? 'Done' : 'Edit'}</span>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${name} from set ${round}`}
                      onClick={() => change((x) => removeTemplateExercise(x, row.id))}
                      className={removeButton}
                    >
                      ×
                    </button>
                  </div>
                  {e && expanded && (
                    <div className="px-2 pt-2 pb-1">
                      <StepEditor
                        exercise={e}
                        target={row.target}
                        negatives={row.negatives}
                        chooseMode
                        label={`Set ${round} ${name}`}
                        onChange={(values) => change((x) => setStep(x, row.id, values))}
                      />
                    </div>
                  )}
                </>
              );
            }}
          />
          <button type="button" onClick={() => onAddExercise(round)} className={addButton}>
            + Add exercise to set {round}
          </button>
        </section>
      ))}
      <button
        type="button"
        onClick={() => (rounds.length ? change(copyLastRound) : onAddExercise(1))}
        className={addButton}
      >
        {rounds.length ? `+ Add set ${rounds.length + 1} (copy of set ${rounds.length})` : '+ Add set 1'}
      </button>
    </div>
  );
}
