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

import org.json.JSONObject;

/**
 * 2 Page Dashboard widget in the Market Maker Dashboard table style (MQL5
 * product 58535), same look as the 3x ADR widget. It holds the two live
 * BTMMHACK pages in one widget:
 *   page 1 HIGH LOW (/)        High Low Alerts: 3 alert switches (last week,
 *                              last month, Asia 15m) and one row per pair with
 *                              6 state cells (ARMED / FIRED / BEYOND)
 *   page 2 PEAKS    (/tracker) Peak Formations tracker: the all-pairs 3x ADR table
 * The deep blue arrow cells in the top bar (left = previous page, right = next
 * page) switch the page of that widget instance; the page number is saved per
 * widget id. Tapping the table opens the matching web page; tap SYNC to
 * refresh both APIs now.
 *
 * v3.30 (user picks): page 1 has the "Option 1" layout (switch row + state
 * matrix), the bottom row is "layout C" (footer text left, one compact CLEAR
 * chip right; no theme chip), and the state cells use the new colours:
 *   CLEAR OFF (default, "solid version of the new colours"): ARMED solid deep
 *     blue, FIRED solid red at a HIGH / solid blue at a LOW, BEYOND solid
 *     yellow (black text), dark card stays;
 *   CLEAR ON (pref dash_clear_on): ARMED clear, FIRED 50 % red / blue,
 *     BEYOND solid yellow, black text, and the dark card is removed so the
 *     phone wallpaper shows through (page 2 keeps its card).
 * A group whose switch is OFF shows its 2 cells grey. A tap on a switch cell
 * POSTs /api/alert-switches (loopback, like the other widget POSTs) on a
 * background thread, then fetches the fresh status and re-renders.
 *
 * The arrows, SYNC, the CLEAR chip, the switch cells and the table tap give a
 * short vibration (Haptic; the table tap runs through OpenActivity). Read
 * only: the widget only calls public GET APIs and the loopback switch route.
 * Nothing places or changes an order. Not financial advice.
 *
 * The row boxes are cleared with removeAllViews before the rows are added: the
 * launcher re-applies the same layout to the old view tree on every update, so
 * without the clear each update would add another set of rows.
 */
