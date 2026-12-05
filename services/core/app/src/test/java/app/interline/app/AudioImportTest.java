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
        try (var probe = new PipelineAgentProbe(data);
             var context = boot(data, PipelineAgentProbe.launcher(data, false), AppTestSupport.agentArgs(wav, null))) {
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(15)).until(() ->
                    probe.observations().stream().anyMatch(event -> event.path("type").asText().equals("heartbeat")));
            var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create(
                    "http://127.0.0.1:" + port(context) + "/api/v1/meetings/import?filename=meeting.wav"))
                    .header("Authorization", "Bearer " + TOKEN)
                    .header("Content-Type", "application/octet-stream").expectContinue(true).POST(java.net.http.HttpRequest.BodyPublishers.ofFile(wav)).build();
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
            assertThat(count(data, "SELECT count(*) FROM transcript_segments")).isPositive();
            assertThat(count(data, "SELECT count(*) FROM capture_runs WHERE ended_at IS NULL")).isZero();
            var corrupt = java.net.http.HttpRequest.newBuilder(java.net.URI.create(
                    "http://127.0.0.1:" + port(context) + "/api/v1/meetings/import?filename=corrupt.wav"))
                    .header("Authorization", "Bearer " + TOKEN).header("Content-Type", "application/octet-stream")
                    .POST(java.net.http.HttpRequest.BodyPublishers.ofString("invalid audio")).build();
            var failed = HTTP.send(corrupt, java.net.http.HttpResponse.BodyHandlers.ofString());
            assertThat(failed.statusCode()).isEqualTo(202);
            String failedId = JSON.readTree(failed.body()).path("id").asText();
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(10)).untilAsserted(() ->
                    assertThat(rows(data, "SELECT status FROM meetings WHERE id=?", failedId)).singleElement()
                            .extracting(row -> row.get("status")).isEqualTo("failed"));
        }
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings = {"notes.txt", "../meeting.wav", "folder/meeting.mp3", "folder\\meeting.m4a"})
    void rejectsUnsupportedUploadWithoutCreatingMeeting(String filename) throws Exception {
        try (var context = boot(data, ROOT.resolve("services/core/mock-agent/bin/mock-agent"),
                AppTestSupport.agentArgs(fixture(data), null))) {
            var response = exchange(port(context), "POST", "/meetings/import?filename=" + java.net.URLEncoder.encode(filename, java.nio.charset.StandardCharsets.UTF_8), "invalid");
            assertThat(response.statusCode()).isEqualTo(400);
            assertThat(count(data, "SELECT count(*) FROM meetings")).isZero();
        }
    }
}
