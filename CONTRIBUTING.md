# Contributing to Interline

Thanks for helping. Interline is MIT licensed and has no paid tier. Read [PRIVACY.md](PRIVACY.md) and the principles in the [README](README.md) first: they are product constraints, not style.

## Repository layout

- `services/core/` - Java 21 core (Spring Boot, SQLite, Spring AI, local API), Maven multi-module, plus the MockAgent.
- `apps/desktop/` - React and TypeScript UI, Playwright specs in `e2e/`, and the thin Tauri shell in `src-tauri/` (Rust).
- `agents/macos-capture/` - Swift capture and transcription agent.
- `protocol/` - Agent Protocol definitions. `scripts/` - packaging (`scripts/package/`), benchmarks and fixtures. `docs/` - spec, architecture, ADRs, release and packaging notes.

## Build and test

Use JDK 21 and pnpm 12.16.1.

```sh
# Core: all Java tests and packaged-process contracts
cd services/core && ./mvnw -B verify
# Build the executable core jar and the MockAgent jar (needed by the e2e specs)
./mvnw -B -DskipTests package

# UI
cd apps/desktop
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test            # unit tests (vitest)
pnpm exec playwright install chromium   # once
pnpm test:e2e        # Playwright: Chromium, Vite, the real core jar and the MockAgent

# Tauri shell (Rust; CI does not run these)
cd apps/desktop/src-tauri
cargo check && cargo test && cargo clippy -- -D warnings

# Swift agent (macOS; Command Line Tools are enough, the unit tests are an executable)
cd agents/macos-capture && swift build -c release && swift run -c release CaptureSelfTest
# Core against the real Swift agent
cd services/core && ./mvnw -B verify -Pswift-agent

# Native smoke test (macOS, needs the core jar)
cd apps/desktop && pnpm tauri dev
```

**Shared port.** E2E runs share port 5173 (`--strictPort`): run one at a time and stop `pnpm dev` first.

Packaging checks (`scripts/package/build.sh`, `assert-bundle.sh`, `smoke-core.sh`, `smoke-quit.sh`) are described in [docs/PACKAGING.md](docs/PACKAGING.md).

## Hard rules

1. **The user's words are never modified.** Nothing moves, reflows or rewrites text the user typed. Additions are separate, cited and reversible.
2. **No implicit network call.** Every outbound request follows an explicit user action and has an entry in `PrivacyCatalog`; a test fails when a new HTTP client import (Java) or known network crate (Rust shell) is added without one; it does not cover the Swift agent, so review those changes by hand. No telemetry, no crash reporting.
3. **One colour per job** ([docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md)).
4. **Docs and code in English.** UI strings go through the FR/EN catalogs in `apps/desktop/src/i18n/`.
5. **Measured values or `[to verify]`.** Do not write a number you did not measure, and do not claim what the product cannot prove.
6. **No AI tooling files committed** (`CLAUDE.md`, `AGENTS.md` and similar are git-ignored), and no secret, key or personal data.
7. **Rust shell line guard.** `RepositoryTest.AC16_manualShellRustStaysWithinTheM4Budget` counts every line of every `.rs` file under `apps/desktop/src-tauri/src` (tests included) and fails above 600 (575 when last measured). The shell stays thin; new logic belongs in the core or the agent.
8. Use a plain hyphen, not en or em dashes, in text.

## Reviews and CI

Open a pull request against `main`. CI (`.github/workflows/ci.yml`) runs `core` (`./mvnw -B verify` on Linux), `ui` (lint, typecheck, e2e) and `agent-macos` (Swift self-tests and the conformance and crash tests against the real agent). Keep them green; do not relax a test to make it pass. Commit messages follow `type: description` (feat, fix, test, docs, chore, refactor). Required reviewers and branch protection rules: [to verify].

## Signing locally (contributors only)

```sh
make signing-identity   # once: creates "Interline Dev Signing" in its own keychain, never your login keychain
make install            # builds, signs with it and copies the app to ~/Applications
```

A stable identity keeps your microphone and system-audio permissions across rebuilds; an ad-hoc signature does not. The keychain password (`interline-dev`) is public by design: the keychain only holds a dev key for your own builds. Remove it with `security delete-keychain ~/Library/Keychains/interline-dev.keychain-db`. Release signing is maintainer-only: [docs/RELEASE.md](docs/RELEASE.md).

## Security

Do not open a public issue for a vulnerability. See [SECURITY.md](SECURITY.md).
