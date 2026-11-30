/**
 * D2 Diag Cloud — shared data contract.
 *
 * This file is the single source of truth for the shapes exchanged between:
 *   connector (Python)  --writes-->  RTDB /devices/{id}/live, /commands/{id}/{cmdId}
 *   web app (React)     --reads live, writes commands-->
 *
 * The connector mirrors these shapes in Python (apps/connector/d2connector/contract.py)
 * and validates against packages/shared/schema/*.json. Keep the three in sync.
 */

/** Live connection state of a module session, as reported by the connector. */
export type Status =
  | "offline" // connector not running / device not seen
  | "no-cable" // connector up but no K-line cable found
  | "connecting" // establishing a module session
  | "connected" // session live, data flowing
  | "error"; // a protocol/bus error occurred

/** Data origin. `mock` = synthetic data (no car); `live` = real K-line. */
export type Mode = "live" | "mock";

/** Modules the web app drives directly (live data + commands). */
export type ModuleKey = "motor" | "slabs" | "bcu";

/** Confidence of a decoded signal, from the d2diag signal store. */
export type Confidence = "belagt" | "kandidat"; // proven | candidate

/** Per-signal limit/status result. `null` = not range-checked. */
export type SignalStatus = "ok" | "low" | "high" | "suspect" | null;

/** One live signal value in a snapshot. Mirrors d2diag DataSource `signals[name]`. */
export interface SignalValue {
  /** Decoded value; `null` when unavailable this poll. */
  v: number | null;
  /** Unit label, e.g. "rpm", "°C", "bar". */
  u: string;
  /** Range status. */
  s: SignalStatus;
  /** Confidence tag. */
  c?: Confidence;
  /** Set when the value is older than the current poll (grace period). */
  stale?: boolean;
}

/** The live snapshot written by the connector to /devices/{id}/live, ~2–5 Hz. */
export interface Snapshot {
  status: Status;
  /** Active source name, e.g. "td5", "slabs-mock". */
  source?: string;
  module: ModuleKey;
  mode: Mode;
  /** Modes the connector can switch to without a restart. */
  modes: Mode[];
  signals: Record<string, SignalValue>;
  /** Flat human-readable fault strings, tagged (Current)/(Logged). */
  faults: string[];
  /** Live connection progress text while `status === "connecting"`. */
  connect_phase?: string | null;
  /** Present when `status === "error"`. */
  error?: string;
  logging?: { recording: boolean; sessionId?: string | null };
  /** Connector wall-clock (epoch ms) when this snapshot was written; drives staleness UI. */
  ts: number;
}

/** Device registry entry in RTDB /devices/{id}/meta. */
export interface DeviceMeta {
  ownerUid: string;
  name: string;
  connectorVersion: string;
  online: boolean;
  lastSeen: number;
}

/** Lifecycle of a command as it moves web -> connector -> web. */
export type CommandStatus = "queued" | "acked" | "running" | "done" | "error";

/** A command written by the web app to /commands/{deviceId}/{cmdId}. */
export interface Command {
  id?: string;
  /**
   * Verb. One of:
   *  - "set_mode"         params: { mode: Mode }
   *  - "select_module"    params: { module: ModuleKey }
   *  - "clear_faults"
   *  - "read_all_faults"  -> result.report: ModuleFaultRow[]
   *  - "read_block"       params: { lids: number[] } -> result.raws
   *  - "output_<name>"    TD5 output test
   *  - "injector_<n>"     TD5 injector pulse (n = 1..5)
   *  - SLABS actuators: "buzzer" | "compressor" | "exhaust" | "pump_on" | "pump_off"
   *      | "raise_left" | "raise_right" | "lower_left" | "lower_right"
   *      | "wheel_fl" | "wheel_fr" | "wheel_rl" | "wheel_rr"
   *      | "bleed_power_on" | "bleed_power_off" | "bleed_module"
   *  - "start_logging" | "stop_logging"
   */
  action: string;
  params?: Record<string, unknown>;
  issuedByUid: string;
  /** epoch ms when issued; connector rejects stale commands. */
  ts: number;
  /** random id; connector rejects replays. */
  nonce: string;
  status: CommandStatus;
  result?: CommandResult;
  /** True for state-changing/actuator actions the connector must locally confirm. */
  requireConfirm?: boolean;
}

export interface CommandResult {
  ok: boolean;
  message?: string;
  error?: string;
  /** read_all_faults */
  report?: ModuleFaultRow[];
  /** read_block */
  raws?: Record<string, string>;
  [k: string]: unknown;
}

