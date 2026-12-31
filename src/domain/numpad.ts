/** Keys of the in-app number pad. */
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'back';

export interface PadOptions {
  /** Allow one decimal point. */
  decimal?: boolean;
  /** Most digits before the point. */
  maxDigits?: number;
  /** Most digits after the point. */
  maxDecimals?: number;
  /** Keep a zero in front, e.g. "04" seconds. */
  leadingZero?: boolean;
}

/**
 * The text after pressing `key`. When `fresh` (the box was just opened), the
 * first digit replaces the old value and backspace clears it, like typing
 * over selected text.
 */
export function applyPadKey(value: string, key: PadKey, fresh: boolean, opts: PadOptions = {}): string {
  const { decimal = false, maxDigits = 4, maxDecimals = 2, leadingZero = false } = opts;
  if (key === 'back') return fresh ? '' : value.slice(0, -1);
  const base = fresh ? '' : value;
  if (key === '.') {
    if (!decimal || base.includes('.')) return value;
    return (base || '0') + '.';
  }
  const [int, frac] = base.split('.');
  if (frac !== undefined) return frac.length >= maxDecimals ? value : base + key;
  if (int === '0' && !leadingZero) return key;
  return int.length >= maxDigits ? value : base + key;
}

/**
 * True if `key` is at least the `digits`-th digit typed in the box, so the pad
 * can move on by itself. A leading zero counts: "05" is two digits.
 */
export function fillsBox(value: string, key: PadKey, fresh: boolean, digits: number): boolean {
  return key !== 'back' && key !== '.' && (fresh ? 0 : value.length) + 1 >= digits;
}

/** Maps a physical keyboard key to a pad key (or null). */
export function padKeyFromKeyboard(key: string): PadKey | null {
  if (/^[0-9]$/.test(key)) return key as PadKey;
  if (key === '.' || key === ',') return '.';
  if (key === 'Backspace') return 'back';
  return null;
}
