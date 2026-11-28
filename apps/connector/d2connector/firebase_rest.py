"""Minimal Firebase REST client (Auth + Realtime Database), emulator-aware.

Deliberately dependency-light (just `requests`). Covers exactly what the connector
needs: sign in, token refresh, and RTDB read/write/stream for live + commands."""
from __future__ import annotations

import time
from typing import Any, Dict, Optional

import requests

from .config import ConnectorConfig


class FirebaseError(RuntimeError):
    pass


class FirebaseClient:
    def __init__(self, cfg: ConnectorConfig) -> None:
        self.cfg = cfg
        self._id_token: Optional[str] = None
        self._refresh_token: Optional[str] = None
        self._expiry: float = 0.0
        self.uid: Optional[str] = None

    # ---- auth ----
    def sign_in(self, email: str, password: str) -> None:
        url = f"{self.cfg.auth_base}/accounts:signInWithPassword?key={self.cfg.api_key}"
        r = requests.post(url, json={"email": email, "password": password, "returnSecureToken": True}, timeout=10)
        self._apply_auth(r)

    def sign_up(self, email: str, password: str) -> None:
        url = f"{self.cfg.auth_base}/accounts:signUp?key={self.cfg.api_key}"
        r = requests.post(url, json={"email": email, "password": password, "returnSecureToken": True}, timeout=10)
        self._apply_auth(r)

    def ensure_account(self, email: str, password: str) -> None:
        """Sign in, creating the account if it doesn't exist (handy on a fresh emulator)."""
        try:
            self.sign_in(email, password)
        except FirebaseError:
            self.sign_up(email, password)

    def _apply_auth(self, r: requests.Response) -> None:
        if r.status_code != 200:
            raise FirebaseError(f"auth failed: {r.status_code} {r.text[:200]}")
        d = r.json()
        self._id_token = d["idToken"]
        self._refresh_token = d.get("refreshToken")
        self.uid = d.get("localId")
        self._expiry = time.time() + int(d.get("expiresIn", "3600")) - 60

    def _token(self) -> str:
        if not self._id_token:
            raise FirebaseError("not authenticated")
        if time.time() > self._expiry and self._refresh_token:
            self._do_refresh()
        return self._id_token

    def _do_refresh(self) -> None:
        base = f"http://{self.cfg.host}:9099/securetoken.googleapis.com/v1" if self.cfg.use_emulator else "https://securetoken.googleapis.com/v1"
        r = requests.post(
            f"{base}/token?key={self.cfg.api_key}",
            data={"grant_type": "refresh_token", "refresh_token": self._refresh_token},
            timeout=10,
        )
        if r.status_code == 200:
            d = r.json()
            self._id_token = d["id_token"]
            self._refresh_token = d.get("refresh_token", self._refresh_token)
            self._expiry = time.time() + int(d.get("expires_in", "3600")) - 60

    # ---- RTDB ----
    def _rtdb_url(self, path: str) -> str:
        return f"{self.cfg.rtdb_base}/{path}.json?ns={self.cfg.rtdb_ns}&auth={self._token()}"

    def rtdb_put(self, path: str, data: Any) -> None:
        r = requests.put(self._rtdb_url(path), json=data, timeout=10)
        if r.status_code >= 300:
            raise FirebaseError(f"rtdb put {path}: {r.status_code} {r.text[:200]}")

    def rtdb_patch(self, path: str, data: Dict[str, Any]) -> None:
        r = requests.patch(self._rtdb_url(path), json=data, timeout=10)
        if r.status_code >= 300:
            raise FirebaseError(f"rtdb patch {path}: {r.status_code} {r.text[:200]}")

    def rtdb_get(self, path: str) -> Any:
        r = requests.get(self._rtdb_url(path), timeout=10)
        if r.status_code >= 300:
            raise FirebaseError(f"rtdb get {path}: {r.status_code} {r.text[:200]}")
        return r.json()

    def rtdb_delete(self, path: str) -> None:
        requests.delete(self._rtdb_url(path), timeout=10)
