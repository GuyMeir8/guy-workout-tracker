import { useEffect, useRef, useState } from "react";
import { useBlocker, useParams } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../db/db";
import { copyWarmupToOthers, createExercise, deleteTemplate, updateExercise } from "../db/edit";
import {
  addTemplateExercise,
  addWarmup,
  moveItem,
  removeTemplateExercise,
  removeWarmup,
  reorderWarmup,
  setSupersetWithPrev,
  setTemplateNegTarget,
  setTemplateTarget,
  updateWarmup,
  type WarmupList,
} from "../domain/editing";
import {
  addToRound,
  endsSuperset,
  joinRounds,
  otherRows,
  roundsOf,
  splitSupersetIntoRounds,
} from "../domain/rounds";
import { SetsEditor } from "../components/SetsEditor";
import { formatNegTarget, negativesOf } from "../domain/negatives";
import { NegTargetEditor } from "../components/NegTargetEditor";
import { PLACEHOLDER_TARGET, defaultTargetFor } from "../domain/session";
import { formatTarget } from "../domain/format";
import {
  DEFAULT_STRETCH_AMOUNT,
  DEFAULT_WARMUP_AMOUNT,
  formatWarmupAmount,
  parseWarmupAmount,
  type WarmupAmount,
} from "../domain/warmup";
import {
  DEFAULT_STEP,
  type ExerciseKind,
  type WarmupItem,
  type WorkoutTemplate,
} from "../domain/types";
import { ExercisePicker } from "../components/ExercisePicker";
import { Sheet } from "../components/Sheet";
import { TargetEditor } from "../components/TargetEditor";
import { NumberInput } from "../components/NumberInput";
import { SortableList } from "../components/SortableList";
import {
  PageHeader,
  SectionTitle,
  Segmented,
  SwitchRow,
  TextInput,
  useGoBack,
} from "../components/ui";

const addButton =
  "mt-2 h-11 w-full rounded-2xl border border-dashed border-edge text-sm font-medium text-accent active:bg-accent-soft";
const removeButton =
  "grid h-10 w-9 shrink-0 place-items-center rounded-lg text-xl leading-none text-muted active:bg-line active:text-red-400";

interface Draft {
  template: WorkoutTemplate;
  inRotation: boolean;
}

const UNIT_OPTIONS: {
  key: string;
  label: string;
  unit: WarmupAmount["unit"];
  perSide: boolean;
}[] = [
  { key: "reps", label: "reps", unit: "reps", perSide: false },
  { key: "reps-side", label: "reps / side", unit: "reps", perSide: true },
  { key: "sec", label: "seconds", unit: "sec", perSide: false },
  { key: "sec-side", label: "sec / side", unit: "sec", perSide: true },
];

