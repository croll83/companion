package app.companion.mobile;

import org.json.JSONArray;
import org.json.JSONObject;
import java.text.BreakIterator;

final class ReplyPreview {
    private ReplyPreview() {}

    static String compact(String text) {
        String[] parts = text.trim().split("\\s+", 16);
        if (parts.length <= 15) return text;
        return String.join(" ", java.util.Arrays.copyOf(parts, 15)) + "…";
    }

    static String fromLegacy(String prefix, JSONArray recent) {
        JSONObject last = recent.optJSONObject(recent.length() - 1);
        if (last == null || !"assistant".equals(last.optString("role"))) return prefix;
        String raw = last.optString("text").trim();
        String normalized = raw.replaceFirst("^(?:#{1,6}\\s+|\\*\\*|__|>\\s+|[-*]\\s+)+", "")
                .replaceAll("\\s+", " ");
        if (!normalized.startsWith(prefix)) return prefix;
        String paragraph = raw.split("\\r?\\n(?:\\s*\\r?\\n|\\s*(?:```|~~~))", 2)[0];
        if (paragraph.startsWith("```") || paragraph.startsWith("~~~")) return "";
        String clean = paragraph.replaceFirst("^(?:#{1,6}\\s+|>\\s+|[-*]\\s+)+", "")
                .replaceAll("!?\\[([^\\]]*)]\\([^)]*\\)", "$1")
                .replaceAll("(\\*\\*|__|`)(.+?)\\1", "$2").replaceAll("\\s+", " ").trim();
        if (clean.length() <= 500) return clean;
        BreakIterator chars = BreakIterator.getCharacterInstance();
        chars.setText(clean);
        return clean.substring(0, chars.preceding(501)).trim() + "…";
    }
}
