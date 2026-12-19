import { useState } from "react";
import { useNavigate } from "react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { format, isSameMonth, parseISO } from "date-fns";
import { db } from "../db/db";
import { updateSettings, useSettings } from "../hooks/useAppData";
import { todayKey } from "../domain/dates";
import { formatKm, formatPace } from "../domain/activities";
import {
  DEFAULT_RUN_DISTANCES,
  DISTANCE_TOLERANCE,
  distanceOptions,
  formatTime,
  longestSince,
  runsOf,
  timesForDistance,
} from "../domain/running";
import type { DateKey, Settings } from "../domain/types";
import { ExerciseLineChart } from "../components/charts";
import { Sheet } from "../components/Sheet";
import { PageHeader, SectionTitle } from "../components/ui";
import { ChevronIcon } from "../components/icons";

const fmtDate = (d: string) => format(parseISO(d), "EEE, MMM d");
const fmtLongDate = (d: string) => format(parseISO(d), "MMM d, yyyy");

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-surface px-3 py-3">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

function runningSettings(s: Settings | undefined) {
  return {
    distances: s?.running?.distances ?? DEFAULT_RUN_DISTANCES,
    longestSince: s?.running?.longestSince ?? null,
    selected: s?.running?.selected,
  };
}

/** Running progress: times for chosen distances, and the longest run since a chosen date. */
export function RunningScreen() {
  const navigate = useNavigate();
  const settings = useSettings();
  const activities = useLiveQuery(() => db.activities.toArray());
  const [distance, setDistance] = useState<number | null>(null);
  const [selTime, setSelTime] = useState<number | null>(null);
  const [selLong, setSelLong] = useState<number | null>(null);
  const [editDistances, setEditDistances] = useState(false);
  const [editPeriod, setEditPeriod] = useState(false);
  if (!activities || !settings) return null;

  const cfg = runningSettings(settings);
  const save = (patch: Partial<typeof cfg>) =>
    updateSettings({ running: { ...cfg, ...patch } });
  const runs = runsOf(activities);
  const today = todayKey();
  const month = runs.filter((r) =>
    isSameMonth(parseISO(r.date), parseISO(today)),
  );
  const sumKm = (rs: typeof runs) => formatKm(rs.reduce((s, r) => s + r.km, 0));

  const options = distanceOptions(runs, cfg.distances);
  const has = (d: number | null | undefined): d is number =>
    d != null && options.some((o) => o.km === d);
  // The distance picked here, else the one picked last time, else the latest run's distance.
  const latest = runs.at(-1);
  const latestOption = latest
    ? options.find((o) => timesForDistance([latest], o.km).length)
    : undefined;
  const km = has(distance)
    ? distance
    : has(cfg.selected)
      ? cfg.selected
      : (latestOption?.km ?? options[0]?.km);
  const times = km ? timesForDistance(runs, km) : [];
  const tSel =
    selTime !== null && selTime < times.length ? selTime : times.length - 1;
  const t = times[tSel];
  const fastest = times.length
    ? times.reduce((a, b) => (b.sec < a.sec ? b : a))
    : null;

  const longest = longestSince(runs, cfg.longestSince);
  const lSel =
    selLong !== null && selLong < longest.length ? selLong : longest.length - 1;
  const l = longest[lSel];
  const top = longest.length
    ? longest.reduce((a, b) => (b.run.km > a.run.km ? b : a))
    : null;

  return (
    <div className="pb-12">
      <PageHeader
        title="Running"
        fallback="/progress"
        action={
          <button
            type="button"
            onClick={() => navigate("/activity/new?type=run")}
            className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"
          >
            + Run
          </button>
        }
      />

      <div className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="Runs this month" value={month.length} />
        <Stat label="km this month" value={sumKm(month)} />
        <Stat label="km in total" value={sumKm(runs)} />
      </div>

      {runs.length === 0 && (
        <p className="mt-6 text-muted">
          No runs with a distance yet. Log one with “+ Run” (or “+ Activity” on
          Today) and enter the distance.
        </p>
      )}

      {/* ---------------- Time for a distance ---------------- */}
      <SectionTitle>Progress per distance</SectionTitle>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.km}
            type="button"
            aria-pressed={o.km === km}
            onClick={() => {
              setDistance(o.km);
              setSelTime(null);
              save({ selected: o.km });
            }}
            className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium ${
              o.km === km
                ? "bg-accent-soft text-accent"
                : "bg-surface text-muted"
            }`}
          >
            {formatKm(o.km)} km
            <span
              className={`text-xs tabular-nums ${o.km === km ? "text-accent" : "text-muted"} opacity-80`}
            >
              · {o.count}
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setEditDistances(true)}
          className="h-10 rounded-full border border-dashed border-edge px-4 text-sm font-medium text-muted"
        >
          Edit
        </button>
      </div>

      {km !== undefined && (
        <div className="mt-3 rounded-2xl bg-surface p-4">
          {times.length === 0 ? (
            <p className="text-sm text-muted">
              No runs of about {formatKm(km)} km yet. Runs between{" "}
              {formatKm(km * (1 - DISTANCE_TOLERANCE))} and{" "}
              {formatKm(km * (1 + DISTANCE_TOLERANCE))} km count.
            </p>
          ) : (
            <>
              {fastest && (
                <p className="mb-3 text-sm text-muted">
                  Best {formatKm(km)} km:{" "}
                  <span className="text-2xl font-semibold text-fg tabular-nums">
                    {formatTime(fastest.sec)}
                  </span>{" "}
                  on {fmtLongDate(fastest.run.date)}
                </p>
              )}
              <ExerciseLineChart
                points={times.map((p) => ({
                  date: p.run.date,
                  value: p.sec,
                  target: p.bestSoFar,
                }))}
                unit="time"
                valueLabel="Time"
                refLabel="Best so far"
                format={formatTime}
                ariaLabel={`Time for ${formatKm(km)} km per run`}
                selected={tSel}
                onSelect={setSelTime}
              />
              <p className="mt-2 text-sm text-muted">
                {fmtDate(t.run.date)}:{" "}
                <span className="font-medium text-fg">{formatTime(t.sec)}</span>{" "}
                · {formatPace(t.run.sec / t.run.km)} /km
                {t.run.km !== km && (
                  <>
                    <br />
                    Ran {formatKm(t.run.km)} km in {formatTime(t.run.sec)}
                  </>
                )}
              </p>
              <ul className="mt-4 divide-y divide-line border-t border-line">
                {[...times].reverse().map((p) => {
                  const i = times.indexOf(p);
                  const diff = i > 0 ? p.sec - times[i - 1].sec : null;
                  return (
                    <li key={p.run.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/activity/${p.run.id}`)}
                        className="flex w-full items-center gap-3 py-2.5 text-left text-sm"
                      >
                        <span className="w-16 shrink-0 text-muted">
                          {format(parseISO(p.run.date), "MMM d")}
                        </span>
                        <span className="min-w-0 flex-1 font-medium tabular-nums">
                          {formatTime(p.sec)}
                          {p === fastest && (
                            <span className="ml-2 text-xs font-semibold text-accent">
                              Best
                            </span>
                          )}
                        </span>
                        {diff !== null && diff !== 0 && (
                          <span
                            className={`shrink-0 tabular-nums ${diff < 0 ? "text-accent" : "text-muted"}`}
                          >
                            {diff < 0 ? "−" : "+"}
                            {formatTime(Math.abs(diff))}
                          </span>
                        )}
                        <span className="w-20 shrink-0 text-right text-muted tabular-nums">
                          {formatPace(p.run.sec / p.run.km)} /km
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-muted">
                Lower is better; − means faster than the run before. Runs of{" "}
                {formatKm(km * (1 - DISTANCE_TOLERANCE))}–
                {formatKm(km * (1 + DISTANCE_TOLERANCE))} km count, each
                adjusted to exactly {formatKm(km)} km from that run's pace.
              </p>
            </>
          )}
        </div>
      )}

      {/* ---------------- Longest run ---------------- */}
      <SectionTitle
        action={
          <button
            type="button"
            onClick={() => setEditPeriod(true)}
            className="h-8 text-sm font-medium text-accent"
          >
            Change period
          </button>
        }
      >
        Longest run
      </SectionTitle>
      <div className="rounded-2xl bg-surface p-4">
        <p className="text-sm text-muted">
          {cfg.longestSince
            ? `Since ${fmtLongDate(cfg.longestSince)}`
            : "All time"}{" "}
          · {longest.length} run
          {longest.length === 1 ? "" : "s"}
        </p>
        {top ? (
          <>
            <p className="mt-1 mb-3 text-sm text-muted">
              <span className="text-2xl font-semibold text-fg tabular-nums">
                {formatKm(top.run.km)} km
              </span>{" "}
              on {fmtLongDate(top.run.date)}
            </p>
            <ExerciseLineChart
              points={longest.map((p) => ({
                date: p.run.date,
                value: p.run.km,
                target: p.bestSoFar,
              }))}
              unit="km"
              valueLabel="Distance"
              refLabel="Longest so far"
              format={(v) => formatKm(v)}
              ariaLabel="Distance per run"
              selected={lSel}
              onSelect={setSelLong}
            />
            <p className="mt-2 text-sm text-muted">
              {fmtDate(l.run.date)}:{" "}
              <span className="font-medium text-fg">
                {formatKm(l.run.km)} km
              </span>{" "}
              in {formatTime(l.run.sec)}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">No runs in this period yet.</p>
        )}
      </div>

      {/* ---------------- Every run ---------------- */}
      {runs.length > 0 && (
        <>
          <SectionTitle>Every run</SectionTitle>
          <ul className="space-y-2">
            {[...runs].reverse().map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/activity/${r.id}`)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left active:bg-surface-2"
                >
                  <span className="w-16 shrink-0 text-sm text-muted">
                    {format(parseISO(r.date), "MMM d")}
                  </span>
                  <span className="min-w-0 flex-1 font-medium tabular-nums">
                    {formatKm(r.km)} km
                  </span>
                  <span className="shrink-0 text-sm text-muted tabular-nums">
                    {formatTime(r.sec)} · {formatPace(r.sec / r.km)} /km
                  </span>
                  <ChevronIcon
                    width={18}
                    height={18}
                    className="shrink-0 -rotate-90 text-muted"
                  />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <DistancesSheet
        open={editDistances}
        distances={cfg.distances}
        onClose={() => setEditDistances(false)}
        onChange={(distances) => save({ distances })}
      />
      <PeriodSheet
        open={editPeriod}
        since={cfg.longestSince}
        onClose={() => setEditPeriod(false)}
        onChange={(longestSince) => {
          save({ longestSince });
          setSelLong(null);
          setEditPeriod(false);
        }}
      />
    </div>
  );
}

function DistancesSheet({
  open,
  distances,
  onClose,
  onChange,
}: {
  open: boolean;
  distances: number[];
  onClose: () => void;
  onChange: (d: number[]) => void;
}) {
  const [text, setText] = useState("");
  const value = Number(text.replace(",", "."));
  const valid =
    Number.isFinite(value) &&
    value > 0 &&
    value <= 300 &&
    !distances.includes(value);
  const add = () => {
    if (!valid) return;
    onChange(
      [...distances, Math.round(value * 100) / 100].sort((a, b) => a - b),
    );
    setText("");
  };

  return (
    <Sheet open={open} title="Your distances" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        Every distance you run gets its own button automatically. Add one here
        to follow it before you've run it, e.g. 21.1.
      </p>
      <ul className="space-y-2">
        {distances.map((d) => (
          <li
            key={d}
            className="flex h-12 items-center justify-between rounded-xl bg-surface-2 pr-1 pl-4"
          >
            <span className="font-medium">{formatKm(d)} km</span>
            <button
              type="button"
              aria-label={`Remove ${formatKm(d)} km`}
              onClick={() => onChange(distances.filter((x) => x !== d))}
              className="grid h-10 w-10 place-items-center rounded-lg text-xl text-muted active:bg-line disabled:opacity-30"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <input
          autoComplete="off"
          aria-label="New distance in km"
          inputMode="decimal"
          placeholder="e.g. 21.1"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          className="h-12 min-w-0 flex-1 rounded-xl border border-edge bg-surface-2 px-3 text-base placeholder:text-muted focus:border-accent focus:outline-none"
        />
        <button
          type="button"
          disabled={!valid}
          onClick={add}
          className="h-12 shrink-0 rounded-xl bg-accent px-4 font-semibold text-accent-fg disabled:opacity-40"
        >
          Add km
        </button>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-3 h-12 w-full rounded-xl font-medium text-muted"
      >
        Done
      </button>
    </Sheet>
  );
}

function PeriodSheet({
  open,
  since,
  onClose,
  onChange,
}: {
  open: boolean;
  since: DateKey | null;
  onClose: () => void;
  onChange: (d: DateKey | null) => void;
}) {
  const [date, setDate] = useState(since ?? todayKey());
  return (
    <Sheet open={open} title="Count the longest run from" onClose={onClose}>
      <p className="mb-3 text-sm text-muted">
        Start a new period when you set a new distance goal. Earlier runs stay
        in your history.
      </p>
      <label className="flex h-12 items-center justify-between gap-3 rounded-xl bg-surface-2 px-3">
        <span className="text-sm text-muted">Start date</span>
        <input
          autoComplete="off"
          type="date"
          value={date}
          max={todayKey()}
          onChange={(e) => setDate(e.target.value)}
          className="bg-transparent text-right text-base focus:outline-none"
        />
      </label>
      <div className="mt-3 grid gap-2">
        <button
          type="button"
          disabled={!date}
          onClick={() => onChange(date)}
          className="h-12 rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-40"
        >
          Use this date
        </button>
        <button
          type="button"
          onClick={() => onChange(todayKey())}
          className="h-12 rounded-xl bg-surface-2 font-medium"
        >
          Start a new period today
        </button>
        <button
          type="button"
          onClick={() => onChange(null)}
          className="h-12 rounded-xl bg-surface-2 font-medium"
        >
          All time
        </button>
      </div>
    </Sheet>
  );
}
