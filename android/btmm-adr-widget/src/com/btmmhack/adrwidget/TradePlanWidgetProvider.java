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
    static final long RESET_CONFIRM_MS = 15000L;
    // Row colours from the sheet look: current row blue, done rows dim, future rows light.
    static final int ROW_BG_NOW = 0xFF1F5AA8;
    static final int ROW_FG_NOW = 0xFFFFFFFF;
    static final int ROW_FG_DONE = 0xFF8AA0BD;
    static final int ROW_FG_NEXT = 0xFFE6EDF6;
    static final int ROW_MONTH = 0xFFCFA93C;
    static final int ROW_BG_CLEAR = 0x00000000;
    // Thin grid lines (like the sheet cell borders): dim on dark rows, light on the blue current row.
    static final int ROW_LINE = 0xFF2B3A4E;
    static final int ROW_LINE_NOW = 0xFF4E86D6;
    // Vertical cell separators of one row: after month, step, balance, profit, TP1, TP2.
    private static final int[] ROW_SEPS = {R.id.r_s1, R.id.r_s2, R.id.r_s3, R.id.r_s4, R.id.r_s5, R.id.r_s6};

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
            renderIds(context, mgr, ids, null);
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
        boolean one = ids.length == 1;
        for (int id : ids) {
            try {
                int[] sz = sizeDp(context, mgr, id, one ? options : null);
                RemoteViews rv = buildViews(context, id, m, tapErr, resetArmed, sz[0], sz[1]);
                mgr.updateAppWidget(id, rv);
            } catch (Exception ignored) {
                // Never crash from a widget refresh.
            }
        }
    }

    /** Widget size in dp (portrait: MIN_WIDTH x MAX_HEIGHT; landscape: MAX_WIDTH x MIN_HEIGHT). */
    static int[] sizeDp(Context context, AppWidgetManager mgr, int appWidgetId, Bundle options) {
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

    private static RemoteViews buildViews(Context context, int appWidgetId, TradePlan.Model m, String tapErr, boolean resetArmed, int wDp, int hDp) {
        String pkg = context.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, R.layout.widget_trade_plan);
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
        rv.removeAllViews(R.id.w_tp_rows);
        if (m.ladder.isEmpty()) {
            rv.setViewVisibility(R.id.w_tp_rows, View.GONE);
            return;
        }
        rv.setViewVisibility(R.id.w_tp_rows, View.VISIBLE);
        int total = m.ladder.size();
        int fit = TradePlan.rowsFit(hDp, sc, total);
        int start = TradePlan.windowStart(m.step, fit, total);
        int shown = 0;
        for (int i = 0; i < total && shown < fit; i++) {
            TradePlan.Row r = m.ladder.get(i);
            if (r.n < start) continue;
            RemoteViews row = new RemoteViews(pkg, R.layout.widget_trade_plan_row);
            boolean now = r.n == m.step;
            boolean done = r.n < m.step;
            int col = now ? ROW_FG_NOW : done ? ROW_FG_DONE : ROW_FG_NEXT;
            row.setTextViewText(R.id.r_month, TradePlan.rowMonth(r));
            row.setTextViewText(R.id.r_step, TradePlan.rowStep(r));
            row.setTextViewText(R.id.r_bal, TradePlan.rowBalance(r, m.currency));
            row.setTextViewText(R.id.r_prof, TradePlan.rowProfit(r, m.currency));
            row.setTextViewText(R.id.r_l1, TradePlan.rowLot(r, 0));
            row.setTextViewText(R.id.r_l2, TradePlan.rowLot(r, 1));
            row.setTextViewText(R.id.r_l3, TradePlan.rowLot(r, 2));
            row.setInt(R.id.r_root, "setBackgroundColor", now ? ROW_BG_NOW : ROW_BG_CLEAR);
            row.setInt(R.id.r_line, "setBackgroundColor", now ? ROW_LINE_NOW : ROW_LINE);
            for (int s = 0; s < ROW_SEPS.length; s++) row.setInt(ROW_SEPS[s], "setBackgroundColor", now ? ROW_LINE_NOW : ROW_LINE);
            row.setTextColor(R.id.r_month, ROW_MONTH);
            row.setTextColor(R.id.r_step, col);
            row.setTextColor(R.id.r_bal, col);
            row.setTextColor(R.id.r_prof, col);
            row.setTextColor(R.id.r_l1, col);
            row.setTextColor(R.id.r_l2, col);
            row.setTextColor(R.id.r_l3, col);
            // No bold switch per row here (RemoteViews cannot set a Typeface by reflection):
            // the current row stands out with the blue bar and white numbers.
            size(row, R.id.r_month, 6.4f, sc);
            size(row, R.id.r_step, 7.0f, sc);
            size(row, R.id.r_bal, 7.0f, sc);
            size(row, R.id.r_prof, 7.0f, sc);
            size(row, R.id.r_l1, 6.6f, sc);
            size(row, R.id.r_l2, 6.6f, sc);
            size(row, R.id.r_l3, 6.6f, sc);
            rv.addView(R.id.w_tp_rows, row);
            shown++;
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
