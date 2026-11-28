"""d2connector command line.

  d2connector pair     configure owner account + device (v1 uses email/password)
  d2connector run      stream data + handle commands (--mock | --serial PORT)
  d2connector config   show the current saved configuration
"""
from __future__ import annotations

import argparse
import getpass
import sys

from . import __version__
from .config import ConnectorConfig
from .runner import run_connector


def _pair(args: argparse.Namespace) -> int:
    cfg = ConnectorConfig.load()
    print("Pair this connector with your D2 Diag account.")
    email = args.email or input(f"Owner email [{cfg.owner_email or ''}]: ").strip() or cfg.owner_email
    password = args.password or getpass.getpass("Owner password: ")
    name = args.name or input(f"Device name [{cfg.device_name}]: ").strip() or cfg.device_name
    if not email or not password:
        print("email and password are required", file=sys.stderr)
        return 2
    cfg.owner_email = email
    cfg.owner_password = password
    cfg.device_name = name
    cfg.save()
    print(f"Saved. device_id={cfg.device_id}, name={name!r}. Now run: d2connector run --mock")
    return 0


def _run(args: argparse.Namespace) -> int:
    run_connector(mock=args.mock, port=args.serial, interval=args.interval)
    return 0


def _config(_args: argparse.Namespace) -> int:
    cfg = ConnectorConfig.load()
    print(f"project_id   : {cfg.project_id}")
    print(f"use_emulator : {cfg.use_emulator}  (host={cfg.host})")
    print(f"auth_base    : {cfg.auth_base}")
    print(f"rtdb_base    : {cfg.rtdb_base}  (ns={cfg.rtdb_ns})")
    print(f"device_id    : {cfg.device_id}")
    print(f"device_name  : {cfg.device_name}")
    print(f"owner_email  : {cfg.owner_email or '(unset — run `d2connector pair`)'}")
    return 0


def main(argv=None) -> int:
    p = argparse.ArgumentParser(prog="d2connector", description=f"D2 Diag connector {__version__}")
    sub = p.add_subparsers(dest="cmd", required=True)

    pp = sub.add_parser("pair", help="configure owner account + device")
    pp.add_argument("--email")
    pp.add_argument("--password")
    pp.add_argument("--name")
    pp.set_defaults(func=_pair)

    pr = sub.add_parser("run", help="stream data + handle commands")
    g = pr.add_mutually_exclusive_group()
    g.add_argument("--mock", action="store_true", help="synthetic data, no car/d2diag needed")
    g.add_argument("--serial", default="auto", help="serial port (or 'auto'); live K-line")
    pr.add_argument("--interval", type=float, default=0.5)
    pr.set_defaults(func=_run)

    pc = sub.add_parser("config", help="show saved configuration")
    pc.set_defaults(func=_config)

    args = p.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
