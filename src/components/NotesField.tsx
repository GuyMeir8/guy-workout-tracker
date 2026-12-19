import { useEffect, useRef, useState } from "react";

interface NotesFieldProps {
  value: string;
  onSave: (value: string) => void;
  placeholder: string;
  label: string;
}

/**
 * Text area that keeps typing local and saves shortly after you stop
 * (and when you leave the field), so the cursor never jumps.
 */
export function NotesField({
  value,
  onSave,
  placeholder,
  label,
}: NotesFieldProps) {
  const [text, setText] = useState(value);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(value);

  // Pick up changes made elsewhere while not editing.
  useEffect(() => {
    if (document.activeElement?.getAttribute("aria-label") !== label)
      setText(value);
  }, [value, label]);

  const save = (v: string) => {
    window.clearTimeout(timer.current);
    if (v !== latest.current) {
      latest.current = v;
      onSave(v);
    }
  };

  // Save anything still pending if the field goes away mid-typing.
  const pending = useRef(text);
  pending.current = text;
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => () => saveRef.current(pending.current), []);

  return (
    <textarea
      autoComplete="off"
      aria-label={label}
      value={text}
      placeholder={placeholder}
      rows={2}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => save(v), 500);
      }}
      onBlur={() => save(text)}
      className="w-full resize-none rounded-2xl border border-edge bg-surface-2 px-4 py-3 text-base placeholder:text-muted focus:border-accent focus:outline-none"
    />
  );
}
