"""Connect-car wizard: cable discovery, the stepwise checks, plain-English problems, and the
/api/connect + /api/connection endpoints — all without a cable or a car."""
import errno
import json
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

import pytest

from d2connector import connection as conn
from d2connector import localserver
from d2connector.localserver import LocalServer
from d2connector.store import Store

KKL = {"device": "/dev/ttyUSB0", "label": "FTDI FT232R USB UART", "chip": "FTDI FT232R",
       "vid": 0x0403, "pid": 0x6001, "serial": "A1", "likely": True, "accessible": True,
       "group": "dialout"}


# ---------------------------------------------------------------- preflight --
def _run(ports, echo=True, port="auto"):
    a = conn.Attempt(state="connecting")

    def echo_fn(_dev):
        if isinstance(echo, BaseException):
            raise echo
        return echo

    ok = conn.run_preflight(a, port, ports_fn=lambda: ports, echo_fn=echo_fn)
    return ok, a


def test_no_cable_explains_plugging_in():
    ok, a = _run([])
    assert not ok and a.state == "failed"
    assert a.steps[-1] == {**a.steps[-1], "id": "cable", "status": "failed"}
    assert "No diagnostic cable" in a.problem["title"] or "plugged in" in a.problem["title"]


def test_linux_permission_problem_gives_the_command():
    ok, a = _run([{**KKL, "accessible": False}])
    assert not ok
    assert a.problem["command"] == "sudo usermod -aG dialout $USER"


def test_no_echo_means_not_plugged_into_the_car():
    ok, a = _run([KKL], echo=False)
    assert not ok
    assert [s["status"] for s in a.steps] == ["ok", "ok", "failed"]
    assert a.steps[-1]["id"] == "power"
    assert "power" in a.problem["title"].lower()


def test_busy_port_is_explained():
    ok, a = _run([KKL], echo=OSError(errno.EBUSY, "Device or resource busy"))
    assert not ok and a.steps[-1]["id"] == "open"
    assert "another program" in a.problem["title"]


def test_auto_picks_the_recommended_cable_and_passes():
    ok, a = _run([KKL], echo=True)
    assert ok and a.port == "/dev/ttyUSB0"
    assert [s["id"] for s in a.steps] == ["cable", "open", "power"]
    assert all(s["status"] == "ok" for s in a.steps)


# ---------------------------------------------------------------- explain ----
@pytest.mark.parametrize("err,module,needle", [
    ("KLineTimeout: no response to StartCommunication", "motor", "ignition"),
    ("KWP2000Error: 03 7F 81 10", "motor", "OFF"),
    ("KLineTimeout: no C1", "slabs", f"{conn.SLABS_QUIET_S} seconds"),
    ("RuntimeError: live data for 'bcu' is not supported yet", "bcu", "not supported"),
])
def test_module_errors_have_actionable_hints(err, module, needle):
    p = conn.explain_error(err, "module", module)
    assert needle.lower() in (p["title"] + " " + p["hint"]).lower()


def test_slabs_failure_reports_a_retry_countdown():
    a = conn.Attempt(module="slabs", state="connecting")
    a.begin("module")
    a.fail({"title": "x", "hint": "y"})
    assert 0 < a.to_json()["retryAfter"] <= conn.SLABS_QUIET_S


# ---------------------------------------------------------------- echo -------
class _FakeSerial:
    def __init__(self, echo):
        self.echo, self.sent, self.closed = echo, b"", False

    def reset_input_buffer(self):
        pass

    def write(self, b):
        self.sent += b

    def flush(self):
        pass

    def read(self, n):
        return self.sent[:n] if self.echo else b""

    def close(self):
        self.closed = True


@pytest.mark.parametrize("echo", [True, False])
def test_echo_test(echo):
    fake = _FakeSerial(echo)
    assert conn.echo_test("/dev/x", opener=lambda d: fake) is echo
    assert fake.closed and fake.sent == b"\x00"


# ---------------------------------------------------------------- server -----
def _req(base, path, body=None):
    data = None if body is None else json.dumps(body).encode()
    r = urllib.request.Request(base + path, data=data, method="POST" if body is not None else "GET",
                               headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(r, timeout=3) as resp:
        return json.loads(resp.read())


@pytest.fixture
def server(monkeypatch):
    monkeypatch.setattr(conn, "list_ports", lambda: [KKL])
    monkeypatch.setattr(conn, "echo_test", lambda d, opener=None: True)
    with tempfile.TemporaryDirectory() as d:
        app = LocalServer(mock=False, serial_port=None, store=Store(Path(d)), web_dir=None,
                          device_name="t", interval=0.05)
        srv = app.serve("127.0.0.1", 0)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        yield app, f"http://127.0.0.1:{srv.server_address[1]}"
        srv.shutdown()


def _wait(base, until=("connected", "failed")):
    for _ in range(100):
        c = _req(base, "/api/connection")
        if c["state"] in until:
            return c
        time.sleep(0.05)
    raise AssertionError(f"still {c['state']}")


def test_starts_on_demo_data_with_ports_listed(server):
    app, base = server
    assert _req(base, "/api/connection")["state"] == "demo"
    assert _req(base, "/api/meta")["mode"] == "mock"
    p = _req(base, "/api/ports")
    assert p["recommended"] == "/dev/ttyUSB0" and p["problem"] is None


def test_rejects_modules_without_live_support(server):
    _, base = server
    r = _req(base, "/api/connect", {"module": "bcu"})
    assert r["ok"] is False


def test_connect_success_switches_to_live(server, monkeypatch):
    app, base = server

    class FakeLive:
        mode, recording = "live", False

        def __init__(self, port, module, on_progress=None):
            self.port, self.module = port, module
            on_progress and on_progress("unlocking")

        def poll(self):
            return {"status": "connected", "module": self.module, "mode": "live", "modes": ["live", "mock"],
                    "signals": {}, "faults": [], "ts": int(time.time() * 1000)}

        def disconnect(self):
            pass

        def command(self, a, p):
            return {"ok": True}

    monkeypatch.setattr(localserver, "LiveSource", FakeLive)
    assert _req(base, "/api/connect", {"module": "motor"})["ok"]
    c = _wait(base)
    assert c["state"] == "connected" and c["port"] == "/dev/ttyUSB0"
    assert [s["status"] for s in c["steps"]] == ["ok"] * 4
    assert _req(base, "/api/meta")["mode"] == "live"
    # back to demo
    assert _req(base, "/api/disconnect", {})["ok"]
    assert _req(base, "/api/meta")["mode"] == "mock"
    assert _req(base, "/api/connection")["state"] == "demo"


def test_connect_module_failure_stays_on_demo(server, monkeypatch):
    app, base = server

    class DeadLive:
        mode, recording = "live", False

        def __init__(self, port, module, on_progress=None):
            self.module = module

        def poll(self):
            return {"status": "error", "error": "KLineTimeout: no response"}

        def disconnect(self):
            pass

    monkeypatch.setattr(localserver, "LiveSource", DeadLive)
    _req(base, "/api/connect", {"module": "motor"})
    c = _wait(base)
    assert c["state"] == "failed" and c["steps"][-1]["id"] == "module"
    assert "ignition" in c["problem"]["hint"].lower()
    assert _req(base, "/api/meta")["mode"] == "mock"


def test_mode_toggle_to_live_needs_a_cable_first(server):
    _, base = server
    r = _req(base, "/api/command", {"action": "set_mode", "params": {"mode": "live"}})
    assert r["ok"] is False and "Connect car" in r["error"]
