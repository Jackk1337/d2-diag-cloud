"""Python mirror of packages/shared — snapshot shape + mock data generator.

Kept deliberately in step with packages/shared/src/{types,mock,catalog}.ts. The
connector writes plain dicts matching this shape to RTDB /devices/{id}/live.
"""
from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional

MODULES = ("motor", "slabs", "bcu")

# (name, unit, confidence, limits) — mirrors catalog.ts
TD5_FIELDS = {
    "rpm": ("rpm", "belagt", (0, 4800)),
    "speed": ("km/h", "belagt", (0, 200)),
    "battery": ("V", "belagt", (11.5, 15.5)),
    "coolant_temp": ("°C", "belagt", (-40, 110)),
    "air_temp": ("°C", "belagt", (-30, 90)),
    "fuel_temp": ("°C", "belagt", (-30, 100)),
    "ext_temp": ("°C", "kandidat", None),
    "manifold_press": ("bar", "belagt", (0.5, 2.8)),
    "maf": ("kg/hr", "kandidat", (0, 400)),
    "injection_qty": ("mg/st", "belagt", (0, 80)),
    "accel_way1": ("V", "belagt", (0, 5.1)),
    "accel_supply": ("V", "belagt", (4.8, 5.2)),
    "rpm_error": ("rpm", "belagt", (-300, 300)),
    "fuel_rate": ("L/h", "kandidat", None),
}
SLABS_FIELDS = {
    "height_left_mm": ("mm", "belagt", None),
    "height_right_mm": ("mm", "belagt", None),
    "abs_sensor_fl": ("V", "kandidat", None),
    "abs_sensor_fr": ("V", "kandidat", None),
    "battery": ("V", "belagt", (11.5, 15.5)),
}

MOCK_FAULTS = {
    "motor": ["inlet air temp. sensor — circuit (Current)"],
    "slabs": [
        "044: front right wheel speed sensor — output too low (Nanocom 020) (Logged)",
        "114: shuttle valve switch — electrical failure (Nanocom 027) (Logged)",
    ],
    "bcu": [],
}


def _status(value: float, limits: Optional[tuple]) -> Optional[str]:
    if not limits:
        return None
    lo, hi = limits
    if value < lo:
        return "low"
    if value > hi:
        return "high"
    return "ok"


def _jitter(tick: int, seed: int) -> float:
    x = math.sin(tick * 0.6 + seed * 12.9898) * 43758.5453
    return (x - math.floor(x)) * 2 - 1


def _sig(v: Optional[float], unit: str, s: Optional[str], c: str) -> Dict[str, Any]:
    return {"v": None if v is None else round(v * 100) / 100, "u": unit, "s": s, "c": c}


def _td5_signals(tick: int) -> Dict[str, Dict[str, Any]]:
    blip = 900 * math.sin((tick % 17) / 3 * math.pi) if tick % 17 < 3 else 0
    load = 1 if blip > 0 else 0

    def mk(name: str, v: float) -> Dict[str, Any]:
        unit, c, limits = TD5_FIELDS[name]
        return _sig(v, unit, _status(v, limits), c)

    out = {
        "rpm": mk("rpm", 812 + blip + _jitter(tick, 1) * 15),
        "speed": mk("speed", 0),
        "battery": mk("battery", 14.2 + _jitter(tick, 3) * 0.15),
        "coolant_temp": mk("coolant_temp", min(88, 20 + tick * 0.35) + _jitter(tick, 2) * 0.4),
        "air_temp": mk("air_temp", 24 + _jitter(tick, 4) * 0.5),
        "fuel_temp": mk("fuel_temp", 30 + tick * 0.05 + _jitter(tick, 5) * 0.3),
        "manifold_press": mk("manifold_press", (1.6 if load else 1.0) + _jitter(tick, 6) * 0.03),
        "maf": mk("maf", (190 if load else 60) + _jitter(tick, 7) * 4),
        "injection_qty": mk("injection_qty", (24 if load else 11) + _jitter(tick, 8) * 0.5),
        "accel_way1": mk("accel_way1", (1.8 if load else 0.72) + _jitter(tick, 9) * 0.02),
        "accel_supply": mk("accel_supply", 5.0 + _jitter(tick, 11) * 0.02),
        "rpm_error": mk("rpm_error", _jitter(tick, 12) * 40),
        "fuel_rate": mk("fuel_rate", (3.2 if load else 0.9) + _jitter(tick, 26) * 0.1),
    }
    et = _sig(150.0, "°C", "suspect", "kandidat")
    out["ext_temp"] = et
    # Switch inputs (21 1E/36) — candidate bits. A few toggle so the panel is visibly live.
    switches = ["brake_1", "brake_2", "clutch", "transfer_ratio", "gearbox_pos",
                "cruise_control", "cruise_resume", "set_accelerate",
                "ac_clutch_req", "ac_clutch_drive", "ac_fan_req", "ac_fan_drive"]
    on = {"brake_1": tick % 8 < 3, "clutch": tick % 12 < 2, "ac_fan_req": load == 1,
          "ac_fan_drive": load == 1, "gearbox_pos": True}
    for name in switches:
        out[name] = _sig(1.0 if on.get(name, False) else 0.0, "", None, "kandidat")
    return out


def _slabs_signals(tick: int) -> Dict[str, Dict[str, Any]]:
    def mk(name: str, v: float) -> Dict[str, Any]:
        unit, c, limits = SLABS_FIELDS[name]
        return _sig(v, unit, _status(v, limits), c)

    h = 130 + math.sin(tick * 0.3) * 4
    return {
        "height_left_mm": mk("height_left_mm", h + _jitter(tick, 1) * 0.5),
        "height_right_mm": mk("height_right_mm", h + 1.2 + _jitter(tick, 2) * 0.5),
        "abs_sensor_fl": mk("abs_sensor_fl", 2.3 + _jitter(tick, 3) * 0.05),
        "abs_sensor_fr": mk("abs_sensor_fr", 2.31 + _jitter(tick, 4) * 0.05),
        "battery": mk("battery", 14.1 + _jitter(tick, 7) * 0.15),
    }


def mock_snapshot(
    module: str,
    tick: int,
    cleared_until: Optional[int] = None,
    recording: bool = False,
) -> Dict[str, Any]:
    signals = _td5_signals(tick) if module == "motor" else _slabs_signals(tick) if module == "slabs" else {}
    suppressed = cleared_until is not None and tick < cleared_until
    return {
        "status": "connected",
        "source": f"{module}-mock",
        "module": module,
        "mode": "mock",
        "modes": ["live", "mock"],
        "signals": signals,
        "faults": [] if suppressed else MOCK_FAULTS[module],
        "connect_phase": None,
        "logging": {"recording": recording},
        "ts": int(time.time() * 1000),
    }


def mock_fault_report() -> List[Dict[str, Any]]:
    return [
        {"module": "TD5", "status": "faults", "faults": MOCK_FAULTS["motor"]},
        {"module": "SLABS", "status": "faults", "faults": MOCK_FAULTS["slabs"]},
        {"module": "Airbag", "status": "faults", "faults": ["passenger airbag — resistance high (Logged)"], "note": "experimental"},
        {"module": "ACE", "status": "unimplemented", "faults": [], "note": "live decoding not implemented"},
        {"module": "Auto Gearbox", "status": "unimplemented", "faults": [], "note": "payload decode unfinished"},
        {"module": "BCU", "status": "unimplemented", "faults": [], "note": "read-only; EKA gated"},
    ]
