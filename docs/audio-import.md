# Audio import

Today accepts m4a, mp3 and wav through a browser file input. No Tauri dialog or filesystem capability is required. The authenticated loopback API accepts POST /api/v1/meetings/import?filename=<encoded basename> with the audio bytes as application/octet-stream and returns 202 with an id.

The core limits uploads to 100 MiB, rejects path components and unsupported extensions, generates the destination under audio/<meeting id>/source.<extension>, and passes only this owned path to transcribe.file. One transcription import or recording runs at a time. Uploads copy outside the recording lock; a recording started during upload takes priority and the upload is discarded with a conflict. Import progress is published as import.progress; recording.state updates the meeting feed. Agent loss, errors and a duration-scaled timeout (30 minutes plus three times the audio duration) mark the meeting failed. A timeout kills the agent process tree and its supervisor launches a fresh agent; late results for the failed job are discarded. Interrupted processing meetings become failed on startup with a durable gap marker explaining the interruption. Their files follow normal trash and retention deletion. Uncommitted upload directories are removed at startup. Today displays upload/transcription progress and opens the completed meeting.

Native format check (requires ffmpeg):

```sh
cd agents/macos-capture
swiftc Sources/CaptureCore/*.swift Tests/AudioFileDecoderCheck.swift -o /tmp/audio-decode-check
/tmp/audio-decode-check
```

This runs the exact AVAudioFile decoder used by WhisperTranscriber against generated stereo wav, mp3 and m4a files, and checks malformed input errors. It does not load a Whisper model. Offline audio is converted on the fly to 16 kHz mono in five-second output buffers and fed synchronously as 100 ms frames to one RegionChunker for the entire file. No array grows with file duration; the region policy bounds audio retained by speech recognition. The check streams a synthetic two-hour WAV and verifies frame bounds, continuity and segment offsets across decode boundaries. On this Mac on 2026-12-05, the standalone check took 11.14 seconds and `/usr/bin/time -l` reported 18,366,464 bytes maximum resident set size; this excludes a Whisper model.

Imports accept up to three hours and 100 MiB, with up to eight channels. Longer or larger files fail before sample decoding with an instruction describing the limit. The agent announces validated duration with the additive `transcribe.file.started` event (`job_id`, `duration_samples` at 16 kHz); the core uses this to scale its deadline. Agents without that optional announcement retain the 30 minute fallback. A core crash fails an interrupted import on the next startup; retry the import manually.
