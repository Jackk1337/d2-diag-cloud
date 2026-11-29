"""Local-first connector configuration (no cloud)."""
from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass
class ServeConfig:
    host: str = os.environ.get("D2_HOST", "127.0.0.1")
    port: int = int(os.environ.get("D2_PORT", "8787"))
    device_name: str = os.environ.get("D2_DEVICE_NAME", "This computer")
    interval: float = float(os.environ.get("D2_INTERVAL", "0.5"))
