package app.interline.app;

import app.interline.domain.AgentInfo;
import app.interline.domain.AudioCapture;
import app.interline.domain.AudioFrame;
import app.interline.domain.CaptureListener;
import app.interline.domain.CaptureRequest;
import app.interline.domain.FinalSegment;
import app.interline.domain.MeetingStatus;
import app.interline.domain.PartialSegment;
import app.interline.domain.ResumeState;
import app.interline.domain.StreamKind;
import app.interline.domain.UuidV7;
import app.interline.persistence.CaptureStore;

import java.nio.file.Path;
import java.time.Clock;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * The recording use case: one meeting at a time, from {@code start} to {@code done}, surviving agent restarts.
 * Status flow: recording, degraded while the agent is down, recording again, processing after stop, done.
 */
public class RecordingService implements CaptureListener {
    private static final System.Logger LOG = System.getLogger(RecordingService.class.getName());
    private static final long TICK_MS = 100;
    private static final long STOP_TIMEOUT_MS = 3000;
    /** Resume rebuilds the audio engine and the process tap, which is slow on Bluetooth devices. */
    private static final long RESUME_TIMEOUT_MS = 10_000;
    private static final String CONTROL_TIMEOUT = "capture_control_timeout";
    private static final long SHUTDOWN_WAIT_MS = 3500;
    private static final String PERMISSION_MISSING = "permission_missing";
    private static final String MODEL_MISSING = "model_missing";
    /** Engines that transcribe without a model file: the scripted mock, or an agent with no speech engine at all. */
    private static final java.util.Set<String> MODELLESS_ENGINES = java.util.Set.of("scripted", "none");

    /** Raised when a request cannot be served; the HTTP layer maps {@code status} to the response. */
    public static final class RecordingException extends RuntimeException {
        private final int status;
        private final String code;

        RecordingException(int status, String message) {
            this(status, null, message);
        }

        RecordingException(int status, String code, String message) {
            super(message);
            this.status = status;
            this.code = code;
        }

        public int status() { return status; }

        /** Stable machine-readable reason, or null when the status alone says it all. */
        public String code() { return code; }
    }

    private final DurableCaptureIngest ingest;
    private final CaptureStore store;
    private final EventBus events;
    private final Clock clock;
    private final Path spoolRoot;
    private final OrphanRecovery recovery;
    private final SpeechModels models;
    private final InterlineProperties properties;
    private final Map<String, Map<StreamKind, List<Long>>> sttLatencies = new ConcurrentHashMap<>();
    private final Map<String, Long> sessionT0 = new ConcurrentHashMap<>();
    private final ScheduledExecutorService timer = Executors.newSingleThreadScheduledExecutor(runnable -> {
        Thread thread = new Thread(runnable, "recording-timer");
        thread.setDaemon(true);
        return thread;
    });

    private String importedMeeting;
    private long importStartedAt;
    private long importDurationMs;
    private AudioCapture capture;
    private boolean agentConnected;
    private volatile AgentInfo agent;
    private String unavailableCode;
    private Meeting active;

    /** Mutable state of the meeting being recorded; guarded by the service monitor. */
    private static final class Meeting {
        final String id;
        final String language;
        final CountDownLatch finished = new CountDownLatch(1);
        final Map<StreamKind, Long> lastAcked = new EnumMap<>(StreamKind.class);
        final List<String> spoolDirs = new ArrayList<>();
        MeetingStatus status = MeetingStatus.RECORDING;
        boolean sessionStartPending = true;
        int sessionsStarted;
        long stopRequestedAt;
        long t0WallMs = -1;
        String pendingControl;
        long controlRequestedAt;
        long pausedAtMs;
        long pausedDurationMs;

        Meeting(String id, String language) {
            this.id = id;
            this.language = language;
            for (StreamKind stream : StreamKind.values()) lastAcked.put(stream, -1L);
        }
    }

