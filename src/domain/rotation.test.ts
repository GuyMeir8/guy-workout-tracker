import { describe, expect, it } from 'vitest';
import { nextInRotation, rotationHistory, sessionCountsAsDone, type CompletedWorkout } from './rotation';
import { isTrainingDay } from './dates';
import type { Session } from './types';

const ROT = ['A', 'B', 'C'];

/** Builds a history where workouts were done one per day in the given order. */
function done(...ids: string[]): CompletedWorkout[] {
  return ids.map((templateId, i) => ({
    templateId,
    at: new Date(Date.UTC(2026, 0, 4 + i, 5)).toISOString(),
  }));
}

describe('nextInRotation', () => {
  it('starts with the first workout when nothing is done', () => {
    expect(nextInRotation(ROT, [])).toBe('A');
  });

  it('follows A → B → C → A', () => {
    expect(nextInRotation(ROT, done('A'))).toBe('B');
    expect(nextInRotation(ROT, done('A', 'B'))).toBe('C');
    expect(nextInRotation(ROT, done('A', 'B', 'C'))).toBe('A');
    expect(nextInRotation(ROT, done('A', 'B', 'C', 'A'))).toBe('B');
  });

  it('does not depend on dates: skipping days changes nothing', () => {
    const history: CompletedWorkout[] = [
      { templateId: 'A', at: '2026-01-04T05:00:00.000Z' }, // Sunday
      { templateId: 'B', at: '2026-01-12T05:00:00.000Z' }, // a week later
    ];
    expect(nextInRotation(ROT, history)).toBe('C');
  });

  it('puts a skipped workout next: A, then C instead of B → B', () => {
    expect(nextInRotation(ROT, done('A', 'C'))).toBe('B');
  });

  it('keeps gaps even after a swap: A, C, B → A → C → B', () => {
    expect(nextInRotation(ROT, done('A', 'C', 'B'))).toBe('A');
    expect(nextInRotation(ROT, done('A', 'C', 'B', 'A'))).toBe('C');
    expect(nextInRotation(ROT, done('A', 'C', 'B', 'A', 'C'))).toBe('B');
  });

  it('when starting mid-rotation, continues from there: B first → C → A', () => {
    expect(nextInRotation(ROT, done('B'))).toBe('C');
    expect(nextInRotation(ROT, done('B', 'C'))).toBe('A');
  });

  it('accepts history in any order', () => {
    expect(nextInRotation(ROT, done('A', 'B').reverse())).toBe('C');
  });

  it('ignores workouts that are not in the rotation', () => {
    expect(nextInRotation(ROT, done('A', 'X'))).toBe('B');
  });

  it('picks up a template newly added to the rotation', () => {
    expect(nextInRotation(['A', 'B', 'C', 'D'], done('A', 'B', 'C'))).toBe('D');
  });

  it('handles a template removed from the rotation', () => {
    expect(nextInRotation(['A', 'C'], done('A', 'B'))).toBe('C');
  });

  it('returns null for an empty rotation', () => {
    expect(nextInRotation([], done('A'))).toBeNull();
  });

  it('works with a single workout', () => {
    expect(nextInRotation(['A'], done('A', 'A'))).toBe('A');
  });
});

describe('sessionCountsAsDone', () => {
  const base = { deletedAt: null };
  const ex = (sets: Session['exercises'][number]['sets']) => [
    { id: 'e', exerciseId: 'x', target: [5], sets },
  ];

  it('is false with no logged sets', () => {
    expect(sessionCountsAsDone({ ...base, exercises: ex([{ id: 's', value: null }]) })).toBe(false);
  });

  it('is true once one set is logged', () => {
    expect(sessionCountsAsDone({ ...base, exercises: ex([{ id: 's', value: 5 }]) })).toBe(true);
    expect(sessionCountsAsDone({ ...base, exercises: ex([{ id: 's', left: 3 }]) })).toBe(true);
  });

  it('is false for a deleted session', () => {
    expect(
      sessionCountsAsDone({ deletedAt: '2026-01-01T00:00:00Z', exercises: ex([{ id: 's', value: 5 }]) }),
    ).toBe(false);
  });
});

describe('rotationHistory', () => {
  it('only includes sessions that count as done', () => {
    const mk = (id: string, templateId: string, value: number | null): Session => ({
      id,
      templateId,
      date: '2026-01-04',
      status: 'completed',
      startedAt: `2026-01-0${id}T05:00:00.000Z`,
      createdAt: '',
      updatedAt: '',
      warmupDone: [],
      exercises: [{ id: 'e', exerciseId: 'x', target: [5], sets: [{ id: 's', value }] }],
    });
    const history = rotationHistory([mk('4', 'A', 5), mk('5', 'B', null)]);
    expect(history.map((h) => h.templateId)).toEqual(['A']);
    expect(nextInRotation(ROT, history)).toBe('B');
  });
});

describe('isTrainingDay', () => {
  const sunToThu = [0, 1, 2, 3, 4] as const;
  it('treats Sunday–Thursday as training days by default', () => {
    expect(isTrainingDay('2026-12-13', sunToThu)).toBe(true); // Sunday
    expect(isTrainingDay('2026-12-17', sunToThu)).toBe(true); // Thursday
    expect(isTrainingDay('2026-12-18', sunToThu)).toBe(false); // Friday
    expect(isTrainingDay('2026-12-19', sunToThu)).toBe(false); // Saturday
  });
});
