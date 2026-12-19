import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { BackIcon, ChevronIcon } from "./icons";

/** Goes back in the app's history, or to `fallback` if this page was opened directly. */
export function useGoBack(fallback = "/") {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  };
}

/** Sticky header for full-screen pages: back button, title, optional action. */
export function PageHeader({
  title,
  fallback,
  action,
}: {
  title: string;
  fallback?: string;
  action?: ReactNode;
}) {
  const back = useGoBack(fallback);
  return (
    <header
      className="sticky top-0 z-10 -mx-5 flex items-center gap-2 border-b border-line bg-bg/90 px-2 pb-2 backdrop-blur-md"
      style={{ paddingTop: "calc(env(safe-area-inset-top) + 0.5rem)" }}
    >
      <button
        type="button"
        aria-label="Back"
        onClick={back}
        className="grid h-11 w-11 place-items-center rounded-xl text-muted active:bg-surface"
      >
        <BackIcon />
      </button>
      <h1 className="min-w-0 flex-1 truncate font-semibold">{title}</h1>
      {action}
    </header>
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mt-8 mb-3 flex items-center justify-between">
      <h2 className="text-xs font-semibold tracking-widest text-muted uppercase">
        {children}
      </h2>
      {action}
    </div>
  );
}

/**
 * One-line text input that keeps typing local and saves when you leave the
 * field or press Enter. Empty input is refused when `required`.
 */
export function TextInput({
  value,
  onSave,
  label,
  placeholder,
  required,
  maxLength,
  className = "",
}: {
  value: string;
  onSave: (v: string) => void;
  label: string;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
  className?: string;
}) {
  const [text, setText] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setText(value);
  }, [value]);

  const commit = () => {
    const v = text.trim();
    if (required && !v) return setText(value);
    if (v !== value) onSave(v);
  };

  return (
    <input
      autoComplete="off"
      aria-label={label}
      value={text}
      placeholder={placeholder}
      maxLength={maxLength}
      onChange={(e) => setText(e.target.value)}
      onFocus={() => (focused.current = true)}
      onBlur={() => {
        focused.current = false;
        commit();
      }}
      onKeyDown={(e) =>
        e.key === "Enter" && (e.target as HTMLInputElement).blur()
      }
      className={`h-12 ${/(^|\s)w-/.test(className) ? "" : "w-full"} min-w-0 rounded-xl border border-edge bg-surface-2 px-3 text-base placeholder:text-muted focus:border-accent focus:outline-none ${className}`}
    />
  );
}

/** On/off switch row. */
export function SwitchRow({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-2 text-left"
    >
      <span>
        <span className="block">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${checked ? "bg-accent" : "bg-line"}`}
      >
        <span
          className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${checked ? "translate-x-5" : ""}`}
        />
      </span>
    </button>
  );
}

/** Two or more options side by side. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-surface p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`h-11 rounded-xl text-sm font-medium transition-colors ${
            value === o.value ? "bg-surface-2 text-fg" : "text-muted"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Tappable list row with a chevron. */
export function LinkRow({
  onClick,
  children,
  detail,
}: {
  onClick: () => void;
  children: ReactNode;
  detail?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface px-4 py-2 text-left active:bg-surface-2"
    >
      <span className="min-w-0 flex-1">{children}</span>
      {detail && <span className="shrink-0 text-sm text-muted">{detail}</span>}
      <ChevronIcon
        width={18}
        height={18}
        className="shrink-0 -rotate-90 text-muted"
      />
    </button>
  );
}

/** Small up/down buttons for reordering. */
export function MoveButtons({
  onUp,
  onDown,
  label,
}: {
  onUp?: () => void;
  onDown?: () => void;
  label: string;
}) {
  const cls =
    "grid h-10 w-9 place-items-center rounded-lg text-muted active:bg-line disabled:opacity-25";
  return (
    <span className="flex shrink-0">
      <button
        type="button"
        aria-label={`Move ${label} up`}
        disabled={!onUp}
        onClick={onUp}
        className={cls}
      >
        <ChevronIcon width={18} height={18} className="rotate-180" />
      </button>
      <button
        type="button"
        aria-label={`Move ${label} down`}
        disabled={!onDown}
        onClick={onDown}
        className={cls}
      >
        <ChevronIcon width={18} height={18} />
      </button>
    </span>
  );
}
