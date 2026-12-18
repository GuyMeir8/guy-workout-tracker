import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { db } from './db/db';
import { ensureSeeded } from './db/seed';

// Ask the browser not to evict our data under storage pressure.
navigator.storage?.persist?.().catch(() => {});

ensureSeeded(db)
  .catch((err) => console.error('Seeding failed', err))
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
