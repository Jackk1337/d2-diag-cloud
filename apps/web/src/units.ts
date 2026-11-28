/** Display-unit preferences + conversions. Connector always reports SI-ish base units
 *  (°C, bar, km/h); the UI converts for display only. */

export interface UnitPrefs {
  temp: "C" | "F";
  pressure: "bar" | "psi";
  speed: "kmh" | "mph";
}

export const DEFAULT_UNITS: UnitPrefs = { temp: "C", pressure: "bar", speed: "kmh" };

const round = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;

/**
 * Convert a value for display given its source unit and the user's prefs.
 * Unknown units pass through unchanged.
 */
export function convert(
  value: number,
  srcUnit: string,
  prefs: UnitPrefs,
): { value: number; unit: string } {
  const u = srcUnit.trim();
  if ((u === "°C" || u === "C") && prefs.temp === "F") {
    return { value: round(value * 9 / 5 + 32, 1), unit: "°F" };
  }
  if (u === "bar" && prefs.pressure === "psi") {
    return { value: round(value * 14.5037738, 1), unit: "psi" };
  }
  if ((u === "km/h" || u === "kmh") && prefs.speed === "mph") {
    return { value: round(value * 0.621371, 1), unit: "mph" };
  }
  return { value, unit: u };
}

/** Format a (possibly null) signal value + unit for display under the given prefs. */
export function formatValue(
  value: number | null,
  srcUnit: string,
  prefs: UnitPrefs,
): { text: string; unit: string } {
  if (value === null || Number.isNaN(value)) return { text: "—", unit: srcUnit };
  const c = convert(value, srcUnit, prefs);
  return { text: String(c.value), unit: c.unit };
}
