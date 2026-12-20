/**
 * Keeps a running timer visible while you are in another app: a phone
 * notification that counts down ("Rest · 1:23"), replaced by an alert
 * ("Rest done – go!") with sound and vibration when it ends.
 *
 * The countdown notification only appears while the app is in the
 * background and is removed when you come back. Needs notification
 * permission (asked from the rest timer or Settings).
 */
import { formatClock } from '../hooks/useNow';

export interface BackgroundTimer {
  /** Shown before the time left, e.g. "Rest". */
  label: string;
  /** When it ends (ms since epoch). */
  endsAt: number;
  doneTitle: string;
  doneBody: string;
  /** Seconds before the end for a heads-up alert (with sound) while in another app. */
  warnBefore?: number;
}

const TAG = 'workout-timer';
let current: BackgroundTimer | null = null;
let ticker = 0;
let ender = 0;
let warner = 0;

export const notificationsSupported = () => typeof window !== 'undefined' && 'Notification' in window;
export const notificationsAllowed = () => notificationsSupported() && Notification.permission === 'granted';

export async function askNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

async function registration() {
  try {
    return (await navigator.serviceWorker?.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

async function show(title: string, options: NotificationOptions & { renotify?: boolean; vibrate?: number[] }) {
  if (!notificationsAllowed()) return;
  const reg = await registration();
  const icon = new URL('pwa-192x192.png', reg?.scope ?? document.baseURI).href;
  const opts = { tag: TAG, icon, ...options };
  try {
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts); // desktop browsers without the service worker (dev)
  } catch {
    // Notifications not possible here; the in-app timer still works.
  }
}

async function closeNotification() {
  const reg = await registration();
  const list = (await reg?.getNotifications({ tag: TAG })) ?? [];
  list.forEach((n) => n.close());
}

function tick() {
  if (!current) return;
  const left = (current.endsAt - Date.now()) / 1000;
  if (left <= 0) return;
  // Time first and short, so it shows even when the phone collapses the notification to one line.
  void show(`${formatClock(left)} ${current.label.toLowerCase()} left`, {
    body: `${formatClock(left)} · tap to go back to your workout`,
    silent: true,
    renotify: false,
    requireInteraction: true,
  });
}

function stopTicking() {
  window.clearInterval(ticker);
  ticker = 0;
}

function startTicking() {
  if (ticker || !current || Date.now() >= current.endsAt) return;
  tick();
  ticker = window.setInterval(tick, 1000);
}

function finish() {
  stopTicking();
  if (!current || !document.hidden) return;
  void show(current.doneTitle, {
    body: current.doneBody,
    silent: false,
    renotify: true,
    vibrate: [300, 120, 300, 120, 300],
  });
}

function warn() {
  if (!current || !document.hidden) return;
  const left = (current.endsAt - Date.now()) / 1000;
  if (left <= 0) return;
  void show(`${formatClock(left)} ${current.label.toLowerCase()} left`, {
    body: `${Math.round(left)} seconds left`,
    silent: false,
    renotify: true,
    vibrate: [80, 60, 80],
    requireInteraction: true,
  });
}

function onVisibility() {
  if (document.hidden) startTicking();
  else {
    stopTicking();
    void closeNotification();
  }
}

if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

/** Sets (or with null, clears) the timer shown while the app is in the background. */
export function setBackgroundTimer(timer: BackgroundTimer | null): void {
  stopTicking();
  window.clearTimeout(ender);
  window.clearTimeout(warner);
  current = timer;
  if (!timer) {
    // Keep a "done" alert that is already showing; remove a countdown.
    if (!document.hidden) void closeNotification();
    return;
  }
  ender = window.setTimeout(finish, Math.max(0, timer.endsAt - Date.now()));
  if (timer.warnBefore) {
    const warnIn = timer.endsAt - timer.warnBefore * 1000 - Date.now();
    if (warnIn > 0) warner = window.setTimeout(warn, warnIn);
  }
  if (document.hidden) startTicking();
}
