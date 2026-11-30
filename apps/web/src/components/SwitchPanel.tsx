import { TD5_SWITCHES, type Snapshot } from "@d2/shared";
import { Badge, Card } from "./common";

/**
 * TD5 input switches (21 1E / 21 36). Names are from the Nanocom firmware; the bit mapping is
 * not yet car-confirmed, so this panel is explicitly marked unconfirmed. It doubles as the tool
 * to verify the mapping on the car (test plan T-27): toggle a switch, watch which chip flips.
 */
export function SwitchPanel({ signals }: { signals: Snapshot["signals"] }) {
  return (
    <Card className="mb-4 p-4">
      <div className="mb-1 flex items-center gap-2">
        <h2 className="text-sm font-bold">Switch inputs</h2>
        <Badge tone="warn">unconfirmed</Badge>
      </div>
      <p className="mb-3 max-w-2xl text-xs text-ink-dim">
        Switch names come from the diagnostic-tool firmware; the exact bit mapping
        (<span className="font-mono">21 1E</span> / <span className="font-mono">21 36</span>) is
        not yet confirmed on a car — toggle each switch to verify which chip flips.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {TD5_SWITCHES.map((sw) => {
          const v = signals[sw.name]?.v;
          const present = v !== undefined && v !== null;
          const active = v === 1;
          return (
            <div
              key={sw.name}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                active ? "border-ok/40 bg-ok/10" : "border-border bg-surface-2"
              }`}
            >
              <span className="truncate text-xs font-semibold text-ink-dim">{sw.label}</span>
              <span className={`shrink-0 text-xs font-bold tabular-nums ${active ? "text-ok" : "text-ink-dim"}`}>
                {!present ? "—" : active ? sw.on : sw.off}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
