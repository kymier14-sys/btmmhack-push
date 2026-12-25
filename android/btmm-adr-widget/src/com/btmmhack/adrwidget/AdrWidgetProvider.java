package com.btmmhack.adrwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Home screen widget for the 3x ADR dashboard: the /tracker all-pairs table
 * (Market Maker Dashboard look, MQL5 product 58535) as a resizable table.
 * Tapping the table opens /tracker; tapping the pink SYNC cell refreshes now.
 * Both taps give a short vibration (Haptic; the table tap runs through
 * OpenActivity).
 *
 * The widget is scalable like the bot widget. Row heights use weights and
 * cells fill their row, so the table fills any widget size. On resize
 * (onAppWidgetOptionsChanged) text sizes and padding are scaled to the new
 * size in dp. The 12 pair rows are added with RemoteViews.addView from one
 * row template, so the number of pairs comes from /api/tracker. The row box
 * is cleared with removeAllViews before the rows are added: the launcher
 * re-applies the same layout to the old view tree on every update, so without
 * the clear each update would add a second set of pairs (then a third, ...)
 * and squeeze the rows until no text is left.
 */
public class AdrWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.ACTION_REFRESH";
    // Design size of the widget in dp: the 4x5 default (scale 1.0).
    private static final float BASE_W_DP = 270f;
    private static final float BASE_H_DP = 320f;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        Diag.log(context, "adr.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
        AdrStatusService.ensureRunning(context);
        renderIds(context, appWidgetManager, appWidgetIds);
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
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action)) {
            Haptic.tick(context);
            AdrStatusService.requestRefresh(context);
        } else {
            super.onReceive(context, intent);
        }
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, AdrWidgetProvider.class));
            renderIds(context, mgr, ids, null);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids) {
        renderIds(context, mgr, ids, null);
    }

    /**
     * Renders each widget id with the scale for its own current size.
     * options (may be null) is the size bundle from onAppWidgetOptionsChanged;
     * it is used for the single widget id of that callback.
     */
    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options) {
        if (mgr == null || ids == null || ids.length == 0) return;
        Tracker t;
        try {
            t = Api.current(context);
        } catch (Exception e) {
            return;
        }
        boolean one = ids.length == 1;
        for (int id : ids) {
            try {
                RemoteViews rv = buildViews(context, mgr, id, t, one ? options : null);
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

    private static RemoteViews buildViews(Context context, AppWidgetManager mgr, int appWidgetId, Tracker t, Bundle options) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_adr);
        float sc = scaleFor(context, mgr, appWidgetId, options);

        rv.setTextViewText(R.id.w_state, t.state);
        rv.setInt(R.id.w_state, "setBackgroundColor", t.stateBg);
        rv.setTextViewText(R.id.w_footer, t.footer);

        // The launcher re-applies this layout to the existing view tree when
        // the layout id is the same. Clear the rows added last time first,
        // otherwise every refresh or resize adds the 12 rows again.
        rv.removeAllViews(R.id.w_rows);

        if (t.rows.isEmpty()) {
            rv.setViewVisibility(R.id.w_rows, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_msg, t.message);
            rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
        } else {
            rv.setViewVisibility(R.id.w_msg, View.GONE);
            rv.setViewVisibility(R.id.w_rows, View.VISIBLE);
            for (int i = 0; i < t.rows.size(); i++) {
                Tracker.Row r = t.rows.get(i);
                RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_adr_row);
                row.setTextViewText(R.id.c_sym, r.sym);
                row.setInt(R.id.c_sym, "setBackgroundColor", r.symBg);
                row.setTextColor(R.id.c_sym, r.symColor);
                row.setTextViewText(R.id.c_pf, r.pf);
                row.setInt(R.id.c_pf, "setBackgroundColor", r.pfBg);
                row.setTextColor(R.id.c_pf, r.pfColor);
                row.setTextViewText(R.id.c_status, r.status);
                row.setInt(R.id.c_status, "setBackgroundColor", r.statusBg);
                row.setTextColor(R.id.c_status, r.statusColor);
                row.setTextViewText(R.id.c_rt, r.rt);
                row.setInt(R.id.c_rt, "setBackgroundColor", r.rtBg);
                row.setTextColor(R.id.c_rt, r.rtColor);
                row.setTextViewText(R.id.c_adr, r.adr);
                row.setInt(R.id.c_adr, "setBackgroundColor", r.adrBg);
                row.setTextColor(R.id.c_adr, r.adrColor);
                row.setTextViewText(R.id.c_dr, r.dr);
                row.setInt(R.id.c_dr, "setBackgroundColor", r.drBg);
                row.setTextColor(R.id.c_dr, r.drColor);
                row.setTextViewText(R.id.c_lad, r.lad);
                row.setInt(R.id.c_lad, "setBackgroundColor", r.ladBg);
                row.setTextColor(R.id.c_lad, r.ladColor);
                sizeRow(row, sc);
                rv.addView(R.id.w_rows, row);
            }
        }

        applyScale(context, rv, sc);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Table tap: vibrate, then open /tracker (through OpenActivity).
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, 1, Api.PAGE_URL));

        Intent ref = new Intent(context, AdrWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, 2, ref, flags));
        return rv;
    }

    /** Text sizes for one pair row. */
    private static void sizeRow(RemoteViews row, float sc) {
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
        // Top row.
        size(rv, R.id.w_sync, 8f, sc);
        size(rv, R.id.w_title, 9.5f, sc);
        size(rv, R.id.w_state, 9f, sc);
        int logoPad = Math.max(1, Math.round(2f * sc * density));
        rv.setViewPadding(R.id.w_logo, 0, logoPad, 0, logoPad);
        // Column headers.
        size(rv, R.id.h_sym, 7f, sc);
        size(rv, R.id.h_pf, 7f, sc);
        size(rv, R.id.h_status, 7f, sc);
        size(rv, R.id.h_rt, 7f, sc);
        size(rv, R.id.h_adr, 7f, sc);
        size(rv, R.id.h_dr, 7f, sc);
        size(rv, R.id.h_lad, 7f, sc);
        // Footer.
        size(rv, R.id.w_footer, 8f, sc);

        int pad = Math.max(2, Math.round(5f * sc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int footTop = Math.max(1, Math.round(3f * sc * density));
        rv.setViewPadding(R.id.w_footer, 0, footTop, 0, 0);
        // The title logo grows with its cell (layout weight), so it only
        // needs its top/bottom inset scaled.
    }

    private static void size(RemoteViews rv, int viewId, float baseSp, float sc) {
        rv.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, baseSp * sc);
    }
}
