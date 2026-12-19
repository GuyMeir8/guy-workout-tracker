import { useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { Plus, X } from "lucide-react";
import { updateSettings, useSettings } from "../hooks/useAppData";
import {
  ACTIVITY_TYPES,
  customToType,
  registerCustomActivityTypes,
  STRENGTH_CARD,
  todayCards,
  type ActivityType,
} from "../domain/activities";
import { moveItem } from "../domain/editing";
import { newId } from "../domain/ids";
import type { CustomActivityType } from "../domain/types";
import { Sheet } from "../components/Sheet";
import {
  MoveButtons,
  PageHeader,
  SectionTitle,
  useGoBack,
} from "../components/ui";
import { ActivityIcon, PICKABLE_ICONS } from "../components/activityIcons";

interface Draft {
  cards: string[];
  custom: CustomActivityType[];
}

const STRENGTH: Pick<ActivityType, "id" | "name" | "icon"> = {
  id: STRENGTH_CARD,
  name: "Resistance training",
  icon: "strength",
};

function IconTile({ icon, strength }: { icon: string; strength?: boolean }) {
  const color = strength ? "var(--chart-workout)" : "var(--chart-activity)";
  return (
    <span
      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
      style={{
        background: `color-mix(in srgb, ${color} 18%, transparent)`,
        color,
      }}
    >
      <ActivityIcon icon={icon} size={22} />
    </span>
  );
}

/** Choose, order and create the cards on the Today screen. Changes apply on Save. */
export function TodayCardsScreen() {
  const settings = useSettings();
  const goBack = useGoBack("/");
  const [draft, setDraft] = useState<Draft | null>(null);
  const saved = useRef<Draft | null>(null);
  const leaving = useRef(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (draft || !settings) return;
    const d = {
      cards: todayCards(settings.todayCards),
      custom: settings.customActivities ?? [],
    };
    saved.current = d;
    setDraft(d);
  }, [settings, draft]);

  const dirty =
    !!draft && JSON.stringify(draft) !== JSON.stringify(saved.current);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      !leaving.current &&
      currentLocation.pathname !== nextLocation.pathname,
  );

  if (!draft) return null;

  const types = [
    STRENGTH,
    ...ACTIVITY_TYPES,
    ...draft.custom.map(customToType),
  ];
  const byId = new Map(types.map((t) => [t.id, t]));
  const available = types.filter((t) => !draft.cards.includes(t.id));

  const persist = async () => {
    registerCustomActivityTypes(draft.custom);
    await updateSettings({
      todayCards: draft.cards,
      customActivities: draft.custom,
    });
  };
  const save = async () => {
    await persist();
    leaving.current = true;
    saved.current = draft;
    goBack();
  };

  return (
    <div className="pb-32">
      <PageHeader title="Today cards" fallback="/" />

      <SectionTitle>On the Today screen</SectionTitle>
      <ul className="space-y-2">
        {draft.cards.map((id, i) => {
          const t = byId.get(id);
          if (!t) return null;
          return (
            <li
              key={id}
              className="flex min-h-16 items-center gap-3 rounded-2xl bg-surface py-2 pr-1 pl-3"
            >
              <IconTile icon={t.icon} strength={id === STRENGTH_CARD} />
              <span className="min-w-0 flex-1 truncate font-medium">
                {t.name}
              </span>
              <MoveButtons
                label={t.name}
                onUp={
                  i > 0
                    ? () =>
                        setDraft({
                          ...draft,
                          cards: moveItem(draft.cards, i, i - 1),
                        })
                    : undefined
                }
                onDown={
                  i < draft.cards.length - 1
                    ? () =>
                        setDraft({
                          ...draft,
                          cards: moveItem(draft.cards, i, i + 1),
                        })
                    : undefined
                }
              />
              <button
                type="button"
                aria-label={`Remove ${t.name}`}
                disabled={draft.cards.length === 1}
                onClick={() =>
                  setDraft({
                    ...draft,
                    cards: draft.cards.filter((c) => c !== id),
                  })
                }
                className="grid h-10 w-10 place-items-center rounded-lg text-muted active:bg-line disabled:opacity-25"
              >
                <X size={18} />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-muted">
        Removing a card only hides it. Everything you logged stays in your
        history.
      </p>

      <SectionTitle>Add a card</SectionTitle>
      <ul className="space-y-2">
        {available.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              onClick={() =>
                setDraft({ ...draft, cards: [...draft.cards, t.id] })
              }
              className="flex min-h-16 w-full items-center gap-3 rounded-2xl bg-surface py-2 pr-4 pl-3 text-left active:bg-surface-2"
            >
              <IconTile icon={t.icon} strength={t.id === STRENGTH_CARD} />
              <span className="min-w-0 flex-1 truncate font-medium">
                {t.name}
              </span>
              <Plus size={20} className="text-accent" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setCreating(true)}
        className="mt-2 h-12 w-full rounded-2xl border border-dashed border-edge font-medium text-muted active:bg-surface"
      >
        + New activity type
      </button>
      <p className="mt-2 text-xs text-muted">
        For example Bouldering, Cycling or Swimming.
      </p>

      <div
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-bg/90 backdrop-blur-md"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto max-w-md px-5 py-3">
          <button
            type="button"
            disabled={!dirty}
            onClick={save}
            className="h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg disabled:opacity-40"
          >
            Save
          </button>
        </div>
      </div>

      <NewTypeSheet
        open={creating}
        taken={types.map((t) => t.name.toLowerCase())}
        onClose={() => setCreating(false)}
        onCreate={(c) => {
          setDraft({
            cards: [...draft.cards, c.id],
            custom: [...draft.custom, c],
          });
          setCreating(false);
        }}
      />

      <Sheet
        open={blocker.state === "blocked"}
        title="Leave without saving?"
        onClose={() => blocker.reset?.()}
      >
        <div className="grid gap-2">
          <button
            type="button"
            onClick={async () => {
              await persist();
              blocker.proceed?.();
            }}
            className="h-12 rounded-xl bg-accent font-semibold text-accent-fg"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => blocker.proceed?.()}
            className="h-12 rounded-xl bg-surface-2 font-medium text-red-400"
          >
            Discard
          </button>
          <button
            type="button"
            onClick={() => blocker.reset?.()}
            className="h-12 rounded-xl font-medium text-muted"
          >
            Keep editing
          </button>
        </div>
      </Sheet>
    </div>
  );
}

function NewTypeSheet({
  open,
  taken,
  onClose,
  onCreate,
}: {
  open: boolean;
  taken: string[];
  onClose: () => void;
  onCreate: (c: CustomActivityType) => void;
}) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("climb");
  const [distance, setDistance] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setIcon("climb");
      setDistance(false);
    }
  }, [open]);

  const clean = name.trim();
  const duplicate = taken.includes(clean.toLowerCase());

  return (
    <Sheet open={open} title="New activity type" onClose={onClose}>
      <label className="block">
        <span className="mb-1.5 block text-sm text-muted">Name</span>
        <input
          autoComplete="off"
          value={name}
          maxLength={30}
          placeholder="e.g. Bouldering"
          onChange={(e) => setName(e.target.value)}
          className="h-12 w-full rounded-xl border border-edge bg-surface-2 px-3 text-base placeholder:text-muted focus:border-accent focus:outline-none"
        />
      </label>
      {duplicate && (
        <p className="mt-1 text-sm text-red-400">
          There's already a card with this name.
        </p>
      )}

      <span className="mt-4 mb-1.5 block text-sm text-muted">Icon</span>
      <div className="grid grid-cols-7 gap-1.5">
        {PICKABLE_ICONS.map((k) => (
          <button
            key={k}
            type="button"
            aria-label={`Icon ${k}`}
            aria-pressed={icon === k}
            onClick={() => setIcon(k)}
            className={`grid aspect-square place-items-center rounded-xl border ${
              icon === k
                ? "border-activity bg-surface-2 text-activity"
                : "border-edge text-muted"
            }`}
          >
            <ActivityIcon icon={k} size={22} />
          </button>
        ))}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={distance}
        onClick={() => setDistance(!distance)}
        className="mt-4 flex h-14 w-full items-center justify-between rounded-2xl border border-edge px-4 text-left"
      >
        <span>Log distance (km) and pace</span>
        <span
          className={`relative h-7 w-12 rounded-full transition-colors ${distance ? "bg-accent" : "bg-line"}`}
        >
          <span
            className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${distance ? "translate-x-5" : ""}`}
          />
        </span>
      </button>

      <button
        type="button"
        disabled={!clean || duplicate}
        onClick={() =>
          onCreate({ id: `custom-${newId()}`, name: clean, icon, distance })
        }
        className="mt-5 h-12 w-full rounded-xl bg-accent font-semibold text-accent-fg disabled:opacity-40"
      >
        Add card
      </button>
    </Sheet>
  );
}
