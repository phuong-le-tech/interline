package app.interline.agent;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.networknt.schema.*;
import org.junit.jupiter.api.Test;
import java.nio.file.*;
import static org.assertj.core.api.Assertions.*;

class ImportProtocolTest {
    @Test void durationAnnouncementRoundTripsAndRejectsInvalidDurations() throws Exception {
        var root = Path.of(System.getProperty("repo.root"));
        var json = new ObjectMapper();
        var schema = JsonSchemaFactory.getInstance(SpecVersion.VersionFlag.V202012)
                .getSchema(json.readTree(root.resolve("protocol/agent/v1/schema.json").toFile()));
        ObjectNode message = (ObjectNode) json.readTree(Files.readString(root.resolve("protocol/agent/v1/golden/import/import.ndjson")));
        assertThat(schema.validate(message)).isEmpty();
        var codec = new FrameCodec();
        var decoded = codec.decodeControl(json.writeValueAsBytes(message));
        assertThat(codec.decodeControl(codec.encodeControl(decoded)).body().path("duration_samples").asLong())
                .isEqualTo(115200000);
        for (long invalid : new long[]{0, -1, 172800001}) {
            ((ObjectNode) message.path("body")).put("duration_samples", invalid);
            assertThat(schema.validate(message)).isNotEmpty();
        }
    }
}
