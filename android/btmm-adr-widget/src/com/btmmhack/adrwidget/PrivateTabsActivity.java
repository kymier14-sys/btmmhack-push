package com.btmmhack.adrwidget;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebViewDatabase;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Private tabs folder (v3.47). Every page opened from a widget, an overlay card, the AI
 * Desk pages or an alert notification opens here instead of Chrome, so no Chrome tab is
 * added. Chrome does not let other apps open Incognito tabs or create Chrome tab groups,
 * so the app keeps its own private browser: all pages are tabs in one folder (the tab list
 * on the "Tabs" button). "Clear all" deletes the whole folder at once; when the folder is
 * empty the next page tap starts (creates) it again. Nothing is saved: cookies, cache,
 * history and site data are cleared when the screen closes or Clear all is tapped. The
 * folder list itself (title + URL per tab) stays in the app prefs until Clear all. The
 * screen is kept out of the recent apps list. Research pages only: no orders.
 */
public class PrivateTabsActivity extends Activity {
    static final String EXTRA_URL = "com.btmmhack.adrwidget.PT_URL";
    static final String EXTRA_FOLDER = "com.btmmhack.adrwidget.PT_FOLDER";
    private static final String K_TABS = "ptabs_json";

    private static final int COL_BG = 0xFF0B1220;
    private static final int COL_CARD = 0xFF101A2D;
    private static final int COL_TEXT = 0xFFE6EDF6;
    private static final int COL_DIM = 0xFF8AA0BD;
    private static final int COL_LINE = 0xFF1D2B44;
    private static final int COL_ACCENT = 0xFF4DA3FF;
    private static final int COL_BLUE_BTN = 0xFF17325A;
    private static final int COL_BTN_LINE = 0xFF2B4E82;
    private static final int COL_DEL_BG = 0xFF4A1D24;
    private static final int COL_DEL_LINE = 0xFF8A3A44;
    private static final int COL_DEL_TEXT = 0xFFFF9AA6;

    /** WebView data folder suffix: set once per process, before any WebView exists (API 28+). */
    private static boolean suffixSet = false;

    private PrivateTabs folder = new PrivateTabs();
    /** Selected tab index; -1 when the folder is empty. */
    private int current = -1;
    /** True: the folder list (tab list) is shown; false: the selected tab page is shown. */
    private boolean folderView = true;
    /** URL loaded in the WebView (null after a clear or when the WebView must load again). */
    private String loadedUrl = null;

    private Button leftBtn;
    private TextView titleView;
    private Button clearBtn;
    private FrameLayout content;
    private ScrollView folderScroll;
    private LinearLayout folderList;
    private WebView web;

    /** Opens a page in the private folder (from a widget, overlay card, AI Desk page or notification). */
    static void open(Context c, String url) {
        if (c == null || url == null || url.length() == 0) return;
        Intent i = new Intent(c, PrivateTabsActivity.class);
        i.putExtra(EXTRA_URL, url);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    /** Number of tabs in the saved private folder (0 when the folder is empty or the JSON is bad). */
    static int tabCount(Context c) {
        if (c == null) return 0;
        try {
            return PrivateTabs.fromJson(Api.prefs(c).getString(K_TABS, "")).size();
        } catch (Exception e) {
            return 0;
        }
    }

    /** Opens the private folder list (the tab list). */
    static void openFolder(Context c) {
        if (c == null) return;
        Intent i = new Intent(c, PrivateTabsActivity.class);
        i.putExtra(EXTRA_FOLDER, true);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 28 && !suffixSet) {
            suffixSet = true;
            try {
                WebView.setDataDirectorySuffix("private_tabs");
            } catch (Exception ignored) {
            }
        }
        buildUi();
        loadFolder();
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIntent(intent);
    }

    private void handleIntent(Intent intent) {
        String url = intent != null ? intent.getStringExtra(EXTRA_URL) : null;
        if (url != null && url.length() > 0) {
            openFromLink(url);
            return;
        }
        folderView = true;
        render();
    }

    /** Opens a page from a link tap: focus its tab or add it to the folder, then show it. */
    private void openFromLink(String url) {
        int idx = folder.addOrFocus(url);
        if (idx < 0) {
            render();
            return;
        }
        saveFolder();
        current = idx;
        folderView = false;
        render();
        loadCurrent(false);
        Diag.log(this, "ptabs", "open path=" + PrivateTabs.pathLabel(url) + " tabs=" + folder.size());
    }

    // ---------- top bar and views ----------

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(COL_BG);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(COL_BG);
        int bp = dp(6);
        bar.setPadding(dp(8), bp, dp(8), bp);

