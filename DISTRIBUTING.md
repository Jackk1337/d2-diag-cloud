# Distributing the binaries

`.github/workflows/build.yml` produces one self-contained binary per OS (bundling the web UI
and the d2diag live stack) and, on a `v*` tag, attaches them + `.sha256` sums to a GitHub
Release:

```bash
git tag v0.1.0 && git push --tags
# → d2connector-linux, d2connector-macos, d2connector-windows.exe (+ .sha256)
```

The binaries are **unsigned** by default. That's fine for a community/hobby tool, but each OS
warns on first run. Below: how users run them unsigned, and how to add real signing later.

## Checksums (always)
Publish the `.sha256` files (CI does). Users verify before running:
- Linux/macOS: `shasum -a 256 -c d2connector-linux.sha256`
- Windows: `(Get-FileHash d2connector-windows.exe -Algorithm SHA256).Hash`

## Linux
No signing needed. Mark executable and run:
```bash
chmod +x d2connector-linux
./d2connector-linux serve --serial auto --open
```
Optional: GPG-sign the release (`gpg --armor --detach-sign`) and publish your public key.

## macOS — Gatekeeper
Unsigned/un-notarized apps are blocked. Users can run once with:
```bash
xattr -dr com.apple.quarantine ./d2connector-macos   # or right-click → Open the first time
./d2connector-macos serve --serial auto --open
```
**Proper signing (Apple Developer ID, ~$99/yr):**
1. `codesign --deep --force --options runtime --timestamp -s "Developer ID Application: NAME (TEAMID)" d2connector-macos`
2. Notarize: `xcrun notarytool submit d2connector-macos.zip --apple-id … --team-id … --password … --wait`
3. Staple (for a `.app`/`.dmg`): `xcrun stapler staple …`
CI: add a `macos` step that imports the cert from secrets (`APPLE_CERT_P12`, `APPLE_CERT_PW`,
`APPLE_ID`, `APPLE_TEAM_ID`, `APPLE_APP_PW`) and runs codesign + notarytool before upload.

## Windows — SmartScreen
Unsigned `.exe` triggers "Windows protected your PC". Users click **More info → Run anyway**.
**Proper signing:** an OV/EV code-signing certificate (or **Azure Trusted Signing**, cheapest
modern option). Sign with:
```powershell
signtool sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /f cert.pfx /p $PW d2connector-windows.exe
```
CI: add a `windows` step that signs with a cert from secrets (`WIN_CERT_PFX`, `WIN_CERT_PW`)
before upload. EV certs clear SmartScreen reputation immediately; OV builds reputation over time.

## Recommended path for now
Ship **unsigned binaries + checksums + per-OS run instructions** (above) in the release notes.
Add macOS notarization + Windows signing once there's a budget — the CI hooks are marked and
only need secrets, not code changes.
