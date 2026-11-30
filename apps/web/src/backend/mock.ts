import {
  mockSnapshot,
  mockFaultReport,
  makeNonce,
  type Snapshot,
  type DeviceMeta,
  type Command,
  type ModuleKey,
  type Mode,
  type LoggingSession,
  type FaultHistoryEntry,
  type ModuleFaultRow,
  type Vehicle,
  type PortList,
  type ConnectionInfo,
  type ConnectStep,
  type ConnectStepId,
} from "@d2/shared";
import type { AuthUser, CommandHandle, DiagBackend, Unsub } from "./types";

const DEVICE_ID = "mock-connector-1";

/**
 * In-browser mock backend: simulates the connector so the whole app runs with
 * `npm run dev` and every state (incl. offline, errors, command lifecycle) is
 * exercisable without the connector. Deterministic-ish moving data via shared mockSnapshot.
 */
export class MockBackend implements DiagBackend {
  readonly kind = "mock" as const;

  // Local-first: no login — a fixed local user is always present.
  private user: AuthUser | null = { uid: "local-dev", email: "demo@local" };
  private authCbs = new Set<(u: AuthUser | null) => void>();
  private liveCbs = new Set<(s: Snapshot | null, m: DeviceMeta | null) => void>();
  private deviceCbs = new Set<(d: Array<DeviceMeta & { id: string }>) => void>();
  private sessionCbs = new Set<(s: LoggingSession[]) => void>();
  private historyCbs = new Set<(e: FaultHistoryEntry[]) => void>();
  private cmdWatchers = new Map<string, Set<(c: Command) => void>>();
  private commands = new Map<string, Command>();

  private tick = 0;
  private module: ModuleKey = "motor";
  private mode: Mode = "mock";
  private recording = false;
  private clearedUntilTick: number | undefined;
  private sessions: LoggingSession[] = [];
  private history: FaultHistoryEntry[] = [];
  private vehicles: Vehicle[] = loadVehicles();
  private vehicleCbs = new Set<(v: Vehicle[]) => void>();

  /** Test/affordance hooks: simulate the connector dropping offline. */
  online = true;
  /** Test hooks for the connect wizard: no cable / car not answering. */
  simulateNoCable = false;
  simulateNoCar = false;
  private conn: ConnectionInfo = demoConnection("motor");
  private connCbs = new Set<(c: ConnectionInfo | null) => void>();

  constructor() {
    setInterval(() => this.step(), 500);
  }

  private step() {
    this.tick += 1;
    const meta = this.meta();
    let snap: Snapshot | null = null;
    if (this.online) {
      snap = mockSnapshot(this.module, this.tick, {
        clearedUntilTick: this.clearedUntilTick,
        recording: this.recording,
      });
    }
    this.liveCbs.forEach((cb) => cb(snap, meta));
    this.deviceCbs.forEach((cb) => cb([{ ...meta, id: DEVICE_ID }]));
  }

  private meta(): DeviceMeta {
    return {
      ownerUid: this.user?.uid ?? "mock-uid",
      name: "Garage Pi (mock)",
      connectorVersion: "0.1.0-mock",
      online: this.online,
      lastSeen: Date.now(),
    };
  }

  /* ---- auth ---- */
  onAuth(cb: (u: AuthUser | null) => void): Unsub {
    this.authCbs.add(cb);
    cb(this.user);
    return () => this.authCbs.delete(cb);
  }
  async signIn(email: string, _password?: string): Promise<void> {
    await delay(300);
    this.user = { uid: "mock-uid", email };
    this.authCbs.forEach((cb) => cb(this.user));
  }
  async signUp(email: string, password: string): Promise<void> {
    return this.signIn(email, password);
  }
  async signOutUser(): Promise<void> {
    this.user = null;
    this.authCbs.forEach((cb) => cb(null));
  }

