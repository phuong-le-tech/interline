# Agent Protocol v1 conformance corpus

`golden/pause/pause.ndjson` adds `session.pause` and `session.resume` requests with a
`session_id`, and correlated `session.paused` and `session.resumed` replies. Replies carry
`at_ms`, the boundary on the session audio timeline. Pause stops the microphone engine,
process tap and private aggregate device before acknowledging. Resume preserves sequence
numbers and STT segment identity, jumps `first_sample` by the stopped duration, and marks
the first frame of each stream `discontinuity_before`. Already captured audio may still
be delivered from the spool while paused; no new audio is captured.

The core exposes `POST /api/v1/recording/pause` and `/recording/resume`. HTTP acceptance
is followed by acknowledged `recording.state` SSE (`paused` or `recording`), including
`elapsedMs` (excludes pauses), `timelineMs` (includes gaps), and `atWallMs` for display
interpolation. Notes use `timelineMs` so their anchors still align with transcript samples.
Pause/resume markers use that same timeline. Invalid transitions return 409. An agent
loss while paused ends the session without automatically restarting capture. An
unacknowledged or rejected pause/resume terminates capture and reports an error.
Crash-resume requests also carry `resume.next_sample` per stream, read from durable audio
file positions, so restarting an agent after a pause retains the sample offset even when
the rescue spool has already been acknowledged. Older requests without it retain the
original `next_seq * 1600` fallback.

`golden/m1/m1.ndjson` holds the additive M1 messages (in a subdirectory so the frozen M0 `GoldenTest` never sees it). `golden/m0.ndjson` records the 15 M0 message types, including the decoded `audio.chunk` manifest. `golden/audio.chunk.bin` is the framed binary example, with unsigned sequence 4294967295 and signed s16le sample extremes. The hex file is a readable representation of the same bytes.

`schema.json` defines the control envelope and message bodies. `GoldenTest` validates the
synthetic transcripts and rejects malformed envelopes; the conformance kit exercises
the executable agents over real stdio pipes.

The corpus is synthetic and has no audio recording or credential. Existing examples are append-only under ADR-002.

Offline import agents may announce `transcribe.file.started` with `job_id` and validated `duration_samples` (16 kHz, at most three hours) before finals. Receivers that do not recognize this additive event ignore it. The core uses the duration for its import deadline; an older agent that omits it retains the fallback deadline.
