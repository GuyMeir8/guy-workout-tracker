import { useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { saveReview, updateSession } from '../db/sessions';
import { buildReview, sameTarget, type ReviewItem, type ReviewOutcome } from '../domain/review';
import { formatResult, loggedSetCount, otherSide } from '../domain/session';
import { formatLoops } from '../domain/band';
import { formatTarget } from '../domain/format';
import type { Exercise, ID } from '../domain/types';
import { formatStep } from '../domain/rounds';
import { increaseHint, sessionsWithoutChange } from '../domain/progression';
import { IncreaseHint } from '../components/IncreaseHint';
import { StepEditor } from '../components/StepEditor';
import { TargetEditor } from '../components/TargetEditor';
import { NegTargetEditor } from '../components/NegTargetEditor';
import { formatNegTarget, negativesOf } from '../domain/negatives';
import { MAX_LINES, TrendChart } from '../components/TrendChart';
import { workoutTrends, type TrendLine } from '../domain/trends';
import { Stepper } from '../components/Stepper';
import { CheckIcon } from '../components/icons';

const OUTCOME: Record<ReviewOutcome, { label: string; className: string }> = {
  hit: { label: 'Target hit', className: 'bg-accent-soft text-accent' },
  missed: { label: 'Not every set hit', className: 'bg-amber-400/15 text-amber-400' },
  skipped: { label: 'Skipped', className: 'bg-surface-2 text-muted' },
  not_done: { label: 'Not done', className: 'bg-surface-2 text-muted' },
};

function minutesBetween(from: string, to: string | null | undefined): number | null {
  if (!to) return null;
  return Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / 60000));
}

