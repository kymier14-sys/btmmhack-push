package com.btmmhack.adrwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Trade Plan widget: an exact mirror of the PROP FUNDING TRADE PLAN block of
 * TradePlan.xlsx (sheet "11"), scaled to the linked E8 account balance and
 * synced from the active E8 account by the phone server (GET
 * /api/trade-plan). Dark card in the look of the 3x ADR widget.
 *
 * Layout: sheet title + account chip (colour = sync state); DEPOSIT cell (the
 * account balance the ladder starts from) and CHANGE cell (0.005); blue TP
 * row (TP 50 | 375 | 250 around the active TP values, with the sheet labels
 * of that preset); the 17 step rows with the sheet columns and precision
 * (month mark 1MONTH / 2MONTH, STEP, BALANCE, PROFIT, lots TP1 / TP2 / TP3).
 * The current step row is blue, done rows are dim. Default drop size 4x6
 * (270 x 420 dp) shows all 17 rows; at smaller sizes the rows around the
 * current step show (the rows box keeps its height, each row has weight 1).
 *
 * Taps (each gives a short vibration):
 * - account chip: switch to the next E8 account (POST /api/trade-plan/settings)
 * - TP row: next take-profit preset (POST /api/trade-plan/settings)
 * - SYNC NOW: sync with E8 now (POST /api/trade-plan/sync)
 * - RESET LOG: two taps within 15 s; the second tap resets the log and starts
 *   the ladder from the current balance (POST /api/trade-plan/reset)
 * - HISTORY or the card: open the /trade-plan page with the full trade log.
 * Read only on the E8 side: the server never places an order. Not financial advice.
 */
