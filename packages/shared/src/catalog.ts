/**
 * Static catalogs derived from the d2diag library: service items (actuator tests /
 * routines) and live-signal field metadata per module. Used by the web UI to render
 * layout and safety gating before any data arrives, and by the connector for labels.
 */
import type { ServiceItem, FieldMeta, ModuleKey } from "./types.js";

/* ------------------------------- Service items ------------------------------- */

const TD5_OUTPUTS: Array<[id: string, label: string]> = [
  ["output_fuel_pump", "Fuel pump relay"],
  ["output_mil_lamp", "MIL / check-engine lamp"],
  ["output_ac_clutch", "A/C compressor clutch"],
  ["output_ac_fan", "A/C / cooling fan"],
  ["output_glow_plugs", "Glow plug relay"],
  ["output_rev_counter", "Rev counter (tacho) gauge"],
  ["output_temp_gauge", "Temperature gauge"],
  ["output_egr_throttle", "EGR throttle (PWM)"],
  ["output_wastegate", "Wastegate modulator (PWM)"],
];

const TD5_INJECTORS = [1, 2, 3, 4, 5] as const;

const SLABS_ACTUATORS: Array<[id: string, label: string, category: string, danger: ServiceItem["danger"]]> = [
  ["buzzer", "Warning buzzer", "Checks", "caution"],
  ["compressor", "Air compressor", "Suspension", "caution"],
  ["exhaust", "Exhaust (deflate) valve", "Suspension", "caution"],
  ["pump_on", "ABS pump relay — ON", "ABS", "danger"],
  ["pump_off", "ABS pump relay — OFF", "ABS", "caution"],
  ["raise_left", "Raise left side", "Suspension", "danger"],
  ["raise_right", "Raise right side", "Suspension", "danger"],
  ["lower_left", "Lower left side", "Suspension", "danger"],
  ["lower_right", "Lower right side", "Suspension", "danger"],
  ["wheel_fl", "ABS valve — front left", "ABS", "danger"],
  ["wheel_fr", "ABS valve — front right", "ABS", "danger"],
  ["wheel_rl", "ABS valve — rear left", "ABS", "danger"],
  ["wheel_rr", "ABS valve — rear right", "ABS", "danger"],
  ["bleed_power_on", "Power bleed — pump ON", "ABS", "danger"],
  ["bleed_power_off", "Power bleed — pump OFF", "ABS", "caution"],
  ["bleed_module", "ABS modulator bleed (guided)", "ABS", "danger"],
];

const PRE_ENGINE = ["Engine running or ignition on as noted", "Vehicle stationary", "Handbrake applied"];
const PRE_STATIONARY = ["Ignition ON, engine OFF", "Vehicle stationary on level ground", "Handbrake applied, wheels chocked"];

export const SERVICE_ITEMS: ServiceItem[] = [
  ...TD5_OUTPUTS.map(([id, label]): ServiceItem => ({
    id,
    label,
    module: "motor",
    category: "Outputs",
    danger: "danger",
    experimental: true, // d2diag flags TD5 outputs as never-yet-run-on-car
    description: `Actuate the ${label.toLowerCase()} via IOControl. Confirms wiring/actuator operation.`,
    preconditions: PRE_ENGINE,
  })),
  ...TD5_INJECTORS.map((n): ServiceItem => ({
    id: `injector_${n}`,
    label: `Injector ${n} pulse`,
    module: "motor",
    category: "Injectors",
    danger: "caution",
    experimental: false,
    description: `Pulse cylinder ${n}'s injector — an audible click confirms response (engine off).`,
    preconditions: ["Engine OFF, ignition ON", "Vehicle stationary"],
  })),
  ...SLABS_ACTUATORS.map(([id, label, category, danger]): ServiceItem => ({
    id,
    label,
    module: "slabs",
    category,
    danger,
    experimental: false,
    description: `${label} — SLABS actuator test.`,
    preconditions: PRE_STATIONARY,
    routine: id === "bleed_module",
    steps:
      id === "bleed_module"
        ? [
            "Top up the brake fluid reservoir and keep it topped up throughout.",
            "Step 1 of 4 — front-left modulator circuit: the pump cycles its valve. Watch for a steady, bubble-free flow at the FL bleed nipple.",
            "Step 2 of 4 — front-right circuit. Repeat the bleed at the FR nipple.",
            "Step 3 of 4 — rear-left circuit. Repeat at the RL nipple.",
            "Step 4 of 4 — rear-right circuit. Repeat at the RR nipple, then close all nipples.",
          ]
        : undefined,
  })),
];

