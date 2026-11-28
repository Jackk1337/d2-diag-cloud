import type {
  Snapshot,
  DeviceMeta,
  Command,
  CommandResult,
  ModuleKey,
  Mode,
  LoggingSession,
  FaultHistoryEntry,
  ModuleFaultRow,
  Vehicle,
} from "@d2/shared";

export type Unsub = () => void;

export interface AuthUser {
  uid: string;
  email: string | null;
}

export interface CommandHandle {
  deviceId: string;
  cmdId: string;
}

/**
 * The one boundary the UI talks to. Implemented by `mock` (in-browser, no backend)
 * and `firebase` (Auth + RTDB + Firestore + Storage, emulator in dev). Keeping the UI
 * behind this interface means the whole app runs and all error paths are testable
 * without any cloud, and switching to the real pipeline is a single env var.
 */
export interface DiagBackend {
  readonly kind: "mock" | "firebase";

  /* ---- auth ---- */
  onAuth(cb: (user: AuthUser | null) => void): Unsub;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<void>;
  signOutUser(): Promise<void>;

  /* ---- devices / pairing ---- */
  subscribeDevices(uid: string, cb: (devices: Array<DeviceMeta & { id: string }>) => void): Unsub;
  createPairingCode(uid: string, deviceName: string): Promise<string>;

  /* ---- live telemetry ---- */
  subscribeLive(
    deviceId: string,
    cb: (snap: Snapshot | null, meta: DeviceMeta | null) => void,
  ): Unsub;

  /* ---- commands ---- */
  sendCommand(
    deviceId: string,
    uid: string,
    action: string,
    params?: Record<string, unknown>,
    opts?: { requireConfirm?: boolean },
  ): Promise<CommandHandle>;
  watchCommand(handle: CommandHandle, cb: (cmd: Command) => void): Unsub;

  /* ---- persistence (Firestore / Storage) ---- */
  saveFaultHistory(uid: string, deviceId: string, report: ModuleFaultRow[]): Promise<void>;
  subscribeFaultHistory(uid: string, cb: (entries: FaultHistoryEntry[]) => void): Unsub;
  subscribeSessions(uid: string, cb: (sessions: LoggingSession[]) => void): Unsub;
  getLogDownloadUrl(uid: string, session: LoggingSession): Promise<string | null>;

  /* ---- vehicles / garage ---- */
  subscribeVehicles(uid: string, cb: (vehicles: Vehicle[]) => void): Unsub;
  saveVehicle(uid: string, vehicle: Vehicle): Promise<void>;
  deleteVehicle(uid: string, vehicleId: string): Promise<void>;
}

export type { Snapshot, DeviceMeta, Command, CommandResult, ModuleKey, Mode, LoggingSession, FaultHistoryEntry, Vehicle };
