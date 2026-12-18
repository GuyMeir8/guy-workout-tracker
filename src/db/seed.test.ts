import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { WorkoutDB } from './db';
import { buildSeed, ensureSeeded } from './seed';
import { nextInRotation } from '../domain/rotation';

let n = 0;
let db: WorkoutDB;
afterEach(async () => db?.delete());

describe('seed', () => {
  it('creates workouts A, B, C in rotation order with Sun–Thu training days', () => {
    const { templates, settings } = buildSeed();
    expect(templates.map((t) => `${t.code} – ${t.name}`)).toEqual([
      'A – Push',
      'B – Pull + Core',
      'C – Lower body',
    ]);
    expect(settings.rotation).toEqual(templates.map((t) => t.id));
    expect(settings.trainingDays).toEqual([0, 1, 2, 3, 4]);
    expect(settings.restTimerSec).toBe(120);
    expect(settings.theme).toBe('dark');
  });

  it('marks per-side exercises as unilateral and uses the right step sizes', () => {
    const { exercises } = buildSeed();
    const get = (name: string) => exercises.find((e) => e.name === name)!;
    for (const name of ['Side plank', 'Single-leg deadlift', 'Pistol squat', 'Airplane']) {
      expect(get(name).unilateral).toBe(true);
    }
    expect(get('Push-ups').unilateral).toBe(false);
    expect(get('Hollow body hold')).toMatchObject({ kind: 'hold', step: 5 });
    expect(get('Push-ups')).toMatchObject({ kind: 'reps', step: 1 });
  });

  it('leaves pull-ups out of workout B', () => {
    const { exercises, templates } = buildSeed();
    const pullup = exercises.find((e) => e.name === 'Pull-ups')!;
    const b = templates.find((t) => t.code === 'B')!;
    expect(b.exercises.some((e) => e.exerciseId === pullup.id)).toBe(false);
  });

  it('seeds an empty database once and suggests A first', async () => {
    db = new WorkoutDB(`test-${n++}`);
    await ensureSeeded(db);
    await ensureSeeded(db);
    expect(await db.templates.count()).toBe(3);
    expect(await db.exercises.count()).toBe(13);
    const settings = (await db.settings.get('settings'))!;
    const first = await db.templates.get(nextInRotation(settings.rotation, [])!);
    expect(first?.code).toBe('A');
  });
});
