import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { GripVertical } from 'lucide-react';
import { dropIndex, shiftFor } from '../domain/reorder';

interface Drag {
  from: number;
  to: number;
  dy: number;
}

/**
 * A list you reorder by dragging an item's grip handle (touch or mouse).
 * The other items slide aside while dragging; arrow keys on a focused
 * handle move it one place too.
 */
export function SortableList<T>({
  items,
  getKey,
  getLabel,
  onMove,
  renderItem,
  className = '',
  itemClassName = '',
}: {
  items: readonly T[];
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  onMove: (from: number, to: number) => void;
  /** Renders an item; put `handle` where the grip should go. */
  renderItem: (item: T, handle: ReactNode, index: number) => ReactNode;
  className?: string;
  itemClassName?: string;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // Right after a drop, items jump to their new places without animating.
  const [settling, setSettling] = useState(false);
  const g = useRef<{
    from: number;
    to: number;
    startY: number;
    startScroll: number;
    clientY: number;
    middles: number[];
    slot: number;
    raf: number;
  } | null>(null);

  useEffect(() => {
    if (!settling) return;
    const id = requestAnimationFrame(() => setSettling(false));
    return () => cancelAnimationFrame(id);
  }, [settling]);

  const update = () => {
    const s = g.current;
    if (!s) return;
    const dy = s.clientY + window.scrollY - (s.startY + s.startScroll);
    const to = dropIndex(s.middles, s.from, s.middles[s.from] + dy);
    if (to !== s.to) navigator.vibrate?.(5);
    s.to = to;
    setDrag({ from: s.from, to, dy });
  };

  // While dragging near the top or bottom of the screen, scroll the page.
  const autoScroll = () => {
    const s = g.current;
    if (!s) return;
    const edge = 90;
    const bottom = window.innerHeight - 110; // above the save bar
    const speed = s.clientY < edge ? -(edge - s.clientY) / 6 : s.clientY > bottom ? (s.clientY - bottom) / 6 : 0;
    if (speed) {
      window.scrollBy(0, Math.max(-14, Math.min(14, speed)));
      update();
    }
    s.raf = requestAnimationFrame(autoScroll);
  };

  const start = (i: number, e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0 || !listRef.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const lis = [...listRef.current.children] as HTMLElement[];
    const rects = lis.map((li) => li.getBoundingClientRect());
    const gap = rects.length > 1 ? rects[1].top - rects[0].bottom : 8;
    g.current = {
      from: i,
      to: i,
      startY: e.clientY,
      startScroll: window.scrollY,
      clientY: e.clientY,
      middles: rects.map((r) => r.top + window.scrollY + r.height / 2),
      slot: rects[i].height + gap,
      raf: 0,
    };
    g.current.raf = requestAnimationFrame(autoScroll);
    navigator.vibrate?.(10);
    setDrag({ from: i, to: i, dy: 0 });
  };

  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (!g.current) return;
    g.current.clientY = e.clientY;
    update();
  };

  const end = () => {
    const s = g.current;
    if (!s) return;
    cancelAnimationFrame(s.raf);
    g.current = null;
    setSettling(true);
    setDrag(null);
    if (s.to !== s.from) onMove(s.from, s.to);
  };

  const onKey = (i: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
    if (to === null || to < 0 || to >= items.length) return;
    e.preventDefault();
    onMove(i, to);
  };

  const slot = g.current?.slot ?? 0;

  return (
    <ul ref={listRef} className={className}>
      {items.map((item, i) => {
        const dragging = drag?.from === i;
        const y = drag ? (dragging ? drag.dy : shiftFor(i, drag.from, drag.to) * slot) : 0;
        const handle = (
          <button
            type="button"
            aria-label={`Drag to reorder ${getLabel(item)}`}
            onPointerDown={(e) => start(i, e)}
            onPointerMove={move}
            onPointerUp={end}
            onPointerCancel={end}
            onKeyDown={(e) => onKey(i, e)}
            className={`grid h-11 w-9 shrink-0 place-items-center rounded-lg text-muted select-none active:bg-line ${
              dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{ touchAction: 'none' }}
          >
            <GripVertical size={20} strokeWidth={1.75} aria-hidden="true" />
          </button>
        );
        return (
          <li
            key={getKey(item)}
            className={`${itemClassName} relative ${dragging ? 'z-10 shadow-[0_10px_30px_rgb(0_0_0/0.45)] !border-accent' : ''}`}
            style={{
              transform: y ? `translateY(${y}px)${dragging ? ' scale(1.02)' : ''}` : undefined,
              transition: dragging || settling || !drag ? 'none' : 'transform 160ms ease',
            }}
          >
            {renderItem(item, handle, i)}
          </li>
        );
      })}
    </ul>
  );
}
