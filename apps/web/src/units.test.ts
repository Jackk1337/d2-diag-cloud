import { describe, expect, test } from "vitest";
import { convert, formatValue, DEFAULT_UNITS } from "./units";

describe("unit conversion", () => {
  test("temperature C→F when pref is F", () => {
    expect(convert(100, "°C", { ...DEFAULT_UNITS, temp: "F" })).toEqual({ value: 212, unit: "°F" });
    expect(convert(0, "°C", { ...DEFAULT_UNITS, temp: "F" })).toEqual({ value: 32, unit: "°F" });
  });
  test("pressure bar→psi", () => {
    expect(convert(1, "bar", { ...DEFAULT_UNITS, pressure: "psi" })).toEqual({ value: 14.5, unit: "psi" });
  });
  test("speed km/h→mph", () => {
    expect(convert(100, "km/h", { ...DEFAULT_UNITS, speed: "mph" })).toEqual({ value: 62.1, unit: "mph" });
  });
  test("passthrough when pref matches source or unit is unknown", () => {
    expect(convert(88, "°C", DEFAULT_UNITS)).toEqual({ value: 88, unit: "°C" });
    expect(convert(820, "rpm", { temp: "F", pressure: "psi", speed: "mph" })).toEqual({ value: 820, unit: "rpm" });
  });
  test("formatValue handles null", () => {
    expect(formatValue(null, "°C", DEFAULT_UNITS)).toEqual({ text: "—", unit: "°C" });
    expect(formatValue(14.2, "V", DEFAULT_UNITS)).toEqual({ text: "14.2", unit: "V" });
  });
});
