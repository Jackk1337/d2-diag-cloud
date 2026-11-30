"""SLABS fault code decoding.

The fault memory is read as a **16-byte bit-per-fault block** (same technique as the Td5's
`21 3B`), via two identifiers:
  - ``21 11`` = **logged** faults
  - ``21 47`` = **current** faults

A set bit at (byte offset, bit) = one fault.

How the bit → fault map was built
---------------------------------
1. **Wabco codes are byte/bit pairs.** The published Wabco SLABS code list
   (``docs/protocol/slabs_fault_codes.md``: 012…114) runs in decades that only ever use
   the digits 0–7, i.e. ``code = (byte + 1) * 10 + bit``.
2. **Two car-confirmed anchors fit exactly** (sniff 2026-08-07, ``21 11`` =
   ``00 00 00 10 00 00 00 00 00 00 10 00 00 00 00 00``, cleared to zero by ``14 FF FF``):
     byte 3 bit 4  = front-right sensor output too low   = Wabco **044** (Nanocom showed 020)
     byte 10 bit 4 = shuttle valve switch electrical fail = Wabco **114** (Nanocom showed 027)
3. **Texts** come from the diagnostic tool's own firmware (open-lr-diag
   ``data/faults/fault_bit_blocks.json``), whose fault list is in the same order as the
   Wabco codes — so each code gets the tool's wording.

Confidence levels (shown to the user):
  * ``confirmed`` — seen on a car (the two anchors).
  * ``derived``   — bytes 0–10 (ABS side): placed by the Wabco code structure; strongly
                    supported, but not yet seen on a car → tagged ``[unverified]``.
  * ``possible``  — bytes 11–14 (self-levelling side): these faults aren't in the Wabco ABS
                    list; positions follow the firmware's order only → "possibly: …".
"""
from __future__ import annotations

FAULT_BLOCK_LEN = 16

_WHEELS = ("front right", "rear left", "front left", "rear right")  # Wabco sensor order
_VALVES = [f"{w} {io} valve" for w in ("front right", "front left", "rear right", "rear left")
           for io in ("inlet", "outlet")]


def _row(byte: int, items: "dict[int, str]") -> "dict[tuple[int, int], str]":
    return {(byte, bit): text for bit, text in items.items()}


# (byte, bit) → text for the ABS side (Wabco codes 012–114).
_ABS: "dict[tuple[int, int], str]" = {
    **_row(0, {2: "ABS pump failure 1 — monitor line",
               3: "ABS pump failure 2 — pump not running when actuated",
               4: "ABS pump failure 3 — pump sticking",
               5: "ABS pump failure 4 — pump running when not actuated",
               6: "shuttle valve switch — long-term failure",
               7: "ECU internal valve relay fault"}),
    **_row(1, {0: "no battery supply voltage",
               1: "PWM (engine) signal from the engine ECU — failure",
               2: "ECU ground or reference ground fault",
               3: "gear information not plausible",
               **{4 + i: f"{w} wheel speed sensor — offset voltage out of range" for i, w in enumerate(_WHEELS)}}),
    **_row(2, {i: f"{v} — open circuit" for i, v in enumerate(_VALVES)}),
    **_row(3, {0: "ABS pump relay — open circuit",
               1: "brake light relay — open circuit",
               **{4 + i: f"{w} wheel speed sensor — output too low" for i, w in enumerate(_WHEELS)}}),
    **_row(4, {i: f"{v} — short to ground" for i, v in enumerate(_VALVES)}),
    **_row(5, {0: "ABS pump relay — short to ground",
               1: "brake light relay — short to ground",
               **{4 + i: f"{w} wheel speed sensor — electrical failure" for i, w in enumerate(_WHEELS)}}),
    **_row(6, {i: f"{v} — short to internal supply" for i, v in enumerate(_VALVES)}),
    **_row(7, {0: "ABS pump relay — short to internal supply",
               1: "brake light relay — short to internal supply",
               **{4 + i: f"{w} wheel speed sensor — output intermittent" for i, w in enumerate(_WHEELS)}}),
    **_row(8, {i: f"{v} — drive short to supply" for i, v in enumerate(_VALVES)}),
    **_row(9, {0: "ABS pump relay — drive short to supply",
               1: "brake light relay — short to supply"}),
    **_row(10, {0: "sticking throttle detected",
                1: "shuttle valve — single switch sticking",
                2: "internal ECU communication error",
                3: "shuttle valve switch — dynamic failure",
                4: "shuttle valve switch — electrical failure"}),
}

# Self-levelling (SLS) faults: not in the Wabco ABS code list; firmware order only.
_SLS_ORDER = [
    "rear left height sensor — out of range",
    "rear right height sensor — out of range",
    "rear left height sensor — supply out of range",
    "rear right height sensor — supply out of range",
    "engine speed input signal — intermittent or missing",
    "rear left corner valve — duty cycle exceeded",
    "rear right corner valve — duty cycle exceeded",
    *[f"{p} power amplifier — {f}"
      for f in ("short to ground", "short to supply", "open circuit", "short between amps")
      for p in ("rear left corner valve", "rear right corner valve", "exhaust valve", "compressor relay")],
    "EEPROM data checksum error",
]
_SLS_SLOTS = [(11, b) for b in range(5)] + [(byte, b) for byte in (12, 13, 14) for b in range(8)]
_SLS: "dict[tuple[int, int], str]" = dict(zip(_SLS_SLOTS, _SLS_ORDER))

# Seen on a car. Value = the number the Nanocom displayed, for cross-reference.
CONFIRMED: "dict[tuple[int, int], str]" = {(3, 4): "020", (10, 4): "027"}

# Public table: (byte, bit) → (code, text, confidence)
SLABS_FAULT_BITS: "dict[tuple[int, int], tuple[str, str, str]]" = {
    **{k: (f"{k[0] + 1}{k[1]}".zfill(3), t, "confirmed" if k in CONFIRMED else "derived")
       for k, t in _ABS.items()},
    **{k: ("", t, "possible") for k, t in _SLS.items()},
}


def describe_bit(byte: int, bit: int) -> str:
    """Human-readable text for one set fault bit (without the Logged/Current tag)."""
    known = SLABS_FAULT_BITS.get((byte, bit))
    if known is None:
        return f"unknown SLABS fault (byte {byte}, bit {bit})"
    code, text, confidence = known
    if confidence == "confirmed":
        return f"{code}: {text} (Nanocom {CONFIRMED[(byte, bit)]})"
    if confidence == "derived":
        return f"{code}: {text} [unverified]"
    return f"suspension fault (byte {byte}, bit {bit}) — possibly: {text} [unverified]"


def decode_fault_block(block: bytes) -> "list[str]":
    """Decode a 16-byte SLABS fault block into a list of fault texts."""
    faults: "list[str]" = []
    for i, byte in enumerate(block[:FAULT_BLOCK_LEN]):
        for b in range(8):
            if byte & (1 << b):
                faults.append(describe_bit(i, b))
    return faults
