import { describe, expect, it } from 'vitest';
import { activitiesCsv, csvCell, hms, toCsv, weightsCsv, workoutsCsv } from './csv';
import type { Activity, Exercise, Session, WeightEntry, WorkoutTemplate } from './types';

const lines = (csv: string) => csv.replace(/^\uFEFF/, '').trimEnd().split('\r\n');
const meta = { createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z' };

describe('csv basics', () => {
  it('quotes only when needed and defuses formulas', () => {
    expect(csvCell('Push ups')).toBe('Push ups');
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell(-3)).toBe('-3');
    expect(csvCell(null)).toBe('');
  });

  it('starts with a byte-order mark and uses Windows line ends', () => {
    expect(toCsv([['a', 1], ['b', 2]])).toBe('\uFEFFa,1\r\nb,2\r\n');
  });

  it('formats durations as h:mm:ss', () => {
    expect(hms(1805)).toBe('0:30:05');
    expect(hms(3725)).toBe('1:02:05');
  });
});

describe('workouts export', () => {
  const exercises: Exercise[] = [
    { id: 'pu', name: 'Push-ups', kind: 'reps', unilateral: false, step: 1, archived: false, ...meta },
    { id: 'lunge', name: 'Lunge', kind: 'reps', unilateral: true, step: 1, archived: false, ...meta },
    { id: 'plank', name: 'Plank', kind: 'hold', unilateral: false, step: 5, archived: false, ...meta },
  ];
  const templates: WorkoutTemplate[] = [{ id: 't', code: 'A', name: 'Push', warmup: [], exercises: [], ...meta }];
  const base = { templateId: 't', status: 'completed' as const, warmupDone: [], ...meta };
  const sessions: Session[] = [
    {
      ...base,
      id: 's2',
      date: '2026-12-03',
      startedAt: '2026-12-03T08:00:00.000Z',
      rpe: 7,
      notes: 'Felt good, strong',
      exercises: [
        { id: 'a', exerciseId: 'pu', target: [10, 8], notes: 'slow', sets: [{ id: '1', value: 10 }, { id: '2', value: 7 }, { id: '3', value: null }] },
        { id: 'b', exerciseId: 'lunge', target: [8], sets: [{ id: '1', left: 8, right: 7 }] },
        { id: 'c', exerciseId: 'plank', target: [30], sets: [{ id: '1', value: 35 }] },
      ],
    },
    { ...base, id: 's1', date: '2026-12-01', startedAt: '2026-12-01T08:00:00.000Z', exercises: [{ id: 'a', exerciseId: 'pu', target: [9], sets: [{ id: '1', value: 9 }] }] },
    { ...base, id: 'gone', date: '2026-12-02', startedAt: '2026-12-02T08:00:00.000Z', deletedAt: '2026-12-02', exercises: [{ id: 'a', exerciseId: 'pu', target: [9], sets: [{ id: '1', value: 9 }] }] },
  ];

  it('has one row per logged set, oldest workout first', () => {
    expect(lines(workoutsCsv(sessions, exercises, templates))).toEqual([
      'Date,Workout,Exercise,Unit,Set,Target,Done,Left,Right,Target hit,Exercise notes,Effort (1-10),Workout notes',
      '2026-12-01,A · Push,Push-ups,reps,1,9,9,,,yes,,,',
      '2026-12-03,A · Push,Push-ups,reps,1,10,10,,,yes,slow,7,"Felt good, strong"',
      '2026-12-03,A · Push,Push-ups,reps,2,8,7,,,no,,7,"Felt good, strong"',
      '2026-12-03,A · Push,Lunge,reps,1,8,,8,7,no,,7,"Felt good, strong"',
      '2026-12-03,A · Push,Plank,seconds,1,30,35,,,yes,,7,"Felt good, strong"',
    ]);
  });
});

describe('activities and weight export', () => {
  it('lists activities with duration, distance and pace', () => {
    const acts: Activity[] = [
      { id: 'r', date: '2026-12-05', typeId: 'run', durationSec: 1805, data: { distanceKm: 5 }, notes: 'park', ...meta },
      { id: 'y', date: '2026-12-04', typeId: 'yoga', durationSec: 3600, data: { style: 'Yin' }, ...meta },
      { id: 'x', date: '2026-12-06', typeId: 'run', durationSec: 60, data: {}, deletedAt: '2026-12-06', ...meta },
    ];
    expect(lines(activitiesCsv(acts))).toEqual([
      'Date,Activity,Duration,Minutes,Distance (km),Style,Pace (min/km),Notes',
      '2026-12-04,Yoga,1:00:00,60,,Yin,,',
      '2026-12-05,Running,0:30:05,30.1,5,,6:01,park',
    ]);
  });

  it('lists weights by date, without deleted entries', () => {
    const w = (date: string, kg: number, deletedAt: string | null = null): WeightEntry => ({ id: date, date, kg, deletedAt, ...meta });
    expect(lines(weightsCsv([w('2026-12-02', 78.4), w('2026-12-01', 78.9), w('2026-12-03', 1, '2026-12-03')]))).toEqual([
      'Date,Weight (kg)',
      '2026-12-01,78.9',
      '2026-12-02,78.4',
    ]);
  });
});
