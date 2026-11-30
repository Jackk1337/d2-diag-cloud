"""Local-first HTTP server: serves the built web app and a localhost API (live data via
SSE, commands, vehicles/sessions/history). Everything runs on one machine; no cloud."""
from __future__ import annotations

import json
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Optional

from . import __version__
from . import connection as conn
from .safety import SafetyGate
from .sources import LiveSource, MockSource, Source
from .store import Store

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".map": "application/json",
    ".webmanifest": "application/manifest+json",
}


class LocalServer:
    """Starts on demo (mock) data. The car is connected from the web app's "Connect car"
    wizard (POST /api/connect), or straight away when started with a serial port."""

    def __init__(
        self,
        mock: bool,
        serial_port: Optional[str],
        store: Store,
        web_dir: Optional[Path],
        device_name: str,
        interval: float = 0.5,
    ) -> None:
        # a port given on the command line (not --mock) → connect to it as soon as we serve
        self._autoconnect = None if mock or not serial_port else serial_port
        self._last_port: Optional[str] = None  # last port that connected successfully
        self.source: Source = MockSource()
        self.attempt = conn.Attempt(state="demo")
        self._conn_lock = threading.Lock()  # one connect attempt at a time
        self.store = store
        self.web_dir = web_dir
        self.device_name = device_name
        self.interval = interval
        self.gate = SafetyGate()
        self.lock = threading.Lock()  # serialize all source access
        self.latest: Dict[str, Any] = self.source.poll()
        self._active_session: Optional[Dict[str, Any]] = None

    # ---- background poller ----
    def _poll_loop(self) -> None:
        while True:
            with self.lock:
                try:
                    self.latest = self.source.poll()
                except Exception as e:  # keep the server alive on a bus error
                    self.latest = {**self.latest, "status": "error", "error": f"{type(e).__name__}: {e}"}
                self._track_link()
            time.sleep(self.interval)

    def _track_link(self) -> None:
        """Keep the connection state honest once connected: a live source that starts
        erroring is 'lost' (with a fix); one that recovers is 'connected' again."""
        a = self.attempt
        if self.source.mode != "live" or a.state not in ("connected", "lost"):
            return
        if self.latest.get("status") == "error":
            a.state = "lost"
            a.problem = conn.explain_error(self.latest.get("error") or "no response", "module", a.module)
        elif self.latest.get("status") == "connected":
            a.state, a.problem = "connected", None

    def meta(self) -> Dict[str, Any]:
        return {
            "name": self.device_name,
            "version": __version__,
            "mode": self.source.mode,
            "module": self.source.module,
            "connection": self.attempt.state,
            "online": True,
        }

    # ---- car connection (the "Connect car" wizard) ----
    def ports(self) -> Dict[str, Any]:
        ports = conn.list_ports()
        return {
            "ports": ports,
            "recommended": conn.recommended_port(ports),
            "problem": None if ports else conn.explain_no_cable(ports),
            "platform": conn._platform(),
            "lastPort": self._last_port,
        }

    def connection(self) -> Dict[str, Any]:
        return self.attempt.to_json()

    def start_connect(self, port: Optional[str], module: str = "motor") -> Dict[str, Any]:
        if module not in conn.LIVE_MODULES:
            return {"ok": False, "error": "Live connection supports the engine (TD5) and suspension (SLABS)."}
        if not self._conn_lock.acquire(blocking=False):
            return {"ok": False, "error": "A connection attempt is already running."}
        attempt = conn.Attempt(module=module, port=port, state="connecting", started=time.time())
        self.attempt = attempt
        threading.Thread(target=self._connect_worker, args=(attempt, port), daemon=True).start()
        return {"ok": True, **attempt.to_json()}

    def _connect_worker(self, attempt: "conn.Attempt", port: Optional[str]) -> None:
        try:
            # free the cable first: drop any live session and fall back to demo data
            with self.lock:
                self.source.disconnect()
                if self.source.mode == "live":
                    self.source = MockSource()
                    self.source.module = attempt.module
            if not conn.run_preflight(attempt, port):
                return
            time.sleep(0.3)  # W5: let the bus idle before the wake-up pattern

            ecu = conn.MODULE_NAMES[attempt.module]
            attempt.begin("module", ecu)

            def progress(msg: str) -> None:
                attempt.progress = msg
                attempt.steps[-1]["detail"] = msg
                self.latest = {**self.latest, "status": "connecting", "connect_phase": msg}

            live = LiveSource(attempt.port or "auto", attempt.module, on_progress=progress)
            progress(f"waking the {ecu}")
            with self.lock:
                snap = live.poll()
                if snap.get("status") == "connected":
                    self.source = live
                    self.latest = snap
                    self._last_port = attempt.port
                    attempt.done(f"connected to the {ecu}")
                    attempt.state, attempt.progress, attempt.finished = "connected", None, time.time()
                    return
                live.disconnect()
                self.latest = self.source.poll()
            attempt.fail(conn.explain_error(snap.get("error") or "no response", "module", attempt.module))
        except Exception as e:  # never leave the wizard spinning
            if attempt.steps and attempt.steps[-1]["status"] == "running":
                attempt.fail(conn._fix("Something went wrong", f"{type(e).__name__}: {e}"))
            else:
                attempt.state, attempt.problem = "failed", conn._fix("Something went wrong", str(e))
        finally:
            self._conn_lock.release()

    def disconnect(self) -> Dict[str, Any]:
        with self.lock:
            module = self.source.module
            self.source.disconnect()
            self.source = MockSource()
            self.source.module = module
            self.latest = self.source.poll()
        self.attempt = conn.Attempt(module=module, state="demo")
        return {"ok": True, "message": "disconnected — showing demo data"}

    # ---- command execution (safety-gated, serialized) ----
    def run_command(self, cmd: Dict[str, Any]) -> Dict[str, Any]:
        ok, reason = self.gate.check(cmd)
        if not ok:
            return {"ok": False, "error": reason}
        action = cmd.get("action", "")
        params = cmd.get("params") or {}
        if action == "set_mode":  # takes the lock itself (via disconnect / the connect worker)
            return self._set_mode(str(params.get("mode", self.source.mode)))
        with self.lock:
            try:
                if action == "start_logging":
                    return self._start_logging()
                if action == "stop_logging":
                    return self._stop_logging()
                if action == "select_module":
                    self.attempt.module = str(params.get("module", self.attempt.module))
                return self.source.command(action, params)
            except Exception as e:
                return {"ok": False, "error": f"{type(e).__name__}: {e}"}

    def _set_mode(self, mode: str) -> Dict[str, Any]:
        """MOCK ⇄ LIVE toggle. Going live reconnects to the last cable that worked; with
        none yet, the user is sent to the Connect car wizard."""
        if mode == self.source.mode:
            return {"ok": True, "message": f"mode -> {mode}"}
        if mode == "mock":
            return self.disconnect()
        if not self._last_port:
            return {"ok": False, "error": "Use “Connect car” to pick the cable first."}
        r = self.start_connect(self._last_port, self.source.module)
        return r if not r.get("ok") else {"ok": True, "message": "connecting to the car…"}

    def _start_logging(self) -> Dict[str, Any]:
        self.source.command("start_logging", None)
        sid = uuid.uuid4().hex[:12]
        session = {
            "id": sid,
            "deviceId": "local",
            "module": self.source.module,
            "mode": self.source.mode,
            "startedAt": int(time.time() * 1000),
            "storagePath": str(self.store.logs_dir() / f"{sid}.jsonl"),
        }
        self.store.upsert("sessions", session)
        self._active_session = session
        return {"ok": True, "message": "recording started"}

    def _stop_logging(self) -> Dict[str, Any]:
        self.source.command("stop_logging", None)
        if self._active_session:
            self._active_session["endedAt"] = int(time.time() * 1000)
            self._active_session["frameCount"] = 0
            self.store.upsert("sessions", self._active_session)
            self._active_session = None
        return {"ok": True, "message": "recording stopped"}

    def serve(self, host: str, port: int) -> ThreadingHTTPServer:
        srv = _make_server(self, host, port)  # bind first: if the port is taken, touch nothing
        threading.Thread(target=self._poll_loop, daemon=True).start()
        if self._autoconnect:
            self.start_connect(self._autoconnect, "motor")
        return srv


