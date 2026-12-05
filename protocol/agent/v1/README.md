# Agent Protocol v1 red-test corpus

`golden/m1/m1.ndjson` holds the additive M1 messages (in a subdirectory so the frozen M0 `GoldenTest` never sees it). `golden/m0.ndjson` records the 15 M0 message types, including the decoded `audio.chunk` manifest. `golden/audio.chunk.bin` is the framed binary example, with unsigned sequence 4294967295 and signed s16le sample extremes. The hex file is a readable representation of the same bytes.

`schema.json` is deliberately an empty schema skeleton. The rejection assertion in `GoldenTest` fails until the implementation supplies the real M0 contract. Passing validation against the empty schema is not completion evidence.

The corpus is synthetic and has no audio recording or credential. Existing examples are append-only under ADR-002.

Offline import agents may announce `transcribe.file.started` with `job_id` and validated `duration_samples` (16 kHz, at most three hours) before finals. Receivers that do not recognize this additive event ignore it. The core uses the duration for its import deadline; an older agent that omits it retains the fallback deadline.
