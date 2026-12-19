import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Delete } from 'lucide-react';
import { applyPadKey, padKeyFromKeyboard, type PadKey, type PadOptions } from '../domain/numpad';

/*
 * Number boxes with the app's own number pad instead of the phone keyboard
 * (the phone keyboard brings Chrome's autofill bar with it). One box is
 * active at a time; the pad docks at the bottom of the screen and the page
 * (or an open sheet) moves up by the pad's height via --pad-h.
 */

let active: string | null = null;
const listeners = new Set<() => void>();
function setActive(id: string | null) {
  if (active === id) return;
  active = id;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const getActive = () => active;

/** Closes the number pad (e.g. before saving). */
export const closeNumberPad = () => setActive(null);

export interface NumberInputProps extends PadOptions {
  value: string;
  onChange: (v: string) => void;
  /** Accessible name, e.g. "Minutes". */
  label: string;
  placeholder?: string;
  /** Opens the pad on this box when the page appears. */
  autoFocus?: boolean;
  /** Id (from `inputId`) of the box the pad's Next key moves to; without it the key says Done. */
  next?: string;
  /** Stable id other boxes can point `next` at. */
  inputId?: string;
  /** Called when the pad closes or moves on from this box. */
  onCommit?: () => void;
  /** Called by Done (the last box), after closing. */
  onDone?: () => void;
  className?: string;
}

export function NumberInput({
  value,
  onChange,
  label,
  placeholder = '0',
  autoFocus,
  next,
  inputId,
  onCommit,
  onDone,
  className = '',
  ...pad
}: NumberInputProps) {
  const autoId = useId();
  const id = inputId ?? autoId;
  const isActive = useSyncExternalStore(subscribe, getActive) === id;
  const [fresh, setFresh] = useState(false);
  const wasActive = useRef(false);
  const ref = useRef<HTMLButtonElement>(null);

  // Latest props for the key handlers.
  const latest = useRef({ value, onChange, onCommit, onDone, next, pad, fresh });
  latest.current = { value, onChange, onCommit, onDone, next, pad, fresh };

  useEffect(() => {
    if (autoFocus) setActive(id);
    return () => {
      if (getActive() === id) setActive(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isActive && !wasActive.current) {
      setFresh(true);
      // Keep the box visible above the pad.
      setTimeout(() => ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 50);
    }
    if (!isActive && wasActive.current) latest.current.onCommit?.();
    wasActive.current = isActive;
  }, [isActive]);

  const press = (key: PadKey) => {
    const l = latest.current;
    const v = applyPadKey(l.value, key, l.fresh, l.pad);
    // Update the copy now too, so fast typing (before the next render) builds on it.
    l.value = v;
    l.fresh = false;
    l.onChange(v);
    setFresh(false);
  };
  const action = () => {
    const l = latest.current;
    if (l.next) setActive(l.next);
    else {
      setActive(null);
      l.onDone?.();
    }
  };

  // A computer keyboard works too (the app is also used on a desktop).
  useEffect(() => {
    if (!isActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = padKeyFromKeyboard(e.key);
      if (k) {
        e.preventDefault();
        press(k);
      } else if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        action();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setActive(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  return (
    <>
      <button
        ref={ref}
        type="button"
        role="textbox"
        aria-label={label}
        data-number-input=""
        onClick={() => setActive(id)}
        className={`flex items-center overflow-hidden tabular-nums ${isActive ? '!border-accent' : ''} ${className}`}
      >
        <span className={`whitespace-nowrap ${value ? '' : 'text-muted'} ${isActive && fresh && value ? 'rounded bg-accent/30' : ''}`}>
          {value || (isActive ? '' : placeholder)}
        </span>
        {isActive && <span className="ml-px inline-block h-[1.1em] w-0.5 animate-pulse bg-accent" />}
      </button>
      {isActive && <NumberPad decimal={!!pad.decimal} actionLabel={next ? 'Next' : 'Done'} onKey={press} onAction={action} />}
    </>
  );
}

function NumberPad({
  decimal,
  actionLabel,
  onKey,
  onAction,
}: {
  decimal: boolean;
  actionLabel: string;
  onKey: (k: PadKey) => void;
  onAction: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Lift the page and any open sheet by the pad's height.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => root.style.setProperty('--pad-h', `${el.offsetHeight}px`);
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.setProperty('--pad-h', '0px');
    };
  }, []);

  // Tapping anywhere else closes the pad (tapping another number box switches to it).
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || ref.current?.contains(t) || t.closest('[data-number-input]')) return;
      setActive(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, []);

  const key = 'h-14 rounded-2xl bg-surface-2 text-2xl font-medium tabular-nums active:bg-line select-none';
  const digit = (d: PadKey) => (
    <button key={d} type="button" onClick={() => onKey(d)} className={key}>
      {d}
    </button>
  );

  return createPortal(
    <div
      ref={ref}
      role="group"
      aria-label="Number pad"
      className="animate-sheet-in fixed inset-x-0 bottom-0 z-50 border-t border-edge bg-surface"
      style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.5rem)' }}
      onPointerDown={(e) => e.preventDefault()}
    >
      <div className="mx-auto grid max-w-md grid-cols-4 gap-2 px-3 pt-2">
        {(['1', '2', '3'] as PadKey[]).map(digit)}
        <button type="button" aria-label="Delete" onClick={() => onKey('back')} className={`${key} grid place-items-center text-muted`}>
          <Delete size={26} />
        </button>
        {(['4', '5', '6'] as PadKey[]).map(digit)}
        <button
          type="button"
          onClick={onAction}
          className="row-span-3 rounded-2xl bg-accent text-lg font-semibold text-accent-fg select-none active:opacity-90"
        >
          {actionLabel}
        </button>
        {(['7', '8', '9'] as PadKey[]).map(digit)}
        {decimal ? (
          <button type="button" aria-label="Decimal point" onClick={() => onKey('.')} className={key}>
            .
          </button>
        ) : (
          <span />
        )}
        {digit('0')}
        <span />
      </div>
    </div>,
    document.body,
  );
}
