import { expect, test } from "vitest";
import { enrichFault } from "./faultCatalog";

test("enriches known fault families", () => {
  expect(enrichFault("044: front right wheel speed sensor — output too low").severity).toBe("warning");
  expect(enrichFault("passenger airbag — resistance high").severity).toBe("critical");
  expect(enrichFault("inlet air temp. sensor — circuit").severity).toBe("info");
});

test("wheel-speed fault lists plausible causes", () => {
  const info = enrichFault("right front wheel speed sensor");
  expect(info.causes.length).toBeGreaterThan(0);
});

test("unknown fault falls back to a warning with no causes", () => {
  const info = enrichFault("some novel undocumented fault");
  expect(info.severity).toBe("warning");
  expect(info.causes).toEqual([]);
});

test("SLABS fault families from the firmware list get specific causes", () => {
  expect(enrichFault("114: shuttle valve switch — electrical failure").causes[0]).toMatch(/shuttle valve/i);
  expect(enrichFault("012: ABS pump failure 1 — monitor line").severity).toBe("critical");
  expect(enrichFault("possibly: rear left height sensor — out of range").causes[0]).toMatch(/link arm/i);
  expect(enrichFault("030: front right inlet valve — open circuit").causes[0]).toMatch(/modulator/i);
});

test("P-codes get the V8 ECU's description", () => {
  const info = enrichFault("P0302");
  expect(info.description).toBe("P0302: Catalyst Damaging Misfire Cyl 2");
  expect(enrichFault("P0118 (Logged)").description).toMatch(/Coolant/);
  expect(enrichFault("P9999").description).toBeUndefined();
});
