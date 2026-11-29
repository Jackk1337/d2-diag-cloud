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
pip install -e apps/connector         # the local server (stdlib only; add d2diag later for the car)

# build the UI and launch — opens your browser at http://localhost:8787
npm run app
```
`npm run app` builds the web app and starts the connector serving it with synthetic data.
Everything works: live gauges, codes read/clear + all-module scan, service tests incl. the
ABS-bleed wizard, logging, vehicles/garage (persist across restarts), dark/light theme, units.

### Just the UI (fast dev loop)
```bash
npm run dev        # Vite dev server at :5173, in-browser mock data (no connector)
```

## With the car
```bash
pip install -e ../discovery2-diag      # the proven d2diag K-line stack
python -m d2connector serve --serial auto --open
```

## Where things live
```
apps/web/          React + TS + Vite + Tailwind UI
apps/connector/    Python local server (serves UI + /api), reuses d2diag; PyInstaller target
packages/shared/   TS data contract + mock generator
```
Local data (vehicles, sessions, fault history, logs) is stored per-OS:
`%APPDATA%\d2diag` (Windows) · `~/Library/Application Support/d2diag` (macOS) ·
`~/.local/share/d2diag` (Linux).

## Commands
| command | what |
|---|---|
| `npm run app` | build UI + serve locally (mock), open browser |
| `python -m d2connector serve --mock\|--serial auto [--port N] [--open]` | run the local server |
| `d2connector config` | show config + data dir |
| `npm run dev` | UI-only dev server (mock) |
| `npm test` | web + shared tests (Vitest) |
| `python3 apps/connector/tests/test_*.py` | connector tests |

## Packaging → double-click binary
A PyInstaller spec bundles the connector **and** the built web UI into one file (no Python
install needed by the end user):
```bash
npm run build                       # build the UI first
bash apps/connector/build_binary.sh # → apps/connector/dist/d2connector  (this OS)
./apps/connector/dist/d2connector serve --mock --open
```
Cross-OS binaries (`.exe` / macOS / Linux) build in CI — `.github/workflows/build.yml` runs
on `windows/macos/ubuntu` runners on a `v*` tag, **bundles the d2diag live stack (car-ready)**,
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
