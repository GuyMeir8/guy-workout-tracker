import { useState } from 'react';
import { useParams } from 'react-router';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { deleteTemplate, updateTemplate } from '../db/edit';
import { updateSettings } from '../hooks/useAppData';
import {
  addTemplateExercise,
  addWarmup,
  moveTemplateExercise,
  moveWarmup,
  removeTemplateExercise,
  removeWarmup,
  setTemplateTarget,
  toggleInRotation,
  updateWarmup,
} from '../domain/editing';
import { defaultTargetFor } from '../domain/session';
import { formatTarget } from '../domain/format';
import type { WorkoutTemplate } from '../domain/types';
import { ExercisePicker } from '../components/ExercisePicker';
import { Sheet } from '../components/Sheet';
import { TargetEditor } from '../components/TargetEditor';
import { MoveButtons, PageHeader, SectionTitle, SwitchRow, TextInput, useGoBack } from '../components/ui';

const removeButton =
  'grid h-10 w-9 shrink-0 place-items-center rounded-lg text-xl leading-none text-muted active:bg-line active:text-red-400';

/** Edit one workout: name, warm-up, exercises and their targets. */
export function WorkoutEditScreen() {
  const { id = '' } = useParams();
  const goBack = useGoBack('/settings');
  const data = useLiveQuery(async () => {
    const [template, exercises, templates, settings] = await Promise.all([
      db.templates.get(id),
      db.exercises.toArray(),
      db.templates.toArray(),
      db.settings.get('settings'),
    ]);
    return { template, exercises, templates, settings };
  }, [id]);
  const [open, setOpen] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'add' | 'delete' | null>(null);

  if (!data) return null;
  const { template: t, settings } = data;
  if (!t || t.deletedAt) return <PageHeader title="Workout not found" fallback="/settings" />;

  const change = (fn: (x: WorkoutTemplate) => WorkoutTemplate) => void updateTemplate(t.id, fn);
  const exerciseById = new Map(data.exercises.map((e) => [e.id, e]));
  const inRotation = settings?.rotation.includes(t.id) ?? false;

  return (
    <div className="pb-10">
      <PageHeader title={`Workout ${t.code} · ${t.name}`} fallback="/settings" />

      <SectionTitle>Name</SectionTitle>
      <div className="flex gap-2">
        <TextInput
          label="Short code"
          value={t.code}
          required
          maxLength={3}
          onSave={(code) => change((x) => ({ ...x, code: code.toUpperCase() }))}
          className="w-16 shrink-0 text-center font-semibold uppercase"
        />
        <TextInput label="Workout name" value={t.name} required onSave={(name) => change((x) => ({ ...x, name }))} />
      </div>
      <div className="mt-2">
        <SwitchRow
          label="In the rotation"
          hint={inRotation ? 'Suggested on the Today screen in turn' : 'Only started by switching to it'}
          checked={inRotation}
          onChange={() => settings && void updateSettings({ rotation: toggleInRotation(settings.rotation, t.id) })}
        />
      </div>

      <SectionTitle
        action={
          <button type="button" onClick={() => change((x) => addWarmup(x, 'New item'))} className="h-9 text-sm font-medium text-accent">
            + Add
          </button>
        }
      >
        Warm-up
      </SectionTitle>
      {t.warmup.length === 0 && <p className="text-sm text-muted">No warm-up.</p>}
      <ul className="space-y-2">
        {t.warmup.map((w, i) => (
          <li key={w.id} className="flex items-center gap-0.5 rounded-2xl bg-surface p-2">
            <div className="grid min-w-0 flex-1 grid-cols-[1fr_4.25rem] gap-1.5">
              <TextInput
                label="Warm-up item"
                value={w.label}
                required
                onSave={(label) => change((x) => updateWarmup(x, w.id, label, w.detail))}
                className="h-11"
              />
              <TextInput
                label="Amount"
                placeholder="30 s"
                value={w.detail ?? ''}
                onSave={(detail) => change((x) => updateWarmup(x, w.id, w.label, detail))}
                className="h-11 px-1 text-center"
              />
            </div>
            <MoveButtons
              label={w.label}
              onUp={i > 0 ? () => change((x) => moveWarmup(x, w.id, -1)) : undefined}
              onDown={i < t.warmup.length - 1 ? () => change((x) => moveWarmup(x, w.id, 1)) : undefined}
            />
            <button type="button" aria-label={`Remove ${w.label}`} onClick={() => change((x) => removeWarmup(x, w.id))} className={removeButton}>
              ×
            </button>
          </li>
        ))}
      </ul>

      <SectionTitle
        action={
          <button type="button" onClick={() => setSheet('add')} className="h-9 text-sm font-medium text-accent">
            + Add
          </button>
        }
      >
        Exercises
      </SectionTitle>
      {t.exercises.length === 0 && <p className="text-sm text-muted">No exercises yet.</p>}
      <ul className="space-y-2">
        {t.exercises.map((row, i) => {
          const e = exerciseById.get(row.exerciseId);
          if (!e) return null;
          const expanded = open === row.id;
          return (
            <li key={row.id} className="rounded-2xl bg-surface p-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setOpen(expanded ? null : row.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-2 text-left active:bg-surface-2"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{e.name}</span>
                    <span className="block text-sm text-muted tabular-nums">
                      {formatTarget(row.target, e.kind, e.unilateral)}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-medium text-accent">{expanded ? 'Done' : 'Edit'}</span>
                </button>
                <MoveButtons
                  label={e.name}
                  onUp={i > 0 ? () => change((x) => moveTemplateExercise(x, row.id, -1)) : undefined}
                  onDown={i < t.exercises.length - 1 ? () => change((x) => moveTemplateExercise(x, row.id, 1)) : undefined}
                />
                <button
                  type="button"
                  aria-label={`Remove ${e.name}`}
                  onClick={() => change((x) => removeTemplateExercise(x, row.id))}
                  className={removeButton}
                >
                  ×
                </button>
              </div>
              {expanded && (
                <div className="px-2 pt-2 pb-1">
                  <p className="mb-2 text-sm text-muted">Target{e.unilateral ? ' per side' : ''}</p>
                  <TargetEditor
                    label={`${e.name} target`}
                    value={row.target}
                    step={e.kind === 'hold' ? 5 : 1}
                    unit={e.kind === 'hold' ? 's' : undefined}
                    onChange={(target) => change((x) => setTemplateTarget(x, row.id, target))}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() => setSheet('delete')}
        className="mt-10 h-12 w-full rounded-2xl bg-surface font-medium text-red-400 active:bg-surface-2"
      >
        Delete workout
      </button>

      <Sheet open={sheet === 'add'} title={`Add to workout ${t.code}`} onClose={() => setSheet(null)}>
        <ExercisePicker
          exercises={data.exercises}
          exclude={new Set(t.exercises.map((r) => r.exerciseId))}
          onPick={(e) => {
            change((x) => addTemplateExercise(x, e.id, defaultTargetFor(e, data.templates)));
            setSheet(null);
          }}
        />
        <p className="mt-3 text-xs text-muted">Missing one? Create it in Settings → Exercises.</p>
      </Sheet>

      <Sheet open={sheet === 'delete'} title={`Delete workout ${t.code}?`} onClose={() => setSheet(null)}>
        <p className="text-sm text-muted">It's removed from the rotation. Workouts you already logged stay in History.</p>
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setSheet(null)} className="h-12 rounded-xl bg-surface-2 font-medium">
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              await deleteTemplate(t.id);
              goBack();
            }}
            className="h-12 rounded-xl bg-red-500/90 font-semibold text-white"
          >
            Delete
          </button>
        </div>
      </Sheet>
    </div>
  );
}
