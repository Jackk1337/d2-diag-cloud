import { test } from "vitest";
import assert from "node:assert/strict";
import { mockSnapshot, mockFaultReport, isStale, parseFault, serviceItemsFor, SERVICE_ITEMS } from "./index.js";

test("mockSnapshot produces a well-formed, moving TD5 snapshot", () => {
  const a = mockSnapshot("motor", 0);
  const b = mockSnapshot("motor", 10);
  assert.equal(a.module, "motor");
  assert.equal(a.mode, "mock");
  assert.ok(a.signals.rpm && typeof a.signals.rpm.v === "number");
  assert.ok(a.signals.rpm!.u === "rpm");
  assert.notEqual(a.signals.coolant_temp!.v, b.signals.coolant_temp!.v, "coolant should warm over time");
  assert.ok(Array.isArray(a.faults));
});

test("fault clear cycle suppresses faults before clearedUntilTick", () => {
  assert.equal(mockSnapshot("motor", 2, { clearedUntilTick: 5 }).faults.length, 0);
  assert.ok(mockSnapshot("motor", 6, { clearedUntilTick: 5 }).faults.length > 0);
});

test("ext_temp is flagged suspect", () => {
  assert.equal(mockSnapshot("motor", 0).signals.ext_temp!.s, "suspect");
});

test("mockFaultReport has the six modules incl. unimplemented", () => {
  const rows = mockFaultReport();
  assert.equal(rows.length, 6);
  assert.ok(rows.some((r) => r.module === "BCU" && r.status === "unimplemented"));
});

test("isStale respects the window", () => {
  const now = 1_000_000;
  assert.equal(isStale({ ts: now - 1000 }, now), false);
  assert.equal(isStale({ ts: now - 9000 }, now), true);
});

test("parseFault splits the trailing tag", () => {
  assert.deepEqual(parseFault("inlet air temp (Current)"), { text: "inlet air temp", kind: "current", unverified: false });
  assert.deepEqual(parseFault("030: front right inlet valve — open circuit [unverified] (Logged)"), {
    text: "030: front right inlet valve — open circuit",
    kind: "logged",
    unverified: true,
  });
  assert.deepEqual(parseFault("020: sensor (Logged)").kind, "logged");
  assert.equal(parseFault("no tag here").kind, "unknown");
});

test("service item catalog: TD5 outputs are experimental+danger, bleed is a routine", () => {
  const td5 = serviceItemsFor("motor");
  assert.ok(td5.some((s) => s.id === "output_fuel_pump" && s.experimental && s.danger === "danger"));
  const bleed = SERVICE_ITEMS.find((s) => s.id === "bleed_module");
  assert.ok(bleed && bleed.routine === true && bleed.module === "slabs");
});
