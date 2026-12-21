import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import type { BarUnit, CalendarDay, PeriodCount } from '../domain/progress';

/** Measures an element's width so charts draw at real pixel size (crisp text and lines). */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** The line under a chart that describes the tapped item. */
function Readout({ children }: { children: ReactNode }) {
  return <p className="mt-2 min-h-5 text-sm text-muted [&_b]:font-medium [&_b]:text-fg">{children}</p>;
}

const fmtDay = (d: string) => format(parseISO(d), 'EEE, MMM d');

// ---------------------------------------------------------------------------
// Workouts per week
// ---------------------------------------------------------------------------

const BAR_TEXT: Record<BarUnit, { current: string; short: string; long: (d: Date) => string }> = {
  day: { current: 'Today', short: 'EEE', long: (d) => format(d, 'EEE, MMM d') },
  week: { current: 'This week', short: 'MMM d', long: (d) => `Week of ${format(d, 'MMM d')}` },
  month: { current: 'This month', short: 'MMM yy', long: (d) => format(d, 'MMMM yyyy') },
};

/** Workouts (and activities, stacked) per day, week or month. */
export function PeriodBars({ bars: weeks, unit }: { bars: PeriodCount[]; unit: BarUnit }) {
  const text = BAR_TEXT[unit];
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setSel] = useState<number | null>(null);
  const sel = picked !== null && picked < weeks.length ? picked : weeks.length - 1;
  const H = 120;
  const top = 8;
  const bottom = 20;
  const left = 18;
  const max = Math.max(4, Math.ceil(Math.max(...weeks.map((w) => w.count + w.activities)) / 2) * 2);
  const anyActivities = weeks.some((w) => w.activities > 0);
  const plotH = H - top - bottom;
  const slot = width > 0 ? (width - left) / weeks.length : 0;
  const barW = Math.max(3, Math.min(22, slot - (slot > 8 ? 6 : 2)));
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const w = weeks[sel];

  return (
    <div ref={ref}>
      {anyActivities && <Legend />}
      {width > 0 && (
        <svg width={width} height={H} role="img" aria-label={`Workouts per ${unit}`} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={0} y={y(t) + 4} fontSize={11} fill="var(--muted)" className="tabular-nums">
                {t}
              </text>
            </g>
          ))}
          {weeks.map((wk, i) => {
            const cx = left + slot * i + slot / 2;
            const hW = Math.max(0, y(0) - y(wk.count));
            const hA = Math.max(0, y(0) - y(wk.activities));
            const gap = hW > 0 && hA > 0 ? 2 : 0;
            const showDate = i === 0 || i === weeks.length - 1 || i === Math.floor(weeks.length / 2);
            return (
              <g key={wk.start} onClick={() => setSel(i)} className="cursor-pointer">
                <rect x={cx - slot / 2} y={0} width={slot} height={H} fill="transparent" />
                <g opacity={i === sel ? 1 : 0.6}>
                  {hW > 0 &&
                    (hA > 0 ? (
                      <rect x={cx - barW / 2} y={y(wk.count)} width={barW} height={hW} fill="var(--chart-workout)" />
                    ) : (
                      <path d={roundedTopBar(cx - barW / 2, y(wk.count), barW, hW, 4)} fill="var(--chart-workout)" />
                    ))}
                  {hA > 0 && (
                    <path
                      d={roundedTopBar(cx - barW / 2, y(wk.count) - hA, barW, hA - gap, 4)}
                      fill="var(--chart-activity)"
                    />
                  )}
                </g>
                {showDate && (
                  <text
                    x={i === 0 ? cx - slot / 2 : i === weeks.length - 1 ? cx + slot / 2 : cx}
                    y={H - 4}
                    fontSize={11}
                    fill="var(--muted)"
                    textAnchor={i === 0 ? 'start' : i === weeks.length - 1 ? 'end' : 'middle'}
                  >
                    {i === weeks.length - 1 ? text.current : format(parseISO(wk.start), text.short)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      {w && (
        <Readout>
          {sel === weeks.length - 1 ? text.current : text.long(parseISO(w.start))}:{' '}
          <b>
            {w.count} workout{w.count === 1 ? '' : 's'}
            {w.activities > 0 && `, ${w.activities} activit${w.activities === 1 ? 'y' : 'ies'}`}
          </b>
        </Readout>
      )}
    </div>
  );
}

function Legend() {
  return (
    <div className="mb-2 flex gap-4 text-xs text-muted">
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-[2px] bg-workout" /> Workouts
      </span>
      <span className="flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-[2px] bg-activity" /> Activities
      </span>
    </div>
  );
}

function roundedTopBar(x: number, y: number, w: number, h: number, r: number): string {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}

// ---------------------------------------------------------------------------
// Training calendar
// ---------------------------------------------------------------------------

const CHUNK = 17;

export function TrainingCalendar({
  weeks,
  today,
  describe,
}: {
  weeks: CalendarDay[][];
  today: string;
  /** What was done on a date, e.g. "Workout A · Push". */
  describe: (date: string) => string | null;
}) {
  const [sel, setSel] = useState<string>(today);
  const labels = ['S', '', 'T', '', 'T', '', 'S'];
  const done = describe(sel);
  // Long periods wrap into rows of CHUNK weeks, newest row first.
  const chunks: CalendarDay[][][] = [];
  for (let end = weeks.length; end > 0; end -= CHUNK) chunks.push(weeks.slice(Math.max(0, end - CHUNK), end));
  const cols = Math.min(weeks.length, CHUNK);
  const multi = chunks.length > 1;

  return (
    <div>
      <div className="space-y-3">
        {chunks.map((chunk) => (
          <div key={chunk[0][0].date} className="flex gap-1.5">
            <div className="grid shrink-0 grid-rows-[1rem_repeat(7,1fr)] gap-[3px] text-[10px] leading-none text-muted">
              <span />
              {labels.map((l, i) => (
                <span key={i} className="flex items-center">
                  {l}
                </span>
              ))}
            </div>
            <div
              className="grid min-w-0 flex-1 gap-[3px]"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, ${weeks.length >= CHUNK ? '1fr' : '1.75rem'}))` }}
            >
              {(() => {
                // Month labels where a month starts; the first column's label is
                // dropped if the next month starts within a few columns (no overlap).
                const starts = chunk.map((w, i) => i === 0 || w[0].date.slice(5, 7) !== chunk[i - 1][0].date.slice(5, 7));
                if (starts.slice(1, multi ? 4 : 3).some(Boolean)) starts[0] = false;
                const firstLabel = starts.indexOf(true);
                return chunk.map((week, wi) => ({ week, wi, newMonth: starts[wi], withYear: multi && wi === firstLabel }));
              })().map(({ week, wi, newMonth, withYear }) => {
                const first = week[0].date;
                return (
                  <div key={first} className="grid grid-rows-[1rem_repeat(7,1fr)] gap-[3px]">
                    <span className="relative">
                      {newMonth && (wi < chunk.length - 1 || chunk.length === 1) && (
                        <span className="absolute left-0 text-[10px] leading-none whitespace-nowrap text-muted">
                          {format(parseISO(first), withYear ? 'MMM yy' : 'MMM')}
                        </span>
                      )}
                    </span>
                    {week.map((d) => (
                      <button
                        key={d.date}
                        type="button"
                        disabled={d.future}
                        aria-label={`${fmtDay(d.date)}${d.count ? ', workout' : ''}${d.activities ? ', activity' : ''}`}
                        onClick={() => setSel(d.date)}
                        style={
                          d.count && d.activities
                            ? { background: 'linear-gradient(135deg, var(--chart-workout) 50%, var(--chart-activity) 50%)' }
                            : undefined
                        }
                        className={`aspect-square w-full rounded-[3px] ${
                          d.future ? 'invisible' : d.count ? 'bg-workout' : d.activities ? 'bg-activity' : 'border-0 bg-surface-2'
                        } ${d.date === sel ? 'ring-2 ring-fg ring-offset-1 ring-offset-bg' : d.date === today ? 'ring-1 ring-muted' : ''}`}
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <Readout>
          {fmtDay(sel)}: {done ? <b>{done}</b> : sel === today ? 'nothing yet' : 'nothing logged'}
        </Readout>
        <span className="flex shrink-0 flex-col gap-1 text-xs text-muted">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-workout" /> Workout
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] bg-activity" /> Activity
          </span>
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// One exercise over time
// ---------------------------------------------------------------------------

export interface LinePoint {
  date: string;
  value: number;
  target: number;
}

export function ExerciseLineChart({
  points,
  unit,
  onSelect,
  selected,
  valueLabel = 'Done',
  refLabel = 'Target',
  format: fmt = String,
  ariaLabel,
}: {
  points: LinePoint[];
  unit: string;
  /** Legend names for the solid line and the dashed reference line. */
  valueLabel?: string;
  refLabel?: string;
  /** Axis label format, e.g. minutes:seconds. */
  format?: (v: number) => string;
  ariaLabel?: string;
  selected: number;
  onSelect: (i: number) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const H = 190;
  const top = 12;
  const bottom = 22;
  const left = fmt === String ? 30 : 46;
  const right = 10;
  const all = points.flatMap((p) => [p.value, p.target]);
  let lo = Math.min(...all);
  let hi = Math.max(...all);
  const pad = Math.max(1, Math.round((hi - lo) * 0.15));
  lo = Math.max(0, lo - pad);
  hi = hi + pad;
  const plotW = Math.max(1, width - left - right);
  const plotH = H - top - bottom;
  const x = (i: number) => left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const ticks = [lo, Math.round(((lo + hi) / 2) * 10) / 10, hi];
  const line = (key: 'value' | 'target') => points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p[key])}`).join('');

  const pick = (clientX: number, el: SVGSVGElement) => {
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    onSelect(best);
  };
  const dateIdx = points.length > 2 ? [0, points.length - 1] : points.map((_, i) => i);

  return (
    <div ref={ref}>
      <div className="mb-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" /> {valueLabel}
        </span>
        <span className="flex items-center gap-1.5">
          <svg width="16" height="2" aria-hidden>
            <line x1="0" x2="16" y1="1" y2="1" stroke="var(--muted)" strokeWidth="2" strokeDasharray="3 3" />
          </svg>
          {refLabel}
        </span>
      </div>
      {width > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={ariaLabel ?? `Total ${unit} per workout`}
          className="block touch-pan-y"
          onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
          onPointerMove={(e) => e.buttons && pick(e.clientX, e.currentTarget)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={left - 6} y={y(t) + 4} fontSize={11} fill="var(--muted)" textAnchor="end" className="tabular-nums">
                {fmt(t)}
              </text>
            </g>
          ))}
          {dateIdx.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 4}
              fontSize={11}
              fill="var(--muted)"
              textAnchor={points.length === 1 ? 'middle' : i === 0 ? 'start' : 'end'}
            >
              {format(parseISO(points[i].date), 'MMM d')}
            </text>
          ))}
          <line x1={x(selected)} x2={x(selected)} y1={top} y2={top + plotH} stroke="var(--muted)" strokeWidth={1} opacity={0.5} />
          <path d={line('target')} fill="none" stroke="var(--muted)" strokeWidth={2} strokeDasharray="4 4" />
          <path d={line('value')} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
          {points.map((p, i) => (
            <circle
              key={i}
              cx={x(i)}
              cy={y(p.value)}
              r={i === selected ? 5 : points.length > 20 ? 0 : 3}
              fill="var(--accent)"
              stroke="var(--bg)"
              strokeWidth={2}
            />
          ))}
        </svg>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Body weight
// ---------------------------------------------------------------------------

export function WeightChart({
  points,
  selected,
  onSelect,
}: {
  points: { date: string; kg: number; avg: number }[];
  selected: number;
  onSelect: (i: number) => void;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const H = 200;
  const top = 12;
  const bottom = 22;
  const left = 34;
  const right = 10;
  const all = points.flatMap((p) => [p.kg, p.avg]);
  const lo = Math.floor(Math.min(...all) - 0.5);
  const hi = Math.ceil(Math.max(...all) + 0.5);
  const plotW = Math.max(1, width - left - right);
  const plotH = H - top - bottom;
  // Position by date, so gaps between weigh-ins show as gaps.
  const t0 = Date.parse(points[0].date);
  const span = Math.max(1, Date.parse(points.at(-1)!.date) - t0);
  const x = (i: number) => (points.length === 1 ? left + plotW / 2 : left + ((Date.parse(points[i].date) - t0) / span) * plotW);
  const y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;
  const mid = Math.round(((lo + hi) / 2) * 10) / 10;
  const ticks = [lo, mid, hi];
  const avgLine = points.map((p, i) => `${i ? 'L' : 'M'}${x(i)},${y(p.avg)}`).join('');

  const pick = (clientX: number, el: SVGSVGElement) => {
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < points.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    onSelect(best);
  };

  return (
    <div ref={ref}>
      <div className="mb-2 flex gap-4 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-muted" /> Daily
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-accent" /> 7-day average
        </span>
      </div>
      {width > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label="Body weight over time"
          className="block touch-pan-y"
          onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
          onPointerMove={(e) => e.buttons && pick(e.clientX, e.currentTarget)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={left - 6} y={y(t) + 4} fontSize={11} fill="var(--muted)" textAnchor="end" className="tabular-nums">
                {t}
              </text>
            </g>
          ))}
          {(points.length > 1 ? [0, points.length - 1] : [0]).map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 4}
              fontSize={11}
              fill="var(--muted)"
              textAnchor={points.length === 1 ? 'middle' : i === 0 ? 'start' : 'end'}
            >
              {format(parseISO(points[i].date), 'MMM d')}
            </text>
          ))}
          <line x1={x(selected)} x2={x(selected)} y1={top} y2={top + plotH} stroke="var(--muted)" strokeWidth={1} opacity={0.5} />
          {points.map((p, i) => (
            <circle key={p.date} cx={x(i)} cy={y(p.kg)} r={i === selected ? 4.5 : 2.5} fill="var(--muted)" opacity={i === selected ? 1 : 0.7} />
          ))}
          <path d={avgLine} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
          <circle cx={x(selected)} cy={y(points[selected].avg)} r={4} fill="var(--accent)" stroke="var(--bg)" strokeWidth={2} />
        </svg>
      )}
    </div>
  );
}
