# Security policy

## Reporting a vulnerability

Report privately with GitHub private vulnerability reporting: on the repository page, Security > Advisories > "Report a vulnerability" ([enable status: to verify]). Do not open a public issue or pull request for a vulnerability, and do not post exploit details publicly before a fix is released. Include the affected version, macOS version and chip, and steps to reproduce. Never include real API keys, meeting audio or transcripts.

This is a small volunteer project: no response time is promised [to confirm].

## Scope

In scope, because they could harm a user:

- **Key handling**: LLM API keys and the private calendar address, stored through the macOS Keychain; anything that logs, exposes or sends them anywhere but their provider.
- **Update channel**: the in-app updater (minisign signature check against the public key in `tauri.conf.json`), `latest.json`, `install.sh`, its checksum and certificate-fingerprint checks, and the release workflow.
- **Process kill logic**: the pid registry and orphan recovery in the shell and core. They must never signal a process that is not Interline's own (pid, start time and executable path must all match).
- **Local API**: the loopback API, its per-launch bearer token, Host and Origin checks.
- **Privacy guarantees** in [PRIVACY.md](PRIVACY.md): any network request without a user action, or telemetry.
- **Data deletion**: retention and permanent deletion removing the wrong files or leaving audio behind.

Known and documented, not a new report:

- The app is self-signed and not notarized (ADR-004). With the hardened runtime off (ADR-014), a process of the same user can launch the app with an injected library and inherit its microphone and system-audio grants. Details and mitigations are in ADR-014.
- The update trust root is the updater signing key; there is no downgrade protection ([docs/RELEASE.md](docs/RELEASE.md)).

Out of scope: vulnerabilities in a third-party provider you configured, attacks needing a compromised macOS account, and findings that need a leaked signing key (rotate per `docs/RELEASE.md`).
