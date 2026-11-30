"""Car connection helper — cable discovery, a stepwise connect check, and plain-English
explanations of what went wrong.

The web app's "Connect car" wizard drives this through the local API:

  GET  /api/ports       → the USB serial ports, best guess first
  POST /api/connect     → run the checks below in the background
  GET  /api/connection  → progress/result of the current attempt

Checks, in order (each stops the attempt with a fix if it fails):

  1. cable  — a USB serial device is present (and, on Linux, we're allowed to open it)
  2. open   — the port opens (not busy in another program)
  3. power  — echo test: a KKL cable echoes what it sends ONLY when its K-line side is
              powered by the car's OBD socket (pin 16, permanent +12 V). No echo = not
              plugged into the car (or not a K-line cable).
  4. module — wake the chosen ECU (fast init + session), reusing the d2diag stack.

pyserial is imported lazily so `--mock` and the unit tests never need it.
"""
from __future__ import annotations

import errno
import glob
import os
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

# (vid, pid) → chip name. All are common inside "KKL 409.1" / VAG-COM style cables.
KNOWN_CHIPS: Dict[tuple, str] = {
    (0x0403, 0x6001): "FTDI FT232R",
    (0x0403, 0x6015): "FTDI FT231X",
    (0x0403, 0x6010): "FTDI FT2232",
    (0x0403, 0x6014): "FTDI FT232H",
    (0x1A86, 0x7523): "CH340",
    (0x1A86, 0x5523): "CH341",
    (0x10C4, 0xEA60): "Silicon Labs CP210x",
    (0x067B, 0x2303): "Prolific PL2303",
}
# FTDI is by far the most common (and best-timed) KKL chip → preferred when several match.
_CHIP_RANK = {0x0403: 0, 0x1A86: 1, 0x067B: 2, 0x10C4: 3}

MODULE_NAMES = {"motor": "engine ECU (Td5)", "slabs": "suspension/ABS (SLABS)"}
LIVE_MODULES = ("motor", "slabs")
# After a failed SLABS wake-up the module only answers again after ~25–28 s of bus silence
# (measured from reference-tool sniffs — see docs/protocol/slabs_init_problem_brief.md).
SLABS_QUIET_S = 28


def _platform() -> str:
    if sys.platform.startswith("win"):
        return "windows"
    if sys.platform == "darwin":
        return "mac"
    return "linux"


# --------------------------------------------------------------------------- #
# Port discovery
# --------------------------------------------------------------------------- #
def list_ports() -> List[Dict[str, Any]]:
    """USB serial ports, most likely K-line cable first. Never raises."""
    try:
        from serial.tools import list_ports as lp  # type: ignore
    except Exception:  # pyserial missing → glob fallback (Linux/mac only)
        return _glob_ports()

    out: List[Dict[str, Any]] = []
    for p in lp.comports():
        dev = p.device
        if p.vid is None:
            continue  # built-in UARTs (ttyS*), Bluetooth COM ports — never the cable
        if _platform() == "mac" and dev.startswith("/dev/tty."):
            continue  # macOS: always use cu.* (tty.* blocks on carrier detect)
        chip = KNOWN_CHIPS.get((p.vid, p.pid))
        out.append(_port_entry(
            dev,
            chip=chip,
            vid=p.vid,
            pid=p.pid,
            label=_label(p.manufacturer, p.product or p.description, chip),
            serial_number=p.serial_number,
        ))
    out.sort(key=lambda e: (not e["likely"], _CHIP_RANK.get(e["vid"] or -1, 9), e["device"]))
    return out


def _glob_ports() -> List[Dict[str, Any]]:
    pats = ["/dev/ttyUSB*", "/dev/ttyACM*", "/dev/cu.usbserial*", "/dev/cu.wchusbserial*"]
    return [_port_entry(d, label="USB serial device") for pat in pats for d in sorted(glob.glob(pat))]


