package app.interline.persistence;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;
import java.sql.DriverManager;
import static app.interline.persistence.SqlSupport.*;
import static org.assertj.core.api.Assertions.*;

class MigrationV9Test {
    @TempDir Path data;

    @Test void upgradePreservesChildrenAndAddsPausedWithoutChangingMarkerConstraints() throws Exception {
        String url = "jdbc:sqlite:" + data.resolve("upgrade.db");
        var config = Flyway.configure().dataSource(url, null, null).locations("classpath:db/migration",
                "classpath:db/migration-m1", "classpath:db/migration-m2", "classpath:db/migration-m3", "classpath:db/migration-m4");
        config.target("7").load().migrate();
        try (var c = DriverManager.getConnection(url)) {
            meeting(c, "old");
            segment(c, 1, "old", "Original transcript");
            block(c, "b1", "old", "Original notes");
            execute(c, "INSERT INTO timeline_markers(meeting_id,at_ms,kind) VALUES ('old',100,'pause')");
        }
        config.target("9").load().migrate();
        assertThat(config.target("9").load().migrate().migrationsExecuted).isZero();
        try (var c = DriverManager.getConnection(url)) {
            execute(c, "PRAGMA foreign_keys=ON");
            execute(c, "UPDATE meetings SET status='paused' WHERE id='old'");
            execute(c, "INSERT INTO timeline_markers(meeting_id,at_ms,kind) VALUES ('old',1100,'resume')");
            assertThat(strings(c, "SELECT text FROM transcript_segments")).containsExactly("Original transcript");
            assertThat(strings(c, "SELECT plain_text FROM note_blocks")).containsExactly("Original notes");
            assertThat(strings(c, "SELECT kind FROM timeline_markers ORDER BY id")).containsExactly("pause", "resume");
            assertThat(strings(c, "PRAGMA foreign_key_check")).isEmpty();
            execute(c, "DELETE FROM meetings WHERE id='old'");
            assertThat(strings(c, "SELECT text FROM transcript_segments")).isEmpty();
            assertThat(strings(c, "SELECT plain_text FROM note_blocks")).isEmpty();
        }
    }
}
