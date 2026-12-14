package app.companion.mobile;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.webkit.MimeTypeMap;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import android.webkit.WebView;
import android.widget.Toast;
import java.util.Base64;
import java.util.Locale;

final class BlobDownload {
    static final int SAVE = 3;
    private static final int LIMIT = 10 * 1024 * 1024; // Same as the raw file endpoint.
    private final Activity activity;
    private WebMessagePort port;
    private String pending;

    BlobDownload(Activity activity) { this.activity = activity; }

    // Only the configured top-level origin receives a port. No interface exposed to iframes.
    void attach(WebView web, String origin) {
        close();
        WebMessagePort[] pair = web.createWebMessageChannel();
        port = pair[0];
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            @Override public void onMessage(WebMessagePort source, WebMessage message) {
                if (source == port && !activity.isFinishing()) choose(message.getData());
            }
        });
        web.evaluateJavascript("""
            (() => {
              function connect(event) {
                if (event.data !== 'companion-save' || !event.ports.length) return;
                window.removeEventListener('message', connect);
                const port = event.ports[0];
                if (window.companionSaveClick)
                  document.removeEventListener('click', window.companionSaveClick, true);
                window.companionSaveClick = async e => {
                  const link = e.target.closest?.('a[download]');
                  if (!link || !link.href.startsWith('blob:' + location.origin + '/')) return;
                  e.preventDefault();
                  try {
                    const blob = await (await fetch(link.href)).blob();
                    if (blob.size > 10485760) throw Error();
                    const reader = new FileReader();
                    reader.onload = () => port.postMessage((link.download || 'file') + '\\n' +
                      reader.result.slice(reader.result.indexOf(',') + 1));
                    reader.onerror = () => port.postMessage('');
                    reader.readAsDataURL(blob);
                  } catch { port.postMessage(''); }
                };
                document.addEventListener('click', window.companionSaveClick, true);
              }
              window.addEventListener('message', connect);
            })()
            """, null);
        web.postWebMessage(new WebMessage("companion-save", new WebMessagePort[]{pair[1]}), Uri.parse(origin));
    }

    static String filename(String message) {
        int end = message.indexOf('\n');
        if (end < 1 || end > 255 || message.length() - end - 1 > ((LIMIT + 2) / 3) * 4)
            throw new IllegalArgumentException();
        String name = message.substring(0, end);
        if (name.trim().isEmpty() || name.equals(".") || name.equals("..") || name.contains("/")
                || name.contains("\\") || name.chars().anyMatch(Character::isISOControl))
            throw new IllegalArgumentException();
        return name;
    }

    private void choose(String message) {
        if (pending != null) return;
        try {
            String name = filename(message);
            String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
            pending = message.substring(name.length() + 1);
            activity.startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE, name)
                    .setType(type == null ? "application/octet-stream" : type), SAVE);
        } catch (RuntimeException error) {
            pending = null;
            toast("Download non riuscito");
        }
    }

    void save(Uri destination) {
        String data = pending;
        pending = null;
        if (data == null || destination == null || !"content".equals(destination.getScheme())) return;
        new Thread(() -> {
            try {
                byte[] bytes = Base64.getDecoder().decode(data);
                if (bytes.length > LIMIT) throw new IllegalArgumentException();
                try (var output = activity.getContentResolver().openOutputStream(destination, "wt")) {
                    output.write(bytes);
                }
                toast("File salvato");
            } catch (Exception error) { toast("Salvataggio non riuscito"); }
        }, "save-file").start();
    }

    private void toast(String text) {
        activity.runOnUiThread(() -> Toast.makeText(activity.getApplicationContext(), text, Toast.LENGTH_SHORT).show());
    }

    void close() {
        if (port != null) port.close();
        port = null;
    }
}
