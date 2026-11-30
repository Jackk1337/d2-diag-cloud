"""D2 Diag local server.

Serves the web app and a localhost API, and owns the K-line cable with all real-time
protocol timing + safety gating. The K-line/KWP2000 stack is the in-repo `d2diag` package
(apps/connector/d2diag). Local-first: no cloud. Starts on demo data; the car is connected
from the browser's "Connect car" wizard.
"""

__version__ = "0.2.0"
