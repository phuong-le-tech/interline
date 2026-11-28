# Troubleshooting

Interline has no telemetry. If you open an issue, use the template and follow "Sharing logs" below.

## Permissions

Interline asks macOS for three permissions, plus notifications for the one-minute meeting reminder. A refused prompt is not asked again by the app; you grant it in System Settings.

| Permission | Why | Where to re-grant |
|---|---|---|
| Microphone | Your side of the call | System Settings > Privacy & Security > Microphone |
| System audio ("System Audio Recording Only") | The other participants, with no bot | System Settings > Privacy & Security > Screen & System Audio Recording |
| Calendar (optional) | Today's events and participants from macOS Calendar | System Settings > Privacy & Security > Calendars |

A denied system-audio permission does not produce an error from macOS: the stream is simply silent. Interline detects this and shows a banner with a link to the right pane (measured at 4.3 s after a denial on one Mac). Permissions appear under the name `interline.app` or `Interline` in Settings [to verify the label on a release build].

To make macOS ask again, quit Interline and reset its entries:

```sh
tccutil reset Microphone app.interline.desktop
tccutil reset AudioCapture app.interline.desktop
tccutil reset Calendar app.interline.desktop    # [to verify the service name]
```

`Microphone` and `AudioCapture` returned exit 0 after a grant on the test Mac (ADR-004 spike); `Calendar` was not tested. The bundle id is `app.interline.desktop`; `app.interline.capture` is not registered with TCC and exits 64.

If you are asked for permissions again after an update, the signing identity may have changed. A release signed with a new certificate asks once more and says so in its notes. Whether the updater keeps permissions is [to verify].

## "Damaged" versus "Open Anyway"

- **"Interline cannot be opened because Apple cannot check it for malicious software"**, with Done and Move to Trash: expected for an unnotarized app. Click Done, then System Settings > Privacy & Security > Security > **Open Anyway** (about an hour after the attempt), enter your password. Alternative: `xattr -dr com.apple.quarantine /Applications/Interline.app`. Exact wording varies by macOS version [to verify].
- **"Interline is damaged and can't be opened"**: this is not the unnotarized warning. The download is incomplete or the signature is broken. Delete it, download again, and compare the checksum with `SHA256SUMS` from the release. If it persists, open an issue; do not disable Gatekeeper.

Never run `spctl --master-disable`. It weakens the whole Mac.

## The install script stops on a fingerprint or checksum check

`install.sh` pins the SHA-256 fingerprint of the signing certificate and checks the archive checksum. A message such as "certificate fingerprint mismatch" or "checksum mismatch, nothing was installed" means the download is not what the project signed. **Do not continue and do not bypass the check.** Compare the fingerprint in the script with the one in the release notes, re-download from the official release page, and if it still fails open an issue (or a private report, see [SECURITY.md](../SECURITY.md)). A pinned fingerprint of the form `@...@` means you have a repository copy, not the release copy.

## Speech model download

Models download only when you click Download. An interrupted download keeps its partial file and the next attempt resumes with an HTTP range request; the finished file is checked against its SHA-256 and rejected if it does not match. If it keeps failing, check your connection and free disk space (sizes: tiny 77.7 MB, base 148.0 MB, small 487.6 MB, large v3 turbo q5_0 574.0 MB, q8_0 874.2 MB), then retry.

## AI provider connection test

"Test connection" sends a model-list request. The result is one of: connection successful; unauthorized (the key was refused: re-enter it, check the account and the base URL); or unreachable (wrong base URL, server not running, network or proxy). For Ollama, make sure the server is running on the host and port you entered and the model name is correct. The error text never includes your key.

## "Interline is restarting its engine"

The core (the Java process) is supervised by the app. If it stops answering, the app restarts it and, during capture, recovers the audio from the spool ("Capture restarting, audio is being recovered"). If the banner stays, quit and reopen Interline. If the problem persists, collect logs and open an issue. Do not kill processes by hand while recording; quitting the app stops them all (measured 0.7 s on one Mac).

## Where the logs are

The shell passes a log folder to the core, which is the Tauri app log directory: `~/Library/Logs/app.interline.desktop/` [to verify on a release build]. Data is in `~/Library/Application Support/app.interline.desktop/` (the database is there; never attach it).

### Sharing logs without secrets

1. Open the log folder and copy only the last lines around the problem.
2. Search them for `sk-`, `Bearer`, `Authorization`, `http://`, `https://` and your name; remove or replace anything found. The app is designed not to log keys or the launch token, but check.
3. Never attach the database, audio, transcripts, notes, your ICS URL or screenshots showing them.
4. Paste the redacted lines in the "Relevant log lines" field of the bug report.

## Known limits

Measured on one Mac (Apple M4, 32 GiB, macOS 27.2.1, build of 2026-11-27, [docs/PACKAGING.md](PACKAGING.md)). Several budgets are **not met yet**:

| Metric | Budget | Measured |
|---|---|---|
| Installed app | <= 200 MB | 308.26 MB, over the budget |
| DMG | <= 100 MB | 215.22 MB, over the budget |
| Idle memory, all processes | <= 350 MB | 551.11 MB, over the budget |
| Core idle memory | <= 200 MB | 269.27 MB, over the budget |

Cold start, idle memory on an 8 GB M1, live transcript latency and recording RAM with a real model are [to verify]. Other limits: Apple Silicon only, macOS 14.2 or later, no notarization, no encryption beyond FileVault, and the capture path has been exercised on one Mac only.
