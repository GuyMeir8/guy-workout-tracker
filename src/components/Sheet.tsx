import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface SheetProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Bottom sheet: slides up from the bottom, closes on backdrop tap or Escape. */
export function Sheet({ open, title, onClose, children }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  // Portal to <body> so an animated (transformed) parent can't trap the fixed overlay.
  return createPortal(
    <div
      className="fixed inset-0 z-30 flex items-end justify-center"
      style={{ paddingBottom: 'var(--pad-h, 0px)' }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close"
        className="animate-fade-in absolute inset-0 cursor-default bg-black/60"
        onClick={onClose}
      />
      <div
        className="animate-sheet-in relative w-full max-w-md rounded-t-3xl border-x-0 border-b-0 bg-surface px-5 pt-3"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.25rem)' }}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <h2 className="mb-3 text-sm font-medium text-muted">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}
