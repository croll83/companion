package app.companion.mobile;

import android.content.Context;
import android.webkit.CookieManager;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;

final class Client {
    static final String PREFS = "companion";
    static final String SERVER = "origin";
    final String origin;
    final String cookie;

    static String origin(String input) {
        URI uri = URI.create(input.trim());
        String host = uri.getHost();
        if (host == null || uri.getRawUserInfo() != null || uri.getQuery() != null
                || uri.getFragment() != null || !uri.getPath().matches("/?")
                || uri.getPort() > 65535 || uri.getPort() == 0) throw new IllegalArgumentException();
        // Cleartext is for a private VPN or a local development tunnel only.
        if (!"https".equals(uri.getScheme()) && !("http".equals(uri.getScheme())
                && (host.equals("localhost") || host.matches("100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\\.[0-9]+\\.[0-9]+"))))
            throw new IllegalArgumentException();
        return uri.getScheme() + "://" + uri.getRawAuthority();
    }

    Client(Context context) throws IOException {
        origin = context.getSharedPreferences(PREFS, 0).getString(SERVER, "");
        if (origin.isEmpty()) throw new IOException("setup");
        String cookies = CookieManager.getInstance().getCookie(origin);
        if (cookies != null) {
            for (String part : cookies.split(";")) {
                if (part.trim().startsWith("companion_auth=")) {
                    cookie = part.trim();
                    return;
                }
            }
        }
        throw new IOException("login");
    }

    String request(String path, JSONObject body) throws IOException {
        return request(path, body, 5000, 10000);
    }

    JSONObject notification(String id) throws Exception {
        String path = "sessions/" + id;
        JSONObject data = new JSONObject(request(path + "/notification?format=paragraph", null, 1500, 1500));
        String preview = data.optString("preview");
        // Older servers only expose a short prefix. Never substitute another turn or a user prompt.
        if (!data.has("format") && !preview.trim().isEmpty()) {
            try {
                JSONArray recent = new JSONArray(request(path + "/chat", null, 1500, 1500));
                data.put("preview", ReplyPreview.fromLegacy(preview, recent));
            } catch (Exception ignored) { /* Keep the original notification when offline. */ }
        }
        return data;
    }

    private String request(String path, JSONObject body, int connectMs, int readMs) throws IOException {
        HttpURLConnection conn = (HttpURLConnection) URI.create(origin + "/api/" + path).toURL().openConnection();
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(connectMs);
            conn.setReadTimeout(readMs);
            conn.setRequestProperty("Cookie", cookie);
            conn.setUseCaches(false);
            if (body != null) {
                byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
                conn.setDoOutput(true);
                conn.setFixedLengthStreamingMode(bytes.length);
                conn.setRequestProperty("Content-Type", "application/json");
                try (var out = conn.getOutputStream()) { out.write(bytes); }
            }
            int code = conn.getResponseCode();
            if (code != 200) throw new IOException("HTTP " + code);
            try (InputStream in = conn.getInputStream(); var out = new java.io.ByteArrayOutputStream()) {
                byte[] chunk = new byte[8192];
                int n;
                while ((n = in.read(chunk)) != -1) {
                    if (out.size() + n > 8388608) throw new IOException("response too large");
                    out.write(chunk, 0, n);
                }
                return out.toString("UTF-8");
            }
        } finally { conn.disconnect(); }
    }

    static boolean validId(String id) {
        return id != null && id.matches("[a-zA-Z0-9_-]{1,100}");
    }

    static JSONArray sessions(JSONArray all) throws Exception {
        return sessions(all, false);
    }

    // The local glasses menu needs every domain. Keep the Binder projection bounded.
    static JSONArray sessions(JSONArray all, boolean display) throws Exception {
        var entries = new ArrayList<JSONObject>();
        for (int i = 0; i < all.length(); i++) {
            JSONObject s = all.getJSONObject(i);
            String id = s.optString("sessionId");
            if (s.optBoolean("archived") || !validId(id)) continue;
            String name = s.optString("name", "").trim();
            if (name.isEmpty()) name = id;
            JSONObject entry = new JSONObject().put("id", id).put("name", name.substring(0, Math.min(120, name.length())))
                    .put("backend", s.optString("backendType", "claude"))
                    .put("busy", s.optBoolean("busy")).put("unread", s.optBoolean("unread"))
                    .put("createdAt", s.optLong("createdAt"));
            if (display && !s.isNull("domain")) entry.put("domain", s.optString("domain"));
            entries.add(entry);
        }
        entries.sort(Comparator.comparing((JSONObject s) -> s.optBoolean("unread"))
                .thenComparingLong(s -> s.optLong("createdAt")).reversed());
        return display ? new JSONArray(entries) : new JSONArray(entries.subList(0, Math.min(100, entries.size())));
    }
}
