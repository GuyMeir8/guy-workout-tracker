import type { Activity } from './types';

/**
 * Activity types live in code: to add one (e.g. cycling), add an entry here.
 * Type-specific values are stored in `Activity.data` under each field's key.
 */
export interface ActivityField {
  key: string;
  label: string;
  kind: 'number' | 'text';
  unit?: string;
  /** Text fields: quick picks. */
  suggestions?: string[];
}

export interface ActivityType {
  id: string;
  name: string;
  fields: ActivityField[];
  /** Short details for lists, e.g. "5.2 km · 6:10 /km". */
  details: (a: Pick<Activity, 'durationSec' | 'data'>) => string[];
}

export const ACTIVITY_TYPES: ActivityType[] = [
  {
    id: 'run',
    name: 'Running',
    fields: [{ key: 'distanceKm', label: 'Distance', kind: 'number', unit: 'km' }],
    details: (a) => {
      const km = num(a.data.distanceKm);
      const pace = paceSecPerKm(a.durationSec, km);
      return [km ? `${formatKm(km)} km` : null, pace ? `${formatPace(pace)} /km` : null].filter(Boolean) as string[];
    },
  },
  {
    id: 'yoga',
    name: 'Yoga',
    fields: [
      {
        key: 'style',
        label: 'Style',
        kind: 'text',
        suggestions: ['Vinyasa', 'Hatha', 'Yin', 'Power', 'Ashtanga', 'Stretching'],
      },
    ],
    details: (a) => (typeof a.data.style === 'string' && a.data.style ? [a.data.style] : []),
  },
];

export function activityType(id: string): ActivityType {
  return ACTIVITY_TYPES.find((t) => t.id === id) ?? { id, name: id, fields: [], details: () => [] };
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

export function paceSecPerKm(durationSec: number, km: number | null): number | null {
  return km && durationSec > 0 ? durationSec / km : null;
}

/** 370 → "6:10" */
export function formatPace(secPerKm: number): string {
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function formatKm(km: number): string {
  return String(Math.round(km * 100) / 100);
}

/** 1500 → "25 min", 3930 → "1 h 5 min", 95 → "1 min 35 s" */
export function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return m ? `${h} h ${m} min` : `${h} h`;
  if (m < 10 && s) return m ? `${m} min ${s} s` : `${s} s`;
  return `${m} min`;
}

/** "Running", "Yoga · Vinyasa" etc. are built from the type name and details. */
export function activitySummary(a: Pick<Activity, 'typeId' | 'durationSec' | 'data'>): { title: string; details: string } {
  const t = activityType(a.typeId);
  return { title: t.name, details: [formatDuration(a.durationSec), ...t.details(a)].join(' · ') };
}
