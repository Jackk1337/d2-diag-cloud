import { useState } from "react";
import { VEHICLE_MODULES, SUPPORT_META } from "@d2/shared";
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
              {fields.length > 0 && (
                <>
                  <button
                    onClick={() => setOpen(isOpen ? null : m.key)}
                    aria-expanded={isOpen}
                    className="mt-2 text-xs font-semibold text-info"
                  >
                    {isOpen ? "Hide fields" : `Known fields (${fields.length})`}
                  </button>
                  {isOpen && (
                    <ul className="mt-1 list-inside list-disc text-xs text-ink-dim">
                      {fields.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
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
