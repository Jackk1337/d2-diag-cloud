"""d2connector command line — local-first.

  d2connector                       (= serve --open: start and open the browser)
  d2connector serve [--mock | --serial PORT|auto] [--port 8787] [--web DIR] [--open]
  d2connector config

Without --serial the app starts on demo data and you connect the car from the browser
("Connect car"). --serial PORT (or auto) connects straight away.
"""
from __future__ import annotations

import argparse
import errno
import sys
import webbrowser
from pathlib import Path
from typing import Optional

from . import __version__
from .config import ServeConfig
from .datadir import data_dir
from .localserver import LocalServer
from .store import Store


def _default_web_dir() -> Optional[Path]:
    # PyInstaller bundle: the web app is shipped as data under _MEIPASS/web
    if getattr(sys, "frozen", False):
        base = Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
        cand = base / "web"
        return cand if cand.exists() else None
    # repo layout: apps/connector/d2connector/cli.py -> repo/apps/web/dist
    candidate = Path(__file__).resolve().parents[3] / "apps" / "web" / "dist"
    return candidate if candidate.exists() else None


def _serve(args: argparse.Namespace) -> int:
    cfg = ServeConfig()
    if args.port:
        cfg.port = args.port
    web_dir = Path(args.web).resolve() if args.web else _default_web_dir()
    store = Store()

    app = LocalServer(
        mock=args.mock,
        serial_port=args.serial,
        store=store,
        web_dir=web_dir,
        device_name=cfg.device_name,
        interval=cfg.interval,
    )
    url = f"http://{cfg.host}:{cfg.port}/"
    try:
        srv = app.serve(cfg.host, cfg.port)
    except OSError as e:
        if e.errno in (errno.EADDRINUSE, getattr(errno, "WSAEADDRINUSE", -1)):
            # most likely D2 Diag is already running → just bring it up in the browser
            print(f"[d2connector] already running at {url}" + (" — opening it" if args.open else ""), flush=True)
            if args.open:
                webbrowser.open(url)
            return 0
        raise

    print(f"[d2connector] D2 Diag {__version__} — local", flush=True)
    print(f"[d2connector] data dir : {data_dir()}", flush=True)
    print(f"[d2connector] web app  : {web_dir or '(not built — run `npm run build`)'}", flush=True)
    if args.mock or not args.serial:
        mode = "demo data — connect the car from the browser (Connect car)"
    else:
        mode = f"connecting to the car on {args.serial}…"
    print(f"[d2connector] mode     : {mode}", flush=True)
    print(f"[d2connector] ready at : {url}", flush=True)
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
    g.add_argument("--serial", default=None,
                   help="connect to the car on this serial port (or 'auto') at start")
    s.add_argument("--port", type=int, help="HTTP port (default 8787)")
    s.add_argument("--web", help="path to the built web app (default apps/web/dist)")
    s.add_argument("--open", action="store_true", help="open a browser on start")
    s.set_defaults(func=_serve)

    c = sub.add_parser("config", help="show configuration")
    c.set_defaults(func=_config)

    argv = list(sys.argv[1:] if argv is None else argv)
    if not argv:  # double-clicked / run bare → serve and open the browser
        argv = ["serve", "--open"]
    args = p.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
