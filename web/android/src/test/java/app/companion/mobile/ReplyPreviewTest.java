package app.companion.mobile;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class ReplyPreviewTest {
    private static JSONObject item(String role, String text) throws Exception {
        return new JSONObject().put("role", role).put("text", text);
    }

    // The compact alert keeps complete words. Expanding it can reveal the rest.
    @Test public void fitsFifteenWords() {
        String sentence = "Uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici";
        assertEquals(sentence, ReplyPreview.compact(sentence));
        assertEquals(sentence + "…", ReplyPreview.compact(sentence + " sedici diciassette"));
        assertEquals("Tutto pronto 👍🏽", ReplyPreview.compact("Tutto pronto 👍🏽"));
    }

    // A second request on older servers may race with a new user turn.
    @Test public void doesNotReadEarlierOrUserText() throws Exception {
        JSONArray chat = new JSONArray().put(item("assistant", "Prima risposta"));
        assertEquals("Prima", ReplyPreview.fromLegacy("Prima", chat.put(item("user", "Prima richiesta"))));
        assertEquals("Prima", ReplyPreview.fromLegacy("Prima", chat.put(item("assistant", "Diversa risposta"))));
        assertEquals("Prima", ReplyPreview.fromLegacy("Prima", new JSONArray()));
    }

    // The lock screen should not carry a Markdown target, code or the next paragraph.
    @Test public void usesOnlyFirstParagraph() throws Exception {
        JSONArray chat = new JSONArray().put(item("assistant",
                "## **Stato**\nLeggi [qui](https://example.org).\n\nAltre informazioni"));
        assertEquals("Stato Leggi qui.", ReplyPreview.fromLegacy("Stato", chat));
        assertEquals("", ReplyPreview.fromLegacy("```js", chat.put(item("assistant", "```js\nexample\n```"))));
        assertEquals("Stato", ReplyPreview.fromLegacy("Stato", chat.put(item("assistant", "Stato\n```\ncode"))));
    }

    // A long unbroken token should not cut a surrogate pair in half.
    @Test public void limitsLegacyText() throws Exception {
        String text = "a".repeat(499);
        JSONArray chat = new JSONArray().put(item("assistant", text + "🚀 end"));
        assertEquals(text + "…", ReplyPreview.fromLegacy("aaaaa", chat));
    }
}
