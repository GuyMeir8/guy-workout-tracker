/**
 * First-run data: your exercises, workouts A/B/C and default settings.
 * Targets and warm-ups are placeholders; edit them in the app.
 */

import { DEFAULT_STEP, type Exercise, type ExerciseKind, type Settings, type WorkoutTemplate } from '../domain/types';
import { newId, nowIso } from '../domain/ids';
import type { WorkoutDB } from './db';

const PLACEHOLDER_TARGET: Record<ExerciseKind, number[]> = {
  reps: [5, 5, 5],
  hold: [20, 20, 20],
};

interface ExerciseSeed {
  key: string;
  name: string;
  kind: ExerciseKind;
  unilateral?: boolean;
}

const EXERCISES: ExerciseSeed[] = [
  // A – Push
  { key: 'pushup', name: 'Push-ups', kind: 'reps' },
  { key: 'dip', name: 'Dips', kind: 'reps' },
  { key: 'scapPushup', name: 'Scapula push-ups', kind: 'reps' },
  // B – Pull + Core
  { key: 'chinup', name: 'Chin-ups', kind: 'reps' },
  { key: 'pullup', name: 'Pull-ups', kind: 'reps' }, // in the library, not in a workout yet
  { key: 'row', name: 'Horizontal rows', kind: 'reps' },
  { key: 'sidePlank', name: 'Side plank', kind: 'hold', unilateral: true },
  { key: 'birdDog', name: 'Bird dog', kind: 'reps', unilateral: true },
  { key: 'crunch', name: 'Crunch', kind: 'reps' },
  { key: 'hollow', name: 'Hollow body hold', kind: 'hold' },
  // C – Lower body
  { key: 'airplane', name: 'Airplane', kind: 'reps', unilateral: true },
  { key: 'sldl', name: 'Single-leg deadlift', kind: 'reps', unilateral: true },
  { key: 'pistol', name: 'Pistol squat', kind: 'reps', unilateral: true },
];

interface TemplateSeed {
  code: string;
  name: string;
  warmup: [label: string, detail?: string][];
  exercises: string[];
}

const TEMPLATES: TemplateSeed[] = [
  {
    code: 'A',
    name: 'Push',
    warmup: [['Arm circles', '30 s'], ['Wrist circles', '30 s'], ['Band pull-aparts', '15']],
    exercises: ['pushup', 'dip', 'scapPushup'],
  },
  {
    code: 'B',
    name: 'Pull + Core',
    warmup: [['Arm circles', '30 s'], ['Scapula pulls', '10'], ['Cat-cow', '10']],
    exercises: ['chinup', 'row', 'sidePlank', 'birdDog', 'crunch', 'hollow'],
  },
  {
    code: 'C',
    name: 'Lower body',
    warmup: [['Leg swings', '10 / side'], ['Hip circles', '10 / side'], ['Bodyweight squats', '10']],
    exercises: ['airplane', 'sldl', 'pistol'],
  },
];

export function buildSeed() {
  const now = nowIso();
  const stamp = { createdAt: now, updatedAt: now, deletedAt: null };

  const byKey = new Map<string, Exercise>();
  const exercises: Exercise[] = EXERCISES.map((e) => {
    const ex: Exercise = {
      id: newId(),
      name: e.name,
      kind: e.kind,
      unilateral: e.unilateral ?? false,
      step: DEFAULT_STEP[e.kind],
      archived: false,
      ...stamp,
    };
    byKey.set(e.key, ex);
    return ex;
  });

  const templates: WorkoutTemplate[] = TEMPLATES.map((t) => ({
    id: newId(),
    code: t.code,
    name: t.name,
    warmup: t.warmup.map(([label, detail]) => ({ id: newId(), label, detail })),
    exercises: t.exercises.map((key) => {
      const ex = byKey.get(key);
      if (!ex) throw new Error(`Seed: unknown exercise "${key}"`);
      return { id: newId(), exerciseId: ex.id, target: [...PLACEHOLDER_TARGET[ex.kind]] };
    }),
    ...stamp,
  }));

  const settings: Settings = {
    id: 'settings',
    rotation: templates.map((t) => t.id),
    trainingDays: [0, 1, 2, 3, 4], // Sunday–Thursday
    restTimerSec: 120,
    theme: 'dark',
    updatedAt: now,
  };

  return { exercises, templates, settings };
}

/** Fills an empty database with the seed data. Safe to call on every start. */
export async function ensureSeeded(db: WorkoutDB): Promise<void> {
  await db.transaction('rw', db.exercises, db.templates, db.settings, async () => {
    if (await db.settings.get('settings')) return;
    const { exercises, templates, settings } = buildSeed();
    await db.exercises.bulkAdd(exercises);
    await db.templates.bulkAdd(templates);
    await db.settings.add(settings);
  });
}
