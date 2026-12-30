package com.btmmhack.adrwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

/**
 * Market Reversals dashboard widget (v3.77): the watch-list pairs x time
 * frames matrix (SYMBOL | H1 | M15 | H8) built from GET /api/reversals (read
 * only: the phone server runs the Market Reversal rule on the saved charts,
 * no E8 call, no orders).
 *
 * Full card: top bar (pink SYNC cell, gold title with logo, state cell),
 * amber column headers, one row per watch-list pair with the colored state
 * cells (UP / DOWN leg with pips to the break edge, SHIFT, RE-TEST, -) and
 * the footer line (newest Market Reversal alert). Mini card (below 220 x 230
 * dp): up to 3 pairs, SYMBOL | STATE | TF with the strongest cell of the
 * pair. Tap the card = open the alerts page (/); tap SYNC = refresh now.
 * Size, scale, theme and render cache follow the other BTMMHACK widgets.
 */
public class ReversalsWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.REV_REFRESH";
    // Design size of the full card in dp: the 4x4 default (scale 1.0).
    private static final float BASE_W_DP = 270f;
    private static final float BASE_H_DP = 250f;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        Diag.log(context, "rev.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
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
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, ReversalsWidgetProvider.class));
            renderIds(context, mgr, ids, null);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options) {
        if (mgr == null || ids == null || ids.length == 0) return;
        Reversals t;
        try {
            t = Api.currentReversals(context);
        } catch (Exception e) {
            return;
        }
        SharedPreferences p = Api.prefs(context);
        boolean white = WidgetTheme.isWhite(context);
        String errSig = WidgetRenderCache.err(p.getString(Api.K_REV_ERR, null), p.getLong(Api.K_REV_TRY, 0L));
        String dataSig = WidgetRenderCache.norm(p.getString(Api.K_REV_PAYLOAD, null));
        boolean one = ids.length == 1;
        for (int id : ids) {
            try {
                int[] sz = sizeDp(context, mgr, id, one ? options : null);
                // Skip the rebuild when nothing shown on the card changed (v3.70).
                String sig = "rev|" + sz[0] + "x" + sz[1] + "|" + (white ? "w" : "d") + "|" + t.state + "|" + errSig + "|" + dataSig;
                if (WidgetRenderCache.isSame("rev", id, sig)) continue;
                RemoteViews rv = buildViews(context, mgr, id, t, one ? options : null);
                mgr.updateAppWidget(id, rv);
                WidgetRenderCache.remember("rev", id, sig);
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
        if (hDp <= 0) hDp = 250;
        return new int[]{wDp, hDp};
    }

    /** Scale factor for one widget instance from its current size in dp (1.0 at 270 x 250 dp). */
    static float scaleFor(Context context, AppWidgetManager mgr, int appWidgetId, Bundle options) {
        int[] sz = sizeDp(context, mgr, appWidgetId, options);
        float sc = Math.min(sz[0] / BASE_W_DP, sz[1] / BASE_H_DP);
        if (sc < 0.6f) sc = 0.6f;
        if (sc > 2.4f) sc = 2.4f;
        return sc;
    }

    /**
     * Mini card (below 220 x 230 dp, Tracker.widgetIsMini): pink sync cell,
     * gold title with logo, state cell, header SYMBOL | STATE | TF, up to 3
     * pair rows (the strongest cell of each pair) and the footer.
     */
    private static RemoteViews buildMiniViews(Context context, Reversals t, int wDp, int hDp) {
        String pkg = context.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, R.layout.widget_reversals_mini);
        boolean white = WidgetTheme.isWhite(context);
        WidgetTheme.apply(rv, R.layout.widget_reversals_mini, white);
        float msc = Tracker.widgetMiniScale(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        rv.setTextViewText(R.id.w_title, "REVERSALS");
        rv.setTextViewText(R.id.w_state, t.state);
        rv.setInt(R.id.w_state, "setBackgroundColor", t.stateBg);
        rv.setTextColor(R.id.w_state, t.stateTextColor);
        rv.setTextViewText(R.id.w_footer, t.footer);

        rv.removeAllViews(R.id.w_rows);
        if (t.rows.isEmpty()) {
            rv.setViewVisibility(R.id.w_rows, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_msg, t.message.replace('\n', ' '));
        } else {
            rv.setViewVisibility(R.id.w_msg, View.GONE);
            rv.setViewVisibility(R.id.w_rows, View.VISIBLE);
            int n = Math.min(Reversals.MINI_ROWS, t.rows.size());
            for (int i = 0; i < n; i++) {
                Reversals.Row r = t.rows.get(i);
                int k = Reversals.primary(r);
                Reversals.Cell c = r.cells[k];
                RemoteViews row = new RemoteViews(pkg, R.layout.widget_reversals_mini_row);
                WidgetTheme.setCell(row, R.id.m_sym, r.sym, r.symBg, r.symColor, white);
                WidgetTheme.setCell(row, R.id.m_state, c.text, c.bg, c.fg, white);
                WidgetTheme.setCell(row, R.id.m_tf, Reversals.TFS[k], Reversals.BG_NONE, Reversals.FG_NONE, white);
                size(row, R.id.m_sym, 7.0f, msc);
                size(row, R.id.m_state, 6.2f, msc);
                size(row, R.id.m_tf, 6.2f, msc);
                rv.addView(R.id.w_rows, row);
            }
        }

        size(rv, R.id.w_sync, 8f, msc);
        size(rv, R.id.w_title, 7.4f, msc);
        size(rv, R.id.w_state, 6.6f, msc);
        size(rv, R.id.w_footer, 5.9f, msc);
        size(rv, R.id.w_msg, 6.6f, msc);
        size(rv, R.id.h_sym, 5.6f, msc);
        size(rv, R.id.h_state, 5.6f, msc);
        size(rv, R.id.h_tf, 5.6f, msc);
        int pad = Math.max(2, Math.round(3f * msc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, 1, Reversals.PAGE_URL));
        Intent ref = new Intent(context, ReversalsWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, 2, ref, flags));
        return rv;
    }

    private static RemoteViews buildViews(Context context, AppWidgetManager mgr, int appWidgetId, Reversals t, Bundle options) {
        int[] sz = sizeDp(context, mgr, appWidgetId, options);
        if (Tracker.widgetIsMini(sz[0], sz[1])) return buildMiniViews(context, t, sz[0], sz[1]);
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_reversals);
        boolean white = WidgetTheme.isWhite(context);
        WidgetTheme.apply(rv, R.layout.widget_reversals, white);
        float sc = scaleFor(context, mgr, appWidgetId, options);

        rv.setTextViewText(R.id.w_state, t.state);
        rv.setInt(R.id.w_state, "setBackgroundColor", t.stateBg);
        rv.setTextColor(R.id.w_state, t.stateTextColor);
        rv.setTextViewText(R.id.w_footer, t.footer);

        // Clear the rows added last time first: the launcher re-applies the
        // layout to the old view tree, so stale rows would stack up.
        rv.removeAllViews(R.id.w_rows);

        if (t.rows.isEmpty()) {
            rv.setViewVisibility(R.id.w_rows, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_msg, t.message);
            rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
        } else {
            rv.setViewVisibility(R.id.w_msg, View.GONE);
            rv.setViewVisibility(R.id.w_rows, View.VISIBLE);
            int[] ids = {R.id.c_h1, R.id.c_m15, R.id.c_h8};
            for (int i = 0; i < t.rows.size(); i++) {
                Reversals.Row r = t.rows.get(i);
                RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.widget_reversals_row);
                WidgetTheme.setCell(row, R.id.c_sym, r.sym, r.symBg, r.symColor, white);
                for (int k = 0; k < 3; k++) {
                    Reversals.Cell c = r.cells[k];
                    WidgetTheme.setCell(row, ids[k], c.text, c.bg, c.fg, white);
                }
                size(row, R.id.c_sym, 8.6f, sc);
                for (int id : ids) size(row, id, 7.4f, sc);
                rv.addView(R.id.w_rows, row);
            }
        }

        applyScale(context, rv, sc);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, 1, Reversals.PAGE_URL));
        Intent ref = new Intent(context, ReversalsWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, 2, ref, flags));
        return rv;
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
        size(rv, R.id.h_h1, 7f, sc);
        size(rv, R.id.h_m15, 7f, sc);
        size(rv, R.id.h_h8, 7f, sc);
        // Footer.
        size(rv, R.id.w_footer, 8f, sc);

        int pad = Math.max(2, Math.round(5f * sc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int footTop = Math.max(1, Math.round(3f * sc * density));
        rv.setViewPadding(R.id.w_footer, 0, footTop, 0, 0);
    }

    private static void size(RemoteViews rv, int viewId, float baseSp, float sc) {
        rv.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, baseSp * sc);
    }
}