/** Warm-up amount: a number and a unit (reps, seconds, per side). */
function WarmupAmountInput({
  item,
  onChange,
}: {
  item: WarmupItem;
  onChange: (detail: string) => void;
}) {
  const amount = parseWarmupAmount(item.detail);
  const [text, setText] = useState(amount.value?.toString() ?? "");
  useEffect(
    () => setText(parseWarmupAmount(item.detail).value?.toString() ?? ""),
    [item.detail],
  );
  const unitKey = UNIT_OPTIONS.find(
    (o) => o.unit === amount.unit && o.perSide === amount.perSide,
  )!.key;

  const latestText = useRef(text);
  latestText.current = text;
  const commitValue = (raw: string) => {
    const n = parseInt(raw, 10);
    const next = formatWarmupAmount({
      ...amount,
      value: Number.isFinite(n) && n > 0 ? n : null,
    });
    if (next !== (item.detail ?? "")) onChange(next);
  };

  return (
    <div className="flex gap-1.5">
      <NumberInput
        label={`${item.label} amount`}
        placeholder="–"
        maxDigits={4}
        value={text}
        onChange={setText}
        onCommit={() => commitValue(latestText.current)}
        className="h-11 w-16 shrink-0 justify-center rounded-xl border border-edge bg-surface-2 text-base"
      />
      <select
        aria-label={`${item.label} unit`}
        value={unitKey}
        onChange={(e) => {
          const o = UNIT_OPTIONS.find((x) => x.key === e.target.value)!;
          onChange(
            formatWarmupAmount({
              value: amount.value ?? DEFAULT_WARMUP_AMOUNT.value,
              unit: o.unit,
              perSide: o.perSide,
            }),
          );
        }}
        className="h-11 min-w-0 flex-1 rounded-xl border border-edge bg-surface-2 px-2 text-base focus:border-accent focus:outline-none"
      >
        {UNIT_OPTIONS.map((o) => (
          <option key={o.key} value={o.key}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Editable list of warm-up items or stretches: name, amount, order, add and remove. */
function WarmupListEditor({
  list,
  items,
  emptyText,
  addLabel,
  newItemLabel,
  newItemAmount,
  change,
}: {
  list: WarmupList;
  items: WarmupItem[];
  emptyText: string;
  addLabel: string;
  newItemLabel: string;
  newItemAmount: WarmupAmount;
  change: (fn: (x: WorkoutTemplate) => WorkoutTemplate) => void;
}) {
  return (
    <>
      {items.length === 0 && <p className="text-sm text-muted">{emptyText}</p>}
      <SortableList
        items={items}
        getKey={(w) => w.id}
        getLabel={(w) => w.label}
        onMove={(from, to) => change((x) => reorderWarmup(x, from, to, list))}
        className="space-y-2"
        itemClassName="space-y-1.5 rounded-2xl bg-surface p-2"
        renderItem={(w, handle) => (
          <>
            <div className="flex items-center gap-0.5">
              {handle}
              <TextInput
                label={list === "warmup" ? "Warm-up item" : "Stretch"}
                value={w.label}
                required
                onSave={(label) =>
                  change((x) => updateWarmup(x, w.id, label, w.detail, list))
                }
                className="h-11"
              />
              <button
                type="button"
                aria-label={`Remove ${w.label}`}
                onClick={() => change((x) => removeWarmup(x, w.id, list))}
                className={removeButton}
              >
                ×
              </button>
            </div>
            <div className="pl-9">
              <WarmupAmountInput
                item={w}
                onChange={(detail) =>
                  change((x) => updateWarmup(x, w.id, w.label, detail, list))
                }
              />
            </div>
          </>
        )}
      />
      <button
        type="button"
        onClick={() =>
          change((x) =>
            addWarmup(x, newItemLabel, formatWarmupAmount(newItemAmount), list),
          )
        }
        className={addButton}
      >
        {addLabel}
      </button>
    </>
  );
}

/** How each list is called in the copy button and its sheet. */
const COPY_NAME: Record<WarmupList, string> = {
  warmup: "warm-up",
  stretches: "stretches after the run",
  endStretches: "stretches after the exercises",
};

/** Create an exercise right from the workout editor. */
function NewExerciseForm({
  onCreate,
  onCancel,
}: {
  onCreate: (id: string, kind: ExerciseKind) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ExerciseKind>("reps");
  const [unilateral, setUnilateral] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <form
      onSubmit={async (ev) => {
        ev.preventDefault();
        if (!name.trim() || busy) return;
        setBusy(true);
        const id = await createExercise(name);
        await updateExercise(id, {
          kind,
          unilateral,
          step: DEFAULT_STEP[kind],
        });
        onCreate(id, kind);
      }}
      className="space-y-2"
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
      <Segmented<ExerciseKind>
        value={kind}
        options={[
          { value: "reps", label: "Reps" },
          { value: "hold", label: "Hold (seconds)" },
        ]}
        onChange={setKind}
      />
      <SwitchRow
        label="Per side"
        hint="Log left and right separately"
        checked={unilateral}
        onChange={setUnilateral}
      />
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="h-12 rounded-xl bg-surface-2 font-medium"
        >
          Back
        </button>
        <button
          type="submit"
          disabled={!name.trim() || busy}
          className="h-12 rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-40"
        >
          Create and add
        </button>
      </div>
    </form>
  );
}

/**
 * Edit one workout: name, warm-up, exercises and their targets. Changes
 * stay in a draft until you tap Save; leaving asks before throwing them away.
 */
export function WorkoutEditScreen() {
  const { id = "" } = useParams();
  const goBack = useGoBack("/settings");
  const data = useLiveQuery(async () => {
    const [template, exercises, templates, settings] = await Promise.all([
      db.templates.get(id),
      db.exercises.toArray(),
      db.templates.toArray(),
      db.settings.get("settings"),
    ]);
    return { template, exercises, templates, settings };
  }, [id]);

  const [draft, setDraftState] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const setDraft = (d: Draft) => {
    draftRef.current = d;
    setDraftState(d);
  };
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<
    "add" | "create" | "delete" | "copyWarmup" | null
  >(null);
  /** Set the picker adds to; null for the ordinary exercises. */
  const [addTo, setAddTo] = useState<number | null>(null);
  /** List the copy sheet is about, and whether it has been copied. */
  const [copyList, setCopyList] = useState<WarmupList>("warmup");
  const [copiedWarmup, setCopiedWarmup] = useState(false);
  const [saving, setSaving] = useState(false);
  const leaving = useRef(false);

  const saved: Draft | null =
    data?.template && !data.template.deletedAt
      ? {
          template: data.template,
          inRotation:
            data.settings?.rotation.includes(data.template.id) ?? false,
        }
      : null;

  // Start the draft from the saved workout once it has loaded.
  useEffect(() => {
    if (saved && !draftRef.current) setDraft(saved);
  });

  const dirty =
    !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !leaving.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  if (!data) return null;
  if (!saved)
    return <PageHeader title="Workout not found" fallback="/settings" />;
  if (!draft) return null;

  const t = draft.template;
  const change = (fn: (x: WorkoutTemplate) => WorkoutTemplate) => {
    const cur = draftRef.current!;
    setDraft({ ...cur, template: fn(cur.template) });
  };
  const exerciseById = new Map(data.exercises.map((e) => [e.id, e]));
  const superset = !!data.settings?.supersetTraining;
  const rounds = roundsOf(t.exercises);
  const others = otherRows(t.exercises);
  const addExercise = (exId: string, target: number[]) => {
    change((x) =>
      addTo
        ? addToRound(x, addTo, exId, target.find((v) => v > 0) ?? target[0])
        : addTemplateExercise(x, exId, target),
    );
    setSheet(null);
  };
  const otherWorkouts = data.templates
    .filter((x) => x.id !== t.id && !x.deletedAt)
    .sort((a, b) => a.code.localeCompare(b.code));
  const copyName = COPY_NAME[copyList];
  const copyCount = t[copyList]?.length ?? 0;
  // Stretches after the run stay hidden in workouts that don't start with one.
  const withoutRun =
    copyList === "stretches" ? otherWorkouts.filter((x) => !x.startWithRun) : [];
  const runNote = withoutRun.length > 0 && (
    <p className="mt-3 text-sm text-muted">
      {withoutRun.map((x) => x.code).join(", ")}{" "}
      {withoutRun.length === 1 ? "doesn't" : "don't"} start with a run, so the
      stretches only show there once you turn on “Start with a run”.
    </p>
  );
  const copyButton = (list: WarmupList) =>
    otherWorkouts.length > 0 &&
    !!t[list]?.length && (
      <button
        type="button"
        onClick={() => {
          setCopyList(list);
          setCopiedWarmup(false);
          setSheet("copyWarmup");
        }}
        className="mt-2 h-11 w-full rounded-2xl text-sm font-medium text-accent active:bg-surface-2"
      >
        Copy {list === "warmup" ? "this warm-up" : "these stretches"} to all
        other workouts
      </button>
    );

  /** Writes the draft (workout + its place in the rotation) to the database. */
  const persist = async () => {
    const d = draftRef.current!;
    setSaving(true);
    await db.transaction("rw", db.templates, db.settings, async () => {
      await db.templates.put(d.template);
      const settings = await db.settings.get("settings");
      if (
        settings &&
        settings.rotation.includes(d.template.id) !== d.inRotation
      ) {
        await db.settings.put({
          ...settings,
          rotation: d.inRotation
            ? [...settings.rotation, d.template.id]
            : settings.rotation.filter((x) => x !== d.template.id),
        });
      }
    });
  };

  const save = async () => {
    await persist();
    leaving.current = true;
    goBack();
  };

  return (
    <div className="pb-32">
      <PageHeader
        title={`Workout ${t.code} · ${t.name}`}
        fallback="/settings"
      />

      <SectionTitle>Name</SectionTitle>
      <div className="flex gap-2">
        <TextInput
          label="Short code"
          value={t.code}
          required
          maxLength={3}
          onSave={(code) => change((x) => ({ ...x, code: code.toUpperCase() }))}
          className="w-16 shrink-0 text-center font-semibold uppercase"
        />
        <TextInput
          label="Workout name"
          value={t.name}
          required
          onSave={(name) => change((x) => ({ ...x, name }))}
        />
      </div>
      <div className="mt-2">
        <SwitchRow
          label="In the rotation"
          hint={
            draft.inRotation
              ? "Suggested on the Today screen in turn"
              : "Only started by switching to it"
          }
          checked={draft.inRotation}
          onChange={(inRotation) =>
            setDraft({ ...draftRef.current!, inRotation })
          }
        />
      </div>
      {(superset || t.startWithRun) && (
        <div className="mt-2">
          <SwitchRow
            label="Start with a run"
            hint="Log distance and time first, then any stretches you add below"
            checked={!!t.startWithRun}
            onChange={(on) =>
              change(({ startWithRun: _drop, ...x }) =>
                on ? { ...x, startWithRun: true } : x,
              )
            }
          />
        </div>
      )}

      {t.startWithRun && (
        <>
          <SectionTitle>Stretches after the run</SectionTitle>
          <WarmupListEditor
            list="stretches"
            items={t.stretches ?? []}
            emptyText="No stretches. Add the ones you do between the run and the warm-up."
            addLabel="+ Add stretch"
            newItemLabel="New stretch"
            newItemAmount={DEFAULT_STRETCH_AMOUNT}
            change={change}
          />
          {copyButton("stretches")}
        </>
      )}

      <SectionTitle>Warm-up</SectionTitle>
      <WarmupListEditor
        list="warmup"
        items={t.warmup}
        emptyText="No warm-up."
        addLabel="+ Add warm-up item"
        newItemLabel="New item"
        newItemAmount={DEFAULT_WARMUP_AMOUNT}
        change={change}
      />
      {copyButton("warmup")}

      {(superset || rounds.length > 0) && (
        <>
          <SectionTitle>Sets</SectionTitle>
          <SetsEditor
            template={t}
            exerciseById={exerciseById}
            change={change}
            onAddExercise={(round) => {
              setAddTo(round);
              setSheet("add");
            }}
          />
        </>
      )}

      <SectionTitle>
        {rounds.length > 0 ? "Exercises after the sets" : "Exercises"}
      </SectionTitle>
      {others.length === 0 && (
        <p className="text-sm text-muted">
          {rounds.length > 0
            ? "None. Add exercises here that stay the same every set."
            : "No exercises yet."}
        </p>
      )}
      <SortableList
        items={others}
        getKey={(row) => row.id}
        getLabel={(row) => exerciseById.get(row.exerciseId)?.name ?? "exercise"}
        onMove={(from, to) => {
          setOpen(null);
          change((x) => ({
            ...x,
            exercises: joinRounds(
              roundsOf(x.exercises).map((r) => r.rows),
              moveItem(otherRows(x.exercises), from, to),
            ),
          }));
        }}
        className="space-y-2"
        itemClassName="rounded-2xl bg-surface p-2"
        renderItem={(row, handle, i) => {
          const e = exerciseById.get(row.exerciseId);
          const name = e?.name ?? "Deleted exercise";
          const expanded = !!e && open === row.id;
          const neg = negativesOf(e);
          const linked = i > 0 && !!row.supersetWithPrev;
          return (
            <>
              {linked && (
                <p className="mb-1 px-1 text-xs font-semibold tracking-wide text-accent uppercase">
                  Superset with the exercise above
                </p>
              )}
              <div className="flex items-center gap-1">
                {handle}
                <button
                  type="button"
                  aria-expanded={expanded}
                  disabled={!e}
                  onClick={() => setOpen(expanded ? null : row.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-1 text-left active:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{name}</span>
                    {e && (
                      <span className="block text-sm text-muted tabular-nums">
                        {neg
                          ? formatNegTarget(row.target, row.negatives)
                          : formatTarget(row.target, e.kind, e.unilateral)}
                      </span>
                    )}
                  </span>
                  {e && (
                    <span className="shrink-0 text-sm font-medium text-accent">
                      {expanded ? "Done" : "Edit"}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  onClick={() =>
                    change((x) => removeTemplateExercise(x, row.id))
                  }
                  className={removeButton}
                >
                  ×
                </button>
              </div>
              {e && expanded && (
                <div className="px-2 pt-2 pb-1">
                  <p className="mb-2 text-sm text-muted">
                    Target{e.unilateral ? " per side" : ""}
                  </p>
                  {neg ? (
                    <NegTargetEditor
                      label={`${e.name} target`}
                      target={row.target}
                      negatives={row.negatives}
                      max={neg.max}
                      onChange={(target, negatives) =>
                        change((x) =>
                          setTemplateNegTarget(x, row.id, target, negatives),
                        )
                      }
                    />
                  ) : (
                    <TargetEditor
                      label={`${e.name} target`}
                      value={row.target}
                      step={e.kind === "hold" ? 5 : 1}
                      unit={e.kind === "hold" ? "s" : undefined}
                      onChange={(target) =>
                        change((x) => setTemplateTarget(x, row.id, target))
                      }
                    />
                  )}
                  {i > 0 && (superset || row.supersetWithPrev) && (
                    <div className="mt-3">
                      <SwitchRow
                        label="Superset with the exercise above"
                        hint="Short rest between them, full rest after both"
                        checked={!!row.supersetWithPrev}
                        onChange={(on) =>
                          change((x) => setSupersetWithPrev(x, row.id, on))
                        }
                      />
                    </div>
                  )}
                </div>
              )}
              {superset && endsSuperset(others, i) && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(null);
                    change((x) =>
                      splitSupersetIntoRounds(x, row.id, exerciseById),
                    );
                  }}
                  className="mt-1 h-11 w-full rounded-xl text-sm font-medium text-accent active:bg-surface-2"
                >
                  Define each set of this superset separately
                </button>
              )}
            </>
          );
        }}
      />
      <button
        type="button"
        onClick={() => {
          setAddTo(null);
          setSheet("add");
        }}
        className={addButton}
      >
        + Add exercise
      </button>

      <SectionTitle>Stretches after the exercises</SectionTitle>
      <WarmupListEditor
        list="endStretches"
        items={t.endStretches ?? []}
        emptyText="No stretches. Add the ones you do at the end of the workout."
        addLabel="+ Add stretch"
        newItemLabel="New stretch"
        newItemAmount={DEFAULT_STRETCH_AMOUNT}
        change={change}
      />
      {copyButton("endStretches")}

      <button
        type="button"
        onClick={() => setSheet("delete")}
        className="mt-10 h-12 w-full rounded-2xl bg-surface font-medium text-red-400 active:bg-surface-2"
      >
        Delete workout
      </button>

      {/* Save bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur-md"
        style={{ paddingBottom: "calc(env(safe-area-inset-bottom) + 0.75rem)" }}
      >
        <div className="mx-auto grid max-w-md grid-cols-[1fr_2fr] gap-2 px-5 pt-3">
          <button
            type="button"
            disabled={!dirty || saving}
            onClick={() => setDraft(saved)}
            className="h-12 rounded-xl bg-surface font-medium text-muted disabled:opacity-40"
          >
            Undo changes
          </button>
          <button
            type="button"
            // Not disabled when nothing looks changed: a name still being typed is
            // only committed when the field loses focus, i.e. on this tap.
            disabled={saving}
            onClick={save}
            className="h-12 rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-40"
          >
            Save
          </button>
        </div>
      </div>

      <Sheet
        open={sheet === "add"}
        title={addTo ? `Add to set ${addTo}` : `Add to workout ${t.code}`}
        onClose={() => setSheet(null)}
      >
        <button
          type="button"
          onClick={() => setSheet("create")}
          className="mb-2 h-14 w-full rounded-2xl border border-dashed border-edge px-4 text-left font-medium text-accent active:bg-surface-2"
        >
          + Create a new exercise
        </button>
        <ExercisePicker
          exercises={data.exercises}
          // A set can have the same exercise twice (e.g. pull-ups, then negatives).
          exclude={
            addTo ? undefined : new Set(others.map((r) => r.exerciseId))
          }
          onPick={(e) =>
            addExercise(e.id, defaultTargetFor(e, data.templates))
          }
        />
      </Sheet>

      <Sheet
        open={sheet === "create"}
        title="New exercise"
        onClose={() => setSheet(null)}
      >
        <NewExerciseForm
          onCancel={() => setSheet("add")}
          onCreate={(exId, kind) => addExercise(exId, PLACEHOLDER_TARGET[kind])}
        />
      </Sheet>

      <Sheet
        open={sheet === "copyWarmup"}
        title={
          copyList === "warmup"
            ? copiedWarmup
              ? "Warm-up copied"
              : "Copy warm-up to all workouts?"
            : copiedWarmup
              ? "Stretches copied"
              : "Copy stretches to all workouts?"
        }
        onClose={() => setSheet(null)}
      >
        {copiedWarmup ? (
          <>
            <p className="text-sm text-muted">
              Workouts {otherWorkouts.map((x) => x.code).join(", ")} now have{" "}
              {copyList === "warmup" ? "this warm-up" : `these ${copyName}`}.
              Each one is a separate copy, so you can still change any workout
              by hand.
            </p>
            {runNote}
            <button
              type="button"
              onClick={() => setSheet(null)}
              className="mt-5 h-12 w-full rounded-xl bg-accent font-semibold text-accent-fg"
            >
              Done
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              The {copyName} in{" "}
              {otherWorkouts.map((x) => `${x.code} · ${x.name}`).join(", ")}{" "}
              {copyList === "warmup" ? "is replaced with this one" : "are replaced with these"}{" "}
              ({copyCount} {copyCount === 1 ? "item" : "items"}). You can still
              edit each workout by hand afterwards.
            </p>
            {runNote}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSheet(null)}
                className="h-12 rounded-xl bg-surface-2 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await copyWarmupToOthers(
                    t.id,
                    draftRef.current!.template[copyList] ?? [],
                    copyList,
                  );
                  setCopiedWarmup(true);
                }}
                className="h-12 rounded-xl bg-accent font-semibold text-accent-fg"
              >
                Copy
              </button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet
        open={sheet === "delete"}
        title={`Delete workout ${t.code}?`}
        onClose={() => setSheet(null)}
      >
        <p className="text-sm text-muted">
          It's removed from the rotation. Workouts you already logged stay in
          History.
        </p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSheet(null)}
            className="h-12 rounded-xl bg-surface-2 font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              await deleteTemplate(t.id);
              leaving.current = true;
              goBack();
            }}
            className="h-12 rounded-xl bg-red-500/90 font-semibold text-white"
          >
            Delete
          </button>
        </div>
      </Sheet>

      <Sheet
        open={blocker.state === "blocked"}
        title="Leave without saving?"
        onClose={() => blocker.reset?.()}
      >
        <p className="text-sm text-muted">
          Your changes to this workout haven't been saved.
        </p>
        <div className="mt-5 grid gap-2">
          <button
            type="button"
            onClick={async () => {
              await persist();
              blocker.proceed?.();
            }}
            className="h-12 rounded-xl bg-accent font-semibold text-accent-fg"
          >
            Save changes
          </button>
          <button
            type="button"
            onClick={() => blocker.proceed?.()}
            className="h-12 rounded-xl bg-surface-2 font-medium text-red-400"
          >
            Discard changes
          </button>
          <button
            type="button"
            onClick={() => blocker.reset?.()}
            className="h-12 rounded-xl font-medium text-muted"
          >
            Keep editing
          </button>
        </div>
      </Sheet>
    </div>
  );
}