public class DashWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.DASH_REFRESH";
    static final String ACTION_PREV = "com.btmmhack.adrwidget.DASH_PREV";
    static final String ACTION_NEXT = "com.btmmhack.adrwidget.DASH_NEXT";
    static final String ACTION_CLEAR = "com.btmmhack.adrwidget.DASH_CLEAR";
    static final String ACTION_SWITCH = "com.btmmhack.adrwidget.DASH_SWITCH";
    static final String EXTRA_GRP = "grp";
    private static final String K_PAGE = "dash_page_";
    // Design size of the widget in dp: the 4x5 default (scale 1.0).
    private static final float BASE_W_DP = 270f;
    private static final float BASE_H_DP = 320f;
    // Switch cells (page 1), in the same order as Dash.GROUPS.
    private static final String[] SW_LABELS = {"LAST WEEK", "LAST MONTH", "ASIA 15M"};
    // The 6 state cells of one pair row, in the same order as Dash.AlertsRow.cells.
    private static final int[] STATE_IDS = {R.id.a_wh, R.id.a_wl, R.id.a_mh, R.id.a_ml, R.id.a_ah, R.id.a_al};

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        Diag.log(context, "dash.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
        AdrStatusService.ensureRunning(context);
        renderIds(context, appWidgetManager, appWidgetIds, null);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        // Use the options passed in: they hold the new size at once.
        renderIds(context, appWidgetManager, new int[]{appWidgetId}, newOptions);
    }

    @Override
    public void onEnabled(Context context) {
        AdrStatusService.ensureRunning(context);
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        SharedPreferences.Editor e = Api.prefs(context).edit();
        for (int id : appWidgetIds) e.remove(K_PAGE + id);
        e.apply();
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action)) {
            Haptic.tick(context);
            AdrStatusService.requestRefresh(context);
            return;
        }
        if (ACTION_CLEAR.equals(action)) {
            // CLEAR chip: see-through state cells on / off (all Dash widgets share it), no network.
            Haptic.tick(context);
            SharedPreferences p = Api.prefs(context);
            p.edit().putBoolean(Dash.PREF_CLEAR, !p.getBoolean(Dash.PREF_CLEAR, false)).apply();
            try {
                renderAll(context);
            } catch (Exception ignored) {
                // Never crash from a widget tap.
            }
            return;
        }
        if (ACTION_SWITCH.equals(action)) {
            String grp = intent.getStringExtra(EXTRA_GRP);
            if (!"week".equals(grp) && !"month".equals(grp) && !"asia".equals(grp)) return;
            Haptic.tick(context);
            try {
                toggleSwitch(context, grp);
            } catch (Exception ignored) {
                // Never crash from a widget tap.
            }
            return;
        }
        if (ACTION_PREV.equals(action) || ACTION_NEXT.equals(action)) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return;
            Haptic.tick(context);
            int page = pageOf(context, id);
            page = ACTION_NEXT.equals(action) ? (page + 1) % Dash.PAGES : (page + Dash.PAGES - 1) % Dash.PAGES;
            Api.prefs(context).edit().putInt(K_PAGE + id, page).apply();
            try {
                AppWidgetManager mgr = AppWidgetManager.getInstance(context);
                renderIds(context, mgr, new int[]{id}, null);
            } catch (Exception ignored) {
                // Never crash from a widget tap.
            }
            return;
        }
        super.onReceive(context, intent);
    }

    /**
     * Flip one alert switch on the phone server (POST /api/alert-switches on a
     * background thread, loopback), then fetch the fresh status and re-render.
     * The current value comes from the saved compact /api/status payload. On
     * any error nothing changes: the next status refresh shows the real value.
     */
    private static void toggleSwitch(Context context, final String grp) {
        final Context app = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String raw = Api.prefs(app).getString(Api.K_AL_PAYLOAD, null);
                    boolean[] cur = Dash.switchesOf(raw);
                    boolean now = "week".equals(grp) ? cur[0] : "month".equals(grp) ? cur[1] : cur[2];
                    JSONObject body = new JSONObject();
                    body.put(grp, !now);
                    Api.postAlertSwitches(app, body.toString());
                    Api.fetchAlerts(app);
                } catch (Exception ignored) {
                    // Keep the saved payload; the next poll brings the real switches.
                }
                try {
                    renderAll(app);
                } catch (Exception ignored) {
                    // Never crash from a widget tap.
                }
            }
        }, "dash-switch");
        t.setDaemon(true);
        t.start();
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, DashWidgetProvider.class));
            renderIds(context, mgr, ids, null);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    static int pageOf(Context context, int appWidgetId) {
        int p = Api.prefs(context).getInt(K_PAGE + appWidgetId, 0);
        return p < 0 || p >= Dash.PAGES ? 0 : p;
    }

    /**
     * Renders each widget id with the scale for its own current size.
     * options (may be null) is the size bundle from onAppWidgetOptionsChanged;
     * it is used for the single widget id of that callback.
     */
    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options) {
        if (mgr == null || ids == null || ids.length == 0) return;
        Tracker tracker;
        Dash.Alerts alerts;
        try {
            tracker = Api.current(context);
            alerts = Api.currentAlerts(context);
        } catch (Exception e) {
            return;
        }
        boolean one = ids.length == 1;
        for (int id : ids) {
            try {
                RemoteViews rv = buildViews(context, mgr, id, tracker, alerts, one ? options : null);
                mgr.updateAppWidget(id, rv);
            } catch (Exception ignored) {
                // Never crash from a widget refresh.
            }
        }
    }

    /**
     * Scale factor for one widget instance, from its current size in dp.
     * 1.0 at the base 4x5 size (270 x 320 dp). The smaller of the width and
     * height ratios is used, so text fits both ways.
     */
    static float scaleFor(Context context, AppWidgetManager mgr, int appWidgetId, Bundle options) {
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
                // MIN_WIDTH + MAX_HEIGHT describe portrait; MAX_WIDTH + MIN_HEIGHT describe landscape.
                wDp = land ? maxW : minW;
                hDp = land ? minH : maxH;
                if (wDp <= 0) wDp = land ? minW : maxW;
                if (hDp <= 0) hDp = land ? maxH : minH;
            }
        } catch (Exception ignored) {
            // Use the base size below.
        }
        if (wDp <= 0) wDp = 270;
        if (hDp <= 0) hDp = 320;
        float sc = Math.min(wDp / BASE_W_DP, hDp / BASE_H_DP);
        if (sc < 0.6f) sc = 0.6f;
        if (sc > 2.4f) sc = 2.4f;
        return sc;
    }

    private static RemoteViews buildViews(Context context, AppWidgetManager mgr, int appWidgetId,
                                          Tracker t, Dash.Alerts al, Bundle options) {
        String pkg = context.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, R.layout.widget_dash);
        float sc = scaleFor(context, mgr, appWidgetId, options);
        int page = pageOf(context, appWidgetId);
        boolean alertsPage = page == Dash.PAGE_ALERTS;
        boolean clearOn = al.clearOn;

        String state;
        int stateBg;
        int stateColor;
        String footer;
        if (page == Dash.PAGE_TRACKER) {
            state = t.state;
            stateBg = t.stateBg;
            stateColor = t.stateTextColor;
            footer = Dash.trackerFooter(t);
        } else {
            state = al.state;
            stateBg = al.stateBg;
            stateColor = al.stateColor;
            footer = al.footer;
        }

        // CLEAR ON on page 1: no dark card, the phone wallpaper shows through the
        // ARMED cells and the gaps. Page 2 and CLEAR OFF keep the dark card.
        if (alertsPage && clearOn) rv.setInt(R.id.widget_root, "setBackgroundColor", 0x00000000);
        else rv.setInt(R.id.widget_root, "setBackgroundResource", R.drawable.widget_bg);

        rv.setTextViewText(R.id.w_title, Dash.title(page));
        rv.setTextViewText(R.id.w_state, state);
        rv.setInt(R.id.w_state, "setBackgroundColor", stateBg);
        rv.setTextColor(R.id.w_state, stateColor);
        rv.setTextViewText(R.id.w_footer, footer);
        rv.setTextColor(R.id.w_footer, alertsPage && clearOn ? Dash.FG_FOOTER_CLEAR : Dash.FG_FOOTER);

        rv.setViewVisibility(R.id.p_alerts, alertsPage ? View.VISIBLE : View.GONE);
        rv.setViewVisibility(R.id.p_tracker, alertsPage ? View.GONE : View.VISIBLE);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

        // CLEAR chip (bottom row, page 1 only): green ON, grey OFF.
        rv.setViewVisibility(R.id.w_clear, alertsPage ? View.VISIBLE : View.GONE);
        rv.setTextViewText(R.id.w_clear, clearOn ? "CLEAR ON" : "CLEAR OFF");
        rv.setInt(R.id.w_clear, "setBackgroundColor", clearOn ? Dash.BG_SW_ON : Dash.BG_SW_OFF);
        rv.setTextColor(R.id.w_clear, Dash.FG_SW);
        Intent ci = new Intent(context, DashWidgetProvider.class);
        ci.setAction(ACTION_CLEAR);
        ci.setData(Uri.parse("btmmdash://clear/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_clear, PendingIntent.getBroadcast(context, appWidgetId * 10 + 4, ci, flags));

        // The launcher re-applies this layout to the existing view tree when
        // the layout id is the same. Clear the rows added last time first,
        // otherwise every refresh, resize or page change adds another set.
        rv.removeAllViews(R.id.a_rows);
        rv.removeAllViews(R.id.t_rows);

        if (alertsPage) {
            // Switch row: LAST WEEK / LAST MONTH / ASIA 15M, green ON, grey OFF.
            boolean[] sw = {al.swWeek, al.swMonth, al.swAsia};
            int[] swIds = {R.id.a_sw_week, R.id.a_sw_month, R.id.a_sw_asia};
            for (int i = 0; i < swIds.length; i++) {
                rv.setTextViewText(swIds[i], SW_LABELS[i] + "  " + (sw[i] ? "ON" : "OFF"));
                rv.setInt(swIds[i], "setBackgroundColor", sw[i] ? Dash.BG_SW_ON : Dash.BG_SW_OFF);
                rv.setTextColor(swIds[i], Dash.FG_SW);
                rv.setOnClickPendingIntent(swIds[i], switchIntent(context, appWidgetId, Dash.GROUPS[i], appWidgetId * 10 + 5 + i, flags));
            }
            if (al.rows.isEmpty()) {
                rv.setViewVisibility(R.id.a_rows, View.GONE);
                rv.setViewVisibility(R.id.a_msg, View.VISIBLE);
                rv.setTextViewText(R.id.a_msg, al.message);
                rv.setTextViewTextSize(R.id.a_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            } else {
                rv.setViewVisibility(R.id.a_msg, View.GONE);
                rv.setViewVisibility(R.id.a_rows, View.VISIBLE);
                for (int i = 0; i < al.rows.size(); i++) {
                    Dash.AlertsRow r = al.rows.get(i);
                    RemoteViews row = new RemoteViews(pkg, R.layout.widget_dash_row_a);
                    setCell(row, R.id.a_sym, r.sym, r.symBg, r.symColor);
                    for (int c = 0; c < STATE_IDS.length; c++) {
                        Dash.StateCell cell = r.cells[c];
                        setCell(row, STATE_IDS[c], cell.text, cell.bg, cell.fg);
                    }
                    sizeAlertRow(row, sc);
                    rv.addView(R.id.a_rows, row);
                }
            }
        } else {
            if (t.rows.isEmpty()) {
                rv.setViewVisibility(R.id.t_rows, View.GONE);
                rv.setViewVisibility(R.id.t_msg, View.VISIBLE);
                rv.setTextViewText(R.id.t_msg, t.message);
                rv.setTextViewTextSize(R.id.t_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            } else {
                rv.setViewVisibility(R.id.t_msg, View.GONE);
                rv.setViewVisibility(R.id.t_rows, View.VISIBLE);
                for (int i = 0; i < t.rows.size(); i++) {
                    Tracker.Row r = t.rows.get(i);
                    RemoteViews row = new RemoteViews(pkg, R.layout.widget_adr_row);
                    setCell(row, R.id.c_sym, r.sym, r.symBg, r.symColor);
                    setCell(row, R.id.c_pf, r.pf, r.pfBg, r.pfColor);
                    setCell(row, R.id.c_status, r.status, r.statusBg, r.statusColor);
                    setCell(row, R.id.c_rt, r.rt, r.rtBg, r.rtColor);
                    setCell(row, R.id.c_adr, r.adr, r.adrBg, r.adrColor);
                    setCell(row, R.id.c_dr, r.dr, r.drBg, r.drColor);
                    setCell(row, R.id.c_lad, r.lad, r.ladBg, r.ladColor);
                    sizeTrackerRow(row, sc);
                    rv.addView(R.id.t_rows, row);
                }
            }
        }

        applyScale(context, rv, sc);

        // Tapping the table vibrates, then opens the web page of the current page.
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.url(page)));

        // Arrow cells change the page of this widget instance.
        rv.setOnClickPendingIntent(R.id.w_prev, pageIntent(context, appWidgetId, ACTION_PREV, appWidgetId * 10 + 1, flags));
        rv.setOnClickPendingIntent(R.id.w_next, pageIntent(context, appWidgetId, ACTION_NEXT, appWidgetId * 10 + 2, flags));

        // Pink SYNC cell refreshes both APIs now.
        Intent ref = new Intent(context, DashWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        ref.setData(Uri.parse("btmmdash://refresh/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, appWidgetId * 10 + 3, ref, flags));
        return rv;
    }

    private static PendingIntent pageIntent(Context context, int appWidgetId, String action, int req, int flags) {
        Intent i = new Intent(context, DashWidgetProvider.class);
        i.setAction(action);
        // Unique data per widget and action, so each widget keeps its own PendingIntent.
        i.setData(Uri.parse("btmmdash://" + action + "/" + appWidgetId));
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(context, req, i, flags);
    }

    /** Tap on one of the 3 alert switch cells: toggles that switch on the server. */
    private static PendingIntent switchIntent(Context context, int appWidgetId, String grp, int req, int flags) {
        Intent i = new Intent(context, DashWidgetProvider.class);
        i.setAction(ACTION_SWITCH);
        i.setData(Uri.parse("btmmdash://switch/" + appWidgetId + "/" + grp));
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        i.putExtra(EXTRA_GRP, grp);
        return PendingIntent.getBroadcast(context, req, i, flags);
    }

    private static void setCell(RemoteViews rv, int viewId, String text, int bg, int fg) {
        rv.setTextViewText(viewId, text);
        rv.setInt(viewId, "setBackgroundColor", bg);
        rv.setTextColor(viewId, fg);
    }

    /** Text sizes for one HIGH LOW pair row. */
    private static void sizeAlertRow(RemoteViews row, float sc) {
        size(row, R.id.a_sym, 7.6f, sc);
        for (int id : STATE_IDS) size(row, id, 6.3f, sc);
    }

    /** Text sizes for one PEAKS pair row (same as the 3x ADR widget). */
    private static void sizeTrackerRow(RemoteViews row, float sc) {
        size(row, R.id.c_sym, 9f, sc);
        size(row, R.id.c_pf, 8f, sc);
        size(row, R.id.c_status, 7.5f, sc);
        size(row, R.id.c_rt, 7.5f, sc);
        size(row, R.id.c_adr, 8f, sc);
        size(row, R.id.c_dr, 8f, sc);
        size(row, R.id.c_lad, 7.5f, sc);
    }

    /** Sets text sizes and padding for the current widget scale. */
    private static void applyScale(Context context, RemoteViews rv, float sc) {
        float density = context.getResources().getDisplayMetrics().density;
        // Top bar.
        size(rv, R.id.w_prev, 14f, sc);
        size(rv, R.id.w_next, 14f, sc);
        size(rv, R.id.w_sync, 7.8f, sc);
        size(rv, R.id.w_title, 9.2f, sc);
        size(rv, R.id.w_state, 8.5f, sc);
        int logoPad = Math.max(1, Math.round(2f * sc * density));
        rv.setViewPadding(R.id.w_logo, 0, logoPad, 0, logoPad);
        // HIGH LOW switch cells and column headers.
        size(rv, R.id.a_sw_week, 7.2f, sc);
        size(rv, R.id.a_sw_month, 7.2f, sc);
        size(rv, R.id.a_sw_asia, 7.2f, sc);
        size(rv, R.id.h_a_sym, 6.5f, sc);
        size(rv, R.id.h_a_week, 6.5f, sc);
        size(rv, R.id.h_a_month, 6.5f, sc);
        size(rv, R.id.h_a_asia, 6.5f, sc);
        // PEAKS column headers.
        size(rv, R.id.h_t_sym, 7f, sc);
        size(rv, R.id.h_t_pf, 7f, sc);
        size(rv, R.id.h_t_status, 7f, sc);
        size(rv, R.id.h_t_rt, 7f, sc);
        size(rv, R.id.h_t_adr, 7f, sc);
        size(rv, R.id.h_t_dr, 7f, sc);
        size(rv, R.id.h_t_lad, 7f, sc);
        // Footer text and the CLEAR chip.
        size(rv, R.id.w_footer, 8f, sc);
        size(rv, R.id.w_clear, 6.8f, sc);
        int chipX = Math.max(3, Math.round(5f * sc * density));
        int chipY = Math.max(1, Math.round(2f * sc * density));
        rv.setViewPadding(R.id.w_clear, chipX, chipY, chipX, chipY);

        int pad = Math.max(2, Math.round(5f * sc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int footTop = Math.max(1, Math.round(3f * sc * density));
        rv.setViewPadding(R.id.w_footer, 0, footTop, 0, 0);
    }

    private static void size(RemoteViews rv, int viewId, float baseSp, float sc) {
        rv.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, baseSp * sc);
    }
}
