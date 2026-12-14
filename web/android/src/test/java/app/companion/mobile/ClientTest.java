package app.companion.mobile;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class ClientTest {
    // A caller cannot turn a session id into a different HTTP route.
    @Test public void restrictsRoutesAndOrigins() {
        assertFalse(Client.validId("../settings"));
        assertTrue(Client.validId("example-1"));
        assertEquals("https://example.org", Client.origin("https://example.org/"));
        for (String invalid : new String[]{"http://example.org", "https://example.org/?token=test",
                "https://example.org/path", "https://user@example.org", "file:///etc"}) {
            assertThrows(IllegalArgumentException.class, () -> Client.origin(invalid));
        }
    }

    // Only the small public projection crosses Binder, with unread sessions first.
    @Test public void projectsBothBackends() throws Exception {
        JSONArray list = Client.sessions(new JSONArray()
            .put(new JSONObject().put("sessionId", "a").put("cwd", "private"))
            .put(new JSONObject().put("sessionId", "b").put("archived", true))
            .put(new JSONObject().put("sessionId", "c").put("backendType", "codex").put("unread", true)));
        assertEquals(2, list.length());
        assertEquals("codex", list.getJSONObject(0).getString("backend"));
        assertEquals("claude", list.getJSONObject(1).getString("backend"));
        assertFalse(list.toString().contains("private"));
    }
}
