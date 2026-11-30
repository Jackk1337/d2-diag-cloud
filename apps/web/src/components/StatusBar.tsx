import { MODULE_LABELS, type ModuleKey } from "@d2/shared";
import { useApp } from "../state";
import { useLive } from "../live";
import { useCommand, type Connection } from "../hooks";
import { Badge, Button, Dot } from "./common";
import { IconSettings, IconLogout } from "../icons";
import { useToast } from "./Toast";
import { useConnect } from "../connect";
import { IconCar } from "../icons";

const CONN: Record<Connection, { tone: "ok" | "warn" | "danger" | "neutral"; label: string }> = {
  "no-device": { tone: "neutral", label: "No device" },
  offline: { tone: "danger", label: "Connector offline" },
  connecting: { tone: "warn", label: "Connecting…" },
  connected: { tone: "ok", label: "Live" },
  stale: { tone: "warn", label: "Stale data" },
  error: { tone: "danger", label: "Bus error" },
};

function ago(ts: number | null): string {
  if (!ts) return "";
  const s = Math.round((Date.now() - ts) / 1000);
  return s < 2 ? "just now" : `${s}s ago`;
}

export function StatusBar({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { backend, devices, activeDeviceId, setActiveDeviceId, vehicles, activeVehicleId, setActiveVehicleId } = useApp();
  const { snapshot, connection, lastUpdate } = useLive();
  const { run } = useCommand();
  const toast = useToast();
  const { conn: car, openWizard } = useConnect();
  const carLinked = car?.state === "connected" || car?.state === "lost" || car?.state === "connecting";

  const conn = CONN[connection];
  const module = (snapshot?.module ?? "motor") as ModuleKey;

  const setModule = async (m: ModuleKey) => {
    const r = await run("select_module", { module: m });
    if (r.error) toast.error(r.error);
  };
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-surface px-4 py-2">
      <div className="text-lg font-black tracking-tight">
        D2<span className="text-info">Diag</span>
      </div>

      {/* connection */}
      <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-1.5">
        <Dot tone={conn.tone} />
        <span className="text-sm font-semibold">{conn.label}</span>
        {connection === "connecting" && snapshot?.connect_phase && (
          <span className="text-xs text-ink-dim">{snapshot.connect_phase}</span>
        )}
        {connection === "connected" && (
          <span className="text-xs text-ink-dim">· {ago(lastUpdate)}</span>
        )}
      </div>

      {/* device picker */}
      {devices.length > 0 && (
        <select
          value={activeDeviceId ?? ""}
          onChange={(e) => setActiveDeviceId(e.target.value)}
          className="rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-sm"
        >
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} {d.online ? "●" : "○"}
            </option>
          ))}
        </select>
      )}

      {/* module selector */}
      <div className="flex gap-1 rounded-xl bg-surface-2 p-1">
        {(Object.keys(MODULE_LABELS) as ModuleKey[]).map((m) => (
          <button
            key={m}
            onClick={() => setModule(m)}
            className={`rounded-lg px-3 py-1 text-xs font-bold ${
              module === m ? "bg-brand text-white" : "text-ink-dim active:text-ink"
            }`}
          >
            {m.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="ml-auto flex items-center gap-2">
        {vehicles.length > 0 && (
          <select
            value={activeVehicleId ?? ""}
            onChange={(e) => setActiveVehicleId(e.target.value || null)}
            aria-label="Active vehicle"
            className="hidden max-w-40 rounded-xl border border-border bg-surface-2 px-3 py-1.5 text-sm sm:block"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        )}
        {carLinked ? (
          <button onClick={openWizard} title="Car connection" aria-label="Car connection details">
            <Badge tone={car?.state === "connected" ? "ok" : "warn"}>
              {car?.state === "connecting" ? "CONNECTING" : car?.state === "lost" ? "RECONNECTING" : "LIVE"}
            </Badge>
          </button>
        ) : (
          <Button variant="primary" className="flex min-h-10 items-center gap-2 px-3 text-sm" onClick={openWizard}>
            <IconCar size={18} /> Connect car
          </Button>
        )}
        <button
          onClick={onOpenSettings}
          aria-label="Settings"
          className="rounded-xl p-2 text-ink-dim active:bg-surface-2 active:text-ink"
        >
          <IconSettings size={20} />
        </button>
        <Button variant="ghost" className="px-2" aria-label="Sign out" onClick={() => backend.signOutUser()}>
          <IconLogout size={20} />
        </Button>
      </div>
    </header>
  );
}
