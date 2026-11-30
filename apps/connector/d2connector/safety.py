"""Local command safety gate.

The cloud only dispatches high-level intents; this gate is the connector's own
defence. It rejects stale or replayed commands and enforces that actuator/output
tests arrive via the confirmed path. Live sources add vehicle-state checks on top.
"""
from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Dict, Set, Tuple

# Actions that change hardware state — must be fresh, unique, and UI-confirmed.
ACTUATOR_PREFIXES = ("output_", "injector_")
ACTUATOR_ACTIONS = {
    "buzzer", "compressor", "exhaust", "pump_on", "pump_off",
    "raise_left", "raise_right", "lower_left", "lower_right",
    "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr",
    "bleed_power_on", "bleed_power_off", "bleed_module",
    "clear_faults",
}
CONTROL_ACTIONS = {"set_mode", "select_module", "read_all_faults", "read_identity", "read_block", "start_logging", "stop_logging"}


def is_actuator(action: str) -> bool:
    return action.startswith(ACTUATOR_PREFIXES) or action in ACTUATOR_ACTIONS


@dataclass
class SafetyGate:
    max_age_s: float = 30.0
    _seen: Set[str] = field(default_factory=set)

    def check(self, cmd: Dict) -> Tuple[bool, str]:
        action = cmd.get("action", "")
        if not action:
            return False, "missing action"
        if not (is_actuator(action) or action in CONTROL_ACTIONS):
            return False, f"unknown action '{action}'"

        nonce = cmd.get("nonce") or cmd.get("id") or ""
        if nonce and nonce in self._seen:
            return False, "replayed command rejected"

        ts = cmd.get("ts")
        if isinstance(ts, (int, float)):
            age = time.time() - ts / 1000.0
            if age > self.max_age_s:
                return False, f"stale command rejected ({age:.0f}s old)"
            if age < -5:
                return False, "command timestamp is in the future"

        # State-changing commands must have been confirmed in the UI.
        if is_actuator(action) and not cmd.get("requireConfirm", False):
            return False, "actuator command not confirmed"

        if nonce:
            self._seen.add(nonce)
        return True, "ok"
