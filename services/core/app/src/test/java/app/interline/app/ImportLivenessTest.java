package app.interline.app;

import app.interline.domain.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.io.*;
import java.nio.file.Path;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.awaitility.Awaitility.await;

class ImportLivenessTest {
    @TempDir Path data;
    static class TestClock extends Clock {
        volatile long now = 1000;
        public ZoneId getZone() { return ZoneOffset.UTC; }
        public Clock withZone(ZoneId zone) { return this; }
        public Instant instant() { return Instant.ofEpochMilli(now); }
    }
    static class Capture implements AudioCapture {
        volatile String cancelled;
        public void start(CaptureRequest request) { }
        public void stop(String id) { }
        public void pause(String id) { }
        public void resume(String id) { }
        public boolean acknowledge(StreamKind stream, long seq, int window) { return true; }
        public void transcribeFile(String id, String path, StreamKind stream, String language) { }
        public void cancelImport(String id) { cancelled = id; }
        public void terminate() { }
    }
    RecordingService service(DurableCaptureIngest ingest, TestClock clock, Capture capture) {
        var props = new InterlineProperties("token", data, data, "agent", List.of(), List.of(), Duration.ofSeconds(2),
                null, new InterlineProperties.Echo(null), new InterlineProperties.Stt("fr"), new InterlineProperties.Models(null));
        var models = new SpeechModels() {
            public Optional<Path> speechModel() { return Optional.empty(); }
            public Optional<Path> vadModel() { return Optional.empty(); }
        };
        var service = new RecordingService(ingest, new EventBus(), clock, data, new OrphanRecovery(ingest, data), models, props);
        service.bind(capture); service.agentConnected(new AgentInfo("test", "1", 1));
        return service;
    }
    @Test void slowUploadDoesNotBlockRecordingAndLosesTheSlotToIt() throws Exception {
        try (var ingest = new DurableCaptureIngest(data)) {
            var service = service(ingest, new TestClock(), new Capture());
            var reading = new CountDownLatch(1); var release = new CountDownLatch(1);
            InputStream slow = new ByteArrayInputStream(new byte[]{1}) {
                @Override public synchronized int read(byte[] b, int off, int len) {
                    reading.countDown();
                    try { release.await(); } catch (InterruptedException e) { throw new RuntimeException(e); }
                    return super.read(b, off, len);
                }
            };
            var upload = CompletableFuture.runAsync(() -> {
                assertThatThrownBy(() -> service.importAudio("slow.wav", slow))
                        .isInstanceOf(RecordingService.RecordingException.class);
            });
            try {
                assertThat(reading.await(2, TimeUnit.SECONDS)).isTrue();
                var recording = CompletableFuture.supplyAsync(service::start);
                assertThat(recording.get(2, TimeUnit.SECONDS)).isNotBlank();
            } finally { release.countDown(); upload.get(5, TimeUnit.SECONDS); service.shutdown(); }
            try (var files = java.nio.file.Files.walk(data.resolve("audio"))) {
                assertThat(files.filter(p -> p.getFileName().toString().startsWith("source.")).count()).isZero();
            }
        }
    }
    @Test void timeoutScalesWithAnnouncedAudioDuration() throws Exception {
        try (var ingest = new DurableCaptureIngest(data)) {
            var clock = new TestClock(); var capture = new Capture();
            var service = service(ingest, clock, capture);
            try {
                String id = service.importAudio("long.mp3", new ByteArrayInputStream(new byte[]{1}));
                service.importStarted(id, 2L * 60 * 60 * 16000);
                clock.now += 31 * 60 * 1000;
                Thread.sleep(250);
                assertThat(capture.cancelled).isNull();
                assertThat(ingest.store().findMeeting(id).orElseThrow().status()).isEqualTo("processing");
                clock.now += 7 * 60 * 60 * 1000;
                await().atMost(Duration.ofSeconds(3)).untilAsserted(() -> assertThat(capture.cancelled).isEqualTo(id));
            } finally { service.shutdown(); }
        }
    }
    @Test void timeoutCancelsWorkAndDiscardsLateSegments() throws Exception {
        try (var ingest = new DurableCaptureIngest(data)) {
            var clock = new TestClock(); var capture = new Capture();
            var service = service(ingest, clock, capture);
            try {
                String id = service.importAudio("test.wav", new ByteArrayInputStream(new byte[]{1}));
                clock.now += 31 * 60 * 1000;
                await().atMost(Duration.ofSeconds(3)).untilAsserted(() -> assertThat(capture.cancelled).isEqualTo(id));
                service.importedSegment(id, new FinalSegment(StreamKind.SYSTEM, "late", 0, 16000, "late", "test", 0.0));
                service.importFinished(id, 1);
                assertThat(ingest.store().findMeeting(id).orElseThrow().status()).isEqualTo("failed");
                assertThat(ingest.store().transcript(id)).isEmpty();
            } finally { service.shutdown(); }
        }
    }
}
