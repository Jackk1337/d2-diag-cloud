import { useState } from "react";
import type { Vehicle } from "@d2/shared";
import { useApp } from "../state";
import { Badge, Button, Card } from "./common";
import { IconCar, IconPlus, IconTrash, IconCheck } from "../icons";
import { useToast } from "./Toast";

const BLANK: Vehicle = { name: "", model: "Discovery 2 Td5", vin: "", createdAt: 0 };

export function Vehicles() {
  const { backend, user, vehicles, activeVehicleId, setActiveVehicleId } = useApp();
  const toast = useToast();
  const [editing, setEditing] = useState<Vehicle | null>(null);

  const save = async () => {
    if (!user || !editing) return;
    if (!editing.name.trim()) {
      toast.error("Give the vehicle a name");
      return;
    }
    await backend.saveVehicle(user.uid, editing);
    toast.ok("Vehicle saved");
    setEditing(null);
  };
  const del = async (v: Vehicle) => {
    if (!user || !v.id) return;
    await backend.deleteVehicle(user.uid, v.id);
    toast.ok("Vehicle removed");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-lg font-bold">
          <IconCar size={20} /> Garage
        </h3>
        <Button variant="primary" className="flex items-center gap-1.5" onClick={() => setEditing({ ...BLANK })}>
          <IconPlus size={18} /> Add
        </Button>
      </div>

      {vehicles.length === 0 && <p className="text-sm text-ink-dim">No vehicles yet. Add your Discovery 2.</p>}

      {vehicles.map((v) => (
        <Card key={v.id} className="flex items-center justify-between p-4">
          <button className="min-w-0 text-left" onClick={() => setActiveVehicleId(v.id ?? null)}>
            <div className="flex items-center gap-2">
              <span className="truncate font-bold">{v.name}</span>
              {activeVehicleId === v.id && <Badge tone="ok">active</Badge>}
            </div>
            <div className="truncate text-xs text-ink-dim">
              {v.model}
              {v.vin ? ` · VIN ${v.vin}` : ""}
            </div>
          </button>
          <div className="flex shrink-0 items-center gap-2">
            {activeVehicleId !== v.id && (
              <Button variant="neutral" className="px-3" onClick={() => setActiveVehicleId(v.id ?? null)}>
                <IconCheck size={18} />
              </Button>
            )}
            <Button variant="neutral" className="px-3" onClick={() => setEditing(v)}>
              Edit
            </Button>
            <Button variant="ghost" className="px-3 text-danger" aria-label="Delete vehicle" onClick={() => del(v)}>
              <IconTrash size={18} />
            </Button>
          </div>
        </Card>
      ))}

      {editing && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" role="dialog" aria-modal>
          <Card className="w-full max-w-sm p-6">
            <h3 className="mb-4 text-lg font-bold">{editing.id ? "Edit vehicle" : "Add vehicle"}</h3>
            <div className="space-y-3">
              {(["name", "model", "vin"] as const).map((f) => (
                <label key={f} className="block">
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-dim">{f}</span>
                  <input
                    value={editing[f] ?? ""}
                    onChange={(e) => setEditing({ ...editing, [f]: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-border bg-surface-2 px-3 py-2 outline-none focus:border-brand"
                  />
                </label>
              ))}
            </div>
            <div className="mt-5 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={save}>
                Save
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
