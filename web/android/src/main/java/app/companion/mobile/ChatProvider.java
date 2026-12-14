package app.companion.mobile;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Binder;
import android.os.Bundle;
import android.os.Process;
import org.json.JSONArray;
import org.json.JSONObject;

/** Binder interface for a trusted phone app. No socket listener or JS bridge. */
public final class ChatProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }

    @Override public Bundle call(String method, String id, Bundle extras) {
        // ContentProvider.call does not enforce ordinary read/write permissions.
        int uid = Binder.getCallingUid();
        if (uid != Process.myUid() && (getContext().checkCallingPermission("app.companion.mobile.CHAT")
                != PackageManager.PERMISSION_GRANTED || getContext().getPackageManager()
                .checkSignatures(uid, Process.myUid()) != PackageManager.SIGNATURE_MATCH))
            throw new SecurityException("Untrusted caller");
        Bundle result = new Bundle();
        try {
            Client client = new Client(getContext());
            String json;
            if ("sessions".equals(method)) {
                json = Client.sessions(new JSONArray(client.request("sessions", null))).toString();
            } else if (Client.validId(id) && "read".equals(method)) {
                json = new JSONArray(client.request("sessions/" + id + "/chat", null)).toString();
            } else if (Client.validId(id) && "reply".equals(method) && extras != null
                    && extras.getBoolean("confirmed")) {
                String text = extras.getString("text", "").trim();
                if (text.isEmpty() || text.length() > 2000) throw new IllegalArgumentException();
                JSONObject response = new JSONObject(client.request("sessions/" + id + "/message",
                        new JSONObject().put("content", text)));
                json = new JSONObject().put("delivery", response.getString("delivery")).toString();
            } else throw new IllegalArgumentException();
            result.putString("json", json);
        } catch (Exception e) {
            result.putString("error", e instanceof IllegalArgumentException ? "invalid_request" :
                    e instanceof java.io.IOException && "HTTP 401".equals(e.getMessage()) ? "login" :
                    "login".equals(e.getMessage()) ? "login" : "unavailable");
        }
        return result;
    }

    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { return null; }
    @Override public String getType(Uri u) { return null; }
    @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
