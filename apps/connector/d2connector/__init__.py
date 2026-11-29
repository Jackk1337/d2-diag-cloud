"""D2 Diag local server.

Serves the web app and a localhost API, and owns the K-line cable with all real-time
protocol timing + safety gating, reusing the proven `d2diag` stack for the live path.
Local-first: no cloud. `--mock` needs no car and no d2diag.
"""

__version__ = "0.1.0"