    public RecordingService(DurableCaptureIngest ingest, EventBus events, Clock clock, Path dataDirectory,
                            OrphanRecovery recovery, SpeechModels models, InterlineProperties properties) {
        this.models = models;
        this.ingest = ingest;
        this.store = ingest.store();
        this.events = events;
        this.clock = clock;
        this.spoolRoot = dataDirectory.resolve("spool");
        this.recovery = recovery;
        this.properties = properties;
        timer.scheduleWithFixedDelay(this::tick, TICK_MS, TICK_MS, TimeUnit.MILLISECONDS);
    }

    public synchronized void bind(AudioCapture capture) { this.capture = capture; }

    private boolean needsSpeechModel() {
        AgentInfo current = agent;
        return current != null && !MODELLESS_ENGINES.contains(current.sttEngine());
    }

    /** True when the connected agent says it cancels echo in the microphone path. */
    public boolean agentCancelsEcho() {
        AgentInfo current = agent;
        return current != null && current.echoCancellation();
    }

    public synchronized String start() {
        return start(properties == null ? null : properties.stt().language());
    }

    public synchronized String start(String language) {
        return start(language, null);
    }

    public synchronized String start(String language, String meetingId) {
        if (capture == null || unavailableCode != null) {
            throw new RecordingException(503, "Capture is unavailable" + (unavailableCode == null ? "" : ": " + unavailableCode));
        }
        if (active != null || importedMeeting != null) throw new RecordingException(409, "A recording or import is already running");
        String storedLanguage = "auto".equals(language) ? null : language;
        if (storedLanguage != null && !storedLanguage.matches("^[a-z]{2,3}$")) {
            throw new RecordingException(400, "invalid_language",
                    "Language must be 'auto' or a 2-3 letter lowercase code");
        }
        if (needsSpeechModel() && models.speechModel().isEmpty()) {
            throw new RecordingException(409, MODEL_MISSING, "No speech model is installed: download one from the Models screen first");
        }
        if (meetingId != null) {
            var meeting = store.findMeeting(meetingId)
                    .orElseThrow(() -> new RecordingException(404, "Unknown meeting"));
            if (java.util.Set.of("recording", "paused", "degraded", "processing").contains(meeting.status())) {
                throw new RecordingException(409, "The meeting is already recording or processing");
            }
        }
        String id = meetingId == null ? UuidV7.next(clock.millis()) : meetingId;
        int previousRuns = store.runCount(id);
        ingest.openMeeting(id);
        store.setLanguage(id, storedLanguage);
        active = new Meeting(id, storedLanguage);
        active.sessionsStarted = previousRuns;
        for (int run = 1; run <= previousRuns; run++) {
            active.spoolDirs.add(spoolRoot.resolve(id).resolve("run-" + run).toString());
        }
        if (agentConnected) sendSessionStart();
        return id;
    }

    /** Uploaded bytes never supply a filesystem path to the agent. */
    public String importAudio(String filename, java.io.InputStream input) throws java.io.IOException {
        if (filename == null || filename.contains("/") || filename.contains("\\")
                || !filename.toLowerCase(java.util.Locale.ROOT).matches(".+[.](m4a|mp3|wav)") || filename.contains(".."))
            throw new RecordingException(400, "Choose an m4a, mp3 or wav file with a safe filename");
        synchronized (this) { requireImportAvailable(); }
        String id = UuidV7.next(clock.millis());
        Path directory = properties.dataDir().resolve("audio").resolve(id);
        Path root = properties.dataDir().toRealPath();
        Path audioRoot = properties.dataDir().resolve("audio");
        if (java.nio.file.Files.isSymbolicLink(audioRoot)) throw new RecordingException(400, "Unsafe audio location");
        java.nio.file.Files.createDirectories(directory);
        if (!directory.toRealPath().startsWith(root)) throw new RecordingException(400, "Unsafe audio location");
        Path file = directory.resolve("source." + filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(java.util.Locale.ROOT));
        try (var output = java.nio.file.Files.newOutputStream(file, java.nio.file.StandardOpenOption.CREATE_NEW)) {
            byte[] buffer = new byte[8192];
            long size = 0;
            int count;
            while ((count = input.read(buffer)) != -1) {
                size += count;
                if (size > 100L * 1024 * 1024) throw new RecordingException(413, "Audio must be at most 100 MiB");
                output.write(buffer, 0, count);
            }
            if (size == 0) throw new RecordingException(400, "Audio file is empty");
        } catch (Exception e) {
            java.nio.file.Files.deleteIfExists(file);
            java.nio.file.Files.deleteIfExists(directory);
            throw e;
        }
        try {
            synchronized (this) {
                requireImportAvailable();
                ingest.openMeeting(id);
                store.setLanguage(id, "auto".equals(properties.stt().language()) ? null : properties.stt().language());
                store.setStatus(id, MeetingStatus.PROCESSING, clock.millis());
                importedMeeting = id;
                importStartedAt = clock.millis();
                importDurationMs = 0;
                events.publish("recording.state", Map.of("meetingId", id, "state", "processing"));
                try { capture.transcribeFile(id, file.toString(), StreamKind.SYSTEM, properties.stt().language()); }
                catch (RuntimeException e) { importFailed(id, "import_failed", "Cannot start audio transcription"); }
                return id;
            }
        } catch (RuntimeException e) {
            new app.interline.persistence.AudioStore(properties.dataDir().resolve("audio")).deleteMeeting(id);
            throw e;
        }
    }

