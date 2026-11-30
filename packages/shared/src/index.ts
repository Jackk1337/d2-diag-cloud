export * from "./types.js";
export * from "./catalog.js";
export * from "./mock.js";
export * from "./pcodes.js";
export * from "./vehicle.js";

import { STALE_MS, type Snapshot } from "./types.js";

/** True if a snapshot is older than STALE_MS relative to `now`. */
export function isStale(snap: Pick<Snapshot, "ts">, now: number = Date.now()): boolean {
  return now - snap.ts > STALE_MS;
}

/** A short random nonce for command de-duplication/replay protection. */
export function makeNonce(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/**
 * Split a fault string into its text, its trailing (Current)/(Logged) tag, and an
 * `[unverified]` marker (decoded from a code table but not yet confirmed on a car).
 */
export function parseFault(fault: string): {
  text: string;
  kind: "current" | "logged" | "unknown";
  unverified: boolean;
} {
  let rest = fault.trim();
  let kind: "current" | "logged" | "unknown" = "unknown";
  const m = rest.match(/\((Current|Logged)\)\s*$/i);
  if (m) {
    kind = m[1]!.toLowerCase() === "current" ? "current" : "logged";
    rest = rest.slice(0, m.index).trim();
  }
  const unverified = /\[unverified\]\s*$/i.test(rest);
  if (unverified) rest = rest.replace(/\s*\[unverified\]\s*$/i, "").trim();
  return { text: rest, kind, unverified };
}
