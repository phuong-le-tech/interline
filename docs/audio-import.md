# Audio import

Today accepts m4a, mp3 and wav through a browser file input. No Tauri dialog or filesystem capability is required. The authenticated loopback API accepts POST /api/v1/meetings/import?filename=<encoded basename> with the audio bytes as application/octet-stream and returns 202 with an id.

The core limits uploads to 100 MiB, rejects path components and unsupported extensions, generates the destination under audio/<meeting id>/source.<extension>, and passes only this owned path to transcribe.file. One transcription import or recording runs at a time. Uploads copy outside the recording lock; a recording started during upload takes priority and the upload is discarded with a conflict. Import progress is published as import.progress; recording.state updates the meeting feed. Agent loss, errors and a 30 minute timeout mark the meeting failed. A timeout kills the agent process tree and its supervisor launches a fresh agent; late results for the failed job are discarded. Interrupted processing meetings become failed on startup with a durable gap marker explaining the interruption. Their files follow normal trash and retention deletion. Uncommitted upload directories are removed at startup. Today displays upload/transcription progress and opens the completed meeting.

Native format check (requires ffmpeg):

```sh
cd agents/macos-capture
swiftc Sources/CaptureCore/AudioFileDecoder.swift Tests/AudioFileDecoderCheck.swift -o /tmp/audio-decode-check
/tmp/audio-decode-check
```

This runs the exact AVAudioFile decoder used by WhisperTranscriber against generated stereo wav, mp3 and m4a files, and checks malformed input errors. It does not load a Whisper model. Offline transcription holds decoded PCM in memory, so imports are limited to 10 minutes and 256 MiB of decoded Float samples, with no more than eight channels. Duration and decoded allocation are checked before reading samples; longer files fail with an instruction to split the recording. The native check also verifies rejection of two-hour stereo audio before decoding. A core crash fails an interrupted import on the next startup; retry the import manually.
