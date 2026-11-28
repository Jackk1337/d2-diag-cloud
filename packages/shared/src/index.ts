export * from "./types.js";
export * from "./catalog.js";
export * from "./mock.js";

import { STALE_MS, type Snapshot } from "./types.js";

/** True if a snapshot is older than STALE_MS relative to `now`. */
export function isStale(snap: Pick<Snapshot, "ts">, now: number = Date.now()): boolean {
  return now - snap.ts > STALE_MS;
}

/** A short random nonce for command de-duplication/replay protection. */
export function makeNonce(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Split a fault string's trailing (Current)/(Logged) tag from its text. */
export function parseFault(fault: string): { text: string; kind: "current" | "logged" | "unknown" } {
  const m = fault.match(/\((Current|Logged)\)\s*$/i);
  if (!m) return { text: fault, kind: "unknown" };
  const kind = m[1]!.toLowerCase() === "current" ? "current" : "logged";
  return { text: fault.replace(/\s*\((Current|Logged)\)\s*$/i, "").trim(), kind };
}
