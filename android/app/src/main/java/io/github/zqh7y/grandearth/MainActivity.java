package io.github.zqh7y.grandearth;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.DisplayCutout;
import android.view.RoundedCorner;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.IOException;
import java.io.InputStream;
import java.util.Collections;
import java.util.Locale;

/**
 * The whole game is one web page, index.html, put in the app's assets when the app is built. This screen shows it,
 * full screen, and hands the phone's Back button to it.
 *
 * The page fills the whole screen, edge to edge: under the notch and where the phone's bars would be (they are hidden;
 * a swipe from the edge shows them for a moment, over the game). The keyboard never makes the page smaller. Instead the
 * page is told, in CSS pixels, how far in from each edge its buttons must stand (the notch), how round the screen's
 * bottom corners are, and how tall the keyboard is while it is up, and it moves its own things out of their way.
 */
public class MainActivity extends Activity {

    // The page is served from this address, answered here from the assets: it is a normal secure page (its saved game
    // stays between versions of the app) and nothing goes to the network.
    private static final String HOST = "appassets.androidplatform.net";
    // #app: the page acts as an installed app. While something is open (a window, a sheet, a race, drawing), one step
    // waits in its history, so Back closes that; with nothing open, Back leaves the app.
    private static final String PAGE = "https://" + HOST + "/index.html#app";

    private WebView web;
    private float density = 1;
    // What the page is told (see edges()), in CSS pixels: the notch's room at each edge, the bottom corners' radius and
    // the keyboard's height. Read by the page from its own thread, so kept whole in one string.
    private volatile String edges = "{\"top\":0,\"right\":0,\"bottom\":0,\"left\":0,\"corner\":0,\"kb\":0}";

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        w.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);   // the screen stays on while you play
        density = getResources().getDisplayMetrics().density;
        edgeToEdge(w);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        root.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(root);
        watchEdges(root);
        hideBars();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                    // the saved game (cars, rolls, money) lives in the page's storage
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);                              // the game sizes its own text, as in the browser it was tested in
        s.setUserAgentString(s.getUserAgentString() + " GrandEarthApp/1");   // the page knows it is in the app
        web.addJavascriptInterface(new Edges(), "GrandEarthApp");            // only the game's own page is ever loaded here

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                try {
                    InputStream in = getAssets().open(path.substring(1));
                    return new WebResourceResponse(path.endsWith(".html") ? "text/html" : "application/octet-stream", "utf-8", in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.<String, String>emptyMap(), null);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u));   // any other address opens in the phone's browser
                } catch (ActivityNotFoundException e) {
                    // nothing can open it: stay in the game
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                sendEdges();                             // (the page also reads them itself as it starts)
            }
        });

        web.loadUrl(PAGE);
    }

    // The window reaches every edge of the screen and into the notch; the phone's bars, when a swipe shows them, are see
    // through over the game. The keyboard does not shrink the window: on Android 11 and newer the page is told how tall
    // it is; on older phones the window slides up to keep the idea box in view.
    @SuppressWarnings("deprecation")
    private void edgeToEdge(Window w) {
        if (Build.VERSION.SDK_INT >= 30) w.setDecorFitsSystemWindows(false);
        else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN);
        }
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) {
            w.setStatusBarContrastEnforced(false);
            w.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= 30
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
    }

    // Each time the notch, the bars or the keyboard change, the page is told; nothing here is moved or padded.
    @SuppressWarnings("deprecation")
    private void watchEdges(View root) {
        root.setOnApplyWindowInsetsListener((v, insets) -> {
            int left = 0, top = 0, right = 0, bottom = 0, kb = 0, corner = 0;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                left = i.left; top = i.top; right = i.right; bottom = i.bottom;
                kb = insets.getInsets(WindowInsets.Type.ime()).bottom;
            } else if (Build.VERSION.SDK_INT >= 28) {
                DisplayCutout c = insets.getDisplayCutout();
                if (c != null) { left = c.getSafeInsetLeft(); top = c.getSafeInsetTop(); right = c.getSafeInsetRight(); bottom = c.getSafeInsetBottom(); }
            }
            if (Build.VERSION.SDK_INT >= 31) {
                for (int pos : new int[] { RoundedCorner.POSITION_BOTTOM_LEFT, RoundedCorner.POSITION_BOTTOM_RIGHT }) {
                    RoundedCorner rc = insets.getRoundedCorner(pos);
                    if (rc != null) corner = Math.max(corner, rc.getRadius());
                }
            }
            edges = String.format(Locale.US, "{\"top\":%.1f,\"right\":%.1f,\"bottom\":%.1f,\"left\":%.1f,\"corner\":%.1f,\"kb\":%.1f}",
                    top / density, right / density, bottom / density, left / density, corner / density, kb / density);
            sendEdges();
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : insets.consumeSystemWindowInsets();   // the web view itself is never resized or padded by them
        });
    }

    private void sendEdges() {
        if (web != null) web.evaluateJavascript("window.grandEarthEdges && window.grandEarthEdges(" + edges + ")", null);
    }

    // The page asks for them as it starts, before its first picture.
    private class Edges {
        @JavascriptInterface
        public String edges() { return edges; }
    }

    // Full screen: the phone's bars stay hidden; a swipe from the edge shows them for a moment.
    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    // Back goes to the page first (it closes what is open); with nothing open, it leaves the app.
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    // Leaving the app hides the page: the game pauses a race and its sound sleeps till you are back.
    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            ((ViewGroup) web.getParent()).removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
