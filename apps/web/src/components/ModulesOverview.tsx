import { useState } from "react";
import { VEHICLE_MODULES, SUPPORT_META, CAP_META } from "@d2/shared";
import { Badge, Card } from "./common";

/**
 * The whole Discovery 2 at a glance: every control module and how far support reaches —
 * live, read-only, or known-but-needs-a-car-capture. Reference modules expand to show the
 * field names we already know they expose.
 */
export function ModulesOverview() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section className="mt-8">
      <h2 className="text-lg font-bold">Vehicle modules</h2>
      <p className="mb-3 text-sm text-ink-dim">
        Every control module on the Discovery 2 and how far support reaches today.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {VEHICLE_MODULES.map((m) => {
          const s = SUPPORT_META[m.support];
          const fields = m.knownFields ?? [];
          const caps = m.capabilities ?? [];
          const expandable = fields.length > 0 || caps.length > 0;
          const isOpen = open === m.key;
          return (
            <Card key={m.key} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold">{m.label}</div>
                  <div className="text-xs text-ink-dim">{m.system}</div>
                </div>
                <Badge tone={s.tone}>{s.label}</Badge>
              </div>
              <p className="mt-2 text-sm text-ink-dim">{m.note}</p>
              {expandable && (
                <>
                  <button
                    onClick={() => setOpen(isOpen ? null : m.key)}
                    aria-expanded={isOpen}
                    className="mt-2 text-xs font-semibold text-info"
                  >
                    {isOpen ? "Hide details" : caps.length > 0 ? "Capabilities" : `Known fields (${fields.length})`}
                  </button>
                  {isOpen && (
                    <div className="mt-2 space-y-2">
                      {caps.map((c) => {
                        const cm = CAP_META[c.status];
                        return (
                          <div key={c.name} className="rounded-lg bg-surface-2 p-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold">{c.name}</span>
                              <Badge tone={cm.tone}>{cm.label}</Badge>
                            </div>
                            <p className="mt-0.5 text-[11px] text-ink-dim">{c.note}</p>
                          </div>
                        );
                      })}
                      {fields.length > 0 && (
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wide text-ink-dim">Known fields</div>
                          <ul className="mt-1 list-inside list-disc text-xs text-ink-dim">
                            {fields.map((f) => (
                              <li key={f}>{f}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}