def _make_server(app: LocalServer, host: str, port: int) -> ThreadingHTTPServer:
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *_a):  # quiet
            pass

        def _json(self, obj: Any, code: int = 200) -> None:
            body = json.dumps(obj).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _body(self) -> Dict[str, Any]:
            n = int(self.headers.get("Content-Length", 0) or 0)
            if not n:
                return {}
            try:
                return json.loads(self.rfile.read(n) or b"{}")
            except json.JSONDecodeError:
                return {}

        # -------- GET --------
        def do_GET(self) -> None:
            path = self.path.split("?", 1)[0]
            if path == "/api/meta":
                return self._json(app.meta())
            if path == "/api/snapshot":
                return self._json(app.latest)
            if path == "/api/ports":
                return self._json(app.ports())
            if path == "/api/connection":
                return self._json(app.connection())
            if path == "/api/events":
                return self._sse()
            if path == "/api/vehicles":
                return self._json(app.store.list("vehicles"))
            if path == "/api/sessions":
                return self._json(app.store.list("sessions"))
            if path == "/api/history":
                return self._json(app.store.list("history"))
            if path.startswith("/api/logs/"):
                return self._serve_log(path.rsplit("/", 1)[-1])
            return self._serve_static(path)

        def _sse(self) -> None:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            try:
                while True:
                    payload = json.dumps(app.latest)
                    self.wfile.write(f"data: {payload}\n\n".encode())
                    self.wfile.flush()
                    time.sleep(app.interval)
            except (BrokenPipeError, ConnectionResetError, OSError):
                return

        def _serve_log(self, name: str) -> None:
            p = app.store.logs_dir() / name
            if ".." in name or not p.exists():
                return self._json({"error": "not found"}, 404)
            data = p.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Content-Disposition", f'attachment; filename="{name}"')
            self.end_headers()
            self.wfile.write(data)

        def _serve_static(self, path: str) -> None:
            if app.web_dir is None:
                return self._json({"error": "no web dir configured"}, 404)
            rel = path.lstrip("/") or "index.html"
            target = (app.web_dir / rel).resolve()
            # SPA fallback + traversal guard
            if app.web_dir.resolve() not in target.parents and target != app.web_dir.resolve():
                target = app.web_dir / "index.html"
            if not target.exists() or target.is_dir():
                target = app.web_dir / "index.html"
            if not target.exists():
                return self._json({"error": "web app not built"}, 404)
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", CONTENT_TYPES.get(target.suffix, "application/octet-stream"))
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        # -------- POST / DELETE --------
        def do_POST(self) -> None:
            path = self.path.split("?", 1)[0]
            if path == "/api/command":
                return self._json(app.run_command(self._body()))
            if path == "/api/connect":
                b = self._body()
                return self._json(app.start_connect(b.get("port") or None, str(b.get("module") or "motor")))
            if path == "/api/disconnect":
                return self._json(app.disconnect())
            if path == "/api/vehicles":
                return self._json(app.store.upsert("vehicles", self._body()))
            if path == "/api/history":
                return self._json(app.store.prepend("history", self._body()))
            return self._json({"error": "not found"}, 404)

        def do_DELETE(self) -> None:
            path = self.path.split("?", 1)[0]
            if path.startswith("/api/vehicles/"):
                app.store.delete("vehicles", path.rsplit("/", 1)[-1])
                return self._json({"ok": True})
            return self._json({"error": "not found"}, 404)

    return ThreadingHTTPServer((host, port), Handler)
