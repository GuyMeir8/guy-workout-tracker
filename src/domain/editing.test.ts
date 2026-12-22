import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { buildSeed } from '../db/seed';
import {
  addTemplateExercise,
  addWarmup,
  cleanRotation,
  moveItem,
  moveTemplateExercise,
  moveWarmup,
  nextTemplateCode,
  removeTemplateExercise,
  removeWarmup,
  setSessionTarget,
  setTemplateTarget,
  toggleInRotation,
  updateWarmup,
} from './editing';
import { BackupError, buildBackup, describeBackup, parseBackup } from './backup';
import { createSession, logSet } from './session';
import { formatWarmupAmount, parseWarmupAmount } from './warmup';

const { exercises, templates, settings } = buildSeed();
const exerciseById = new Map(exercises.map((e) => [e.id, e]));
const [A, B, C] = templates;

describe('editing helpers', () => {
  it('moveItem moves and clamps', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 2, -5)).toEqual([3, 1, 2]);
    expect(moveItem([1, 2, 3], 5, 0)).toEqual([1, 2, 3]);
  });

  it('nextTemplateCode skips used letters and ignores deleted workouts', () => {
    expect(nextTemplateCode(templates)).toBe('D');
    expect(nextTemplateCode([A, { ...B, deletedAt: 'x' }, C])).toBe('B');
  });

  it('adds, moves, retargets and removes workout exercises', () => {
    const pull = exercises.find((e) => e.name === 'Pull-ups')!;
    let t = addTemplateExercise(A, pull.id, [3, 3, 3]);
    expect(t.exercises.at(-1)!.exerciseId).toBe(pull.id);
    const row = t.exercises.at(-1)!.id;
    t = moveTemplateExercise(t, row, -10);
    expect(t.exercises[0].id).toBe(row);
    t = setTemplateTarget(t, row, [4, 4]);
    expect(t.exercises[0].target).toEqual([4, 4]);
    t = removeTemplateExercise(t, row);
    expect(t.exercises).toEqual(A.exercises);
  });

  it('edits the warm-up', () => {
    let t = addWarmup(A, 'Jumping jacks', '30');
    const id = t.warmup.at(-1)!.id;
    t = updateWarmup(t, id, 'Jumping jacks', '');
    expect(t.warmup.at(-1)).toEqual({ id, label: 'Jumping jacks' });
    t = moveWarmup(t, id, -1);
    expect(t.warmup[t.warmup.length - 2].id).toBe(id);
    t = removeWarmup(t, id);
    expect(t.warmup).toEqual(A.warmup);
  });

  it('rotation: toggle and clean', () => {
    expect(toggleInRotation(settings.rotation, B.id)).toEqual([A.id, C.id]);
    expect(toggleInRotation([A.id], C.id)).toEqual([A.id, C.id]);
    expect(cleanRotation([A.id, A.id, B.id, 'gone'], [A, { ...B, deletedAt: 'x' }, C])).toEqual([A.id]);
  });
});

describe('setSessionTarget', () => {
  const start = () => createSession({ template: A, exerciseById, date: '2026-12-20' });

  it('adds empty sets when the target gets more sets', () => {
    const s = start();
    const ex = s.exercises[0];
    const next = setSessionTarget(s, ex.id, [5, 5, 5, 5]);
    expect(next.exercises[0].target).toEqual([5, 5, 5, 5]);
    expect(next.exercises[0].sets).toHaveLength(4);
    expect(next.exercises[0].sets.slice(0, 3)).toEqual(ex.sets);
  });

  it('removes trailing sets only when nothing was logged in them', () => {
    let s = start();
    const ex = s.exercises[0];
    s = logSet(s, ex.id, ex.sets[2].id, { value: 5 });
    let next = setSessionTarget(s, ex.id, [6, 6]);
    expect(next.exercises[0].sets).toHaveLength(3); // logged third set kept
    s = start();
    next = setSessionTarget(s, s.exercises[0].id, [6, 6]);
    expect(next.exercises[0].sets).toHaveLength(2);
    expect(next.exercises[0].target).toEqual([6, 6]);
  });
});

describe('backup format', () => {
  const tables = {
    exercises: exercises.map((e) => ({ ...e, _dirty: 1, _rev: 2 })),
    templates,
    sessions: [],
    activities: [],
    weights: [],
    steps: [],
    settings: [settings],
  };

  it('round-trips and drops sync bookkeeping', () => {
    const b = buildBackup(tables, 1, new Date('2026-12-19T10:00:00Z'));
    expect(b.exportedAt).toBe('2026-12-19T10:00:00.000Z');
    expect('_dirty' in b.data.exercises[0]).toBe(false);
    const parsed = parseBackup(JSON.stringify(b), 1);
    expect(parsed.data.templates).toHaveLength(3);
    expect(describeBackup(parsed)).toBe('0 logged workouts, 13 exercises');
  });

  it('rejects other files with a readable message', () => {
    expect(() => parseBackup('not json', 1)).toThrow(BackupError);
    expect(() => parseBackup('{"hello":1}', 1)).toThrow("isn't a Workout Tracker backup");
    const newer = { ...buildBackup(tables, 9), schemaVersion: 9 };
    expect(() => parseBackup(JSON.stringify(newer), 1)).toThrow('newer version');
    const broken = buildBackup(tables, 1) as unknown as { data: { sessions: unknown } };
    broken.data.sessions = [{ noId: true }];
    expect(() => parseBackup(JSON.stringify(broken), 1)).toThrow('"sessions"');
  });
});

