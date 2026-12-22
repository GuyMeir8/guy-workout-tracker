import { Dexie, type EntityTable } from 'dexie';
import type {
  Activity,
  Exercise,
  Session,
  Settings,
  StepsEntry,
  WeightEntry,
  WorkoutTemplate,
} from '../domain/types';
import { installSyncTracking } from './syncTracking';

/**
 * Local IndexedDB database. Its name (and the "guy." localStorage keys) must
 * differ from the original workout-tracker app: both are served from the same
 * origin, so equal names would mix the two apps' data.
 *
 * Sets are stored inside their session record rather than in a table of
 * their own: a session is always read and saved as a whole, autosave stays
 * a single write, and the data volume (a few sessions a week) is small.
 */
export class WorkoutDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  templates!: EntityTable<WorkoutTemplate, 'id'>;
  sessions!: EntityTable<Session, 'id'>;
  activities!: EntityTable<Activity, 'id'>;
  weights!: EntityTable<WeightEntry, 'id'>;
  steps!: EntityTable<StepsEntry, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor(name = 'guy-workout-tracker') {
    super(name);
    this.version(1).stores({
      exercises: 'id, name',
      templates: 'id',
      sessions: 'id, date, templateId, status, startedAt',
      activities: 'id, date, typeId',
      weights: 'id, &date',
      settings: 'id',
    });
    // v2: daily step counts.
    this.version(2).stores({ steps: 'id, &date' });
    installSyncTracking(this);
  }
}

export const db = new WorkoutDB();

/** Bumped when the export/import JSON format changes. */
export const SCHEMA_VERSION = 1;
