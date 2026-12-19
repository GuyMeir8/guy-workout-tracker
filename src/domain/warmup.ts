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
