# d2connector

Local USB↔cloud bridge for D2 Diag Cloud. Owns the K-line cable and all real-time protocol
timing + **local safety gating**, reusing the proven [`d2diag`](../../../discovery2-diag) stack
for the live path. Streams live snapshots to Firebase RTDB and drains a command queue.

`--mock` needs no car, no cable, and no `d2diag` — only `requests`.

## Install (dev)
```bash
python3 -m venv .venv
.venv/bin/pip install requests          # mock mode
.venv/bin/pip install -e ../../../discovery2-diag   # add the live (car) path
```

## Use
```bash
# configure owner account + device (v1: email/password; prod: pairing-code → custom token)
.venv/bin/python -m d2connector pair

# run against the Firebase emulator with synthetic data
D2_OWNER_EMAIL=you@example.com D2_OWNER_PASSWORD=test123 \
  .venv/bin/python -m d2connector run --mock

# run against the car
.venv/bin/python -m d2connector run --serial auto
```

## Safety model
`safety.py` rejects **stale** commands (older than 30 s), **replayed** commands (seen nonce),
**unknown** actions, and actuator commands that weren't confirmed in the UI. Live sources add
vehicle-state checks. The cloud is never in the protocol timing loop.

## Config
Env (or `connector-state.json` via `pair`): `D2_PROJECT_ID`, `D2_API_KEY`, `D2_EMULATOR_HOST`,
`D2_USE_EMULATOR`, `D2_OWNER_EMAIL`, `D2_OWNER_PASSWORD`, `D2_DEVICE_NAME`. See `d2connector config`.

## Packaging (later)
`pyinstaller -F -n d2connector d2connector/__main__.py` per OS (CI matrix) → a `.exe` for
Windows, a binary/.app for macOS, a binary for Linux.