    private void requireImportAvailable() {
        if (capture == null || !agentConnected || unavailableCode != null)
            throw new RecordingException(503, "Transcription agent is unavailable");
        if (active != null || importedMeeting != null) throw new RecordingException(409, "A recording or import is already running");
        if (needsSpeechModel() && models.speechModel().isEmpty())
            throw new RecordingException(409, MODEL_MISSING, "Download a speech model first");
    }

    private void finishImport(String id, MeetingStatus status, String message) {
        store.endRun(id, "stopped", clock.millis());
        store.setStatus(id, status, clock.millis(), status == MeetingStatus.DONE);
        events.publish("import.progress", Map.of("meetingId", id, "state", status.dbValue(), "message", message));
        events.publish("recording.state", Map.of("meetingId", id, "state", status.dbValue()));
        if (status == MeetingStatus.FAILED)
            events.publish("recording.error", Map.of("meetingId", id, "code", "import_failed", "message", message));
        importedMeeting = null;
    }

    /** Ask the agent to drain and stop. Completion is reported through the recording.state event. */
    public synchronized void stop() {
        if (active == null) throw new RecordingException(409, "No recording is running");
        if (active.status == MeetingStatus.PROCESSING) return;
        active.pendingControl = null;
        flushAcks();
        active.stopRequestedAt = clock.millis();
        changeState(MeetingStatus.PROCESSING);
        capture.stop(active.id);
    }

    public synchronized void pause() { control(true); }

    public synchronized void resume() { control(false); }

    private void control(boolean pause) {
        MeetingStatus expected = pause ? MeetingStatus.RECORDING : MeetingStatus.PAUSED;
        if (active == null || active.status != expected || active.t0WallMs < 0 || active.sessionStartPending || active.pendingControl != null) {
            throw new RecordingException(409, "Recording cannot " + (pause ? "pause" : "resume") + " in its current state");
        }
        active.pendingControl = pause ? "pause" : "resume";
        active.controlRequestedAt = clock.millis();
        if (pause) capture.pause(active.id); else capture.resume(active.id);
    }

    @Override public synchronized void sessionPaused(String sessionId, long atMs) {
        if (!isActive(sessionId) || !"pause".equals(active.pendingControl) || active.status == MeetingStatus.PROCESSING) return;
        active.pendingControl = null;
        active.pausedAtMs = atMs;
        store.addPauseMarker(sessionId, atMs, true);
        changeState(MeetingStatus.PAUSED);
    }

    @Override public synchronized void sessionResumed(String sessionId, long atMs) {
        if (!isActive(sessionId) || !"resume".equals(active.pendingControl) || active.status == MeetingStatus.PROCESSING) return;
        active.pendingControl = null;
        active.pausedDurationMs += Math.max(0, atMs - active.pausedAtMs);
        store.addPauseMarker(sessionId, atMs, false);
        changeState(MeetingStatus.RECORDING, atMs);
    }

