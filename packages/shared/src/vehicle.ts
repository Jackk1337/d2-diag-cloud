/**
 * All Discovery 2 control modules the project knows about, and how far support goes.
 * App-owned reference data (names only) so the UI can show the whole vehicle — not just the
 * modules it can talk to live. This is NOT a dependency on the protocol-database repo; the
 * field names are copied in as app content.
 */
export type ModuleSupport = "live" | "readonly" | "reference";

/** How close a specific capability is, and what it's waiting on. */
export type CapabilityStatus = "available" | "capture" | "locked";

export interface Capability {
  name: string;
  status: CapabilityStatus;
  /** What it does and/or what unlocks it. */
  note: string;
}

export interface VehicleModule {
  key: string;
  label: string;
  system: string;
  support: ModuleSupport;
  /** One-line status shown in the UI. */
  note: string;
  /** Representative field names the module exposes (for read-only / reference modules). */
  knownFields?: string[];
  /** Specific capabilities and how far each one is (for the roadmap view). */
  capabilities?: Capability[];
}

export const SUPPORT_META: Record<ModuleSupport, { label: string; tone: "ok" | "info" | "warn" }> = {
  live: { label: "Live", tone: "ok" },
  readonly: { label: "Read-only", tone: "info" },
  reference: { label: "Needs capture", tone: "warn" },
};

export const CAP_META: Record<CapabilityStatus, { label: string; tone: "ok" | "warn" | "danger" }> = {
  available: { label: "In app", tone: "ok" },
  capture: { label: "Needs car capture", tone: "warn" },
  locked: { label: "Needs security unlock", tone: "danger" },
};

export const VEHICLE_MODULES: VehicleModule[] = [
  {
    key: "motor",
    label: "Engine (Td5)",
    system: "Lucas EDC15C",
    support: "live",
    note: "Full support: live data, fault read/clear, output & injector tests, switch inputs.",
  },
  {
    key: "slabs",
    label: "ABS / Suspension (SLABS)",
    system: "Wabco",
    support: "live",
    note: "Full support: live data, fault read/clear, actuator tests, guided ABS bleed.",
    capabilities: [
      { name: "Air compressor test", status: "available", note: "Momentary actuator test (Service Items)." },
      { name: "Raise / lower corners, valve tests", status: "available", note: "Actuator tests (Service Items)." },
      { name: "Ride-height calibration (Store heights)", status: "capture", note: "Routine known; its exact command ID needs one reference-tool capture." },
      { name: "Disable self-levelling (Transit mode)", status: "locked", note: "Persistent config — set via the BCU, behind the Valeo security unlock." },
    ],
  },
  {
    key: "bcu",
    label: "Body / Immobiliser (BCU)",
    system: "Valeo",
    support: "readonly",
    note: "Reads work; writes, keys and EKA need the Valeo seed→key (not yet solved).",
    knownFields: ["Door / key / switch inputs", "Market & config settings", "Immobiliser state"],
    capabilities: [
      { name: "Key count & programming (up to 4 keys)", status: "locked", note: "The BCU holds up to 4 key codes. Reading the count and adding/syncing keys is behind the Valeo security unlock." },
      { name: "Immobiliser state & EKA code", status: "locked", note: "Emergency Key Access code and immobiliser functions — behind the security unlock." },
      { name: "Disable self-levelling / change config", status: "locked", note: "Transit mode and market/feature flags are config writes — behind the security unlock." },
      { name: "Door / key / switch inputs (live)", status: "capture", note: "Reads are proven; which byte/bit is which input needs one car capture to bind." },
      { name: "Read config settings", status: "capture", note: "Read frames known; field decode needs one car capture." },
    ],
  },
  {
    key: "airbag",
    label: "Airbag / SRS",
    system: "TRW",
    support: "readonly",
    note: "Address proven, fault format decoded. Read-only and experimental.",
    knownFields: ["Stored & current fault codes"],
  },
  {
    key: "ace",
    label: "ACE (active roll control)",
    system: "Lucas",
    support: "reference",
    note: "On its own K-line pin — needs a cable on that pin plus an on-car capture.",
    knownFields: [
      "DCV1 / DCV2 / PCV current",
      "Residual & system pressure",
      "Upper / lower lateral accelerometer",
      "Ignition / reverse switch",
      "Main relay",
      "Warning lamp",
    ],
  },
  {
    key: "motronic",
    label: "Engine V8 (Motronic)",
    system: "Bosch ME",
    support: "reference",
    note: "V8 cars only. Field map + 74 P-codes known; needs its K-line address (car capture).",
    knownFields: [
      "Engine load / torque",
      "Throttle states",
      "Coolant / air temp",
      "Catalyst A / B + status",
      "Rough running / road",
      "SAI pump & system",
    ],
  },
  {
    key: "gearbox",
    label: "Auto gearbox (EAT)",
    system: "ZF 4HP22/24",
    support: "reference",
    note: "Field map known; needs its K-line address (car capture).",
    knownFields: [
      "Engine / turbine / output speed",
      "Torque fields",
      "Gear & program switches",
      "Solenoid valves",
      "Modulator pressure",
    ],
  },
];
