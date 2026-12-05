package app.interline.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import static app.interline.app.AppTestSupport.*;
import static app.interline.app.LiveTestSupport.*;
import static org.assertj.core.api.Assertions.*;

class AudioImportTest {
    @TempDir Path data;
    @Test void importsOwnedCopyAndCompletesTranscription() throws Exception {
        Path wav = fixture(data);
        try (var context = boot(data, ROOT.resolve("services/core/mock-agent/bin/mock-agent"),
                AppTestSupport.agentArgs(wav, null))) {
            var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create(
                    "http://127.0.0.1:" + port(context) + "/api/v1/meetings/import?filename=meeting.wav"))
                    .header("Authorization", "Bearer " + TOKEN)
                    .POST(java.net.http.HttpRequest.BodyPublishers.ofFile(wav)).build();
            java.net.http.HttpResponse<String> response = null;
            for (int attempt = 0; attempt < 30; attempt++) {
                response = HTTP.send(request, java.net.http.HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() != 503) break;
                Thread.sleep(100);
            }
            assertThat(response.statusCode()).as(response.body()).isEqualTo(202);
            String id = JSON.readTree(response.body()).path("id").asText();
            assertThat(java.nio.file.Files.readAllBytes(data.resolve("audio").resolve(id).resolve("source.wav")))
                    .isEqualTo(java.nio.file.Files.readAllBytes(wav));
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(20)).untilAsserted(() ->
                    assertThat(rows(data, "SELECT status FROM meetings WHERE id=?", id)).singleElement()
                            .extracting(row -> row.get("status")).isEqualTo("done"));
            assertThat(count(data, "SELECT count(*) FROM segments")).isPositive();
        }
    }

    @Test void rejectsUnsupportedUploadWithoutCreatingMeeting() throws Exception {
        try (var context = boot(data, ROOT.resolve("services/core/mock-agent/bin/mock-agent"),
                AppTestSupport.agentArgs(fixture(data), null))) {
            var response = exchange(port(context), "POST", "/meetings/import?filename=notes.txt", "invalid");
            assertThat(response.statusCode()).isEqualTo(400);
            assertThat(count(data, "SELECT count(*) FROM meetings")).isZero();
        }
    }
}
