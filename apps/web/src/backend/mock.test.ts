import { beforeEach, expect, test } from "vitest";
import { MockBackend } from "./mock";
import type { Vehicle } from "@d2/shared";

beforeEach(() => localStorage.clear());

test("vehicles: seed, add, update, delete", async () => {
  const be = new MockBackend();
  const seen: Vehicle[][] = [];
  const unsub = be.subscribeVehicles("u", (v) => seen.push(v));

  // seeds a default Discovery 2
  expect(seen.at(-1)!.length).toBe(1);
  expect(seen.at(-1)![0]!.model).toMatch(/Discovery 2/);

  await be.saveVehicle("u", { name: "Green D2", model: "Discovery 2 Td5", createdAt: 0 });
  expect(seen.at(-1)!.length).toBe(2);
  const added = seen.at(-1)!.find((v) => v.name === "Green D2")!;
  expect(added.id).toBeTruthy();

  await be.saveVehicle("u", { ...added, name: "Green D2 (renamed)" });
  expect(seen.at(-1)!.find((v) => v.id === added.id)!.name).toBe("Green D2 (renamed)");

  await be.deleteVehicle("u", added.id!);
  expect(seen.at(-1)!.some((v) => v.id === added.id)).toBe(false);
  unsub();
});

test("command lifecycle reaches done", async () => {
  const be = new MockBackend();
  await be.signIn("t@t.dev", "x");
  const handle = await be.sendCommand("dev", "u", "read_all_faults");
  const reachedDone = await new Promise<boolean>((resolve) => {
    const unsub = be.watchCommand(handle, (c) => {
      if (c.status === "done") {
        unsub();
        resolve(true);
      }
    });
    setTimeout(() => resolve(false), 5000);
  });
  expect(reachedDone).toBe(true);
}, 8000);

test("read_identity returns the TD5 homologation code (mock)", async () => {
  const b = new MockBackend();
  const h = await b.sendCommand("dev", "u", "read_identity");
  await new Promise((r) => setTimeout(r, 1800));
  let result: { identity?: { homologation?: string } } | undefined;
  b.watchCommand(h, (c) => (result = c.result as typeof result));
  expect(result?.identity?.homologation).toBe("SUTDP008");
});