function ReviewCard({
  r,
  value,
  onChange,
  negValue,
  onChangeNeg,
  readOnly,
}: {
  r: ReviewItem;
  value: number[];
  onChange: (next: number[]) => void;
  /** Next negatives, for exercises with negatives (superset training). */
  negValue?: number[];
  onChangeNeg?: (target: number[], negatives: number[]) => void;
  readOnly: boolean;
}) {
  const { exercise, item, outcome } = r;
  const neg = negativesOf(exercise);
  const hold = exercise.kind === 'hold';
  const logged = item.sets.filter((s) => s.value != null || s.left != null || s.right != null);
  const editable = !!r.templateExerciseId && !readOnly;
  const edited =
    !sameTarget(value, r.next) ||
    (!!negValue && !!r.nextNegatives && !sameTarget(negValue, r.nextNegatives));

  return (
    <section className="rounded-3xl bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-semibold">
          {item.round && <span className="text-accent">Set {item.round} · </span>}
          {exercise.name}
        </h3>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${OUTCOME[outcome].className}`}>
          {OUTCOME[outcome].label}
        </span>
      </div>

      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
        <dt className="text-muted">Today</dt>
        <dd className="tabular-nums">
          {logged.length ? formatResult(item.sets, exercise.unilateral) : '—'}
          {hold && logged.length ? ' s' : ''}
        </dd>
        <dt className="text-muted">Target</dt>
        <dd className="tabular-nums">
          {item.round
            ? formatStep(exercise, item)
            : neg && item.negatives
            ? formatNegTarget(item.target, item.negatives)
            : formatTarget(item.target, exercise.kind, exercise.unilateral)}
        </dd>
      </dl>

      {editable ? (
        <div className="mt-4">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-sm font-medium">
              Next time{exercise.unilateral ? ' (per side)' : ''}
            </span>
            {edited ? (
              <button
                type="button"
                onClick={() =>
                  negValue && r.nextNegatives && onChangeNeg
                    ? onChangeNeg(r.next, r.nextNegatives)
                    : onChange(r.next)
                }
                className="h-8 text-sm font-medium text-accent"
              >
                Reset
              </button>
            ) : (
              <span className="text-xs text-muted">
                Same as today
              </span>
            )}
          </div>
          {item.round ? (
            <StepEditor
              exercise={exercise}
              target={value}
              negatives={negValue}
              step={exercise.step}
              label={`Set ${item.round} ${exercise.name} next`}
              onChange={(v) =>
                v.negatives && onChangeNeg ? onChangeNeg(v.target, v.negatives) : onChange(v.target)
              }
            />
          ) : neg && negValue && onChangeNeg ? (
            <NegTargetEditor
              label={`${exercise.name} next target`}
              target={value}
              negatives={negValue}
              max={neg.max}
              onChange={onChangeNeg}
            />
          ) : (
            <TargetEditor
              label={`${exercise.name} next target`}
              value={value}
              onChange={onChange}
              step={exercise.step}
              unit={hold ? 's' : undefined}
            />
          )}
        </div>
      ) : (
        !readOnly && (
          <p className="mt-3 text-xs text-muted">
            {item.swappedFromExerciseId ? 'Swapped in for today' : 'Not part of this workout plan'}. Your plan stays the
            same.
          </p>
        )
      )}
    </section>
  );
}

/** Reps (and seconds) per workout for every exercise, to spot a plateau before choosing the next targets. */
function TrendCard({ dates, lines, unit }: { dates: string[]; lines: TrendLine[]; unit: string }) {
  return (
    <section className="rounded-3xl bg-surface p-4">
      <h3 className="mb-3 font-semibold">{unit === 'reps' ? 'Reps' : 'Seconds'} per workout</h3>
      {dates.length > 1 ? (
        <TrendChart dates={dates} lines={lines} unit={unit} />
      ) : (
        <p className="text-sm text-muted">The graph starts after your second time doing this workout.</p>
      )}
    </section>
  );
}

/** Shown after "Finish workout": results, and the targets for next time. */
export function ReviewScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [edits, setEdits] = useState<Record<ID, number[]>>({});
  const [negEdits, setNegEdits] = useState<Record<ID, number[]>>({});
  const [loopsEdit, setLoopsEdit] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const data = useLiveQuery(async () => {
    const session = await db.sessions.get(id);
    if (!session) return { session: undefined, template: undefined, exercises: [] as Exercise[], sessions: [] };
    const [template, exercises, sessions] = await Promise.all([
      db.templates.get(session.templateId),
      db.exercises.toArray(),
      db.sessions.where('templateId').equals(session.templateId).toArray(),
    ]);
    return { session, template, exercises, sessions };
  }, [id]);

  const review = useMemo(() => {
    if (!data?.session) return [];
    return buildReview(data.session, data.template, new Map(data.exercises.map((e) => [e.id, e])));
  }, [data]);

  const trends = useMemo(
    () =>
      data?.session
        ? workoutTrends(data.session, data.template, data.sessions, new Map(data.exercises.map((e) => [e.id, e])))
        : null,
    [data],
  );

  if (data === undefined) return null;
  const { session, template } = data;
  if (!session || session.deletedAt) return <Navigate to="/" replace />;

  const reviewed = !!session.reviewedAt;
  const band = session.band;
  const nextLoops = loopsEdit ?? band?.nextLoops ?? band?.loops ?? 0;
  const valueOf = (r: ReviewItem) => edits[r.item.id] ?? r.next;
  const negOf = (r: ReviewItem) => (r.nextNegatives ? (negEdits[r.item.id] ?? r.nextNegatives) : undefined);
  const planItems = review.filter((r) => r.templateExerciseId);
  const hits = review.filter((r) => r.outcome === 'hit');
  const progressedCount = hits.length;
  const what = hits.some((r) => r.item.round) ? 'target' : 'exercise';
  const edited = planItems.some(
    (r) => !sameTarget(valueOf(r), r.next) || !sameTarget(negOf(r) ?? [], r.nextNegatives ?? []),
  );
  const hint =
    template && !reviewed && !edited ? increaseHint(sessionsWithoutChange(template, data.sessions), 'next') : null;
  const minutes = minutesBetween(session.startedAt, session.finishedAt);

  const finish = async (keepTargets: boolean) => {
    setSaving(true);
    const targets = new Map<ID, number[]>();
    const negatives = new Map<ID, number[]>();
    if (!keepTargets)
      for (const r of planItems) {
        targets.set(r.templateExerciseId!, valueOf(r));
        const n = negOf(r);
        if (n) negatives.set(r.templateExerciseId!, n);
      }
    if (band && loopsEdit !== null && (!keepTargets || planItems.length === 0))
      await updateSession(session.id, (s) => (s.band ? { ...s, band: { ...s.band, nextLoops: loopsEdit } } : s));
    await saveReview(session.id, targets, negatives);
    navigate('/', { replace: true });
  };

  return (
    <div className="animate-rise-in pb-10" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 2rem)' }}>
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft text-accent">
        <CheckIcon width={28} height={28} />
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Workout done</h1>
      <p className="mt-1 text-muted">
        {template ? `Workout ${template.code} · ${template.name}` : 'Workout'}
        {minutes ? ` · ${minutes} min` : ''} · {loggedSetCount(session)} sets
        {session.rpe ? ` · RPE ${session.rpe}` : ''}
      </p>

      {!reviewed && planItems.length > 0 && (
        <p className="mt-5 rounded-2xl bg-surface px-4 py-3 text-sm">
          {progressedCount > 0
            ? `You hit ${what === 'target' ? '' : 'the target on '}${progressedCount} ${what}${progressedCount > 1 ? 's' : ''}. Targets stay the same unless you change them below.`
            : 'Targets stay the same unless you change them below.'}
        </p>
      )}
      {hint && (
        <div className="mt-3">
          <IncreaseHint text={hint} />
        </div>
      )}
      {reviewed && (
        <p className="mt-5 rounded-2xl bg-surface px-4 py-3 text-sm text-muted">Next targets were already saved for this workout.</p>
      )}

      <div className="mt-4 space-y-3">
        {trends &&
          (['reps', 'seconds'] as const).flatMap((unit) => {
            // Until there is a graph, one card says so.
            if (trends.dates.length < 2 && unit === 'seconds' && trends.reps.length) return [];
            const lines = trends[unit];
            return Array.from({ length: Math.ceil(lines.length / MAX_LINES) }, (_, i) => (
              <TrendCard
                key={`${unit}-${i}`}
                unit={unit}
                dates={trends.dates}
                lines={lines.slice(i * MAX_LINES, (i + 1) * MAX_LINES)}
              />
            )).slice(0, trends.dates.length < 2 ? 1 : undefined);
          })}
        {band && (
          <section aria-label="Rubber band" className="rounded-3xl bg-surface p-4">
            <h3 className="font-semibold">Rubber band</h3>
            <p className="mt-1 text-sm text-muted">
              Today {formatLoops(band.loops)}, slightly {band.side}. Next time slightly {otherSide(band.side)}.
            </p>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-sm font-medium">Loops next time</span>
              {reviewed ? (
                <span className="font-semibold tabular-nums">{nextLoops}</span>
              ) : (
                <Stepper value={nextLoops} onChange={setLoopsEdit} ariaLabel="loops next time" />
              )}
            </div>
          </section>
        )}
        {review.map((r) => (
          <ReviewCard
            key={r.item.id}
            r={r}
            readOnly={reviewed}
            value={valueOf(r)}
            onChange={(next) => setEdits((e) => ({ ...e, [r.item.id]: next }))}
            negValue={negOf(r)}
            onChangeNeg={(t, n) => {
              setEdits((e) => ({ ...e, [r.item.id]: t }));
              setNegEdits((e) => ({ ...e, [r.item.id]: n }));
            }}
          />
        ))}
      </div>

      <div className="mt-6 space-y-2">
        {reviewed || planItems.length === 0 ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => (reviewed ? navigate('/', { replace: true }) : finish(true))}
            className="h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg active:opacity-90"
          >
            Done
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => finish(false)}
              className="h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg active:opacity-90 disabled:opacity-60"
            >
              Save next targets
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => finish(true)}
              className="h-12 w-full rounded-2xl font-medium text-muted active:bg-surface"
            >
              Keep current targets
            </button>
          </>
        )}
      </div>
    </div>
  );
}
