package io.github.qrocrine;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.pdf.PdfRenderer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.Toast;

import androidx.appcompat.app.ActionBar;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.widget.Toolbar;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.graphics.ColorUtils;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Lecteur de fiches PDF et de figures, dans l'appli, avec zoom au doigt. */
public class DocViewerActivity extends AppCompatActivity {

    static final String EXTRA_PATH = "path";
    static final String EXTRA_KIND = "kind";
    static final String EXTRA_TITLE = "title";
    private static final int PAPER = 0xFF2B2A2E;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile boolean dead;
    private File file;
    private String kind;
    private WebView web;
    private ProgressBar progress;
    private boolean pageLoaded;
    private final java.util.ArrayList<String> pendingJs = new java.util.ArrayList<>();

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        setContentView(R.layout.activity_doc);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) {
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }

        View rootView = findViewById(R.id.docRoot), top = findViewById(R.id.docTop), bottom = findViewById(R.id.docBottom);
        int bg = ContextCompat.getColor(this, R.color.qr_bg);
        top.setBackgroundColor(bg);
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setAppearanceLightStatusBars(ColorUtils.calculateLuminance(bg) > 0.5);
        c.setAppearanceLightNavigationBars(false);
        ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, insets) -> {
            Insets sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            height(top, sys.top);
            height(bottom, sys.bottom);
            v.setPadding(sys.left, 0, sys.right, 0);
            return WindowInsetsCompat.CONSUMED;
        });

        Toolbar tb = findViewById(R.id.toolbar);
        setSupportActionBar(tb);
        ActionBar ab = getSupportActionBar();
        String title = getIntent().getStringExtra(EXTRA_TITLE);
        if (ab != null) {
            ab.setDisplayHomeAsUpEnabled(true);
            ab.setHomeAsUpIndicator(R.drawable.ic_back);
            ab.setHomeActionContentDescription(R.string.doc_back);
            ab.setTitle(title == null || title.isEmpty() ? getString(R.string.app_name) : title);
        }

        progress = findViewById(R.id.docProgress);
        web = findViewById(R.id.docWeb);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true); // contenu local uniquement : la navigation est bloquée ci-dessous
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(false);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setSupportZoom(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setBlockNetworkLoads(true);
        web.setBackgroundColor(PAPER);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                pageLoaded = true;
                for (String js : pendingJs) web.evaluateJavascript(js, null);
                pendingJs.clear();
                if ("img".equals(kind)) progress.setVisibility(View.GONE);
            }
        });

        String path = getIntent().getStringExtra(EXTRA_PATH);
        kind = getIntent().getStringExtra(EXTRA_KIND);
        file = path == null ? null : new File(path);
        if (file == null || !inDocs(file) || !file.isFile()) {
            Toast.makeText(this, R.string.doc_error, Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        if ("pdf".equals(kind)) renderPdf();
        else showImage();
    }

    private boolean inDocs(File f) {
        try {
            String docs = new File(getCacheDir(), "docs").getCanonicalPath() + File.separator;
            return f.getCanonicalPath().startsWith(docs);
        } catch (IOException e) {
            return false;
        }
    }

    private static void height(View v, int h) {
        ViewGroup.LayoutParams lp = v.getLayoutParams();
        if (lp.height != h) {
            lp.height = h;
            v.setLayoutParams(lp);
        }
    }

    private static final String HEAD = "<!doctype html><html><head><meta charset=utf-8>"
            + "<meta name=viewport content=\"width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=8,user-scalable=yes\">"
            + "<style>html,body{margin:0;background:#2b2a2e}"
            + ".pg{position:relative;width:100%;background:#fff;margin:0 0 10px;box-shadow:0 1px 4px rgba(0,0,0,.4)}"
            + ".pg img{position:absolute;inset:0;top:0;left:0;width:100%;height:100%;display:block}"
            + ".w{padding:8px}"
            + ".msg{color:#eee;font:16px sans-serif;text-align:center;padding:40px 24px;line-height:1.45}"
            + ".im{min-height:100vh;display:flex;align-items:center;justify-content:center}"
            + ".im img{max-width:100%;height:auto;display:block;background:#fff}</style></head><body>";

    private void showImage() {
        String html = HEAD + "<div class=im><img src=\"" + Uri.encode(file.getName()) + "\" alt=\"\"></div></body></html>";
        web.setBackgroundColor(Color.BLACK);
        web.loadDataWithBaseURL(Uri.fromFile(file.getParentFile()).toString() + "/", html, "text/html", "utf-8", null);
    }

    private void renderPdf() {
        final int screenW = getResources().getDisplayMetrics().widthPixels;
        final int screenH = getResources().getDisplayMetrics().heightPixels;
        final int targetW = Math.min(2000, Math.max(1100, (int) (Math.min(screenW, screenH) * 1.8f)));
        final String key = Integer.toHexString((file.getName() + ":" + file.length() + ":" + file.lastModified()).hashCode());
        final File dir = new File(file.getParentFile(), "pages-" + key);
        worker.execute(() -> {
            ParcelFileDescriptor pfd = null;
            PdfRenderer r = null;
            try {
                pfd = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                r = new PdfRenderer(pfd);
                int n = r.getPageCount();
                int[] w = new int[n], h = new int[n];
                StringBuilder html = new StringBuilder(HEAD).append("<div class=w>");
                for (int i = 0; i < n && !dead; i++) {
                    PdfRenderer.Page p = r.openPage(i);
                    w[i] = targetW;
                    h[i] = (int) Math.max(1, (long) targetW * p.getHeight() / Math.max(1, p.getWidth()));
                    long px = (long) w[i] * h[i];
                    if (px > 9_000_000L) {
                        double k = Math.sqrt(9_000_000.0 / px);
                        w[i] = (int) (w[i] * k);
                        h[i] = (int) (h[i] * k);
                    }
                    p.close();
                    String pad = String.format(Locale.ROOT, "%.4f", 100.0 * h[i] / w[i]);
                    html.append("<div class=pg style=\"padding-bottom:").append(pad).append("%\"><img id=p")
                            .append(i).append(" alt=\"\"></div>");
                }
                html.append("</div></body></html>");
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
                final String page = html.toString();
                runOnUiThread(() -> {
                    if (!dead) web.loadDataWithBaseURL(Uri.fromFile(dir).toString() + "/", page, "text/html", "utf-8", null);
                });
                for (int i = 0; i < n && !dead; i++) {
                    File out = new File(dir, "p" + i + ".jpg");
                    if (!out.isFile() || out.length() == 0) {
                        PdfRenderer.Page p = r.openPage(i);
                        Bitmap b = Bitmap.createBitmap(w[i], h[i], Bitmap.Config.ARGB_8888);
                        b.eraseColor(Color.WHITE);
                        p.render(b, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY);
                        p.close();
                        try (FileOutputStream fo = new FileOutputStream(out)) {
                            b.compress(Bitmap.CompressFormat.JPEG, 90, fo);
                        }
                        b.recycle();
                    }
                    final String js = "(function(){var e=document.getElementById('p" + i + "');if(e)e.src='p" + i + ".jpg';})()";
                    final boolean first = i == 0;
                    runOnUiThread(() -> {
                        if (dead) return;
                        if (pageLoaded) web.evaluateJavascript(js, null);
                        else pendingJs.add(js);
                        if (first) progress.setVisibility(View.GONE);
                    });
                }
            } catch (Exception | OutOfMemoryError e) {
                runOnUiThread(() -> {
                    if (dead) return;
                    progress.setVisibility(View.GONE);
                    String msg = getString(R.string.doc_error) + "<br><br>" + getString(R.string.doc_open_with) + " : menu en haut à droite.";
                    web.loadDataWithBaseURL(null, HEAD + "<div class=msg>" + msg + "</div></body></html>", "text/html", "utf-8", null);
                });
            } finally {
                if (r != null) try {
                    r.close();
                } catch (Exception ignored) {
                }
                if (pfd != null) try {
                    pfd.close();
                } catch (IOException ignored) {
                }
            }
        });
    }

    private String mime() {
        if ("pdf".equals(kind)) return "application/pdf";
        String n = file.getName().toLowerCase(Locale.ROOT);
        if (n.endsWith(".png")) return "image/png";
        if (n.endsWith(".webp")) return "image/webp";
        if (n.endsWith(".gif")) return "image/gif";
        if (n.endsWith(".svg")) return "image/svg+xml";
        return "image/jpeg";
    }

    private Uri contentUri() {
        return FileProvider.getUriForFile(this, getPackageName() + ".fichiers", file);
    }

    @Override
    public boolean onCreateOptionsMenu(Menu menu) {
        getMenuInflater().inflate(R.menu.doc, menu);
        return true;
    }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        int id = item.getItemId();
        if (id == android.R.id.home) {
            finish();
            return true;
        }
        if (file == null) return super.onOptionsItemSelected(item);
        try {
            Uri u = contentUri();
            if (id == R.id.share) {
                Intent i = new Intent(Intent.ACTION_SEND).setType(mime()).putExtra(Intent.EXTRA_STREAM, u)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                i.setClipData(ClipData.newRawUri("", u));
                CharSequence t = getSupportActionBar() != null ? getSupportActionBar().getTitle() : null;
                if (t != null) i.putExtra(Intent.EXTRA_SUBJECT, t.toString());
                startActivity(Intent.createChooser(i, getString(R.string.doc_share)));
                return true;
            }
            if (id == R.id.openWith) {
                Intent i = new Intent(Intent.ACTION_VIEW).setDataAndType(u, mime())
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(i, getString(R.string.doc_open_with)));
                return true;
            }
        } catch (ActivityNotFoundException | IllegalArgumentException e) {
            Toast.makeText(this, R.string.no_app, Toast.LENGTH_SHORT).show();
            return true;
        }
        return super.onOptionsItemSelected(item);
    }

    @Override
    protected void onDestroy() {
        dead = true;
        worker.shutdownNow();
        if (web != null) {
            ViewGroup p = (ViewGroup) web.getParent();
            if (p != null) p.removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }
}
