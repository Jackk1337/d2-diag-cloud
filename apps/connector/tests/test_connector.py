"""Unit tests for the connector's car-free logic: contract, safety gate, mock source.
Runnable with `python3 -m pytest` or directly: `python3 tests/test_connector.py`."""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from d2connector import contract, safety
from d2connector.sources import MockSource


def test_mock_snapshot_shape():
    s = contract.mock_snapshot("motor", 5)
    assert s["module"] == "motor"
    assert s["mode"] == "mock"
    assert s["signals"]["rpm"]["u"] == "rpm"
    assert s["signals"]["ext_temp"]["s"] == "suspect"
    assert isinstance(s["faults"], list)


def test_mock_snapshot_warms_and_clears():
    assert contract.mock_snapshot("motor", 2, cleared_until=5)["faults"] == []
    assert len(contract.mock_snapshot("motor", 6, cleared_until=5)["faults"]) > 0
    a = contract.mock_snapshot("motor", 1)["signals"]["coolant_temp"]["v"]
    b = contract.mock_snapshot("motor", 50)["signals"]["coolant_temp"]["v"]
    assert b > a


def test_fault_report_has_six_modules():
    rep = contract.mock_fault_report()
    assert len(rep) == 6
    assert any(r["module"] == "BCU" and r["status"] == "unimplemented" for r in rep)


def test_safety_rejects_stale_replay_unknown_and_unconfirmed():
    gate = safety.SafetyGate(max_age_s=30)
    now = int(time.time() * 1000)
    # valid control command
    assert gate.check({"action": "read_identity", "ts": now, "nonce": "ni"})[0]  # read-only control, allowed
    ok, _ = gate.check({"action": "read_all_faults", "ts": now, "nonce": "n1"})
    assert ok
    # replay of same nonce
    ok, reason = gate.check({"action": "read_all_faults", "ts": now, "nonce": "n1"})
    assert not ok and "replay" in reason.lower()
    # stale
    ok, reason = gate.check({"action": "set_mode", "ts": now - 60_000, "nonce": "n2"})
    assert not ok and "stale" in reason.lower()
    # unknown action
    ok, reason = gate.check({"action": "launch_rockets", "ts": now, "nonce": "n3"})
    assert not ok and "unknown" in reason.lower()
    # actuator without confirm
    ok, reason = gate.check({"action": "pump_on", "ts": now, "nonce": "n4"})
    assert not ok and "confirm" in reason.lower()
    # actuator with confirm passes
    ok, _ = gate.check({"action": "pump_on", "ts": now, "nonce": "n5", "requireConfirm": True})
    assert ok


def test_mock_source_commands():
    src = MockSource()
    assert src.poll()["module"] == "motor"
    assert src.command("select_module", {"module": "slabs"})["ok"]
    assert src.module == "slabs"
    assert src.command("set_mode", {"mode": "live"})["ok"]
    r = src.command("read_all_faults", None)
    assert r["ok"] and len(r["report"]) == 6
    src.command("select_module", {"module": "motor"})
    ident = src.command("read_identity", None)
    assert ident["ok"] and ident["identity"]["homologation"] == "SUTDP008"
    assert src.command("clear_faults", None)["ok"]
    assert src.command("start_logging", None)["ok"] and src.recording is True
    assert src.command("stop_logging", None)["ok"] and src.recording is False
    assert src.command("output_fuel_pump", None)["ok"]


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    for fn in fns:
        fn()
        print(f"ok  {fn.__name__}")
    print(f"\n{len(fns)} connector tests passed")
