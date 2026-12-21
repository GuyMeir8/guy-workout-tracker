import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, parseISO } from 'date-fns';
import { db } from '../db/db';
import { deleteSteps, saveSteps } from '../db/log';
import { todayKey } from '../domain/dates';
import {
  STEPS_RANGES,
  averageSteps,
  formatSteps,
  liveSteps,
  stepsBars,
  stepsRangeStart,
  stepsUnit,
  type StepsBar,
  type StepsRange,
  type StepsUnit,
} from '../domain/steps';
import type { DateKey } from '../domain/types';
import { Sheet } from '../components/Sheet';
import { PageHeader, SectionTitle, Segmented } from '../components/ui';
import { NumberInput } from '../components/NumberInput';
import { useWidth } from '../components/charts';

/** Type in one day's steps. A date that already has an entry is replaced. */
export function StepsSheet({
  open,
  onClose,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  /** An existing entry to edit; otherwise logs today's steps. */
  editing?: { date: DateKey; steps: number } | null;
}) {
  const entries = useLiveQuery(() => db.steps.toArray());
  const [date, setDate] = useState(todayKey());
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDate(editing?.date ?? todayKey());
    setText(editing ? String(editing.steps) : '');
  }, [open, editing]);

  const steps = Number(text);
  const valid = Number.isInteger(steps) && steps > 0 && steps <= 200000 && !!date && date <= todayKey();
  const replaces = !!entries && entries.some((s) => !s.deletedAt && s.date === date && s.date !== editing?.date);

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await saveSteps(date, steps, editing?.date);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet open={open} title={editing ? 'Edit steps' : 'Log steps'} onClose={onClose}>
      <label className="flex h-14 items-center justify-center gap-2 rounded-2xl border border-edge bg-surface-2 px-3">
        <NumberInput
          label="Steps"
          maxDigits={6}
          value={text}
          onChange={setText}
          onDone={save}
          autoFocus={open && !editing}
          placeholder="0"
          className="justify-center bg-transparent text-3xl font-semibold"
        />
        <span className="text-muted">steps</span>
      </label>
      <p className="mt-2 text-xs text-muted">The day's total from Samsung Health or your watch.</p>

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
      {replaces && <p className="mt-2 text-xs text-muted">This replaces the steps already logged on that day.</p>}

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
            await deleteSteps(editing.date);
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

const BAR_LABEL: Record<StepsUnit, (start: string) => string> = {
  day: (s) => format(parseISO(s), 'EEE, MMM d'),
  week: (s) => `Week of ${format(parseISO(s), 'MMM d')}`,
  month: (s) => format(parseISO(s), 'MMMM yyyy'),
};

/** Bars of steps per day (or average per day for weeks and months); tap a bar for its number. */
function StepsChart({ bars, unit }: { bars: StepsBar[]; unit: StepsUnit }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const lastLogged = bars.findLastIndex((b) => b.days > 0);
  const sel = picked !== null && picked < bars.length ? picked : Math.max(0, lastLogged);
  const H = 140;
  const top = 8;
  const bottom = 6;
  const left = 30;
  const peak = Math.max(...bars.map((b) => b.steps), 1);
  const max = Math.max(2000, Math.ceil(peak / 2000) * 2000);
  const plotH = H - top - bottom;
  const slot = width > 0 ? (width - left) / bars.length : 0;
  const barW = Math.max(2, Math.min(24, slot - (slot > 8 ? 4 : 1)));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const b = bars[sel];

  return (
    <div ref={ref}>
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label={`Steps per ${unit}`} className="block">
          {[0, max / 2, max].map((t) => (
            <g key={t}>
              <line x1={left} x2={width} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={0} y={y(t) + 4} fontSize={11} fill="var(--muted)" className="tabular-nums">
                {t >= 1000 ? `${t / 1000}k` : t}
              </text>
            </g>
          ))}
          {bars.map((bar, i) => {
            const cx = left + slot * i + slot / 2;
            const h = Math.max(0, y(0) - y(bar.steps));
            return (
              <g key={bar.start} onClick={() => setPicked(i)} className="cursor-pointer">
                <rect x={cx - slot / 2} y={0} width={slot} height={H} fill="transparent" />
                {h > 0 && (
                  <rect
                    x={cx - barW / 2}
                    y={y(bar.steps)}
                    width={barW}
                    height={h}
                    rx={Math.min(4, barW / 2)}
                    fill="var(--chart-activity)"
                    opacity={i === sel ? 1 : 0.55}
                  />
                )}
              </g>
            );
          })}
        </svg>
      )}
      {b && (
        <p className="mt-2 text-sm text-muted">
          {BAR_LABEL[unit](b.start)}:{' '}
          {b.days === 0 ? (
            'not logged'
          ) : (
            <span className="font-medium text-fg">
              {formatSteps(b.steps)} steps{unit === 'day' ? '' : ' a day'}
            </span>
          )}
          {unit !== 'day' && b.days > 0 && ` (${b.days} day${b.days === 1 ? '' : 's'} logged)`}
        </p>
      )}
    </div>
  );
}

/** Steps: average, chart per day/week/month, and every entry. */
export function StepsScreen() {
  const entries = useLiveQuery(() => db.steps.toArray());
  const [range, setRange] = useState<StepsRange>('1M');
  const [sheet, setSheet] = useState<{ open: boolean; editing: { date: DateKey; steps: number } | null }>({
    open: false,
    editing: null,
  });
  if (!entries) return null;

  const today = todayKey();
  const list = liveSteps(entries);
  const from = stepsRangeStart(range, today);
  const avg = averageSteps(entries, from, today);
  const unit = stepsUnit(range);

  return (
    <div className="pb-12">
      <PageHeader
        title="Steps"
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

      {list.length === 0 ? (
        <p className="mt-6 text-muted">No steps logged yet. Tap “+ Log” to add today's steps.</p>
      ) : (
        <>
          <div className="mt-4">
            <Segmented
              value={range}
              options={STEPS_RANGES.map((r) => ({ value: r, label: r }))}
              onChange={setRange}
            />
          </div>

          <div className="mt-2 rounded-2xl bg-surface p-4">
            <div className="text-4xl font-semibold tabular-nums">
              {avg === null ? '–' : formatSteps(avg)}{' '}
              <span className="text-lg font-normal text-muted">a day</span>
            </div>
            <p className="mt-1 mb-4 text-sm text-muted">Average of the days you logged in this period.</p>
            <StepsChart key={range} bars={stepsBars(entries, range, today)} unit={unit} />
          </div>

          <SectionTitle>Entries</SectionTitle>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
            {[...list].reverse().map((s) => (
              <li key={s.date}>
                <button
                  type="button"
                  onClick={() => setSheet({ open: true, editing: { date: s.date, steps: s.steps } })}
                  className="flex h-12 w-full items-center justify-between px-4 text-left active:bg-surface-2"
                >
                  <span className="text-muted">{format(parseISO(s.date), 'EEE, MMM d, yyyy')}</span>
                  <span className="font-medium tabular-nums">{formatSteps(s.steps)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <StepsSheet
        open={sheet.open}
        editing={sheet.editing}
        onClose={() => setSheet({ open: false, editing: null })}
      />
    </div>
  );
}
