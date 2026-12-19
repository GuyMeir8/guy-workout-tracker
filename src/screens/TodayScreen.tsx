import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { ACTIVITY_TYPES, activitySummary } from '../domain/activities';
import { weightId } from '../domain/weight';
import { WeightSheet } from './WeightScreen';
import { useNavigate } from 'react-router';
import { format } from 'date-fns';
import { useTodayData } from '../hooks/useAppData';
import { isTrainingDay, todayKey } from '../domain/dates';
import { formatTarget } from '../domain/format';
import { loggedSetCount } from '../domain/session';
import type { WorkoutTemplate } from '../domain/types';
import { startSession } from '../db/sessions';
import { unlockAudio } from '../lib/feedback';
import { Sheet } from '../components/Sheet';
import { CheckIcon, SwapIcon } from '../components/icons';

const workoutTitle = (t: WorkoutTemplate) => `Workout ${t.code}`;

const primaryButton =
  'h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg transition-opacity active:opacity-90 disabled:opacity-40';
const secondaryButton =
  'h-14 w-full rounded-2xl border border-edge text-base font-medium transition-colors active:bg-surface-2';

export function TodayScreen() {
  const navigate = useNavigate();
  const data = useTodayData();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [trainAnyway, setTrainAnyway] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [starting, setStarting] = useState(false);
  const [pickActivity, setPickActivity] = useState(false);
  const [logWeight, setLogWeight] = useState(false);
  const extras = useLiveQuery(async () => {
    const today = todayKey();
    const [activities, weight] = await Promise.all([
      db.activities.where('date').equals(today).toArray(),
      db.weights.get(weightId(today)),
    ]);
    return { activities: activities.filter((a) => !a.deletedAt), weight: weight && !weight.deletedAt ? weight : null };
  });

  if (data === undefined) return null; // loading (a few ms)
  if (data === null) return <p className="p-6 text-muted">Setting things up…</p>;

  const { settings, templates, exerciseById, nextTemplateId, inProgress, doneToday } = data;
  const templateById = new Map(templates.map((t) => [t.id, t]));
  const restDay = !isTrainingDay(todayKey(), settings.trainingDays);
  const suggested = templateById.get(nextTemplateId ?? '') ?? templates[0];
  const template = templateById.get(chosenId ?? '') ?? suggested;

  const start = async () => {
    if (!template || starting) return;
    unlockAudio();
    setStarting(true);
    try {
      const id = await startSession(template.id);
      navigate(`/session/${id}`);
    } finally {
      setStarting(false);
    }
  };

  const nextUp = template && (
    <p className="mt-3 text-muted">
      Next up: <span className="text-fg">{workoutTitle(template)} – {template.name}</span>
    </p>
  );

  let body;
  if (inProgress) {
    const t = templateById.get(inProgress.templateId);
    body = (
      <section className="mt-6">
        <p className="text-xs font-semibold tracking-widest text-accent uppercase">In progress</p>
        <h1 className="mt-1 text-4xl font-semibold tracking-tight">{t ? workoutTitle(t) : 'Workout'}</h1>
        {t && <p className="mt-1 text-xl text-muted">{t.name}</p>}
        <p className="mt-4 text-sm text-muted">
          Started {format(new Date(inProgress.startedAt), 'EEE HH:mm')} · {loggedSetCount(inProgress)} sets logged
        </p>
        <button type="button" onClick={() => navigate(`/session/${inProgress.id}`)} className={`mt-8 ${primaryButton}`}>
          Continue workout
        </button>
      </section>
    );
  } else if (doneToday.length > 0 && !trainAnyway) {
    body = (
      <section className="mt-8">
        <h1 className="text-4xl font-semibold tracking-tight">Done for today</h1>
        <ul className="mt-6 space-y-2">
          {doneToday.map((s) => {
            const t = templateById.get(s.templateId);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/session/${s.id}`)}
                  className="flex h-16 w-full items-center gap-3 rounded-2xl bg-surface px-4 text-left active:bg-surface-2"
                >
                  <CheckIcon className="text-accent" />
                  <span className="flex-1">
                    <span className="font-semibold">{t ? workoutTitle(t) : 'Workout'}</span>
                    {t && <span className="text-muted"> – {t.name}</span>}
                  </span>
                  <span className="text-sm text-muted tabular-nums">{loggedSetCount(s)} sets</span>
                </button>
              </li>
            );
          })}
        </ul>
        {nextUp}
        <button type="button" onClick={() => setTrainAnyway(true)} className={`mt-8 ${secondaryButton}`}>
          Train again
        </button>
      </section>
    );
  } else if (!template) {
    body = <p className="mt-10 text-muted">No workouts yet. Add one in Settings.</p>;
  } else if (restDay && !trainAnyway) {
    body = (
      <section className="mt-8">
        <h1 className="text-4xl font-semibold tracking-tight">Rest day</h1>
        {nextUp}
        <button type="button" onClick={() => setTrainAnyway(true)} className={`mt-8 ${secondaryButton}`}>
          Train anyway
        </button>
      </section>
    );
  } else {
    body = (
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
              <p className="mt-1 truncate text-sm text-muted">{template.warmup.map((w) => w.label).join(' · ')}</p>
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

        <button type="button" onClick={start} disabled={starting} className={`mt-8 ${primaryButton}`}>
          Start workout
        </button>

        <button
          type="button"
          onClick={() => setSwitching(true)}
          className="mx-auto mt-3 flex h-12 items-center gap-2 px-4 text-sm font-medium text-muted transition-colors active:text-fg"
        >
          <SwapIcon width={18} height={18} />
          Switch workout
        </button>
      </section>
    );
  }

  return (
    <div className="animate-rise-in">
      <p className="text-sm text-muted">{format(new Date(), 'EEEE, d MMMM')}</p>
      {body}

      <section className="mt-10">
        <h2 className="mb-3 text-xs font-semibold tracking-widest text-muted uppercase">Also today</h2>
        {extras && (extras.activities.length > 0 || extras.weight) && (
          <ul className="mb-2 space-y-2">
            {extras.activities.map((a) => {
              const sum = activitySummary(a);
              return (
                <li key={a.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/activity/${a.id}`)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-surface px-4 py-2 text-left active:bg-surface-2"
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-activity" />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{sum.title}</span>
                      <span className="block truncate text-sm text-muted">{sum.details}</span>
                    </span>
                  </button>
                </li>
              );
            })}
            {extras.weight && (
              <li>
                <button
                  type="button"
                  onClick={() => navigate('/weight')}
                  className="flex h-14 w-full items-center justify-between rounded-2xl bg-surface px-4 text-left active:bg-surface-2"
                >
                  <span className="font-medium">Weight</span>
                  <span className="text-muted tabular-nums">{extras.weight.kg} kg</span>
                </button>
              </li>
            )}
          </ul>
        )}
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setPickActivity(true)} className="h-12 rounded-2xl bg-surface text-sm font-medium active:bg-surface-2">
            + Activity
          </button>
          <button type="button" onClick={() => setLogWeight(true)} className="h-12 rounded-2xl bg-surface text-sm font-medium active:bg-surface-2">
            + Weight
          </button>
        </div>
      </section>

      <Sheet open={pickActivity} title="Log an activity" onClose={() => setPickActivity(false)}>
        <ul className="space-y-2">
          {ACTIVITY_TYPES.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                onClick={() => {
                  setPickActivity(false);
                  navigate(`/activity/new?type=${t.id}`);
                }}
                className="flex h-14 w-full items-center rounded-2xl bg-surface-2 px-4 text-left font-medium active:bg-line"
              >
                {t.name}
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
      <WeightSheet open={logWeight} onClose={() => setLogWeight(false)} />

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
                    {t.id === suggested?.id && <span className="ml-2 text-xs font-medium text-accent">Up next</span>}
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
