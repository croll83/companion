package app.companion.mobile;

import android.app.Application;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;
import org.json.JSONObject;

public final class CompanionApp extends Application {
    @Override public void onCreate() {
        super.onCreate();
        // Firebase components can start before credential storage is unlocked.
        if (!getSystemService(android.os.UserManager.class).isUserUnlocked()) return;
        String config = getSharedPreferences(Client.PREFS, 0).getString("firebase", "");
        if (!config.isEmpty()) {
            try { configure(new JSONObject(config)); }
            catch (Exception ignored) { /* Reload from the trusted server on next login. */ }
        }
    }

    synchronized void configure(JSONObject config) throws Exception {
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseOptions options = new FirebaseOptions.Builder()
                    .setApplicationId(config.getString("app")).setProjectId(config.getString("project"))
                    .setGcmSenderId(config.getString("sender")).setApiKey(config.getString("key")).build();
            FirebaseApp.initializeApp(this, options);
        }
    }
}