    /** Stop any running recording and wait for it to finish, for a clean process exit. */
    public void shutdown() {
        CountDownLatch finished;
        synchronized (this) {
            finished = active == null ? null : active.finished;
            if (active != null) stop();
        }
        try {
            if (finished != null && !finished.await(SHUTDOWN_WAIT_MS, TimeUnit.MILLISECONDS)) {
                synchronized (this) { if (active != null) finish(MeetingStatus.DONE, "stopped"); }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        synchronized (this) {
            if (importedMeeting != null) finishImport(importedMeeting, MeetingStatus.FAILED, "Import interrupted by shutdown");
        }
        timer.shutdownNow();
    }

    // ---- CaptureListener: callbacks from the agent adapter ------------------------------------------------

    @Override public synchronized void agentConnected(AgentInfo info) {
        agent = info;
        agentConnected = true;
        if (CONTROL_TIMEOUT.equals(unavailableCode)) unavailableCode = null;
        if (active != null && active.sessionStartPending) sendSessionStart();
        sendRecoveryJobs();
    }

    @Override public synchronized void agentLost(String reason) {
        agentConnected = false;
        if (importedMeeting != null) importFailed(importedMeeting, "agent_lost", "Transcription agent disconnected");
        if (active == null) return;
        if (active.status == MeetingStatus.PAUSED) {
            // Capture was already stopped on purpose: the audio before the pause is intact.
            finish(MeetingStatus.DONE, "paused");
            return;
        }
        if (active.pendingControl != null) {
            finish(MeetingStatus.FAILED, "agent_crash");
            return;
        }
        if (active.status == MeetingStatus.PROCESSING) {
            finish(MeetingStatus.DONE, "stopped");
            return;
        }
        long resumeAtMs = Math.min(ingest.nextSample(active.id, StreamKind.MIC),
                ingest.nextSample(active.id, StreamKind.SYSTEM)) / SAMPLES_PER_MS;
        store.endRun(active.id, "agent_crash", clock.millis());
        store.addGapMarker(active.id, resumeAtMs, reason);
        active.sessionStartPending = true;
        changeState(MeetingStatus.DEGRADED);
    }

    @Override public synchronized void captureUnavailable(String code, String message) {
        unavailableCode = code;
        events.publish("capture.unavailable", Map.of("code", code, "message", message));
        if (active != null) {
            events.publish("recording.error", Map.of("meetingId", active.id, "code", code, "message", message));
            finish(MeetingStatus.FAILED, "agent_crash");
        }
    }

    @Override public synchronized void sessionStarted(String sessionId, long t0WallMs) {
        if (active == null || !active.id.equals(sessionId) || active.status == MeetingStatus.PROCESSING) return;
        if (active.t0WallMs < 0) active.t0WallMs = t0WallMs;
        changeState(MeetingStatus.RECORDING);
    }

    @Override public synchronized void sessionFailed(String sessionId, String code, String message) {
        if (active == null || !active.id.equals(sessionId)) return;
        events.publish("recording.error", Map.of("meetingId", sessionId, "code", code, "message", message));
        if ("capture_control_failed".equals(code)) {
            unavailableCode = code;
            capture.terminate();
            events.publish("capture.unavailable", Map.of("code", code, "message", message));
        }
        if (PERMISSION_MISSING.equals(code)) {
            unavailableCode = code;
            events.publish("capture.unavailable", Map.of("code", code, "message", message));
            capture.terminate();
        }
        finish(MeetingStatus.FAILED, "agent_crash");
    }

    @Override public synchronized void audio(List<AudioFrame> frames) {
        if (active != null) ingest.append(active.id, frames);
    }

    @Override public synchronized void finalSegment(FinalSegment segment) {
        if (active == null) return;
        DurableCaptureIngest.FinalResult result = ingest.recordFinal(active.id, segment);
        if (!result.stored()) return;
        long receivedAtMs = clock.millis();
        recordLatency(segment, receivedAtMs);
        events.publish("stt.final", Map.of("meetingId", active.id, "stream", segment.stream().wireName(),
                "seg", segment.seg(), "speaker", segment.stream().speakerLabel(),
                "startMs", segment.startSample() / SAMPLES_PER_MS, "endMs", segment.endSample() / SAMPLES_PER_MS,
                "text", segment.text(), "receivedAtMs", receivedAtMs));
        for (String seg : result.suppressedSegs()) {
            events.publish("transcript.suppressed", Map.of("meetingId", active.id, "stream", StreamKind.MIC.wireName(), "seg", seg));
        }
    }

    @Override public synchronized void sessionStopped(String sessionId) {
        if (active == null || !active.id.equals(sessionId) || active.status != MeetingStatus.PROCESSING) return;
        flushAcks();
        finish(MeetingStatus.DONE, "stopped", true);
    }

    // ---- internals ----------------------------------------------------------------------------------------

    private static final long SAMPLES_PER_MS = 16;

    @Override public synchronized void importStarted(String jobId, long durationSamples) {
        if (!jobId.equals(importedMeeting)) return;
        if (durationSamples <= 0 || durationSamples > 3L * 60 * 60 * 16000) {
            importFailed(jobId, "invalid_audio_duration", "Audio must contain at most 3 hours");
            capture.cancelImport(jobId);
            return;
        }
        importDurationMs = durationSamples / SAMPLES_PER_MS;
        events.publish("import.progress", Map.of("meetingId", jobId, "state", "processing", "durationMs", importDurationMs));
    }

    @Override public synchronized void importedSegment(String jobId, FinalSegment segment) {
        if (jobId.equals(importedMeeting)) {
            ingest.recordFinal(jobId, segment, true);
            events.publish("import.progress", Map.of("meetingId", jobId, "state", "processing", "endMs", segment.endSample() / SAMPLES_PER_MS));
            return;
        }
        recovery.pendingJobs().stream().filter(job -> job.id().equals(jobId)).findFirst().ifPresent(job ->
                ingest.recordFinal(job.meetingId(), new FinalSegment(segment.stream(),
                        "i-" + job.offsetSamples() + "-" + segment.seg(), segment.startSample() + job.offsetSamples(),
                        segment.endSample() + job.offsetSamples(), segment.text(), segment.model(), segment.avgLogprob()), true));
    }

    @Override public synchronized void importFinished(String jobId, int segments) {
        if (jobId.equals(importedMeeting)) { finishImport(jobId, MeetingStatus.DONE, ""); return; }
        recovery.complete(jobId);
        LOG.log(System.Logger.Level.INFO, "recovery import {0} finished with {1} segments", jobId, segments);
    }

    @Override public synchronized void importFailed(String jobId, String code, String message) {
        if (jobId.equals(importedMeeting)) { finishImport(jobId, MeetingStatus.FAILED, message); return; }
        LOG.log(System.Logger.Level.WARNING, "recovery import {0} failed ({1}); it stays queued", jobId, code);
    }

    private void sendRecoveryJobs() {
        if (capture == null) return;
        for (var job : recovery.pendingJobs()) {
            capture.transcribeFile(job.id(), job.path(), job.stream(), store.language(job.meetingId()));
        }
    }

    /** STT latency: when the core received the final, minus when its audio ended on the wall clock. */
    private void recordLatency(FinalSegment segment, long receivedAtMs) {
        if (active.t0WallMs < 0) return;
        long latency = receivedAtMs - (active.t0WallMs + segment.endSample() / SAMPLES_PER_MS);
        sessionT0.putIfAbsent(active.id, active.t0WallMs);
        sttLatencies.computeIfAbsent(active.id, id -> new ConcurrentHashMap<>())
                .computeIfAbsent(segment.stream(), stream -> new CopyOnWriteArrayList<>()).add(latency);
        LOG.log(System.Logger.Level.INFO, "stt_latency_ms={0} stream={1}", latency, segment.stream().wireName());
    }

    /** Median and 95th percentile of the STT latency per stream, empty for a meeting measured in an earlier run. */
    public Map<String, Map<String, Object>> sttLatencyStats(String meetingId) {
        Map<String, Map<String, Object>> stats = new java.util.LinkedHashMap<>();
        Map<StreamKind, List<Long>> perStream = sttLatencies.getOrDefault(meetingId, Map.of());
        for (StreamKind stream : StreamKind.values()) {
            List<Long> sorted = perStream.getOrDefault(stream, List.of()).stream().sorted().toList();
            if (sorted.isEmpty()) continue;
            stats.put(stream.wireName(), Map.of("count", sorted.size(), "median_ms", median(sorted),
                    "p95_ms", percentile(sorted, 95)));
        }
        return stats;
    }

    /** Wall clock (epoch ms) the agent reported for sample zero, so a client can recompute a latency itself. */
    public Long sessionT0WallMs(String meetingId) {
        return sessionT0.get(meetingId);
    }

    /** The middle value, or the mean of the two middle values for an even count. */
    private static long median(List<Long> sorted) {
        int middle = sorted.size() / 2;
        return sorted.size() % 2 == 1 ? sorted.get(middle) : (sorted.get(middle - 1) + sorted.get(middle)) / 2;
    }

    private static long percentile(List<Long> sorted, int percent) {
        int rank = (int) Math.ceil(percent / 100.0 * sorted.size());
        return sorted.get(Math.max(0, rank - 1));
    }

    @Override public synchronized void level(String sessionId, StreamKind stream, double rms) {
        if (!isActive(sessionId)) return;
        events.publish("level", Map.of("meetingId", sessionId, "stream", stream.wireName(), "rms", rms));
    }

    @Override public synchronized void partialSegment(String sessionId, PartialSegment partial) {
        if (!isActive(sessionId)) return;
        events.publish("stt.partial", Map.of("meetingId", sessionId, "stream", partial.stream().wireName(),
                "seg", partial.seg(), "rev", partial.revision(), "speaker", partial.stream().speakerLabel(),
                "startMs", partial.startSample() / SAMPLES_PER_MS, "text", partial.text()));
    }

    @Override public synchronized void deviceChanged(String sessionId, StreamKind stream, String device, long atSample) {
        if (!isActive(sessionId)) return;
        store.addDeviceChangeMarker(sessionId, atSample / SAMPLES_PER_MS, stream.wireName() + ": " + device);
        events.publish("device.changed", Map.of("meetingId", sessionId, "stream", stream.wireName(), "device", device));
    }

    @Override public synchronized void permissionDenied(String sessionId, String permission, String detection, String settingsUri) {
        events.publish("permission.denied", Map.of("meetingId", active == null ? "" : active.id,
                "permission", permission, "detection", detection, "settings_uri", settingsUri));
    }

    private boolean isActive(String sessionId) {
        return active != null && active.id.equals(sessionId);
    }

    private void sendSessionStart() {
        Meeting meeting = active;
        meeting.sessionStartPending = false;
        boolean resuming = meeting.sessionsStarted > 0;
        if (resuming) {
            store.beginRun(meeting.id, agent.name(), agent.version(), agent.protocol(), clock.millis());
        } else {
            store.describeLatestRun(meeting.id, agent.name(), agent.version(), agent.protocol());
        }
        meeting.sessionsStarted++;
        String spoolDir = spoolRoot.resolve(meeting.id).resolve("run-" + meeting.sessionsStarted).toString();
        ResumeState resume = resuming ? resumeState(meeting) : null;
        meeting.spoolDirs.add(spoolDir);
        capture.start(new CaptureRequest(meeting.id, spoolDir, resume,
                models.speechModel().map(Path::toString).orElse(null), models.vadModel().map(Path::toString).orElse(null),
                meeting.language));
    }

    private ResumeState resumeState(Meeting meeting) {
        Map<StreamKind, Long> acked = new EnumMap<>(StreamKind.class);
        Map<StreamKind, Long> next = new EnumMap<>(StreamKind.class);
        Map<StreamKind, Long> samples = new EnumMap<>(StreamKind.class);
        Map<StreamKind, Long> sttDone = new EnumMap<>(StreamKind.class);
        for (StreamKind stream : StreamKind.values()) {
            // The dead agent cannot receive acks any more, so the durable watermark, not the last ack that
            // reached it, is where its replacement must resume.
            long durable = Math.max(meeting.lastAcked.get(stream), ingest.watermark(meeting.id, stream));
            meeting.lastAcked.put(stream, durable);
            acked.put(stream, durable);
            next.put(stream, durable + 1);
            samples.put(stream, Math.max(ingest.nextSample(meeting.id, stream),
                    (durable + 1) * 1600 + meeting.pausedDurationMs * SAMPLES_PER_MS));
            sttDone.put(stream, store.sttDoneUntil(meeting.id, stream));
        }
        List<String> previous = new ArrayList<>(meeting.spoolDirs);
        return new ResumeState(previous, acked, sttDone, next, samples);
    }

    private void changeState(MeetingStatus status) {
        long timelineMs = status == MeetingStatus.PAUSED || active.status == MeetingStatus.PAUSED
                ? active.pausedAtMs : Math.max(0, clock.millis() - active.t0WallMs);
        changeState(status, timelineMs);
    }

    private void changeState(MeetingStatus status, long timelineMs) {
        active.status = status;
        store.setStatus(active.id, status, clock.millis());
        long now = clock.millis();
        events.publish("recording.state", Map.of("meetingId", active.id, "state", status.dbValue(),
                "elapsedMs", Math.max(0, timelineMs - active.pausedDurationMs), "timelineMs", timelineMs, "atWallMs", now));
    }

    private java.util.function.Consumer<String> onCompleted = id -> {};

    void onCompleted(java.util.function.Consumer<String> callback) { this.onCompleted = callback; }

    private void finish(MeetingStatus terminal, String endReason) { finish(terminal, endReason, false); }

    private void finish(MeetingStatus terminal, String endReason, boolean transcribed) {
        Meeting meeting = active;
        store.endRun(meeting.id, endReason, clock.millis());
        meeting.status = terminal;
        store.setStatus(meeting.id, terminal, clock.millis(), transcribed);
        events.publish("recording.state", Map.of("meetingId", meeting.id, "state", terminal.dbValue()));
        active = null;
        meeting.finished.countDown();
        if (terminal == MeetingStatus.DONE && transcribed) onCompleted.accept(meeting.id);
    }

    private void tick() {
        try {
            synchronized (this) {
                if (importedMeeting != null && clock.millis() - importStartedAt > 30 * 60 * 1000L + 3 * importDurationMs) {
                    String timedOut = importedMeeting;
                    importFailed(timedOut, "timeout", "Audio transcription timed out; import the audio again");
                    agentConnected = false;
                    capture.cancelImport(timedOut);
                }
                if (active == null) return;
                flushAcks();
                long budget = "resume".equals(active.pendingControl) ? RESUME_TIMEOUT_MS : STOP_TIMEOUT_MS;
                if (active.pendingControl != null && clock.millis() - active.controlRequestedAt > budget) {
                    // Killing the process releases the devices; the fresh agent starts no session and clears the code.
                    unavailableCode = CONTROL_TIMEOUT;
                    events.publish("recording.error", Map.of("meetingId", active.id, "code", CONTROL_TIMEOUT,
                            "message", "Capture did not acknowledge the request; capture was restarted"));
                    capture.restart();
                    if (active == null) return;
                    if (active.status == MeetingStatus.PAUSED) finish(MeetingStatus.DONE, "paused");
                    else finish(MeetingStatus.FAILED, "agent_crash");
                    return;
                }
                if (active.status == MeetingStatus.PROCESSING
                        && clock.millis() - active.stopRequestedAt > STOP_TIMEOUT_MS) {
                    LOG.log(System.Logger.Level.WARNING, "agent did not confirm stop in time, closing the meeting");
                    finish(MeetingStatus.DONE, "stopped");
                }
            }
        } catch (RuntimeException e) {
            LOG.log(System.Logger.Level.ERROR, "recording timer failed", e);
        }
    }

    /** Acknowledge what is durable; the resume point is the last ack that actually reached the agent. */
    private void flushAcks() {
        if (active == null || !agentConnected) return;
        for (StreamKind stream : StreamKind.values()) {
            long durable = ingest.watermark(active.id, stream);
            if (durable > active.lastAcked.get(stream)
                    && capture.acknowledge(stream, durable, DurableCaptureIngest.WINDOW_FRAMES)) {
                active.lastAcked.put(stream, durable);
            }
        }
    }
}
