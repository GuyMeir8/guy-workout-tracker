import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import type { TrendLine } from '../domain/trends';
import { useWidth } from './charts';

/** Colours in --series-1…8, checked together for colour-blind separation; more lines go in another graph. */
export const MAX_LINES = 8;
const colour = (i: number) => `var(--series-${i + 1})`;

/** Several exercises on one graph, one step per workout. The list below names the lines and gives the numbers. */
export function TrendChart({ dates, lines, unit }: { dates: string[]; lines: TrendLine[]; unit: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const sel = picked ?? dates.length - 1;
  const H = 160;
  const top = 10;
  const bottom = 20;
  const left = 28;
  const right = 10;
  const all = lines.flatMap((l) => l.values.filter((v): v is number => v !== null));
  const lo = Math.max(0, Math.min(...all) - 1);
  // An even span, so the middle line is a whole number.
  const hi = lo + Math.ceil((Math.max(...all) + 1 - lo) / 2) * 2;
  const plotW = Math.max(1, width - left - right);
  const plotH = H - top - bottom;
  const x = (i: number) => left + (dates.length === 1 ? plotW / 2 : (i / (dates.length - 1)) * plotW);
  const y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH;

  const pick = (clientX: number, el: SVGSVGElement) => {
    const px = clientX - el.getBoundingClientRect().left;
    let best = 0;
    for (let i = 1; i < dates.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setPicked(best);
  };

  const drawn = lines.map((l, i) => ({
    ...l,
    colour: colour(i),
    points: l.values.flatMap((v, at) => (v === null ? [] : [{ at, v }])),
  }));
  // The chosen line goes on top, so it isn't hidden by one with the same numbers.
  const ordered = [...drawn].sort((a, b) => Number(a.key === focus) - Number(b.key === focus));

  return (
    <div ref={ref}>
      {width > 0 && (
        <svg
          width={width}
          height={H}
          role="img"
          aria-label={`Total ${unit} per workout for each exercise`}
          className="block touch-pan-y"
          onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
          onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons) && pick(e.clientX, e.currentTarget)}
        >
          {[lo, (lo + hi) / 2, hi].map((t) => (
            <g key={t}>
              <line x1={left} x2={width - right} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={left - 6} y={y(t) + 4} fontSize={11} fill="var(--muted)" textAnchor="end" className="tabular-nums">
                {t}
              </text>
            </g>
          ))}
          {[...new Set([0, dates.length - 1])].map((i) => (
            <text
              key={i}
              x={x(i)}
              y={H - 4}
              fontSize={11}
              fill="var(--muted)"
              textAnchor={dates.length === 1 ? 'middle' : i === 0 ? 'start' : 'end'}
            >
              {format(parseISO(dates[i]), 'MMM d')}
            </text>
          ))}
          <line x1={x(sel)} x2={x(sel)} y1={top} y2={top + plotH} stroke="var(--muted)" strokeWidth={1} opacity={0.5} />
          {ordered.map((l) => (
            <g key={l.key} opacity={focus && focus !== l.key ? 0.2 : 1}>
              <path
                d={l.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.at)},${y(p.v)}`).join('')}
                fill="none"
                stroke={l.colour}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {l.points.map((p) => (
                <circle
                  key={p.at}
                  cx={x(p.at)}
                  cy={y(p.v)}
                  r={p.at === sel ? 5 : 4}
                  fill={l.colour}
                  stroke="var(--surface)"
                  strokeWidth={2}
                />
              ))}
            </g>
          ))}
        </svg>
      )}
      <p className="mt-2 text-xs text-muted">
        {sel === dates.length - 1 ? 'This workout' : format(parseISO(dates[sel]), 'EEE, MMM d')}, total {unit}
      </p>
      <ul className="mt-1">
        {drawn.map((l) => (
          <li key={l.key}>
            <button
              type="button"
              aria-pressed={focus === l.key}
              onClick={() => setFocus((f) => (f === l.key ? null : l.key))}
              className={`flex min-h-9 w-full items-center gap-2 rounded-lg px-1 text-left text-sm ${
                focus && focus !== l.key ? 'opacity-50' : ''
              }`}
            >
              <span className="h-0.5 w-4 shrink-0 rounded" style={{ background: l.colour }} />
              <span className="min-w-0 flex-1 truncate">{l.name}</span>
              <span className="font-semibold tabular-nums">{l.values[sel] ?? '–'}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
