# Audio import

Today accepts m4a, mp3 and wav through a browser file input. No Tauri dialog or filesystem capability is required. The authenticated loopback API accepts POST /api/v1/meetings/import?filename=<encoded basename> with the audio bytes as application/octet-stream and returns 202 with an id.

The core limits uploads to 100 MiB, rejects path components and unsupported extensions, generates the destination under audio/<meeting id>/source.<extension>, and passes only this owned path to transcribe.file. One recording or import runs at a time. Import progress is published as import.progress; recording.state updates the meeting feed. Agent loss, errors and a 30 minute timeout mark the meeting failed. Today displays upload/transcription progress and opens the completed meeting.

Native format check (requires ffmpeg):

```sh
cd agents/macos-capture
swiftc Sources/CaptureCore/AudioFileDecoder.swift Tests/AudioFileDecoderCheck.swift -o /tmp/audio-decode-check
/tmp/audio-decode-check
```

This runs the exact AVAudioFile decoder used by WhisperTranscriber against generated stereo wav, mp3 and m4a files, and checks malformed input errors. It does not load a Whisper model. Offline transcription still holds decoded PCM in memory; compressed files with a long duration can consume substantial memory. A core crash during an import does not resume the import [to verify].
