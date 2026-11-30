import { useState, type ComponentType } from "react";
import { StatusBar } from "./StatusBar";
import { Settings } from "./Settings";
import { useLive } from "../live";
import { ConnectWizard, useConnect } from "../connect";
import { Button } from "./common";
import { Home } from "../sections/Home";
import { LiveData } from "../sections/LiveData";
import { CodeReading } from "../sections/CodeReading";
import { ServiceItems } from "../sections/ServiceItems";
import { Logging } from "../sections/Logging";
import { IconHome, IconGauge, IconAlert, IconWrench, IconRecord } from "../icons";

export type View = "home" | "live" | "codes" | "service" | "logging";

type IconC = ComponentType<{ size?: number }>;
const NAV: Array<{ id: View; label: string; Icon: IconC }> = [
  { id: "home", label: "Home", Icon: IconHome },
  { id: "live", label: "Live Data", Icon: IconGauge },
  { id: "codes", label: "Code Reading", Icon: IconAlert },
  { id: "service", label: "Service Items", Icon: IconWrench },
  { id: "logging", label: "Logging", Icon: IconRecord },
];

function ConnectionBanner() {
  const { connection, meta } = useLive();
  const { conn, openWizard } = useConnect();
  if (connection === "offline") {
    return (
      <div className="border-b border-danger/40 bg-danger/10 px-4 py-2 text-center text-sm font-semibold text-danger" role="status">
        Can't reach D2 Diag on this computer. Start it again (double-click D2 Diag, or run <code>d2connector</code>).
      </div>
    );
  }
  if (conn?.state === "demo" || conn?.state === "failed") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border bg-surface-2 px-4 py-2 text-sm" role="status">
        <span className="text-ink-dim">Showing <b className="text-ink">demo data</b>. Not connected to a car.</span>
        <button onClick={openWizard} className="font-semibold text-info">Connect car →</button>
      </div>
    );
  }
  if (conn?.state === "lost") {
    return (
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-warn/40 bg-warn/10 px-4 py-2 text-sm text-warn" role="status">
        <span className="font-semibold">Lost contact with the car, retrying automatically.</span>
        {conn.problem && <span>{conn.problem.title}.</span>}
        <button onClick={openWizard} className="font-semibold underline">Help</button>
      </div>
    );
  }
  if (connection === "connected" || connection === "no-device") return null;
  const map = {
    connecting: { tone: "warn", msg: "Waking the module…" },
    stale: { tone: "warn", msg: `No fresh data${meta?.name ? ` from ${meta.name}` : ""}. The link may have dropped.` },
    error: { tone: "danger", msg: "The module reported a bus error. Re-select the module or retry." },
  } as const;
  const b = map[connection as keyof typeof map];
  if (!b) return null;
  const tone = b.tone === "danger" ? "border-danger/40 bg-danger/10 text-danger" : "border-warn/40 bg-warn/10 text-warn";
  return <div className={`border-b px-4 py-2 text-center text-sm font-semibold ${tone}`} role="status">{b.msg}</div>;
}

/** Big "Connect car" call-to-action, used on Home while showing demo data. */
export function ConnectCta() {
  const { conn, openWizard } = useConnect();
  if (!conn || (conn.state !== "demo" && conn.state !== "failed")) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-4 rounded-2xl border border-brand/40 bg-brand/10 p-5">
      <div className="min-w-0 flex-1">
        <div className="text-lg font-bold">Connect your car</div>
        <div className="text-sm text-ink-dim">Plug in the K-line cable, turn the key to position II, and we'll do the rest.</div>
      </div>
      <Button variant="primary" onClick={openWizard}>Connect car</Button>
    </div>
  );
}

export function Shell() {
  const [view, setView] = useState<View>("home");
  const [showSettings, setShowSettings] = useState(false);
  const { wizardOpen } = useConnect();

  return (
    <div className="flex h-full flex-col">
      <StatusBar onOpenSettings={() => setShowSettings(true)} />
      <ConnectionBanner />
      <div className="flex min-h-0 flex-1">
        <nav aria-label="Sections" className="hidden w-44 shrink-0 flex-col gap-1 border-r border-border bg-surface p-2 md:flex">
          {NAV.map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setView(id)}
              aria-current={view === id ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${
                view === id ? "bg-brand text-white" : "text-ink-dim active:bg-surface-2"
              }`}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </nav>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 pb-24 md:pb-4">
          {view === "home" && <Home onNavigate={setView} />}
          {view === "live" && <LiveData />}
          {view === "codes" && <CodeReading />}
          {view === "service" && <ServiceItems />}
          {view === "logging" && <Logging />}
        </main>
      </div>

      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 flex justify-around border-t border-border bg-surface md:hidden">
        {NAV.map(({ id, label, Icon }) => (
          <button
            key={id}
            onClick={() => setView(id)}
            aria-current={view === id ? "page" : undefined}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-bold ${
              view === id ? "text-info" : "text-ink-dim"
            }`}
          >
            <Icon size={22} />
            {label.split(" ")[0]}
          </button>
        ))}
      </nav>

      {showSettings && <Settings onClose={() => setShowSettings(false)} />}
      {wizardOpen && <ConnectWizard onConnected={() => setView("live")} />}
    </div>
  );
}
