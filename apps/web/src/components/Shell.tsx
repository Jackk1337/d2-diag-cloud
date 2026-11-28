import { useState, type ComponentType } from "react";
import { StatusBar } from "./StatusBar";
import { Settings } from "./Settings";
import { useLive } from "../live";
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
  if (connection === "connected" || connection === "no-device") return null;
  const map = {
    offline: { tone: "danger", msg: "Connector offline — start the D2 connector on the machine by the car." },
    connecting: { tone: "warn", msg: "Establishing a session with the module…" },
    stale: { tone: "warn", msg: `No fresh data${meta?.name ? ` from ${meta.name}` : ""} — the link may have dropped.` },
    error: { tone: "danger", msg: "The module reported a bus error. Re-select the module or retry." },
  } as const;
  const b = map[connection as keyof typeof map];
  if (!b) return null;
  const tone = b.tone === "danger" ? "border-danger/40 bg-danger/10 text-danger" : "border-warn/40 bg-warn/10 text-warn";
  return <div className={`border-b px-4 py-2 text-center text-sm font-semibold ${tone}`} role="status">{b.msg}</div>;
}

export function Shell() {
  const [view, setView] = useState<View>("home");
  const [showSettings, setShowSettings] = useState(false);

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
    </div>
  );
}