  /* ---- devices ---- */
  subscribeDevices(_uid: string, cb: (d: Array<DeviceMeta & { id: string }>) => void): Unsub {
    this.deviceCbs.add(cb);
    cb([{ ...this.meta(), id: DEVICE_ID }]);
    return () => this.deviceCbs.delete(cb);
  }
  async createPairingCode(): Promise<string> {
    await delay(200);
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /* ---- car connection (simulated) ---- */
  async listPorts(): Promise<PortList> {
    await delay(150);
    const ports = this.simulateNoCable
      ? []
      : [{ device: "/dev/ttyUSB0", label: "FTDI FT232R USB UART", chip: "FTDI FT232R", vid: 0x0403, pid: 0x6001,
           serial: "MOCK01", likely: true, accessible: true, group: "dialout" }];
    return {
      ports,
      recommended: ports[0]?.device ?? null,
      problem: ports.length ? null : { title: "No diagnostic cable found", hint: "Plug the KKL USB cable into this computer." },
      platform: "linux",
      lastPort: null,
    };
  }
  async connect(port: string | null, module: ModuleKey): Promise<{ ok: boolean; error?: string }> {
    if (this.conn.state === "connecting") return { ok: false, error: "A connection attempt is already running." };
    this.setConn({ ...demoConnection(module), state: "connecting", port: port ?? "/dev/ttyUSB0" });
    void this.runConnect(module);
    return { ok: true };
  }
  private async runConnect(module: ModuleKey) {
    const ids: ConnectStepId[] = ["cable", "open", "power", "module"];
    const labels: Record<ConnectStepId, string> = {
      cable: "Find the cable", open: "Open the cable", power: "Cable plugged into the car", module: "Wake the module",
    };
    const steps: ConnectStep[] = [];
    for (const id of ids) {
      steps.push({ id, label: labels[id], status: "running", detail: null });
      this.setConn({ ...this.conn, steps: [...steps], progress: id === "module" ? "fast init + unlock" : null });
      await delay(id === "module" ? 1200 : 350);
      const fail =
        (id === "cable" && this.simulateNoCable) || (id === "module" && this.simulateNoCar);
      if (fail) {
        steps[steps.length - 1] = { ...steps[steps.length - 1]!, status: "failed" };
        this.setConn({
          ...this.conn,
          state: "failed",
          steps: [...steps],
          progress: null,
          problem:
            id === "cable"
              ? { title: "No diagnostic cable found", hint: "Plug the KKL USB cable into this computer." }
              : { title: "The engine ECU didn't answer", hint: "Turn the ignition ON (position II), then try again." },
          retryAfter: 0,
        });
        return;
      }
      steps[steps.length - 1] = { ...steps[steps.length - 1]!, status: "ok" };
    }
    this.module = module;
    this.mode = "live";
    this.setConn({ ...this.conn, state: "connected", steps: [...steps], progress: null });
  }
  async disconnect(): Promise<void> {
    this.mode = "mock";
    this.setConn(demoConnection(this.module));
  }
  subscribeConnection(cb: (c: ConnectionInfo | null) => void): Unsub {
    this.connCbs.add(cb);
    cb(this.conn);
    return () => this.connCbs.delete(cb);
  }
  private setConn(c: ConnectionInfo) {
    this.conn = c;
    this.connCbs.forEach((cb) => cb(c));
  }

  /* ---- live ---- */
  subscribeLive(_deviceId: string, cb: (s: Snapshot | null, m: DeviceMeta | null) => void): Unsub {
    this.liveCbs.add(cb);
    cb(this.online ? mockSnapshot(this.module, this.tick, { recording: this.recording }) : null, this.meta());
    return () => this.liveCbs.delete(cb);
  }

  /* ---- commands ---- */
  async sendCommand(
    deviceId: string,
    uid: string,
    action: string,
    params?: Record<string, unknown>,
    opts?: { requireConfirm?: boolean },
  ): Promise<CommandHandle> {
    const cmdId = makeNonce();
    const cmd: Command = {
      id: cmdId,
      action,
      params,
      issuedByUid: uid,
      ts: Date.now(),
      nonce: cmdId,
      status: "queued",
      requireConfirm: opts?.requireConfirm,
    };
    this.commands.set(cmdId, cmd);
    this.emitCmd(cmd);
    // simulate the connector processing it
    this.process(cmd);
    return { deviceId, cmdId };
  }

  private async process(cmd: Command) {
    // If the connector is "offline", the command never acks -> UI should time out.
    if (!this.online) return;
    await delay(250);
    this.update(cmd.id!, { status: "acked" });
    await delay(300);
    this.update(cmd.id!, { status: "running" });
    await delay(500);

    const a = cmd.action;
    try {
      if (a === "set_mode") {
        this.mode = (cmd.params?.mode as Mode) ?? this.mode;
        this.done(cmd.id!, { ok: true, message: `Mode → ${this.mode}` });
      } else if (a === "select_module") {
        this.module = (cmd.params?.module as ModuleKey) ?? this.module;
        this.done(cmd.id!, { ok: true, message: `Module → ${this.module}` });
      } else if (a === "clear_faults") {
        this.clearedUntilTick = this.tick + 8; // faults return after ~4s
        this.done(cmd.id!, { ok: true, message: "Fault memory cleared" });
      } else if (a === "read_all_faults") {
        this.done(cmd.id!, { ok: true, report: mockFaultReport() as ModuleFaultRow[] });
      } else if (a === "read_identity") {
        this.done(cmd.id!, { ok: true, identity: this.module === "motor" ? { homologation: "SUTDP008" } : {} });
      } else if (a === "start_logging") {
        this.recording = true;
        const s: LoggingSession = {
          id: makeNonce(),
          deviceId: DEVICE_ID,
          module: this.module,
          mode: this.mode,
          startedAt: Date.now(),
          storagePath: `users/mock-uid/logs/${makeNonce()}.jsonl`,
        };
        this.sessions = [s, ...this.sessions];
        this.sessionCbs.forEach((cb) => cb(this.sessions));
        this.done(cmd.id!, { ok: true, message: "Recording started" });
      } else if (a === "stop_logging") {
        this.recording = false;
        if (this.sessions[0] && !this.sessions[0].endedAt) {
          this.sessions[0] = {
            ...this.sessions[0],
            endedAt: Date.now(),
            frameCount: 120 + Math.floor(Math.random() * 400),
          };
          this.sessions = [...this.sessions];
          this.sessionCbs.forEach((cb) => cb(this.sessions));
        }
        this.done(cmd.id!, { ok: true, message: "Recording stopped" });
      } else if (a === "force_error") {
        throw new Error("simulated bus error (7F 21 11 — requestOutOfRange)");
      } else {
        // actuator / output tests
        this.done(cmd.id!, { ok: true, message: `${a} actuated (mock)` });
      }
    } catch (e) {
      this.update(cmd.id!, { status: "error", result: { ok: false, error: (e as Error).message } });
    }
  }

  private done(id: string, result: Command["result"]) {
    this.update(id, { status: "done", result });
  }
  private update(id: string, patch: Partial<Command>) {
    const cur = this.commands.get(id);
    if (!cur) return;
    const next = { ...cur, ...patch };
    this.commands.set(id, next);
    this.emitCmd(next);
  }
  private emitCmd(cmd: Command) {
    this.cmdWatchers.get(cmd.id!)?.forEach((cb) => cb(cmd));
  }
  watchCommand(handle: CommandHandle, cb: (c: Command) => void): Unsub {
    let set = this.cmdWatchers.get(handle.cmdId);
    if (!set) {
      set = new Set();
      this.cmdWatchers.set(handle.cmdId, set);
    }
    set.add(cb);
    const cur = this.commands.get(handle.cmdId);
    if (cur) cb(cur);
    return () => set!.delete(cb);
  }

  /* ---- persistence ---- */
  async saveFaultHistory(_uid: string, deviceId: string, report: ModuleFaultRow[]): Promise<void> {
    this.history = [{ id: makeNonce(), deviceId, at: Date.now(), report }, ...this.history];
    this.historyCbs.forEach((cb) => cb(this.history));
  }
  subscribeFaultHistory(_uid: string, cb: (e: FaultHistoryEntry[]) => void): Unsub {
    this.historyCbs.add(cb);
    cb(this.history);
    return () => this.historyCbs.delete(cb);
  }
  subscribeSessions(_uid: string, cb: (s: LoggingSession[]) => void): Unsub {
    this.sessionCbs.add(cb);
    cb(this.sessions);
    return () => this.sessionCbs.delete(cb);
  }
  async getLogDownloadUrl(): Promise<string | null> {
    return null; // mock: no real file
  }

  /* ---- vehicles ---- */
  subscribeVehicles(_uid: string, cb: (v: Vehicle[]) => void): Unsub {
    this.vehicleCbs.add(cb);
    cb(this.vehicles);
    return () => this.vehicleCbs.delete(cb);
  }
  async saveVehicle(_uid: string, vehicle: Vehicle): Promise<void> {
    const v = { ...vehicle, id: vehicle.id ?? makeNonce(), createdAt: vehicle.createdAt || Date.now() };
    const i = this.vehicles.findIndex((x) => x.id === v.id);
    if (i >= 0) this.vehicles[i] = v;
    else this.vehicles = [...this.vehicles, v];
    this._emitVehicles();
  }
  async deleteVehicle(_uid: string, vehicleId: string): Promise<void> {
    this.vehicles = this.vehicles.filter((v) => v.id !== vehicleId);
    this._emitVehicles();
  }
  private _emitVehicles() {
    saveVehicles(this.vehicles);
    this.vehicleCbs.forEach((cb) => cb(this.vehicles));
  }
}

function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

const VKEY = "d2-mock-vehicles";
function loadVehicles(): Vehicle[] {
  try {
    const raw = localStorage.getItem(VKEY);
    if (raw) return JSON.parse(raw) as Vehicle[];
  } catch {
    /* ignore */
  }
  return [{ id: "demo-d2", name: "My Discovery 2", model: "Discovery 2 Td5", vin: "SALLTGM7_2A______", createdAt: Date.now() }];
}
function saveVehicles(v: Vehicle[]) {
  try {
    localStorage.setItem(VKEY, JSON.stringify(v));
  } catch {
    /* ignore */
  }
}

function demoConnection(module: ModuleKey): ConnectionInfo {
  return { state: "demo", module, port: null, steps: [], problem: null, progress: null, retryAfter: 0 };
}
