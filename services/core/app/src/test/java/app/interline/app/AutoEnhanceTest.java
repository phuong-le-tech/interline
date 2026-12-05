package app.interline.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import static app.interline.app.M2Support.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

class AutoEnhanceTest {
    @TempDir Path data;
    @Test void onlyExplicitOptInEnhancesAfterConfirmedCompletion() throws Exception {
        try (var stub = new FakeOpenAi(); var context = boot(data)) {
            int port = port(context);
            provider(port, stub, Map.of("is_default", true));
            var recording = context.getBean(RecordingService.class);
            for (boolean enabled : new boolean[]{false, true}) {
                call(port, "PUT", "/settings/ui", Map.of("auto_enhance", enabled));
                String id = ok(call(port, "POST", "/recording/start", Map.of("language", "en")), "start").json().path("meetingId").asText();
                await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(rows(data,
                        "SELECT status FROM meetings WHERE id = ?", id).getFirst().get("status")).isEqualTo("recording"));
                assertThat(stub.requests).isEmpty();
                stub.reply("{\"blocks\":[],\"other_points\":[],\"action_items\":[],\"title_suggestion\":null}");
                call(port, "POST", "/recording/stop", null);
                await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(rows(data,
                        "SELECT status FROM meetings WHERE id = ?", id).getFirst().get("status")).isEqualTo("done"));
                if (enabled) {
                    await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(stub.requests).hasSize(1));
                    await().atMost(Duration.ofSeconds(10)).untilAsserted(() -> assertThat(call(port, "GET", "/meetings/" + id + "/ai-runs", null).json().get(0).path("status").asText()).isEqualTo("ok"));
                    recording.sessionStopped(id);
                    assertThat(stub.requests).hasSize(1);
                } else {
                    await().during(Duration.ofMillis(300)).atMost(Duration.ofSeconds(2)).untilAsserted(() -> assertThat(stub.requests).isEmpty());
                }
            }
        }
    }
}
