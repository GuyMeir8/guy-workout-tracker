import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { format, parseISO } from "date-fns";
import { db } from "../db/db";
import { createExercise, updateExercise, updateTemplate } from "../db/edit";
import { setTemplateNegTarget, setTemplateTarget } from "../domain/editing";
import { negativesOf } from "../domain/negatives";
import { setStep } from "../domain/rounds";
import { StepEditor } from "../components/StepEditor";
import { NegTargetEditor } from "../components/NegTargetEditor";
import { useSettings } from "../hooks/useAppData";
import { formatResult, isSetLogged } from "../domain/session";
import {
  DEFAULT_NEGATIVES,
  DEFAULT_STEP,
  type Exercise,
  type NegativesConfig,
  type ExerciseKind,
} from "../domain/types";
import { NotesField } from "../components/NotesField";
import { Sheet } from "../components/Sheet";
import { TargetEditor } from "../components/TargetEditor";
import {
  LinkRow,
  PageHeader,
  SectionTitle,
  Segmented,
  SwitchRow,
  TextInput,
} from "../components/ui";
import { MinusIcon, PlusIcon } from "../components/icons";

const describe = (e: Exercise) =>
  `${e.kind === "hold" ? "Hold" : "Reps"}${e.unilateral ? " · per side" : ""}`;

/** All exercises: active first, then archived. */
export function ExercisesScreen() {
  const navigate = useNavigate();
  const exercises = useLiveQuery(() => db.exercises.toArray());
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  if (!exercises) return null;

  const live = exercises
    .filter((e) => !e.deletedAt)
    .sort((a, b) => a.name.localeCompare(b.name));
  const active = live.filter((e) => !e.archived);
  const archived = live.filter((e) => e.archived);

  const create = async () => {
    const id = await createExercise(name);
    setAdding(false);
    setName("");
    navigate(`/exercises/${id}`);
  };

  return (
    <div className="pb-10">
      <PageHeader
        title="Exercises"
        fallback="/settings"
        action={
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="h-11 rounded-xl px-3 font-medium text-accent active:bg-surface"
          >
            + New
          </button>
        }
      />
      <ul className="mt-4 space-y-2">
        {active.map((e) => (
          <li key={e.id}>
            <LinkRow
              onClick={() => navigate(`/exercises/${e.id}`)}
              detail={describe(e)}
            >
              <span className="font-medium">{e.name}</span>
            </LinkRow>
          </li>
        ))}
      </ul>
      {archived.length > 0 && (
        <>
          <SectionTitle>Archived</SectionTitle>
          <ul className="space-y-2 opacity-70">
            {archived.map((e) => (
              <li key={e.id}>
                <LinkRow
                  onClick={() => navigate(`/exercises/${e.id}`)}
                  detail={describe(e)}
                >
                  {e.name}
                </LinkRow>
              </li>
            ))}
          </ul>
        </>
      )}

      <Sheet
        open={adding}
        title="New exercise"
        onClose={() => setAdding(false)}
      >
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            if (name.trim()) void create();
          }}
        >
          <input
            autoComplete="off"
            autoFocus
            aria-label="Exercise name"
            placeholder="Name, e.g. Lunges"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-12 w-full rounded-xl border border-edge bg-surface-2 px-3 text-base placeholder:text-muted focus:border-accent focus:outline-none"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="mt-3 h-12 w-full rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-40"
          >
            Create
          </button>
        </form>
      </Sheet>
    </div>
  );
}

