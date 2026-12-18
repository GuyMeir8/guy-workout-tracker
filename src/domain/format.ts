import type { ExerciseKind } from './types';

/**
 * Human-readable target: "3 × 5", "5 · 5 · 6", "3 × 20 s", "3 × 5 / side".
 */
export function formatTarget(target: readonly number[], kind: ExerciseKind, unilateral: boolean): string {
  if (target.length === 0) return '—';
  const unit = kind === 'hold' ? ' s' : '';
  const allEqual = target.every((v) => v === target[0]);
  const body = allEqual ? `${target.length} × ${target[0]}` : target.join(' · ');
  return `${body}${unit}${unilateral ? ' / side' : ''}`;
}
