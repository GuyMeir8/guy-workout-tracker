import { useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { SCHEMA_VERSION } from "../db/db";
import { downloadBackup, exportBackup, importBackup } from "../db/edit";
import {
  BackupError,
  describeBackup,
  parseBackup,
  type Backup,
} from "../domain/backup";
import { Sheet } from "./Sheet";

/** Settings card: save a backup file, or restore one. */
export function BackupCard() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Backup | null>(null);
  const [message, setMessage] = useState<{
    text: string;
    bad?: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setMessage(null);
    downloadBackup(await exportBackup());
    setMessage({ text: "Backup saved to your Downloads folder." });
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    try {
      setPending(parseBackup(await file.text(), SCHEMA_VERSION));
    } catch (err) {
      setMessage({
        text:
          err instanceof BackupError
            ? err.message
            : "Could not read that file.",
        bad: true,
      });
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const restore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await importBackup(pending);
      setMessage({ text: "Backup restored." });
      setPending(null);
    } catch (err) {
      console.error(err);
      setMessage({ text: "Restoring failed. Nothing was changed.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  const exported = pending?.exportedAt ? parseISO(pending.exportedAt) : null;

  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={save}
          className="h-12 rounded-2xl bg-surface font-medium active:bg-surface-2"
        >
          Save backup file
        </button>
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="h-12 rounded-2xl bg-surface font-medium active:bg-surface-2"
        >
          Restore from file
        </button>
      </div>
      <input
        autoComplete="off"
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
      {message && (
        <p
          className={`mt-2 text-sm ${message.bad ? "text-red-400" : "text-accent"}`}
        >
          {message.text}
        </p>
      )}
      <p className="mt-2 text-xs text-muted">
        A file copy of everything, for safekeeping. Signing in with Google
        already backs up automatically.
      </p>

      <Sheet
        open={!!pending}
        title="Restore this backup?"
        onClose={() => !busy && setPending(null)}
      >
        {pending && (
          <>
            <p>
              {exported && !Number.isNaN(exported.getTime())
                ? `Saved ${format(exported, "d MMM yyyy, HH:mm")}. `
                : ""}
              Contains {describeBackup(pending)}.
            </p>
            <p className="mt-2 text-sm text-muted">
              Items from the backup are added, replacing the same items on this
              phone. Nothing else is deleted.
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setPending(null)}
                className="h-12 rounded-xl bg-surface-2 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={restore}
                className="h-12 rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-60"
              >
                {busy ? "Restoring…" : "Restore"}
              </button>
            </div>
          </>
        )}
      </Sheet>
    </div>
  );
}
