import { isNegativesOnly, rowNegatives, type Round } from '../domain/rounds';
import { formatResult, isSetDone, isSetLogged, type LastResult, type SetValues } from '../domain/session';
import { isSkipped } from '../domain/superset';
import type { Exercise, Look, SessionExercise, Side } from '../domain/types';
import { SetRow, type Draft } from './ExerciseCard';
import { CheckIcon, MoreIcon } from './icons';

interface RoundCardProps {
  round: Round<SessionExercise>;
  /** How many sets the workout has. */
  count: number;
  exerciseById: ReadonlyMap<string, Exercise>;
  lastFor: (row: SessionExercise) => LastResult | null;
  /** Dips: which way each set faces, by set id. */
  looks: ReadonlyMap<string, Look>;
  drafts: Record<string, Draft>;
  onDraft: (setId: string, draft: Draft) => void;
  onLog: (exId: string, setId: string, values: SetValues) => void;
  onClear: (exId: string, setId: string, side?: Side) => void;
  onTimer: (exId: string, setId: string) => void;
  onGuide: (exId: string, setId: string) => void;
  onMenu: (exId: string) => void;
}

/** One set of a workout whose sets are defined one by one: its exercises, in order. */
export function RoundCard({ round, count, exerciseById, lastFor, looks, drafts, ...on }: RoundCardProps) {
  const skipped = (r: SessionExercise) => isSkipped(r, 0) && !r.sets.some(isSetLogged);
  const toDo = round.rows.filter((r) => !skipped(r));
  const complete = toDo.length > 0 && toDo.every((r) => r.sets.length > 0 && r.sets.every(isSetDone));
  return (
    <section aria-label={`Set ${round.round}`} className="rounded-3xl bg-surface p-4">
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        Set {round.round}
        <span className="text-sm font-normal text-muted">of {count}</span>
        {complete && <CheckIcon width={18} height={18} className="shrink-0 text-accent" />}
      </h3>
      <ol className="mt-2 divide-y divide-line">
        {round.rows.map((row) => {
          const exercise = exerciseById.get(row.exerciseId);
          if (!exercise) return null;
          const last = lastFor(row);
          const neg = rowNegatives(exercise, row);
          const spoken = `set ${round.round} ${exercise.name}${isNegativesOnly(row) ? ' negatives' : ''}`;
          return (
            <li key={row.id} className="py-3 last:pb-0">
              <div className="mb-2 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{exercise.name}</p>
                  {(skipped(row) || last) && (
                    <p className="text-sm text-muted tabular-nums">
                      {skipped(row) && <span className="text-fg">Skip in this set</span>}
                      {skipped(row) && last && ' · '}
                      {last && `Last ${formatResult(last.sets, exercise.unilateral)}${exercise.kind === 'hold' ? ' s' : ''}`}
                    </p>
                  )}
                  {row.notes && <p className="mt-1 text-sm text-muted italic">“{row.notes}”</p>}
                </div>
                <button
                  type="button"
                  aria-label={`Options for ${spoken}`}
                  onClick={() => on.onMenu(row.id)}
                  className="-mt-1 -mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted active:bg-surface-2"
                >
                  <MoreIcon />
                </button>
              </div>
              {!skipped(row) && <ul>
                {row.sets.slice(0, 1).map((set) => (
                  <SetRow
                    key={set.id}
                    name={spoken}
                    set={set}
                    target={row.target[0] ?? 0}
                    negTarget={neg ? (row.negatives?.[0] ?? 0) : null}
                    onGuide={neg ? () => on.onGuide(row.id, set.id) : undefined}
                    exercise={exercise}
                    look={looks.get(set.id)}
                    draft={drafts[set.id]}
                    onDraft={(d) => on.onDraft(set.id, d)}
                    onLog={(v) => on.onLog(row.id, set.id, v)}
                    onClear={(side) => on.onClear(row.id, set.id, side)}
                    onTimer={() => on.onTimer(row.id, set.id)}
                  />
                ))}
              </ul>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
