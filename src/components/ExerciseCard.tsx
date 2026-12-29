import { LogIn, LogOut, Play } from 'lucide-react';
import { formatTarget } from '../domain/format';
import { formatNegTarget, negativesOf, negTargetForSet } from '../domain/negatives';
import { formatResult, isSetDone, isSetLogged, targetForSet, type LastResult, type SetValues } from '../domain/session';
import { isSkipped, planIndex } from '../domain/superset';
import type { Exercise, Look, SessionExercise, SetEntry, Side } from '../domain/types';
import { Stepper } from './Stepper';
import { CheckIcon, MoreIcon, TimerIcon } from './icons';

/** Values adjusted on a set that hasn't been logged yet (not saved). */
export type Draft = { value?: number; left?: number; right?: number; negatives?: number };

interface ExerciseCardProps {
  item: SessionExercise;
  exercise: Exercise;
  last: LastResult | null;
  drafts: Record<string, Draft>;
  onDraft: (setId: string, draft: Draft) => void;
  onLog: (setId: string, values: SetValues) => void;
  onClear: (setId: string, side?: Side) => void;
  onTimer: (setId: string) => void;
  onAddSet: () => void;
  onRemoveSet: (setId: string) => void;
  onMenu: () => void;
  /** Superset training: opens the guided set (reps, then negatives). */
  onGuide?: (setId: string) => void;
  /** Dips: which way each set faces, by set id. */
  looks?: ReadonlyMap<string, Look>;
  /** Superset training: e.g. "Superset · 1 of 2". */
  badge?: string;
}

