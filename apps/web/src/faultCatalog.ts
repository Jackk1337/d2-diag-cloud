/** Enrichment layer for fault strings the ECU already returns. We match on a numeric
 *  SLABS code (e.g. "020") or keywords in the text, and add severity + likely causes.
 *  The ECU's own text stays authoritative; this only augments it. */

export type Severity = "info" | "warning" | "critical";

export interface FaultInfo {
  severity: Severity;
  causes: string[];
}

interface Rule {
  match: RegExp;
  info: FaultInfo;
}

const RULES: Rule[] = [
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
  for (const r of RULES) if (r.match.test(text)) return r.info;
  return DEFAULT;
}
