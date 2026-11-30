"""Data sources the runner drives. MockSource needs no car; LiveSource wraps the in-repo
d2diag DataSources for the real K-line path (lazy-imported so --mock never needs pyserial)."""
from __future__ import annotations

from typing import Any, Callable, Dict, Optional

from . import contract


class Source:
    module: str = "motor"
    mode: str = "mock"
    recording: bool = False

    def disconnect(self) -> None:
        """Release the bus (live) — no-op for mock."""

    def poll(self) -> Dict[str, Any]:  # pragma: no cover - interface
        raise NotImplementedError

    def command(self, action: str, params: Optional[Dict[str, Any]]) -> Dict[str, Any]:  # pragma: no cover
        raise NotImplementedError


class MockSource(Source):
    """Synthetic data + command handling mirroring the web mock backend."""

    def __init__(self) -> None:
        self.module = "motor"
        self.mode = "mock"
        self.recording = False
        self._tick = 0
        self._cleared_until: Optional[int] = None

    def poll(self) -> Dict[str, Any]:
        self._tick += 1
        return contract.mock_snapshot(
            self.module, self._tick, cleared_until=self._cleared_until, recording=self.recording
        )

    def command(self, action: str, params: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        params = params or {}
        if action == "set_mode":
            self.mode = str(params.get("mode", self.mode))
            return {"ok": True, "message": f"mode -> {self.mode}"}
        if action == "select_module":
            self.module = str(params.get("module", self.module))
            return {"ok": True, "message": f"module -> {self.module}"}
        if action == "clear_faults":
            self._cleared_until = self._tick + 8
            return {"ok": True, "message": "fault memory cleared"}
        if action == "read_all_faults":
            return {"ok": True, "report": contract.mock_fault_report()}
        if action == "read_identity":
            return {"ok": True, "identity": {"homologation": "SUTDP008"} if self.module == "motor" else {}}
        if action == "start_logging":
            self.recording = True
            return {"ok": True, "message": "recording started"}
        if action == "stop_logging":
            self.recording = False
            return {"ok": True, "message": "recording stopped"}
        if action == "force_error":
            raise RuntimeError("simulated bus error (7F 21 11)")
        if action == "bleed_module":
            step = params.get("step")
            if step:
                return {"ok": True, "message": f"bleed step {step} cycled (mock)"}
            return {"ok": True, "message": "bleed sequence cycled (mock)"}
        # actuators / outputs
        return {"ok": True, "message": f"{action} actuated (mock)"}


class LiveSource(Source):
    """Adapter over d2diag DataSources (TD5 / SLABS). Imported lazily."""

    def __init__(self, port: str = "auto", module: str = "motor",
                 on_progress: Optional[Callable[[str], None]] = None) -> None:
        self.module = module
        self.mode = "live"
        self.recording = False
        self._port = port
        self._impl = None  # the active d2diag DataSource
        # called with human-readable progress while a module is being woken up
        self.on_progress = on_progress

    @property
    def port(self) -> str:
        return self._port

    def _ensure(self):
        if self._impl is not None:
            return self._impl
        if self.module not in ("motor", "slabs"):
            raise RuntimeError(f"live data for '{self.module}' is not supported yet (TD5 and SLABS only)")
        # Lazy import so --mock never needs pyserial.
        from d2diag.web.sources import Td5DataSource, SlabsDataSource  # type: ignore

        self._impl = (
            SlabsDataSource(self._port) if self.module == "slabs" else Td5DataSource(self._port)
        )
        self._impl.on_progress = self.on_progress
        return self._impl

    def disconnect(self) -> None:
        if self._impl is not None:
            try:
                self._impl.disconnect()
            except Exception:
                pass
            self._impl = None

    def poll(self) -> Dict[str, Any]:
        try:
            snap = self._ensure().poll()
            snap.setdefault("mode", "live")
            snap.setdefault("module", self.module)
            import time

            snap["ts"] = int(time.time() * 1000)
            return snap
        except Exception as e:  # surface as an error snapshot, never crash the loop
            import time

            return {
                "status": "error",
                "module": self.module,
                "mode": "live",
                "modes": ["live", "mock"],
                "signals": {},
                "faults": [],
                "error": f"{type(e).__name__}: {e}",
                "ts": int(time.time() * 1000),
            }

    def command(self, action: str, params: Optional[Dict[str, Any]]) -> Dict[str, Any]:
        params = params or {}
        if action == "select_module":
            self.module = str(params.get("module", self.module))
            self.disconnect()
            return {"ok": True, "message": f"module -> {self.module}"}
        if action == "read_all_faults":
            from d2diag import faultscan  # type: ignore

            return {"ok": True, "report": faultscan.read_all("live", self._port)}
        try:
            return self._ensure().command(action, params)
        except Exception as e:
            return {"ok": False, "error": f"{type(e).__name__}: {e}"}


def make_source(mock: bool, port: str = "auto") -> Source:
    return MockSource() if mock else LiveSource(port)
