import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./feedback', () => ({ startKeepAwake: () => {}, stopKeepAwake: () => {} }));

interface Shown {
  title: string;
  data?: { countdown?: boolean };
  close: () => void;
}

let shown: Shown | null;
let showDelay: number;
let doc: { hidden: boolean; baseURI: string; addEventListener: (type: string, fn: () => void) => void };
let onVisibility: () => void;

const note = (title: string, data?: Shown['data']): Shown => {
  const n: Shown = { title, data, close: () => { if (shown === n) shown = null; } };
  return n;
};
const setHidden = (hidden: boolean) => {
  doc.hidden = hidden;
  onVisibility();
};
const rest = (sec: number) => ({ label: 'Rest', endsAt: Date.now() + sec * 1000, doneTitle: 'Go', doneBody: '' });
const load = () => import('./backgroundTimer');

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  shown = null;
  showDelay = 0;
  doc = { hidden: false, baseURI: 'https://x.test/', addEventListener: (_t, fn) => { onVisibility = fn; } };
  const reg = {
    scope: 'https://x.test/',
    showNotification: async (title: string, o: { data?: Shown['data'] }) => {
      if (showDelay) await new Promise((r) => setTimeout(r, showDelay));
      shown = note(title, o.data);
    },
    getNotifications: async () => (shown ? [shown] : []),
  };
  const Notification = { permission: 'granted' };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Notification', Notification);
  vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => reg } });
  vi.stubGlobal('window', {
    Notification,
    setTimeout: (f: () => void, ms: number) => setTimeout(f, ms),
    clearTimeout: (id: number) => clearTimeout(id),
    setInterval: (f: () => void, ms: number) => setInterval(f, ms),
    clearInterval: (id: number) => clearInterval(id),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('timer notification', () => {
  it('counts down in another app and goes away on return', async () => {
    const m = await load();
    m.setBackgroundTimer(rest(90));
    setHidden(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(shown?.title).toBe('1:25 rest left');
    setHidden(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(shown).toBeNull();
  });

  it('removes an update that lands after you are back', async () => {
    const m = await load();
    m.setBackgroundTimer(rest(90));
    showDelay = 300;
    setHidden(true);
    await vi.advanceTimersByTimeAsync(3100); // an update is on its way
    setHidden(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(shown).toBeNull();
  });

  it('removes one left over from last time when the app opens', async () => {
    shown = note('1:15 rest left');
    await load();
    await vi.advanceTimersByTimeAsync(10);
    expect(shown).toBeNull();
  });

  it('keeps the done alert, but not a countdown, when the timer is cleared in another app', async () => {
    const m = await load();
    m.setBackgroundTimer(rest(3));
    setHidden(true);
    await vi.advanceTimersByTimeAsync(3500);
    m.setBackgroundTimer(null);
    await vi.advanceTimersByTimeAsync(10);
    expect(shown?.title).toBe('Go');
    m.setBackgroundTimer(rest(60));
    await vi.advanceTimersByTimeAsync(1100);
    expect(shown?.title).toContain('rest left');
    m.setBackgroundTimer(null);
    await vi.advanceTimersByTimeAsync(10);
    expect(shown).toBeNull();
  });
});
