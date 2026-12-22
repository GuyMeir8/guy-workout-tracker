import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Exercise, Settings } from '../domain/types';
import { nextInRotation, rotationHistory, sessionCountsAsDone } from '../domain/rotation';
import { todayKey } from '../domain/dates';
import { registerCustomActivityTypes } from '../domain/activities';

/** Live settings; `undefined` while loading. */
export function useSettings(): Settings | undefined {
  return useLiveQuery(() => db.settings.get('settings'));
}

export function updateSettings(changes: Partial<Omit<Settings, 'id'>>) {
  return db.settings.update('settings', { ...changes, updatedAt: new Date().toISOString() });
}

/**
 * Everything the Today screen needs, kept live: settings, templates, the
 * exercise lookup, the workout that's next in the rotation, a workout in
 * progress, and anything already finished today.
 */
export function useTodayData() {
  return useLiveQuery(async () => {
    const [settings, templates, exercises, sessions] = await Promise.all([
      db.settings.get('settings'),
      db.templates.toArray(),
      db.exercises.toArray(),
      db.sessions.toArray(),
    ]);
    if (!settings) return null;
    registerCustomActivityTypes(settings.customActivities);

    const live = sessions.filter((s) => !s.deletedAt);
    const activeTemplates = templates.filter((t) => !t.deletedAt);
    const exerciseById = new Map<string, Exercise>(exercises.map((e) => [e.id, e]));
    const nextTemplateId = nextInRotation(settings.rotation, rotationHistory(live));
    const inProgress =
      live
        .filter((s) => s.status === 'in_progress')
        .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))[0] ?? null;
    const today = todayKey();
    const doneToday = live.filter(
      (s) => s.date === today && s.status === 'completed' && sessionCountsAsDone(s),
    );

    // Templates in rotation order first, then any others.
    const order = new Map(settings.rotation.map((id, i) => [id, i]));
    activeTemplates.sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));

    return { settings, templates: activeTemplates, exerciseById, nextTemplateId, inProgress, doneToday, sessions: live };
  });
}
