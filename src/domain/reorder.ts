/**
 * Where a dragged list item lands: the number of other items whose middle is
 * above the dragged item's middle.
 * @param middles the middle (y) of every item before dragging began
 */
export function dropIndex(middles: readonly number[], from: number, draggedMiddle: number): number {
  let to = 0;
  middles.forEach((m, i) => {
    if (i !== from && m < draggedMiddle) to++;
  });
  return to;
}

/** How far item `i` moves aside while item `from` is dragged to `to` (in units of the dragged item's slot). */
export function shiftFor(i: number, from: number, to: number): -1 | 0 | 1 {
  if (i === from) return 0;
  if (from < to && i > from && i <= to) return -1;
  if (to < from && i >= to && i < from) return 1;
  return 0;
}
