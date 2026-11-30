import { type ComponentType } from "react";
import { MODULE_LABELS, type ModuleKey } from "@d2/shared";
import { useLive } from "../live";
import { ConnectCta, type View } from "../components/Shell";
import { Badge, Card } from "../components/common";
import { ModulesOverview } from "../components/ModulesOverview";
import { IconAlert, IconGauge, IconWrench, IconRecord } from "../icons";

type IconC = ComponentType<{ size?: number }>;
const TILES: Array<{ id: View; title: string; desc: string; Icon: IconC; accent: string }> = [
  { id: "codes", title: "Code Reading", desc: "Read & clear fault codes, scan all modules", Icon: IconAlert, accent: "text-warn" },
  { id: "live", title: "Live Data", desc: "Real-time sensor & signal feeds", Icon: IconGauge, accent: "text-info" },
  { id: "service", title: "Service Items", desc: "Actuator tests & guided routines", Icon: IconWrench, accent: "text-ok" },
  { id: "logging", title: "Logging", desc: "Record & review diagnostic sessions", Icon: IconRecord, accent: "text-danger" },
];

export function Home({ onNavigate }: { onNavigate: (v: View) => void }) {
  const { snapshot, connection } = useLive();
  const module = (snapshot?.module ?? "motor") as ModuleKey;
  const faultCount = snapshot?.faults.length ?? 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Discovery 2 Td5</h1>
          <p className="text-sm text-ink-dim">
            Active module: <span className="text-ink">{MODULE_LABELS[module]}</span>
          </p>
        </div>
        {connection === "connected" && faultCount > 0 && (
          <Badge tone="danger">{faultCount} fault{faultCount > 1 ? "s" : ""}</Badge>
        )}
        {connection === "connected" && faultCount === 0 && <Badge tone="ok">No faults</Badge>}
      </div>

      <ConnectCta />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {TILES.map((t) => (
          <button key={t.id} onClick={() => onNavigate(t.id)} className="text-left">
            <Card className="h-full p-6 transition active:scale-[0.99] active:bg-surface-2">
              <div className={t.accent}>
                <t.Icon size={40} />
              </div>
              <div className="mt-3 text-xl font-bold">{t.title}</div>
              <div className="mt-1 text-sm text-ink-dim">{t.desc}</div>
            </Card>
          </button>
        ))}
      </div>

      <ModulesOverview />
    </div>
  );
}
