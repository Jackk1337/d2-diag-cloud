import { useEffect, useState } from "react";
import type { ServiceItem } from "@d2/shared";
import { Button, Badge } from "./common";

const DANGER_COPY: Record<ServiceItem["danger"], { tone: "info" | "warn" | "danger"; label: string }> = {
  info: { tone: "info", label: "Info" },
  caution: { tone: "warn", label: "Caution" },
  danger: { tone: "danger", label: "Danger" },
};

/**
 * Safety gate for actuator tests. Operator must tick every precondition before the
 * action can be armed, then confirm. Experimental items get an extra warning. This is
 * the UI half of the safety model; the connector independently re-checks locally.
 */
export function SafetyConfirm({
  item,
  running,
  onCancel,
  onConfirm,
}: {
  item: ServiceItem;
  running: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [checked, setChecked] = useState<boolean[]>(() => item.preconditions.map(() => false));
  useEffect(() => setChecked(item.preconditions.map(() => false)), [item]);
  const allChecked = checked.every(Boolean);
  const danger = DANGER_COPY[item.danger];

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal>
      <div className="w-full max-w-lg rounded-2xl border border-border bg-surface p-6">
        <div className="flex items-center gap-2">
          <Badge tone={danger.tone}>{danger.label}</Badge>
          {item.experimental && <Badge tone="danger">Experimental</Badge>}
        </div>
        <h2 className="mt-3 text-2xl font-bold">{item.label}</h2>
        <p className="mt-1 text-sm text-ink-dim">{item.description}</p>

        {item.experimental && (
          <p className="mt-3 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
            This routine is reverse-engineered and has <b>not</b> been verified on a car. It may
            behave unexpectedly. Proceed only if you understand the risk.
          </p>
        )}

        <div className="mt-4">
          <div className="text-xs font-bold uppercase tracking-wide text-ink-dim">Before you continue</div>
          <ul className="mt-2 space-y-2">
            {item.preconditions.map((p, i) => (
              <li key={p}>
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-2 p-3">
                  <input
                    type="checkbox"
                    className="h-6 w-6 accent-[var(--color-brand)]"
                    checked={checked[i] ?? false}
                    onChange={(e) =>
                      setChecked((c) => c.map((v, j) => (j === i ? e.target.checked : v)))
                    }
                  />
                  <span className="text-sm">{p}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <Button variant="ghost" onClick={onCancel} disabled={running}>
            Cancel
          </Button>
          <Button
            variant={item.danger === "danger" ? "danger" : "primary"}
            disabled={!allChecked || running}
            onClick={onConfirm}
          >
            {running ? "Running…" : allChecked ? "Arm & run" : "Tick all to arm"}
          </Button>
        </div>
      </div>
    </div>
  );
}
