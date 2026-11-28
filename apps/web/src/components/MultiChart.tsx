/** Overlay chart: each series is independently normalised to 0–1 so signals with very
 *  different ranges can share one plot. SVG, theme-aware (currentColor grid + per-series
 *  colors). Pure presentational. */

export interface Series {
  name: string;
  label: string;
  color: string;
  values: number[];
}

const SERIES_COLORS = [
  "var(--color-info)",
  "var(--color-ok)",
  "var(--color-warn)",
  "var(--color-danger)",
];

export function seriesColor(i: number): string {
  return SERIES_COLORS[i % SERIES_COLORS.length]!;
}

export function MultiChart({ series, height = 180 }: { series: Series[]; height?: number }) {
  const W = 600;
  const H = 200;
  const pad = 6;

  const paths = series.map((s) => {
    if (s.values.length < 2) return "";
    const min = Math.min(...s.values);
    const max = Math.max(...s.values);
    const span = max - min || 1;
    return s.values
      .map((v, i) => {
        const x = pad + (i / (s.values.length - 1)) * (W - 2 * pad);
        const y = pad + (1 - (v - min) / span) * (H - 2 * pad);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  });

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ width: "100%", height }} role="img" aria-label="Signal overlay chart">
        {[0.25, 0.5, 0.75].map((f) => (
          <line
            key={f}
            x1={pad}
            x2={W - pad}
            y1={pad + f * (H - 2 * pad)}
            y2={pad + f * (H - 2 * pad)}
            stroke="var(--color-border)"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {paths.map((d, i) =>
          d ? (
            <path key={series[i]!.name} d={d} fill="none" stroke={series[i]!.color} strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
          ) : null,
        )}
      </svg>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1.5 text-xs text-ink-dim">
            <span className="inline-block h-2.5 w-4 rounded" style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}
