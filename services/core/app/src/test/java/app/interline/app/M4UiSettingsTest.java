package app.interline.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import java.util.Map;
import static app.interline.app.M2Support.*;
import static org.assertj.core.api.Assertions.assertThat;

class M4UiSettingsTest {
    @TempDir Path data;

    @Test void automaticEnhancementPrivacyTracksPreferenceAndDefaultProvider() {
        try (var context = boot(data); var stub = new FakeOpenAi()) {
            int port = port(context);
            assertAutoPrivacy(port, "off", null);
            ok(call(port, "PUT", "/settings/ui", Map.of("auto_enhance", true)), "enable");
            assertAutoPrivacy(port, "on", null);
            String providerId = provider(port, stub, Map.of("is_default", true));
            assertAutoPrivacy(port, "on", "127.0.0.1");
            var entries = call(port, "GET", "/privacy", null).json();
            for (var entry : entries) if (entry.path("id").asText().equals("llm:" + providerId))
                assertThat(entry.path("when").asText()).contains("automatic enhancement");
            ok(call(port, "PUT", "/settings/ui", Map.of("auto_enhance", false)), "disable");
            assertAutoPrivacy(port, "off", "127.0.0.1");
            call(port, "DELETE", "/providers/" + providerId, null);
            assertAutoPrivacy(port, "off", null);
        }
    }

    private static void assertAutoPrivacy(int port, String state, String host) {
        var entries = call(port, "GET", "/privacy", null).json();
        var matches = new java.util.ArrayList<com.fasterxml.jackson.databind.JsonNode>();
        entries.forEach(entry -> { if (entry.path("id").asText().equals("auto_enhance")) matches.add(entry); });
        assertThat(matches).hasSize(1);
        assertThat(matches.getFirst().path("state").asText()).isEqualTo(state);
        assertThat(matches.getFirst().path("destinationHost").asText(null)).isEqualTo(host);
    }

    @Test void recordingPreferencesAreOptInValidatedAndPersistent() throws Exception {
        try (var context = boot(data)) {
            int port = port(context);
            var defaults = call(port, "GET", "/settings/ui", null).json();
            assertThat(defaults.path("auto_enhance").isBoolean()).isTrue();
            assertThat(defaults.path("auto_enhance").asBoolean()).isFalse();
            assertThat(defaults.path("stt_language").asText()).isEqualTo("fr");
            assertThat(call(port, "PUT", "/settings/ui", Map.of("auto_enhance", "true")).status()).isEqualTo(400);
            assertThat(call(port, "PUT", "/settings/ui", Map.of("stt_language", "invalid!")).status()).isEqualTo(400);
            assertThat(call(port, "PUT", "/settings/ui", Map.of("auto_enhance", true, "stt_language", "fr")).status()).isEqualTo(200);
            assertThat(call(port, "GET", "/privacy", null).json().toString()).contains("auto_enhance");
        }
        try (var context = boot(data)) {
            var saved = call(port(context), "GET", "/settings/ui", null).json();
            assertThat(saved.path("auto_enhance").asBoolean()).isTrue();
            assertThat(saved.path("stt_language").asText()).isEqualTo("fr");
        }
    }

    @Test void preferencesAreValidatedIdempotentAndSurviveRestart() throws Exception {
        java.nio.file.Files.createDirectories(data.resolve("audio/storage-test"));
        java.nio.file.Files.write(data.resolve("audio/storage-test/chunk.pcm"), new byte[3]);
        java.nio.file.Files.createDirectories(data.resolve("models"));
        java.nio.file.Files.write(data.resolve("models/storage-test.part"), new byte[5]);
        java.nio.file.Files.write(data.resolve("outside-models"), new byte[11]);
        java.nio.file.Files.createSymbolicLink(data.resolve("models/external"), data.resolve("outside-models"));
        try (var context = boot(data)) {
            int port = port(context);
            assertThat(call(port, "GET", "/settings/ui", null).json().path("onboarding_done").asBoolean()).isFalse();
            for (String invalid : new String[]{"{\"language\":\"de\"}", "{\"onboarding_done\":\"true\"}", "{\"unknown\":true}"})
                assertThat(call(port, "PUT", "/settings/ui", invalid).status()).isEqualTo(400);
            for (int i = 0; i < 2; i++) assertThat(call(port, "PUT", "/settings/ui",
                    Map.of("language", "fr", "onboarding_done", true)).status()).isEqualTo(200);
            var system = ok(call(port, "GET", "/settings/system", null), "local diagnostics").json();
            assertThat(system.path("capabilities").path("capture").path("streams").get(0).asText()).isEqualTo("mic");
            assertThat(system.path("permissions").path("microphone").asText()).isEqualTo("granted");
            assertThat(system.path("free_bytes").asLong()).isPositive();
            assertThat(system.path("audio_bytes").asLong()).isEqualTo(3);
            assertThat(system.path("model_bytes").asLong()).isEqualTo(5);
            assertThat(call(port, "POST", "/settings/permissions/microphone", null).json().path("microphone").asText()).isEqualTo("granted");
            assertThat(call(port, "POST", "/settings/permissions/invented", null).status()).isEqualTo(400);
        }
        try (var context = boot(data)) {
            var saved = call(port(context), "GET", "/settings/ui", null).json();
            assertThat(saved.path("language").asText()).isEqualTo("fr");
            assertThat(saved.path("onboarding_done").asBoolean()).isTrue();
            assertThat(call(port(context), "GET", "/settings/consent", null).json().path("reminder_enabled").asBoolean()).isTrue();
        }
    }
}
