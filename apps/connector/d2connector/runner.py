"""Main connector loop: register device, stream live snapshots to RTDB, drain the
command queue behind the safety gate, and manage logging sessions."""
from __future__ import annotations

import time
import uuid
from typing import Any, Dict, Optional

from . import __version__
from .config import ConnectorConfig
from .firebase_rest import FirebaseClient, FirebaseError
from .safety import SafetyGate
from .sources import Source, make_source


class Runner:
    def __init__(self, cfg: ConnectorConfig, source: Source, interval: float = 0.5) -> None:
        self.cfg = cfg
        self.source = source
        self.interval = interval
        self.fb = FirebaseClient(cfg)
        self.gate = SafetyGate()
        self.uid: Optional[str] = None
        self._active_session: Optional[Dict[str, Any]] = None
        self._stop = False

    def _log(self, msg: str) -> None:
        print(f"[d2connector] {msg}", flush=True)

    def connect(self) -> None:
        if not (self.cfg.owner_email and self.cfg.owner_password):
            raise SystemExit(
                "No owner credentials. Set D2_OWNER_EMAIL / D2_OWNER_PASSWORD or run `d2connector pair`."
            )
        self.fb.ensure_account(self.cfg.owner_email, self.cfg.owner_password)
        self.uid = self.fb.uid
        self._log(f"authenticated as {self.cfg.owner_email} (uid={self.uid})")
        did = self.cfg.device_id
        self.fb.rtdb_put(f"users/{self.uid}/devices/{did}", {"name": self.cfg.device_name})
        self._write_meta(online=True)
        self._log(f"registered device {did} ({self.cfg.device_name})")

    def _write_meta(self, online: bool) -> None:
        self.fb.rtdb_put(
            f"devices/{self.cfg.device_id}/meta",
            {
                "ownerUid": self.uid,
                "name": self.cfg.device_name,
                "connectorVersion": __version__,
                "online": online,
                "lastSeen": int(time.time() * 1000),
            },
        )

    def run(self) -> None:
        self.connect()
        self._log(f"streaming live data every {self.interval}s. Ctrl-C to stop.")
        last_meta = 0.0
        try:
            while not self._stop:
                snap = self.source.poll()
                try:
                    self.fb.rtdb_put(f"devices/{self.cfg.device_id}/live", snap)
                except FirebaseError as e:
                    self._log(f"live push failed: {e}")
                if time.time() - last_meta > 3:
                    self._write_meta(online=True)
                    last_meta = time.time()
                self._drain_commands()
                time.sleep(self.interval)
        except KeyboardInterrupt:
            self._log("stopping…")
        finally:
            try:
                self._write_meta(online=False)
            except Exception:
                pass

    def _drain_commands(self) -> None:
        path = f"commands/{self.cfg.device_id}"
        try:
            cmds = self.fb.rtdb_get(path) or {}
        except FirebaseError as e:
            self._log(f"command read failed: {e}")
            return
        for cmd_id, cmd in cmds.items():
            if not isinstance(cmd, dict) or cmd.get("status") != "queued":
                continue
            self._handle(cmd_id, cmd)

    def _handle(self, cmd_id: str, cmd: Dict[str, Any]) -> None:
        action = cmd.get("action", "")
        ok, reason = self.gate.check(cmd)
        if not ok:
            self._log(f"rejected {action}: {reason}")
            self._patch(cmd_id, "error", {"ok": False, "error": reason})
            return
        self._patch(cmd_id, "acked")
        self._patch(cmd_id, "running")
        try:
            if action == "start_logging":
                result = self._start_logging()
            elif action == "stop_logging":
                result = self._stop_logging()
            else:
                result = self.source.command(action, cmd.get("params"))
            self._patch(cmd_id, "done" if result.get("ok", True) else "error", result)
            self._log(f"{action}: {result.get('message') or result.get('error') or 'ok'}")
        except Exception as e:
            self._patch(cmd_id, "error", {"ok": False, "error": f"{type(e).__name__}: {e}"})
            self._log(f"{action} failed: {e}")

    def _patch(self, cmd_id: str, status: str, result: Optional[Dict[str, Any]] = None) -> None:
        data: Dict[str, Any] = {"status": status}
        if result is not None:
            data["result"] = result
        try:
            self.fb.rtdb_patch(f"commands/{self.cfg.device_id}/{cmd_id}", data)
        except FirebaseError as e:
            self._log(f"patch failed: {e}")

    # ---- logging sessions (RTDB) ----
    def _start_logging(self) -> Dict[str, Any]:
        self.source.command("start_logging", None)
        sid = uuid.uuid4().hex[:12]
        session = {
            "deviceId": self.cfg.device_id,
            "module": self.source.module,
            "mode": self.source.mode,
            "startedAt": int(time.time() * 1000),
            "storagePath": f"users/{self.uid}/logs/{sid}.jsonl",
        }
        self.fb.rtdb_put(f"users/{self.uid}/sessions/{sid}", session)
        self._active_session = {"id": sid, **session}
        return {"ok": True, "message": "recording started"}

    def _stop_logging(self) -> Dict[str, Any]:
        self.source.command("stop_logging", None)
        if self._active_session:
            sid = self._active_session["id"]
            self.fb.rtdb_patch(
                f"users/{self.uid}/sessions/{sid}",
                {"endedAt": int(time.time() * 1000), "frameCount": 0},
            )
            self._active_session = None
        return {"ok": True, "message": "recording stopped"}


def run_connector(mock: bool, port: str = "auto", interval: float = 0.5) -> None:
    cfg = ConnectorConfig.load()
    source = make_source(mock, port)
    Runner(cfg, source, interval).run()
