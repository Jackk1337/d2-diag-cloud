/**
 * Shared mock-snapshot generator. Produces realistic, moving live data matching the
 * d2diag mock sources, so the web app's dev-mock mode and the connector's --mock mode
 * (and tests) all render the same thing. Deterministic given (module, tick).
 */
import type { Snapshot, SignalValue, ModuleKey, SignalStatus, Mode } from "./types.js";
import { FIELDS_BY_MODULE, TD5_SWITCHES } from "./catalog.js";

function statusFor(value: number, limits: [number, number] | null | undefined): SignalStatus {
  if (!limits) return null;
  const [lo, hi] = limits;
  if (value < lo) return "low";
  if (value > hi) return "high";
  return "ok";
}

function sig(v: number | null, u: string, s: SignalStatus, c: SignalValue["c"]): SignalValue {
  return { v: v === null ? null : Math.round(v * 100) / 100, u, s, c };
}

/** A pseudo-random but deterministic jitter in [-1,1] from a tick + seed. */
function jitter(tick: number, seed: number): number {
  const x = Math.sin(tick * 0.6 + seed * 12.9898) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function td5Signals(tick: number): Record<string, SignalValue> {
  // idle with periodic throttle blips
  const blip = tick % 17 < 3 ? 900 * Math.sin((tick % 17) / 3 * Math.PI) : 0;
  const rpm = 812 + blip + jitter(tick, 1) * 15;
  const coolant = Math.min(88, 20 + tick * 0.35) + jitter(tick, 2) * 0.4;
  const load = blip > 0 ? 1 : 0;
  const fields = Object.fromEntries(FIELDS_BY_MODULE.motor.map((f) => [f.name, f]));
  const mk = (name: string, v: number): SignalValue => {
    const f = fields[name];
    return sig(v, f?.unit ?? "", statusFor(v, f?.limits ?? null), f?.c);
  };
  return {
    rpm: mk("rpm", rpm),
    speed: mk("speed", 0),
    battery: mk("battery", 14.2 + jitter(tick, 3) * 0.15),
    coolant_temp: mk("coolant_temp", coolant),
    air_temp: mk("air_temp", 24 + jitter(tick, 4) * 0.5),
    fuel_temp: mk("fuel_temp", 30 + tick * 0.05 + jitter(tick, 5) * 0.3),
    ext_temp: { ...mk("ext_temp", 150), s: "suspect" },
    manifold_press: mk("manifold_press", (load ? 1.6 : 1.0) + jitter(tick, 6) * 0.03),
    maf: mk("maf", (load ? 190 : 60) + jitter(tick, 7) * 4),
    injection_qty: mk("injection_qty", (load ? 24 : 11) + jitter(tick, 8) * 0.5),
    accel_way1: mk("accel_way1", (load ? 1.8 : 0.72) + jitter(tick, 9) * 0.02),
    accel_way2: mk("accel_way2", (load ? 1.8 : 0.72) + jitter(tick, 10) * 0.02),
    accel_supply: mk("accel_supply", 5.0 + jitter(tick, 11) * 0.02),
    rpm_error: mk("rpm_error", jitter(tick, 12) * 40),
    ambient_press_1: mk("ambient_press_1", 1.0 + jitter(tick, 13) * 0.005),
    balance_1: mk("balance_1", jitter(tick, 21) * 6),
    balance_2: mk("balance_2", jitter(tick, 22) * 6),
    balance_3: mk("balance_3", jitter(tick, 23) * 6),
    balance_4: mk("balance_4", jitter(tick, 24) * 6),
    balance_5: mk("balance_5", jitter(tick, 25) * 6),
    fuel_rate: mk("fuel_rate", (load ? 3.2 : 0.9) + jitter(tick, 26) * 0.1),
    // switch inputs (21 1E/36) — candidate bits; a few toggle so the panel is visibly live
    ...Object.fromEntries(
      TD5_SWITCHES.map((sw, i) => {
        const on =
          sw.name === "gearbox_pos" ? true :
          sw.name === "brake_1" ? tick % 8 < 3 :
          sw.name === "clutch" ? tick % 12 < 2 :
          sw.name === "ac_fan_req" || sw.name === "ac_fan_drive" ? load === 1 :
          (tick + i) % 20 === 0;
        return [sw.name, sig(on ? 1 : 0, "", null, "kandidat")];
      }),
    ),
  };
}

function slabsSignals(tick: number): Record<string, SignalValue> {
  const fields = Object.fromEntries(FIELDS_BY_MODULE.slabs.map((f) => [f.name, f]));
  const mk = (name: string, v: number): SignalValue => {
    const f = fields[name];
    return sig(v, f?.unit ?? "", statusFor(v, f?.limits ?? null), f?.c);
  };
  const h = 130 + Math.sin(tick * 0.3) * 4;
  return {
    height_left_mm: mk("height_left_mm", h + jitter(tick, 1) * 0.5),
    height_right_mm: mk("height_right_mm", h + 1.2 + jitter(tick, 2) * 0.5),
    wheel_speed_fl: mk("wheel_speed_fl", 124),
    wheel_speed_fr: mk("wheel_speed_fr", 124),
    wheel_speed_rl: mk("wheel_speed_rl", 124),
    wheel_speed_rr: mk("wheel_speed_rr", 124),
    abs_sensor_fl: mk("abs_sensor_fl", 2.3 + jitter(tick, 3) * 0.05),
    abs_sensor_fr: mk("abs_sensor_fr", 2.31 + jitter(tick, 4) * 0.05),
    abs_sensor_rl: mk("abs_sensor_rl", 2.29 + jitter(tick, 5) * 0.05),
    abs_sensor_rr: mk("abs_sensor_rr", 2.3 + jitter(tick, 6) * 0.05),
    battery: mk("battery", 14.1 + jitter(tick, 7) * 0.15),
  };
}

const MOCK_FAULTS: Record<ModuleKey, string[]> = {
  motor: ["inlet air temp. sensor — circuit (Current)"],
  slabs: ["044: front right wheel speed sensor — output too low (Nanocom 020) (Logged)", "114: shuttle valve switch — electrical failure (Nanocom 027) (Logged)"],
  bcu: [],
};

/**
 * Build a mock snapshot. `clearedUntilTick` lets the UI/connector model the
 * "clear faults, watch them come back" cycle: faults are empty until that tick.
 */
export function mockSnapshot(
  module: ModuleKey,
  tick: number,
  opts: { clearedUntilTick?: number; recording?: boolean } = {},
): Snapshot {
  const signals =
    module === "motor" ? td5Signals(tick) : module === "slabs" ? slabsSignals(tick) : {};
  const faultsSuppressed = opts.clearedUntilTick !== undefined && tick < opts.clearedUntilTick;
  return {
    status: "connected",
    source: `${module}-mock`,
    module,
    mode: "mock" as Mode,
    modes: ["live", "mock"],
    signals,
    faults: faultsSuppressed ? [] : MOCK_FAULTS[module],
    connect_phase: null,
    logging: { recording: opts.recording ?? false },
    ts: Date.now(),
  };
}

/** Mock all-module fault scan (mirrors faultscan._mock_report). */
export function mockFaultReport() {
  return [
    { module: "TD5", status: "faults" as const, faults: ["inlet air temp. sensor — circuit (Current)"] },
    { module: "SLABS", status: "faults" as const, faults: MOCK_FAULTS.slabs },
    { module: "Airbag", status: "faults" as const, faults: ["passenger airbag — resistance high (Logged)"], note: "experimental" },
    { module: "ACE", status: "unimplemented" as const, faults: [], note: "live decoding not implemented" },
    { module: "Auto Gearbox", status: "unimplemented" as const, faults: [], note: "payload decode unfinished" },
    { module: "BCU", status: "unimplemented" as const, faults: [], note: "read-only; EKA gated" },
  ];
}
