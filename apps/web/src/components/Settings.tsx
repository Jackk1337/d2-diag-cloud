import { useSettings, type Theme } from "../settings";
import type { UnitPrefs } from "../units";
import { Card } from "./common";
import { Vehicles } from "./Vehicles";
import { IconClose, IconSun, IconMoon, IconMonitor } from "../icons";

function Seg<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ v: T; label: React.ReactNode }>;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="inline-flex gap-1 rounded-xl bg-surface-2 p-1" role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button
          key={o.v}
          onClick={() => onChange(o.v)}
          aria-pressed={value === o.v}
          className={`min-h-10 rounded-lg px-4 text-sm font-semibold ${
            value === o.v ? "bg-brand text-white" : "text-ink-dim active:text-ink"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Settings({ onClose }: { onClose: () => void }) {
  const { theme, setTheme, units, setUnits } = useSettings();
  const setU = (patch: Partial<UnitPrefs>) => setUnits({ ...units, ...patch });

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-bg">
      <div className="mx-auto max-w-2xl p-4 pb-24">
        <div className="mb-4 flex items-center justify-between">
          <h1 className="text-2xl font-bold">Settings</h1>
          <button onClick={onClose} aria-label="Close settings" className="rounded-xl bg-surface-2 p-2 active:bg-surface">
            <IconClose size={22} />
          </button>
        </div>

        <Card className="mb-4 p-5">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-ink-dim">Appearance</h2>
          <Seg<Theme>
            ariaLabel="Theme"
            value={theme}
            onChange={setTheme}
            options={[
              { v: "dark", label: <span className="flex items-center gap-1.5"><IconMoon size={16} /> Dark</span> },
              { v: "light", label: <span className="flex items-center gap-1.5"><IconSun size={16} /> Light</span> },
              { v: "system", label: <span className="flex items-center gap-1.5"><IconMonitor size={16} /> System</span> },
            ]}
          />
        </Card>

        <Card className="mb-4 space-y-4 p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-ink-dim">Units</h2>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">Temperature</span>
            <Seg ariaLabel="Temperature unit" value={units.temp} onChange={(v) => setU({ temp: v })} options={[{ v: "C", label: "°C" }, { v: "F", label: "°F" }]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">Pressure</span>
            <Seg ariaLabel="Pressure unit" value={units.pressure} onChange={(v) => setU({ pressure: v })} options={[{ v: "bar", label: "bar" }, { v: "psi", label: "psi" }]} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">Speed</span>
            <Seg ariaLabel="Speed unit" value={units.speed} onChange={(v) => setU({ speed: v })} options={[{ v: "kmh", label: "km/h" }, { v: "mph", label: "mph" }]} />
          </div>
        </Card>

        <Card className="mb-4 p-5">
          <Vehicles />
        </Card>

        <Card className="p-5 text-sm text-ink-dim">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-dim">About</h2>
          D2 Diag — Discovery 2 Td5 diagnostic suite. Reverse-engineered, community project; use
          at your own risk. Not affiliated with Land Rover.
        </Card>
      </div>
    </div>
  );
}
