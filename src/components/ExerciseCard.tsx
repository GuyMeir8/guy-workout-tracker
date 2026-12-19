import { formatTarget } from '../domain/format';
import { formatResult, isSetLogged, targetForSet, type LastResult, type SetValues } from '../domain/session';
import type { Exercise, SessionExercise, SetEntry } from '../domain/types';
import { Stepper } from './Stepper';
import { CheckIcon, MoreIcon, TimerIcon } from './icons';

/** Values adjusted on a set that hasn't been logged yet (not saved). */
export type Draft = { value?: number; left?: number; right?: number };

interface ExerciseCardProps {
  item: SessionExercise;
  exercise: Exercise;
  last: LastResult | null;
  drafts: Record<string, Draft>;
  onDraft: (setId: string, draft: Draft) => void;
  onLog: (setId: string, values: SetValues) => void;
  onClear: (setId: string) => void;
  onTimer: (setId: string) => void;
  onAddSet: () => void;
  onRemoveSet: (setId: string) => void;
  onMenu: () => void;
}

export function ExerciseCard(props: ExerciseCardProps) {
  const { item, exercise, last } = props;
  const loggedCount = item.sets.filter(isSetLogged).length;
  const complete = item.sets.length > 0 && loggedCount === item.sets.length;
  const lastSet = item.sets.at(-1);

  return (
    <section className="rounded-3xl bg-surface p-4">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <span className="truncate">{exercise.name}</span>
            {complete && <CheckIcon width={18} height={18} className="shrink-0 text-accent" />}
          </h3>
          <dl className="mt-1 space-y-0.5 text-sm">
            <div className="flex gap-2">
              <dt className="w-12 text-muted">Target</dt>
              <dd className="tabular-nums">{formatTarget(item.target, exercise.kind, exercise.unilateral)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-12 text-muted">Last</dt>
              <dd className="text-muted tabular-nums">
                {last ? (
                  <>
                    {formatResult(last.sets, exercise.unilateral)}
                    {exercise.kind === 'hold' && ' s'}
                    {exercise.unilateral && <span className="text-xs"> (L/R)</span>}
                  </>
                ) : (
                  'First time'
                )}
              </dd>
            </div>
          </dl>
          {item.notes && <p className="mt-2 text-sm text-muted italic">“{item.notes}”</p>}
        </div>
        <button
          type="button"
          aria-label={`${exercise.name} options`}
          onClick={props.onMenu}
          className="-mt-1 -mr-1 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted active:bg-surface-2"
        >
          <MoreIcon />
        </button>
      </header>

      <ol className="mt-4 space-y-2">
        {item.sets.map((set, i) => (
          <SetRow
            key={set.id}
            index={i}
            set={set}
            target={targetForSet(item.target, i)}
            exercise={exercise}
            draft={props.drafts[set.id]}
            onDraft={(d) => props.onDraft(set.id, d)}
            onLog={(v) => props.onLog(set.id, v)}
            onClear={() => props.onClear(set.id)}
            onTimer={() => props.onTimer(set.id)}
          />
        ))}
      </ol>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={props.onAddSet}
          className="h-11 flex-1 rounded-xl text-sm font-medium text-muted active:bg-surface-2"
        >
          + Add set
        </button>
        {lastSet && (
          <button
            type="button"
            onClick={() => props.onRemoveSet(lastSet.id)}
            className="h-11 flex-1 rounded-xl text-sm font-medium text-muted active:bg-surface-2"
          >
            − Remove set
          </button>
        )}
      </div>
    </section>
  );
}

interface SetRowProps {
  index: number;
  set: SetEntry;
  target: number;
  exercise: Exercise;
  draft?: Draft;
  onDraft: (d: Draft) => void;
  onLog: (v: SetValues) => void;
  onClear: () => void;
  onTimer: () => void;
}

function SetRow({ index, set, target, exercise, draft, onDraft, onLog, onClear, onTimer }: SetRowProps) {
  const logged = isSetLogged(set);
  const step = exercise.kind === 'hold' ? 5 : 1;
  const unit = exercise.kind === 'hold' ? 'seconds' : 'reps';

  // Shown value: what was logged, else what you adjusted, else the target.
  const value = logged ? (set.value ?? target) : (draft?.value ?? target);
  const left = logged ? (set.left ?? target) : (draft?.left ?? target);
  const right = logged ? (set.right ?? target) : (draft?.right ?? target);

  const current: SetValues = exercise.unilateral ? { left, right } : { value };

  // Adjusting a logged set saves straight away; otherwise it's a draft.
  const change = (patch: Draft) => {
    if (!logged) return onDraft({ ...draft, ...patch });
    onLog(
      exercise.unilateral
        ? { left: patch.left ?? left, right: patch.right ?? right }
        : { value: patch.value ?? value },
    );
  };

  return (
    <li
      className={`flex items-center gap-2 rounded-2xl py-1.5 pr-1.5 pl-3 transition-colors ${
        logged ? 'bg-accent-soft' : 'border border-edge bg-bg/40'
      }`}
    >
      <span className={`w-4 text-sm font-semibold tabular-nums ${logged ? 'text-accent' : 'text-muted'}`}>
        {index + 1}
      </span>

      <div className="flex flex-1 flex-col gap-1.5">
        {exercise.unilateral ? (
          <>
            <Stepper label="L" value={left} step={step} pending={!logged} onChange={(v) => change({ left: v })} ariaLabel={`set ${index + 1} left ${unit}`} />
            <Stepper label="R" value={right} step={step} pending={!logged} onChange={(v) => change({ right: v })} ariaLabel={`set ${index + 1} right ${unit}`} />
          </>
        ) : (
          <Stepper value={value} step={step} pending={!logged} onChange={(v) => change({ value: v })} ariaLabel={`set ${index + 1} ${unit}`} />
        )}
      </div>

      {exercise.kind === 'hold' && (
        <button
          type="button"
          aria-label={`Timer for set ${index + 1}`}
          onClick={onTimer}
          className="grid h-11 w-11 place-items-center rounded-xl text-muted active:bg-surface-2"
        >
          <TimerIcon />
        </button>
      )}

      <button
        type="button"
        aria-label={logged ? `Undo set ${index + 1}` : `Log set ${index + 1}`}
        aria-pressed={logged}
        onClick={() => (logged ? onClear() : onLog(current))}
        className={`grid h-12 w-14 shrink-0 place-items-center self-stretch rounded-xl transition-all active:scale-95 ${
          logged ? 'bg-accent text-accent-fg' : 'border border-edge text-muted'
        }`}
      >
        <CheckIcon />
      </button>
    </li>
  );
}
