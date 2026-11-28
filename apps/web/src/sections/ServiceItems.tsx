import { useMemo, useState } from "react";
import { serviceItemsFor, type ModuleKey, type ServiceItem } from "@d2/shared";
import { useLive } from "../live";
import { useCommand } from "../hooks";
import { Badge, Button, Card, EmptyState, Spinner } from "../components/common";
import { SafetyConfirm } from "../components/SafetyConfirm";
import { BleedWizard } from "../components/BleedWizard";
import { useToast } from "../components/Toast";

const DANGER_TONE = { info: "info", caution: "warn", danger: "danger" } as const;

export function ServiceItems() {
  const { snapshot, connection } = useLive();
  const module = (snapshot?.module ?? "motor") as ModuleKey;
  const { run, state } = useCommand();
  const toast = useToast();
  const [active, setActive] = useState<ServiceItem | null>(null);
  const [wizard, setWizard] = useState<ServiceItem | null>(null);

  const groups = useMemo(() => {
    const items = serviceItemsFor(module);
    const by: Record<string, ServiceItem[]> = {};
    for (const it of items) (by[it.category] ??= []).push(it);
    return by;
  }, [module]);

  const running = state.status === "queued" || state.status === "acked" || state.status === "running";

  const confirmRun = async () => {
    if (!active) return;
    const item = active;
    const r = await run(item.id, undefined, { requireConfirm: true });
    setActive(null);
    if (r.error) toast.error(`${item.label}: ${r.error}`);
    else toast.ok(r.cmd?.result?.message ?? `${item.label} — done`);
  };

  if (connection === "offline") {
    return <EmptyState title="Connector offline" hint="Service tests require a live connector." />;
  }
  const categories = Object.keys(groups);
  if (categories.length === 0) {
    return <EmptyState title="No service items" hint="This module exposes no actuator tests." />;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="rounded-xl border border-warn/30 bg-warn/10 p-3 text-sm text-warn">
        ⚠ Actuator tests command real hardware. Follow every precondition. The connector
        re-checks safety locally and will refuse unsafe or stale commands.
      </div>

      {categories.map((cat) => (
        <div key={cat}>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-ink-dim">{cat}</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {groups[cat]!.map((item) => (
              <Card key={item.id} className="flex flex-col p-4">
                <div className="flex items-center gap-2">
                  <Badge tone={DANGER_TONE[item.danger]}>{item.danger}</Badge>
                  {item.experimental && <Badge tone="danger">experimental</Badge>}
                  {item.routine && <Badge tone="info">guided</Badge>}
                </div>
                <div className="mt-2 font-bold">{item.label}</div>
                <div className="mt-1 flex-1 text-xs text-ink-dim">{item.description}</div>
                <Button
                  variant={item.danger === "danger" ? "danger" : "primary"}
                  className="mt-3"
                  disabled={running}
                  onClick={() => (item.routine ? setWizard(item) : setActive(item))}
                >
                  {running && state.action === item.id ? <Spinner /> : item.routine ? "Start routine" : "Run test"}
                </Button>
              </Card>
            ))}
          </div>
        </div>
      ))}

      {active && (
        <SafetyConfirm item={active} running={running} onCancel={() => setActive(null)} onConfirm={confirmRun} />
      )}
      {wizard && <BleedWizard item={wizard} onClose={() => setWizard(null)} />}
    </div>
  );
}