def _label(manufacturer: Optional[str], product: Optional[str], chip: Optional[str]) -> str:
    parts = [x for x in (manufacturer, product) if x and x.lower() not in ("n/a", "")]
    text = " ".join(dict.fromkeys(parts)) or "USB serial device"
    return f"{text} ({chip})" if chip and chip.split()[0].lower() not in text.lower() else text


def _port_entry(device: str, chip: Optional[str] = None, vid: Optional[int] = None,
                pid: Optional[int] = None, label: str = "", serial_number: Optional[str] = None
                ) -> Dict[str, Any]:
    accessible, group = _access(device)
    return {
        "device": device,
        "label": label or "USB serial device",
        "chip": chip,
        "vid": vid,
        "pid": pid,
        "serial": serial_number,
        "likely": chip is not None,
        "accessible": accessible,
        "group": group,
    }


def _access(device: str) -> "tuple[bool, Optional[str]]":
    """(can we read+write it, owning group) — only meaningful on Linux/mac."""
    if _platform() == "windows" or not os.path.exists(device):
        return True, None
    group = None
    try:
        import grp

        group = grp.getgrgid(os.stat(device).st_gid).gr_name
    except Exception:
        pass
    return os.access(device, os.R_OK | os.W_OK), group


def recommended_port(ports: List[Dict[str, Any]]) -> Optional[str]:
    return ports[0]["device"] if ports else None


def usb_chips_without_port(ports: List[Dict[str, Any]]) -> List[str]:
    """Linux: known cable chips plugged in over USB that got NO serial port — usually brltty
    grabbing a CH340, or a missing kernel driver. Empty elsewhere."""
    if _platform() != "linux":
        return []
    seen = {(p["vid"], p["pid"]) for p in ports}
    found = []
    for d in glob.glob("/sys/bus/usb/devices/*/idVendor"):
        try:
            base = Path(d).parent
            vid = int(base.joinpath("idVendor").read_text().strip(), 16)
            pid = int(base.joinpath("idProduct").read_text().strip(), 16)
        except (OSError, ValueError):
            continue
        if (vid, pid) in KNOWN_CHIPS and (vid, pid) not in seen:
            found.append(KNOWN_CHIPS[(vid, pid)])
    return found


# --------------------------------------------------------------------------- #
# Plain-English explanations
# --------------------------------------------------------------------------- #
def _brltty_installed() -> bool:
    return any(os.path.exists(p) for p in ("/usr/bin/brltty", "/bin/brltty", "/usr/sbin/brltty"))


def explain_no_cable(ports: List[Dict[str, Any]]) -> Dict[str, Any]:
    orphans = usb_chips_without_port(ports)
    plat = _platform()
    if orphans:
        chip = orphans[0]
        if "CH34" in chip and _brltty_installed():
            return _fix(
                f"The {chip} cable is plugged in, but Linux gave it to brltty",
                "brltty (a Braille-display service) grabs CH340 cables so no serial port "
                "appears. Remove it, then unplug and re-plug the cable.",
                "sudo apt remove brltty",
            )
        return _fix(
            f"The {chip} cable is plugged in, but no serial port appeared",
            "The driver didn't attach. Unplug the cable, wait 5 seconds and plug it back in. "
            "If it still doesn't appear, try another USB port.",
        )
    hint = "Plug the KKL USB cable into this computer. If it's already in, unplug it and plug it back in."
    if plat == "windows":
        hint += (" If it still isn't listed, Windows needs the cable's driver: FTDI cables use the "
                 "'FTDI VCP' driver, CH340 cables the 'CH340/CH341' driver. Check Device Manager → "
                 "Ports (COM & LPT).")
    elif plat == "mac":
        hint += (" FTDI cables work out of the box on recent macOS. CH340 cables may need the "
                 "WCH driver, then allow it under System Settings → Privacy & Security.")
    return _fix("No diagnostic cable found", hint)


