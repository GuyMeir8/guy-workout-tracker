import { useState } from 'react';
import { PROGRESS_RANGES, type ProgressRange } from '../domain/progress';

const KEY = 'guy.progress.range';

/** The Progress tab's chosen period, remembered on this device (shared with the exercise pages). */
export function useProgressRange(): [ProgressRange, (r: ProgressRange) => void] {
  const [range, setRange] = useState<ProgressRange>(() => {
    const saved = localStorage.getItem(KEY) as ProgressRange | null;
    return saved && PROGRESS_RANGES.includes(saved) ? saved : '3M';
  });
  return [
    range,
    (r) => {
      localStorage.setItem(KEY, r);
      setRange(r);
    },
  ];
}
