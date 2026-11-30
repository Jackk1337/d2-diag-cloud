# D2 Diag

A **local-first**, touch-friendly diagnostic app for the **Land Rover Discovery 2 Td5**.
Everything runs on your own machine — a small Python server serves the web UI *and* talks to
the K-line cable. No cloud, no accounts, works with no internet. (A small optional API may be
added later for extras; the app doesn't need it.)

Autel-MaxiCom-style, four sections: **Code Reading · Live Data · Service Items · Logging**.

## How it works
```
┌─────────────────────────────────────────────┐
│  Python connector (localhost:8787)           │
│   • serves the built web UI                   │
│   • /api  → live data (SSE), commands,        │──USB──▶ car
│            vehicles, sessions, history        │  K-line
│   • reuses the proven d2diag K-line stack     │   (or --mock)
│   • stores data in a local JSON file          │
└───────────────┬─────────────────────────────┘
                │  http://localhost:8787
          your browser (the web app)
```
The connector owns all real-time timing and safety gating; the browser is just the UI.

## Run it (no car needed — mock mode)
```bash
# one-time
npm install
pip install -e apps/connector         # the local server + K-line stack (only dep: pyserial)

# build the UI and launch — opens your browser at http://localhost:8787
npm run app
```
`npm run app` builds the web app and starts the connector serving it. It starts on demo data;
click **Connect car** to talk to the real car (see below).
Everything works: live gauges, codes read/clear + all-module scan, service tests incl. the
ABS-bleed wizard, logging, vehicles/garage (persist across restarts), dark/light theme, units.

### Just the UI (fast dev loop)
```bash
npm run dev        # Vite dev server at :5173, in-browser mock data (no connector)
```

## With the car
1. Plug the K-line cable (KKL / VAG-COM 409.1, FTDI or CH340) into the laptop and into the
   diagnostic socket under the dashboard (driver's side). Key to **position II**.
2. Start D2 Diag (`npm run app`, or double-click the binary) and click **Connect car**.
3. Pick **Engine (Td5)** or **ABS / Suspension (SLABS)** → **Connect**.

The wizard finds the cable by itself and checks, in order: cable present → port opens →
cable powered by the car (echo test) → module wakes up. If a check fails it says what's
wrong in plain English and how to fix it, e.g. the Linux `dialout` permission (with the
command to copy), brltty stealing a CH340, the cable not plugged into the car, ignition off,
or SLABS needing ~28 s of quiet before a retry. Your choice of module and cable is remembered.

Command-line users can still connect at start: `python -m d2connector serve --serial auto --open`.

### Linux: one-time permission
Serial ports belong to the `dialout` group. If the wizard says so, run
`sudo usermod -aG dialout $USER` and log out/in.

## Where things live
```
apps/web/          React + TS + Vite + Tailwind UI
apps/connector/    Python local server (serves UI + /api) + d2diag K-line stack; PyInstaller target
packages/shared/   TS data contract + mock generator
```

## Standalone
This repo is **self-contained**: it builds and runs with only `pyserial` (no other repo is
imported, read, or checked out — the K-line stack is vendored in `apps/connector/d2diag`). The
reverse-engineering of the Nanocom handheld is a separate workflow in its own repos; what's
learned there is applied here by hand, never depended on. The car-protocol / RE notes live in
the **open-lr-diag** database repo.
Local data (vehicles, sessions, fault history, logs) is stored per-OS:
`%APPDATA%\d2diag` (Windows) · `~/Library/Application Support/d2diag` (macOS) ·
`~/.local/share/d2diag` (Linux).

## Commands
| command | what |
|---|---|
| `npm run app` | build UI + serve locally (mock), open browser |
| `d2connector` | start + open the browser (same as `serve --open`) |
| `python -m d2connector serve [--serial PORT\|auto] [--port N] [--open]` | run the local server (demo data until connected) |
| `d2connector config` | show config + data dir |
| `npm run dev` | UI-only dev server (mock) |
| `npm test` | web + shared tests (Vitest) |
| `npm run test:connector` | connector + K-line stack tests (pytest) |

## Packaging → double-click binary
A PyInstaller spec bundles the connector **and** the built web UI into one file (no Python
install needed by the end user):
```bash
npm run build                       # build the UI first
bash apps/connector/build_binary.sh # → apps/connector/dist/d2connector  (this OS)
./apps/connector/dist/d2connector          # starts and opens the browser
```
Cross-OS binaries (`.exe` / macOS / Linux) build in CI — `.github/workflows/build.yml` runs
on `windows/macos/ubuntu` runners on a `v*` tag, **bundles the in-repo K-line stack (car-ready)**,
and attaches the binaries + SHA256 sums to a GitHub Release:
```bash
git tag v0.1.0 && git push --tags
```
The binaries are unsigned by default; see **[DISTRIBUTING.md](DISTRIBUTING.md)** for how users
run them per-OS and how to add macOS notarization / Windows code-signing.

## Scope
Local-first v1. Modules: **TD5** (full) + **SLABS** (full) live data + service tests; **BCU**
read-only; ACE/autobox/airbag fault-read experimental. Not included: a cloud/API (deferred),
the BCU EKA (Valeo seed→key still unknown), and prebuilt binaries (planned).

## Credits
The K-line / KWP2000 stack (`apps/connector/d2diag`) comes from the MIT-licensed
[discovery2-diag](https://github.com/Leijoma/discovery2-diag) by leijoma and contributors.
See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md). The car-protocol and reverse-engineering
notes live in the separate **open-lr-diag** database repo.
