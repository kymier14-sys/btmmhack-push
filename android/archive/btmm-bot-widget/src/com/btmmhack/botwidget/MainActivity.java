package com.btmmhack.botwidget;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/** Simple control screen: start/stop live updates, open the bot page, add the widget. */
public class MainActivity extends Activity {
    private static final int COL_BG = 0xFF0B1220;
    private static final int COL_CARD = 0xFF101A2D;
    private static final int COL_TEXT = 0xFFE6EDF6;
    private static final int COL_DIM = 0xFF8AA0BD;
    private static final int COL_LINE = 0xFF1D2B44;
    private static final int COL_ACCENT = 0xFF4DA3FF;
    private static final int COL_BLUE_BTN = 0xFF17325A;

    private TextView statusView;
    private TextView serviceView;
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
        int p = dp(18);
        root.setPadding(p, p, p, dp(28));
        scroll.addView(root);
        setContentView(scroll);

        LinearLayout head = new LinearLayout(this);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.drawable.ic_company_logo);
        logo.setContentDescription("BTMMHACK logo");
        head.addView(logo, new LinearLayout.LayoutParams(dp(56), dp(49)));
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        tp.leftMargin = dp(10);
        head.addView(text("BTMM Bot Status", 24, COL_TEXT, true), tp);
        root.addView(head);
        LinearLayout.LayoutParams sp0 = wrapParams();
        sp0.topMargin = dp(4);
        TextView sub = text("NSDQ demo bot \u00b7 live, resizable home screen widget \u00b7 Market Maker dashboard style", 13, COL_DIM, false);
        sub.setLayoutParams(sp0);
        root.addView(sub);

        statusView = text("Loading...", 14, COL_TEXT, false);
        LinearLayout.LayoutParams sp = wrapParams();
        sp.topMargin = dp(14);
        statusView.setLayoutParams(sp);
        statusView.setLineSpacing(0f, 1.3f);
        statusView.setBackground(card());
        int cp = dp(12);
        statusView.setPadding(cp, cp, cp, cp);
        root.addView(statusView);

        serviceView = text("", 12, COL_DIM, false);
        LinearLayout.LayoutParams vp = wrapParams();
        vp.topMargin = dp(8);
        serviceView.setLayoutParams(vp);
        root.addView(serviceView);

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
                    BotStatusService.requestRefresh(app);
                    refreshUi();
                    return;
                }
                // No live service yet: fetch once on a worker thread, not on the UI thread.
                new Thread(new Runnable() {
                    @Override
                    public void run() {
                        Api.fetchOnce(app);
                        BotWidgetProvider.renderAll(app);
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
        root.addView(button("Open bot status page", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Api.PAGE_URL)));
                } catch (Exception ignored) {
                }
            }
        }));

        TextView help = text("How to use the widget\n\n"
                + "1. Tap Start live updates above. Allow notifications when Android asks.\n\n"
                + "2. Set battery use to Unrestricted: Settings > Apps > BTMM Bot Status > Battery > Unrestricted.\n\n"
                + "3. Long-press the home screen > Widgets > BTMM Bot Status > drag it to the home screen.\n\n"
                + "Tap the widget to open the status page. Tap \u21bb SYNC (pink cell) on the widget to refresh now.\n\n"
                + "Flatten: tap the FLATTEN cell (or its gold header) on the widget. A confirm dialog opens. Tap Flatten now to send a close command to the phone bot. It closes the NSDQ demo position and cancels working NSDQ orders on the E8 SIM demo account only. When the bot is flat the cell shows FLAT and nothing is sent.\n\n"
                + "Resize the widget: long-press it, then drag the corner or edge handles. The table and text grow or shrink to fill the new size.\n\n"
                + "The widget layout follows the G-Labs Market Maker Dashboard screenshots (MQL5 product 58535): gold headers, blue symbol cell, colour-coded value cells.\n\n"
                + "The phone's runit service btmmhack-botstatus publishes the bot status every 10 s. "
                + "The widget reads it every 15 s.\n\n"
                + "Status page: " + Api.STATUS_URL + "\n\n"
                + "E8 SIM demo account only. No live orders. Not financial advice.", 13, COL_DIM, false);
        LinearLayout.LayoutParams hp = wrapParams();
        hp.topMargin = dp(16);
        help.setLayoutParams(hp);
        help.setLineSpacing(0f, 1.2f);
        root.addView(help);
    }

    private void startLive() {
        Api.prefs(this).edit().putBoolean(Api.K_WANT_LIVE, true).apply();
        askNotifications();
        BotStatusService.ensureRunning(this);
        BotStatusService.requestRefresh(this);
        refreshUi();
    }

    private void stopLive() {
        Api.prefs(this).edit().putBoolean(Api.K_WANT_LIVE, false).apply();
        stopService(new Intent(this, BotStatusService.class));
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
        Display d = Display.build(this);
        statusView.setText(d.summaryLong);
        statusView.setTextColor(d.stateColor);
        boolean want = Api.prefs(this).getBoolean(Api.K_WANT_LIVE, false);
        boolean running = BotStatusService.isRunning();
        serviceView.setText("Live updates: " + (running ? "ON" : "OFF") + (want ? " (wanted)" : "")
                + " \u00b7 poll every 15 s \u00b7 " + Api.STATUS_URL);
    }

    @Override
    protected void onResume() {
        super.onResume();
        handler.post(tick);
    }

    @Override
    protected void onPause() {
        super.onPause();
        handler.removeCallbacks(tick);
    }

    private TextView text(String s, int sp, int color, boolean bold) {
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
        g.setCornerRadius(dp(12));
        g.setColor(COL_CARD);
        g.setStroke(dp(1), COL_LINE);
        return g;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setTextColor(primary ? COL_BG : COL_TEXT);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(primary ? COL_ACCENT : COL_BLUE_BTN);
        if (!primary) g.setStroke(dp(1), 0xFF2B4E82);
        b.setBackground(g);
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = wrapParams();
        lp.topMargin = dp(10);
        b.setLayoutParams(lp);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