public class TradePlanWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.TP_REFRESH";
    static final String ACTION_ACCT = "com.btmmhack.adrwidget.TP_ACCT";
    static final String ACTION_TP = "com.btmmhack.adrwidget.TP_TP";
    static final String ACTION_RESET = "com.btmmhack.adrwidget.TP_RESET";
    static final String ACTION_SYNC = "com.btmmhack.adrwidget.TP_SYNC";
    private static final String K_RESET = "tp_reset_ms";
    private static final String K_TAP_ERR = "tp_tap_err";

    /** v3.70: drop the cached render signature of one overlay slot (show / edit / delete). */
    static void forgetSlot(int id) {
        WidgetRenderCache.forget("tp", id);
    }
    static final long RESET_CONFIRM_MS = 15000L;
    // v3.82 row palette: white on active rows, dim on future rows, amber month mark.
    static final int ROW_FG_ON = 0xFFF1EEFF;
    static final int ROW_FG_DIM = 0xFF8E86AC;
    static final int ROW_MONTH = 0xFFFBBF24;
    static final int CHK_DONE_FG = 0xFFFFFFFF;
    static final int CHK_FLOAT_FG = 0xFF7DD3FC;
    static final int CHK_NOW_FG = 0xFF7DD3FC;
    static final int CHK_FLOAT_FG_LIGHT = 0xFF0284C7;
    static final int ROW_ACCENT = 0xFF3B82F6;
    // Thin grid lines (like the sheet cell borders).
    static final int ROW_LINE = 0xFF2C2547;
    static final int BAR_MAX = 1000;
    // Vertical cell separators of one row (full card): after month, step, balance, profit, TP1, TP2.
    private static final int[] ROW_SEPS = {R.id.r_s1, R.id.r_s2, R.id.r_s3, R.id.r_s4, R.id.r_s5, R.id.r_s6};
    // Mini card separators: after step, balance.
    private static final int[] MINI_ROW_SEPS = {R.id.r_s1, R.id.r_s2};

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        Diag.log(context, "tp.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
        AdrStatusService.ensureRunning(context);
        renderIds(context, appWidgetManager, appWidgetIds, null);
        refreshOnce(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        // Use the options passed in: they hold the new size at once.
        renderIds(context, appWidgetManager, new int[]{appWidgetId}, newOptions);
    }

    @Override
    public void onEnabled(Context context) {
        AdrStatusService.ensureRunning(context);
        refreshOnce(context);
    }

    /** One background fetch when the live service is not wanted; the live service does it every 30 s. */
    private static void refreshOnce(Context context) {
        try {
            final Context app = context.getApplicationContext();
            if (Api.prefs(app).getBoolean(Api.K_WANT_LIVE, false)) {
                AdrStatusService.requestRefresh(app);
                return;
            }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Api.fetchTradePlan(app);
                        renderAll(app);
                    } catch (Exception ignored) {
                    }
                }
            }).start();
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onReceive(final Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action)) {
            Haptic.tick(context);
            AdrStatusService.requestRefresh(context);
            return;
        }
        if (ACTION_ACCT.equals(action) || ACTION_TP.equals(action) || ACTION_RESET.equals(action) || ACTION_SYNC.equals(action)) {
            final int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return;
            Haptic.tick(context);
            if (ACTION_RESET.equals(action)) {
                SharedPreferences p = Api.prefs(context);
                long last = p.getLong(K_RESET, 0L);
                long now = System.currentTimeMillis();
                if (last > 0 && now - last <= RESET_CONFIRM_MS) {
                    // Second tap inside 15 s: reset the log now.
                    p.edit().remove(K_RESET).apply();
                    final Context app = context.getApplicationContext();
                    new Thread(new Runnable() {
                        @Override
                        public void run() {
                            doTap(app, id, ACTION_RESET);
                        }
                    }).start();
                } else {
                    // First tap: arm the reset; the button shows "TAP AGAIN TO RESET".
                    p.edit().putLong(K_RESET, now).apply();
                    try {
                        renderIds(context, AppWidgetManager.getInstance(context), new int[]{id}, null);
                    } catch (Exception ignored) {
                    }
                }
                return;
            }
            final Context app = context.getApplicationContext();
            final String act = action;
            new Thread(new Runnable() {
                @Override
                public void run() {
                    doTap(app, id, act);
                }
            }).start();
            return;
        }
        super.onReceive(context, intent);
    }

    /** Runs one widget control POST on a background thread, then re-renders the widget. */
    private static void doTap(Context app, int appWidgetId, String action) {
        String err = null;
        try {
            TradePlan.Model m = Api.currentTradePlan(app);
            if (ACTION_ACCT.equals(action)) {
                if (m.accounts.size() < 2) {
                    err = "one account only";
                } else {
                    int cur = 0;
                    for (int i = 0; i < m.accounts.size(); i++) {
                        if (m.accounts.get(i).selected) {
                            cur = i;
                            break;
                        }
                    }
                    String next = m.accounts.get((cur + 1) % m.accounts.size()).id;
                    JSONObject body = new JSONObject();
                    body.put("accountId", next);
                    err = Api.postTradePlan(app, "/api/trade-plan/settings", body.toString());
                }
            } else if (ACTION_TP.equals(action)) {
                int cur = 0;
                for (int i = 0; i < m.presets.length; i++) {
                    if (sameTps(m.presets[i], m.tps)) {
                        cur = i;
                        break;
                    }
                }
                double[] nx = m.presets[(cur + 1) % m.presets.length];
                JSONArray a = new JSONArray();
                for (int i = 0; i < nx.length; i++) a.put(nx[i]);
                JSONObject body = new JSONObject();
                body.put("tps", a);
                err = Api.postTradePlan(app, "/api/trade-plan/settings", body.toString());
            } else if (ACTION_RESET.equals(action)) {
                err = Api.postTradePlan(app, "/api/trade-plan/reset", "{}");
            } else if (ACTION_SYNC.equals(action)) {
                err = Api.postTradePlan(app, "/api/trade-plan/sync", "{}");
            }
        } catch (Exception e) {
            err = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
        }
        if (err == null) {
            // Read the new view back from the server so the widget shows the saved state.
            Api.fetchTradePlan(app);
            Api.prefs(app).edit().remove(K_TAP_ERR).apply();
        } else {
            Api.prefs(app).edit().putString(K_TAP_ERR, "tap failed: " + err).apply();
        }
        renderIds(app, AppWidgetManager.getInstance(app), new int[]{appWidgetId}, null);
    }

    private static boolean sameTps(double[] a, double[] b) {
        if (a == null || b == null || a.length < 3 || b.length < 3) return false;
        for (int i = 0; i < 3; i++) if (Math.abs(a[i] - b[i]) > 1e-6) return false;
        return true;
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, TradePlanWidgetProvider.class));
            // Floating widget (v3.36): the overlay's virtual id joins the render list when it shows a Trade Plan card.
            renderIds(context, mgr, WidgetOverlayService.withOverlay(context, WidgetOverlay.KIND_TRADEPLAN, ids), null);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options) {
        if (mgr == null || ids == null || ids.length == 0) return;
        TradePlan.Model m;
        try {
            m = Api.currentTradePlan(context);
        } catch (Exception e) {
            return;
        }
        SharedPreferences p = Api.prefs(context);
        String tapErr = p.getString(K_TAP_ERR, null);
        long resetAt = p.getLong(K_RESET, 0L);
        boolean resetArmed = resetAt > 0 && System.currentTimeMillis() - resetAt <= RESET_CONFIRM_MS;
        boolean white = WidgetTheme.isWhite(context);
        String errSig = WidgetRenderCache.err(p.getString(Api.K_TP_ERR, null), p.getLong(Api.K_TP_TRY, 0L));
        String dataSig = WidgetRenderCache.norm(p.getString(Api.K_TP_PAYLOAD, null));
        boolean one = ids.length == 1;
        for (int id : ids) {
            try {
                int[] sz = sizeDp(context, mgr, id, one ? options : null);
                // v3.70: skip the rebuild when nothing shown on the card changed.
                String sig = "tp|" + sz[0] + "x" + sz[1] + "|" + (white ? "w" : "d") + "|r" + (resetArmed ? "1" : "0")
                        + "|" + (tapErr == null ? "" : tapErr) + "|" + errSig + "|" + dataSig;
                if (WidgetRenderCache.isSame("tp", id, sig)) continue;
                RemoteViews rv = buildViews(context, id, m, tapErr, resetArmed, sz[0], sz[1]);
                // Floating widget (v3.36): the overlay id goes to the overlay service instead of the launcher.
                WidgetOverlayService.applyRemoteViews(context, mgr, id, rv);
                WidgetRenderCache.remember("tp", id, sig);
            } catch (Exception ignored) {
                // Never crash from a widget refresh.
            }
        }
    }

    /** Widget size in dp (portrait: MIN_WIDTH x MAX_HEIGHT; landscape: MAX_WIDTH x MIN_HEIGHT). */
    static int[] sizeDp(Context context, AppWidgetManager mgr, int appWidgetId, Bundle options) {
        // Floating widget (v3.36 / v3.39): the overlay card has the size of Trade Plan and the slot's 1x / 2x / 3x size scale.
        int ovSlot = WidgetOverlay.slotOf(appWidgetId);
        if (ovSlot >= 0) return WidgetOverlayService.slotCardSizeDp(context, ovSlot);
        int wDp = 0;
        int hDp = 0;
        try {
            Bundle o = options != null ? options : (mgr != null ? mgr.getAppWidgetOptions(appWidgetId) : null);
            if (o != null) {
                int minW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
                int maxW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0);
                int minH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
                int maxH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
                boolean land = context.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
                wDp = land ? maxW : minW;
                hDp = land ? minH : maxH;
                if (wDp <= 0) wDp = land ? minW : maxW;
                if (hDp <= 0) hDp = land ? maxH : minH;
            }
        } catch (Exception ignored) {
            // Use the base size below.
        }
        if (wDp <= 0) wDp = 270;
        if (hDp <= 0) hDp = 420;
        return new int[]{wDp, hDp};
    }

    /**
     * Mini card (v3.46): 2x2 square and other small sizes (TradePlan.isMini).
     * Title + account chip, DEPOSIT, TP row, the 2 ladder rows around the
     * current step (STEP | BALANCE | LOT TP1) and SYNC / RESET buttons.
     */
    private static RemoteViews buildMiniViews(Context context, int appWidgetId, TradePlan.Model m, String tapErr, boolean resetArmed, int wDp, int hDp) {
        String pkg = context.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, R.layout.widget_trade_plan_mini);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_trade_plan_mini, white);
        float msc = TradePlan.miniScale(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        rv.setTextViewText(R.id.w_tp_title, "PROP FUNDING");
        rv.setTextViewText(R.id.w_tp_acct, TradePlan.accountChip(m));
        rv.setInt(R.id.w_tp_acct, "setBackgroundColor", m.stateBg);
        rv.setTextColor(R.id.w_tp_acct, m.stateColor);
        rv.setTextViewText(R.id.w_tp_dep, TradePlan.depositLine(m));
        rv.setTextViewText(R.id.w_tp_tp, TradePlan.tpLine(m));
        rv.setTextViewText(R.id.w_tp_reset, resetArmed ? "TAP AGAIN" : "RESET");

        String msg = "";
        boolean err = false;
        if (tapErr != null && tapErr.length() > 0) {
            msg = tapErr;
            err = true;
        } else if (m.lastErr != null && m.lastErr.length() > 0) {
            msg = "sync error: " + m.lastErr;
            err = true;
        } else if (!m.linked || m.ladder.isEmpty()) {
            msg = m.message.replace('\n', ' ');
        }
        if (msg.length() > 0) {
            rv.setViewVisibility(R.id.w_tp_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_tp_msg, msg);
            rv.setTextColor(R.id.w_tp_msg, white ? (err ? WidgetTheme.RED : WidgetTheme.DIM) : (err ? Tracker.FG_RED : Tracker.FG_GRAY));
        } else {
            rv.setViewVisibility(R.id.w_tp_msg, View.GONE);
        }

        rv.removeAllViews(R.id.w_tp_rows);
        if (m.ladder.isEmpty()) {
            rv.setViewVisibility(R.id.w_tp_rows, View.GONE);
        } else {
            rv.setViewVisibility(R.id.w_tp_rows, View.VISIBLE);
            int total = m.ladder.size();
            int fit = TradePlan.miniRows(total);
            int start = TradePlan.windowStart(TradePlan.focusStep(m), fit, total);
            int shown = 0;
            for (int i = 0; i < total && shown < fit; i++) {
                TradePlan.Row r = m.ladder.get(i);
                if (r.n < start) continue;
                RemoteViews row = new RemoteViews(pkg, R.layout.widget_trade_plan_mini_row);
                applyRow(row, m, i, white, msc, false, density);
                rv.addView(R.id.w_tp_rows, row);
                shown++;
            }
        }

        size(rv, R.id.w_tp_title, 7.4f, msc);
        size(rv, R.id.w_tp_acct, 6.4f, msc);
        size(rv, R.id.w_tp_dep, 6.4f, msc);
        size(rv, R.id.w_tp_tp, 6.0f, msc);
        size(rv, R.id.w_tp_msg, 5.8f, msc);
        size(rv, R.id.w_tp_sync, 6.0f, msc);
        size(rv, R.id.w_tp_reset, 6.0f, msc);
        int pad = Math.max(1, Math.round(3f * msc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(1, Math.round(2f * msc * density));
        rv.setViewPadding(R.id.tp_card, cpad, cpad, cpad, cpad);
        int apx = Math.max(2, Math.round(3f * msc * density));
        int apy = Math.max(1, Math.round(1.5f * msc * density));
        rv.setViewPadding(R.id.w_tp_acct, apx, apy, apx, apy);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 20, Api.BASE + "/trade-plan"));
        rv.setOnClickPendingIntent(R.id.w_tp_acct, tapIntent(context, appWidgetId, ACTION_ACCT, appWidgetId * 20 + 1, flags));
        rv.setOnClickPendingIntent(R.id.w_tp_tp, tapIntent(context, appWidgetId, ACTION_TP, appWidgetId * 20 + 2, flags));
        rv.setOnClickPendingIntent(R.id.w_tp_reset, tapIntent(context, appWidgetId, ACTION_RESET, appWidgetId * 20 + 3, flags));
        rv.setOnClickPendingIntent(R.id.w_tp_sync, tapIntent(context, appWidgetId, ACTION_SYNC, appWidgetId * 20 + 4, flags));
        return rv;
    }

    private static RemoteViews buildViews(Context context, int appWidgetId, TradePlan.Model m, String tapErr, boolean resetArmed, int wDp, int hDp) {
        if (TradePlan.isMini(wDp, hDp)) return buildMiniViews(context, appWidgetId, m, tapErr, resetArmed, wDp, hDp);
        String pkg = context.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, R.layout.widget_trade_plan);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_trade_plan, white);
        float sc = TradePlan.scaleFor(wDp, hDp);

        rv.setTextViewText(R.id.w_tp_title, m.title);
        rv.setTextViewText(R.id.w_tp_acct, TradePlan.accountChip(m));
        // The account chip colour shows the sync state: green LIVE, red sync error, amber stale, gray no sync.
        rv.setInt(R.id.w_tp_acct, "setBackgroundColor", m.stateBg);
        rv.setTextColor(R.id.w_tp_acct, m.stateColor);
        // Sheet header cells: DEPOSIT (account balance) and CHANGE (0.005).
        rv.setTextViewText(R.id.w_tp_dep, TradePlan.depositLine(m));
        rv.setTextViewText(R.id.w_tp_change, TradePlan.changeLine(m));
        rv.setTextViewText(R.id.w_tp_tp, TradePlan.tpLine(m));
        // v3.82: live strip (BAL · EQ · P&L, STEP chip, LIVE chip) and two-layer bar (solid closed, wave live).
        rv.setTextViewText(R.id.w_tp_live, TradePlan.liveLine(m));
        rv.setTextViewText(R.id.w_tp_step, TradePlan.stepPill(m));
        rv.setViewVisibility(R.id.w_tp_step, m.linked ? View.VISIBLE : View.GONE);
        String liveChip = TradePlan.livePill(m);
        rv.setTextViewText(R.id.w_tp_livechip, liveChip);
        rv.setViewVisibility(R.id.w_tp_livechip, liveChip.length() > 0 ? View.VISIBLE : View.GONE);
        rv.setProgressBar(R.id.w_tp_bar, BAR_MAX, Math.round((float) (TradePlan.barClosed(m) * BAR_MAX)), false);
        rv.setInt(R.id.w_tp_bar, "setSecondaryProgress", Math.round((float) (TradePlan.barLive(m) * BAR_MAX)));
        rv.setTextViewText(R.id.w_tp_reset, resetArmed ? "TAP AGAIN TO RESET" : "RESET LOG");

        String msg = "";
        boolean err = false;
        if (tapErr != null && tapErr.length() > 0) {
            msg = tapErr;
            err = true;
        } else if (m.lastErr != null && m.lastErr.length() > 0) {
            msg = "sync error: " + m.lastErr;
            err = true;
        } else if (!m.linked || m.ladder.isEmpty()) {
            msg = m.message.replace('\n', ' ');
        }
        if (msg.length() > 0) {
            rv.setViewVisibility(R.id.w_tp_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_tp_msg, msg);
            rv.setTextColor(R.id.w_tp_msg, err ? Tracker.FG_RED : Tracker.FG_GRAY);
        } else {
            rv.setViewVisibility(R.id.w_tp_msg, View.GONE);
        }

        applyScale(context, rv, sc);
        rows(context, rv, m, sc, wDp, hDp);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Card tap and HISTORY: vibrate, then open the full trade plan page.
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 20, Api.BASE + "/trade-plan"));
        rv.setOnClickPendingIntent(R.id.w_tp_open, OpenActivity.pending(context, appWidgetId * 20 + 5, Api.BASE + "/trade-plan"));
        // Widget controls: next account, next TP preset, sync now, reset log (two taps).
        rv.setOnClickPendingIntent(R.id.w_tp_acct, tapIntent(context, appWidgetId, ACTION_ACCT, appWidgetId * 20 + 1, flags));
        rv.setOnClickPendingIntent(R.id.w_tp_tp, tapIntent(context, appWidgetId, ACTION_TP, appWidgetId * 20 + 2, flags));
        rv.setOnClickPendingIntent(R.id.w_tp_reset, tapIntent(context, appWidgetId, ACTION_RESET, appWidgetId * 20 + 3, flags));
        rv.setOnClickPendingIntent(R.id.w_tp_sync, tapIntent(context, appWidgetId, ACTION_SYNC, appWidgetId * 20 + 4, flags));
        return rv;
    }

    private static PendingIntent tapIntent(Context context, int appWidgetId, String action, int req, int flags) {
        Intent i = new Intent(context, TradePlanWidgetProvider.class);
        i.setAction(action);
        // Unique data per widget and action, so each widget keeps its own PendingIntent.
        i.setData(Uri.parse("btmmtp://" + action + "/" + appWidgetId));
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(context, req, i, flags);
    }

    /**
     * Adds the table rows for this widget size into w_tp_rows: one
     * widget_trade_plan_row per ladder row, in sheet columns. With all 17
     * rows fitting (default 4x6) the full table shows; at smaller sizes the
     * window of rows around the current step shows. The current step row is
     * blue, done rows are dim, future rows are light, the month mark is gold.
     */
    private static void rows(Context context, RemoteViews rv, TradePlan.Model m, float sc, int wDp, int hDp) {
        String pkg = context.getPackageName();
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        float density = context.getResources().getDisplayMetrics().density;
        rv.removeAllViews(R.id.w_tp_rows);
        if (m.ladder.isEmpty()) {
            rv.setViewVisibility(R.id.w_tp_rows, View.GONE);
            return;
        }
        rv.setViewVisibility(R.id.w_tp_rows, View.VISIBLE);
        int total = m.ladder.size();
        int fit = TradePlan.rowsFit(hDp, sc, total);
        int start = TradePlan.windowStart(TradePlan.focusStep(m), fit, total);
        int shown = 0;
        for (int i = 0; i < total && shown < fit; i++) {
            TradePlan.Row r = m.ladder.get(i);
            if (r.n < start) continue;
            RemoteViews row = new RemoteViews(pkg, R.layout.widget_trade_plan_row);
            applyRow(row, m, i, white, sc, true, density);
            rv.addView(R.id.w_tp_rows, row);
            shown++;
        }
    }

    /**
     * v3.82: one ladder row for the full card and the mini card. Fills:
     * r_solid = closed balance (done row: full soft fill + left accent bar),
     * r_wave = live equity wave; both are ClipDrawables sized by setImageLevel
     * 0..10000. Mark: filled blue check (done), outlined blue check (floating),
     * a left marker (current live row), hidden (future rows). Future rows are
     * dim, active rows white, the month mark amber.
     */
    private static void applyRow(RemoteViews row, TradePlan.Model m, int idx, boolean white, float sc, boolean full, float density) {
        TradePlan.Row r = m.ladder.get(idx);
        String st = TradePlan.rowState(m, r);
        boolean done = TradePlan.ST_DONE.equals(st);
        boolean isFloat = TradePlan.ST_FLOAT.equals(st);
        boolean now = TradePlan.ST_CURRENT.equals(st);
        boolean future = TradePlan.ST_FUTURE.equals(st);
        int col = future ? (white ? WidgetTheme.DIM : ROW_FG_DIM) : (white ? WidgetTheme.INK : ROW_FG_ON);
        int lineCol = white ? WidgetTheme.LINE : ROW_LINE;
        int markFg = white ? CHK_FLOAT_FG_LIGHT : CHK_FLOAT_FG;
        // Background fills (bottom to top: wave, solid, accent).
        row.setInt(R.id.r_wave, "setImageLevel", Math.round(TradePlan.rowLivePct(m, idx) * 100f));
        row.setInt(R.id.r_solid, "setImageLevel", Math.round(TradePlan.rowClosedPct(m, idx) * 100f));
        if (done) {
            row.setViewVisibility(R.id.r_accent, View.VISIBLE);
            row.setInt(R.id.r_accent, "setBackgroundColor", ROW_ACCENT);
        } else {
            row.setViewVisibility(R.id.r_accent, View.GONE);
        }
        // Step mark: filled check (done), outlined check (floating), marker (current), hidden (future).
        if (done || isFloat || now) {
            row.setViewVisibility(R.id.r_mark, View.VISIBLE);
            if (now) {
                row.setTextViewText(R.id.r_mark, "\u25c0");
                row.setInt(R.id.r_mark, "setBackgroundColor", 0x00000000);
                row.setTextColor(R.id.r_mark, markFg);
            } else {
                row.setTextViewText(R.id.r_mark, "\u2713");
                row.setInt(R.id.r_mark, "setBackgroundResource", done ? R.drawable.tp_chk_done : R.drawable.tp_chk_float);
                row.setTextColor(R.id.r_mark, done ? CHK_DONE_FG : markFg);
            }
            int mpx = Math.max(1, Math.round(1.6f * sc * density));
            int mpy = Math.max(1, Math.round(0.6f * sc * density));
            row.setViewPadding(R.id.r_mark, mpx, mpy, mpx, mpy);
            size(row, R.id.r_mark, 6.2f, sc);
        } else {
            row.setViewVisibility(R.id.r_mark, View.GONE);
        }
        row.setTextViewText(R.id.r_step, TradePlan.rowStep(r));
        row.setTextViewText(R.id.r_bal, TradePlan.rowBalance(r, m.currency));
        row.setTextViewText(R.id.r_l1, TradePlan.rowLot(r, 0));
        if (full) {
            row.setTextViewText(R.id.r_month, TradePlan.rowMonth(r));
            row.setTextViewText(R.id.r_prof, TradePlan.rowProfit(r, m.currency));
            row.setTextViewText(R.id.r_l2, TradePlan.rowLot(r, 1));
            row.setTextViewText(R.id.r_l3, TradePlan.rowLot(r, 2));
            row.setTextColor(R.id.r_month, white ? WidgetTheme.AMBER : ROW_MONTH);
            row.setTextColor(R.id.r_prof, col);
            row.setTextColor(R.id.r_l2, col);
            row.setTextColor(R.id.r_l3, col);
        }
        row.setTextColor(R.id.r_step, col);
        row.setTextColor(R.id.r_bal, col);
        row.setTextColor(R.id.r_l1, col);
        int[] seps = full ? ROW_SEPS : MINI_ROW_SEPS;
        for (int s = 0; s < seps.length; s++) row.setInt(seps[s], "setBackgroundColor", lineCol);
        row.setInt(R.id.r_line, "setBackgroundColor", lineCol);
        if (full) {
            size(row, R.id.r_month, 6.4f, sc);
            size(row, R.id.r_step, 7.0f, sc);
            size(row, R.id.r_bal, 7.0f, sc);
            size(row, R.id.r_prof, 7.0f, sc);
            size(row, R.id.r_l1, 6.6f, sc);
            size(row, R.id.r_l2, 6.6f, sc);
            size(row, R.id.r_l3, 6.6f, sc);
        } else {
            size(row, R.id.r_step, 6.8f, sc);
            size(row, R.id.r_bal, 6.8f, sc);
            size(row, R.id.r_l1, 6.8f, sc);
        }
    }

    /** Text sizes and padding for the current widget scale. */
    private static void applyScale(Context context, RemoteViews rv, float sc) {
        float density = context.getResources().getDisplayMetrics().density;
        size(rv, R.id.w_tp_title, 9.5f, sc);
        // Green sync-state / account chip: 8.4 sp base (kept from v3.7).
        size(rv, R.id.w_tp_acct, 8.4f, sc);
        size(rv, R.id.w_tp_dep, 8.0f, sc);
        size(rv, R.id.w_tp_change, 7.2f, sc);
        size(rv, R.id.w_tp_tp, 7.6f, sc);
        size(rv, R.id.w_tp_sync, 7.4f, sc);
        size(rv, R.id.w_tp_reset, 7.4f, sc);
        size(rv, R.id.w_tp_open, 7.4f, sc);
        size(rv, R.id.w_tp_msg, 6.8f, sc);
        size(rv, R.id.w_tp_live, 6.6f, sc);
        size(rv, R.id.w_tp_step, 6.3f, sc);
        size(rv, R.id.w_tp_livechip, 6.3f, sc);
        int chpx = Math.max(2, Math.round(4f * sc * density));
        int chpy = Math.max(1, Math.round(1.5f * sc * density));
        rv.setViewPadding(R.id.w_tp_step, chpx, chpy, chpx, chpy);
        rv.setViewPadding(R.id.w_tp_livechip, chpx, chpy, chpx, chpy);
        int pad = Math.max(1, Math.round(4f * Math.min(sc, 1.6f) * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(1, Math.round(3f * Math.min(sc, 1.6f) * density));
        rv.setViewPadding(R.id.tp_card, cpad, cpad, cpad, cpad);
        int apx = Math.max(2, Math.round(5f * sc * density));
        int apy = Math.max(1, Math.round(3f * sc * density));
        rv.setViewPadding(R.id.w_tp_acct, apx, apy, apx, apy);
    }

    private static void size(RemoteViews rv, int viewId, float baseSp, float sc) {
        rv.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, baseSp * sc);
    }
}