/** One module's row in an all-module fault scan (mirrors faultscan.read_all). */
export type ModuleScanStatus = "ok" | "faults" | "error" | "unimplemented";
export interface ModuleFaultRow {
  module: string; // "TD5" | "SLABS" | "Airbag" | "ACE" | "Auto Gearbox" | "BCU"
  status: ModuleScanStatus;
  faults: string[];
  note?: string;
  error?: string;
}

/** Danger classification for a service item — drives UI gating. */
export type Danger = "info" | "caution" | "danger";

/** A runnable actuator test / routine shown in the Service Items section. */
export interface ServiceItem {
  /** Command action string. */
  id: string;
  label: string;
  module: ModuleKey;
  category: string; // grouping, e.g. "Outputs", "Suspension", "ABS", "Injectors"
  danger: Danger;
  /** Reverse-engineered-but-never-run-on-car → show a stronger warning. */
  experimental: boolean;
  description: string;
  /** Operator preconditions shown as a checklist before arming. */
  preconditions: string[];
  /** Multi-step guided routine (e.g. ABS bleed) rather than a one-shot. */
  routine?: boolean;
  /** For a routine: ordered step instructions shown in the wizard. */
  steps?: string[];
}

/** Expected field metadata so the UI can render layout before any data arrives. */
export interface FieldMeta {
  name: string;
  unit: string;
  c?: Confidence;
  limits?: [number, number] | null;
  label?: string;
}

/* ---- Firestore persistence docs (multi-tenant; all under users/{uid}) ---- */

export interface UserProfile {
  uid: string;
  email: string;
  plan: "free" | "pro";
  createdAt: number;
}

export interface Vehicle {
  id?: string;
  name: string;
  vin?: string;
  model: string; // "Discovery 2 Td5"
  createdAt: number;
}

export interface DeviceDoc {
  id?: string; // deviceId
  name: string;
  pairedAt: number;
  connectorVersion?: string;
}

export interface LoggingSession {
  id?: string;
  deviceId: string;
  module: ModuleKey;
  mode: Mode;
  startedAt: number;
  endedAt?: number;
  frameCount?: number;
  storagePath?: string; // users/{uid}/logs/{id}.jsonl
  note?: string;
}

export interface FaultHistoryEntry {
  id?: string;
  deviceId: string;
  at: number;
  report: ModuleFaultRow[];
}

/** Ephemeral pairing code (top-level collection, TTL-cleaned). */
export interface PairingCode {
  code: string;
  ownerUid: string;
  deviceName: string;
  createdAt: number;
  expiresAt: number;
  claimedDeviceId?: string;
}

export const MODULE_LABELS: Record<ModuleKey, string> = {
  motor: "Engine (Td5)",
  slabs: "ABS / Suspension (SLABS)",
  bcu: "Body / Immobiliser (BCU)",
};

/** How long before a snapshot is considered stale (ms). */
export const STALE_MS = 3000;
/** How long the web app waits for a command to reach `done`/`error` before timing out (ms). */
export const COMMAND_TIMEOUT_MS = 15000;

/* ---------------- car connection (the "Connect car" wizard) ---------------- */

/** A USB serial port the connector found (GET /api/ports). */
export interface PortInfo {
  device: string;
  label: string;
  /** Known K-line cable chip (FTDI, CH340, …) — null = unknown USB serial device. */
  chip: string | null;
  vid: number | null;
  pid: number | null;
  serial: string | null;
  /** Looks like a K-line cable. */
  likely: boolean;
  /** We may open it (Linux: user in the port's group). */
  accessible: boolean;
  group: string | null;
}

/** A plain-English explanation of what went wrong + how to fix it. */
export interface ConnectionProblem {
  title: string;
  hint: string;
  /** A command to copy/paste, if the fix is one. */
  command?: string;
}

export interface PortList {
  ports: PortInfo[];
  recommended: string | null;
  problem: ConnectionProblem | null;
  platform: "linux" | "mac" | "windows";
  lastPort: string | null;
}

export type ConnectStepId = "cable" | "open" | "power" | "module";
export interface ConnectStep {
  id: ConnectStepId;
  label: string;
  status: "running" | "ok" | "failed";
  detail: string | null;
}

/** GET /api/connection. `demo` = showing demo data, no car connected. */
export interface ConnectionInfo {
  state: "idle" | "demo" | "connecting" | "connected" | "failed" | "lost";
  module: ModuleKey;
  port: string | null;
  steps: ConnectStep[];
  problem: ConnectionProblem | null;
  progress: string | null;
  /** Seconds to wait before retrying (SLABS needs a quiet bus after a failed wake-up). */
  retryAfter: number;
}

/** Modules the connector can connect to live. */
export const LIVE_MODULES: ModuleKey[] = ["motor", "slabs"];
