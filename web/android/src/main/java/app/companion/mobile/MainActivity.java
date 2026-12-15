package app.companion.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.EditText;

public final class MainActivity extends Activity {
    private WebView web;
    private final BlobDownload downloads = new BlobDownload(this);
    private volatile String origin;
    private ValueCallback<Uri[]> picker;
    private boolean error;
    private final Runnable registerPush = () -> Push.enable(this);
    private volatile boolean sawSessions;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (state == null && DisplayActivity.handleLaunch(this, getIntent())) {
            finish();
            return;
        }
        origin = getSharedPreferences(Client.PREFS, 0).getString(Client.SERVER, "");
        web = new WebView(this);
        setContentView(web);
        getWindow().getDecorView().setOnApplyWindowInsetsListener((view, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                var bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            }
            return view.onApplyWindowInsets(insets);
        });
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(true);
        settings.setBuiltInZoomControls(true);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                if (!req.isForMainFrame() || trusted(req.getUrl().toString())) return false;
                String scheme = req.getUrl().getScheme();
                if (req.hasGesture() && ("https".equals(scheme) || "http".equals(scheme))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl())); }
                    catch (android.content.ActivityNotFoundException ignored) {}
                }
                return true;
            }

            // The first successful login is a SPA transition, without a new page load.
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if (!sawSessions && req.getUrl().toString().equals(origin + "/api/sessions")) {
                    sawSessions = true;
                    view.post(registerPush);
                }
                return null;
            }

            @Override public void onPageFinished(WebView view, String url) {
                if (!trusted(url) || error) return;
                downloads.attach(view, origin);
                // The normal web viewport currently caps the scale at one.
                view.evaluateJavascript("(()=>{const m=document.querySelector('meta[name=viewport]');"
                        + "if(m)m.content=m.content.replace(/maximum-scale=[0-9.]+/,'maximum-scale=5')})()", null);
                CookieManager.getInstance().flush();
                if (!sawSessions) web.postDelayed(registerPush, 2000);
            }

            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError e) {
                if (!req.isForMainFrame() || error || isFinishing()) return;
                error = true;
                new AlertDialog.Builder(MainActivity.this).setTitle("Companion non raggiungibile")
                    .setMessage("Verifica la connessione o l’indirizzo del server.")
                    .setPositiveButton("Riprova", (d, i) -> open(getIntent()))
                    .setNegativeButton("Server", (d, i) -> setup()).setOnCancelListener(d -> finish()).show();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (!trusted(view.getUrl())) return false;
                if (picker != null) picker.onReceiveValue(null);
                picker = cb;
                Intent choose = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                startActivityForResult(choose, 1);
                return true;
            }
        });
        if (origin.isEmpty()) setup(); else open(getIntent());
    }

    private boolean trusted(String url) {
        return !origin.isEmpty() && url != null && url.startsWith(origin + "/");
    }

    private void setup() {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setSingleLine();
        input.setText(origin);
        input.setHint("https://…");
        AlertDialog dialog = new AlertDialog.Builder(this).setTitle("Server Companion")
                .setMessage("Inserisci l’indirizzo HTTPS o HTTP su Tailscale, senza token.")
                .setView(input).setPositiveButton("Apri", null)
                .setOnCancelListener(d -> { if (origin.isEmpty() || error) finish(); }).show();
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            try {
                String next = Client.origin(input.getText().toString());
                if (!origin.equals(next)) {
                    getSharedPreferences(Client.PREFS, 0).edit().clear().putString(Client.SERVER, next).apply();
                    stopService(new Intent(this, DisplayService.class));
                    origin = next;
                    sawSessions = false;
                    web.clearHistory();
                }
                dialog.dismiss();
                open(new Intent());
            } catch (IllegalArgumentException e) { input.setError("Controlla indirizzo e porta"); }
        });
    }

    private void open(Intent intent) {
        error = false;
        String id = intent.getStringExtra("session");
        web.loadUrl(origin + "/" + (Client.validId(id) ? "#/session/" + id : ""));
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (DisplayActivity.handleLaunch(this, intent)) return;
        if (!origin.isEmpty() && intent.hasExtra("session")) open(intent);
    }

    @Override protected void onActivityResult(int request, int code, Intent data) {
        super.onActivityResult(request, code, data);
        if (request == BlobDownload.SAVE) {
            downloads.save(code == RESULT_OK && data != null ? data.getData() : null);
            return;
        }
        if (picker == null) return;
        var files = new java.util.ArrayList<Uri>();
        if (code == RESULT_OK && data != null && trusted(web.getUrl())) {
            if (data.getClipData() != null) {
                for (int i = 0; i < data.getClipData().getItemCount(); i++)
                    files.add(data.getClipData().getItemAt(i).getUri());
            } else if (data.getData() != null) files.add(data.getData());
        }
        files.removeIf(u -> u == null || !"content".equals(u.getScheme()));
        picker.onReceiveValue(files.isEmpty() ? null : files.toArray(new Uri[0]));
        picker = null;
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == 2 && results.length > 0 && results[0] == android.content.pm.PackageManager.PERMISSION_GRANTED)
            Push.enable(this);
    }

    @Override protected void onPause() {
        if (web != null) web.removeCallbacks(registerPush);
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else new AlertDialog.Builder(this).setTitle("Companion · " + Push.status)
                .setItems(new String[]{"Ricarica", "Server", "Occhiali Meta", "Esci"}, (d, i) -> {
                    if (i == 0) { sawSessions = false; web.reload(); }
                    if (i == 1) setup();
                    if (i == 2) startActivity(new Intent(this, DisplayActivity.class));
                    if (i == 3) finish();
                }).show();
    }

    @Override protected void onDestroy() {
        if (web != null) web.removeCallbacks(registerPush);
        if (picker != null) picker.onReceiveValue(null);
        downloads.close();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
