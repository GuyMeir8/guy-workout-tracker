import { useLiveQuery } from 'dexie-react-hooks';
import type { ReactNode } from 'react';
import { db } from '../db/db';
import { updateSettings, useSettings } from '../hooks/useAppData';
import { WEEKDAY_SHORT } from '../domain/dates';
import type { Theme, Weekday } from '../domain/types';
import { MinusIcon, PlusIcon } from '../components/icons';
import { SyncCard } from '../components/SyncCard';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-xs font-semibold tracking-widest text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

export function SettingsScreen() {
  const settings = useSettings();
  const templates = useLiveQuery(() => db.templates.toArray());
  if (!settings) return null;

  const toggleDay = (d: Weekday) => {
    const days = settings.trainingDays.includes(d)
      ? settings.trainingDays.filter((x) => x !== d)
      : [...settings.trainingDays, d].sort((a, b) => a - b);
    updateSettings({ trainingDays: days });
  };

  const setRest = (sec: number) => updateSettings({ restTimerSec: Math.min(600, Math.max(15, sec)) });
  const codeOf = (id: string) => templates?.find((t) => t.id === id)?.code ?? '?';

  return (
    <div className="animate-rise-in">
      <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>

      <Section title="Backup & sync">
        <SyncCard />
      </Section>

      <Section title="Appearance">
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
          {(['dark', 'light'] as Theme[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => updateSettings({ theme: t })}
              className={`h-12 rounded-xl text-sm font-medium capitalize transition-colors ${
                settings.theme === t ? 'bg-surface-2 text-fg' : 'text-muted'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </Section>

      <Section title="Training days">
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAY_SHORT.map((label, i) => {
            const on = settings.trainingDays.includes(i as Weekday);
            return (
              <button
                key={label}
                type="button"
                aria-pressed={on}
                onClick={() => toggleDay(i as Weekday)}
                className={`h-12 rounded-xl text-xs font-semibold transition-colors ${
                  on ? 'bg-accent text-accent-fg' : 'bg-surface text-muted'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted">Other days show as rest days. You can still train on them.</p>
      </Section>

      <Section title="Rest timer">
        <div className="flex items-center justify-between rounded-2xl bg-surface p-2">
          <button
            type="button"
            aria-label="Shorter"
            onClick={() => setRest(settings.restTimerSec - 15)}
            className="grid h-12 w-12 place-items-center rounded-xl bg-surface-2 active:bg-line"
          >
            <MinusIcon />
          </button>
          <span className="text-lg font-semibold tabular-nums">{settings.restTimerSec} s</span>
          <button
            type="button"
            aria-label="Longer"
            onClick={() => setRest(settings.restTimerSec + 15)}
            className="grid h-12 w-12 place-items-center rounded-xl bg-surface-2 active:bg-line"
          >
            <PlusIcon />
          </button>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.restTimerAuto ?? true}
          onClick={() => updateSettings({ restTimerAuto: !(settings.restTimerAuto ?? true) })}
          className="mt-2 flex h-14 w-full items-center justify-between rounded-2xl bg-surface px-4 text-left"
        >
          <span>Start automatically after each set</span>
          <span
            className={`relative h-7 w-12 rounded-full transition-colors ${
              (settings.restTimerAuto ?? true) ? 'bg-accent' : 'bg-line'
            }`}
          >
            <span
              className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                (settings.restTimerAuto ?? true) ? 'translate-x-5' : ''
              }`}
            />
          </span>
        </button>
      </Section>

      <Section title="Rotation">
        <p className="rounded-2xl bg-surface px-4 py-3.5 font-medium tracking-wide">
          {settings.rotation.map(codeOf).join('  →  ')}
        </p>
        <p className="mt-2 text-xs text-muted">Editing workouts, exercises and the rotation arrives in phase 4.</p>
      </Section>
    </div>
  );
}
