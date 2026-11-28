import { expect, test } from "vitest";
import { enrichFault } from "./faultCatalog";

test("enriches known fault families", () => {
  expect(enrichFault("020: right front wheel speed sensor — output too low").severity).toBe("warning");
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
