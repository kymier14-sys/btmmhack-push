package com.btmmhack.botwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.widget.RemoteViews;

/**
 * Home screen widget in the Market Maker Dashboard look (MQL5 product 58535):
 * table of colour-coded cells. Tapping the table opens the /bot page;
 * tapping the pink SYNC cell refreshes now; tapping the FLATTEN cell (or its
 * header) opens the confirm dialog that queues a close-only flatten command.
 *
 * The widget is scalable. Row heights use weights and cells fill their row, so
 * the table fills any widget size. On resize (onAppWidgetOptionsChanged) the
 * text sizes and padding are scaled to the new size in dp.
 */
public class BotWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.botwidget.ACTION_REFRESH";
    // Design size of the widget in dp: the 4x3 default (scale 1.0).
    private static final float BASE_W_DP = 250f;
    private static final float BASE_H_DP = 150f;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        BotStatusService.ensureRunning(context);
        renderIds(context, appWidgetManager, appWidgetIds);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        renderIds(context, appWidgetManager, new int[]{appWidgetId});
    }

    @Override
    public void onEnabled(Context context) {
        BotStatusService.ensureRunning(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action)) {
            BotStatusService.requestRefresh(context);
        } else {
            super.onReceive(context, intent);
        }
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, BotWidgetProvider.class));
            renderIds(context, mgr, ids);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    /** Renders each widget id with the scale for its own current size. */
    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids) {
        if (mgr == null || ids == null || ids.length == 0) return;
        Display d;
        try {
            d = Display.build(context);
        } catch (Exception e) {
            return;
        }
        for (int id : ids) {
            try {
                mgr.updateAppWidget(id, buildViews(context, mgr, id, d));
            } catch (Exception ignored) {
                // Never crash from a widget refresh.
            }
        }
    }

    /**
     * Scale factor for one widget instance, from its current size in dp.
     * 1.0 at the base 4x3 size (250 x 150 dp). The smaller of the width and
     * height ratios is used, so text fits both ways.
     */
    static float scaleFor(Context context, AppWidgetManager mgr, int appWidgetId) {
        int wDp = 0;
        int hDp = 0;
        try {
            Bundle o = mgr != null ? mgr.getAppWidgetOptions(appWidgetId) : null;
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
        if (wDp <= 0) wDp = 250;
        if (hDp <= 0) hDp = 150;
        float sc = Math.min(wDp / BASE_W_DP, hDp / BASE_H_DP);
        if (sc < 0.65f) sc = 0.65f;
        if (sc > 2.2f) sc = 2.2f;
        return sc;
    }

    private static RemoteViews buildViews(Context context, AppWidgetManager mgr, int appWidgetId, Display d) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_bot);

        rv.setTextViewText(R.id.w_state, d.state);
        rv.setInt(R.id.w_state, "setBackgroundColor", d.stateBg);

        rv.setTextViewText(R.id.w_mode, d.modeText);
        rv.setInt(R.id.w_mode, "setBackgroundColor", d.modeBg);
        rv.setTextViewText(R.id.w_trades, d.tradesText);
        rv.setInt(R.id.w_trades, "setBackgroundColor", d.tradesBg);
        rv.setTextViewText(R.id.w_pnl, d.pnlText);
        rv.setInt(R.id.w_pnl, "setBackgroundColor", d.pnlBg);
        rv.setTextViewText(R.id.w_streak, d.streakText);
        rv.setInt(R.id.w_streak, "setBackgroundColor", d.streakBg);

        rv.setTextViewText(R.id.w_open, d.openText);
        rv.setInt(R.id.w_open, "setBackgroundColor", d.openBg);
        rv.setTextViewText(R.id.w_session, d.sessionText);
        rv.setInt(R.id.w_session, "setBackgroundColor", d.sessionBg);
        rv.setTextViewText(R.id.w_next, d.nextText);
        rv.setInt(R.id.w_next, "setBackgroundColor", d.nextBg);
        rv.setTextViewText(R.id.w_event, d.eventShort);
        rv.setInt(R.id.w_event, "setBackgroundColor", d.eventBg);

        rv.setTextViewText(R.id.w_footer, d.footer);

        applyScale(context, rv, scaleFor(context, mgr, appWidgetId));

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(Api.PAGE_URL));
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        rv.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 1, open, flags));

        Intent ref = new Intent(context, BotWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, 2, ref, flags));

        // The FLATTEN cell (and its header) opens the confirm dialog, not /bot.
        Intent flat = new Intent(context, FlattenActivity.class);
        flat.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent fp = PendingIntent.getActivity(context, 4, flat, flags);
        rv.setOnClickPendingIntent(R.id.w_open, fp);
        rv.setOnClickPendingIntent(R.id.h2_open, fp);
        return rv;
    }

    /** Sets text sizes and padding for the current widget scale. */
    private static void applyScale(Context context, RemoteViews rv, float sc) {
        float density = context.getResources().getDisplayMetrics().density;
        // Top row.
        size(rv, R.id.w_sync, 8f, sc);
        size(rv, R.id.w_title, 10f, sc);
        size(rv, R.id.w_state, 9f, sc);
        int logoPad = Math.max(1, Math.round(2f * sc * density));
        rv.setViewPadding(R.id.w_logo, 0, logoPad, 0, logoPad);
        // Table 1 headers and cells.
        size(rv, R.id.h1_sym, 8f, sc);
        size(rv, R.id.h1_mode, 8f, sc);
        size(rv, R.id.h1_trades, 8f, sc);
        size(rv, R.id.h1_pnl, 8f, sc);
        size(rv, R.id.h1_streak, 8f, sc);
        size(rv, R.id.w_sym, 11f, sc);
        size(rv, R.id.w_mode, 10f, sc);
        size(rv, R.id.w_trades, 10f, sc);
        size(rv, R.id.w_pnl, 10f, sc);
        size(rv, R.id.w_streak, 10f, sc);
        // Table 2 headers and cells.
        size(rv, R.id.h2_open, 8f, sc);
        size(rv, R.id.h2_session, 8f, sc);
        size(rv, R.id.h2_next, 8f, sc);
        size(rv, R.id.h2_event, 8f, sc);
        size(rv, R.id.w_open, 8f, sc);
        size(rv, R.id.w_session, 8f, sc);
        size(rv, R.id.w_next, 8f, sc);
        size(rv, R.id.w_event, 8f, sc);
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
