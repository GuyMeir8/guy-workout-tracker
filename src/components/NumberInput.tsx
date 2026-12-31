import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Delete } from 'lucide-react';
import { applyPadKey, fillsBox, padKeyFromKeyboard, type PadKey, type PadOptions } from '../domain/numpad';

/*
 * Number boxes with the app's own number pad instead of the phone keyboard
 * (the phone keyboard brings Chrome's autofill bar with it). One box is
 * active at a time; the pad docks at the bottom of the screen and the page
 * (or an open sheet) moves up by the pad's height via --pad-h.
 */

let active: string | null = null;
/** Whether a pad was already open when the current one appeared (Next): then it doesn't slide in again. */
let padWasOpen = false;
const listeners = new Set<() => void>();
function setActive(id: string | null) {
  if (active === id) return;
  padWasOpen = active !== null;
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

const ADVANCE_PAUSE_MS = 1000;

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
  /** Moves on to `next` by itself once this many digits are typed; without `next` the pad closes. */
  advanceAfter?: number;
  /** Moves on to `next` after a short pause in typing, for numbers of any length (6, 10, 6.5). */
  advanceOnPause?: boolean;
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
  advanceAfter,
  advanceOnPause,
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
  const latest = useRef({ value, onChange, onCommit, onDone, next, advanceAfter, advanceOnPause, pad, fresh });
  latest.current = { value, onChange, onCommit, onDone, next, advanceAfter, advanceOnPause, pad, fresh };

  const pause = useRef<number | undefined>(undefined);
  // Leaving the box any other way cancels the jump.
  useEffect(() => () => window.clearTimeout(pause.current), [isActive]);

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
    if (!isActive && wasActive.current) {
      // Drop browser focus too, or the box keeps its highlighted outline.
      ref.current?.blur();
      latest.current.onCommit?.();
    }
    wasActive.current = isActive;
  }, [isActive]);

  const press = (key: PadKey) => {
    const l = latest.current;
    navigator.vibrate?.(8);
    window.clearTimeout(pause.current);
    const advance = !!l.advanceAfter && fillsBox(l.value, key, l.fresh, l.advanceAfter);
    const v = applyPadKey(l.value, key, l.fresh, l.pad);
    // Update the copy now too, so fast typing (before the next render) builds on it.
    l.value = v;
    l.fresh = false;
    l.onChange(v);
    setFresh(false);
    if (advance) setActive(l.next ?? null);
    else if (l.advanceOnPause && l.next && /\d$/.test(v) && key !== 'back')
      pause.current = window.setTimeout(() => {
        if (getActive() === id) setActive(latest.current.next ?? null);
      }, ADVANCE_PAUSE_MS);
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
        // Tapping the open box again keeps its number, to add digits (e.g. 10 → 105 minutes).
        onClick={() => {
          window.clearTimeout(pause.current);
          if (isActive) setFresh(false);
          else setActive(id);
        }}
        className={`flex items-center overflow-hidden tabular-nums ${isActive ? '!border-accent' : ''} ${className}`}
      >
        <span className={`whitespace-nowrap ${value ? '' : 'text-muted'} ${isActive && fresh && value ? 'rounded bg-accent/30' : ''}`}>
          {value || (isActive ? '' : placeholder)}
        </span>
        {isActive && <span className="ml-px inline-block h-[1.1em] w-0.5 animate-pulse bg-accent" />}
      </button>
      {isActive && <NumberPad label={label} decimal={!!pad.decimal} actionLabel={next ? 'Next' : 'Done'} onKey={press} onAction={action} />}
    </>
  );
}

function NumberPad({
  label,
  decimal,
  actionLabel,
  onKey,
  onAction,
}: {
  label: string;
  decimal: boolean;
  actionLabel: string;
  onKey: (k: PadKey) => void;
  onAction: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [slideIn] = useState(() => !padWasOpen);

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
  // On click, not on touch-down: closing moves the page/sheet back down, and doing
  // that mid-tap made the tap miss its button (e.g. Save in the weight sheet).
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t || ref.current?.contains(t) || t.closest('[data-number-input]')) return;
      setActive(null);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  const key = 'pad-key h-[3.25rem] rounded-[10px] text-[1.625rem] leading-none text-fg tabular-nums';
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
      className={`fixed inset-x-0 bottom-0 z-50 shadow-[0_-8px_24px_rgb(0_0_0/0.25)] ${slideIn ? 'animate-sheet-in' : ''}`}
      style={{ background: 'var(--pad-bg)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 0.375rem)' }}
      onPointerDown={(e) => e.preventDefault()}
    >
      <div className="mx-auto max-w-md">
        {/* Toolbar, like the bar above a phone keyboard. */}
        <div className="flex h-11 items-center justify-between pl-4 pr-1.5">
          <span className="truncate text-sm text-muted">{label}</span>
          <button
            type="button"
            onClick={onAction}
            className="flex h-9 items-center gap-0.5 rounded-full px-3 text-[0.9375rem] font-semibold text-accent select-none active:bg-accent-soft"
          >
            {actionLabel}
            {actionLabel === 'Next' && <ChevronRight size={18} strokeWidth={2.5} />}
          </button>
        </div>
        <div className="grid grid-cols-3 gap-1.5 px-1.5">
          {(['1', '2', '3', '4', '5', '6', '7', '8', '9'] as PadKey[]).map(digit)}
          {decimal ? (
            <button type="button" aria-label="Decimal point" onClick={() => onKey('.')} className={`${key} pad-fn`}>
              .
            </button>
          ) : (
            <span />
          )}
          {digit('0')}
          <button type="button" aria-label="Delete" onClick={() => onKey('back')} className={`${key} pad-fn grid place-items-center`}>
            <Delete size={24} strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
