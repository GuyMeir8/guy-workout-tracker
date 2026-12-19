import { afterEach, describe, expect, it } from 'vitest';
import { activitySummary, activityType, allActivityTypes, registerCustomActivityTypes, todayCards } from './activities';

afterEach(() => registerCustomActivityTypes([]));

describe('activity types and Today cards', () => {
  it('has running, walking and yoga built in', () => {
    expect(allActivityTypes().map((t) => t.name)).toEqual(['Running', 'Walking', 'Yoga']);
    expect(activitySummary({ typeId: 'walk', durationSec: 3000, data: { distanceKm: 5 } }).details).toBe('50 min · 5 km · 10:00 /km');
  });

  it("knows the user's own types once registered", () => {
    expect(activityType('custom-1').name).toBe('Activity');
    registerCustomActivityTypes([
      { id: 'custom-1', name: 'Bouldering', icon: 'climb', distance: false },
      { id: 'custom-2', name: 'Cycling', icon: 'bike', distance: true },
    ]);
    expect(activityType('custom-1')).toMatchObject({ name: 'Bouldering', icon: 'climb', fields: [] });
    expect(activitySummary({ typeId: 'custom-2', durationSec: 1800, data: { distanceKm: 12 } }).details).toBe('30 min · 12 km · 2:30 /km');
  });

  it('defaults to resistance training + yoga and drops unknown cards', () => {
    expect(todayCards(undefined)).toEqual(['strength', 'yoga']);
    expect(todayCards(['run', 'custom-x', 'strength', 'run'])).toEqual(['run', 'strength']);
    registerCustomActivityTypes([{ id: 'custom-x', name: 'Bouldering', icon: 'climb', distance: false }]);
    expect(todayCards(['run', 'custom-x'])).toEqual(['run', 'custom-x']);
  });
});
