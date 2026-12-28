package app.okmanager.mobile;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.UiModeManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.graphics.Insets;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewTreeObserver;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Shows the web app that is packed into the APK. The page itself reaches no network: PcLink talks to the PC for it. */
public final class MainActivity extends Activity implements PcLink.Host {
    /** What a notification asks for: the run that is going on, or the page of past runs; of one PC. */
    static final String SHOW_RUN = "app.okmanager.mobile.RUN", SHOW_RESULTS = "app.okmanager.mobile.RUNS", PC = "pc";

    /** Reserved by Google for pages served from inside an app. A real origin is needed for JavaScript modules. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final int OLDEST_WEBVIEW = 88;
    private static final long LONGEST_SPLASH_MS = 3000;

    private static final Map<String, String> TYPES = Map.of(
            "html", "text/html", "css", "text/css", "js", "text/javascript", "svg", "image/svg+xml", "webp", "image/webp");

    private static volatile boolean inFront;

    private WebView web;
    private Store store;
    private PcLink pc;
    private String insets = "";
    private boolean drawn;
    private String wanted; // The tab a notification has asked for, until the page is there to show it.
    private volatile boolean cutOff;
    private volatile CountDownLatch asked;

    // What the page last said about the PC it shows.
    private String busyPc;
    private boolean busy;
    private Long offset;

    static boolean isInFront() {
        return inFront;
    }

    @Override
    @SuppressLint("SetJavaScriptEnabled") // Only the app's own page runs, and it never loads another.
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        store = new Store(this);
        cutOff = RunWatch.wasCutOff(store) | PlanAlarm.wasMissed(store); // Both, so neither is said again.
        store.setWatching(RunWatch.isWatching());
        // Ending an app by force also cancels what it had planned.
        RunCheck.schedule(this, store.isOn("notify"));
        PlanAlarm.renew(this, store);
        if (saved == null) wanted = tabFor(getIntent()); // Not again when Android only builds the window anew.
        colourWindow();
        int version = webViewVersion();
        if (version < OLDEST_WEBVIEW) {
            explainOldWebView(version);
            return;
        }

        pc = new PcLink(this, store, this);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.setBackgroundColor(themed().getColor(R.color.field));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new Client());
        setContentView(web);
        drawBehindSystemBars();
        holdSplashUntilDrawn();

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        web.loadUrl("https://" + HOST + "/index.html");
    }

    // ---- In front or not: a run goes on without the app, and is watched by a service then ----

    @Override
    protected void onResume() {
        super.onResume();
        inFront = true;
        long held = RunWatch.heldFor();
        if (held > 0) store.setHeld(held);
        cutOff |= store.wasHeldLong();
        RunWatch.stop(this);
        Results.clear(this);
        // Not before the page is there. It asks by itself when it starts.
        if (web != null) web.evaluateJavascript("window.okHere ? okHere(" + cutOff + ") : false", heard -> { if ("true".equals(heard)) cutOff = false; });
    }

    @Override
    protected void onPause() {
        inFront = false;
        if (busyPc != null && offset != null) store.sawUntil(busyPc, System.currentTimeMillis() + offset);
        if (busyPc != null && busy && store.isOn("notify") && Results.areAllowed(this)) RunWatch.start(this, busyPc);
        super.onPause();
    }

    @Override
    public void busy(String pc, boolean on, Long offset) {
        runOnUiThread(() -> {
            busyPc = pc;
            busy = on;
            this.offset = offset;
            keepScreenOn();
        });
    }

    private void keepScreenOn() {
        if (busy && store.isOn("awake")) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** A notification was tapped while the app is there already. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        wanted = tabFor(intent);
        showWanted();
    }

    /** Other apps can start this one with anything they like, so only a PC that is paired counts. */
    private String tabFor(Intent intent) {
        String tab = SHOW_RUN.equals(intent.getAction()) ? "home" : SHOW_RESULTS.equals(intent.getAction()) ? "runs" : null;
        Store.Pc pc = tab == null ? null : store.find(String.valueOf(intent.getStringExtra(PC)));
        if (pc == null) return null;
        store.use(pc.id);
        return tab;
    }

    private void showWanted() {
        if (web == null || wanted == null) return;
        web.evaluateJavascript("window.okShow && okShow('" + wanted + "', '" + store.current() + "')", null);
        wanted = null;
    }

