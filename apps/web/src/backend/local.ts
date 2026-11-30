import {
  makeNonce,
  type Snapshot,
  type DeviceMeta,
  type Command,
  type LoggingSession,
  type FaultHistoryEntry,
  type ModuleFaultRow,
  type Vehicle,
  type ModuleKey,
  type PortList,
  type ConnectionInfo,
} from "@d2/shared";
import type { AuthUser, CommandHandle, DiagBackend, Unsub } from "./types";

const LOCAL_USER: AuthUser = { uid: "local", email: null };

/** Poll a GET endpoint and push results to cb; returns an unsubscribe. */
function poll<T>(url: string, cb: (v: T) => void, ms = 2000): Unsub {
  let stop = false;
  const tick = async () => {
    try {
      const r = await fetch(url);
      if (r.ok && !stop) cb((await r.json()) as T);
    } catch {
      /* connector down — leave last value */
    }
  };
  tick();
  const id = setInterval(tick, ms);
  return () => {
    stop = true;
    clearInterval(id);
  };
}

/**
 * Local-first backend: talks to the connector's same-origin localhost API
 * (SSE for live data, fetch for everything else). No cloud, no auth.
 */
export class LocalBackend implements DiagBackend {
  readonly kind = "local" as const;
  private commands = new Map<string, Command>();
  private meta: DeviceMeta | null = null;

  /* ---- auth: local, single user ---- */
  onAuth(cb: (u: AuthUser | null) => void): Unsub {
    cb(LOCAL_USER);
    return () => {};
  }
  async signIn() {}
  async signUp() {}
  async signOutUser() {}

  /* ---- devices ---- */
  subscribeDevices(_uid: string, cb: (d: Array<DeviceMeta & { id: string }>) => void): Unsub {
    return poll<{ name: string; version: string; online: boolean }>("/api/meta", (m) => {
      this.meta = { ownerUid: "local", name: m.name, connectorVersion: m.version, online: m.online, lastSeen: Date.now() };
      cb([{ id: "local", ...this.meta }]);
    });
  }
  async createPairingCode(): Promise<string> {
    return "local"; // not used locally
  }

  /* ---- car connection ---- */
  async listPorts(): Promise<PortList> {
    const r = await fetch("/api/ports");
    return (await r.json()) as PortList;
  }
  async connect(port: string | null, module: ModuleKey): Promise<{ ok: boolean; error?: string }> {
    const r = await fetch("/api/connect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ port, module }),
    });
    return (await r.json()) as { ok: boolean; error?: string };
  }
  async disconnect(): Promise<void> {
    await fetch("/api/disconnect", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  }
  subscribeConnection(cb: (c: ConnectionInfo | null) => void): Unsub {
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = async () => {
      try {
        const r = await fetch("/api/connection");
        if (!stop) cb(r.ok ? ((await r.json()) as ConnectionInfo) : null);
      } catch {
        if (!stop) cb(null);
      }
      // fast while connecting so the wizard's steps feel live, slow otherwise
      if (!stop) timer = setTimeout(tick, 400);
    };
    tick();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }

  /* ---- live ---- */
  subscribeLive(_deviceId: string, cb: (s: Snapshot | null, m: DeviceMeta | null) => void): Unsub {
    let es: EventSource | null = new EventSource("/api/events");
    const metaUnsub = poll<{ name: string; version: string; online: boolean; mode: string; module: string }>(
      "/api/meta",
      (m) => {
        this.meta = { ownerUid: "local", name: m.name, connectorVersion: m.version, online: true, lastSeen: Date.now() };
      },
      3000,
    );
    es.onmessage = (ev) => {
      try {
        cb(JSON.parse(ev.data) as Snapshot, this.meta);
      } catch {
        /* ignore malformed frame */
      }
    };
    es.onerror = () => {
      // connector unreachable → surface offline (keeps the offline banner working)
      cb(null, this.meta ? { ...this.meta, online: false } : null);
    };
    return () => {
      es?.close();
      es = null;
      metaUnsub();
    };
  }

  /* ---- commands (synchronous locally) ---- */
  async sendCommand(
    deviceId: string,
    uid: string,
    action: string,
    params?: Record<string, unknown>,
    opts?: { requireConfirm?: boolean },
  ): Promise<CommandHandle> {
    const cmdId = makeNonce();
    const base: Command = {
      id: cmdId,
      action,
      params: params ?? {},
      issuedByUid: uid,
      ts: Date.now(),
      nonce: cmdId,
      status: "running",
      requireConfirm: opts?.requireConfirm ?? false,
    };
    try {
      const r = await fetch("/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(base),
      });
      const result = (await r.json()) as { ok: boolean; error?: string; [k: string]: unknown };
      this.commands.set(cmdId, {
        ...base,
        status: result.ok === false ? "error" : "done",
        result,
      });
    } catch (e) {
      this.commands.set(cmdId, { ...base, status: "error", result: { ok: false, error: String((e as Error).message) } });
    }
    return { deviceId, cmdId };
  }
  watchCommand(handle: CommandHandle, cb: (c: Command) => void): Unsub {
    const c = this.commands.get(handle.cmdId);
    if (c) cb(c);
    return () => {};
  }

  /* ---- persistence (connector JSON store) ---- */
  async saveFaultHistory(_uid: string, deviceId: string, report: ModuleFaultRow[]): Promise<void> {
    await fetch("/api/history", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId, at: Date.now(), report }),
    });
  }
  subscribeFaultHistory(_uid: string, cb: (e: FaultHistoryEntry[]) => void): Unsub {
    return poll<FaultHistoryEntry[]>("/api/history", (rows) => cb(rows.sort((a, b) => b.at - a.at)));
  }
  subscribeSessions(_uid: string, cb: (s: LoggingSession[]) => void): Unsub {
    return poll<LoggingSession[]>("/api/sessions", (rows) => cb(rows.sort((a, b) => b.startedAt - a.startedAt)));
  }
  async getLogDownloadUrl(_uid: string, session: LoggingSession): Promise<string | null> {
    if (!session.storagePath) return null;
    const name = session.storagePath.split(/[\\/]/).pop();
    return name ? `/api/logs/${name}` : null;
  }

  /* ---- vehicles ---- */
  subscribeVehicles(_uid: string, cb: (v: Vehicle[]) => void): Unsub {
    return poll<Vehicle[]>("/api/vehicles", (rows) => cb(rows.sort((a, b) => a.createdAt - b.createdAt)));
  }
  async saveVehicle(_uid: string, vehicle: Vehicle): Promise<void> {
    await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...vehicle, createdAt: vehicle.createdAt || Date.now() }),
    });
  }
  async deleteVehicle(_uid: string, vehicleId: string): Promise<void> {
    await fetch(`/api/vehicles/${vehicleId}`, { method: "DELETE" });
  }
}
