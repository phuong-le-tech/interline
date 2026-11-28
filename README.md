# Interline

**A meeting notepad that writes between your lines.**

Interline is an open source, local-first meeting notepad for macOS. You jot rough notes while you talk. It captures the system audio on your Mac, so no bot joins the call, transcribes it locally, and can then complete your notes from the transcript. It never rewrites a word you wrote: what the model adds is shown in a second ink, cites the moment it came from, and can be undone.

<!-- screenshot of the main window [to add] -->

## Status

**v1 is in preparation. There is no published release yet** [to verify before announcing]. The first release is cut by a tag and created as a draft ([`docs/RELEASE.md`](docs/RELEASE.md)); until it is published, the install paths A and B below have nothing to download and path D (from source) is the only one that works.

What exists in the repository:

- Local capture of the microphone and system audio (Core Audio process tap) and local transcription with whisper.cpp, in a Swift agent. The device code passes its own tests and was exercised in three sittings on one Mac (Apple M4, macOS 27.2.1); a wider hardware matrix has not been run ([`docs/adr/ADR-004-distribution-sans-notarisation.md`](docs/adr/ADR-004-distribution-sans-notarisation.md), spike results).
- Notes in two inks, optional AI enhancement with your own provider key, calendar (macOS Calendar or an ICS subscription) and a pre-meeting brief.
- Packaging, a self-signed release pipeline, an `install.sh`, an in-app update check that installs only after a second click, retention and trash, a "what leaves your machine" screen, onboarding, Settings, French and English.

What does not exist, or is not proven yet:

