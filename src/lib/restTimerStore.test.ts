import { beforeEach, describe, expect, it } from 'vitest';
import { loadRest, popOutWanted, saveRest, setPopOutWanted } from './restTimerStore';

// Small in-memory localStorage for the node test environment.
const mem = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, v),
  removeItem: (k: string) => void mem.delete(k),
};

describe('restTimerStore', () => {
  beforeEach(() => mem.clear());

  it('gives back a running rest for the same workout only', () => {
    saveRest({ sessionId: 's1', endsAt: 2000, total: 30, next: 'Chin-ups' });
    expect(loadRest('s1', 1000)).toEqual({ sessionId: 's1', endsAt: 2000, total: 30, next: 'Chin-ups' });
    expect(loadRest('s2', 1000)).toBeNull();
    expect(loadRest('s1', 2000)).toBeNull(); // already over
  });

  it('clearing the rest also forgets the pop-out', () => {
    saveRest({ sessionId: 's1', endsAt: 2000, total: 30 });
    setPopOutWanted(true);
    expect(popOutWanted()).toBe(true);
    saveRest(null);
    expect(loadRest('s1', 0)).toBeNull();
    expect(popOutWanted()).toBe(false);
  });
});
