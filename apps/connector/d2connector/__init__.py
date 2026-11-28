"""D2 Diag Cloud connector: local USB<->cloud bridge.

Owns the K-line cable and all real-time protocol timing + safety gating locally,
reusing the proven `d2diag` stack for the live path. Streams live snapshots to
Firebase RTDB and drains a command queue. `--mock` needs no car and no d2diag.
"""

__version__ = "0.1.0"
