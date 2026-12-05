package app.interline.app;

import app.interline.domain.MeetingStatus;
import app.interline.persistence.LifecycleStore;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.*;
import static org.assertj.core.api.Assertions.*;

class ImportRecoveryTest {
    @TempDir Path data;
    @Test void interruptedImportBecomesFailedAndItsAudioCanBeDeletedOrPurged() throws Exception {
        try (var ingest = new DurableCaptureIngest(data)) {
            for (String id : new String[]{"trash", "retention"}) {
                ingest.openMeeting(id);
                ingest.store().setStatus(id, MeetingStatus.PROCESSING, 0);
                Path file = data.resolve("audio/" + id + "/source.wav");
                Files.createDirectories(file.getParent()); Files.writeString(file, "audio");
            }
            var lifecycle = new LifecycleStore(ingest.database(), data);
            assertThat(lifecycle.trash("trash", 0)).isFalse();
            Path uncommitted = data.resolve("audio/uncommitted/source.mp3");
            Files.createDirectories(uncommitted.getParent()); Files.writeString(uncommitted, "partial upload");
            new OrphanRecovery(ingest, data).run();
            assertThat(Files.exists(uncommitted.getParent())).isFalse();
            assertThat(ingest.store().findMeeting("trash").orElseThrow().status()).isEqualTo("failed");
            assertThat(lifecycle.trash("trash", 0)).isTrue();
            assertThat(lifecycle.hardDelete("trash")).isTrue();
            assertThat(Files.exists(data.resolve("audio/trash"))).isFalse();
            lifecycle.purgeAudio(System.currentTimeMillis() + 31L * 86400000);
            assertThat(Files.exists(data.resolve("audio/retention"))).isFalse();
        }
    }
}
