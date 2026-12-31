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
import { startKeepAwake, stopKeepAwake } from './feedback';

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
/** Set when the Permissions API says granted although Notification.permission doesn't (seen on some phones). */
let grantedByQuery = false;
export const notificationsAllowed = () =>
  notificationsSupported() && (Notification.permission === 'granted' || grantedByQuery);

/**
 * The permission as the browser reports it now. Also asks the Permissions API,
 * which some phones keep more up to date than Notification.permission.
 */
export async function readNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  const direct = Notification.permission;
  if (direct !== 'default') return direct;
  try {
    const status = await navigator.permissions?.query({ name: 'notifications' as PermissionName });
    if (status?.state === 'granted') {
      grantedByQuery = true;
      return 'granted';
    }
    if (status?.state === 'denied') return 'denied';
  } catch {
    // Permissions API missing: keep what Notification said.
  }
  return direct;
}

/**
 * Asks to show notifications. Some phones never answer the request (no prompt
 * shows and the promise never settles), so this stops waiting after `timeoutMs`
 * and also checks the permission every half second in case it changes meanwhile.
 */
export async function askNotificationPermission(timeoutMs = 8000): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported';
  return new Promise((resolve) => {
    let finished = false;
    const finish = (p: NotificationPermission | 'unsupported') => {
      if (finished) return;
      finished = true;
      clearInterval(poll);
      clearTimeout(limit);
      resolve(p);
    };
    const poll = setInterval(() => {
      void readNotificationPermission().then((p) => p !== 'default' && finish(p));
    }, 500);
    const limit = setTimeout(() => void readNotificationPermission().then(finish), timeoutMs);
    try {
      // Older browsers only take a callback and return nothing.
      const result = Notification.requestPermission((p) => finish(p));
      if (result && typeof result.then === 'function') {
        result.then(finish, () => void readNotificationPermission().then(finish));
      }
    } catch {
      void readNotificationPermission().then(finish);
    }
  });
}

async function registration() {
  try {
    return (await navigator.serviceWorker?.getRegistration()) ?? null;
  } catch {
    return null;
  }
}

/**
 * Shows a notification while `wanted` holds. It is checked again after each
 * wait: you may have come back to the app meanwhile, and a notification that
 * lands after the clean-up would stay on the phone for good.
 */
async function show(
  title: string,
  options: NotificationOptions & { renotify?: boolean; vibrate?: number[] },
  wanted: () => boolean,
) {
  if (!notificationsAllowed()) return;
  const reg = await registration();
  if (!wanted()) return;
  const icon = new URL('pwa-192x192.png', reg?.scope ?? document.baseURI).href;
  const opts = { tag: TAG, icon, ...options };
  try {
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts); // desktop browsers without the service worker (dev)
  } catch {
    // Notifications not possible here; the in-app timer still works.
  }
  if (!document.hidden) await closeNotification();
  else if (!current) await closeNotification(true);
}

/** Removes the timer notification; with `countdownOnly` a "done" alert stays. */
async function closeNotification(countdownOnly = false) {
  try {
    const reg = await registration();
    const list = (await reg?.getNotifications({ tag: TAG })) ?? [];
    // A new timer took over while waiting: the countdown showing is its own.
    if (countdownOnly && current) return;
    list.forEach((n) => {
      if (!countdownOnly || n.data?.countdown) n.close();
    });
  } catch {
    // Nothing to remove.
  }
}

/** Still in another app, with the same timer running. */
const stillCounting = (timer: BackgroundTimer) => () =>
  document.hidden && current === timer && Date.now() < timer.endsAt;

function tick() {
  if (!current) return;
  const left = (current.endsAt - Date.now()) / 1000;
  if (left <= 0) return;
  // Time first and short, so it shows even when the phone collapses the notification to one line.
  void show(`${formatClock(left)} ${current.label.toLowerCase()} left`, {
    body: 'Tap to go back to your workout',
    silent: true,
    renotify: false,
    requireInteraction: true,
    data: { countdown: true },
  }, stillCounting(current));
}

function stopTicking() {
  window.clearInterval(ticker);
  ticker = 0;
  stopKeepAwake();
}

function startTicking() {
  if (ticker || !current || Date.now() >= current.endsAt) return;
  // Keeps the app awake so the countdown (and the end alert) stay on time.
  startKeepAwake();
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
  }, () => document.hidden);
}

function warn() {
  if (!current || !document.hidden) return;
  const left = (current.endsAt - Date.now()) / 1000;
  if (left <= 0) return;
  void show(`${formatClock(left)} ${current.label.toLowerCase()} left`, {
    body: 'Almost done – get ready',
    silent: false,
    renotify: true,
    vibrate: [80, 60, 80],
    requireInteraction: true,
    data: { countdown: true },
  }, stillCounting(current));
}

function onVisibility() {
  if (document.hidden) startTicking();
  else {
    stopTicking();
    void closeNotification();
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', onVisibility);
  // Left over from last time, if the phone closed the app during a timer.
  if (!document.hidden) void closeNotification();
}

/** Sets (or with null, clears) the timer shown while the app is in the background. */
export function setBackgroundTimer(timer: BackgroundTimer | null): void {
  stopTicking();
  window.clearTimeout(ender);
  window.clearTimeout(warner);
  current = timer;
  if (!timer) {
    // Keep a "done" alert that is already showing; remove a countdown.
    void closeNotification(document.hidden);
    return;
  }
  ender = window.setTimeout(finish, Math.max(0, timer.endsAt - Date.now()));
  if (timer.warnBefore) {
    const warnIn = timer.endsAt - timer.warnBefore * 1000 - Date.now();
    if (warnIn > 0) warner = window.setTimeout(warn, warnIn);
  }
  if (document.hidden) startTicking();
}