def explain_error(err: "BaseException | str", stage: str, module: str = "motor",
                  port: Optional[str] = None, group: Optional[str] = None) -> Dict[str, Any]:
    """Turn an exception/error string from a connect stage into {title, hint, command?}."""
    text = str(err)
    low = text.lower()
    name = type(err).__name__ if isinstance(err, BaseException) else ""
    code = getattr(err, "errno", None)
    plat = _platform()
    ecu = MODULE_NAMES.get(module, module)

    if stage in ("cable", "open"):
        denied = isinstance(err, PermissionError) or code == errno.EACCES or "permission denied" in low
        if denied and plat != "windows":
            g = group or ("uucp" if os.path.exists("/etc/arch-release") else "dialout")
            return _fix(
                "This computer isn't allowed to use the cable yet",
                f"On Linux your user must be in the '{g}' group to open serial ports. Run the "
                "command below, then log out and back in (or restart) and try again.",
                f"sudo usermod -aG {g} $USER",
            )
        if "access is denied" in low or code == errno.EBUSY or "busy" in low or "in use" in low:
            return _fix(
                "The cable is being used by another program",
                "Close anything else that talks to the cable (other diagnostic software, a second "
                "copy of D2 Diag, Arduino IDE, a serial terminal), then try again.",
            )
        if isinstance(err, FileNotFoundError) or "no such file" in low or "could not find" in low \
                or "filenotfound" in low:
            return _fix("The cable disappeared",
                        "It was unplugged or reset. Plug it back in, wait a few seconds, then try again.")
        return _fix("Couldn't open the cable", f"{text}. Unplug the cable, plug it back in and try again.")

    if stage == "power":
        return _fix(
            "The cable isn't getting power from the car",
            "A K-line cable only works when it's plugged into the car's diagnostic (OBD) socket, "
            "which is under the dashboard on the driver's side. Push the plug fully home. If it's "
            "already in: the socket is powered even with the key out, so check the cigar-lighter/"
            "auxiliary fuse, and make sure this is a K-line (KKL / VAG-COM 409.1) cable, not a "
            "plain USB-serial adapter.",
        )

    # stage == "module"
    if "7f 81 10" in low or "generalreject" in low or "general reject" in low:
        return _fix(
            f"The {ecu} is still busy from an earlier session",
            "Switch the ignition OFF, wait 10 seconds, switch it back ON (position II), then try again.",
        )
    if "7f 27 35" in low or "invalidkey" in low or "invalid key" in low:
        return _fix(f"The {ecu} refused the security unlock",
                    "Turn the ignition off and on again, wait 10 seconds, then retry.")
    if "kline" in name.lower() or "kwp2000" in name.lower() or "timeout" in low \
            or "no response" in low or "no signals" in low:
        if module == "slabs":
            return _fix(
                "The suspension module didn't answer",
                "Turn the ignition ON (position II) and keep the car stationary. After a failed attempt the "
                f"module ignores the bus for about {SLABS_QUIET_S} seconds, so wait before retrying.",
            )
        return _fix(
            "The engine ECU didn't answer",
            "Turn the ignition ON (position II; dash lights on). The engine can be running or off. "
            "If it still fails: ignition off for 10 seconds, then on again and retry.",
        )
    if "not supported" in low:
        return _fix(f"Live data for this module isn't available yet", text)
    return _fix(f"Couldn't talk to the {ecu}", text)


def _fix(title: str, hint: str, command: Optional[str] = None) -> Dict[str, Any]:
    d: Dict[str, Any] = {"title": title, "hint": hint}
    if command:
        d["command"] = command
    return d


# --------------------------------------------------------------------------- #
# The stepwise connect attempt
# --------------------------------------------------------------------------- #
STEP_LABELS = {
    "cable": "Find the cable",
    "open": "Open the cable",
    "power": "Cable plugged into the car",
    "module": "Wake the module",
}