export function serviceItemsFor(module: ModuleKey): ServiceItem[] {
  return SERVICE_ITEMS.filter((s) => s.module === module);
}

/* ---------------------------- Signal field metadata --------------------------- */

export const TD5_FIELDS: FieldMeta[] = [
  { name: "rpm", unit: "rpm", c: "belagt", limits: [0, 4800], label: "Engine speed" },
  { name: "speed", unit: "km/h", c: "belagt", limits: [0, 200], label: "Road speed" },
  { name: "battery", unit: "V", c: "belagt", limits: [11.5, 15.5], label: "Battery" },
  { name: "coolant_temp", unit: "°C", c: "belagt", limits: [-40, 110], label: "Coolant temp" },
  { name: "air_temp", unit: "°C", c: "belagt", limits: [-30, 90], label: "Inlet air temp" },
  { name: "fuel_temp", unit: "°C", c: "belagt", limits: [-30, 100], label: "Fuel temp" },
  { name: "ext_temp", unit: "°C", c: "kandidat", limits: null, label: "External temp" },
  { name: "manifold_press", unit: "bar", c: "belagt", limits: [0.5, 2.8], label: "Boost / MAP" },
  { name: "maf", unit: "kg/hr", c: "kandidat", limits: [0, 400], label: "Mass air flow" },
  { name: "injection_qty", unit: "mg/st", c: "belagt", limits: [0, 80], label: "Injection qty" },
  { name: "accel_way1", unit: "V", c: "belagt", limits: [0, 5.1], label: "Accel track 1" },
  { name: "accel_way2", unit: "V", c: "belagt", limits: [0, 5.1], label: "Accel track 2" },
  { name: "accel_supply", unit: "V", c: "belagt", limits: [4.8, 5.2], label: "Accel supply" },
  { name: "rpm_error", unit: "rpm", c: "belagt", limits: [-300, 300], label: "Idle governor" },
  { name: "ambient_press_1", unit: "bar", c: "belagt", limits: [0.8, 1.1], label: "Ambient press" },
  { name: "balance_1", unit: "", c: "belagt", limits: [-12, 12], label: "Cyl 1 balance" },
  { name: "balance_2", unit: "", c: "belagt", limits: [-12, 12], label: "Cyl 2 balance" },
  { name: "balance_3", unit: "", c: "belagt", limits: [-12, 12], label: "Cyl 3 balance" },
  { name: "balance_4", unit: "", c: "belagt", limits: [-12, 12], label: "Cyl 4 balance" },
  { name: "balance_5", unit: "", c: "belagt", limits: [-12, 12], label: "Cyl 5 balance" },
  { name: "fuel_rate", unit: "L/h", c: "kandidat", limits: null, label: "Fuel rate" },
];

export const SLABS_FIELDS: FieldMeta[] = [
  { name: "height_left_mm", unit: "mm", c: "belagt", limits: null, label: "Ride height L" },
  { name: "height_right_mm", unit: "mm", c: "belagt", limits: null, label: "Ride height R" },
  { name: "wheel_speed_fl", unit: "", c: "kandidat", limits: null, label: "Wheel FL" },
  { name: "wheel_speed_fr", unit: "", c: "kandidat", limits: null, label: "Wheel FR" },
  { name: "wheel_speed_rl", unit: "", c: "kandidat", limits: null, label: "Wheel RL" },
  { name: "wheel_speed_rr", unit: "", c: "kandidat", limits: null, label: "Wheel RR" },
  { name: "abs_sensor_fl", unit: "V", c: "kandidat", limits: null, label: "ABS sensor FL" },
  { name: "abs_sensor_fr", unit: "V", c: "kandidat", limits: null, label: "ABS sensor FR" },
  { name: "abs_sensor_rl", unit: "V", c: "kandidat", limits: null, label: "ABS sensor RL" },
  { name: "abs_sensor_rr", unit: "V", c: "kandidat", limits: null, label: "ABS sensor RR" },
  { name: "battery", unit: "V", c: "belagt", limits: [11.5, 15.5], label: "Battery" },
];

export const BCU_FIELDS: FieldMeta[] = [
  { name: "immobiliser", unit: "", c: "belagt", limits: null, label: "Immobiliser status" },
];

export const FIELDS_BY_MODULE: Record<ModuleKey, FieldMeta[]> = {
  motor: TD5_FIELDS,
  slabs: SLABS_FIELDS,
  bcu: BCU_FIELDS,
};
