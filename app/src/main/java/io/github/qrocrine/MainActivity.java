package io.github.qrocrine;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsIntent;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.ColorUtils;
import androidx.core.graphics.Insets;
import androidx.core.splashscreen.SplashScreen;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * QROCrine pour Android : le site https://qrocrine.github.io dans une vraie appli,
 * en plein écran, sans barre d'adresse, et toujours à jour (le contenu vient du site).
 */
public class MainActivity extends AppCompatActivity {

    static final String HOST = "qrocrine.github.io";
    static final String ORIGIN = "https://" + HOST;
    static final String HOME = ORIGIN + "/";
    private static final int WEBVIEW_MIN = 87;
    private static final long MAX_DOC_BYTES = 60L * 1024 * 1024;

    private final Handler ui = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private View topBar, bottomBar, offline;
    private ProgressBar progress;
    private WebView web;
    private String bridgeJs = "";
    private boolean scriptAtStart;

    private volatile boolean pageReady;
    private volatile boolean onSite = true;
    private boolean mainError;
    private boolean docLoading;
    private boolean rendererGone;
    private long startAt;
    private long lastBack;
    private int barTop, barBottom;
    private String pendingDoc;

    private View customView;
    private WebChromeClient.CustomViewCallback customCb;
    private ValueCallback<Uri[]> fileCb;
    private ActivityResultLauncher<Intent> filePicker;
    private ConnectivityManager.NetworkCallback netCb;

    // ───────────────────────── Cycle de vie ─────────────────────────

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        super.onCreate(state);
        startAt = SystemClock.uptimeMillis();
        splash.setKeepOnScreenCondition(() -> !pageReady && SystemClock.uptimeMillis() - startAt < 5000);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        setContentView(R.layout.activity_main);
        root = findViewById(R.id.root);
        topBar = findViewById(R.id.topBar);
        bottomBar = findViewById(R.id.bottomBar);
        offline = findViewById(R.id.offline);
        progress = findViewById(R.id.progress);
        web = findViewById(R.id.web);
        findViewById(R.id.retry).setOnClickListener(v -> retry());

        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        int bg = ContextCompat.getColor(this, R.color.qr_bg);
        applyBars(bg, bg);