@dataclass
class Attempt:
    """State of one connect attempt — what /api/connection returns."""

    module: str = "motor"
    port: Optional[str] = None
    state: str = "idle"  # idle | demo | connecting | connected | failed | lost
    steps: List[Dict[str, Any]] = field(default_factory=list)
    problem: Optional[Dict[str, Any]] = None
    progress: Optional[str] = None
    started: Optional[float] = None
    finished: Optional[float] = None

    def to_json(self) -> Dict[str, Any]:
        retry_after = 0
        if self.state == "failed" and self.module == "slabs" and self.finished:
            failed_stage = next((s["id"] for s in self.steps if s["status"] == "failed"), None)
            if failed_stage == "module":
                retry_after = max(0, int(SLABS_QUIET_S - (time.time() - self.finished)))
        return {
            "state": self.state,
            "module": self.module,
            "port": self.port,
            "steps": self.steps,
            "problem": self.problem,
            "progress": self.progress,
            "retryAfter": retry_after,
        }

    # step helpers
    def begin(self, sid: str, detail: Optional[str] = None) -> None:
        self.steps.append({"id": sid, "label": STEP_LABELS[sid], "status": "running", "detail": detail})

    def done(self, detail: Optional[str] = None) -> None:
        self.steps[-1]["status"] = "ok"
        if detail is not None:
            self.steps[-1]["detail"] = detail

    def fail(self, problem: Dict[str, Any]) -> None:
        self.steps[-1]["status"] = "failed"
        self.problem = problem
        self.state = "failed"
        self.progress = None
        self.finished = time.time()


def echo_test(device: str, opener: Optional[Callable[[str], Any]] = None) -> bool:
    """Send one 0x00 at 10400 baud and see whether the cable echoes it back.

    Safe on the bus: a single byte is <1 ms low, far from the 25 ms fast-init wake-up
    pattern, so idle ECUs ignore it. Raises on open errors so the caller can explain them.
    """
    if opener is None:
        import serial  # type: ignore

        def opener(d: str):
            return serial.Serial(d, baudrate=10400, timeout=0.3)

    ser = opener(device)
    try:
        try:
            ser.reset_input_buffer()
        except Exception:
            pass
        ser.write(b"\x00")
        ser.flush()
        return ser.read(1) == b"\x00"
    finally:
        ser.close()


def run_preflight(attempt: Attempt, port: Optional[str],
                  ports_fn: Optional[Callable[[], List[Dict[str, Any]]]] = None,
                  echo_fn: Optional[Callable[[str], bool]] = None) -> bool:
    """Steps 1–3 (cable, open, power). Returns True if the module step may run; on failure
    `attempt` holds the failed step + a plain-English problem."""
    ports_fn = ports_fn or list_ports
    echo_fn = echo_fn or echo_test
    # 1. cable
    attempt.begin("cable")
    ports = ports_fn()
    if port in (None, "", "auto"):
        port = recommended_port(ports)
        if port is None:
            attempt.fail(explain_no_cable(ports))
            return False
    entry = next((p for p in ports if p["device"] == port), None)
    if entry is None and not os.path.exists(port) and _platform() != "windows":
        attempt.fail(explain_no_cable(ports))
        return False
    attempt.port = port
    if entry is not None and not entry["accessible"]:
        attempt.fail(explain_error(PermissionError(errno.EACCES, "Permission denied"), "cable",
                                   group=entry.get("group")))
        return False
    attempt.done(entry["label"] if entry else port)

    # 2 + 3. open + echo (the echo test opens the port)
    attempt.begin("open", port)
    try:
        echoed = echo_fn(port)
    except BaseException as e:  # noqa: BLE001 — any open failure is explained, not raised
        attempt.fail(explain_error(e, "open", group=entry.get("group") if entry else None))
        return False
    attempt.done(port)
    attempt.begin("power")
    if not echoed:
        attempt.fail(explain_error("no echo", "power"))
        return False
    attempt.done("the cable is powered by the car")
    return True