        leftBtn = makeButton("Tabs", COL_BLUE_BTN, COL_BTN_LINE, COL_TEXT, 13, null);
        leftBtn.setAllCaps(false);
        leftBtn.setMinWidth(0);
        leftBtn.setMinimumWidth(0);
        leftBtn.setPadding(dp(10), dp(6), dp(10), dp(6));
        bar.addView(leftBtn);

        titleView = text("Private folder", 15, COL_TEXT, true);
        titleView.setSingleLine(true);
        titleView.setEllipsize(TextUtils.TruncateAt.END);
        titleView.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        tlp.leftMargin = dp(6);
        tlp.rightMargin = dp(6);
        titleView.setLayoutParams(tlp);
        bar.addView(titleView);

        clearBtn = makeButton("Clear all", COL_DEL_BG, COL_DEL_LINE, COL_DEL_TEXT, 13, null);
        clearBtn.setAllCaps(false);
        clearBtn.setMinWidth(0);
        clearBtn.setMinimumWidth(0);
        clearBtn.setPadding(dp(10), dp(6), dp(10), dp(6));
        bar.addView(clearBtn);

        root.addView(bar, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        View line = new View(this);
        line.setBackgroundColor(COL_LINE);
        root.addView(line, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(1)));

        content = new FrameLayout(this);
        content.setBackgroundColor(COL_BG);
        root.addView(content, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));

        folderScroll = new ScrollView(this);
        folderScroll.setBackgroundColor(COL_BG);
        folderScroll.setFillViewport(true);
        folderList = new LinearLayout(this);
        folderList.setOrientation(LinearLayout.VERTICAL);
        int p = dp(14);
        folderList.setPadding(p, p, p, dp(28));
        folderScroll.addView(folderList, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT));
        content.addView(folderScroll, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
    }

    private void render() {
        PrivateTabs.Tab cur = folder.get(current);
        if (folderView || cur == null) {
            folderView = true;
            if (web != null) web.setVisibility(View.GONE);
            folderScroll.setVisibility(View.VISIBLE);
            renderTop(cur, true);
            renderFolderList();
        } else {
            if (web != null) web.setVisibility(View.VISIBLE);
            folderScroll.setVisibility(View.GONE);
            renderTop(cur, false);
        }
    }

    private void renderTop(final PrivateTabs.Tab cur, boolean list) {
        if (list) {
            titleView.setText("Private folder");
            if (folder.isEmpty()) {
                leftBtn.setText("Done");
                leftBtn.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        Haptic.tick(PrivateTabsActivity.this);
                        finish();
                    }
                });
            } else {
                leftBtn.setText("\u2039 Back");
                leftBtn.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        Haptic.tick(PrivateTabsActivity.this);
                        folderView = false;
                        render();
                    }
                });
            }
        } else {
            titleView.setText(cur != null ? cur.title : "Private folder");
            leftBtn.setText("Tabs \u00b7 " + folder.size());
            leftBtn.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Haptic.tick(PrivateTabsActivity.this);
                    folderView = true;
                    render();
                }
            });
        }
        boolean has = !folder.isEmpty();
        clearBtn.setEnabled(has);
        clearBtn.setAlpha(has ? 1f : 0.4f);
        clearBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (folder.isEmpty()) return;
                Haptic.tick(PrivateTabsActivity.this);
                clearAll();
            }
        });
    }

    private void renderFolderList() {
        folderList.removeAllViews();
        int cp = dp(12);

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.VERTICAL);
        head.setBackground(card());
        head.setPadding(cp, cp, cp, cp);
        head.addView(text("Private folder", 18, COL_TEXT, true));
        LinearLayout.LayoutParams sp = wrap();
        sp.topMargin = dp(2);
        TextView cnt = text(folder.size() + (folder.size() == 1 ? " tab" : " tabs") + " \u00b7 private tabs in this app", 12, COL_DIM, false);
        cnt.setLayoutParams(sp);
        head.addView(cnt);
        LinearLayout.LayoutParams np = wrap();
        np.topMargin = dp(6);
        TextView note = text("Pages from widgets, overlay cards, AI Desk pages and alerts collect here. Nothing is saved: no history, cookies or cache after you leave. Clear all deletes the folder; the next page starts it again.", 12, COL_DIM, false);
        note.setLayoutParams(np);
        note.setLineSpacing(0f, 1.2f);
        head.addView(note);
        folderList.addView(head, wrap());

        if (folder.isEmpty()) {
            LinearLayout empty = new LinearLayout(this);
            empty.setOrientation(LinearLayout.VERTICAL);
            empty.setBackground(card());
            empty.setPadding(cp, cp, cp, cp);
            LinearLayout.LayoutParams elp = wrap();
            elp.topMargin = dp(10);
            empty.addView(text("Folder is empty", 15, COL_TEXT, true));
            LinearLayout.LayoutParams ep = wrap();
            ep.topMargin = dp(4);
            TextView et = text("Tap a widget, an overlay card or an AI Desk page. A new private folder starts with the first page.", 13, COL_DIM, false);
            et.setLayoutParams(ep);
            et.setLineSpacing(0f, 1.2f);
            empty.addView(et);
            folderList.addView(empty, elp);
            return;
        }

        for (int i = 0; i < folder.size(); i++) {
            final int idx = i;
            final PrivateTabs.Tab t = folder.get(i);
            LinearLayout row = new LinearLayout(this);
            row.setOrientation(LinearLayout.HORIZONTAL);
            row.setGravity(Gravity.CENTER_VERTICAL);
            row.setBackground(card());
            row.setPadding(cp, dp(10), dp(8), dp(10));
            row.setClickable(true);
            LinearLayout.LayoutParams rlp = wrap();
            rlp.topMargin = dp(8);
            row.setLayoutParams(rlp);

            LinearLayout col = new LinearLayout(this);
            col.setOrientation(LinearLayout.VERTICAL);
            col.setLayoutParams(new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));
            String title = t.title + (i == current ? "  \u00b7 open" : "");
            TextView tv = text(title, 15, i == current ? COL_ACCENT : COL_TEXT, true);
            tv.setSingleLine(true);
            tv.setEllipsize(TextUtils.TruncateAt.END);
            col.addView(tv);
            LinearLayout.LayoutParams pp = wrap();
            pp.topMargin = dp(2);
            TextView path = text(PrivateTabs.pathLabel(t.url), 12, COL_DIM, false);
            path.setLayoutParams(pp);
            path.setSingleLine(true);
            path.setEllipsize(TextUtils.TruncateAt.END);
            col.addView(path);
            row.addView(col);

            Button x = makeButton("\u2715", COL_DEL_BG, COL_DEL_LINE, COL_DEL_TEXT, 15, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Haptic.tick(PrivateTabsActivity.this);
                    closeTab(idx);
                }
            });
            x.setAllCaps(false);
            x.setMinWidth(0);
            x.setMinimumWidth(0);
            x.setPadding(dp(12), dp(6), dp(12), dp(6));
            LinearLayout.LayoutParams xlp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            xlp.leftMargin = dp(8);
            x.setLayoutParams(xlp);
            row.addView(x);

            row.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Haptic.tick(PrivateTabsActivity.this);
                    openTab(idx);
                }
            });
            folderList.addView(row);
        }

        LinearLayout.LayoutParams flp = wrap();
        flp.topMargin = dp(10);
        TextView foot = text("Tap a tab to open it \u00b7 \u2715 closes one tab \u00b7 Clear all (top right) deletes the whole folder.", 12, COL_DIM, false);
        foot.setLayoutParams(flp);
        foot.setLineSpacing(0f, 1.2f);
        folderList.addView(foot);
    }

    // ---------- folder actions ----------

    private void openTab(int idx) {
        if (folder.get(idx) == null) return;
        current = idx;
        folderView = false;
        render();
        loadCurrent(false);
    }

    private void closeTab(int idx) {
        String url = folder.remove(idx);
        if (url == null) return;
        if (folder.isEmpty()) {
            current = -1;
            loadedUrl = null;
            saveFolder();
            clearWebData();
            if (web != null) web.loadUrl("about:blank");
            folderView = true;
            render();
            Diag.log(this, "ptabs", "close path=" + PrivateTabs.pathLabel(url) + " left=0");
            return;
        }
        if (current == idx) {
            if (current >= folder.size()) current = folder.size() - 1;
            loadedUrl = null;
        } else if (current > idx) {
            current--;
        }
        saveFolder();
        render();
        if (!folderView && current >= 0) loadCurrent(false);
        Diag.log(this, "ptabs", "close path=" + PrivateTabs.pathLabel(url) + " left=" + folder.size());
    }

    /** Bulk delete: empties the folder, clears the private browsing data; the next page starts it again. */
    private void clearAll() {
        int n = folder.size();
        if (n == 0) return;
        folder.clear();
        current = -1;
        loadedUrl = null;
        saveFolder();
        clearWebData();
        if (web != null) web.loadUrl("about:blank");
        folderView = true;
        render();
        Diag.log(this, "ptabs", "clear removed=" + n);
        try {
            Toast.makeText(getApplicationContext(), "Private folder cleared", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
    }

    private void saveFolder() {
        SharedPreferences.Editor ed = Api.prefs(this).edit();
        if (folder.isEmpty()) ed.remove(K_TABS);
        else ed.putString(K_TABS, folder.toJson());
        ed.apply();
    }

    private void loadFolder() {
        folder = PrivateTabs.fromJson(Api.prefs(this).getString(K_TABS, null));
    }

    // ---------- private WebView ----------

    private static boolean isWebUrl(String url) {
        if (url == null) return false;
        String u = url.toLowerCase();
        return u.startsWith("http://") || u.startsWith("https://");
    }

    private void loadCurrent(boolean force) {
        PrivateTabs.Tab t = folder.get(current);
        if (t == null) return;
        ensureWeb();
        web.setVisibility(View.VISIBLE);
        folderScroll.setVisibility(View.GONE);
        if (force || loadedUrl == null || !loadedUrl.equals(t.url)) {
            loadedUrl = t.url;
            web.loadUrl(t.url);
        }
        titleView.setText(t.title);
    }

    private void ensureWeb() {
        if (web != null) return;
        WebView w = new WebView(this);
        w.setBackgroundColor(COL_BG);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(false);
        s.setSaveFormData(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setJavaScriptCanOpenWindowsAutomatically(true);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(false);
            cm.setAcceptThirdPartyCookies(w, false);
        } catch (Exception ignored) {
        }
        w.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isWebUrl(request.getUrl() != null ? request.getUrl().toString() : null);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return !isWebUrl(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                if (url != null && isWebUrl(url)) onNavigated(url);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                PrivateTabs.Tab t = folder.get(current);
                if (t != null && !folderView) titleView.setText(t.title);
            }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onReceivedTitle(WebView view, String title) {
                PrivateTabs.Tab t = folder.get(current);
                if (t == null) return;
                String old = t.title;
                folder.setTitle(current, title);
                if (!t.title.equals(old)) {
                    saveFolder();
                    if (!folderView) titleView.setText(t.title);
                }
            }
        });
        web = w;
        content.addView(w, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    /** A tab navigated (link inside the page, or a redirect): keep its URL and title in the folder. */
    private void onNavigated(String url) {
        PrivateTabs.Tab t = folder.get(current);
        if (t == null || t.url.equals(url)) return;
        current = folder.retarget(current, url);
        PrivateTabs.Tab nt = folder.get(current);
        loadedUrl = nt != null ? nt.url : loadedUrl;
        saveFolder();
        if (!folderView && nt != null) titleView.setText(nt.title);
        Diag.log(this, "ptabs", "nav path=" + PrivateTabs.pathLabel(url) + " tabs=" + folder.size());
    }

    /** Clears all private browsing data of the WebView (cookies, cache, history, site data, form data). */
    private void clearWebData() {
        try {
            WebStorage.getInstance().deleteAllData();
        } catch (Exception ignored) {
        }
        try {
            CookieManager cm = CookieManager.getInstance();
            cm.removeAllCookies(null);
            cm.removeSessionCookies(null);
        } catch (Exception ignored) {
        }
        try {
            WebViewDatabase.getInstance(this).clearFormData();
            WebViewDatabase.getInstance(this).clearHttpAuthUsernamePassword();
        } catch (Exception ignored) {
        }
        if (web != null) {
            try {
                web.stopLoading();
                web.clearHistory();
                web.clearCache(true);
                web.clearSslPreferences();
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        try {
            saveFolder();
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onBackPressed() {
        if (!folderView) {
            if (web != null && web.canGoBack()) {
                web.goBack();
                return;
            }
            finish();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        try {
            saveFolder();
        } catch (Exception ignored) {
        }
        clearWebData();
        if (web != null) {
            try {
                if (web.getParent() instanceof FrameLayout) ((FrameLayout) web.getParent()).removeView(web);
                web.destroy();
            } catch (Exception ignored) {
            }
            web = null;
        }
    }

    // ---------- small UI helpers ----------

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private LinearLayout.LayoutParams wrap() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private GradientDrawable card() {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(12));
        g.setColor(COL_CARD);
        g.setStroke(dp(1), COL_LINE);
        return g;
    }

    private Button makeButton(String label, int bg, int stroke, int textColor, int sp, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(sp);
        b.setTextColor(textColor);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(bg);
        if (stroke != 0) g.setStroke(dp(1), stroke);
        b.setBackground(g);
        b.setOnClickListener(l);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
