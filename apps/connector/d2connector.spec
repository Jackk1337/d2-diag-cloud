# PyInstaller spec — one-file binary bundling the connector + the built web UI.
# Build:  pyinstaller --clean -y d2connector.spec   (run from apps/connector/)
# Produces dist/d2connector (or d2connector.exe on Windows).
import os

here = os.path.abspath(SPECPATH)
web_dist = os.path.join(here, "..", "web", "dist")

datas = []
if os.path.isdir(web_dist):
    # shipped under _MEIPASS/web ; cli._default_web_dir() looks there when frozen
    datas.append((web_dist, "web"))

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

# The in-repo K-line stack (d2diag) + pyserial are always bundled, so every binary can
# talk to the car. d2diag ships signal-store / fault-map JSON as package data.
hidden = collect_submodules("d2diag") + collect_submodules("serial")
datas += collect_data_files("d2diag")

a = Analysis(
    [os.path.join(here, "run_connector.py")],
    pathex=[here],
    binaries=[],
    datas=datas,
    hiddenimports=hidden,
    hookspath=[],
    runtime_hooks=[],
    excludes=[],
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    a.binaries,
    a.datas,
    [],
    name="d2connector",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
    disable_windowed_traceback=False,
    argv_emulation=False,
    target_arch=None,
    codesign_identity=None,
    entitlements_file=None,
)
