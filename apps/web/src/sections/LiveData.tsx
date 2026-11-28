import { useEffect, useMemo, useRef, useState } from "react";
import { FIELDS_BY_MODULE, type ModuleKey, type SignalStatus } from "@d2/shared";
import { useLive } from "../live";
import { Badge, Card, EmptyState } from "../components/common";

const HISTORY = 80;

function statusColor(s: SignalStatus): string {
  if (s === "low" || s === "high") return "text-warn";
  if (s === "suspect") return "text-danger";
  return "text-ink";
}

function Sparkline({ values, color = "var(--color-info)" }: { values: number[]; color?: string }) {
  if (values.length < 2) return <div className="h-10" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * 100},${100 - ((v - min) / span) * 100}`)
    .join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-10 w-full">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function LiveData() {
  const { snapshot, connection } = useLive();
  const module = (snapshot?.module ?? "motor") as ModuleKey;
  const histRef = useRef<Record<string, number[]>>({});
  const [, force] = useState(0);
  const [featured, setFeatured] = useState<string | null>(null);

  const labels = useMemo(() => {
    const m: Record<string, string> = {};
    for (const f of FIELDS_BY_MODULE[module]) m[f.name] = f.label ?? f.name;
    return m;
  }, [module]);

  useEffect(() => {
    if (!snapshot) return;
    for (const [name, sv] of Object.entries(snapshot.signals)) {
      if (sv.v === null) continue;
      const arr = (histRef.current[name] ??= []);
      arr.push(sv.v);
      if (arr.length > HISTORY) arr.shift();
    }
    force((n) => n + 1);
  }, [snapshot]);

  // reset history when module changes
  useEffect(() => {
    histRef.current = {};
    setFeatured(null);
  }, [module]);

  const signals = snapshot ? Object.entries(snapshot.signals) : [];
  if (connection === "offline" || !snapshot) {
    return <EmptyState title="No live data" hint="The connector is offline. Start it and select LIVE or MOCK." />;
  }
  if (signals.length === 0) {
    return <EmptyState title="No signals for this module" hint="This module exposes no live-data feeds yet." />;
  }

  const feat = featured && snapshot.signals[featured] ? featured : signals[0]![0];
  const featHist = histRef.current[feat] ?? [];
  const featSv = snapshot.signals[feat]!;

  return (
    <div className="mx-auto max-w-6xl">
      {/* featured graph */}
      <Card className="mb-4 p-4">
        <div className="flex items-baseline justify-between">
          <div className="text-sm font-semibold text-ink-dim">{labels[feat] ?? feat}</div>
          <div className="text-3xl font-black tabular-nums">
            {featSv.v ?? "—"} <span className="text-base font-semibold text-ink-dim">{featSv.u}</span>
          </div>
        </div>
        <div className="mt-2 h-24">
          <Sparkline values={featHist} />
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {signals.map(([name, sv]) => (
          <button key={name} onClick={() => setFeatured(name)} className="text-left">
            <Card className={`p-3 transition active:bg-surface-2 ${feat === name ? "border-brand" : ""}`}>
              <div className="flex items-center justify-between">
                <span className="truncate text-xs font-semibold text-ink-dim">{labels[name] ?? name}</span>
                {sv.c === "kandidat" && <Badge tone="warn">est</Badge>}
              </div>
              <div className={`mt-1 text-2xl font-black tabular-nums ${statusColor(sv.s)}`}>
                {sv.v ?? "—"}
                <span className="ml-1 text-xs font-semibold text-ink-dim">{sv.u}</span>
              </div>
              <Sparkline values={histRef.current[name] ?? []} />
            </Card>
          </button>
        ))}
      </div>
    </div>
  );
}
