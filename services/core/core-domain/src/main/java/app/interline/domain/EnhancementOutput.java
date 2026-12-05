package app.interline.domain;

import java.util.List;

/**
 * The strict JSON an enhancement run must produce (docs/ARCHITECTURE.md section 10). Sources are transcript segment ids.
 * {@code summary} is optional (prompt enhance/v2): null when the model gave none or validation dropped it.
 */
public record EnhancementOutput(List<BlockAdditions> blocks, List<OtherPoint> otherPoints,
                                List<ActionItem> actionItems, String titleSuggestion, Summary summary) {
    public EnhancementOutput(List<BlockAdditions> blocks, List<OtherPoint> otherPoints, List<ActionItem> actionItems,
                             String titleSuggestion) {
        this(blocks, otherPoints, actionItems, titleSuggestion, null);
    }

    public record Addition(String text, List<Long> sources) { }

    public record BlockAdditions(String userBlockId, List<Addition> additions) { }

    public record OtherPoint(String text, List<Long> sources) { }

    public record ActionItem(String text, String owner, String due, List<Long> sources) { }

    /** A short, cited summary of the meeting, shown above the notes. Never replaces or restates a user line. */
    public record Summary(String text, List<Long> sources) { }
}