        // Zones sûres : barre d'état, barre de navigation, encoche, clavier
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            setHeight(topBar, sys.top);
            setHeight(bottomBar, Math.max(sys.bottom, ime.bottom));
            v.setPadding(sys.left, 0, sys.right, 0);
            return WindowInsetsCompat.CONSUMED;
        });

        filePicker = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
            if (fileCb != null) {
                fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(r.getResultCode(), r.getData()));
                fileCb = null;
            }
        });

        setupWebView(bg);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                onBack();
            }
        });

        watchNetwork();

        String deep = urlFrom(getIntent());
        if (deep != null) {
            open(deep);
        } else if (state == null || web.restoreState(state) == null) {
            web.loadUrl(HOME);
        }

        checkWebView();
        ui.postDelayed(this::cleanOldDocs, 8000);
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void setupWebView(int bg) {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setUserAgentString(s.getUserAgentString() + " QROCrineAndroid/" + BuildConfig.VERSION_NAME);
        s.setCacheMode(isOnline() ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            // Le site a ses propres thèmes clair, sombre et sépia : on ne laisse pas Android les assombrir lui-même.
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(s, false);
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        CookieManager.getInstance().setAcceptCookie(true);

        web.setBackgroundColor(bg);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "QROCrineAndroid");
        bridgeJs = readAsset("bridge.js");
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(web, bridgeJs, Collections.singleton(ORIGIN));
            scriptAtStart = true;
        }
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, ua, cd, mime, len) -> {
            Uri u = Uri.parse(url);
            if (isSite(u)) openDoc(url, null);
            else if (url.startsWith("http")) openExternal(u);
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String u = urlFrom(intent);
        if (u != null) open(u);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        if (offline.getVisibility() == View.VISIBLE && isOnline()) retry();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null && !rendererGone) web.saveState(out);
    }

    @Override
    protected void onDestroy() {
        if (netCb != null) {
            try {
                ((ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(netCb);
            } catch (RuntimeException ignored) {
            }
        }
        ui.removeCallbacksAndMessages(null);
        if (web != null) {
            ViewGroup p = (ViewGroup) web.getParent();
            if (p != null) p.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ───────────────────────── Navigation ─────────────────────────

    /** Ouvre une adresse du site (lien reçu par e-mail, lien partagé…). */
    private void open(String url) {
        Uri u = Uri.parse(url);
        if (isDoc(u)) {
            pendingDoc = url;
            if (web.getUrl() == null || !isSite(Uri.parse(web.getUrl()))) web.loadUrl(HOME);
            else if (pageReady) flushPendingDoc();
            return;
        }
        String cur = web.getUrl();
        String frag = u.getFragment();
        boolean tokens = frag != null && frag.contains("=");
        if (tokens && cur != null && isSite(Uri.parse(cur))) {
            // Lien de connexion ou de nouveau mot de passe : rechargement complet pour que la connexion le lise.
            web.evaluateJavascript("location.href=" + JSONObject.quote(url) + ";location.reload();", null);
        } else {
            web.loadUrl(url);
        }
    }

    private String urlFrom(Intent i) {
        if (i == null || !Intent.ACTION_VIEW.equals(i.getAction()) || i.getData() == null) return null;
        Uri u = i.getData();
        String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (!(sc.equals("https") || sc.equals("http"))) return null;
        if (!HOST.equalsIgnoreCase(u.getHost())) return null;
        return u.buildUpon().scheme("https").build().toString();
    }

    static boolean isSite(Uri u) {
        return u != null && "https".equalsIgnoreCase(u.getScheme()) && HOST.equalsIgnoreCase(u.getHost());
    }

    static boolean isDoc(Uri u) {
        String p = u.getPath() == null ? "" : u.getPath().toLowerCase(Locale.ROOT);
        return p.endsWith(".pdf") || p.endsWith(".png") || p.endsWith(".jpg") || p.endsWith(".jpeg")
                || p.endsWith(".webp") || p.endsWith(".gif") || p.endsWith(".svg");
    }

    /** true = l'appli s'en occupe (le lien ne s'ouvre pas dans la page). */
    private boolean handleLink(Uri u) {
        String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (sc.equals("http") || sc.equals("https")) {
            String h = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
            if (h.equals(HOST)) {
                if (isDoc(u)) {
                    openDoc(u.toString(), null);
                    return true;
                }
                if (sc.equals("http")) {
                    web.loadUrl(u.buildUpon().scheme("https").build().toString());
                    return true;
                }
                return false;
            }
            if (h.endsWith(".supabase.co")) return false; // liens de connexion : restent dans l'appli
            openExternal(u);
            return true;
        }
        if (sc.equals("about") || sc.equals("blob") || sc.equals("data") || sc.equals("javascript")) return false;
        if (sc.equals("intent")) {
            openIntentUri(u.toString());
            return true;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException | SecurityException e) {
            toast(R.string.no_app);
        }
        return true;
    }

    private void openExternal(Uri u) {
        try {
            CustomTabColorSchemeParams p = new CustomTabColorSchemeParams.Builder()
                    .setToolbarColor(barTop).setNavigationBarColor(barBottom).build();
            CustomTabsIntent cti = new CustomTabsIntent.Builder()
                    .setDefaultColorSchemeParams(p)
                    .setShowTitle(true)
                    .setShareState(CustomTabsIntent.SHARE_STATE_ON)
                    .build();
            cti.launchUrl(this, u);
        } catch (ActivityNotFoundException | SecurityException e) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, u));
            } catch (ActivityNotFoundException | SecurityException e2) {
                toast(R.string.no_app);
            }
        }
    }

    private void openIntentUri(String s) {
        try {
            Intent i = Intent.parseUri(s, Intent.URI_INTENT_SCHEME);
            i.addCategory(Intent.CATEGORY_BROWSABLE);
            i.setComponent(null);
            i.setSelector(null);
            try {
                startActivity(i);
            } catch (ActivityNotFoundException e) {
                String fb = i.getStringExtra("browser_fallback_url");
                if (fb != null && fb.startsWith("https://")) openExternal(Uri.parse(fb));
                else toast(R.string.no_app);
            }
        } catch (Exception e) {
            toast(R.string.no_app);
        }
    }

    // ───────────────────────── Bouton Retour ─────────────────────────

    private void onBack() {
        if (customView != null) {
            web.evaluateJavascript("document.fullscreenElement&&document.exitFullscreen&&document.exitFullscreen()", null);
            exitCustomView();
            return;
        }
        if (offline.getVisibility() == View.VISIBLE || !pageReady || web.getUrl() == null || !isSite(Uri.parse(web.getUrl()))) {
            if (web.canGoBack() && offline.getVisibility() != View.VISIBLE) web.goBack();
            else exitStep();
            return;
        }
        web.evaluateJavascript("window.__qrBack?__qrBack():'none'", res -> {
            String r = res == null ? "" : res.replace("\"", "");
            if (r.equals("closed")) return;
            if (r.startsWith("route:")) {
                String route = r.substring(6);
                if (route.isEmpty() || route.equals("accueil")) {
                    exitStep();
                } else if (route.equals("nouveau-mdp") || !web.canGoBack()) {
                    web.evaluateJavascript("location.hash='#/'", null);
                } else {
                    web.goBack();
                }
                return;
            }
            if (web.canGoBack()) web.goBack();
            else exitStep();
        });
    }

    /** À l'accueil : un premier appui prévient, un second (dans les 2 s) range l'appli. */
    private void exitStep() {
        long now = SystemClock.uptimeMillis();
        if (now - lastBack < 2200) {
            lastBack = 0;
            moveTaskToBack(true);
            return;
        }
        lastBack = now;
        toast(R.string.exit_hint);
    }

    // ───────────────────────── Couleurs et barres ─────────────────────────

    private void applyBars(int top, int bottom) {
        barTop = top;
        barBottom = bottom;
        boolean lightTop = ColorUtils.calculateLuminance(top) > 0.5;
        boolean lightBottom = ColorUtils.calculateLuminance(bottom) > 0.5;
        topBar.setBackgroundColor(top);
        root.setBackgroundColor(top);
        // Avant Android 8, les icônes de la barre de navigation restent blanches : fond sombre obligatoire.
        bottomBar.setBackgroundColor(Build.VERSION.SDK_INT < 26 && lightBottom ? Color.BLACK : bottom);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setAppearanceLightStatusBars(lightTop);
        c.setAppearanceLightNavigationBars(Build.VERSION.SDK_INT >= 26 && lightBottom);
    }

    private static void setHeight(View v, int h) {
        ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp.height != h) {
            lp.height = h;
            v.setLayoutParams(lp);
        }
    }

    // ───────────────────────── Hors connexion ─────────────────────────

    private boolean isOnline() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return true;
        Network n = cm.getActiveNetwork();
        if (n == null) return false;
        NetworkCapabilities nc = cm.getNetworkCapabilities(n);
        return nc != null && nc.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private void watchNetwork() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return;
        netCb = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                ui.post(() -> {
                    if (web == null) return;
                    web.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT);
                    if (offline.getVisibility() == View.VISIBLE) retry();
                });
            }

            @Override
            public void onLost(Network network) {
                ui.postDelayed(() -> {
                    if (web != null && !isOnline()) web.getSettings().setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
                }, 300);
            }
        };
        try {
            cm.registerDefaultNetworkCallback(netCb);
        } catch (RuntimeException e) {
            netCb = null;
        }
    }

    private void showOffline() {
        offline.setVisibility(View.VISIBLE);
        progress.setVisibility(View.GONE);
        int bg = ContextCompat.getColor(this, R.color.qr_bg);
        applyBars(bg, bg);
        pageReady = true;
    }

    private void retry() {
        offline.setVisibility(View.GONE);
        mainError = false;
        String u = web.getUrl();
        if (u == null || !isSite(Uri.parse(u))) web.loadUrl(HOME);
        else web.reload();
    }

    // ───────────────────────── Fiches et figures ─────────────────────────

    private void openDoc(String url, String title) {
        web.evaluateJavascript("window.__qrOpenDoc&&window.__qrOpenDoc(" + JSONObject.quote(url) + ","
                + (title == null ? "null" : JSONObject.quote(title)) + ")", r -> {
            if (!"true".equals(r)) {
                // Page pas encore prête : on réessaiera quand elle le sera.
                pendingDoc = url;
            }
        });
    }

    private void flushPendingDoc() {
        if (pendingDoc != null) {
            String d = pendingDoc;
            pendingDoc = null;
            openDoc(d, null);
        }
    }

    private void showDocLoading(boolean on) {
        docLoading = on;
        if (on) {
            progress.setIndeterminate(true);
            progress.setVisibility(View.VISIBLE);
        } else {
            progress.setIndeterminate(false);
            progress.setVisibility(View.GONE);
        }
    }

    private void cleanOldDocs() {
        new Thread(() -> {
            File dir = new File(getCacheDir(), "docs");
            File[] all = dir.listFiles();
            if (all == null) return;
            long old = System.currentTimeMillis() - 7L * 24 * 3600 * 1000;
            for (File f : all) if (f.lastModified() < old) deleteTree(f);
        }).start();
    }

    static void deleteTree(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    static String safeName(String n) {
        String s = n == null ? "" : n.replaceAll("[^A-Za-z0-9._-]", "_");
        if (s.length() > 80) s = s.substring(s.length() - 80);
        if (s.isEmpty() || s.startsWith(".")) s = "document" + s;
        return s;
    }

    private static final class Doc {
        File file;
        FileOutputStream out;
        String kind, title;
        long size;
        boolean failed;
    }

    /** Ce que la page peut demander à l'appli (uniquement depuis le site QROCrine). */
    private final class Bridge {
        private final Map<String, Doc> docs = new HashMap<>();

        @JavascriptInterface
        public void setBars(String top, String bottom) {
            if (!onSite) return;
            ui.post(() -> {
                if (web == null || offline.getVisibility() == View.VISIBLE) return;
                try {
                    applyBars(Color.parseColor(top), Color.parseColor(bottom));
                } catch (IllegalArgumentException ignored) {
                }
            });
        }

        @JavascriptInterface
        public void ready() {
            if (!onSite) return;
            ui.post(() -> {
                pageReady = true;
                flushPendingDoc();
            });
        }

        @JavascriptInterface
        public void docStart(String id, String name, String kind, String title) {
            if (!onSite) return;
            Doc d = new Doc();
            d.kind = "pdf".equals(kind) ? "pdf" : "img";
            d.title = title;
            try {
                File dir = new File(getCacheDir(), "docs");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                d.file = new File(dir, safeName(name));
                d.out = new FileOutputStream(d.file);
            } catch (IOException e) {
                d.failed = true;
            }
            docs.put(id, d);
            ui.post(() -> showDocLoading(true));
        }

        @JavascriptInterface
        public void docChunk(String id, String b64) {
            Doc d = docs.get(id);
            if (d == null || d.failed) return;
            try {
                byte[] b = Base64.decode(b64, Base64.DEFAULT);
                d.size += b.length;
                if (d.size > MAX_DOC_BYTES) throw new IOException("trop gros");
                d.out.write(b);
            } catch (IOException | IllegalArgumentException e) {
                d.failed = true;
            }
        }

        @JavascriptInterface
        public void docEnd(String id) {
            Doc d = docs.remove(id);
            if (d == null) return;
            close(d);
            if (d.failed || d.size == 0) {
                fail(d, "error");
                return;
            }
            ui.post(() -> {
                showDocLoading(false);
                Intent i = new Intent(MainActivity.this, DocViewerActivity.class)
                        .putExtra(DocViewerActivity.EXTRA_PATH, d.file.getAbsolutePath())
                        .putExtra(DocViewerActivity.EXTRA_KIND, d.kind)
                        .putExtra(DocViewerActivity.EXTRA_TITLE, d.title);
                startActivity(i);
            });
        }

        @JavascriptInterface
        public void docFail(String id, String why) {
            Doc d = docs.remove(id);
            if (d != null) {
                close(d);
                fail(d, why);
            } else {
                ui.post(() -> showDocLoading(false));
            }
        }

        private void close(Doc d) {
            try {
                if (d.out != null) d.out.close();
            } catch (IOException e) {
                d.failed = true;
            }
        }

        private void fail(Doc d, String why) {
            if (d.file != null) //noinspection ResultOfMethodCallIgnored
                d.file.delete();
            ui.post(() -> {
                showDocLoading(false);
                toast("offline".equals(why) ? R.string.doc_offline : R.string.doc_error);
            });
        }
    }

    // ───────────────────────── WebView ─────────────────────────

    private void inject() {
        if (!scriptAtStart && web != null && onSite && !bridgeJs.isEmpty()) web.evaluateJavascript(bridgeJs, null);
    }

    private final class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (!r.isForMainFrame()) return false;
            return handleLink(r.getUrl());
        }

        @Override
        public void onPageStarted(WebView v, String url, Bitmap favicon) {
            mainError = false;
            onSite = isSite(Uri.parse(url));
        }

        @Override
        public void onPageCommitVisible(WebView v, String url) {
            inject();
        }

        @Override
        public void onPageFinished(WebView v, String url) {
            inject();
            if (!mainError && offline.getVisibility() == View.VISIBLE) offline.setVisibility(View.GONE);
            ui.postDelayed(() -> {
                if (!pageReady) {
                    pageReady = true;
                    flushPendingDoc();
                }
            }, 2500);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
            if (r.isForMainFrame()) {
                mainError = true;
                showOffline();
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            // Le moteur de la page s'est arrêté (mémoire du téléphone) : on relance proprement.
            rendererGone = true;
            recreate();
            return true;
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override
        public void onProgressChanged(WebView v, int p) {
            if (docLoading) return;
            if (p < 100 && pageReady && offline.getVisibility() != View.VISIBLE) {
                progress.setIndeterminate(false);
                progress.setVisibility(View.VISIBLE);
                progress.setProgress(p);
            } else if (p >= 100) {
                progress.setVisibility(View.GONE);
            }
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback cb) {
            if (customView != null) {
                cb.onCustomViewHidden();
                return;
            }
            customView = view;
            customCb = cb;
            view.setBackgroundColor(barTop);
            root.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
            c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsetsCompat.Type.systemBars());
        }

        @Override
        public void onHideCustomView() {
            exitCustomView();
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (fileCb != null) fileCb.onReceiveValue(null);
            fileCb = cb;
            try {
                filePicker.launch(params.createIntent());
            } catch (ActivityNotFoundException e) {
                fileCb = null;
                toast(R.string.no_app);
                return false;
            }
            return true;
        }
    }

    private void exitCustomView() {
        if (customView == null) return;
        root.removeView(customView);
        customView = null;
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).show(WindowInsetsCompat.Type.systemBars());
        if (customCb != null) {
            WebChromeClient.CustomViewCallback cb = customCb;
            customCb = null;
            cb.onCustomViewHidden();
        }
    }

    // ───────────────────────── Divers ─────────────────────────

    /** Prévient si le moteur web du téléphone est trop ancien pour le site (au plus une fois par jour). */
    private void checkWebView() {
        PackageInfo p = WebViewCompat.getCurrentWebViewPackage(this);
        SharedPreferences sp = getSharedPreferences("qrocrine", MODE_PRIVATE);
        long now = System.currentTimeMillis();
        if (now - sp.getLong("webview_warned", 0) < 24L * 3600 * 1000) return;
        if (p == null) {
            sp.edit().putLong("webview_warned", now).apply();
            new AlertDialog.Builder(this).setTitle(R.string.webview_title).setMessage(R.string.webview_missing)
                    .setPositiveButton(R.string.webview_update, (d, w) -> openStore("com.google.android.webview"))
                    .setNegativeButton(R.string.webview_later, null).show();
            return;
        }
        int major = 0;
        String vn = p.versionName == null ? "" : p.versionName;
        for (int i = 0; i < vn.length() && Character.isDigit(vn.charAt(i)); i++) major = major * 10 + (vn.charAt(i) - '0');
        if (major > 0 && major < WEBVIEW_MIN) {
            sp.edit().putLong("webview_warned", now).apply();
            String pkg = p.packageName;
            new AlertDialog.Builder(this).setTitle(R.string.webview_title).setMessage(R.string.webview_text)
                    .setPositiveButton(R.string.webview_update, (d, w) -> openStore(pkg))
                    .setNegativeButton(R.string.webview_later, null).show();
        }
    }

    private void openStore(String pkg) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pkg)));
        } catch (ActivityNotFoundException e) {
            openExternal(Uri.parse("https://play.google.com/store/apps/details?id=" + pkg));
        }
    }

    private void toast(int res) {
        Toast.makeText(this, res, Toast.LENGTH_SHORT).show();
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name); ByteArrayOutputStream o = new ByteArrayOutputStream()) {
            byte[] b = new byte[8192];
            int n;
            while ((n = in.read(b)) > 0) o.write(b, 0, n);
            return o.toString(StandardCharsets.UTF_8.name());
        } catch (IOException e) {
            return "";
        }
    }
}
