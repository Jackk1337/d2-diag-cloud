import type { DiagBackend } from "./types";
import { MockBackend } from "./mock";
import { LocalBackend } from "./local";

let singleton: DiagBackend | null = null;

/**
 * Choose the backend:
 *  - VITE_BACKEND env wins ("mock" | "local")
 *  - otherwise: production build (served by the connector) → "local"; `npm run dev` → "mock".
 */
export function getBackend(): DiagBackend {
  if (singleton) return singleton;
  const env = import.meta.env.VITE_BACKEND as string | undefined;
  const kind = env ?? (import.meta.env.PROD ? "local" : "mock");
  singleton = kind === "local" ? new LocalBackend() : new MockBackend();
  return singleton;
}

export * from "./types";
