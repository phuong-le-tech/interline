# Privacy

Interline is a local-first notepad. This page states what can leave your Mac. It is derived from the privacy catalog in the code (`services/core/app/src/main/java/app/interline/app/PrivacyCatalog.java`), and the app shows the live version in Settings > Privacy and data, which lists host names only. A source test fails if a new HTTP client import (Java core) or a known network crate (Rust shell) is added without a catalog entry. It does not inspect the Swift agent or raw sockets; to the maintainers' knowledge the Swift agent has no network client [to verify].

There is **no account, no sync and no telemetry**, and no crash reporting. The project runs no server.

## What can leave your machine, and only after an explicit action of yours

| What | Sent to | Sent when | What is sent |
|---|---|---|---|
| AI enhancement, brief, follow-up email | The AI provider you configured (host you entered) | You start the action (Enhance, brief, email) | **Enhance and follow-up email send the whole meeting:** all your notes, the entire transcript with speaker labels, the meeting title and the template instructions. **The brief sends** the upcoming meeting title, participant first names, the title, date and note text of related past meetings, and open actions with their owners' first names. Your API key goes as authentication. **Never audio.** You choose to start each action; nothing is selected or trimmed for you. A provider such as Ollama sends nothing off your Mac only if its base URL is on your Mac |
| Provider connection test | The same provider | You click "Test connection" | A model-list request with your API key |
| Calendar (ICS) sync | The host of the subscription address you entered, or a host it redirects to | You click Sync | A request for the calendar file, which includes the private address itself. The macOS Calendar path (EventKit) is local and makes no network call |
| Speech model download | `huggingface.co` and the CDN host it redirects to | You click Download | A request for the model file, your IP address, and a resume offset if a download was interrupted. No notes, no personal data |
| Update check | `github.com` | You click "Check for updates" and then confirm with a second click | A request for the latest release description (your IP address, app version and system [to verify the exact headers]); the download itself is served by GitHub and its asset CDN. Available only in release builds that carry the updater key; a build from source cannot update |

Nothing in this table runs in the background. The five-minute calendar refresh reads local EventKit only.

## What never leaves

- **Audio.** It is recorded, transcribed and stored on your Mac. It is never sent to an AI provider.
- **Notes, transcripts and calendar-derived titles and first names**, except in the AI actions listed above, where they go to the provider you configured (never to us) and only when you start the action.
- **Your API keys**, except to their own provider. They are stored in the macOS Keychain.
- Your database and logs. The macOS Calendar data is read locally; only what the brief uses (event title, participant first names) can leave, as described above.

The app's own components talk over private pipes and a loopback-only API (127.0.0.1, per-launch token); nothing listens on your network.

## Retention and deletion

- **Audio retention** is a setting: after transcription, 7 days (the default [to confirm]), 30 days, or keep forever. It is read when a meeting ends and counts from the end of the meeting.
- **Meetings that ended before you upgraded to a version with retention are never auto-purged.** Their audio keeps no deadline until you delete it. Changing the setting can only extend a deadline or set Keep forever; it never shortens an existing one.
- Notes and transcripts are kept until you delete the meeting. Purging audio does not touch them.
- **Trash:** deleting a meeting moves it to a 30-day trash. You can restore it. Permanent deletion cannot be undone from inside the app. It removes the meeting's rows (transcript, notes, AI results, actions, links) and its audio, spool and recovery files. **People and calendar events are shared with other meetings and are kept**, so attendee names and emails can remain. The app runs no VACUUM, so freed pages stay in the SQLite file until reused, and it does not touch Time Machine backups or local snapshots [to verify].
- Reinstalling or rolling back the app does not bring back purged audio or deleted meetings. Copies you made yourself, or that Time Machine holds, are outside Interline's reach.

## Consent

Recording a conversation may require the agreement of everyone on the call (for example GDPR in Europe, all-party consent in several US states). Interline shows a reminder before recording and offers a sentence you can copy. **Obtaining consent is your responsibility**; the reminder does not replace it. The app does not build voice profiles.

## Encryption at rest

v1 adds no encryption of its own. Turn on **FileVault** (System Settings > Privacy & Security > FileVault) so the disk, and therefore the database and audio, is encrypted. Interline itself sends no crash reports (macOS may, if you enabled that in macOS). The app checks FileVault status and warns when it is off or unknown; it never blocks you.

## Delete everything

1. Quit Interline.
2. Delete the data folder, `~/Library/Application Support/app.interline.desktop/` [to verify on a release build], and the logs, `~/Library/Logs/app.interline.desktop/` [to verify].
3. Delete the app from `/Applications` or `~/Applications`.
4. Remove saved API keys and the calendar address: open Keychain Access and delete the items whose service is `app.interline`.
5. Optional: reset permissions with the commands in [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).

Models you downloaded live in the data folder and go with it.
