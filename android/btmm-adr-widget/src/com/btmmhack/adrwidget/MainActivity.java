package com.btmmhack.adrwidget;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * Main control screen: start/stop live updates, AI Desk button, floating
 * overlay widgets, page links, add the widgets, and the help cards.
 * v3.72: the screen follows the web card look (deep violet page, violet cards,
 * pill buttons with the violet to pink gradient, small uppercase section
 * titles) and the help text is split into titled cards with paragraphs and
 * bullet lists (HelpContent).
 */
public class MainActivity extends Activity {
    // v3.72: same palette as the web pages (alerts/ui_theme.mjs).
    private static final int COL_BG = 0xFF0D0B18;
    private static final int COL_CARD = 0xFF18142B;
    private static final int COL_TEXT = 0xFFF1EEFF;
    private static final int COL_DIM = 0xFFA79FC8;
    private static final int COL_FAINT = 0xFF8E86AC;
    private static final int COL_LINE = 0xFF2C2547;
    private static final int COL_BTN = 0xFF221C3A;
    private static final int COL_BTN_LINE = 0xFF3A3160;
    private static final int COL_VIOLET = 0xFF8B5CF6;
    private static final int COL_PINK = 0xFFEC4899;

    private TextView statusView;
    private TextView serviceView;
    private TextView deskView;
    private TextView overlayView;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            refreshUi();
            handler.postDelayed(this, 2000L);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(COL_BG);
        scroll.setFillViewport(true);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(16), dp(18), dp(16), dp(32));
        scroll.addView(root);
        setContentView(scroll);

        // Header: logo, BTMMHACK brand, title, short intro, disclaimer chip and data line.
        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_company_logo);
        logo.setContentDescription("BTMMHACK logo");
        head.addView(logo, new LinearLayout.LayoutParams(dp(52), dp(45)));
        LinearLayout titles = new LinearLayout(this);
        titles.setOrientation(LinearLayout.VERTICAL);
        TextView brand = text("BTMMHACK", 10.5f, COL_TEXT, true);
        brand.setLetterSpacing(0.14f);
        SpannableStringBuilder bs = new SpannableStringBuilder("BTMMHACK");
        bs.setSpan(new ForegroundColorSpan(COL_PINK), 4, 8, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        brand.setText(bs);
        titles.addView(brand);
        titles.addView(text("BTMM 3x ADR", 23, COL_TEXT, true));
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tlp.leftMargin = dp(10);
        head.addView(titles, tlp);
        root.addView(head);

        TextView sub = text("Eight live, resizable widgets for the BTMMHACK dashboard. Data comes from the phone server on this phone.", 13, COL_DIM, false);
        sub.setLineSpacing(0f, 1.4f);
        LinearLayout.LayoutParams sp0 = wrapParams();
        sp0.topMargin = dp(10);
        root.addView(sub, sp0);

        TextView chip = text("RESEARCH ONLY \u00b7 NOT FINANCIAL ADVICE", 10, COL_PINK, true);
        chip.setLetterSpacing(0.08f);
        chip.setBackground(pill());
        chip.setPadding(dp(12), dp(5), dp(12), dp(5));
        LinearLayout.LayoutParams clp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        clp.topMargin = dp(10);
        root.addView(chip, clp);

        TextView src = text("Server: http://127.0.0.1:8787 (Termux service btmmhack-server) \u00b7 pages /, /tracker, /news, /trade-plan, /mm-guide", 11.5f, COL_FAINT, false);
        src.setLineSpacing(0f, 1.35f);
        LinearLayout.LayoutParams sp1 = wrapParams();
        sp1.topMargin = dp(8);
        root.addView(src, sp1);

        section(root, "Status");
        LinearLayout statusCard = cardBox();
        statusView = text("Loading...", 13, COL_TEXT, false);
        statusView.setLineSpacing(0f, 1.45f);
        statusCard.addView(statusView, wrapParams());
        serviceView = text("", 11.5f, COL_FAINT, false);
        serviceView.setLineSpacing(0f, 1.4f);
        LinearLayout.LayoutParams svp = wrapParams();
        svp.topMargin = dp(8);
        statusCard.addView(serviceView, svp);
        root.addView(statusCard);

        section(root, "Live updates");
        root.addView(button("Start live updates", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                startLive();
            }
        }));
        root.addView(button("Stop live updates", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                stopLive();
            }
        }));
        root.addView(button("Refresh now", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                final Context app = getApplicationContext();
                final boolean want = Api.prefs(app).getBoolean(Api.K_WANT_LIVE, false);
                if (want) {
                    AdrStatusService.requestRefresh(app);
                    refreshUi();
                    return;
                }
                // No live service yet: fetch once on a worker thread, not on the UI thread.
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        Api.fetchOnce(app);
                        Api.fetchTradePlan(app);
                        Api.fetchChipSettings(app);
                        Api.fetchMmPlaybook(app);
                        AdrWidgetProvider.renderAll(app);
                        TradePlanWidgetProvider.renderAll(app);
                        MmPlaybookWidgetProvider.renderAll(app);
                        runOnUiThread(new Runnable() {
                            @Override
                            public void run() {
                                refreshUi();
                            }
                        });
                    }
                }).start();
            }
        }));

        // AI Desk overlay button (v3.34): the Option B sparkle pill over other apps + the AI DESK / DASHBOARDS menu.
        section(root, "AI Desk button");
        LinearLayout deskCard = cardBox();
        deskView = text("", 13, COL_DIM, false);
        deskView.setLineSpacing(0f, 1.45f);
        deskCard.addView(deskView, wrapParams());
        root.addView(deskCard);
        root.addView(button("Show AI Desk button", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Api.prefs(MainActivity.this).edit().putBoolean(AiDesk.K_WANT, true).putBoolean(AiDesk.K_HIDDEN, false).apply();
                if (!Settings.canDrawOverlays(MainActivity.this)) {
                    // First time: ask for "Display over other apps"; on return onResume starts the button.
                    try {
                        startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignored) {
                    }
                    refreshUi();
                    return;
                }
                AiDeskService.ensureRunning(MainActivity.this);
                AiDeskService.show(MainActivity.this);
                refreshUi();
            }
        }));
        root.addView(button("Hide AI Desk button", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Api.prefs(MainActivity.this).edit().putBoolean(AiDesk.K_HIDDEN, true).apply();
                AiDeskService.hide(MainActivity.this);
                refreshUi();
            }
        }));
        // v3.55: Settings screen (answer card / page, default question + Change, LIVE voice mode, tap vibration).
        root.addView(button("Open Settings", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    startActivity(new Intent(MainActivity.this, SettingsActivity.class));
                } catch (Exception ignored) {
                }
            }
        }));

        // Floating widget overlay (v3.36; v3.38: up to 24 tabs, managed in the overlay widget dashboard): white edge tabs + slide-out widget cards over other apps.
        section(root, "Overlay widgets");
        LinearLayout overlayCard = cardBox();
        overlayView = text("", 13, COL_DIM, false);
        overlayView.setLineSpacing(0f, 1.45f);
        overlayCard.addView(overlayView, wrapParams());
        root.addView(overlayCard);
        root.addView(button("Open overlay widget dashboard", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    startActivity(new Intent(MainActivity.this, OverlayDashboardActivity.class));
                } catch (Exception ignored) {
                }
            }
        }));
        // v3.83: hide / show every floating tab at once (the slots stay on; the same way as Hide AI Desk button).
        root.addView(button("Show overlay tabs", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Api.prefs(MainActivity.this).edit().putBoolean(WidgetOverlay.K_HIDDEN, false).apply();
                if (!Settings.canDrawOverlays(MainActivity.this)) {
                    try {
                        startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
                    } catch (Exception ignored) {
                    }
                    refreshUi();
                    return;
                }
                WidgetOverlayService.showTabs(MainActivity.this);
                refreshUi();
            }
        }));
        root.addView(button("Hide overlay tabs", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                WidgetOverlayService.hideTabs(MainActivity.this);
                refreshUi();
            }
        }));

        section(root, "Pages");
        root.addView(button("Open Pages", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    startActivity(new Intent(MainActivity.this, PagesActivity.class));
                } catch (Exception ignored) {
                }
            }
        }));
        root.addView(button("Open 3x ADR dashboard", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    PrivateTabsActivity.open(MainActivity.this, Api.PAGE_URL);
                } catch (Exception ignored) {
                }
            }
        }));
        root.addView(button("Open private tabs (folder)", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    PrivateTabsActivity.openFolder(MainActivity.this);
                } catch (Exception ignored) {
                }
            }
        }));

        // v3.72: help as titled cards with paragraphs and bullets instead of one long text block.
        section(root, "Help");
        TextView hint = text("Guides for every widget, the floating cards, the AI Desk and the pages. Scroll down to read them.", 12.5f, COL_DIM, false);
        hint.setLineSpacing(0f, 1.4f);
        LinearLayout.LayoutParams hlp = wrapParams();
        hlp.bottomMargin = dp(2);
        root.addView(hint, hlp);
        addHelp(root);

        // The monitored pairs on the phone server follow the Pair Chart widgets on the home screen.
        ChartWidgetProvider.syncPairs(this);
    }

    private void startLive() {
        Api.prefs(this).edit().putBoolean(Api.K_WANT_LIVE, true).apply();
        askNotifications();
        AdrStatusService.ensureRunning(this);
        AdrStatusService.requestRefresh(this);
        refreshUi();
    }

    private void stopLive() {
        Api.prefs(this).edit().putBoolean(Api.K_WANT_LIVE, false).apply();
        if (WidgetOverlayService.activeCount(this) > 0) {
            // The 30 s data service also feeds the floating widget tabs; it stays on while a tab is on (v3.36 / v3.37).
            AdrStatusService.ensureRunning(this);
        } else {
            stopService(new Intent(this, AdrStatusService.class));
        }
        refreshUi();
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            try {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
            } catch (Exception ignored) {
            }
        }
    }

    private void refreshUi() {
        Tracker t = Api.current(this);
        Dash.Alerts a = Api.currentAlerts(this);
        ChartData.Charts c = Api.currentCharts(this);
        NewsData.News nw = Api.currentNews(this);
        TradePlan.Model tpm = Api.currentTradePlan(this);
        statusView.setText(t.summaryLong + "\n2 Page widget: Alerts " + a.state + " \u00b7 Tracker " + t.state
                + "\nPair Chart widget: " + c.state + " \u00b7 " + c.pairs.size() + " pairs \u00b7 merged " + ChartData.timeHM(c.builtAt)
                + "\nNews widget: " + nw.state + " \u00b7 " + nw.events.size() + " releases \u00b7 fetched " + NewsData.timeHM(nw.fetchedAt)
                + "\nTrade Plan widget: " + tpm.state + " \u00b7 step " + tpm.step + " / " + tpm.steps + " \u00b7 " + TradePlan.accountChip(tpm));
        boolean want = Api.prefs(this).getBoolean(Api.K_WANT_LIVE, false);
        boolean running = AdrStatusService.isRunning();
        serviceView.setText("Live updates: " + (running ? "ON" : "OFF") + (want ? " (wanted)" : "")
                + " \u00b7 poll every 30 s \u00b7 " + Api.STATUS_URL);
        boolean deskPerm = Settings.canDrawOverlays(this);
        boolean deskWant = Api.prefs(this).getBoolean(AiDesk.K_WANT, false);
        boolean deskHidden = Api.prefs(this).getBoolean(AiDesk.K_HIDDEN, false);
        boolean deskOn = AiDeskService.isRunning();
        SharedPreferences sp = Api.prefs(this);
        String setAns = DeskSettings.answers(sp.getString(DeskSettings.K_ANSWERS, DeskSettings.ANS_CARD));
        String setQ = DeskSettings.question(sp.getString(DeskSettings.K_QUESTION, DeskSettings.Q_CHANGE));
        String setLive = DeskSettings.live(sp.getString(DeskSettings.K_LIVE, DeskSettings.LIVE_PHONE));
        boolean setHap = DeskSettings.haptic(sp.getString(DeskSettings.K_HAPTIC, "on"));
        deskView.setText("AI Desk button: " + (deskHidden ? "HIDDEN (opens again with this app)" : deskOn ? "ON" : "OFF")
                + " \u00b7 overlay permission: " + (deskPerm ? "yes" : "NO")
                + "\nSettings: answer " + (DeskSettings.ANS_PAGE.equals(setAns) ? "/desk page" : "card over the app")
                + " \u00b7 question " + (DeskSettings.Q_FIXED.equals(setQ) ? "default only" : "default + Change")
                + " \u00b7 LIVE " + (DeskSettings.LIVE_GEMINI.equals(setLive) ? "Gemini Live" : "phone speech + TTS")
                + " \u00b7 vibration " + (setHap ? "on" : "off")
                + "\nFloats over any app: tap = AI DESK / DASHBOARDS / TRADE menu \u00b7 drag to move \u00b7 "
                + (deskWant && !deskPerm ? "tap Show AI Desk button to allow \u201cDisplay over other apps\u201d" : "research only, not financial advice"));
        deskView.setTextColor(deskOn && !deskHidden ? COL_TEXT : COL_DIM);

        // Floating widget overlay (v3.36 / v3.38: up to 24 tabs; add, edit and delete them in the overlay widget dashboard).
        int ovCount = WidgetOverlayService.activeCount(this);
        int ovOn = 0;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) if (WidgetOverlayService.isSlotOn(this, s)) ovOn++;
        boolean ovRun = WidgetOverlayService.isRunning();
        boolean ovHidden = WidgetOverlayService.isHidden(this);
        overlayView.setText("Overlay widgets: " + ovCount + " of " + WidgetOverlay.MAX_SLOTS + " tabs on"
                + WidgetOverlay.hiddenNote(ovHidden)
                + " \u00b7 overlay permission: " + (deskPerm ? "yes" : "NO")
                + (ovOn > ovCount ? " \u00b7 " + (ovOn - ovCount) + " waiting for a pair" : "")
                + (deskPerm && ovOn > 0 && !ovRun && !ovHidden ? " \u00b7 not on screen yet (tap the button below, then check the permission)" : "")
                + "\nTabs on the screen edge: add, edit or delete them in the overlay widget dashboard"
                + " \u00b7 card size Mini / 1x / 2x / 3x in Edit"
                + " \u00b7 Hide overlay tabs hides them all until the app opens again"
                + " \u00b7 tap a tab to open its card \u00b7 research only, not financial advice");
        overlayView.setTextColor(ovCount > 0 && ovRun && !ovHidden ? COL_TEXT : COL_DIM);
    }

    @Override
    protected void onResume() {
        super.onResume();
        // AI Desk button (v3.34): it comes back when the app opens (it was hidden with X or the Hide button).
        if (Api.prefs(this).getBoolean(AiDesk.K_WANT, false) && Settings.canDrawOverlays(this)) {
            if (Api.prefs(this).getBoolean(AiDesk.K_HIDDEN, false)) {
                Api.prefs(this).edit().putBoolean(AiDesk.K_HIDDEN, false).apply();
                AiDeskService.show(this);
            } else {
                AiDeskService.ensureRunning(this);
            }
        }
        // Floating widget tabs (v3.36 / v3.37): start the edge tabs again when the app opens (after a pair pick or the overlay permission).
        // v3.83: hidden tabs (Hide overlay tabs / the AI Desk HIDE TABS row) come back when the app opens, like the AI Desk button.
        if (WidgetOverlayService.isOn(this) && Settings.canDrawOverlays(this) && WidgetOverlayService.activeCount(this) > 0) {
            if (WidgetOverlayService.isHidden(this)) {
                Api.prefs(this).edit().putBoolean(WidgetOverlay.K_HIDDEN, false).apply();
            }
            AdrStatusService.ensureRunning(this);
            AdrStatusService.requestRefresh(this);
            WidgetOverlayService.ensureRunning(this);
            WidgetOverlayService.refreshTabsNow(this);
            ChartWidgetProvider.syncPairs(this);
        }
        handler.post(tick);
    }

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(tick);
    }

    private void section(LinearLayout root, String title) {
        TextView tv = text(title, 11, COL_DIM, true);
        tv.setAllCaps(true);
        tv.setLetterSpacing(0.12f);
        LinearLayout.LayoutParams lp = wrapParams();
        lp.topMargin = dp(22);
        root.addView(tv, lp);
    }

    private TextView text(String s, float sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private LinearLayout.LayoutParams wrapParams() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private GradientDrawable card() {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(16));
        g.setColor(COL_CARD);
        g.setStroke(dp(1), COL_LINE);
        return g;
    }

    /** Small pill shape for labels (same as the web page chips). */
    private GradientDrawable pill() {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(24));
        g.setColor(COL_BTN);
        g.setStroke(dp(1), COL_BTN_LINE);
        return g;
    }

    /** One rounded card with a small top gap. */
    private LinearLayout cardBox() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setBackground(card());
        int cp = dp(14);
        box.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams lp = wrapParams();
        lp.topMargin = dp(8);
        box.setLayoutParams(lp);
        return box;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(14.5f);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(primary ? 0xFFFFFFFF : COL_TEXT);
        GradientDrawable g;
        if (primary) {
            // Web card main button: violet to pink pill.
            g = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{COL_VIOLET, COL_PINK});
        } else {
            g = new GradientDrawable();
            g.setColor(COL_BTN);
            g.setStroke(dp(1), COL_BTN_LINE);
        }
        g.setCornerRadius(dp(24));
        b.setBackground(g);
        b.setStateListAnimator(null);
        b.setElevation(0f);
        int px = dp(18), py = dp(11);
        b.setPadding(px, py, px, py);
        b.setMinHeight(dp(46));
        b.setMinimumHeight(dp(46));
        b.setGravity(Gravity.CENTER);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = wrapParams();
        lp.topMargin = dp(8);
        b.setLayoutParams(lp);
        return b;
    }

    /** Builds the help cards from HelpContent.TEXT: "# " card title, "## " sub-title, "- " bullet, other line paragraph. */
    private void addHelp(LinearLayout root) {
        String body = HelpContent.TEXT.replace("{{PAGE_URL}}", Api.PAGE_URL);
        LinearLayout card = null;
        boolean first = true;
        for (String raw : body.split("\n")) {
            String line = raw.trim();
            if (line.length() == 0) continue;
            if (line.startsWith("# ")) {
                card = cardBox();
                root.addView(card);
                TextView title = text(line.substring(2), 15.5f, COL_TEXT, true);
                title.setLineSpacing(0f, 1.3f);
                card.addView(title, wrapParams());
                first = true;
                continue;
            }
            if (card == null) continue;
            boolean sub = line.startsWith("## ");
            boolean bullet = line.startsWith("- ");
            String s = sub ? line.substring(3) : bullet ? line.substring(2) : line;
            TextView tv = text(bullet ? "\u2022  " + s : s, 13, sub ? COL_TEXT : COL_DIM, sub);
            if (bullet) {
                SpannableStringBuilder sb = new SpannableStringBuilder("\u2022  " + s);
                sb.setSpan(new ForegroundColorSpan(COL_PINK), 0, 1, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
                tv.setText(sb);
            }
            tv.setLineSpacing(0f, 1.45f);
            LinearLayout.LayoutParams lp = wrapParams();
            lp.topMargin = first ? dp(8) : (sub ? dp(12) : (bullet ? dp(6) : dp(8)));
            if (bullet) tv.setPadding(dp(8), 0, 0, 0);
            card.addView(tv, lp);
            first = false;
        }
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
