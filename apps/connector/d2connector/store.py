"""Tiny JSON-backed local store for vehicles, logging sessions and fault history.
Single-user, local-first — no database needed. Each collection is one JSON file."""
from __future__ import annotations

import json
import threading
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from .datadir import data_dir


class Store:
    def __init__(self, base: Optional[Path] = None) -> None:
        self.base = base or data_dir()
        self._lock = threading.Lock()

    def _path(self, name: str) -> Path:
        return self.base / f"{name}.json"

    def _read(self, name: str) -> List[Dict[str, Any]]:
        p = self._path(name)
        if not p.exists():
            return []
        try:
            return json.loads(p.read_text())
        except (json.JSONDecodeError, OSError):
            return []

    def _write(self, name: str, rows: List[Dict[str, Any]]) -> None:
        tmp = self._path(name).with_suffix(".tmp")
        tmp.write_text(json.dumps(rows, indent=2))
        tmp.replace(self._path(name))

    # ---- generic list collection ----
    def list(self, name: str) -> List[Dict[str, Any]]:
        with self._lock:
            return self._read(name)

    def upsert(self, name: str, item: Dict[str, Any], *, id_field: str = "id") -> Dict[str, Any]:
        with self._lock:
            rows = self._read(name)
            if not item.get(id_field):
                item[id_field] = uuid.uuid4().hex[:12]
            idx = next((i for i, r in enumerate(rows) if r.get(id_field) == item[id_field]), None)
            if idx is None:
                rows.append(item)
            else:
                rows[idx] = item
            self._write(name, rows)
            return item

    def delete(self, name: str, item_id: str, *, id_field: str = "id") -> None:
        with self._lock:
            rows = [r for r in self._read(name) if r.get(id_field) != item_id]
            self._write(name, rows)

    def prepend(self, name: str, item: Dict[str, Any], *, cap: int = 200) -> Dict[str, Any]:
        with self._lock:
            rows = self._read(name)
            if not item.get("id"):
                item["id"] = uuid.uuid4().hex[:12]
            rows.insert(0, item)
            self._write(name, rows[:cap])
            return item

    def logs_dir(self) -> Path:
        return self.base / "logs"