    // ---- What the user chooses on the 设置 page ----

    /** Waits for the answer to Android's own question, so not for the thread that draws. */
    @Override
    public boolean mayNotify() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            CountDownLatch answer = asked = new CountDownLatch(1);
            long start = SystemClock.elapsedRealtime();
            runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1));
            try {
                answer.await(2, TimeUnit.MINUTES);
            } catch (InterruptedException stopped) {
                return false;
            }
            // Refused for good in the past, Android answers without asking. Then only its settings can change that.
            if (!Results.areAllowed(this) && SystemClock.elapsedRealtime() - start < 500) openNotificationSettings();
        } else if (!Results.areAllowed(this)) openNotificationSettings();
        return Results.areAllowed(this);
    }

    @Override
    public void onRequestPermissionsResult(int request, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(request, permissions, results);
        if (asked != null) asked.countDown();
    }

    private void openNotificationSettings() {
        startActivity(new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, getPackageName()));
    }

    @Override
    public boolean open(Uri address) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, address));
            return true;
        } catch (ActivityNotFoundException noBrowser) {
            return false;
        }
    }

    /** Where the phone keeps what this app may do. Many makers have the switch to start by itself on the page of the app. */
    @Override
    @SuppressLint("BatteryLife") // It is there to go on watching a run, and only when the user asks for that.
    public void openSettings(String what) {
        Uri app = Uri.fromParts("package", getPackageName(), null);
        Intent details = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app);
        try {
            if (what.equals("pop")) openNotificationSettings();
            else startActivity(what.equals("stay") ? new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, app)
                    : what.equals("battery") ? new Intent(Intent.ACTION_POWER_USAGE_SUMMARY) : details);
        } catch (ActivityNotFoundException | SecurityException noSuchPage) {
            startActivity(details); // Every phone has this one.
        }
    }

    @Override
    public boolean wasCutOff() {
        boolean was = cutOff;
        cutOff = false;
        return was;
    }

    @Override
    public void chosen() {
        runOnUiThread(() -> {
            keepScreenOn();
            // From Android 12 on this also gives the start screen its colour.
            if (Build.VERSION.SDK_INT >= 31) getSystemService(UiModeManager.class).setApplicationNightMode(
                    store.theme().equals("light") ? UiModeManager.MODE_NIGHT_NO : store.theme().equals("dark") ? UiModeManager.MODE_NIGHT_YES : UiModeManager.MODE_NIGHT_AUTO);
            recolour();
        });
    }

    // ---- Back: the page closes what is open or returns to its first tab, and only then the app steps aside ----

    /** Before Android 13. From then on the callback registered in onCreate is used and this is never called. */
    @Override
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        back();
    }

    private void back() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("window.okBack ? okBack() : false", handled -> {
            if (!"true".equals(handled)) moveTaskToBack(true);
        });
    }

    // ---- Screen ----

    @SuppressWarnings("deprecation") // The older calls are for Android 8 to 10.
    private void drawBehindSystemBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
        } else {
            web.setSystemUiVisibility(web.getSystemUiVisibility() | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        // The page keeps its text clear of the bars and the camera hole.
        web.setOnApplyWindowInsetsListener((view, all) -> {
            int left, top, right, bottom, keyboard;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets bars = all.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                left = bars.left; top = bars.top; right = bars.right; bottom = bars.bottom;
                keyboard = all.getInsets(WindowInsets.Type.ime()).bottom;
            } else {
                left = all.getSystemWindowInsetLeft(); top = all.getSystemWindowInsetTop();
                right = all.getSystemWindowInsetRight(); keyboard = all.getSystemWindowInsetBottom();
                bottom = Math.min(keyboard, all.getStableInsetBottom());
            }
            float density = getResources().getDisplayMetrics().density;
            insets = String.format(Locale.ROOT, "for(const[k,v]of Object.entries({left:%.1f,top:%.1f,right:%.1f,bottom:%.1f,keyboard:%.1f}))"
                    + "root.style.setProperty('--inset-'+k,v+'px')", left / density, top / density, right / density, bottom / density, keyboard / density);
            tellPage();
            return all;
        });
    }

    /** What an older WebView does not find out by itself: light or dark, and how much room the system bars take. */
    private void tellPage() {
        String theme = isLight() ? "light" : "dark";
        web.evaluateJavascript("(root=>{root.dataset.theme='" + theme + "';" + insets + "})(document.documentElement)", null);
    }

    /** Light and dark change in place: reloading would throw the user back to the first page. */
    @Override
    public void onConfigurationChanged(Configuration changed) {
        super.onConfigurationChanged(changed);
        recolour();
    }

    /** Gives light or dark colours, as the user chose, or as the phone is right now. */
    private Context themed() {
        String theme = store.theme();
        int phone = Resources.getSystem().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        Configuration own = new Configuration(getResources().getConfiguration());
        own.uiMode = own.uiMode & ~Configuration.UI_MODE_NIGHT_MASK
                | (theme.equals("light") ? Configuration.UI_MODE_NIGHT_NO : theme.equals("dark") ? Configuration.UI_MODE_NIGHT_YES : phone);
        return createConfigurationContext(own);
    }

    private boolean isLight() {
        return themed().getResources().getBoolean(R.bool.light);
    }

    private void colourWindow() {
        getWindow().setBackgroundDrawable(new ColorDrawable(themed().getColor(R.color.field)));
        colourSystemBars();
    }

    private void recolour() {
        colourWindow();
        if (web == null) return;
        web.setBackgroundColor(themed().getColor(R.color.field));
        tellPage();
    }

    @SuppressWarnings("deprecation") // The older flags are for Android 8 to 10.
    private void colourSystemBars() {
        boolean light = isLight();
        View decor = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            int both = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            WindowInsetsController bars = getWindow().getInsetsController(); // There since getDecorView above, before anything is shown.
            // The top of every page is blue, the bar at the bottom is not.
            if (bars != null) bars.setSystemBarsAppearance(light ? WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS : 0, both);
        } else {
            int both = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            int others = decor.getSystemUiVisibility() & ~both;
            decor.setSystemUiVisibility(light ? others | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : others);
        }
    }

    /** Keeps the start screen up until the page is there, so the app never flashes empty. */
    private void holdSplashUntilDrawn() {
        web.postDelayed(() -> drawn = true, LONGEST_SPLASH_MS);
        web.getViewTreeObserver().addOnPreDrawListener(new ViewTreeObserver.OnPreDrawListener() {
            @Override
            public boolean onPreDraw() {
                if (drawn) web.getViewTreeObserver().removeOnPreDrawListener(this);
                return drawn;
            }
        });
    }

    private final class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if (HOST.equals(url.getHost()) && path != null) {
                if (path.startsWith("/pc/")) {
                    return new WebResourceResponse("application/json", "utf-8", 200, "OK", Map.of("Cache-Control", "no-store"),
                            pc.answer(path.substring(4), request.getRequestHeaders().get("X-Body")));
                }
                String type = TYPES.get(path.substring(path.lastIndexOf('.') + 1));
                try {
                    if (type != null) return new WebResourceResponse(type, "utf-8", getAssets().open("web" + path));
                } catch (IOException missing) {
                    // Answered below.
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return true; // There is only this one page.
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            tellPage();
            showWanted();
            view.postVisualStateCallback(0, new WebView.VisualStateCallback() {
                @Override
                public void onComplete(long id) {
                    drawn = true;
                    view.invalidate();
                }
            });
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate(); // Android may reclaim the page's memory in the background; without this the app would crash.
            return true;
        }
    }

    // ---- Old phones ----

    private static int webViewVersion() {
        PackageInfo info = WebView.getCurrentWebViewPackage();
        if (info == null || info.versionName == null) return 0;
        try {
            return Integer.parseInt(info.versionName.split("\\.")[0]);
        } catch (NumberFormatException unusual) {
            return OLDEST_WEBVIEW; // A vendor's own numbering: let it try.
        }
    }

    private void explainOldWebView(int version) {
        Context words = store.speaking(this);
        TextView message = new TextView(this);
        message.setText(version > 0 ? words.getString(R.string.old_webview, version) : words.getString(R.string.no_webview));
        message.setTextSize(18);
        message.setTextColor(getColor(android.R.color.white)); // On the blue of the window.
        message.setGravity(Gravity.CENTER);
        int space = Math.round(32 * getResources().getDisplayMetrics().density);
        message.setPadding(space, space, space, space);
        setContentView(message);
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