- No notarized build and no Apple Developer ID: macOS will warn you on first launch (see below). This is a firm project constraint (ADR-004).
- No Homebrew tap. It is not available yet.
- Installed size, DMG size and idle memory are above their targets on the measured Mac (see [Known limits](docs/TROUBLESHOOTING.md#known-limits)).
- Not measured: M1 8 GB, a second Mac, Intel, live transcript latency, real Gatekeeper dialogs across macOS versions, and that permissions survive an update through the updater.
- No screenshots yet. No encryption at rest beyond FileVault. No Windows or Linux build (planned, post-v1).

## Requirements

- macOS 14.2 or later. System audio capture relies on Core Audio process taps, which do not exist before 14.2.
- Apple Silicon (arm64). `install.sh` refuses to run on other chips and the release job builds `aarch64` only. Intel is not supported [to verify whether an Intel build will ever be offered].

## Install

Paths A and B work once a release is published.

### A. Install script (recommended)

```sh
curl -fsSL https://github.com/phuong-le-tech/interline/releases/latest/download/install.sh -o install-interline.sh
less install-interline.sh      # read it first
sh install-interline.sh
```

The script checks macOS and chip, downloads the app and `SHA256SUMS`, verifies the checksum, verifies the code signature and compares the signing certificate fingerprint with the value pinned inside the script. It never uses `sudo`, never installs a certificate and never changes a Gatekeeper setting. It does remove the quarantine flag from the copy it installs, and it opens the app. The checksums and fingerprint come from the same release as the script: they detect corruption or a swapped archive, not a compromised release. On an Apple Silicon Mac, run it from a native (not Rosetta) Terminal. It installs to `/Applications`, or `~/Applications` if that is not writable. Compare the fingerprint it pins with the one in the release notes: SHA-256 `[to add at first release]`.

**If the script reports a checksum or fingerprint mismatch, nothing is installed. Do not work around it; open an issue.**

### B. DMG, with "Open Anyway"

On macOS 14 the steps may differ [to verify]; the steps below are written for macOS 15 and later.

1. Download `Interline_<version>_aarch64.dmg` from the [releases page](https://github.com/phuong-le-tech/interline/releases) and drag Interline to Applications.
2. Open Interline. macOS refuses because the app is not notarized. Click **Done** (not "Move to Trash").
3. Open System Settings > Privacy & Security, scroll to Security, click **Open Anyway** (offered for about an hour after the attempt), enter your password, confirm **Open**.
4. Terminal alternative to steps 2 and 3: `xattr -dr com.apple.quarantine /Applications/Interline.app`

<!-- screenshot of the Open Anyway step [to add] -->

The exact dialog wording on each macOS version is not verified yet. A "damaged" message is a different problem: see [Troubleshooting](docs/TROUBLESHOOTING.md).

### C. Homebrew

Not available yet. There is no tap; the official cask repository is closed to unnotarized apps (ADR-004).

### D. From source

For contributors and the curious. Needs macOS 14.2+, Xcode Command Line Tools, Rust, Node with pnpm, JDK 21 and git.

```sh
git clone https://github.com/phuong-le-tech/interline.git && cd interline
make signing-identity   # once: a local self-signed identity so permissions survive your rebuilds
make install            # builds, signs with it, copies the app to ~/Applications
```

Details and the test commands are in [CONTRIBUTING.md](CONTRIBUTING.md).

## First run

1. **Permissions.** macOS asks for the microphone, for system audio ("System Audio Recording Only") and, if you use macOS Calendar, for calendar access. Calendar is optional; the app works in manual mode without it. If a prompt was refused, see [Troubleshooting](docs/TROUBLESHOOTING.md).
2. **Speech model.** Transcription needs a Whisper model, downloaded only when you click Download. The catalog lists tiny (77.7 MB), base (148.0 MB), small (487.6 MB), large v3 turbo q5_0 (574.0 MB) and q8_0 (874.2 MB), plus the Silero voice-activity model (0.89 MB), each checked against a SHA-256. A model is not bundled.
3. **Optional AI key.** AI features need a provider you configure with your own API key (stored in the macOS Keychain). Without one, the app still records, transcribes and lets you write notes. A local provider such as Ollama on `localhost` sends nothing off your Mac.

## Where your data lives

On your Mac, in `~/Library/Application Support/app.interline.desktop/` [to verify on a release build], in a SQLite database with audio, spool and recovery folders beside it. Logs are in `~/Library/Logs/app.interline.desktop/` [to verify]. There is no account, no sync and no telemetry. What can leave the machine, and when: [PRIVACY.md](PRIVACY.md).

## Principles

1. **Two inks.** Your text is never modified, moved or reflowed. Everything the model adds is visibly separate, cited and reversible.
2. **Local by default.** Notes, audio and transcripts stay on your Mac. No account, no sync, no telemetry. AI is bring-your-own-key.
3. **No meeting bot.** System audio is captured on the device, so Zoom, Meet, Teams and any other app work without inviting a participant.
4. **Portable by construction.** The macOS capture agent is one implementation behind a versioned protocol. Windows and Linux agents are planned, not built.
5. **MIT, and nothing paywalled.** No open core, no pro tier.

Recording a conversation may require everyone's agreement. The app reminds you; obtaining consent is your responsibility.

## Stack

| Layer | Choice |
|---|---|
| Shell | Tauri 2, deliberately thin: window, webview, process supervision |
| Core | Spring Boot on Java 21, SQLite via JDBC and Flyway, Spring AI, local HTTP API |
| Capture agent | Native per OS behind Agent Protocol v1 - Swift on macOS |
| Interface | React and TypeScript in the Tauri webview |

Rationale: [`docs/adr/ADR-001-stack-hybride.md`](docs/adr/ADR-001-stack-hybride.md).

## Documentation

| File | Contents |
|---|---|
| [`PRIVACY.md`](PRIVACY.md) | What can leave your machine, retention, deletion |
| [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) | Permissions, install dialogs, logs, known limits |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | Build, test, rules, review |
| [`SECURITY.md`](SECURITY.md) | Reporting a vulnerability |
| `docs/SPEC.md` | Vision, personas, user stories, out of scope |
| `docs/ARCHITECTURE.md` | Processes, agent protocol, data model, packaging, tests |
| `docs/DESIGN-SYSTEM.md` | Colour, type, motion, screens |
| `docs/ROADMAP.md` | M0 to M5, with exit criteria |
| `docs/PACKAGING.md`, `docs/RELEASE.md` | Local packaging, measured budgets, release procedure |
| `docs/adr/` | Architecture decision records |

## Commands

Use JDK 21 and pnpm 12.16.1. Details and the Swift and Rust checks are in [CONTRIBUTING.md](CONTRIBUTING.md).

```sh
cd services/core && ./mvnw -B verify
cd apps/desktop && pnpm install && pnpm lint && pnpm typecheck && pnpm test
pnpm test:e2e     # needs the core jar built first: ./mvnw -B -DskipTests package
pnpm tauri dev    # native smoke test on macOS
```

## License

MIT. See [LICENSE](LICENSE).
