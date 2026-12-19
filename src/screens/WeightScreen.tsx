import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { format, parseISO } from "date-fns";
import { db } from "../db/db";
import { deleteWeight, saveWeight } from "../db/log";
import { todayKey } from "../domain/dates";
import {
  WEIGHT_RANGES,
  currentWeight,
  pointsInRange,
  round1,
  sortedWeights,
  withMovingAverage,
  type WeightRange,
} from "../domain/weight";
import type { DateKey } from "../domain/types";
import { Sheet } from "../components/Sheet";
import { PageHeader, SectionTitle, Segmented } from "../components/ui";
import { WeightChart } from "../components/charts";
import { MinusIcon, PlusIcon } from "../components/icons";

/** Log or edit one day's weight. A date that already has an entry is replaced. */
export function WeightSheet({
  open,
  onClose,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  /** An existing entry to edit; otherwise logs a new one for today. */
  editing?: { date: DateKey; kg: number } | null;
}) {
  const entries = useLiveQuery(() => db.weights.toArray());
  const [date, setDate] = useState(todayKey());
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !entries) return;
    const last = sortedWeights(entries).at(-1);
    setDate(editing?.date ?? todayKey());
    setText(String(editing?.kg ?? last?.kg ?? ""));
    // Only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, entries === undefined]);

  const kg = Number(text.replace(",", "."));
  const valid =
    Number.isFinite(kg) &&
    kg >= 20 &&
    kg <= 400 &&
    date <= todayKey() &&
    !!date;
  const replaces =
    !!entries &&
    entries.some(
      (w) => !w.deletedAt && w.date === date && w.date !== editing?.date,
    );
  const nudge = (d: number) => {
    const base = Number.isFinite(kg) && kg > 0 ? kg : 70;
    setText(String(round1(base + d)));
  };

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await saveWeight(date, round1(kg), editing?.date);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const stepButton =
    "grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-surface-2 text-muted active:bg-line active:text-fg";

  return (
    <Sheet
      open={open}
      title={editing ? "Edit weight" : "Log weight"}
      onClose={onClose}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Decrease by 0.1 kg"
          onClick={() => nudge(-0.1)}
          className={stepButton}
        >
          <MinusIcon />
        </button>
        <label className="flex h-14 min-w-0 flex-1 items-center justify-center gap-1 rounded-2xl border border-edge bg-surface-2 px-3 focus-within:border-accent">
          <input
            autoComplete="off"
            aria-label="Weight in kg"
            inputMode="decimal"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onFocus={(e) => e.target.select()}
            className="w-24 bg-transparent text-center text-3xl font-semibold tabular-nums focus:outline-none"
          />
          <span className="text-muted">kg</span>
        </label>
        <button
          type="button"
          aria-label="Increase by 0.1 kg"
          onClick={() => nudge(0.1)}
          className={stepButton}
        >
          <PlusIcon />
        </button>
      </div>

      <label className="mt-3 flex h-12 items-center justify-between gap-3 rounded-xl bg-surface-2 px-3">
        <span className="text-sm text-muted">Date</span>
        <input
          autoComplete="off"
          type="date"
          value={date}
          max={todayKey()}
          onChange={(e) => setDate(e.target.value)}
          className="bg-transparent text-right text-base focus:outline-none"
        />
      </label>
      {replaces && (
        <p className="mt-2 text-xs text-muted">
          This replaces the weight already logged on that day.
        </p>
      )}

      <button
        type="button"
        disabled={!valid || saving}
        onClick={save}
        className="mt-4 h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg disabled:opacity-40"
      >
        Save
      </button>
      {editing && (
        <button
          type="button"
          onClick={async () => {
            await deleteWeight(editing.date);
            onClose();
          }}
          className="mt-2 h-12 w-full rounded-2xl text-sm font-medium text-red-400 active:bg-surface-2"
        >
          Delete this entry
        </button>
      )}
    </Sheet>
  );
}

/** Body weight: current weight, chart with ranges, and every entry. */
export function WeightScreen() {
  const entries = useLiveQuery(() => db.weights.toArray());
  const [range, setRange] = useState<WeightRange>("3M");
  const [selected, setSelected] = useState<number | null>(null);
  const [sheet, setSheet] = useState<{
    open: boolean;
    editing: { date: DateKey; kg: number } | null;
  }>({
    open: false,
    editing: null,
  });
  if (!entries) return null;

  const today = todayKey();
  const all = withMovingAverage(entries);
  const pts = pointsInRange(all, range, today);
  const current = currentWeight(entries);
  const sel =
    selected !== null && selected < pts.length ? selected : pts.length - 1;
  const p = pts[sel];
  const change = pts.length > 1 ? round1(pts.at(-1)!.avg - pts[0].avg) : null;

  return (
    <div className="pb-12">
      <PageHeader
        title="Body weight"
        fallback="/progress"
        action={
          <button
            type="button"
            onClick={() => setSheet({ open: true, editing: null })}
            className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"
          >
            + Log
          </button>
        }
      />

      {current === null ? (
        <p className="mt-6 text-muted">
          No weight logged yet. Tap “+ Log” to add today's weight.
        </p>
      ) : (
        <>
          <div className="mt-5 rounded-2xl bg-surface p-4">
            <div className="text-4xl font-semibold tabular-nums">
              {current}{" "}
              <span className="text-lg font-normal text-muted">kg</span>
            </div>
            <p className="mt-1 text-sm text-muted">
              Current weight: the average of your last 3 entries.
            </p>
          </div>

          <div className="mt-4">
            <Segmented
              value={range}
              options={WEIGHT_RANGES.map((r) => ({ value: r, label: r }))}
              onChange={(r) => {
                setRange(r);
                setSelected(null);
              }}
            />
          </div>

          <div className="mt-2 rounded-2xl bg-surface p-4">
            {pts.length === 0 ? (
              <p className="text-sm text-muted">No entries in this range.</p>
            ) : (
              <>
                <WeightChart
                  points={pts}
                  selected={sel}
                  onSelect={setSelected}
                />
                <p className="mt-2 text-sm text-muted">
                  {format(parseISO(p.date), "EEE, MMM d")}:{" "}
                  <span className="font-medium text-fg">{p.kg} kg</span> · 7-day
                  average {p.avg} kg
                </p>
                {change !== null && (
                  <p className="mt-1 text-xs text-muted">
                    Change in this range (7-day average):{" "}
                    {change > 0 ? "+" : ""}
                    {change} kg
                  </p>
                )}
              </>
            )}
          </div>

          <SectionTitle>Entries</SectionTitle>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            {[...all].reverse().map((w) => (
              <li key={w.date}>
                <button
                  type="button"
                  onClick={() =>
                    setSheet({
                      open: true,
                      editing: { date: w.date, kg: w.kg },
                    })
                  }
                  className="flex h-12 w-full items-center justify-between px-4 text-left active:bg-surface-2"
                >
                  <span className="text-muted">
                    {format(parseISO(w.date), "EEE, MMM d, yyyy")}
                  </span>
                  <span className="font-medium tabular-nums">{w.kg} kg</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <WeightSheet
        open={sheet.open}
        editing={sheet.editing}
        onClose={() => setSheet({ open: false, editing: null })}
      />
    </div>
  );
}
