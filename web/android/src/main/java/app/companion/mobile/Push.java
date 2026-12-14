package app.companion.mobile;

import android.Manifest;
import android.app.*;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import com.google.firebase.messaging.FirebaseMessaging;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import org.json.JSONObject;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

public final class Push extends FirebaseMessagingService {
    private static final ExecutorService worker = Executors.newSingleThreadExecutor();
    private static final String CHANNEL = "answers";

    static volatile String status = "Notifiche da verificare";

    static void enable(Activity activity) {
        if (activity.isFinishing() || activity.isDestroyed()) return;
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            status = "Notifiche disattivate";
            var prefs = activity.getSharedPreferences(Client.PREFS, 0);
            if (!prefs.getBoolean("asked", false)) {
                prefs.edit().putBoolean("asked", true).apply();
                activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 2);
            }
            return;
        }
        CompanionApp app = (CompanionApp) activity.getApplication();
        worker.execute(() -> {
            try {
                Client client = new Client(app);
                JSONObject config = new JSONObject(client.request("android/config", null));
                var prefs = app.getSharedPreferences(Client.PREFS, 0);
                if (!client.origin.equals(prefs.getString(Client.SERVER, ""))) return;
                status = "Registrazione notifiche";
                app.configure(config);
                prefs.edit().putString("firebase", config.toString()).apply();
                FirebaseMessaging.getInstance().getToken().addOnSuccessListener(worker,
                        token -> register(client, token)).addOnFailureListener(e -> status = "Firebase non disponibile");
            } catch (Exception ignored) { status = "Push non configurato o server offline"; }
        });
    }

    private static void register(Client client, String token) {
        try { client.request("android/device", new JSONObject().put("token", token)); status = "Notifiche attive"; }
        catch (Exception ignored) { status = "Registrazione non riuscita"; }
    }

    @Override public void onNewToken(String token) {
        try { register(new Client(this), token); }
        catch (Exception ignored) { /* Await login. */ }
    }

    @Override public void onMessageReceived(RemoteMessage message) {
        if ("open".equals(message.getData().get("display"))) {
            var prefs = getSharedPreferences(Client.PREFS, 0);
            long age = System.currentTimeMillis() - message.getSentTime();
            if (!prefs.getBoolean("glasses", false) || !prefs.getBoolean("allowLauncher", false)
                    || age < -15000 || age > 20000 || DisplayService.Companion.getRunning()) return;
            try {
                if (message.getPriority() == RemoteMessage.PRIORITY_HIGH) {
                    startForegroundService(new Intent(this, DisplayService.class));
                    return;
                }
            } catch (IllegalStateException | SecurityException ignored) { /* Android requires a tap. */ }
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) return;
            NotificationManager manager = getSystemService(NotificationManager.class);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Risposte", NotificationManager.IMPORTANCE_HIGH));
            PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, DisplayActivity.class)
                    .setAction("open").putExtra("show", ""), PendingIntent.FLAG_IMMUTABLE);
            manager.notify(22, new Notification.Builder(this, CHANNEL).setSmallIcon(R.drawable.notification)
                    .setContentTitle("Companion").setContentText("Tocca per aprire il Display")
                    .setContentIntent(open).setAutoCancel(true).setTimeoutAfter(20000).build());
            return;
        }
        String id = message.getData().get("session");
        if (!Client.validId(id)) return;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Risposte", NotificationManager.IMPORTANCE_HIGH));
        String title = "Companion";
        String text = "Nuova risposta in una sessione";
        // Firebase runs this callback on a worker. Keep the generic alert if offline.
        try {
            JSONObject data = new Client(this).notification(id);
            if (!data.optString("title").isEmpty()) title = data.getString("title");
            if (!data.optString("preview").isEmpty()) text = data.getString("preview");
        } catch (Exception ignored) { /* Network, login or older server. */ }
        manager.notify(id, 1, replyNotification(this, id, title, text));
    }

    static Notification replyNotification(android.content.Context context, String id, String title, String text) {
        Intent open = new Intent(context, MainActivity.class).setAction("session." + id)
                .putExtra("session", id).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = new Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.notification).setContentTitle(title)
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setContentText(ReplyPreview.compact(text))
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setAutoCancel(true).setContentIntent(tap);
        var prefs = context.getSharedPreferences(Client.PREFS, 0);
        if (prefs.getBoolean("glasses", false) && Glasses.INSTANCE.hasBluetooth(context)) {
            // A companion device can invoke the action without opening an activity on the phone.
            Intent show = new Intent(context, DisplayService.class)
                    .setAction("display." + id).putExtra("show", id);
            PendingIntent glasses = PendingIntent.getForegroundService(context, 0, show, PendingIntent.FLAG_IMMUTABLE);
            builder.addAction(new Notification.Action.Builder(null, "Occhiali", glasses).build());
            builder.extend(new Notification.WearableExtender().setContentAction(0));
            if (prefs.getBoolean("tapGlasses", false)) builder.setContentIntent(glasses);
        }
        return builder.build();
    }
}
