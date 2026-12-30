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

import java.util.List;

/**
 * News Releases widget: high-priority economic releases (release times in
 * Eastern Time, EST in winter and EDT in summer; currency, impact, forecast
 * and previous value) from the ShowMyTrades public calendar,
 * cached by the Worker every 10 minutes (GET /api/news). White card in the
 * look of the Pair Chart card: logo, title, state chip and pink SYNC on top,
 * the next release and its countdown, two blue toggle cells, the list of
 * upcoming releases and a footer. Small sizes (from 1x1 cell up to just under
 * the full card size) use a mini card: NEWS, the state chip, the next release
 * (currency, Eastern Time, time left, and the title when the widget is tall
 * enough) and the same two toggle cells. The toggles save per widget: the first cell
 * switches the impact filter HIGH <-> HIGH+MED, the second cell cycles the
 * window TODAY -> 24H -> WEEK. Each tap gives a short vibration. Tapping the
 * list opens /news (the full calendar page). Read only: the widget only calls
 * the public GET /api/news API. Nothing places or changes an order. Not
 * financial advice.
 *
 * The row box is cleared with removeAllViews before the rows are added: the
 * launcher re-applies the same layout to the old view tree on every update, so
 * without the clear each update would add another set of rows.
 */
public class NewsWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.NEWS_REFRESH";
    static final String ACTION_IMP = "com.btmmhack.adrwidget.NEWS_IMP";
    static final String ACTION_WIN = "com.btmmhack.adrwidget.NEWS_WIN";
    private static final String K_IMP = "news_imp_";
    private static final String K_WIN = "news_win_";

    /** v3.70: drop the cached render signature of one overlay slot (show / edit / delete). */
    static void forgetSlot(int id) {
        WidgetRenderCache.forget("news", id);
    }
    // Design size of the widget in dp: the 4x4 default (scale 1.0).
    private static final float BASE_W_DP = 270f;
    private static final float BASE_H_DP = 290f;
    private static final int MAX_ROWS = 12;
    // Height of the fixed block at scale 1.0: padding, header, next line, toggles, footer.
    private static final float FIXED_DP = 82f;
    // Target height of one release row at scale 1.0.
    private static final float ROW_DP = 21.5f;
    // Small-size mode (mini card). The full card needs at least 162 x 174 dp
    // (scale 0.6, about 3x3); below that, down to 1x1 cell, the mini card is used.
    private static final float MINI_UNDER_W_DP = 162f;
    private static final float MINI_UNDER_H_DP = 174f;
    private static final float MINI_BASE_W_DP = 60f;
    private static final float MINI_BASE_H_DP = 66f;
    private static final float MINI_MIN_SCALE = 0.8f;
    private static final float MINI_MAX_SCALE = 1.9f;
    // The event title line of the mini card needs this much height.
    private static final float MINI_EV_H_DP = 104f;
    // Mini card impact labels: "H+MED" fits the narrow toggle cell of a 1x1 cell.
    static final String[] IMP_MINI_LABELS = {"HIGH", "H+MED"};

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        Diag.log(context, "news.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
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
        for (int id : appWidgetIds) {
            e.remove(K_IMP + id);
            e.remove(K_WIN + id);
        }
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
        if (ACTION_IMP.equals(action) || ACTION_WIN.equals(action)) {
            int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
            if (id == AppWidgetManager.INVALID_APPWIDGET_ID) return;
            Haptic.tick(context);
            SharedPreferences.Editor e = Api.prefs(context).edit();
            if (ACTION_IMP.equals(action)) {
                e.putInt(K_IMP + id, impOf(context, id) == NewsData.IMP_HIGH ? NewsData.IMP_BOTH : NewsData.IMP_HIGH);
            } else {
                e.putInt(K_WIN + id, (winOf(context, id) + 1) % NewsData.WIN_LABELS.length);
            }
            e.apply();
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

    static int impOf(Context context, int appWidgetId) {
        return Api.prefs(context).getInt(K_IMP + appWidgetId, NewsData.IMP_HIGH) == NewsData.IMP_BOTH ? NewsData.IMP_BOTH : NewsData.IMP_HIGH;
    }

    static int winOf(Context context, int appWidgetId) {
        int v = Api.prefs(context).getInt(K_WIN + appWidgetId, NewsData.WIN_TODAY);
        return v < 0 || v >= NewsData.WIN_LABELS.length ? NewsData.WIN_TODAY : v;
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, NewsWidgetProvider.class));
            // Floating widget (v3.36): the overlay's virtual id joins the render list when it shows a News Releases card.
            renderIds(context, mgr, WidgetOverlayService.withOverlay(context, WidgetOverlay.KIND_NEWS, ids), null);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options) {
        if (mgr == null || ids == null || ids.length == 0) return;
        NewsData.News news;
        try {
            news = Api.currentNews(context);
        } catch (Exception e) {
            return;
        }
        SharedPreferences p = Api.prefs(context);
        boolean white = WidgetTheme.isWhite(context);
        String errSig = WidgetRenderCache.err(p.getString(Api.K_NEWS_ERR, null), p.getLong(Api.K_NEWS_TRY, 0L));
        String dataSig = WidgetRenderCache.norm(p.getString(Api.K_NEWS_PAYLOAD, null));
        // The countdown text changes with the clock, so refresh at most once a minute.
        long minute = System.currentTimeMillis() / 60000L;
        boolean one = ids.length == 1;
        for (int id : ids) {
            try {
                int[] sz = sizeDp(context, mgr, id, one ? options : null);
                int imp = impOf(context, id);
                int win = winOf(context, id);
                String sig = "news|" + sz[0] + "x" + sz[1] + "|" + (white ? "w" : "d") + "|i" + imp + "|w" + win
                        + "|" + news.state + "|m" + minute + "|" + errSig + "|" + dataSig;
                if (WidgetRenderCache.isSame("news", id, sig)) continue;
                RemoteViews rv = buildViews(context, id, news, imp, win, sz[0], sz[1]);
                // Floating widget (v3.36): the overlay id goes to the overlay service instead of the launcher.
                WidgetOverlayService.applyRemoteViews(context, mgr, id, rv);
                WidgetRenderCache.remember("news", id, sig);
            } catch (Exception ignored) {
                // Never crash from a widget refresh.
            }
        }
    }

    /** Widget size in dp (portrait: MIN_WIDTH x MAX_HEIGHT; landscape: MAX_WIDTH x MIN_HEIGHT). */
    static int[] sizeDp(Context context, AppWidgetManager mgr, int appWidgetId, Bundle options) {
        // Floating widget (v3.36 / v3.39): the overlay card has the size of News Releases and the slot's 1x / 2x / 3x size scale.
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
        if (hDp <= 0) hDp = 290;
        return new int[]{wDp, hDp};
    }

    /** Scale factor: 1.0 at the base 4x4 size (270 x 290 dp), clamp 0.6 - 2.4. */
    static float scaleFor(int wDp, int hDp) {
        float sc = Math.min(wDp / BASE_W_DP, hDp / BASE_H_DP);
        if (sc < 0.6f) sc = 0.6f;
        if (sc > 2.4f) sc = 2.4f;
        return sc;
    }

    /** How many release rows fit in a widget of this height at this scale. */
    static int rowCount(int hDp, float sc) {
        float rowsDp = Math.max(20f, hDp - FIXED_DP * sc);
        int n = (int) Math.floor(rowsDp / (ROW_DP * sc));
        if (n < 1) n = 1;
        if (n > MAX_ROWS) n = MAX_ROWS;
        return n;
    }

    /** True for small widgets: 1x1 cell up to just under the full card size. */
    static boolean isMini(int wDp, int hDp) {
        return wDp < MINI_UNDER_W_DP || hDp < MINI_UNDER_H_DP;
    }

    /** Scale factor of the mini card: 1.0 near 60 x 66 dp (1x1), clamp 0.8 - 1.9. */
    static float miniScaleFor(int wDp, int hDp) {
        float sc = Math.min(wDp / MINI_BASE_W_DP, hDp / MINI_BASE_H_DP);
        if (sc < MINI_MIN_SCALE) sc = MINI_MIN_SCALE;
        if (sc > MINI_MAX_SCALE) sc = MINI_MAX_SCALE;
        return sc;
    }

    /** Mini card for small widgets (1x1 and up to just under the full card size). */
    private static RemoteViews buildMini(Context context, int appWidgetId, NewsData.News n, int imp, int win, int wDp, int hDp) {
        String pkg = context.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, R.layout.widget_news_mini);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_news_mini, white);
        int dimCol = white ? WidgetTheme.DIM : 0xFFA79FC8;
        int inkCol = white ? WidgetTheme.INK : 0xFFF1EEFF;
        int redCol = white ? WidgetTheme.RED : 0xFFF43F5E;
        float sc = miniScaleFor(wDp, hDp);
        long nowSec = System.currentTimeMillis() / 1000L;

        // "NO DATA" is too wide for the state chip of a 1x1 card next to NEWS: show "EMPTY".
        rv.setTextViewText(R.id.m_state, "NO DATA".equals(n.state) ? "EMPTY" : n.state);
        rv.setInt(R.id.m_state, "setBackgroundColor", n.stateBg);
        rv.setTextColor(R.id.m_state, n.stateColor);
        rv.setTextViewText(R.id.m_imp, IMP_MINI_LABELS[imp]);
        rv.setTextViewText(R.id.m_win, NewsData.WIN_LABELS[win]);

        List<NewsData.Event> vis = NewsData.visible(n, imp, win, nowSec);
        if (vis.isEmpty()) {
            // Nothing matches the filter: no currency chip. The reason shows when there is room.
            rv.setViewVisibility(R.id.m_ccy, View.GONE);
            rv.setViewVisibility(R.id.m_ev, View.GONE);
            rv.setTextViewText(R.id.m_when, "NEXT \u2014");
            rv.setTextColor(R.id.m_when, dimCol);
            rv.setTextViewText(R.id.m_count, n.fetchedAt > 0 && wDp >= 96
                    ? "No " + NewsData.IMP_LABELS[imp] + " in " + NewsData.WIN_LABELS[win] : "");
            rv.setTextColor(R.id.m_count, dimCol);
        } else {
            NewsData.Event e = vis.get(0);
            String wl = NewsData.whenLabel(e.t, nowSec);
            // A day name ("Thu 06:00") is too long for the currency chip in a 1x1 cell.
            boolean today = wl.length() <= 5;
            rv.setViewVisibility(R.id.m_ccy, today || wDp >= 110 ? View.VISIBLE : View.GONE);
            rv.setTextViewText(R.id.m_ccy, e.ccy);
            // Zone label (EST / EDT) on the mini time: always on a today time ("01:00 EST"),
            // on a day-name time ("Thu 01:00 EST") only when the cell is wide enough.
            rv.setTextViewText(R.id.m_when, today || wDp >= 110 ? NewsData.whenLabelZ(e.t, nowSec) : wl);
            rv.setTextColor(R.id.m_when, inkCol);
            rv.setTextViewText(R.id.m_count, "in " + NewsData.countdown(e.t - nowSec));
            rv.setTextColor(R.id.m_count, NewsData.near(vis, nowSec) ? redCol : inkCol);
            if (hDp >= MINI_EV_H_DP) {
                rv.setViewVisibility(R.id.m_ev, View.VISIBLE);
                rv.setTextViewText(R.id.m_ev, e.title);
            } else {
                rv.setViewVisibility(R.id.m_ev, View.GONE);
            }
        }

        size(rv, R.id.m_title, 8.0f, sc);
        size(rv, R.id.m_state, 6.0f, sc);
        size(rv, R.id.m_ccy, 7.4f, sc);
        size(rv, R.id.m_when, 8.6f, sc);
        size(rv, R.id.m_count, 9.4f, sc);
        size(rv, R.id.m_ev, 7.6f, sc);
        size(rv, R.id.m_imp, 6.2f, sc);
        size(rv, R.id.m_win, 6.2f, sc);
        float density = context.getResources().getDisplayMetrics().density;
        // Paddings stop growing at mid scale so the text keeps the room in small cells.
        int pad = Math.max(1, Math.round(3f * Math.min(sc, 1.2f) * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(2, Math.round(4f * Math.min(sc, 1.3f) * density));
        rv.setViewPadding(R.id.m_card, cpad, cpad, cpad, cpad);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Card tap: vibrate, then open the full calendar page (same as the full card).
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.BASE_URL + "/news"));
        // Blue filter cells: change the impact filter or the time window of this widget.
        rv.setOnClickPendingIntent(R.id.m_imp, tapIntent(context, appWidgetId, ACTION_IMP, appWidgetId * 10 + 1, flags));
        rv.setOnClickPendingIntent(R.id.m_win, tapIntent(context, appWidgetId, ACTION_WIN, appWidgetId * 10 + 2, flags));
        return rv;
    }

    private static RemoteViews buildViews(Context context, int appWidgetId, NewsData.News n, int imp, int win, int wDp, int hDp) {
        if (isMini(wDp, hDp)) return buildMini(context, appWidgetId, n, imp, win, wDp, hDp);
        String pkg = context.getPackageName();
        RemoteViews rv = new RemoteViews(pkg, R.layout.widget_news);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_news, white);
        int dimCol = white ? WidgetTheme.DIM : 0xFFA79FC8;
        int inkCol = white ? WidgetTheme.INK : 0xFFF1EEFF;
        int redCol = white ? WidgetTheme.RED : 0xFFF43F5E;
        float sc = scaleFor(wDp, hDp);
        long nowSec = System.currentTimeMillis() / 1000L;

        rv.setTextViewText(R.id.w_state, n.state);
        rv.setInt(R.id.w_state, "setBackgroundColor", n.stateBg);
        rv.setTextColor(R.id.w_state, n.stateColor);
        rv.setTextViewText(R.id.w_imp, NewsData.IMP_LABELS[imp]);
        rv.setTextViewText(R.id.w_win, NewsData.WIN_LABELS[win]);
        rv.setTextViewText(R.id.w_footer, n.footer);

        List<NewsData.Event> vis = NewsData.visible(n, imp, win, nowSec);
        boolean hasData = n.fetchedAt > 0;
        // The launcher re-applies this layout to the existing view tree when the
        // layout id is the same. Clear the rows added last time first, otherwise
        // every refresh or toggle adds another set.
        rv.removeAllViews(R.id.w_rows);
        if (vis.isEmpty()) {
            rv.setViewVisibility(R.id.w_rows, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_msg, hasData
                    ? "No " + NewsData.IMP_LABELS[imp] + " release in " + NewsData.WIN_LABELS[win] + "\nTap the blue cells to change the filter"
                    : n.message);
            rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 8.6f * sc);
            rv.setTextViewText(R.id.w_next, hasData ? "NEXT \u2014" : "");
            rv.setTextColor(R.id.w_next, dimCol);
        } else {
            rv.setViewVisibility(R.id.w_msg, View.GONE);
            rv.setViewVisibility(R.id.w_rows, View.VISIBLE);
            rv.setTextViewText(R.id.w_next, NewsData.nextLine(vis, imp, win, nowSec));
            rv.setTextColor(R.id.w_next, NewsData.near(vis, nowSec) ? redCol : inkCol);
            int count = Math.min(rowCount(hDp, sc), vis.size());
            for (int i = 0; i < count; i++) {
                NewsData.Event e = vis.get(i);
                RemoteViews row = new RemoteViews(pkg, R.layout.widget_news_row);
                WidgetTheme.apply(row, R.layout.widget_news_row, white);
                row.setTextViewText(R.id.n_time, NewsData.whenLabelZ(e.t, nowSec));
                row.setTextViewText(R.id.n_ccy, e.ccy);
                row.setTextViewText(R.id.n_title, e.title);
                boolean high = e.high();
                row.setTextViewText(R.id.n_imp, high ? "HIGH" : "MED");
                row.setInt(R.id.n_imp, "setBackgroundColor", high ? Tracker.BG_RED : Tracker.BG_AMBER);
                row.setTextColor(R.id.n_imp, high ? Tracker.FG_TEXT : Tracker.FG_DARK);
                row.setTextViewText(R.id.n_vals, NewsData.vals(e));
                sizeRow(row, sc);
                rv.addView(R.id.w_rows, row);
            }
        }

        applyScale(context, rv, sc);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // List tap: vibrate, then open the full calendar page.
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.BASE_URL + "/news"));
        // Blue filter cells: change the impact filter or the time window of this widget.
        rv.setOnClickPendingIntent(R.id.w_imp, tapIntent(context, appWidgetId, ACTION_IMP, appWidgetId * 10 + 1, flags));
        rv.setOnClickPendingIntent(R.id.w_win, tapIntent(context, appWidgetId, ACTION_WIN, appWidgetId * 10 + 2, flags));
        // Pink SYNC chip refreshes all APIs now.
        rv.setOnClickPendingIntent(R.id.w_sync, tapIntent(context, appWidgetId, ACTION_REFRESH, appWidgetId * 10 + 3, flags));
        return rv;
    }

    private static PendingIntent tapIntent(Context context, int appWidgetId, String action, int req, int flags) {
        Intent i = new Intent(context, NewsWidgetProvider.class);
        i.setAction(action);
        // Unique data per widget and action, so each widget keeps its own PendingIntent.
        i.setData(Uri.parse("btmmnews://" + action + "/" + appWidgetId));
        i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId);
        return PendingIntent.getBroadcast(context, req, i, flags);
    }

    private static void sizeRow(RemoteViews row, float sc) {
        size(row, R.id.n_time, 6.8f, sc);
        size(row, R.id.n_ccy, 6.8f, sc);
        size(row, R.id.n_title, 7.4f, sc);
        size(row, R.id.n_imp, 5.8f, sc);
        size(row, R.id.n_vals, 6.8f, sc);
    }

    /** Text sizes and padding for the current widget scale. */
    private static void applyScale(Context context, RemoteViews rv, float sc) {
        float density = context.getResources().getDisplayMetrics().density;
        size(rv, R.id.w_title, 11.5f, sc);
        size(rv, R.id.w_state, 7.2f, sc);
        size(rv, R.id.w_sync, 7.2f, sc);
        size(rv, R.id.w_next, 8.2f, sc);
        size(rv, R.id.w_imp, 7.6f, sc);
        size(rv, R.id.w_win, 7.6f, sc);
        size(rv, R.id.w_footer, 7.4f, sc);
        int pad = Math.max(2, Math.round(4f * sc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(2, Math.round(5f * sc * density));
        rv.setViewPadding(R.id.w_card, cpad, cpad, cpad, cpad);
        int nx = Math.max(1, Math.round(3f * sc * density));
        int ny = Math.max(1, Math.round(1.2f * sc * density));
        rv.setViewPadding(R.id.w_next, nx, ny, nx, ny);
    }

    private static void size(RemoteViews rv, int viewId, float baseSp, float sc) {
        rv.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, baseSp * sc);
    }
}
