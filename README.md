# D2 Diag Cloud

A touch-first, Autel-MaxiCom-style **cloud diagnostic suite for the Land Rover Discovery 2
Td5**. Built as SaaS: a web app (Vercel) + Firebase + a small local **connector** that
bridges the USB K-line cable to the cloud, reusing the car-proven
[`discovery2-diag`](../discovery2-diag) protocol stack.

Four sections, Autel-style: **Code Reading**, **Live Data**, **Service Items**, **Logging**.

## Architecture

```
┌────────────┐   Firebase (Auth + Realtime DB + Storage)   ┌──────────────┐
│  Web app   │  ── live snapshot (RTDB) ◀──────────────────│  Connector   │
│ React+Vite │  ── commands (RTDB) ───────────────────────▶│  (Python)    │──USB──▶ car
│ (Vercel)   │  ── sessions / fault history / logs          │ reuses d2diag│  K-line
└────────────┘                                              └──────────────┘
```

- **The connector owns all real-time protocol timing and safety gating.** The cloud only
  dispatches high-level commands; the connector rejects stale/replayed commands and
  re-checks actuator safety locally before touching the bus.
- **Live data** streams connector → RTDB `/devices/{id}/live` → web (one subscription).
- **Commands** go web → RTDB `/commands/{id}/{cmdId}` → connector → result patched back, with
  a full lifecycle (queued → acked → running → done/error) and a hard client timeout.

## Repo layout
```
apps/web/          React + TS + Vite + Tailwind SPA (→ Vercel)
apps/connector/    Python agent; reuses d2diag; PyInstaller target
packages/shared/   TS data contract (Snapshot/Command/ServiceItem/…) + mock generator
firebase/          emulator config, RTDB + Storage security rules
```

## Quick start — zero setup (in-browser mock)
The web app ships with a full in-browser **mock backend**, so you can see the whole product
with no cloud and no car:
```bash
npm install
npm run dev            # http://localhost:5173  (sign in with any email/password)
```
Everything works: live gauges move, codes read/clear, service tests run behind safety
confirms, logging sessions record. A **MOCK** badge is shown so it's never mistaken for live.

## Full pipeline — Firebase emulator + connector (no car needed)
Three terminals:
```bash
# 1) Firebase emulators (Auth + RTDB + Storage)   — needs Java 11+
npm run emulators

# 2) Connector in mock mode (pushes synthetic data to the emulator)
cd apps/connector
D2_OWNER_EMAIL=you@example.com D2_OWNER_PASSWORD=test123 \
  .venv/bin/python -m d2connector run --mock

# 3) Web app pointed at the emulator
cd apps/web
printf "VITE_BACKEND=firebase\nVITE_USE_EMULATOR=1\n" > .env.local
npm run dev
```
Sign up in the web app with the **same email/password** the connector uses; the device shows
**online** and live mock data flows end to end.

## With the car
Install the connector's live deps and point it at the cable:
```bash
cd apps/connector
.venv/bin/pip install -e ../../../discovery2-diag   # the proven d2diag stack
.venv/bin/python -m d2connector run --serial auto
```

## Scripts
| command | what |
|---|---|
| `npm run dev` | web app (mock backend) |
| `npm run build` | typecheck + build shared & web |
| `npm run test` | shared contract + web render tests (Vitest) |
| `npm run emulators` | Firebase Auth/RTDB/Storage emulators |
| `python -m d2connector run --mock` | connector against the emulator |

## Testing
- Web + shared: `npm test` (Vitest).
- Connector: `cd apps/connector && python3 tests/test_connector.py` (or `pytest`).

## Status / scope
v1 is **deploy-ready scaffold, runnable fully locally**. Real Vercel/Firebase deploy needs
your accounts (configs are in place). Modules: **TD5** (full) and **SLABS** (full) with live
data + service tests; **BCU** read-only; ACE/autobox/airbag fault-read experimental via the
all-module scan. Out of scope for v1: Go/Rust connector, Android/iOS, billing, and the
BCU EKA/Valeo seed→key (still unknown).