/** One exercise: its settings, its targets in each workout, and recent results. */
export function ExerciseScreen() {
  const { id = "" } = useParams();
  const settings = useSettings();
  const data = useLiveQuery(async () => {
    const [exercise, templates, sessions] = await Promise.all([
      db.exercises.get(id),
      db.templates.toArray(),
      db.sessions.toArray(),
    ]);
    return { exercise, templates, sessions };
  }, [id]);
  if (!data) return null;
  const { exercise: e } = data;
  if (!e)
    return <PageHeader title="Exercise not found" fallback="/exercises" />;

  const save = (changes: Partial<Exercise>) =>
    void updateExercise(e.id, changes);
  const unit = e.kind === "hold" ? "s" : undefined;
  const neg = negativesOf(e);
  const showNegatives = !!settings?.supersetTraining || !!e.negatives;
  const setNeg = (changes: Partial<NegativesConfig>) =>
    save({ negatives: { ...(e.negatives ?? DEFAULT_NEGATIVES), ...changes } });

  const uses = data.templates
    .filter((t) => !t.deletedAt)
    .flatMap((t) =>
      t.exercises
        .filter((row) => row.exerciseId === e.id)
        .map((row) => ({ t, row })),
    );

  const recent = data.sessions
    .filter((s) => !s.deletedAt)
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
    .flatMap((s) =>
      s.exercises
        .filter((x) => x.exerciseId === e.id && x.sets.some(isSetLogged))
        .map((x) => ({
          date: s.date,
          sets: x.sets.filter(isSetLogged),
          id: x.id,
        })),
    )
    .slice(0, 8);

  return (
    <div className="pb-10">
      <PageHeader title={e.name} fallback="/exercises" />

      <SectionTitle>Name</SectionTitle>
      <TextInput
        label="Exercise name"
        value={e.name}
        required
        onSave={(name) => save({ name })}
      />

      <SectionTitle>Type</SectionTitle>
      <Segmented<ExerciseKind>
        value={e.kind}
        options={[
          { value: "reps", label: "Reps" },
          { value: "hold", label: "Hold (seconds)" },
        ]}
        onChange={(kind) =>
          kind !== e.kind && save({ kind, step: DEFAULT_STEP[kind] })
        }
      />
      <div className="mt-2">
        <SwitchRow
          label="Per side"
          hint="Log left and right separately"
          checked={e.unilateral}
          onChange={(unilateral) => save({ unilateral })}
        />
      </div>
      {!neg && (
      <div className="mt-2 flex items-center justify-between rounded-2xl bg-surface p-2 pl-4">
        <span>
          <span className="block">Step size</span>
          <span className="block text-xs text-muted">
            How much + and − change the target in the review
          </span>
        </span>
        <span className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Smaller step"
            disabled={e.step <= DEFAULT_STEP[e.kind]}
            onClick={() =>
              save({
                step: Math.max(
                  DEFAULT_STEP[e.kind],
                  e.step - DEFAULT_STEP[e.kind],
                ),
              })
            }
            className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-muted disabled:opacity-30"
          >
            <MinusIcon width={18} height={18} />
          </button>
          <span className="w-14 text-center font-semibold tabular-nums">
            +{e.step}
            {unit ? " s" : ""}
          </span>
          <button
            type="button"
            aria-label="Bigger step"
            onClick={() => save({ step: e.step + DEFAULT_STEP[e.kind] })}
            className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-muted"
          >
            <PlusIcon width={18} height={18} />
          </button>
        </span>
      </div>
      )}

      {showNegatives && (
        <>
          <SectionTitle>Negatives</SectionTitle>
          {e.kind !== "reps" || e.unilateral ? (
            <p className="text-sm text-muted">
              Negatives are for reps exercises done with both sides together.
            </p>
          ) : (
            <div className="space-y-2">
              <SwitchRow
                label="Negatives"
                hint="Real reps plus slow lowering reps, e.g. 3+2"
                checked={!!e.negatives}
                onChange={(on) =>
                  save({ negatives: on ? DEFAULT_NEGATIVES : null })
                }
              />
              {neg && (
                <>
                  <CountRow
                    label="Most negatives per set"
                    hint="The highest number you can choose"
                    value={neg.max}
                    min={1}
                    max={10}
                    onChange={(max) => setNeg({ max })}
                  />
                  <CountRow
                    label="Time to get up"
                    hint="Before each negative"
                    value={neg.upSec}
                    unit="s"
                    min={1}
                    max={30}
                    onChange={(upSec) => setNeg({ upSec })}
                  />
                  <CountRow
                    label="Time to lower"
                    hint="How slowly to go down"
                    value={neg.downSec}
                    unit="s"
                    min={1}
                    max={60}
                    onChange={(downSec) => setNeg({ downSec })}
                  />
                </>
              )}
            </div>
          )}
        </>
      )}

      <SectionTitle>Target</SectionTitle>
      {uses.length === 0 ? (
        <p className="text-sm text-muted">
          Not in any workout. Add it from a workout in Settings.
        </p>
      ) : (
        <div className="space-y-2">
          {uses.map(({ t, row }) => (
            <div key={row.id} className="rounded-2xl bg-surface p-4">
              <p className="mb-2 text-sm font-medium">
                Workout {t.code} · {t.name}
                {row.round && ` · Set ${row.round}`}
                {e.unilateral && !row.round && (
                  <span className="text-muted"> (per side)</span>
                )}
              </p>
              {row.round ? (
                <StepEditor
                  exercise={e}
                  target={row.target}
                  negatives={row.negatives}
                  chooseMode
                  label={`Workout ${t.code} set ${row.round}`}
                  onChange={(values) =>
                    void updateTemplate(t.id, (x) => setStep(x, row.id, values))
                  }
                />
              ) : neg ? (
                <NegTargetEditor
                  label={`Target in workout ${t.code}`}
                  target={row.target}
                  negatives={row.negatives}
                  max={neg.max}
                  onChange={(target, negatives) =>
                    void updateTemplate(t.id, (x) =>
                      setTemplateNegTarget(x, row.id, target, negatives),
                    )
                  }
                />
              ) : (
                <TargetEditor
                  label={`Target in workout ${t.code}`}
                  value={row.target}
                  step={e.kind === "hold" ? 5 : 1}
                  unit={unit}
                  onChange={(target) =>
                    void updateTemplate(t.id, (x) =>
                      setTemplateTarget(x, row.id, target),
                    )
                  }
                />
              )}
            </div>
          ))}
        </div>
      )}

      <SectionTitle>Notes</SectionTitle>
      <NotesField
        label="Exercise notes"
        placeholder="Form cues, setup…"
        value={e.notes ?? ""}
        onSave={(notes) => save({ notes })}
      />

      {recent.length > 0 && (
        <>
          <SectionTitle>Recent</SectionTitle>
          <ul className="divide-y divide-line rounded-2xl bg-surface px-4">
            {recent.map((r) => (
              <li
                key={r.id}
                className="flex h-12 items-center justify-between text-sm"
              >
                <span className="text-muted">
                  {format(parseISO(r.date), "EEE d MMM")}
                </span>
                <span className="tabular-nums">
                  {formatResult(r.sets, e.unilateral)}
                  {unit ? " s" : ""}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <button
        type="button"
        onClick={() => save({ archived: !e.archived })}
        className="mt-8 h-12 w-full rounded-2xl bg-surface font-medium text-muted active:bg-surface-2"
      >
        {e.archived ? "Unarchive" : "Archive"}
      </button>
      <p className="mt-2 text-xs text-muted">
        {e.archived
          ? "Archived exercises are hidden from the lists you pick from. History is kept."
          : "Archiving hides it from the lists you pick from. History is kept, and workouts that use it keep it."}
      </p>
    </div>
  );
}

/** A setting with − / + buttons. */
function CountRow({
  label,
  hint,
  value,
  unit,
  min,
  max,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  unit?: string;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-2xl bg-surface p-2 pl-4">
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`${label}: less`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-muted disabled:opacity-30"
        >
          <MinusIcon width={18} height={18} />
        </button>
        <span className="w-12 text-center font-semibold tabular-nums">
          {value}
          {unit ? ` ${unit}` : ""}
        </span>
        <button
          type="button"
          aria-label={`${label}: more`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          className="grid h-11 w-11 place-items-center rounded-xl bg-surface-2 text-muted disabled:opacity-30"
        >
          <PlusIcon width={18} height={18} />
        </button>
      </span>
    </div>
  );
}
