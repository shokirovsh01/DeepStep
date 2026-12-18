package com.deepstep.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.InsetDrawable;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.RouteInfo;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceError;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.Proxy;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONException;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String ORIGIN = "https://" + HOST;
    private static final int PICK_FILE = 41;
    private static final int INK = Color.rgb(21, 25, 35);
    private WebView webView;
    private ValueCallback<Uri[]> fileResult;
    private volatile String service = "";

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        service = getPreferences(MODE_PRIVATE).getString("service", defaultService());
        getWindow().setStatusBarColor(INK);
        getWindow().setNavigationBarColor(INK);
        getWindow().setSoftInputMode(android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        createWebView(state);
    }

    private void createWebView(Bundle state) {
        webView = new WebView(this);
        webView.setBackgroundColor(INK);
        webView.getSettings().setJavaScriptEnabled(true);
        webView.getSettings().setDomStorageEnabled(true);
        webView.getSettings().setAllowFileAccess(false);
        webView.getSettings().setAllowContentAccess(true);
        webView.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri location = request.getUrl();
                if (!isAppOrigin(location)) {
                    if (request.isForMainFrame() && request.hasGesture() && "https".equals(location.getScheme())) {
                        try { startActivity(new Intent(Intent.ACTION_VIEW, location)); }
                        catch (ActivityNotFoundException ignored) { }
                    }
                    return true;
                }
                if (request.isForMainFrame() && "/__android/settings".equals(location.getPath())) {
                    selectServer();
                    return true;
                }
                return false;
            }

            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri location = request.getUrl();
                if (!isAppOrigin(location)) return null;
                String path = location.getPath();
                if (path == null || path.contains("..") || path.contains("\\")) return response("text/plain", new byte[0]);
                if (path.startsWith("/api/")) {
                    WebResourceResponse unavailable = response("application/json", "{\"detail\":\"Укажи адрес сервера DeepStep.\"}".getBytes(StandardCharsets.UTF_8));
                    unavailable.setStatusCodeAndReasonPhrase(503, "Server not configured");
                    return unavailable;
                }
                try {
                    if (path.equals("/") || !path.substring(path.lastIndexOf('/') + 1).contains(".")) {
                        return response("text/html", homePage().getBytes(StandardCharsets.UTF_8));
                    }
                    return response(mime(path), read("www" + path));
                } catch (IOException failure) {
                    WebResourceResponse missing = response("text/plain", new byte[0]);
                    missing.setStatusCodeAndReasonPhrase(404, "Not found");
                    return missing;
                }
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showStartupError();
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams options) {
                if (fileResult != null) fileResult.onReceiveValue(null);
                fileResult = callback;
                try { startActivityForResult(options.createIntent(), PICK_FILE); }
                catch (ActivityNotFoundException failure) { callback.onReceiveValue(null); fileResult = null; }
                return true;
            }
        });
        setContentView(webView);
        configureConnection();
        if (state == null || webView.restoreState(state) == null) loadHome();
    }

    private static boolean isAppOrigin(Uri url) {
        return "https".equals(url.getScheme()) && HOST.equals(url.getHost()) && (url.getPort() == -1 || url.getPort() == 443);
    }

    private Network wifiForServer(String address) {
        if (!address.startsWith("http://")) return null;
        String host = Uri.parse(address).getHost();
        if (host == null || host.equals("localhost") || host.startsWith("127.")) return null;
        ConnectivityManager manager = getSystemService(ConnectivityManager.class);
        if (manager == null) return null;
        InetAddress destination = null;
        if (!host.endsWith(".local")) {
            String[] octets = host.split("\\.");
            if (octets.length != 4) return null;
            byte[] bytes = new byte[4];
            for (int index = 0; index < bytes.length; index++) {
                int octet = Integer.parseInt(octets[index]);
                if (octet > 255) return null;
                bytes[index] = (byte) octet;
            }
            try { destination = InetAddress.getByAddress(bytes); }
            catch (UnknownHostException invalid) { return null; }
        }
        for (Network network : manager.getAllNetworks()) {
            NetworkCapabilities capabilities = manager.getNetworkCapabilities(network);
            if (capabilities == null || !capabilities.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) continue;
            if (destination == null) return network;
            LinkProperties properties = manager.getLinkProperties(network);
            if (properties == null) continue;
            for (RouteInfo route : properties.getRoutes()) {
                if (!route.isDefaultRoute() && route.getDestination().contains(destination)) return network;
            }
        }
        return null;
    }

    @Override protected void onResume() {
        super.onResume();
        if (webView != null) configureConnection();
    }

    private void configureConnection() {
        ConnectivityManager manager = getSystemService(ConnectivityManager.class);
        if (manager != null) {
            Network network = wifiForServer(service);
            if (!java.util.Objects.equals(manager.getBoundNetworkForProcess(), network)) {
                if (!manager.bindProcessToNetwork(network)) manager.bindProcessToNetwork(null);
            }
        }
        webView.getSettings().setMixedContentMode(service.startsWith("http://")
            ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    }

    private String homePage() throws IOException {
        String page = new String(read("www/index.html"), StandardCharsets.UTF_8);
        String api = (service.isEmpty() ? ORIGIN : service) + "/api/v1";
        String config = "<script>window.deepStepAndroid=true;window.deepStepHasServer=" + !service.isEmpty() + ";window.deepStepApiBase=" +
            JSONObject.quote(api).replace("<", "\\u003c") + ";</script>";
        return page.replace("<head>", "<head>" + config);
    }

    private void loadHome() {
        configureConnection();
        try {
            String widget = getIntent().getStringExtra("widget");
            String path = "lessons".equals(widget) ? "/learning-paths" : "daily".equals(widget) ? "/daily"
                    : "dashboard".equals(widget) ? "/dashboard" : "/mobile";
            String home = ORIGIN + (service.isEmpty() ? "/offline-preview" : path);
            webView.loadDataWithBaseURL(home, homePage(), "text/html", "UTF-8", home);
        } catch (IOException failure) {
            showStartupError();
        }
    }

    private void showStartupError() {
        if (isFinishing()) return;
        new AlertDialog.Builder(this)
            .setTitle("Не удалось открыть DeepStep")
            .setMessage("Попробуй открыть приложение ещё раз. Если ошибка повторится, установи актуальный APK.")
            .setPositiveButton("Повторить", (dialog, which) -> loadHome())
            .setNegativeButton("Закрыть", (dialog, which) -> finish())
            .show();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        webView.saveState(state);
        super.onSaveInstanceState(state);
    }

    private void selectServer() {
        EditText field = new EditText(this);
        field.setSingleLine(true);
        field.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_URI);
        field.setText(service);
        field.setHint("https://deepstep.example");
        LinearLayout inputBox = new LinearLayout(this);
        inputBox.setPadding(dp(22), dp(4), dp(22), 0);
        inputBox.addView(field, new LinearLayout.LayoutParams(-1, -2));
        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("Адрес сервера DeepStep")
            .setMessage("Укажи HTTPS-адрес DeepStep или локальный адрес компьютера в своей Wi‑Fi сети.")
            .setView(inputBox).setNegativeButton("Отмена", null)
            .setNeutralButton("Автономно", (selected, which) -> webView.loadUrl(ORIGIN + "/offline-preview"))
            .setPositiveButton("Подключиться", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(view -> {
            String next = validService(field.getText().toString());
            if (next.isEmpty()) { field.setError("Укажи HTTPS или локальный HTTP-адрес."); return; }
            android.widget.Button connect = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
            connect.setEnabled(false);
            new Thread(() -> {
                String error = checkDeepStepServer(next, wifiForServer(next));
                runOnUiThread(() -> {
                    if (!dialog.isShowing() || isFinishing()) return;
                    connect.setEnabled(true);
                    if (error != null) {
                        field.setError(error);
                        return;
                    }
                    dialog.dismiss();
                    if (next.equals(service)) { loadHome(); return; }
                    webView.evaluateJavascript("localStorage.removeItem('access_token');localStorage.removeItem('refresh_token');sessionStorage.clear();", result -> {
                        service = next;
                        getPreferences(MODE_PRIVATE).edit().putString("service", service).apply();
                        loadHome();
                    });
                });
            }, "deepstep-health").start();
        }));
        dialog.show();
        GradientDrawable surface = new GradientDrawable();
        surface.setColor(Color.rgb(29, 35, 48));
        surface.setStroke(dp(1), Color.rgb(53, 62, 80));
        surface.setCornerRadius(dp(16));
        if (dialog.getWindow() != null) {
            dialog.getWindow().setBackgroundDrawable(new InsetDrawable(surface, dp(12)));
        }
        int accent = Color.rgb(169, 191, 255);
        dialog.getButton(AlertDialog.BUTTON_POSITIVE).setTextColor(accent);
        dialog.getButton(AlertDialog.BUTTON_NEUTRAL).setTextColor(accent);
        dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setTextColor(accent);
    }

    private int dp(int size) {
        return Math.round(size * getResources().getDisplayMetrics().density);
    }

    private static String checkDeepStepServer(String address, Network wifi) {
        HttpURLConnection connection = null;
        try {
            URL health = new URL(address + "/api/v1/health/");
            connection = (HttpURLConnection) (wifi != null ? wifi.openConnection(health, Proxy.NO_PROXY)
                : address.startsWith("http://") ? health.openConnection(Proxy.NO_PROXY) : health.openConnection());
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(7000);
            connection.setReadTimeout(7000);
            int status = connection.getResponseCode();
            if (status != 200) return "Сервер вернул HTTP " + status + ". Проверь адрес DeepStep.";
            try (InputStream stream = connection.getInputStream()) {
                byte[] bytes = new byte[1024];
                int length = 0;
                int count;
                while (length < bytes.length && (count = stream.read(bytes, length, bytes.length - length)) != -1) length += count;
                JSONObject data = new JSONObject(new String(bytes, 0, length, StandardCharsets.UTF_8));
                if ("DeepStep".equals(data.optString("project")) && "ok".equals(data.optString("status"))) return null;
                return "По этому адресу не получен ответ DeepStep.";
            }
        } catch (SocketTimeoutException timeout) {
            return "Сервер не ответил вовремя. Проверь Wi‑Fi и адрес компьютера.";
        } catch (JSONException invalid) {
            return "По этому адресу не получен ответ DeepStep.";
        } catch (IOException | SecurityException failure) {
            return "Не удалось подключиться (" + failure.getClass().getSimpleName() + ").";
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private static String validService(String input) {
        String value = input.trim().replaceAll("/+$", "");
        if (value.isEmpty() || value.contains("\\") || value.contains("<")) return "";
        if (!value.contains("://")) value = "https://" + value;
        Uri uri = Uri.parse(value);
        String host = uri.getHost();
        String path = uri.getPath();
        if (host == null || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null
            || path != null && !path.isEmpty() && !path.equals("/api/v1")) return "";
        boolean local = host.equals("localhost") || host.matches("127(?:\\.\\d{1,3}){3}")
            || host.matches("(?:192\\.168|10\\.\\d{1,3}|172\\.(?:1[6-9]|2[0-9]|3[01]))(?:\\.\\d{1,3}){2}")
            || host.endsWith(".local");
        if (!("https".equals(uri.getScheme()) || ("http".equals(uri.getScheme()) && local))) return "";
        return uri.getScheme() + "://" + uri.getAuthority();
    }

    private String defaultService() {
        try { return validService(new String(read("server.txt"), StandardCharsets.UTF_8)); }
        catch (IOException failure) { return ""; }
    }

    private byte[] read(String path) throws IOException {
        try (InputStream stream = getAssets().open(path); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] bytes = new byte[8192];
            int count;
            while ((count = stream.read(bytes)) != -1) output.write(bytes, 0, count);
            return output.toByteArray();
        }
    }

    private static WebResourceResponse response(String mime, byte[] source) {
        String encoding = mime.startsWith("text/") || mime.equals("application/javascript") ? "UTF-8" : null;
        return new WebResourceResponse(mime, encoding, new ByteArrayInputStream(source));
    }

    private static String mime(String path) {
        if (path.endsWith(".js")) return "application/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".json") || path.endsWith(".webmanifest")) return "application/json";
        return "application/octet-stream";
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == PICK_FILE && fileResult != null) {
            fileResult.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileResult = null;
        }
    }

    @Override public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
