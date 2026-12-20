import { useState } from 'react';
import { askNotificationPermission, notificationsSupported } from '../lib/backgroundTimer';

/** Settings row: lets timers show as phone notifications while you're in another app. */
export function TimerAlertsRow() {
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    notificationsSupported() ? Notification.permission : 'unsupported',
  );
  if (perm === 'unsupported') return null;

  return (
    <div className="mt-2 flex min-h-14 items-center gap-3 rounded-2xl bg-surface px-4 py-2">
      <div className="min-w-0 flex-1">
        <div>Alerts in other apps</div>
        <div className="text-xs text-muted">
          {perm === 'granted'
            ? 'On: timers show as a notification and beep when you switch apps.'
            : perm === 'denied'
              ? "Blocked. In Chrome: ⋮ → Settings → Site settings → Notifications, and allow this app."
              : 'Show timers as a notification when you switch apps.'}
        </div>
      </div>
      {perm === 'default' && (
        <button
          type="button"
          onClick={async () => setPerm(await askNotificationPermission())}
          className="h-10 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"
        >
          Turn on
        </button>
      )}
    </div>
  );
}
