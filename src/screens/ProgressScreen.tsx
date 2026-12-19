import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, isSameMonth, parseISO } from 'date-fns';
import { db } from '../db/db';
import { todayKey } from '../domain/dates';
import { formatResult } from '../domain/session';
import { activitySummary } from '../domain/activities';
import { currentWeight } from '../domain/weight';
import {
  activityCountByDate,
  calendarWeeks,
  countByDate,
  countedSessions,
  exerciseHistory,
  loggedExerciseCounts,
  weekStartOf,
  weeklyCounts,
} from '../domain/progress';
import type { Exercise, WorkoutTemplate } from '../domain/types';
import { ExerciseLineChart, TrainingCalendar, WeeklyBars } from '../components/charts';
import { LinkRow, PageHeader, SectionTitle } from '../components/ui';
import { ChevronIcon } from '../components/icons';

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-2xl bg-surface px-3 py-3">
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}

const unitOf = (e: Exercise) => (e.kind === 'hold' ? 's' : 'reps');

/** The Progress tab: training calendar, workouts per week and each exercise over time. */
export function ProgressScreen() {
  const navigate = useNavigate();
  const today = todayKey();
  const data = useLiveQuery(async () => {
    const [sessions, templates, exercises, activities, weights] = await Promise.all([
      db.sessions.toArray(),
      db.templates.toArray(),
      db.exercises.toArray(),
      db.activities.toArray(),
      db.weights.toArray(),
    ]);
    return {
      sessions: countedSessions(sessions),
      templates,
      exercises,
      activities: activities.filter((a) => !a.deletedAt),
      weight: currentWeight(weights),
    };
  });
  if (!data) return null;

  const { sessions, templates, exercises, activities, weight } = data;
  const templateById = new Map<string, WorkoutTemplate>(templates.map((t) => [t.id, t]));
  const byDate = countByDate(sessions);
  const activitiesByDate = activityCountByDate(activities);
  const thisWeekStart = weekStartOf(today);
  const thisWeek = sessions.filter((s) => s.date >= thisWeekStart && s.date <= today).length;
  const thisMonth = sessions.filter((s) => isSameMonth(parseISO(s.date), parseISO(today))).length;

  const describe = (date: string) => {
    const names = [
      ...sessions
        .filter((s) => s.date === date)
        .map((s) => {
          const t = templateById.get(s.templateId);
          return t ? `Workout ${t.code} · ${t.name}` : 'Workout';
        }),
      ...activities.filter((a) => a.date === date).map((a) => activitySummary(a).title),
    ];
    return names.length ? names.join(', ') : null;
  };

  const counts = loggedExerciseCounts(sessions);
  const tracked = exercises
    .filter((e) => counts.has(e.id) && !e.deletedAt)
    .map((e) => {
      const pts = exerciseHistory(e.id, e.unilateral, sessions);
      return { e, first: pts[0], last: pts.at(-1)!, n: pts.length };
    })
    .sort((a, b) => (a.last.startedAt < b.last.startedAt ? 1 : a.last.startedAt > b.last.startedAt ? -1 : a.e.name.localeCompare(b.e.name)));

  return (
    <div className="animate-rise-in">
      <h1 className="text-3xl font-semibold tracking-tight">Progress</h1>

      <div className="mt-5 grid grid-cols-3 gap-2">
        <Stat label="This week" value={thisWeek} />
        <Stat label="This month" value={thisMonth} />
        <Stat label="In total" value={sessions.length} />
      </div>

      {sessions.length === 0 && (
        <p className="mt-6 text-muted">Finish a workout and your progress shows up here.</p>
      )}

      <SectionTitle>Body weight</SectionTitle>
      <LinkRow onClick={() => navigate('/weight')} detail={weight !== null ? `${weight} kg` : 'Not logged yet'}>
        <span className="block font-medium">Weight chart</span>
        <span className="block text-xs text-muted">Average of your last 3 entries</span>
      </LinkRow>

      <SectionTitle>Running</SectionTitle>
      <LinkRow
        onClick={() => navigate('/progress/running')}
        detail={(() => {
          const n = activities.filter((a) => a.typeId === 'run').length;
          return n ? `${n} run${n === 1 ? '' : 's'}` : 'No runs yet';
        })()}
      >
        <span className="block font-medium">Running progress</span>
        <span className="block text-xs text-muted">Times for 5 km, 10 km… and your longest run</span>
      </LinkRow>

      <SectionTitle>Calendar</SectionTitle>
      <div className="rounded-2xl bg-surface p-4">
        <TrainingCalendar weeks={calendarWeeks(byDate, today, 17, activitiesByDate)} today={today} describe={describe} />
      </div>

      <SectionTitle>{activities.length ? 'Per week' : 'Workouts per week'}</SectionTitle>
      <div className="rounded-2xl bg-surface p-4">
        <WeeklyBars weeks={weeklyCounts(byDate, today, 12, activitiesByDate)} />
      </div>

      {tracked.length > 0 && (
        <>
          <SectionTitle>Exercises</SectionTitle>
          <ul className="space-y-2">
            {tracked.map(({ e, first, last, n }) => {
              const diff = last.total - first.total;
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/progress/${e.id}`)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left active:bg-surface-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.name}</span>
                      <span className="block text-sm text-muted">
                        Last: {formatResult(last.sets, e.unilateral)}
                        {e.unilateral ? ' (L/R)' : ''} · {n} workout{n === 1 ? '' : 's'}
                      </span>
                    </span>
                    {n > 1 && (
                      <span className={`shrink-0 text-sm font-medium tabular-nums ${diff > 0 ? 'text-accent' : 'text-muted'}`}>
                        {diff > 0 ? '+' : ''}
                        {diff} {unitOf(e)}
                      </span>
                    )}
                    <ChevronIcon width={18} height={18} className="shrink-0 -rotate-90 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">The number on the right: change in total since the first workout.</p>
        </>
      )}
    </div>
  );
}

/** One exercise over time: total per workout against the target, and every result. */
export function ExerciseProgressScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<number | null>(null);
  const data = useLiveQuery(async () => {
    const [exercise, sessions] = await Promise.all([db.exercises.get(id ?? ''), db.sessions.toArray()]);
    return { exercise, sessions };
  }, [id]);
  if (!data) return null;
  if (!data.exercise) return <Navigate to="/progress" replace />;

  const e = data.exercise;
  const pts = exerciseHistory(e.id, e.unilateral, data.sessions);
  const unit = unitOf(e);
  const sel = selected ?? pts.length - 1;
  const p = pts[sel];
  const bestEver = pts.length ? Math.max(...pts.map((x) => x.best)) : 0;

  return (
    <div className="pb-12">
      <PageHeader title={e.name} fallback="/progress" />

      {pts.length === 0 ? (
        <p className="mt-6 text-muted">No results yet for this exercise.</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-3 gap-2">
            <Stat label={`First total`} value={pts[0].total} />
            <Stat label={`Last total`} value={pts.at(-1)!.total} />
            <Stat label={`Best set${e.unilateral ? ' / side' : ''}`} value={bestEver} />
          </div>

          <SectionTitle>Total {unit} per workout</SectionTitle>
          <div className="rounded-2xl bg-surface p-4">
            <ExerciseLineChart
              points={pts.map((x) => ({ date: x.date, value: x.total, target: x.targetTotal }))}
              unit={unit}
              selected={sel}
              onSelect={setSelected}
            />
            <p className="mt-2 min-h-10 text-sm text-muted">
              {format(parseISO(p.date), 'EEE, MMM d')}: <span className="font-medium text-fg">{p.total} {unit}</span>{' '}
              (target {p.targetTotal})
              <br />
              Sets: {formatResult(p.sets, e.unilateral)} · Target: {p.target.join(' · ')}
            </p>
            {e.unilateral && <p className="mt-1 text-xs text-muted">Per-side exercises count the weaker side.</p>}
          </div>

          <SectionTitle>Every workout</SectionTitle>
          <ul className="space-y-2">
            {[...pts].reverse().map((x) => (
              <li key={x.sessionId}>
                <button
                  type="button"
                  onClick={() => navigate(`/session/${x.sessionId}`)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left active:bg-surface-2"
                >
                  <span className="w-20 shrink-0 text-sm text-muted">{format(parseISO(x.date), 'MMM d')}</span>
                  <span className="min-w-0 flex-1 truncate tabular-nums">{formatResult(x.sets, e.unilateral)}</span>
                  <span className="shrink-0 text-sm text-muted tabular-nums">
                    {x.total} {unit}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
