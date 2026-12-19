import { useState, type ReactNode } from "react";
import {
  ConfigError,
  OWN_PROJECT_RULES,
  getOwnConfig,
  parseFirebaseConfig,
} from "../sync/backend";
import { loadSyncEngine } from "../sync/status";
import { PageHeader, SectionTitle } from "../components/ui";

const APP_DOMAIN = location.hostname || "guymeir8.github.io";

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="rounded-2xl bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
          {n}
        </span>
        <h3 className="font-semibold">{title}</h3>
      </div>
      <div className="mt-2 space-y-1.5 text-sm text-muted [&_b]:font-medium [&_b]:text-fg">
        {children}
      </div>
    </li>
  );
}

function CopyBox({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-2">
      <pre className="overflow-x-auto rounded-xl bg-surface-2 p-3 text-xs leading-5 text-fg">
        {text}
      </pre>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Clipboard not available: the text can still be selected by hand.
          }
        }}
        className="mt-1 h-9 text-sm font-medium text-accent"
      >
        {copied ? "Copied" : `Copy ${label}`}
      </button>
    </div>
  );
}

/**
 * Lets someone back up to their own Firebase project instead of the
 * default one: a step-by-step guide, then paste the config.
 */
export function OwnFirebaseScreen() {
  const current = getOwnConfig();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const connect = async () => {
    setError(null);
    let config;
    try {
      config = parseFirebaseConfig(text);
    } catch (err) {
      setError(
        err instanceof ConfigError
          ? err.message
          : "Could not read that config.",
      );
      return;
    }
    setBusy(true);
    await (await loadSyncEngine()).switchBackend(config); // reloads the app
  };

  const useDefault = async () => {
    setBusy(true);
    await (await loadSyncEngine()).switchBackend(null);
  };

  return (
    <div className="pb-12">
      <PageHeader title="Use your own Firebase" fallback="/settings" />

      <p className="mt-5 text-sm text-muted">
        Firebase is Google's free service that stores your backup. With your own
        project, your workouts are saved in your Google account's Firebase and
        nobody else's. It takes about 10 minutes on a computer, once. It's free:
        never upgrade to the paid "Blaze" plan.
      </p>
      {current && (
        <p className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm">
          This phone uses your Firebase project{" "}
          <b className="font-medium">{current.projectId}</b>.
        </p>
      )}

      <SectionTitle>Set up (on a computer)</SectionTitle>
      <ol className="space-y-2">
        <Step n={1} title="Create a project">
          <p>
            Go to <b>console.firebase.google.com</b>, signed in with your Google
            account. Click <b>Create a project</b>, name it e.g.{" "}
            <b>my-workouts</b>, turn <b>off</b> Google Analytics and Gemini, and
            create it. Firebase may ask you to turn on 2-Step Verification for
            your Google account first.
          </p>
        </Step>
        <Step n={2} title="Register the web app">
          <p>
            On the project page click <b>+ Add app</b> → <b>Web</b> (the{" "}
            <b>&lt;/&gt;</b> icon). Nickname: anything. Leave Firebase Hosting{" "}
            <b>unticked</b>. Click <b>Register app</b>.
          </p>
          <p>
            Copy the whole <b>firebaseConfig</b> block it shows (from{" "}
            <b>const firebaseConfig = {"{"}</b> to <b>{"};"}</b>) and keep it
            for step 6. Skip the "npm install" part.
          </p>
        </Step>
        <Step n={3} title="Turn on Google sign-in">
          <p>
            Left menu: <b>Security</b> → <b>Authentication</b> →{" "}
            <b>Get started</b> → <b>Sign-in method</b> → <b>Google</b> →{" "}
            <b>Enable</b>, pick your email as support email, <b>Save</b>.
          </p>
          <p>
            Then the <b>Settings</b> tab (top of the Authentication page) →{" "}
            <b>Authorized domains</b> → <b>Add domain</b>:
          </p>
          <CopyBox text={APP_DOMAIN} label="address" />
        </Step>
        <Step n={4} title="Create the database">
          <p>
            Left menu: <b>Databases &amp; Storage</b> →{" "}
            <b>Firestore Database</b> → <b>Create database</b>. Edition{" "}
            <b>Standard</b>, ID <b>(default)</b>, the location closest to you,{" "}
            <b>Start in production mode</b>. Leave backups off. <b>Create</b>.
          </p>
        </Step>
        <Step n={5} title="Protect the data">
          <p>
            In the database, open the <b>Rules</b> tab, replace everything with
            this, and click <b>Publish</b>. It lets each signed-in person see
            only their own data.
          </p>
          <CopyBox text={OWN_PROJECT_RULES} label="rules" />
        </Step>
        <Step n={6} title="Connect this phone">
          <p>
            Paste the <b>firebaseConfig</b> block from step 2 below and tap{" "}
            <b>Connect</b>. Then sign in with Google in Settings. Do this on
            each of your phones. You can send the block to yourself by email or
            chat.
          </p>
        </Step>
      </ol>

      <SectionTitle>Your firebaseConfig</SectionTitle>
      <textarea
        autoComplete="off"
        aria-label="Firebase config"
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={7}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder={
          'const firebaseConfig = {\n  apiKey: "…",\n  authDomain: "…",\n  projectId: "…",\n  …\n};'
        }
        className="w-full resize-none rounded-2xl border border-edge bg-surface-2 px-4 py-3 font-mono text-xs leading-5 placeholder:text-muted focus:border-accent focus:outline-none"
      />
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      <button
        type="button"
        disabled={!text.trim() || busy}
        onClick={connect}
        className="mt-3 h-14 w-full rounded-2xl bg-accent text-base font-semibold text-accent-fg disabled:opacity-40"
      >
        {busy ? "Connecting…" : "Connect"}
      </button>
      <p className="mt-2 text-xs text-muted">
        Your workouts on this phone are kept and upload to your project after
        you sign in. The app restarts.
      </p>

      {current && (
        <>
          <SectionTitle>Default backup</SectionTitle>
          <button
            type="button"
            disabled={busy}
            onClick={useDefault}
            className="h-12 w-full rounded-2xl bg-surface font-medium text-muted active:bg-surface-2"
          >
            Stop using my own Firebase
          </button>
          <p className="mt-2 text-xs text-muted">
            Switches this phone back to the default backup (invited accounts
            only).
          </p>
        </>
      )}
    </div>
  );
}
