/**
 * The running rest timer is kept in the phone's storage,
 * so it comes back after the app is refreshed (or you leave the workout and
 * return). Also remembers whether the pop-out timer was open.
 */

export interface StoredRest {
  sessionId: string;
  endsAt: number;
  total: number;
  next?: string;
  /** A short pause to change sides instead of a rest. */
  switching?: boolean;
}

const REST_KEY = 'guy.restTimer.v1';
const PIP_KEY = 'guy.restTimer.pip';

function read(): StoredRest | null {
  try {
    const raw = localStorage.getItem(REST_KEY);
    return raw ? (JSON.parse(raw) as StoredRest) : null;
  } catch {
    return null;
  }
}

/** The saved rest for this workout, if it is still running. */
export function loadRest(sessionId: string, now = Date.now()): StoredRest | null {
  const r = read();
  return r && r.sessionId === sessionId && r.endsAt > now ? r : null;
}

/** Saves the running rest, or clears it (and the pop-out flag) with null. */
export function saveRest(rest: StoredRest | null): void {
  try {
    if (rest) localStorage.setItem(REST_KEY, JSON.stringify(rest));
    else {
      localStorage.removeItem(REST_KEY);
      localStorage.removeItem(PIP_KEY);
    }
  } catch {
    // Storage full or blocked: the timer still works, it just won't survive a refresh.
  }
}

export const popOutWanted = () => {
  try {
    return localStorage.getItem(PIP_KEY) === '1';
  } catch {
    return false;
  }
};

export function setPopOutWanted(on: boolean): void {
  try {
    if (on) localStorage.setItem(PIP_KEY, '1');
    else localStorage.removeItem(PIP_KEY);
  } catch {
    // ignore
  }
}
