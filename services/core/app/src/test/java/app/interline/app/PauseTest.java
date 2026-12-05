package app.interline.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import java.util.List;
import static app.interline.app.AppTestSupport.*;
import static app.interline.app.LiveTestSupport.*;
import static org.assertj.core.api.Assertions.*;

class PauseTest {
    @TempDir Path data;

    private static void eventually(int seconds, org.awaitility.core.ThrowingRunnable assertion) {
        org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(seconds)).untilAsserted(assertion);
    }

    @Test void pauseIsAcknowledgedPersistedAndCanResumeOrStop() throws Exception {
        Path wav = fixture(data, STANDUP);
        try (var context = boot(data, ROOT.resolve("services/core/mock-agent/bin/mock-agent"),
                List.of("--speed=1", "--wav=" + wav, "--script=" + ROOT.resolve("fixtures/audio/" + STANDUP)));
             var events = new Events(port(context))) {
            int port = port(context);
            assertThat(exchange(port, "POST", "/recording/pause", null).statusCode()).isEqualTo(409);
            String id = post(port, "/recording/start", null).path("meetingId").asText();
            events.state(id, "recording");
            assertThat(exchange(port, "POST", "/recording/resume", null).statusCode()).isEqualTo(409);
            post(port, "/recording/pause", null);
            events.state(id, "paused");
            assertThat(rows(data, "SELECT status FROM meetings WHERE id=?", id)).containsExactly(java.util.Map.of("status", "paused"));
            assertThat(rows(data, "SELECT kind FROM timeline_markers WHERE meeting_id=?", id)).containsExactly(java.util.Map.of("kind", "pause"));
            assertThat(exchange(port, "POST", "/recording/start", null).statusCode()).isEqualTo(409);
            assertThat(exchange(port, "DELETE", "/meetings/" + id, null).statusCode()).isEqualTo(409);
            assertThat(exchange(port, "POST", "/recording/pause", null).statusCode()).isEqualTo(409);
            post(port, "/recording/resume", null);
            eventually(5, () -> assertThat(rows(data, "SELECT kind FROM timeline_markers WHERE meeting_id=? ORDER BY id", id))
                    .containsExactly(java.util.Map.of("kind", "pause"), java.util.Map.of("kind", "resume")));
            post(port, "/recording/pause", null);
            eventually(5, () -> assertThat(rows(data, "SELECT status FROM meetings WHERE id=?", id)).containsExactly(java.util.Map.of("status", "paused")));
            eventually(5, () -> assertThat(events.states(id).stream().filter("paused"::equals).count()).isEqualTo(2));
            long pausedElapsed = of(events, "recording.state").getLast().data().path("elapsedMs").asLong();
            Thread.sleep(300);
            post(port, "/recording/stop", null);
            events.state(id, "done");
            assertThat(of(events, "recording.state").stream().filter(event -> event.data().path("state").asText().equals("processing"))
                    .findFirst().orElseThrow().data().path("elapsedMs").asLong()).isEqualTo(pausedElapsed);
        }
    }
}
