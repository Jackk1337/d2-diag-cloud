"""d2connector command line — local-first.

  d2connector serve [--mock | --serial PORT] [--port 8787] [--web DIR] [--open]
  d2connector config
"""
from __future__ import annotations

import argparse
import webbrowser
from pathlib import Path
from typing import Optional

from . import __version__
from .config import ServeConfig
from .datadir import data_dir
from .localserver import LocalServer
from .sources import make_source
from .store import Store


def _default_web_dir() -> Optional[Path]:
    # repo layout: apps/connector/d2connector/cli.py -> repo/apps/web/dist
    candidate = Path(__file__).resolve().parents[3] / "apps" / "web" / "dist"
    return candidate if candidate.exists() else None


def _serve(args: argparse.Namespace) -> int:
    cfg = ServeConfig()
    if args.port:
        cfg.port = args.port
    web_dir = Path(args.web).resolve() if args.web else _default_web_dir()
    source = make_source(mock=args.mock, port=args.serial)
    store = Store()

    app = LocalServer(source, store, web_dir, cfg.device_name, interval=cfg.interval)
    srv = app.serve(cfg.host, cfg.port)
    url = f"http://{cfg.host}:{cfg.port}/"

    print(f"[d2connector] D2 Diag {__version__} — local")
    print(f"[d2connector] data dir : {data_dir()}")
    print(f"[d2connector] web app  : {web_dir or '(not built — run `npm run build`)'}")
    print(f"[d2connector] mode     : {'MOCK' if args.mock else 'LIVE (' + args.serial + ')'}")
    print(f"[d2connector] open     : {url}")
    if args.open:
        try:
            webbrowser.open(url)
        except Exception:
            pass
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\n[d2connector] stopping…")
    finally:
        srv.shutdown()
    return 0


def _config(_args: argparse.Namespace) -> int:
    cfg = ServeConfig()
    print(f"host        : {cfg.host}")
    print(f"port        : {cfg.port}")
    print(f"device_name : {cfg.device_name}")
    print(f"data dir    : {data_dir()}")
    print(f"web dir     : {_default_web_dir() or '(not built)'}")
    return 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="d2connector", description=f"D2 Diag local connector {__version__}")
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("serve", help="serve the web app + local API")
    g = s.add_mutually_exclusive_group()
    g.add_argument("--mock", action="store_true", help="synthetic data, no car needed")
    g.add_argument("--serial", default="auto", help="serial port (or 'auto'); live K-line")
    s.add_argument("--port", type=int, help="HTTP port (default 8787)")
    s.add_argument("--web", help="path to the built web app (default apps/web/dist)")
    s.add_argument("--open", action="store_true", help="open a browser on start")
    s.set_defaults(func=_serve)

    c = sub.add_parser("config", help="show configuration")
    c.set_defaults(func=_config)

    args = p.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
