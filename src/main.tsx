import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { db } from './db/db';
import { ensureSeeded } from './db/seed';
import { loadSyncEngine, setSyncState } from './sync/status';

// Ask the browser not to evict our data under storage pressure.
navigator.storage?.persist?.().catch(() => {});

// Look for a new version whenever the app comes back to the front, not only
// on a full restart (phones often just resume the app). It is used on next launch.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  navigator.serviceWorker
    ?.getRegistration()
    .then((reg) => reg?.update())
    .catch(() => {});
});

ensureSeeded(db)
  .catch((err) => console.error('Seeding failed', err))
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    // Firebase loads after the first screen is up, so startup stays fast.
    loadSyncEngine()
      .then((m) => m.startSync())
      .catch((err) => {
        console.error('Sync engine failed to load', err);
        setSyncState({ phase: 'error', error: 'Sync could not start. Check your connection and reopen the app.' });
      });
  });
