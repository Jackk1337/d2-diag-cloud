import { useState } from "react";
import { parseFault, type ModuleFaultRow, type ModuleScanStatus } from "@d2/shared";
import { enrichFault, type Severity } from "../faultCatalog";
import { useApp } from "../state";
import { useLive } from "../live";
import { useCommand, useFaultHistory } from "../hooks";
import { Badge, Button, Card, EmptyState, Spinner } from "../components/common";
import { useToast } from "../components/Toast";

const SEV_TONE: Record<Severity, "info" | "warn" | "danger"> = {
  info: "info",
  warning: "warn",
  critical: "danger",
};

function FaultCard({ fault }: { fault: string }) {
  const { text, kind, unverified } = parseFault(fault);
  const info = enrichFault(text);
  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3">
      <div className="flex items-start gap-3">
        <span
          className={`mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
            kind === "current" ? "bg-danger" : "bg-warn"
          }`}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{text}</div>
          {info.description && <div className="text-xs text-ink-dim">{info.description}</div>}
          <div className="mt-1 flex flex-wrap gap-1.5">
            <Badge tone={kind === "current" ? "danger" : "warn"}>{kind}</Badge>
            <Badge tone={SEV_TONE[info.severity]}>{info.severity}</Badge>
            {unverified && (
              <span title="Decoded from the fault-code table but not yet confirmed on a car. Treat the description as very likely, not certain.">
                <Badge tone="neutral">unconfirmed</Badge>
              </span>
            )}
          </div>
          {info.causes.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs font-semibold text-ink-dim">Likely causes</summary>
              <ul className="mt-1 list-inside list-disc text-xs text-ink-dim">
                {info.causes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
    </div>
  );
}

const SCAN_TONE: Record<ModuleScanStatus, "ok" | "danger" | "warn" | "neutral"> = {
  ok: "ok",
  faults: "danger",
  error: "warn",
  unimplemented: "neutral",
};

export function CodeReading() {
  const { backend, user, activeDeviceId } = useApp();
  const { snapshot, connection } = useLive();
  const { run, state } = useCommand();
  const history = useFaultHistory();
  const toast = useToast();

  const [report, setReport] = useState<ModuleFaultRow[] | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [homolog, setHomolog] = useState<string | null>(null);

  const module = snapshot?.module ?? "motor";

  const busy = state.status === "queued" || state.status === "acked" || state.status === "running";
  const faults = snapshot?.faults ?? [];

  const clear = async () => {
    setConfirmClear(false);
    const r = await run("clear_faults", undefined, { requireConfirm: true });
    if (r.error) toast.error(r.error);
    else toast.ok("Fault memory cleared");
  };

  const readIdentity = async () => {
    const r = await run("read_identity");
    if (r.error) {
      toast.error(r.error);
      return;
    }
    const id = r.cmd?.result?.identity as { homologation?: string } | undefined;
    if (id?.homologation) {
      setHomolog(id.homologation);
      toast.ok(`Homologation: ${id.homologation}`);
    } else {
      toast.info("No identity available for this module");
    }
  };

  const scanAll = async () => {
    const r = await run("read_all_faults");
    if (r.error) {
      toast.error(r.error);
      return;
    }
    const rep = (r.cmd?.result?.report as ModuleFaultRow[] | undefined) ?? [];
    setReport(rep);
    if (user && activeDeviceId) await backend.saveFaultHistory(user.uid, activeDeviceId, rep);
    toast.ok("All-module scan complete");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      {/* current module */}
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">Current module</h2>
          <div className="flex gap-2">
            {module === "motor" && (
              <Button disabled={busy || connection === "offline"} onClick={readIdentity}>
                {busy && state.action === "read_identity" ? <Spinner /> : "ECU identity"}
              </Button>
            )}
            <Button variant="danger" disabled={busy || connection === "offline" || faults.length === 0} onClick={() => setConfirmClear(true)}>
              {busy && state.action === "clear_faults" ? <Spinner /> : "Clear codes"}
            </Button>
          </div>
        </div>
        {homolog && (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-sm">
            <span className="text-ink-dim">Homologation / map variant</span>
            <span className="font-mono font-bold">{homolog}</span>
          </div>
        )}
        {connection === "offline" ? (
          <EmptyState title="Connector offline" hint="Start the connector to read codes." />
        ) : faults.length === 0 ? (
          <div className="rounded-xl border border-ok/30 bg-ok/10 p-4 text-sm font-semibold text-ok">
            ✓ No fault codes stored on this module.
          </div>
        ) : (
          <div className="space-y-2">
            {faults.map((f, i) => (
              <FaultCard key={i} fault={f} />
            ))}
          </div>
        )}
      </Card>

      {/* all modules */}
      <Card className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold">All-module scan</h2>
          <Button variant="primary" disabled={busy || connection === "offline"} onClick={scanAll}>
            {busy && state.action === "read_all_faults" ? <Spinner /> : "Scan all"}
          </Button>
        </div>
        {!report ? (
          <p className="text-sm text-ink-dim">Scan every module sequentially for stored faults.</p>
        ) : (
          <div className="space-y-2">
            {report.map((row) => (
              <div key={row.module} className="rounded-xl border border-border bg-surface-2 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{row.module}</span>
                  <Badge tone={SCAN_TONE[row.status]}>{row.status}</Badge>
                </div>
                {row.note && <div className="mt-1 text-xs text-ink-dim">{row.note}</div>}
                {row.faults.map((f, i) => (
                  <div key={i} className="mt-1 text-sm text-ink-dim">
                    • {parseFault(f).text}{parseFault(f).unverified ? " (unconfirmed)" : ""}
                  </div>
                ))}
                {row.error && <div className="mt-1 text-sm text-danger">{row.error}</div>}
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* history */}
      {history.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-3 text-lg font-bold">Scan history</h2>
          <div className="space-y-2">
            {history.slice(0, 8).map((h) => {
              const faulty = h.report.filter((r) => r.status === "faults").length;
              return (
                <div key={h.id} className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2 text-sm">
                  <span className="text-ink-dim">{new Date(h.at).toLocaleString()}</span>
                  <Badge tone={faulty ? "danger" : "ok"}>{faulty ? `${faulty} module(s) with faults` : "clean"}</Badge>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {confirmClear && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4">
          <Card className="w-full max-w-sm p-6">
            <h3 className="text-xl font-bold">Clear fault codes?</h3>
            <p className="mt-2 text-sm text-ink-dim">
              This erases stored faults on the current module. Faults for live problems will return.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setConfirmClear(false)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={clear}>
                Clear codes
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
