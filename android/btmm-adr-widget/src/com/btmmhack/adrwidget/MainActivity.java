package com.btmmhack.adrwidget;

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

/** Simple control screen: start/stop live updates, open the 3x ADR dashboard, add the widget. */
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
        head.addView(text("BTMM 3x ADR", 24, COL_TEXT, true), tp);
        root.addView(head);
        LinearLayout.LayoutParams sp0 = wrapParams();
        sp0.topMargin = dp(4);
        TextView sub = text("3x ADR table, 2 Page dashboard, Pair Chart (H1 / M15 / H8 / M1 time frames), High/Low Break (12 h 5m chart, chart types panel, 15m / H1 / 4h high/low lines), News Releases (high-priority economic releases), Trade Plan (PROP FUNDING plan + E8 trade log) and Pattern Agent (M15 / H1 / H8 AI pattern scan) widgets \u00b7 live, resizable \u00b7 Market Maker dashboard style", 13, COL_DIM, false);
        sub.setLayoutParams(sp0);
        root.addView(sub);
        LinearLayout.LayoutParams sp1 = wrapParams();
        sp1.topMargin = dp(2);
        TextView src = text("Data: BTMMHACK phone server on this phone (http://127.0.0.1:8787, Termux service btmmhack-server) \u00b7 pages: /, /tracker, /news, /trade-plan, /pattern", 12, COL_DIM, false);
        src.setLayoutParams(sp1);
        root.addView(src);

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
                        AdrWidgetProvider.renderAll(app);
                        TradePlanWidgetProvider.renderAll(app);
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
        root.addView(button("Open 3x ADR dashboard", false, new View.OnClickListener() {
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
                + "2. Set battery use to Unrestricted: Settings > Apps > BTMM 3x ADR > Battery > Unrestricted.\n\n"
                + "3. Long-press the home screen > Widgets > BTMM 3x ADR > drag \u201c3x ADR Dashboard\u201d to the home screen. The default size is 4x5 and shows all 12 pairs.\n\n"
                + "4. Resize: long-press the widget, then drag the corner or edge handles. The table and text grow or shrink to fill the new size (smallest 220 x 230 dp).\n\n"
                + "Tap the widget to open the 3x ADR dashboard (/tracker). Tap \u21bb SYNC (pink cell) on the widget to refresh now. Each tap gives a short vibration.\n\n"
                + "2 PAGE DASHBOARD WIDGET (same app): add \u201c2 Page Dashboard\u201d (4x5) from the widget list. It holds the two live pages in one widget: page 1 ALERTS (/) and page 2 TRACKER (/tracker). Tap the left or right blue arrow cell (\u2039 \u203a) in the top bar to change the page. The footer shows the page number (Page 1/2, 2/2). Tap the table to open the page shown; tap \u21bb SYNC to refresh both pages now. The \u2039 \u203a arrows, SYNC and the table tap give a short vibration on each tap. On the ALERTS page, DIST cells show the distance to the level in pips. A gold ST or DIST cell means the level is near (within 50 pips): warning only, no push.\n\n"
                + "PAIR CHART WIDGET (same app): add \u201cPair Chart\u201d (4x4) from the widget list. A pair picker opens with the full E8 pair list (Forex, Indices, Commodities, Crypto): tap one pair. One widget shows one pair, so add the widget again for each pair you want. The monitored pairs on the phone server (2 Page Dashboard, alerts, tracker, charts) follow the Pair Chart widgets on this home screen: add a widget -> the pair joins; remove a widget -> the pair leaves. Max 12 different pairs (the 13th is blocked with a message). No Pair Chart widgets on the screen: the current pairs stay. The pairs panel on the web page stays editable. The widget is a small white card: the pair name, the blue time frame chip, the span or date chip, the LIVE chip and the pink \u21bb SYNC chip are on top, the chart is below, and one line of numbers is at the bottom. The Pair Chart has four time frames: tap the blue time frame chip (it shows H1 \u25be, M15 \u25be, H8 \u25be or M1 \u25be; it works like the SYNC button) to change it: H1 -> M15 -> H8 -> M1 -> H1. Each widget keeps its own time frame. "
                + "H1 card: hourly (H1) candles of last week and this week (UTC weeks, Sunday 00:00 UTC to Sunday 00:00 UTC): last week\u2019s candles, a small gap, then this week\u2019s candles. The chip next to it shows 2 weeks. The gold box covers last week\u2019s candles: top edge = last week high, bottom edge = last week low, with both values in gold on the right. The footer shows the last-week dates in ET, the box high, the box low and the box size in pips. "
                + "M15 card (Asia range): 15-minute candles of the last 48 hours (192 candles, ending at the newest candle). The chip next to the time frame chip shows 48 hours. The gold boxes are the Asia ranges (19:00-02:00 ET, 00:00-07:00 UTC) of each UTC day: today\u2019s box grows with the newest candle, its high and low run as dashed gold lines to the right edge and show in gold on the right axis; the day before shows in full with its H and L inside the box; an older box is clipped at the left edge. Every box has an ASIA tag on a white plate above its top left corner. The footer shows the Asia window in ET, the high, the low and the size of today\u2019s box in pips. "
                + "H8 card: 8-hour candles (00:00, 08:00 and 16:00 UTC) of last month and this month (UTC calendar months): last month\u2019s candles, a small gap, then this month\u2019s candles. The chip next to the time frame chip shows 2 months. The gold box covers last month\u2019s candles: top edge = last month high, bottom edge = last month low, with both values in gold on the right. The footer shows the last month (name and year), the box high, the box low and the box size in pips. "
                + "M1 card: 1-minute candles of the last 2 hours (120 candles, ending at the newest candle). The chip next to the time frame chip shows 2 hours. The gold boxes are the first half hour of each hour (HH:00-HH:30 UTC, up to 3 boxes in the window); the current box grows to the right until HH:30, then stays. Each box has the same gold dashed high and low lines 5 slots to the right of the box. The newest box shows its high and low in gold on the right. The footer shows the newest box window in ET, its high, its low and its size in pips. The M1 card is charts only: no alerts. "
                + "All time labels are Eastern Time (ET). Blue candle = close at or above the open, red = below. The blue dot on the right edge shows the live last price (v3.28: dot only; no price number, no spread text). There is no dashed price line across the chart. The phone server updates the candles every 2 minutes, so the chart is live. The LIVE chip glows: it steps between a bright and a dim green light on each redraw, so it looks like it breathes. Tap the chart to open /tracker, tap \u21bb SYNC to refresh, tap the blue time frame chip to change H1 / M15 / H8 / M1. Each tap gives a short vibration. "
                + "Resize: long-press the widget, then drag the corner or edge handles. It shrinks down to 1x1 cell. Below about 3x3 a mini card shows the pair name and the state chip, the live last price, the change of the chart in pips (when the card is tall enough) and a tiny line chart with the light gold band (over last week on the H1 card, over the Asia boxes on the M15 card, over last month on the H8 card, over the first-half-hour boxes on the M1 card). The mini card keeps the blue live dot (no link line). Tap the mini card to open /tracker. The full card shows from about 3x3 up.\n\n"
                + "HIGH/LOW BREAK WIDGET (same app): add \u201cHigh/Low Break\u201d (4x4) from the widget list. Pick a pair in the same pair picker as Pair Chart: one widget shows one pair. The monitored pairs on the phone server follow the Pair Chart and High/Low Break widgets on this screen together (max 12). The Candles chart shows the newest 12 hours of 5-minute candles (up to 144) plus 5 empty slots on the right (Line Offset 5). Two solid black lines are the previous period high and low: they start at the start of the previous period (or the left edge when it is older) and end 5 bars right of the newest candle, with a small H and L label after each line end. The 90-minute vertical lines sit at 09:00 New York time and every 90 minutes around the clock. The blue time frame chip cycles the high/low time frame 15m -> H1 -> 4h (default H1). The grey chip shows 5m (the chart time frame). The bottom button panel changes the chart type: the blue button cycles Candles -> Renko -> Range -> P&F; the arrows step the brick / range / box size in pips (shown on Renko, Range and P&F). Renko, Range and P&F use the same 5-minute rows and have no time axis: the H/L lines run across the whole chart and about 100-200 bricks / bars / boxes fill the plot (the first look picks the size from the candles; the arrows set your own). The footer shows the previous period high, low and range in pips. The blue dot on the right edge shows the live last price (v3.28: dot only; no price number, no spread text). Small sizes show a mini card (close line, the two black lines and the blue dot). Chart only: no break alerts in this widget. Tap the card to open the tracker page.\n\n"
                + "NEWS RELEASES WIDGET (same app): add \u201cNews Releases\u201d (4x4) from the widget list. It shows the next high-priority economic releases (Eastern Time: EST in winter, EDT in summer; currency, impact, forecast and previous value) from the ShowMyTrades public calendar; the phone server caches the calendar every 10 minutes. The line under the title shows the next release and the time left (red in the last hour before it). Two blue cells are the toggles: tap the first cell to switch HIGH \u2194 HIGH+MED (impact filter), tap the second cell to cycle TODAY \u2192 24H \u2192 WEEK (time window). Each tap saves for that widget and gives a short vibration. Only upcoming releases are listed, so a release leaves the list when its time passes; the countdown runs every 30 s. Tap \u21bb SYNC to refresh now; tap the list to open the full calendar page (/news). Resize: long-press the widget, then drag the corner or edge handles. It shrinks down to 1x1 cell. Below about 3x3 a mini card shows NEWS, the state chip, the next release (currency and Eastern Time), the time left (\u201cin 10h 02m\u201d, red in the last hour) and the same two blue toggle cells (HIGH / H+MED and TODAY / 24H / WEEK); the event title shows when the card is tall enough. Tap the mini card to open /news. The full card shows from about 3x3 up.\n\n"
                + "TRADE PLAN WIDGET (same app): add \u201cTrade Plan\u201d (4x6) from the widget list. It is a mirror of the PROP FUNDING TRADE PLAN block from TradePlan.xlsx (sheet 11), scaled to your E8 account balance: the sheet title, the DEPOSIT cell (the account balance the ladder starts from, for example $199,125) and the CHANGE cell (\u25b6 0.005 \u25c0), the blue TP row (TP 50 | 375 | 250 around the active TP values, with the sheet labels Forex | Index | N/A or 15M-TP | 4H-TP | D1-TP when that preset has them) and the 17 rows with the sheet columns: month mark (1MONTH on step 8, 2MONTH on step 17), STEP, BALANCE and PROFIT in whole dollars with the currency sign and commas (for example $200,120 and $996), and lots TP1 / TP2 / TP3 with at most 2 decimals. Thin lines separate the cells and the rows. The real balance marks the current row in blue; done rows are dim. The 4x6 size shows all 17 rows; if you resize it smaller, it shows the rows around the current step. The phone server syncs the active E8 account (balance, closed orders) every 10 minutes; it only reads, it never places an order. Tap the account chip to cycle accounts, tap the TP row to cycle the TP presets (50/375/250, 50/100/500, 50/100/1500, 500/1000/1500), tap SYNC NOW to sync with E8 now, tap RESET LOG twice (within 15 s) to clear the log and start the ladder from the current balance, tap HISTORY or the card to open the full trade log page (/trade-plan). Each tap gives a short vibration. The chip colour shows the sync state (green LIVE, red sync error, amber stale). Ladder: step n target = starting balance x 1.005^n; lots = step profit / (10 x TP pips). Read only research widget. No orders. Not financial advice.\n\n"
                + "PATTERN AGENT WIDGET (same app): add \u201cPattern Agent\u201d (4x3) from the widget list and pick one pair. This widget has the style of the ADR tracker Market Maker table (dark table, gold header cells SYMBOL / TF / BIAS / PROB / RECORD, blue SYMBOL cell, green LONG, red SHORT, grey NO SETUP, gold NOTE label with the note cell) and no chart: the chart with the Asia box stays on the Pair Chart widget (M15 card). Three time frame cells (M15, H1, H8): M15 is the default (the Asia range TYP1 / TYP2 / TYP3 time frame); tap one to select that time frame on this widget (no scan). Tap \u2726 ANALYZE M15 (or H1 / H8) to scan this pair and time frame right then and there: the table shows the assessment (green LONG or red SHORT cell, the setup with TP and SL in the note, the probability and the record), or grey NO SETUP when there is no clean setup. The table also shows the latest signal of the Pattern Agent bot for its pair and time frame: the bot on the phone server scans the pairs of the Pattern Agent widgets on the home screen once per closed candle of every time frame that is on in the dashboard (/pattern). Tap the table to open the /pattern dashboard: switch time frames off and on, pick buy + sell / buy only (LONG) / sell only (SHORT), see the graded record per time frame and press Scan enabled now. v3.25: a new LONG / SHORT signal of a pair with a Pattern Agent widget gives a phone alert (tap = /pattern); the card shows \u201cH1 off\u201d when the bot does not scan its time frame and the next bot scan time in the hint line; a small widget (under 2x2) gets a compact table card (SYMBOL | BIAS, NOTE, M15 | H1 | H8 + ANALYZE); the Pair Chart M15 card draws the entry (blue), TP (green) and SL (red) lines of the latest bot M15 signal of that pair. Read only: no orders. Not financial advice.\n\n"
                + "CHIP BUTTON SIZES (v3.27): the chip buttons on the Pair Chart, High/Low Break and Pattern Agent cards are bigger (Option A): taller time frame chip, LIVE and SYNC chips, chart type button, stepper arrows, Pattern time frame cells (M15 fits again) and ANALYZE. The main page (/) has a \u201cWidget chip text sizes\u201d panel: six sliders (70-140 %, 100 % = the default size) for the chart time frame chip, the LIVE chip, the SYNC chip, the chart bottom button, the Pattern time frame cells and the Pattern ANALYZE button. Save there; the widgets read it within 30 seconds.\n\n"
                + "MASTER PATTERN + RANGE BOX CHIPS (v3.29): the Pair Chart full card has two more chips at the right end of the bottom panel. MP = Master Pattern (look B): tap it to draw the indicator on THIS widget (blue = on, grey = off, default off). A contraction is 2 lower swing highs and 2 higher swing lows in a row (swing highs and lows use 3 bars left and 3 right); the thin grey box is the highest high and lowest low of the tightening zone; the orange line and the orange price tag on the right axis show the centre line (the sensitive price level); the grey circles 1 and 2 mark the first expansion leg (below the box low) and the second leg (above the box high). The box is solid when price traded below the box low and above the box high within 20 bars, dashed while waiting; the last 5 boxes are kept. MP draws on the Candles chart of all four time frames. BOX = the gold range boxes: tap it once to hide or show the Asia boxes, the last-week box, the last-month box and the first-30-minute boxes on EVERY Pair Chart widget and EVERY time frame (full and mini cards); blue = on, grey = off (default on). When the boxes are off the footer says Boxes off. High/Low Break and Pattern Agent cards have no range boxes. The MP chip is per widget; the BOX chip is one global switch.\n\n"
                + "LIVE PRICE DOT (v3.28): the Pair Chart, High/Low Break and Pattern chart cards show the live last price as the blue dot on the right edge only. The white box with the price number and the spread line is removed, so the candles are clear. No price text, no spread text, no dashed price line.\n\n"
                + "The table follows the G-Labs Market Maker Dashboard screenshots (MQL5 product 58535): gold headers, blue symbol cells, green PF L / red PF H, blue STATUS and REAL TIME (bright blue at 3x ADR or more), red DR above ADR, blue 3x ADR LADDER cell (gold at 3x).\n\n"
                + "Columns: SYMBOL \u00b7 PF H/L \u00b7 STATUS \u00b7 REAL TIME \u00b7 ADR PIPS \u00b7 DR \u00b7 3x ADR LADDER.\n\n"
                + "All widgets read the BTMMHACK phone server on this phone (http://127.0.0.1:8787) every 30 s. The phone server updates the tracker every 2 minutes.\n\n"
                + "Dashboard page: " + Api.PAGE_URL + "\n\n"
                + "Research logger only. No orders. Not financial advice.", 13, COL_DIM, false);
        LinearLayout.LayoutParams hp = wrapParams();
        hp.topMargin = dp(16);
        help.setLayoutParams(hp);
        help.setLineSpacing(0f, 1.2f);
        root.addView(help);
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
        stopService(new Intent(this, AdrStatusService.class));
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
        HlData.Charts hl = Api.currentHl(this);
        NewsData.News nw = Api.currentNews(this);
        TradePlan.Model tpm = Api.currentTradePlan(this);
        statusView.setText(t.summaryLong + "\n2 Page widget: Alerts " + a.state + " \u00b7 Tracker " + t.state
                + "\nPair Chart widget: " + c.state + " \u00b7 " + c.pairs.size() + " pairs \u00b7 merged " + ChartData.timeHM(c.builtAt)
                + "\nHigh/Low Break widget: " + hl.state + " \u00b7 " + hl.pairs.size() + " pairs \u00b7 merged " + ChartData.timeHM(hl.builtAt)
                + "\nNews widget: " + nw.state + " \u00b7 " + nw.events.size() + " releases \u00b7 fetched " + NewsData.timeHM(nw.fetchedAt)
                + "\nTrade Plan widget: " + tpm.state + " \u00b7 step " + tpm.step + " / " + tpm.steps + " \u00b7 " + TradePlan.accountChip(tpm));
        statusView.setTextColor(t.stateTextColor);
        boolean want = Api.prefs(this).getBoolean(Api.K_WANT_LIVE, false);
        boolean running = AdrStatusService.isRunning();
        serviceView.setText("Live updates: " + (running ? "ON" : "OFF") + (want ? " (wanted)" : "")
                + " \u00b7 poll every 30 s \u00b7 " + Api.STATUS_URL);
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
