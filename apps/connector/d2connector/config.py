"""Connector configuration + persisted state (device id, credentials, Firebase target).

v1 uses owner email/password auth against the Auth emulator for simplicity. Production
should swap to the pairing-code -> custom-token flow (see firebase/functions)."""
from __future__ import annotations

import json
import os
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Optional

STATE_PATH = Path(os.environ.get("D2CONNECTOR_STATE", "connector-state.json"))


@dataclass
class ConnectorConfig:
    project_id: str = os.environ.get("D2_PROJECT_ID", "d2-diag-dev")
    api_key: str = os.environ.get("D2_API_KEY", "demo-api-key")
    host: str = os.environ.get("D2_EMULATOR_HOST", "127.0.0.1")
    use_emulator: bool = os.environ.get("D2_USE_EMULATOR", "1") == "1"

    device_id: str = field(default_factory=lambda: "connector-" + uuid.uuid4().hex[:8])
    device_name: str = os.environ.get("D2_DEVICE_NAME", "Garage connector")
    owner_email: Optional[str] = os.environ.get("D2_OWNER_EMAIL")
    owner_password: Optional[str] = os.environ.get("D2_OWNER_PASSWORD")

    # ---- derived endpoints ----
    @property
    def auth_base(self) -> str:
        path = "identitytoolkit.googleapis.com/v1"
        return f"http://{self.host}:9099/{path}" if self.use_emulator else f"https://{path}"

    @property
    def rtdb_base(self) -> str:
        return f"http://{self.host}:9000" if self.use_emulator else f"https://{self.project_id}-default-rtdb.firebaseio.com"

    @property
    def rtdb_ns(self) -> str:
        return f"{self.project_id}-default-rtdb"

    def save(self, path: Path = STATE_PATH) -> None:
        path.write_text(json.dumps(asdict(self), indent=2))

    @classmethod
    def load(cls, path: Path = STATE_PATH) -> "ConnectorConfig":
        cfg = cls()
        if path.exists():
            data = json.loads(path.read_text())
            for k, v in data.items():
                if hasattr(cfg, k):
                    setattr(cfg, k, v)
        return cfg
