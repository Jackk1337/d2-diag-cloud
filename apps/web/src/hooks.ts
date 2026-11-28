import { useCallback, useEffect, useRef, useState } from "react";
import {
  isStale,
  COMMAND_TIMEOUT_MS,
  type Snapshot,
  type DeviceMeta,
  type Command,
  type LoggingSession,
  type FaultHistoryEntry,
} from "@d2/shared";
import { useApp } from "./state";

export type Connection =
  | "no-device"
  | "offline"
  | "connecting"
  | "connected"
  | "stale"
  | "error";

export interface LiveState {
  snapshot: Snapshot | null;
  meta: DeviceMeta | null;
  connection: Connection;
  lastUpdate: number | null;
}

/** Subscribe to a device's live snapshot, deriving a clear connection state for the UI. */
export function useDeviceLive(deviceId: string | null): LiveState {
  const { backend } = useApp();
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [meta, setMeta] = useState<DeviceMeta | null>(null);
  const [lastUpdate, setLastUpdate] = useState<number | null>(null);
  const [, force] = useState(0);

  useEffect(() => {
    setSnapshot(null);
    setMeta(null);
    setLastUpdate(null);
    if (!deviceId) return;
    return backend.subscribeLive(deviceId, (snap, m) => {
      setSnapshot(snap);
      setMeta(m);
      if (snap) setLastUpdate(Date.now());
    });
  }, [backend, deviceId]);

  // tick so "stale" / "last updated Ns ago" re-evaluates
  useEffect(() => {
    const t = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  let connection: Connection = "connected";
  if (!deviceId) connection = "no-device";
  else if (!meta?.online || !snapshot) connection = "offline";
  else if (snapshot.status === "error") connection = "error";
  else if (snapshot.status === "connecting") connection = "connecting";
  else if (isStale(snapshot)) connection = "stale";

  return { snapshot, meta, connection, lastUpdate };
}

export interface CommandState {
  status: Command["status"] | "timeout" | "idle";
  cmd: Command | null;
  error: string | null;
  action: string | null;
}

/**
 * Issue a command and track its full lifecycle (queued→acked→running→done/error),
 * with a hard timeout so a missing/offline connector surfaces clearly in the UI.
 */
export function useCommand() {
  const { backend, user, activeDeviceId } = useApp();
  const [state, setState] = useState<CommandState>({ status: "idle", cmd: null, error: null, action: null });
  const unsubRef = useRef<(() => void) | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cleanup = () => {
    unsubRef.current?.();
    unsubRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  };
  useEffect(() => cleanup, []);

  const run = useCallback(
    (action: string, params?: Record<string, unknown>, opts?: { requireConfirm?: boolean }) => {
      if (!user || !activeDeviceId) {
        setState({ status: "error", cmd: null, error: "No device connected", action });
        return Promise.resolve<CommandState>({ status: "error", cmd: null, error: "No device connected", action });
      }
      cleanup();
      setState({ status: "queued", cmd: null, error: null, action });
      return new Promise<CommandState>((resolve) => {
        let settled = false;
        const finish = (s: CommandState) => {
          if (settled) return;
          settled = true;
          cleanup();
          setState(s);
          resolve(s);
        };
        timerRef.current = setTimeout(() => {
          finish({ status: "timeout", cmd: null, error: "Command timed out — connector not responding", action });
        }, COMMAND_TIMEOUT_MS);

        backend
          .sendCommand(activeDeviceId, user.uid, action, params, opts)
          .then((handle) => {
            unsubRef.current = backend.watchCommand(handle, (cmd) => {
              setState({ status: cmd.status, cmd, error: cmd.result?.error ?? null, action });
              if (cmd.status === "done") finish({ status: "done", cmd, error: null, action });
              if (cmd.status === "error") finish({ status: "error", cmd, error: cmd.result?.error ?? "Command failed", action });
            });
          })
          .catch((e: unknown) => finish({ status: "error", cmd: null, error: String((e as Error)?.message ?? e), action }));
      });
    },
    [backend, user, activeDeviceId],
  );

  const reset = useCallback(() => {
    cleanup();
    setState({ status: "idle", cmd: null, error: null, action: null });
  }, []);

  return { run, reset, state };
}

export function useSessions(): LoggingSession[] {
  const { backend, user } = useApp();
  const [sessions, setSessions] = useState<LoggingSession[]>([]);
  useEffect(() => {
    if (!user) return;
    return backend.subscribeSessions(user.uid, setSessions);
  }, [backend, user]);
  return sessions;
}

export function useFaultHistory(): FaultHistoryEntry[] {
  const { backend, user } = useApp();
  const [history, setHistory] = useState<FaultHistoryEntry[]>([]);
  useEffect(() => {
    if (!user) return;
    return backend.subscribeFaultHistory(user.uid, setHistory);
  }, [backend, user]);
  return history;
}
