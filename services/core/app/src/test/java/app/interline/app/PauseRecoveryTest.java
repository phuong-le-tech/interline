package app.interline.app;

import app.interline.domain.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import static app.interline.app.AppTestSupport.rows;
import static org.assertj.core.api.Assertions.*;
import static org.awaitility.Awaitility.await;

/** Agent loss or a slow resume while paused keeps the audio captured before the pause and never locks recording out. */
class PauseRecoveryTest {
    @TempDir Path data;

    static class Capture extends ImportLivenessTest.Capture {
        final AtomicInteger terminated = new AtomicInteger();
        final AtomicInteger restarted = new AtomicInteger();
        @Override public void terminate() { terminated.incrementAndGet(); }
        @Override public void restart() { restarted.incrementAndGet(); }
    }

    private RecordingService service(DurableCaptureIngest ingest, ImportLivenessTest.TestClock clock, Capture capture) {
        var test = new ImportLivenessTest();
        test.data = data;
        return test.service(ingest, clock, capture);
    }

    private static String pausedMeeting(RecordingService service) {
        String id = service.start();
        service.sessionStarted(id, 0);
        service.pause();
        service.sessionPaused(id, 1000);
        return id;
    }

    @Test void agentLostWhilePausedFinishesTheMeetingInsteadOfFailingIt() throws Exception {
        try (var ingest = new DurableCaptureIngest(data)) {
            var service = service(ingest, new ImportLivenessTest.TestClock(), new Capture());
            try {
                String id = pausedMeeting(service);
                service.agentLost("killed");
                assertThat(ingest.store().findMeeting(id).orElseThrow().status()).isEqualTo("done");
                assertThat(rows(data, "SELECT end_reason FROM capture_runs WHERE meeting_id=?", id))
                        .containsExactly(Map.of("end_reason", "paused"));
            } finally { service.shutdown(); }
        }
    }

    @Test void resumeTimeoutRestartsTheAgentAndRecordingWorksAgainAfterReconnect() throws Exception {
        try (var ingest = new DurableCaptureIngest(data)) {
            var clock = new ImportLivenessTest.TestClock(); var capture = new Capture();
            var service = service(ingest, clock, capture);
            try {
                String id = pausedMeeting(service);
                service.resume();
                clock.now += 4_000; // slow device rebuild: longer than the stop budget, still within the resume budget
                Thread.sleep(250);
                assertThat(ingest.store().findMeeting(id).orElseThrow().status()).isEqualTo("paused");
                clock.now += 60_000;
                await().atMost(Duration.ofSeconds(3)).untilAsserted(() ->
                        assertThat(ingest.store().findMeeting(id).orElseThrow().status()).isEqualTo("done"));
                assertThat(capture.restarted).hasValue(1);
                assertThat(capture.terminated).hasValue(0);
                service.agentLost("killed");
                service.agentConnected(new AgentInfo("test", "1", 1));
                String next = service.start();
                assertThat(next).isNotEqualTo(id);
            } finally { service.shutdown(); }
        }
    }
}
