import type { DiagBackend } from "./types";
import { MockBackend } from "./mock";
import { FirebaseBackend } from "./firebase";

let singleton: DiagBackend | null = null;

/**
 * Choose the backend from VITE_BACKEND ("mock" default | "firebase").
 * Firebase only initializes inside FirebaseBackend's constructor (see firebase.ts),
 * so selecting "mock" never touches Firebase config.
 */
export function getBackend(): DiagBackend {
  if (singleton) return singleton;
  const kind = (import.meta.env.VITE_BACKEND as string | undefined) ?? "mock";
  singleton = kind === "firebase" ? new FirebaseBackend() : new MockBackend();
  return singleton;
}

export * from "./types";
