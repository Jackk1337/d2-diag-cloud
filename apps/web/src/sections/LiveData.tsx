import { useEffect, useMemo, useRef, useState } from "react";
import { FIELDS_BY_MODULE, TD5_SWITCH_NAMES, type ModuleKey, type SignalStatus } from "@d2/shared";
import { useLive } from "../live";
import { useSettings } from "../settings";
import { convert, formatValue } from "../units";
import { Badge, Button, Card, EmptyState } from "../components/common";
import { SwitchPanel } from "../components/SwitchPanel";
import { MultiChart, seriesColor, type Series } from "../components/MultiChart";
import { IconDownload, IconRecord } from "../icons";
import { useToast } from "../components/Toast";

const HISTORY = 120;
const MAX_OVERLAY = 4;

function statusColor(s: SignalStatus): string {
  if (s === "low" || s === "high") return "text-warn";
  if (s === "suspect") return "text-danger";
  return "text-ink";
}

function Sparkline({ values, color = "var(--color-info)" }: { values: number[]; color?: string }) {
  if (values.length < 2) return <div className="h-8" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${100 - ((v - min) / span) * 100}`).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-8 w-full" aria-hidden>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

interface MinMax {
  min: number;
  max: number;
}

export function LiveData() {
  const { snapshot, connection } = useLive();
  const { units } = useSettings();
  const toast = useToast();
  const module = (snapshot?.module ?? "motor") as ModuleKey;

  const histRef = useRef<Record<string, number[]>>({});
  const minmaxRef = useRef<Record<string, MinMax>>({});
  const csvRef = useRef<Array<Record<string, number | null>>>([]);
  const [, force] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [hold, setHold] = useState(false);
  const [recording, setRecording] = useState(false);

  const labels = useMemo(() => {
    const m: Record<string, string> = {};
    for (const f of FIELDS_BY_MODULE[module]) m[f.name] = f.label ?? f.name;
    return m;
  }, [module]);

  useEffect(() => {
    if (!snapshot || hold) return;
    const row: Record<string, number | null> = { t: Date.now() };
    for (const [name, sv] of Object.entries(snapshot.signals)) {
      if (sv.v === null) {
        row[name] = null;
        continue;
      }
      const arr = (histRef.current[name] ??= []);
      arr.push(sv.v);
      if (arr.length > HISTORY) arr.shift();
      const mm = (minmaxRef.current[name] ??= { min: sv.v, max: sv.v });
      mm.min = Math.min(mm.min, sv.v);
      mm.max = Math.max(mm.max, sv.v);
      row[name] = sv.v;
    }
    if (recording) csvRef.current.push(row);
    force((n) => n + 1);
  }, [snapshot, hold, recording]);

  useEffect(() => {
    histRef.current = {};
    minmaxRef.current = {};
    setSelected([]);
  }, [module]);

  const toggleSelect = (name: string) =>
    setSelected((s) =>
      s.includes(name) ? s.filter((x) => x !== name) : s.length >= MAX_OVERLAY ? s : [...s, name],
    );

  const resetMinMax = () => {
    minmaxRef.current = {};
    toast.info("Min/max reset");
  };

  const toggleRecord = () => {
    if (recording) {
      downloadCsv();
      setRecording(false);
    } else {
      csvRef.current = [];
      setRecording(true);
      toast.ok("Recording to CSV…");
    }
  };

  const downloadCsv = () => {
    const rows = csvRef.current;
    if (rows.length === 0) {
      toast.info("No data recorded");
      return;
    }
    const cols = Array.from(rows.reduce((set, r) => { Object.keys(r).forEach((k) => set.add(k)); return set; }, new Set<string>()));
    const ordered = ["t", ...cols.filter((c) => c !== "t")];
    const head = ordered.join(",");
    const body = rows.map((r) => ordered.map((c) => (c === "t" ? new Date(r.t as number).toISOString() : r[c] ?? "")).join(",")).join("\n");
    const blob = new Blob([head + "\n" + body], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `d2-${module}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.ok(`Exported ${rows.length} rows`);
  };

  // switches render in their own panel (motor module), not as tiles in the main grid
  const signals = snapshot
    ? Object.entries(snapshot.signals).filter(([name]) => !TD5_SWITCH_NAMES.has(name))
    : [];
  if (connection === "offline" || !snapshot) {
    return <EmptyState title="No live data" hint="The connector is offline. Start it and select LIVE or MOCK." />;
  }
  if (signals.length === 0) {
    return <EmptyState title="No signals for this module" hint="This module exposes no live-data feeds yet." />;
  }

  const overlay = selected.length ? selected : [signals[0]![0]];
  const series: Series[] = overlay.map((name, i) => ({
    name,
    label: labels[name] ?? name,
    color: seriesColor(i),
    values: histRef.current[name] ?? [],
  }));

  return (
    <div className="mx-auto max-w-6xl">
      {/* controls */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Button variant={hold ? "primary" : "neutral"} aria-pressed={hold} onClick={() => setHold((h) => !h)}>
          {hold ? "Resume" : "Hold"}
        </Button>
        <Button variant="neutral" onClick={resetMinMax}>Reset min/max</Button>
        <Button variant={recording ? "danger" : "neutral"} className="flex items-center gap-1.5" aria-pressed={recording} onClick={toggleRecord}>
          {recording ? <IconDownload size={18} /> : <IconRecord size={18} />}
          {recording ? "Stop & export CSV" : "Record CSV"}
        </Button>
        {hold && <Badge tone="warn">Frozen</Badge>}
        <span className="ml-auto text-xs text-ink-dim">Tap tiles to overlay (max {MAX_OVERLAY})</span>
      </div>

      {/* overlay chart */}
      <Card className="mb-4 p-4">
        <MultiChart series={series} />
      </Card>

      {module === "motor" && <SwitchPanel signals={snapshot.signals} />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {signals.map(([name, sv]) => {
          const disp = formatValue(sv.v, sv.u, units);
          const mm = minmaxRef.current[name];
          const isSel = overlay.includes(name);
          return (
            <button key={name} onClick={() => toggleSelect(name)} aria-pressed={isSel} className="text-left">
              <Card className={`p-3 transition active:bg-surface-2 ${isSel ? "border-brand" : ""}`}>
                <div className="flex items-center justify-between">
                  <span className="truncate text-xs font-semibold text-ink-dim">{labels[name] ?? name}</span>
                  {sv.c === "kandidat" && <Badge tone="warn">est</Badge>}
                </div>
                <div className={`mt-1 text-2xl font-black tabular-nums ${statusColor(sv.s)}`}>
                  {disp.text}
                  <span className="ml-1 text-xs font-semibold text-ink-dim">{disp.unit}</span>
                </div>
                {mm && (
                  <div className="text-[10px] tabular-nums text-ink-dim">
                    ↓{convert(mm.min, sv.u, units).value} ↑{convert(mm.max, sv.u, units).value}
                  </div>
                )}
                <Sparkline values={histRef.current[name] ?? []} color={isSel ? seriesColor(overlay.indexOf(name)) : "var(--color-info)"} />
              </Card>
            </button>
          );
        })}
      </div>
    </div>
  );
}
