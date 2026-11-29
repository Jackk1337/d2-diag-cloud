# d2connector

The local server for D2 Diag. Serves the built web app and a localhost API (live data over
SSE, commands, vehicles/sessions/history) and talks to the K-line cable, reusing the proven
[`d2diag`](../../../discovery2-diag) stack for the live path. **Stdlib only** for mock/serve —
no third-party deps. Owns all real-time protocol timing and local safety gating.

## Install
```bash
pip install -e .                       # mock/serve (stdlib only)
pip install -e ../../../discovery2-diag   # add the live (car) path
```

## Use
```bash
# serve the UI + API with synthetic data, open a browser
python -m d2connector serve --mock --open

# serve against the car
python -m d2connector serve --serial auto

# options: --port 8787  --web <dist dir>  --open
python -m d2connector config            # show config + data dir
```

## API (same-origin, localhost)
`GET /api/meta` · `GET /api/snapshot` · `GET /api/events` (SSE) · `POST /api/command`
`GET/POST /api/vehicles` · `DELETE /api/vehicles/{id}` · `GET /api/sessions`
`GET/POST /api/history` · `GET /api/logs/{id}` · static web app with SPA fallback.

## Safety
`safety.py` rejects stale (>30 s), replayed (seen nonce), unknown, or unconfirmed actuator
commands before any bus access. The browser is never in the timing loop.

## Data
JSON files in the per-OS data dir (`datadir.py`): `%APPDATA%\d2diag`,
`~/Library/Application Support/d2diag`, or `~/.local/share/d2diag`. Override with `D2_DATA_DIR`.

## Packaging (later)
`pyinstaller -F -n d2connector d2connector/__main__.py` per OS → one binary per platform.
