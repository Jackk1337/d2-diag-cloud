import { useState } from "react";
import type { ServiceItem } from "@d2/shared";
import { useCommand } from "../hooks";
import { Badge, Button, Spinner } from "./common";
import { IconCheck, IconClose } from "../icons";
import { useToast } from "./Toast";

/**
 * Guided ABS modulator bleed. Walks the operator through preconditions then each of the
 * 4 circuits, sending `bleed_module {step}` per step with live result feedback. Each step
 * is independently confirmed; the connector still re-checks safety locally.
 */
export function BleedWizard({ item, onClose }: { item: ServiceItem; onClose: () => void }) {
  const steps = item.steps ?? [];
  const { run, state } = useCommand();
  const toast = useToast();
  const [stage, setStage] = useState(0); // 0 = intro; 1..steps.length = each step
  const [checked, setChecked] = useState<boolean[]>(() => item.preconditions.map(() => false));
  const [done, setDone] = useState<boolean[]>(() => steps.map(() => false));

  const running = state.status === "queued" || state.status === "acked" || state.status === "running";
  const allChecked = checked.every(Boolean);
  const isIntro = stage === 0;
  const stepIdx = stage - 1; // index into steps for actuation stages (stage>=1)

  const runStep = async () => {
    const r = await run("bleed_module", { step: stage }, { requireConfirm: true });
    if (r.error) {
      toast.error(r.error);
      return;
    }
    setDone((d) => d.map((v, i) => (i === stepIdx ? true : v)));
    toast.ok(r.cmd?.result?.message ?? `Step ${stage} complete`);
  };

  const finish = () => {
    toast.ok("ABS bleed routine finished");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal aria-label="ABS bleed wizard">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border p-4">
          <div className="flex items-center gap-2">
            <Badge tone="danger">Danger</Badge>
            <h2 className="text-lg font-bold">ABS Modulator Bleed</h2>
          </div>
          <button onClick={onClose} aria-label="Close wizard" className="rounded-lg p-1 text-ink-dim active:text-ink">
            <IconClose size={22} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {/* step rail */}
          <div className="mb-4 flex items-center gap-1">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 flex-1 rounded-full ${
                  done[i] ? "bg-ok" : stage - 1 === i ? "bg-brand" : "bg-surface-2"
                }`}
              />
            ))}
          </div>

          {isIntro ? (
            <div>
              <p className="text-sm text-ink-dim">
                This runs the pump-assisted modulator bleed across all four circuits. Confirm
                each precondition before starting.
              </p>
              <ul className="mt-4 space-y-2">
                {item.preconditions.map((p, i) => (
                  <li key={p}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-surface-2 p-3">
                      <input
                        type="checkbox"
                        className="h-6 w-6 accent-[var(--color-brand)]"
                        checked={checked[i] ?? false}
                        onChange={(e) => setChecked((c) => c.map((v, j) => (j === i ? e.target.checked : v)))}
                      />
                      <span className="text-sm">{p}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div>
              <div className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-dim">
                Step {stage} of {steps.length}
              </div>
              <p className="rounded-xl border border-border bg-surface-2 p-4 text-sm">{steps[stepIdx]}</p>
              {done[stepIdx] && (
                <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-ok">
                  <IconCheck size={18} /> Step complete
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-border p-4">
          <Button variant="ghost" onClick={onClose} disabled={running}>
            Cancel
          </Button>
          <div className="flex gap-2">
            {isIntro ? (
              <Button variant="primary" disabled={!allChecked} onClick={() => setStage(1)}>
                {allChecked ? "Start" : "Tick all to start"}
              </Button>
            ) : (
              <>
                {!done[stepIdx] ? (
                  <Button variant="danger" disabled={running} onClick={runStep}>
                    {running ? <Spinner /> : `Run step ${stage}`}
                  </Button>
                ) : stage < steps.length ? (
                  <Button variant="primary" onClick={() => setStage(stage + 1)}>
                    Next step
                  </Button>
                ) : (
                  <Button variant="primary" onClick={finish}>
                    Finish
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
