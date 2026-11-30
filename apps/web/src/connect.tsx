import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  LIVE_MODULES,
  MODULE_LABELS,
  type ConnectionInfo,
  type ConnectionProblem,
  type ModuleKey,
  type PortList,
} from "@d2/shared";
import { useApp } from "./state";
import { Badge, Button, Spinner } from "./components/common";
import { IconCar, IconCheck, IconClose } from "./icons";

/* ------------------------------------------------------------------ state -- */

interface ConnectState {
  conn: ConnectionInfo | null;
  wizardOpen: boolean;
  openWizard: () => void;
  closeWizard: () => void;
}

const Ctx = createContext<ConnectState | null>(null);
const PREF_KEY = "d2-connect";

interface Prefs {
  module: ModuleKey;
  port: string | null;
}
function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}") as Partial<Prefs>;
    return { module: p.module && LIVE_MODULES.includes(p.module) ? p.module : "motor", port: p.port ?? null };
  } catch {
    return { module: "motor", port: null };
  }
}

/** Tracks the car connection (demo / connecting / connected / lost) and owns the wizard. */
export function ConnectProvider({ children }: { children: ReactNode }) {
  const { backend } = useApp();
  const [conn, setConn] = useState<ConnectionInfo | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  useEffect(() => backend.subscribeConnection(setConn), [backend]);
  const value: ConnectState = {
    conn,
    wizardOpen,
    openWizard: useCallback(() => setWizardOpen(true), []),
    closeWizard: useCallback(() => setWizardOpen(false), []),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConnect(): ConnectState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useConnect must be used within ConnectProvider");
  return v;
}

/* ----------------------------------------------------------------- wizard -- */

const MODULE_HELP: Record<string, string> = {
  motor: "Engine data, fault codes, injector & output tests. Engine may be running.",
  slabs: "ABS, traction & self-levelling suspension. Keep the car stationary.",
};

/**
 * "Connect car" — a guided, plain-English flow: what to plug in, which module, then a live
 * checklist (cable → port → powered by the car → module) that stops at the first problem
 * and says exactly how to fix it.
 */
export function ConnectWizard({ onConnected }: { onConnected?: () => void }) {
  const { backend } = useApp();
  const { conn, closeWizard } = useConnect();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [ports, setPorts] = useState<PortList | null>(null);
  const [loadingPorts, setLoadingPorts] = useState(false);
  const [started, setStarted] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const savePrefs = (p: Prefs) => {
    setPrefs(p);
    localStorage.setItem(PREF_KEY, JSON.stringify(p));
  };

  const refresh = useCallback(async () => {
    setLoadingPorts(true);
    try {
      setPorts(await backend.listPorts());
    } catch {
      setPorts(null);
    } finally {
      setLoadingPorts(false);
    }
  }, [backend]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // pick a port: remembered one if still present, else the recommended one
  const available = ports?.ports ?? [];
  const chosen =
    (prefs.port && available.some((p) => p.device === prefs.port) ? prefs.port : null) ?? ports?.recommended ?? null;

  const start = async () => {
    setStartError(null);
    const r = await backend.connect(chosen, prefs.module);
    if (!r.ok) setStartError(r.error ?? "Couldn't start");
    else setStarted(true);
  };

  const running = started && conn?.state === "connecting";
  const showProgress = started || conn?.state === "connected" || conn?.state === "lost";

  // close on Escape (not while a wake-up is in flight — that would hide progress)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !running && closeWizard();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, closeWizard]);

  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/60 p-4" role="dialog" aria-modal aria-labelledby="connect-title">
      <div className="w-full max-w-xl rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-info"><IconCar size={32} /></span>
            <h2 id="connect-title" className="text-2xl font-bold">Connect your Discovery</h2>
          </div>
          <button onClick={closeWizard} disabled={running} aria-label="Close" className="rounded-xl p-2 text-ink-dim active:bg-surface-2 disabled:opacity-30">
            <IconClose size={20} />
          </button>
        </div>

        {!showProgress ? (
          <Prepare
            prefs={prefs}
            setModule={(m) => savePrefs({ ...prefs, module: m })}
            setPort={(p) => savePrefs({ ...prefs, port: p })}
            ports={ports}
            chosen={chosen}
            loadingPorts={loadingPorts}
            refresh={refresh}
          />
        ) : (
          <Progress conn={conn} />
        )}

        {startError && <p className="mt-4 text-sm font-semibold text-danger">{startError}</p>}

        <Footer
          conn={conn}
          showProgress={showProgress}
          canStart={!!chosen && !loadingPorts}
          onStart={start}
          onBack={() => {
            setStarted(false);
            void refresh();
          }}
          onDisconnect={async () => {
            await backend.disconnect();
            setStarted(false);
            void refresh();
          }}
          onDone={() => {
            closeWizard();
            onConnected?.();
          }}
        />
      </div>
    </div>
  );
}

function Prepare({
  prefs,
  setModule,
  setPort,
  ports,
  chosen,
  loadingPorts,
  refresh,
}: {
  prefs: Prefs;
  setModule: (m: ModuleKey) => void;
  setPort: (p: string) => void;
  ports: PortList | null;
  chosen: string | null;
  loadingPorts: boolean;
  refresh: () => void;
}) {
  const list = ports?.ports ?? [];
  const entry = list.find((p) => p.device === chosen);
  return (
    <>
      <ol className="mt-5 space-y-3">
        <Li n={1}>Plug the K-line cable (KKL / VAG-COM 409.1) into a USB port on this computer.</Li>
        <Li n={2}>Plug the other end into the diagnostic socket, under the dashboard on the driver's side.</Li>
        <Li n={3}>Turn the key to <b>position II</b> (dash lights on).</Li>
      </ol>

      <div className="mt-6 text-xs font-bold uppercase tracking-wide text-ink-dim">What do you want to talk to?</div>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {LIVE_MODULES.map((m) => (
          <button
            key={m}
            onClick={() => setModule(m)}
            aria-pressed={prefs.module === m}
            className={`rounded-xl border p-3 text-left transition ${
              prefs.module === m ? "border-brand bg-brand/10" : "border-border bg-surface-2"
            }`}
          >
            <div className="font-bold">{MODULE_LABELS[m]}</div>
            <div className="mt-0.5 text-xs text-ink-dim">{MODULE_HELP[m]}</div>
          </button>
        ))}
      </div>

      <div className="mt-6 flex items-center justify-between">
        <div className="text-xs font-bold uppercase tracking-wide text-ink-dim">Cable</div>
        <button onClick={refresh} className="text-sm font-semibold text-info" disabled={loadingPorts}>
          {loadingPorts ? "Looking…" : "Look again"}
        </button>
      </div>
      <div className="mt-2">
        {loadingPorts && !ports ? (
          <div className="flex items-center gap-2 rounded-xl bg-surface-2 p-3 text-sm text-ink-dim"><Spinner /> Looking for the cable…</div>
        ) : list.length === 0 ? (
          <ProblemCard problem={ports?.problem ?? { title: "Can't reach the D2 Diag app", hint: "Make sure D2 Diag is running on this computer." }} />
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-xl border border-ok/40 bg-ok/10 p-3">
              <span className="text-ok"><IconCheck size={20} /></span>
              <div className="min-w-0">
                <div className="truncate font-semibold">{entry?.label ?? chosen}</div>
                <div className="truncate text-xs text-ink-dim">{chosen}</div>
              </div>
              {entry?.likely && <span className="ml-auto"><Badge tone="ok">K-line cable</Badge></span>}
            </div>
            {list.length > 1 && (
              <label className="mt-2 block text-sm text-ink-dim">
                Several USB serial devices found. Pick the cable:
                <select
                  value={chosen ?? ""}
                  onChange={(e) => setPort(e.target.value)}
                  className="mt-1 block w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-ink"
                >
                  {list.map((p) => (
                    <option key={p.device} value={p.device}>
                      {p.label} — {p.device}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {entry && !entry.accessible && (
              <div className="mt-2">
                <ProblemCard
                  problem={{
                    title: "This computer isn't allowed to use the cable yet",
                    hint: `Your user needs to be in the '${entry.group ?? "dialout"}' group. Run this, then log out and back in.`,
                    command: `sudo usermod -aG ${entry.group ?? "dialout"} $USER`,
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Li({ n, children }: { n: number; children: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-brand/15 text-sm font-bold text-info">{n}</span>
      <span className="pt-0.5">{children}</span>
    </li>
  );
}

function Progress({ conn }: { conn: ConnectionInfo | null }) {
  if (!conn) return <div className="mt-6 flex items-center gap-2 text-ink-dim"><Spinner /> Starting…</div>;
  const connected = conn.state === "connected";
  return (
    <>
      <ul className="mt-6 space-y-2" aria-live="polite">
        {conn.steps.map((s) => (
          <li key={s.id} className="flex items-start gap-3 rounded-xl bg-surface-2 p-3">
            <span className="mt-0.5 w-5 shrink-0">
              {s.status === "running" ? (
                <Spinner />
              ) : s.status === "ok" ? (
                <span className="text-ok"><IconCheck size={20} /></span>
              ) : (
                <span className="text-danger"><IconClose size={20} /></span>
              )}
            </span>
            <div className="min-w-0">
              <div className="font-semibold">{s.label}</div>
              {s.detail && <div className="truncate text-xs text-ink-dim">{s.detail}</div>}
            </div>
          </li>
        ))}
        {conn.state === "connecting" && conn.steps.length === 0 && (
          <li className="flex items-center gap-2 text-ink-dim"><Spinner /> Starting…</li>
        )}
      </ul>
      {conn.state === "connecting" && conn.steps.at(-1)?.id === "module" && (
        <p className="mt-3 text-sm text-ink-dim">Waking a module can take up to a minute. Leave the ignition on.</p>
      )}
      {(conn.state === "failed" || conn.state === "lost") && conn.problem && (
        <div className="mt-4"><ProblemCard problem={conn.problem} /></div>
      )}
      {connected && (
        <div className="mt-4 rounded-xl border border-ok/40 bg-ok/10 p-4 font-semibold text-ok">
          Connected to {MODULE_LABELS[conn.module]}{conn.port ? ` on ${conn.port}` : ""}.
        </div>
      )}
    </>
  );
}

export function ProblemCard({ problem }: { problem: ConnectionProblem }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-warn/40 bg-warn/10 p-4" role="alert">
      <div className="font-bold text-warn">{problem.title}</div>
      <p className="mt-1 text-sm">{problem.hint}</p>
      {problem.command && (
        <div className="mt-3 flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-lg bg-bg px-3 py-2 font-mono text-sm">{problem.command}</code>
          <Button
            className="min-h-10 px-3 text-sm"
            onClick={() => {
              void navigator.clipboard?.writeText(problem.command!);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      )}
    </div>
  );
}

function Footer({
  conn,
  showProgress,
  canStart,
  onStart,
  onBack,
  onDisconnect,
  onDone,
}: {
  conn: ConnectionInfo | null;
  showProgress: boolean;
  canStart: boolean;
  onStart: () => void;
  onBack: () => void;
  onDisconnect: () => void;
  onDone: () => void;
}) {
  const retryIn = useCountdown(conn?.retryAfter ?? 0);
  const state = conn?.state;
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-2">
      {!showProgress && (
        <Button variant="primary" onClick={onStart} disabled={!canStart}>
          Connect
        </Button>
      )}
      {showProgress && state === "failed" && (
        <>
          <Button onClick={onBack}>Back</Button>
          <Button variant="primary" onClick={onStart} disabled={retryIn > 0}>
            {retryIn > 0 ? `Try again in ${retryIn}s` : "Try again"}
          </Button>
        </>
      )}
      {showProgress && (state === "connected" || state === "lost") && (
        <>
          <Button onClick={onDisconnect}>Disconnect</Button>
          <Button variant="primary" onClick={onDone}>
            {state === "connected" ? "Show live data" : "Close"}
          </Button>
        </>
      )}
    </div>
  );
}

/** Counts down from `from` seconds (re-arms when `from` changes). */
function useCountdown(from: number): number {
  const [left, setLeft] = useState(from);
  useEffect(() => {
    setLeft(from);
    if (from <= 0) return;
    const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => clearInterval(t);
  }, [from]);
  return left;
}
