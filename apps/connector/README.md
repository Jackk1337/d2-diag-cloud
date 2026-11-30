# d2connector

The local server for D2 Diag. Serves the built web app and a localhost API (live data over
SSE, commands, vehicles/sessions/history, the Connect-car wizard) and talks to the K-line
cable through the in-repo **`d2diag`** K-line/KWP2000 stack (`./d2diag`, from
discovery2-diag, MIT). Only runtime dependency: **pyserial**. Owns all real-time protocol
timing and local safety gating.

## Install
```bash
python3 -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
pytest -q                              # connector + K-line stack (no hardware needed)
```

## Use
```bash
python -m d2connector                   # start on demo data and open the browser → "Connect car"
python -m d2connector serve --serial auto --open   # connect to the car straight away
# options: --port 8787  --web <dist dir>  --open  --mock
python -m d2connector config            # show config + data dir
```

## Layout
```
d2connector/   the server: localserver (HTTP/SSE), connection (wizard checks), sources, safety, store
d2diag/        K-line stack: transport → kline → kwp2000 → session → td5/slabs/airbag/bcu
tests/         pytest for both
```

## API (same-origin, localhost)
`GET /api/meta` · `GET /api/snapshot` · `GET /api/events` (SSE) · `POST /api/command`
`GET/POST /api/vehicles` · `DELETE /api/vehicles/{id}` · `GET /api/sessions`
`GET/POST /api/history` · `GET /api/logs/{id}` · static web app with SPA fallback.
Car connection: `GET /api/ports` · `POST /api/connect {port?, module}` · `GET /api/connection`
· `POST /api/disconnect`.

## Safety
`safety.py` rejects stale (>30 s), replayed (seen nonce), unknown, or unconfirmed actuator
commands before any bus access. The browser is never in the timing loop.

## Data
JSON files in the per-OS data dir (`datadir.py`): `%APPDATA%\d2diag`,
`~/Library/Application Support/d2diag`, or `~/.local/share/d2diag`. Override with `D2_DATA_DIR`.

## Packaging (later)
`pyinstaller -F -n d2connector d2connector/__main__.py` per OS → one binary per platform.