export function ExerciseCard(props: ExerciseCardProps) {
  const { item, exercise, last } = props;
  const neg = negativesOf(exercise) && item.negatives ? item.negatives : null;
  const skipped = (set: SetEntry, i: number) => isSkipped(item, i) && !isSetLogged(set);
  const toDo = item.sets.filter((set, i) => !skipped(set, i));
  const complete = toDo.length > 0 && toDo.every(isSetDone);
  const lastSet = item.sets.at(-1);

  return (
    <section className="rounded-3xl bg-surface p-4">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          {props.badge && (
            <p className="mb-0.5 text-xs font-semibold tracking-wide text-accent uppercase">{props.badge}</p>
          )}
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <span className="truncate">{exercise.name}</span>
            {complete && <CheckIcon width={18} height={18} className="shrink-0 text-accent" />}
          </h3>
          <dl className="mt-1 space-y-0.5 text-sm">
            <div className="flex gap-2">
              <dt className="w-12 text-muted">Target</dt>
              <dd className="tabular-nums">
                {neg ? formatNegTarget(item.target, neg) : formatTarget(item.target, exercise.kind, exercise.unilateral)}
              </dd>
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
        {item.sets.map((set, i) => skipped(set, i) ? (
          <li
            key={set.id}
            className="flex items-center gap-2 rounded-2xl border border-dashed border-edge py-2.5 pr-3 pl-3 text-sm text-muted"
          >
            <span className="w-4 font-semibold tabular-nums">{i + 1}</span>
            Skip this set
          </li>
        ) : (
          <SetRow
            key={set.id}
            index={i}
            name={`set ${i + 1}`}
            set={set}
            target={targetForSet(item.target, planIndex(item, i))}
            negTarget={neg ? negTargetForSet(neg, planIndex(item, i)) : null}
            onGuide={props.onGuide && neg ? () => props.onGuide!(set.id) : undefined}
            exercise={exercise}
            look={props.looks?.get(set.id)}
            draft={props.drafts[set.id]}
            onDraft={(d) => props.onDraft(set.id, d)}
            onLog={(v) => props.onLog(set.id, v)}
            onClear={(side) => props.onClear(set.id, side)}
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
  /** Set number shown in front, from 0; left out inside a set defined on its own. */
  index?: number;
  /** Spoken name, e.g. "set 2". */
  name: string;
  set: SetEntry;
  target: number;
  /** Negatives target for this set, or null for exercises without negatives. */
  negTarget: number | null;
  onGuide?: () => void;
  exercise: Exercise;
  /** Dips: which way to face in this set. */
  look?: Look;
  draft?: Draft;
  onDraft: (d: Draft) => void;
  onLog: (v: SetValues) => void;
  /** Per side: undoes only that side. */
  onClear: (side?: Side) => void;
  onTimer: () => void;
}

export function SetRow({ index, name, set, target, negTarget, onGuide, exercise, look, draft, onDraft, onLog, onClear, onTimer }: SetRowProps) {
  const logged = isSetDone(set);
  const leftLogged = typeof set.left === 'number';
  const rightLogged = typeof set.right === 'number';
  const step = exercise.kind === 'hold' ? 5 : 1;
  const unit = exercise.kind === 'hold' ? 'seconds' : 'reps';

  // Shown value: what was logged, else what you adjusted, else the target.
  const value = logged ? (set.value ?? target) : (draft?.value ?? target);
  const left = set.left ?? draft?.left ?? target;
  const right = set.right ?? draft?.right ?? target;

  const negs = negTarget === null ? null : logged ? (set.negatives ?? 0) : (draft?.negatives ?? negTarget);
  // Inside a set of its own, a row can be negatives only.
  const negativesOnly = negs !== null && target === 0 && !set.value;
  const current: SetValues = negs === null ? { value } : { value, negatives: negs };

  // Adjusting a logged set saves straight away; otherwise it's a draft.
  const change = (patch: Draft) => {
    if (!logged) return onDraft({ ...draft, ...patch });
    onLog(
      negs === null
        ? { value: patch.value ?? value }
        : { value: patch.value ?? value, negatives: patch.negatives ?? negs },
    );
  };
  // Per side, each side is logged (and adjusted) on its own.
  const changeSide = (side: Side, v: number) => {
    const patch = side === 'left' ? { left: v } : { right: v };
    if (side === 'left' ? leftLogged : rightLogged) onLog(patch);
    else onDraft({ ...draft, ...patch });
  };

  return (
    <li
      className={`flex items-center gap-2 rounded-2xl py-1.5 pr-1.5 pl-3 transition-colors ${
        logged ? 'bg-accent-soft' : 'border border-edge bg-bg/40'
      }`}
    >
      {index !== undefined && (
        <span className={`w-4 text-sm font-semibold tabular-nums ${logged ? 'text-accent' : 'text-muted'}`}>
          {index + 1}
        </span>
      )}

      <div className="flex flex-1 flex-col gap-1.5">
        {exercise.unilateral ? (
          <>
            <Stepper label="L" value={left} step={step} pending={!leftLogged} onChange={(v) => changeSide('left', v)} ariaLabel={`${name} left ${unit}`} />
            <Stepper label="R" value={right} step={step} pending={!rightLogged} onChange={(v) => changeSide('right', v)} ariaLabel={`${name} right ${unit}`} />
          </>
        ) : negs !== null ? (
          <>
            {!negativesOnly && (
              <div className="flex items-center gap-1">
                <span className="w-7 text-xs font-semibold text-muted">reps</span>
                <Stepper value={value} step={1} pending={!logged} onChange={(v) => change({ value: v })} ariaLabel={`${name} reps`} />
              </div>
            )}
            <div className="flex items-center gap-1">
              <span className="w-7 text-xs font-semibold text-muted">neg</span>
              <Stepper value={negs} step={1} pending={!logged} onChange={(v) => change({ negatives: v })} ariaLabel={`${name} negatives`} />
            </div>
          </>
        ) : (
          <Stepper value={value} step={step} pending={!logged} onChange={(v) => change({ value: v })} ariaLabel={`${name} ${unit}`} />
        )}
      </div>

      {/* With a look symbol, the guide or timer goes under it so the row still fits a phone. */}
      <div className={look ? 'flex w-11 min-w-6 flex-col items-stretch gap-1' : 'contents'}>
        {look && (
          <span
            role="img"
            aria-label={look === 'in' ? 'Look in' : 'Look out'}
            className={`grid justify-items-center gap-0.5 text-xs font-semibold ${look === 'in' ? 'text-accent' : 'text-fg'}`}
          >
            {look === 'in' ? <LogIn size={20} /> : <LogOut size={20} />}
            {look === 'in' ? 'In' : 'Out'}
          </span>
        )}

        {onGuide && !logged && (
          <button
            type="button"
            aria-label={`Guide ${name}`}
            onClick={onGuide}
            className="grid h-11 w-11 max-w-full place-items-center rounded-xl text-accent active:bg-surface-2"
          >
            <Play size={22} strokeWidth={2} />
          </button>
        )}

        {exercise.kind === 'hold' && (
          <button
            type="button"
            aria-label={`Timer for ${name}`}
            onClick={onTimer}
            className="grid h-11 w-11 max-w-full place-items-center rounded-xl text-muted active:bg-surface-2"
          >
            <TimerIcon />
          </button>
        )}
      </div>

      {exercise.unilateral ? (
        <div className="flex w-14 min-w-11 flex-col gap-1.5 self-stretch">
          {(['left', 'right'] as const).map((side) => {
            const on = side === 'left' ? leftLogged : rightLogged;
            return (
              <button
                key={side}
                type="button"
                aria-label={`${on ? 'Undo' : 'Log'} ${name} ${side}`}
                aria-pressed={on}
                onClick={() => (on ? onClear(side) : onLog(side === 'left' ? { left } : { right }))}
                className={`grid min-h-11 w-full flex-1 place-items-center rounded-xl transition-all active:scale-95 ${
                  on ? 'bg-accent text-accent-fg' : 'border border-edge text-muted'
                }`}
              >
                <CheckIcon />
              </button>
            );
          })}
        </div>
      ) : (
        <button
          type="button"
          aria-label={logged ? `Undo ${name}` : `Log ${name}`}
          aria-pressed={logged}
          onClick={() => (logged ? onClear() : onLog(current))}
          className={`grid h-12 w-14 ${negs === null ? 'shrink-0' : 'min-w-10'} place-items-center self-stretch rounded-xl transition-all active:scale-95 ${
            logged ? 'bg-accent text-accent-fg' : 'border border-edge text-muted'
          }`}
        >
          <CheckIcon />
        </button>
      )}
    </li>
  );
}
