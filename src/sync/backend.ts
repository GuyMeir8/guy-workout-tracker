import { firebaseConfig as defaultConfig } from './firebaseConfig';

/**
 * Which Firebase project this device syncs with.
 *
 * - Default: the app owner's project. Its security rules only accept
 *   invited Google accounts.
 * - Own: a project the person created themselves; its config is pasted in
 *   Settings and stored on this device only (localStorage).
 */

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const KEY = 'guy.sync.ownFirebaseConfig';

export function getOwnConfig(): FirebaseWebConfig | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as FirebaseWebConfig) : null;
  } catch {
    return null;
  }
}

export function setOwnConfig(config: FirebaseWebConfig | null) {
  if (config) localStorage.setItem(KEY, JSON.stringify(config));
  else localStorage.removeItem(KEY);
}

/** The config to connect with on this device. */
export function activeConfig(): { config: FirebaseWebConfig; own: boolean } {
  const own = getOwnConfig();
  return own ? { config: own, own: true } : { config: defaultConfig, own: false };
}

export class ConfigError extends Error {}

/**
 * Reads the `firebaseConfig` block copied from the Firebase console
 * (`const firebaseConfig = { apiKey: "...", ... };`) or the same as JSON.
 */
export function parseFirebaseConfig(text: string): FirebaseWebConfig {
  const fields: Record<string, string> = {};
  for (const m of text.matchAll(/["']?(\w+)["']?\s*:\s*["']([^"'\n]+)["']/g)) fields[m[1]] = m[2].trim();

  const missing = ['apiKey', 'authDomain', 'projectId', 'appId'].filter((k) => !fields[k]);
  if (missing.length === 4) {
    throw new ConfigError("That doesn't look like a Firebase config. Copy the whole firebaseConfig block from the Firebase console.");
  }
  if (missing.length) throw new ConfigError(`The config is missing: ${missing.join(', ')}. Copy the whole block.`);
  if (!/^[a-z0-9-]{4,40}$/.test(fields.projectId)) throw new ConfigError('The projectId in the config looks wrong.');

  const config: FirebaseWebConfig = {
    apiKey: fields.apiKey,
    authDomain: fields.authDomain,
    projectId: fields.projectId,
    appId: fields.appId,
  };
  if (fields.storageBucket) config.storageBucket = fields.storageBucket;
  if (fields.messagingSenderId) config.messagingSenderId = fields.messagingSenderId;
  return config;
}

/** Security rules for a person's own project: each signed-in account sees only its own data. */
export const OWN_PROJECT_RULES = `rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}`;
