"""Cross-platform per-user data directory for D2 Diag (Windows/macOS/Linux)."""
from __future__ import annotations

import os
import sys
from pathlib import Path

APP = "d2diag"


def data_dir() -> Path:
    """Return (creating) the local data directory for this OS."""
    override = os.environ.get("D2_DATA_DIR")
    if override:
        p = Path(override)
    elif sys.platform.startswith("win"):
        base = os.environ.get("APPDATA") or (Path.home() / "AppData" / "Roaming")
        p = Path(base) / APP
    elif sys.platform == "darwin":
        p = Path.home() / "Library" / "Application Support" / APP
    else:
        base = os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local" / "share")
        p = Path(base) / APP
    p.mkdir(parents=True, exist_ok=True)
    (p / "logs").mkdir(exist_ok=True)
    return p
