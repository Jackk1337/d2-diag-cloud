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
from .safety import SafetyGate
from .sources import Source, make_source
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
    def __init__(
        self,
        mock: bool,
        serial_port: str,
        store: Store,
        web_dir: Optional[Path],
        device_name: str,
        interval: float = 0.5,
    ) -> None:
        self._serial_port = serial_port
        self.source: Source = make_source(mock, serial_port)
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
            time.sleep(self.interval)

    def meta(self) -> Dict[str, Any]:
        return {
            "name": self.device_name,
            "version": __version__,
            "mode": self.source.mode,
            "module": self.source.module,
            "online": True,
        }

    # ---- command execution (safety-gated, serialized) ----
    def run_command(self, cmd: Dict[str, Any]) -> Dict[str, Any]:
        ok, reason = self.gate.check(cmd)
        if not ok:
            return {"ok": False, "error": reason}
        action = cmd.get("action", "")
        params = cmd.get("params") or {}
        with self.lock:
            try:
                if action == "set_mode":
                    return self._switch_mode(str(params.get("mode", self.source.mode)))
                if action == "start_logging":
                    return self._start_logging()
                if action == "stop_logging":
                    return self._stop_logging()
                return self.source.command(action, params)
            except Exception as e:
                return {"ok": False, "error": f"{type(e).__name__}: {e}"}

    def _switch_mode(self, mode: str) -> Dict[str, Any]:
        """Swap the live source between mock and the K-line, preserving the module."""
        if mode == self.source.mode:
            return {"ok": True, "message": f"mode -> {mode}"}
        module = self.source.module
        self.source = make_source(mode == "mock", self._serial_port)
        if module != self.source.module:
            try:
                self.source.command("select_module", {"module": module})
            except Exception:
                pass
        self.latest = self.source.poll()
        return {"ok": True, "message": f"mode -> {mode}"}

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
        threading.Thread(target=self._poll_loop, daemon=True).start()
        srv = _make_server(self, host, port)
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
