package app.interline.app;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import static app.interline.app.AppTestSupport.*;
import static app.interline.app.LiveTestSupport.*;
import static org.assertj.core.api.Assertions.*;

class AudioImportTest {
    @TempDir Path data;
    @Test void rejectsUnsupportedUploadWithoutCreatingMeeting() throws Exception {
        try (var context = boot(data, ROOT.resolve("services/core/mock-agent/bin/mock-agent"),
                AppTestSupport.agentArgs(fixture(data), null))) {
            var response = exchange(port(context), "POST", "/meetings/import?filename=notes.txt", "invalid");
            assertThat(response.statusCode()).isEqualTo(400);
            assertThat(count(data, "SELECT count(*) FROM meetings")).isZero();
        }
    }
}
