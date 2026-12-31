import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { deleteSessionRun, saveSessionRun, sessionRunId } from '../db/sessions';
import { formatPace, paceSecPerKm } from '../domain/activities';
import { DEFAULT_RUN_KM } from '../domain/running';
import type { Session } from '../domain/types';
import { NumberInput } from './NumberInput';
import { ActivityIcon } from './activityIcons';
import { CheckIcon } from './icons';

const inputClass =
  'h-12 w-full min-w-0 rounded-xl border border-edge bg-surface-2 px-3 text-base placeholder:text-muted focus:border-accent focus:outline-none';

const parseNum = (s: string) => Number(s.replace(',', '.'));

/**
 * Superset training: the run at the start of a workout. Saved as a normal
 * running activity (so it shows in Progress → Running) as soon as you type.
 */
export function RunCard({ session }: { session: Session }) {
  const id = sessionRunId(session.id);
  // `null` once loaded with nothing saved; `undefined` while loading.
  const run = useLiveQuery(async () => {
    const a = await db.activities.get(id);
    return a && !a.deletedAt ? a : null;
  }, [id]);
  const [form, setForm] = useState<{ km: string; min: string; sec: string } | null>(null);
  const latest = useRef(form);
  latest.current = form;

  // Fill the boxes from what's saved, once it has loaded.
  useEffect(() => {
    if (run === undefined || form !== null) return;
    const km = run && typeof run.data.distanceKm === 'number' ? String(run.data.distanceKm) : !run && session.status === 'in_progress' ? String(DEFAULT_RUN_KM) : '';
    const d = run?.durationSec ?? 0;
    setForm({ km, min: d ? String(Math.floor(d / 60)) : '', sec: d ? String(d % 60).padStart(2, '0') : '' });
  }, [run, form, session.status]);

  if (!form) return null;

  const values = (f: { km: string; min: string; sec: string }) => {
    const km = parseNum(f.km);
    const durationSec = Math.round((parseNum(f.min || '0') || 0) * 60 + (parseNum(f.sec || '0') || 0));
    return { km: Number.isFinite(km) && km > 0 ? km : null, durationSec };
  };

  const commit = () => {
    const f = latest.current;
    if (!f) return;
    const { km, durationSec } = values(f);
    // The distance filled in by itself doesn't make a run: that takes a time.
    if (!durationSec && (!km || km === DEFAULT_RUN_KM)) {
      if (run) void deleteSessionRun(session.id);
      return;
    }
    void saveSessionRun(session, km, durationSec);
  };

  const { km, durationSec } = values(form);
  const pace = km ? paceSecPerKm(durationSec, km) : null;
  const saved = !!run;

  return (
    <section className="rounded-3xl bg-surface p-4">
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <ActivityIcon icon="run" />
        <span className="flex-1">Run</span>
        {saved && <CheckIcon width={18} height={18} className="text-accent" />}
      </h3>
      <div className="mt-3 grid grid-cols-[1.2fr_1fr_1fr] gap-2">
        <label className="block">
          <span className="mb-1 block text-xs text-muted">Distance (km)</span>
          <NumberInput
            label="Run distance in km"
            decimal
            maxDigits={3}
            placeholder=""
            value={form.km}
            onChange={(v) => setForm({ ...form, km: v })}
            onCommit={commit}
            inputId="run-km"
            next="run-min"
            advanceOnPause
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-muted">Minutes</span>
          <NumberInput
            label="Run minutes"
            maxDigits={3}
            placeholder=""
            value={form.min}
            onChange={(v) => setForm({ ...form, min: v })}
            onCommit={commit}
            inputId="run-min"
            next="run-sec"
            advanceAfter={2}
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs text-muted">Seconds</span>
          <NumberInput
            label="Run seconds"
            maxDigits={2}
            placeholder=""
            value={form.sec}
            onChange={(v) => setForm({ ...form, sec: v })}
            onCommit={commit}
            inputId="run-sec"
            advanceAfter={2}
            leadingZero
            className={inputClass}
          />
        </label>
      </div>
      <p className="mt-2 text-sm text-muted">
        {pace ? (
          <>
            Pace <span className="font-medium text-fg">{formatPace(pace)} /km</span> ·{' '}
          </>
        ) : null}
        {saved ? 'Saved as a run' : 'Fill in after your run'}
      </p>
    </section>
  );
}
