import { TrendingUp } from 'lucide-react';

/** Reminder that a workout has had the same targets for a while. Shows nothing without a text. */
export function IncreaseHint({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p className="flex items-start gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/10 px-4 py-3 text-sm">
      <TrendingUp size={18} className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}
