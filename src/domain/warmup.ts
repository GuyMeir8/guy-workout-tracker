/**
 * Warm-up amounts. Stored as readable text in `WarmupItem.detail`
 * ("10 reps", "30 s", "10 reps / side"), edited as a number plus a unit.
 */

export type WarmupUnit = 'reps' | 'sec';

export interface WarmupAmount {
  value: number | null;
  unit: WarmupUnit;
  perSide: boolean;
}

export const DEFAULT_WARMUP_AMOUNT: WarmupAmount = { value: 10, unit: 'reps', perSide: false };
export const DEFAULT_STRETCH_AMOUNT: WarmupAmount = { value: 30, unit: 'sec', perSide: true };

/** Reads stored text. Plain numbers ("15") count as reps; "30 s" / "30 sec" as seconds. */
export function parseWarmupAmount(detail: string | undefined): WarmupAmount {
  const text = (detail ?? '').trim().toLowerCase();
  const perSide = /\/\s*side|per side/.test(text);
  const m = text.match(/(\d+)\s*(s\b|sec|second|min|m\b)?/);
  if (!m) return { value: null, unit: 'reps', perSide };
  let value = Number(m[1]);
  let unit: WarmupUnit = 'reps';
  if (m[2]?.startsWith('min') || m[2] === 'm') {
    value *= 60;
    unit = 'sec';
  } else if (m[2]) unit = 'sec';
  return { value, unit, perSide };
}

export function formatWarmupAmount(a: WarmupAmount): string {
  if (a.value == null) return '';
  const body = a.unit === 'sec' ? `${a.value} s` : `${a.value} rep${a.value === 1 ? '' : 's'}`;
  return a.perSide ? `${body} / side` : body;
}

/** Get-ready time before the first side, and the time to change sides. */
export const WARMUP_READY_SEC = 3;
export const WARMUP_SWITCH_SEC = 5;

export interface WarmupPhase {
  kind: 'ready' | 'hold' | 'switch' | 'done';
  /** Per side only: the side being held (or coming up next). */
  side: 'left' | 'right' | null;
  /** When the phase ends (ms since epoch). */
  endsAt: number;
  /** Length of the phase in seconds. */
  total: number;
}

/** Every step of a timed warm-up item, in order: get ready → hold, or left → switch → right. */
export function warmupPhases(startAt: number, sec: number, perSide: boolean): WarmupPhase[] {
  const steps: Omit<WarmupPhase, 'endsAt'>[] = perSide
    ? [
        { kind: 'ready', side: 'left', total: WARMUP_READY_SEC },
        { kind: 'hold', side: 'left', total: sec },
        { kind: 'switch', side: 'right', total: WARMUP_SWITCH_SEC },
        { kind: 'hold', side: 'right', total: sec },
      ]
    : [
        { kind: 'ready', side: null, total: WARMUP_READY_SEC },
        { kind: 'hold', side: null, total: sec },
      ];
  let at = startAt;
  return steps.map((s) => ({ ...s, endsAt: (at += s.total * 1000) }));
}

/** The step running at `now`; `done` once the last one is over. */
export function warmupPhaseAt(phases: WarmupPhase[], now: number): WarmupPhase {
  return (
    phases.find((p) => now < p.endsAt) ?? { kind: 'done', side: null, endsAt: phases[phases.length - 1].endsAt, total: 0 }
  );
}
