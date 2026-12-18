import { useState } from 'react';
import { format } from 'date-fns';
import { useTodayData } from '../hooks/useAppData';
import { isTrainingDay, todayKey } from '../domain/dates';
import { formatTarget } from '../domain/format';
import type { WorkoutTemplate } from '../domain/types';
import { Sheet } from '../components/Sheet';
import { CheckIcon, SwapIcon } from '../components/icons';

const workoutTitle = (t: WorkoutTemplate) => `Workout ${t.code}`;

export function TodayScreen() {
  const data = useTodayData();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [trainAnyway, setTrainAnyway] = useState(false);
  const [switching, setSwitching] = useState(false);

  if (data === undefined) return null; // loading (a few ms)
  if (data === null) return <p className="p-6 text-muted">Setting things up…</p>;

  const { settings, templates, exerciseById, nextTemplateId } = data;
  const today = todayKey();
  const restDay = !isTrainingDay(today, settings.trainingDays) && !trainAnyway;
  const suggested = templates.find((t) => t.id === nextTemplateId) ?? templates[0];
  const template = templates.find((t) => t.id === chosenId) ?? suggested;

  return (
    <div className="animate-rise-in">
      <p className="text-sm text-muted">{format(new Date(), 'EEEE, d MMMM')}</p>

      {!template ? (
        <p className="mt-10 text-muted">No workouts yet. Add one in Settings.</p>
      ) : restDay ? (
        <section className="mt-8">
          <h1 className="text-4xl font-semibold tracking-tight">Rest day</h1>
          <p className="mt-3 text-muted">
            Next up: <span className="text-fg">{workoutTitle(template)} – {template.name}</span>
          </p>
          <button
            type="button"
            onClick={() => setTrainAnyway(true)}
            className="mt-8 h-14 w-full rounded-2xl border border-line text-base font-medium transition-colors active:bg-surface-2"
          >
            Train anyway
          </button>
        </section>
      ) : (
        <section className="mt-6">
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">
            {template.id === suggested?.id ? 'Today' : 'Switched'}
          </p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight">{workoutTitle(template)}</h1>
          <p className="mt-1 text-xl text-muted">{template.name}</p>

          <div className="mt-8 space-y-2">
            {template.warmup.length > 0 && (
              <div className="rounded-2xl bg-surface px-4 py-3.5">
                <div className="flex items-baseline justify-between">
                  <span className="font-medium">Warm-up</span>
                  <span className="text-sm text-muted">{template.warmup.length} items</span>
                </div>
                <p className="mt-1 truncate text-sm text-muted">
                  {template.warmup.map((w) => w.label).join(' · ')}
                </p>
              </div>
            )}

            <ol className="divide-y divide-line overflow-hidden rounded-2xl bg-surface">
              {template.exercises.map((te) => {
                const ex = exerciseById.get(te.exerciseId);
                if (!ex) return null;
                return (
                  <li key={te.id} className="flex items-baseline justify-between gap-4 px-4 py-3.5">
                    <span className="font-medium">{ex.name}</span>
                    <span className="shrink-0 text-sm text-muted tabular-nums">
                      {formatTarget(te.target, ex.kind, ex.unilateral)}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>

          <button
            type="button"
            disabled
            className="mt-8 h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg disabled:opacity-40"
          >
            Start workout
          </button>
          <p className="mt-2 text-center text-xs text-muted">Session logging arrives in phase 2.</p>

          <button
            type="button"
            onClick={() => setSwitching(true)}
            className="mx-auto mt-4 flex h-12 items-center gap-2 px-4 text-sm font-medium text-muted transition-colors active:text-fg"
          >
            <SwapIcon width={18} height={18} />
            Switch workout
          </button>
        </section>
      )}

      <Sheet open={switching} title="Choose today's workout" onClose={() => setSwitching(false)}>
        <ul className="space-y-2">
          {templates.map((t) => {
            const selected = t.id === template?.id;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => {
                    setChosenId(t.id === suggested?.id ? null : t.id);
                    setSwitching(false);
                  }}
                  className={`flex h-16 w-full items-center justify-between rounded-2xl px-4 text-left transition-colors ${
                    selected ? 'bg-accent-soft' : 'bg-surface-2 active:bg-line'
                  }`}
                >
                  <span>
                    <span className="font-semibold">{workoutTitle(t)}</span>
                    <span className="text-muted"> – {t.name}</span>
                    {t.id === suggested?.id && (
                      <span className="ml-2 text-xs font-medium text-accent">Up next</span>
                    )}
                  </span>
                  {selected && <CheckIcon className="text-accent" />}
                </button>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </div>
  );
}
