import type { Exercise } from '../domain/types';

interface ExercisePickerProps {
  exercises: readonly Exercise[];
  /** Exercises to leave out (already in the workout). */
  exclude?: ReadonlySet<string>;
  onPick: (exercise: Exercise) => void;
}

/** Scrollable list of active exercises, alphabetical. */
export function ExercisePicker({ exercises, exclude, onPick }: ExercisePickerProps) {
  const list = exercises
    .filter((e) => !e.archived && !e.deletedAt && !exclude?.has(e.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  if (list.length === 0) return <p className="py-6 text-center text-muted">No other exercises.</p>;

  return (
    <ul className="-mx-1 max-h-[55vh] space-y-1 overflow-y-auto px-1">
      {list.map((e) => (
        <li key={e.id}>
          <button
            type="button"
            onClick={() => onPick(e)}
            className="flex h-14 w-full items-center justify-between rounded-2xl bg-surface-2 px-4 text-left active:bg-line"
          >
            <span className="font-medium">{e.name}</span>
            <span className="text-xs text-muted">
              {e.kind === 'hold' ? 'Hold' : 'Reps'}
              {e.unilateral && ' · per side'}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
