/** Enrichment layer for fault strings the ECU already returns. We match keywords in the
 *  text (and P-codes) and add severity, likely causes, and a description for bare P-codes.
 *  The ECU's own text stays authoritative; this only augments it. */
import { describePCode } from "@d2/shared";

export type Severity = "info" | "warning" | "critical";

export interface FaultInfo {
  severity: Severity;
  causes: string[];
  /** Plain description when the fault carries a known P-code (Motronic V8). */
  description?: string;
}

interface Rule {
  match: RegExp;
  info: FaultInfo;
}

const RULES: Rule[] = [
  /* ---- SLABS (ABS / traction / self-levelling), from the firmware's fault list ---- */
  {
    match: /shuttle valve/i,
    info: { severity: "warning", causes: ["Worn shuttle valve switch on the ABS modulator (a classic 'three amigos' fault)", "Wiring or connector at the modulator", "Low brake fluid / air in the system — bleed the modulator"] },
  },
  {
    match: /ABS pump (failure|relay)|pump running|pump not running|pump sticking/i,
    info: { severity: "critical", causes: ["ABS pump motor or its relay failing", "Pump relay contacts or fuse", "Wiring/ground at the modulator"] },
  },
  {
    match: /(inlet|outlet) valve|valve relay|brake light relay/i,
    info: { severity: "warning", causes: ["ABS modulator solenoid or internal fault", "Modulator connector corroded or loose", "Wiring short/open between ECU and modulator"] },
  },
  {
    match: /height sensor/i,
    info: { severity: "warning", causes: ["Height sensor link arm detached or broken", "Sensor wiring chafed near the rear axle", "Failed height sensor"] },
  },
  {
    match: /corner valve|exhaust valve|compressor relay|duty cycle/i,
    info: { severity: "warning", causes: ["Air leak making the compressor/valves work too long (duty cycle)", "Valve block solenoid or wiring fault", "Compressor relay or compressor failing"] },
  },
  {
    match: /no battery supply|ground or reference ground/i,
    info: { severity: "critical", causes: ["Blown fuse or poor supply to the ECU", "Bad ground point / corroded earth strap", "Weak battery or charging fault"] },
  },
  {
    match: /eeprom|internal ecu|ecu internal/i,
    info: { severity: "critical", causes: ["ECU internal fault — clear and re-check; replace if it returns", "Supply voltage dips during start-up"] },
  },
  {
    match: /sticking throttle|engine speed input|pwm signal|gear information/i,
    info: { severity: "info", causes: ["Signal from the engine/gearbox ECU missing or implausible — read engine faults too", "Wiring between the ECUs"] },
  },
  {
    match: /wheel speed sensor|abs sensor/i,
    info: { severity: "warning", causes: ["Sensor air-gap / debris on reluctor ring", "Sensor or wiring open-circuit", "Corroded connector"] },
  },
  {
    match: /pressure switch/i,
    info: { severity: "warning", causes: ["Faulty accumulator pressure switch", "Low hydraulic pressure / pump not priming"] },
  },
  {
    match: /inlet air temp|air temp|iat/i,
    info: { severity: "info", causes: ["IAT sensor out of range", "Wiring/connector fault at the sensor"] },
  },
  {
    match: /coolant|cht/i,
    info: { severity: "warning", causes: ["Coolant temp sensor fault", "Actual over-temperature — check cooling system"] },
  },
  {
    match: /airbag|srs|resistance/i,
    info: { severity: "critical", causes: ["Squib/igniter resistance out of spec", "Clockspring or connector fault", "SRS wiring"] },
  },
  {
    match: /injector|balance/i,
    info: { severity: "warning", causes: ["Injector wear or partial blockage", "Compression imbalance", "Fuel supply issue"] },
  },
  {
    match: /immobil|security|eka/i,
    info: { severity: "critical", causes: ["Immobiliser not synced", "Key/fob fault", "BCU security state"] },
  },
];

const DEFAULT: FaultInfo = { severity: "warning", causes: [] };

/** Look up enrichment for a fault description string. Always returns something. */
export function enrichFault(text: string): FaultInfo {
  const p = describePCode(text);
  const base = RULES.find((r) => r.match.test(text))?.info ??
    (p ? RULES.find((r) => r.match.test(p.description))?.info : undefined) ?? DEFAULT;
  return p ? { ...base, description: `${p.code}: ${p.description}` } : base;
}
