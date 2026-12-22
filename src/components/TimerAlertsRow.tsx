import { useEffect, useState } from 'react';
import { askNotificationPermission, notificationsSupported, readNotificationPermission } from '../lib/backgroundTimer';

type Perm = NotificationPermission | 'unsupported';
const current = (): Perm => (notificationsSupported() ? Notification.permission : 'unsupported');
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const isSamsung = () => /SamsungBrowser/.test(navigator.userAgent);

/** How to allow notifications by hand, for when the phone shows no prompt. */
function manualSteps() {
  if (isSamsung())
    return 'Open Samsung Internet → ≡ menu → Settings → Sites and downloads (or Privacy) → Site permissions → Notifications, and allow this site. Also check phone Settings → Apps → Samsung Internet → Notifications is on. Then close and reopen this app.';
  return isApple()
    ? 'Open the iPhone Settings app → Notifications → this app → turn on Allow Notifications.'
    : 'Open the app in Chrome, tap the icon left of the address → Permissions (or Site settings) → Notifications → Allow. Then come back here.';
}

/** Settings row: lets timers show as phone notifications while you're in another app. */
export function TimerAlertsRow() {
  const [perm, setPerm] = useState<Perm>(current);
  const [asking, setAsking] = useState(false);
  // The phone answered without showing a prompt (it can quietly refuse to ask).
  const [noPrompt, setNoPrompt] = useState(false);

  // Pick up a change made in the phone's settings when coming back to the app.
  useEffect(() => {
    const refresh = () => void readNotificationPermission().then(setPerm);
    refresh();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  if (perm === 'unsupported') return null;

  async function turnOn() {
    setAsking(true);
    const result = await askNotificationPermission();
    setAsking(false);
    setPerm(result);
    setNoPrompt(result === 'default');
  }

  return (
    <div className="mt-2 flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-4 py-2">
      <div className="min-w-0 flex-1">
        <div>Alerts in other apps</div>
        <div className="text-xs text-muted">
          {perm === 'granted'
            ? 'On: timers show as a notification and beep when you switch apps.'
            : perm === 'denied'
              ? `Blocked. ${manualSteps()}`
              : noPrompt
                ? `Your phone didn't show the question. ${manualSteps()}`
                : 'Show timers as a notification when you switch apps.'}
        </div>
      </div>
      {perm === 'default' && (
        <button
          type="button"
          onClick={turnOn}
          disabled={asking}
          className="h-10 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg active:opacity-70 disabled:opacity-60"
        >
          {asking ? 'Asking…' : noPrompt ? 'Try again' : 'Turn on'}
        </button>
      )}
    </div>
  );
}