describe('backup import (database)', () => {
  it('adds and replaces records without deleting others', async () => {
    // Uses the app database module (fake IndexedDB in tests).
    const mod = await import('../db/db');
    const real = mod.db;
    await real.delete();
    await real.open();
    const { importBackup, exportBackup } = await import('../db/edit');
    const { ensureSeeded } = await import('../db/seed');
    await ensureSeeded(real);
    const before = await exportBackup();
    const renamed = structuredClone(before);
    renamed.data.exercises[0].name = 'Renamed';
    renamed.data.exercises = [renamed.data.exercises[0]];
    await importBackup(renamed);
    expect(await real.exercises.count()).toBe(13);
    expect((await real.exercises.get(renamed.data.exercises[0].id))!.name).toBe('Renamed');
    await real.delete();
  });
});

describe('warm-up amounts', () => {
  it('reads the stored text', () => {
    expect(parseWarmupAmount('30 s')).toEqual({ value: 30, unit: 'sec', perSide: false });
    expect(parseWarmupAmount('15')).toEqual({ value: 15, unit: 'reps', perSide: false });
    expect(parseWarmupAmount('10 / side')).toEqual({ value: 10, unit: 'reps', perSide: true });
    expect(parseWarmupAmount('12 reps')).toEqual({ value: 12, unit: 'reps', perSide: false });
    expect(parseWarmupAmount('1 min')).toEqual({ value: 60, unit: 'sec', perSide: false });
    expect(parseWarmupAmount('')).toEqual({ value: null, unit: 'reps', perSide: false });
  });
  it('writes readable text that reads back the same', () => {
    const cases = [
      { value: 10, unit: 'reps' as const, perSide: false },
      { value: 1, unit: 'reps' as const, perSide: true },
      { value: 30, unit: 'sec' as const, perSide: true },
    ];
    expect(cases.map(formatWarmupAmount)).toEqual(['10 reps', '1 rep / side', '30 s / side']);
    for (const c of cases) expect(parseWarmupAmount(formatWarmupAmount(c))).toEqual(c);
  });
});

describe('copyWarmupInto', () => {
  it('replaces the warm-up with a copy that has its own ids', async () => {
    const { copyWarmupInto } = await import('./editing');
    const { templates } = buildSeed();
    const [a, b] = templates;
    const copied = copyWarmupInto(b, a.warmup);
    expect(copied.warmup.map((w) => [w.label, w.detail])).toEqual(a.warmup.map((w) => [w.label, w.detail]));
    expect(copied.warmup.some((w) => a.warmup.some((x) => x.id === w.id))).toBe(false);
    expect(copied.exercises).toBe(b.exercises);
    expect(copied.id).toBe(b.id);
  });
});

describe('stretches after the exercises', () => {
  it('are a list of their own, shown with or without a run', () => {
    let t = addWarmup(A, 'Hamstrings', '30 s / side', 'endStretches');
    expect(t.endStretches?.map((w) => w.label)).toEqual(['Hamstrings']);
    expect(t.warmup).toEqual(A.warmup);
    expect('stretches' in t).toBe(false);
    t = removeWarmup(t, t.endStretches![0].id, 'endStretches');
    expect('endStretches' in t).toBe(false);
  });

  it('can be copied without touching the other lists', async () => {
    const { copyWarmupInto } = await import('./editing');
    let from = addWarmup(A, 'Calves', '30 s', 'stretches');
    from = addWarmup(from, 'Hamstrings', '30 s / side', 'endStretches');
    let to = addWarmup(A, 'Old', undefined, 'endStretches');
    to = copyWarmupInto(to, from.endStretches!, 'endStretches');
    expect(to.endStretches).toEqual([{ id: expect.any(String), label: 'Hamstrings', detail: '30 s / side' }]);
    expect(to.endStretches![0].id).not.toBe(from.endStretches![0].id);
    expect('stretches' in to).toBe(false);
    expect(to.warmup).toEqual(A.warmup);
    expect(copyWarmupInto(to, from.stretches!, 'stretches').stretches?.[0].label).toBe('Calves');
  });
});

describe('stretches after the run', () => {
  it('are edited apart from the warm-up, and only count with a run', async () => {
    const { reorderWarmup, stretchesOf } = await import('./editing');
    let t: typeof A = { ...A, startWithRun: true };
    t = addWarmup(t, 'Calves', '30 s / side', 'stretches');
    t = addWarmup(t, 'Quads', '30 s / side', 'stretches');
    t = reorderWarmup(t, 1, 0, 'stretches');
    expect(stretchesOf(t).map((w) => w.label)).toEqual(['Quads', 'Calves']);
    expect(t.warmup).toEqual(A.warmup);
    // Run switched off: hidden but kept, so switching it on again brings them back.
    expect(stretchesOf({ ...t, startWithRun: undefined })).toEqual([]);
    for (const w of stretchesOf(t)) t = removeWarmup(t, w.id, 'stretches');
    expect('stretches' in t).toBe(false);
  });
});
