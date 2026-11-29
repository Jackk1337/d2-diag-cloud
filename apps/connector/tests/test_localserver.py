"""Store + local HTTP server tests. Runnable: python3 tests/test_localserver.py"""
import json
import os
import sys
import tempfile
import threading
import urllib.request
from pathlib import Path

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from d2connector.store import Store
from d2connector.localserver import LocalServer
from d2connector.sources import MockSource


def test_store_crud():
    with tempfile.TemporaryDirectory() as d:
        s = Store(Path(d))
        assert s.list("vehicles") == []
        v = s.upsert("vehicles", {"name": "D2", "model": "Td5"})
        assert v["id"] and s.list("vehicles")[0]["name"] == "D2"
        s.upsert("vehicles", {**v, "name": "D2 renamed"})
        assert s.list("vehicles")[0]["name"] == "D2 renamed"
        s.delete("vehicles", v["id"])
        assert s.list("vehicles") == []
        s.prepend("history", {"at": 1})
        s.prepend("history", {"at": 2})
        assert s.list("history")[0]["at"] == 2  # newest first


def _get(url):
    with urllib.request.urlopen(url, timeout=3) as r:
        return r.status, json.loads(r.read())


def _post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=3) as r:
        return r.status, json.loads(r.read())


def test_localserver_endpoints():
    with tempfile.TemporaryDirectory() as d:
        app = LocalServer(MockSource(), Store(Path(d)), web_dir=None, device_name="test-box")
        srv = app.serve("127.0.0.1", 0)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{port}"
        try:
            st, meta = _get(f"{base}/api/meta")
            assert st == 200 and meta["name"] == "test-box" and meta["online"] is True

            st, snap = _get(f"{base}/api/snapshot")
            assert st == 200 and snap["module"] == "motor" and "rpm" in snap["signals"]

            # command round-trip (control action, no confirm needed)
            st, res = _post(f"{base}/api/command", {"action": "read_all_faults", "ts": _now(), "nonce": "n1"})
            assert res["ok"] and len(res["report"]) == 6

            # safety: actuator without confirm is rejected
            st, res = _post(f"{base}/api/command", {"action": "pump_on", "ts": _now(), "nonce": "n2"})
            assert res["ok"] is False and "confirm" in res["error"].lower()

            # vehicles via the store
            _post(f"{base}/api/vehicles", {"name": "Lane Rover", "model": "Td5", "createdAt": 1})
            st, vs = _get(f"{base}/api/vehicles")
            assert any(v["name"] == "Lane Rover" for v in vs)
        finally:
            srv.shutdown()


def _now():
    import time
    return int(time.time() * 1000)


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    for fn in fns:
        fn()
        print(f"ok  {fn.__name__}")
    print(f"\n{len(fns)} localserver tests passed")
