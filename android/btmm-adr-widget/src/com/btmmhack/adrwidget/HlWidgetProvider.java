package com.btmmhack.adrwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * High/Low Break widget (v3.15): one watchlist pair per widget, picked when
 * the widget is added (ChartConfigActivity). Same white card look as the Pair
 * Chart widget: pair name, blue high/low time frame chip ("15m \u25be", "H1
 * \u25be" or "4h \u25be"; tap it to cycle 15m -> H1 -> 4h, default H1, saved
 * per widget), the grey chart chip "5m", the LIVE chip (breathing glow) and
 * the pink SYNC chip in the header, the chart below and one footer line.
 *
 * The chart (GET /api/charts v8: per symbol hl5 = 5-minute candles from the
 * start of the previous 4-hour period, hlFrom; HlData / HlChartDraw):
 *   - 5-minute candles of the previous completed high/low period plus the
 *     current period, aligned to UTC period starts (15m = 6 candles, 1h = 24,
 *     4h = 96) and 5 empty slots on the right (Line Offset 5);
 *   - the previous period high and low as two solid black lines from the
 *     start of the previous period to 5 slots right of the newest candle,
 *     with a small bold "H" and "L" label after each line end;
 *   - dotted period grid, ET time labels, live price blue dot only (v3.28),
 *     footer "Prev 1h H ... \u00b7 L ... \u00b7 ... pips".
 * Small sizes (below 162 x 174 dp, down to 1x1 cell) use the mini card
 * (widget_chart_mini.xml): pair short name + state chip, live price, change
 * in pips (when tall enough) and a tiny close line with the two black lines.
 * Charts only: no alerts in this widget (the alerts come later). The phone
 * server updates the candles every 2-minute run, so a widget is redrawn only
 * when its pair, time frame, size, chart data or live price changed. Read
 * only: the widget only calls the public GET /api/charts and /api/tracker
 * APIs. No orders. Not financial advice.
 */
public class HlWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.HL_REFRESH";
    /** Blue time frame chip tap: cycles this widget 15m -> H1 -> 4h (saved in prefs). */
    static final String ACTION_TF = "com.btmmhack.adrwidget.HL_TF";
    /** Bottom panel blue button tap (v3.17): cycles the chart type Candles -> Renko -> Range -> P&F. */
    static final String ACTION_TYPE = "com.btmmhack.adrwidget.HL_TYPE";
    /** Bottom panel stepper tap (v3.17): btmmhl://size/<id>/<dir>, dir -1 = smaller, +1 = bigger (pips). */
    static final String ACTION_SIZE = "com.btmmhack.adrwidget.HL_SIZE";
    private static final String K_PAIR = "hl_pair_";
    private static final String K_TF = "hl_tf_";
    /** Bottom panel strip height (dp at scale 1) reserved under the footer line: chart height minus this. */
    private static final float PANEL_DP = 26f;
    /**
     * Bitmap pixel cap. RGB_565 uses 2 bytes per pixel, so 320,000 pixels =
     * 640 KB: well inside the 1 MB Binder limit for one RemoteViews update.
     */
    private static final int MAX_BITMAP_PIXELS = 320000;
    // The change line of the mini card needs this much height.
    private static final float MINI_CHG_H_DP = 84f;
    private static final int C_LAST = 0xFF1F6FEB;
    private static final int C_UP_TXT = 0xFF2F7FE0;
    private static final int C_DOWN_TXT = 0xFFE5484D;
    private static final int C_DIM_TXT = 0xFF5E6F85;
    /** Last rendered signature per widget id: skips updates when nothing changed. */
    private static final Map<Integer, String> LAST_SIG = new HashMap<Integer, String>();
    /** LIVE chip glow phase: flips on each rebuild, so the chip looks like it breathes. */
    private static int pulse = 0;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        try {
            Diag.log(context, "hl.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
            AdrStatusService.ensureRunning(context);
            renderIds(context, appWidgetManager, appWidgetIds, null, true);
            // The monitored pairs follow the Pair Chart + High/Low Break widgets on the screen.
            ChartWidgetProvider.syncPairs(context);
        } catch (Throwable t) {
            Diag.log(context, "hl.onUpdate", Diag.stack(t));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        // Use the options passed in: they hold the new size at once.
        renderIds(context, appWidgetManager, new int[]{appWidgetId}, newOptions, true);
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
            e.remove(K_PAIR + id);
            e.remove(K_TF + id);
            e.remove(ChartTypes.KEY_TYPE + id);
            e.remove(ChartTypes.KEY_SIZE + id);
            LAST_SIG.remove(id);
        }
        e.apply();
        // A removed widget leaves the monitored pairs on the phone server.
        ChartWidgetProvider.syncPairs(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action)) {
            Haptic.tick(context);
            AdrStatusService.requestRefresh(context);
            return;
        }
        if (ACTION_TF.equals(action)) {
            // Time frame chip: 15m -> H1 -> 4h for this widget, then redraw it now.
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            if (id >= 0) {
                int next = HlData.nextTf(tfOf(context, id));
                setTf(context, id, next);
                renderOne(context, id);
            }
            return;
        }
        if (ACTION_TYPE.equals(action)) {
            // Bottom panel type button: Candles -> Renko -> Range -> P&F for this widget, then redraw it now.
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            if (id >= 0) {
                setType(context, id, ChartTypes.next(typeOf(context, id)));
                renderOne(context, id);
            }
            return;
        }
        if (ACTION_SIZE.equals(action)) {
            // Bottom panel stepper: next / previous ladder value in pips (first tap fixes the auto size).
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            int dir = dirOf(intent);
            if (id >= 0 && dir != 0) {
                int type = typeOf(context, id);
                List<ChartData.Candle> cs = null;
                double pip = 1;
                try {
                    HlData.Pair p = Api.currentHl(context).pair(pairOf(context, id));
                    if (p != null) {
                        cs = p.m5;
                        pip = p.pip;
                    }
                } catch (Exception ignored) {
                    // No saved charts yet: step from the plain ladder.
                }
                int cur = ChartTypes.pipsFor(type, savedPips(context, id), cs, pip);
                setPips(context, id, ChartTypes.ladderStep(cur, dir));
                renderOne(context, id);
            }
            return;
        }
        super.onReceive(context, intent);
    }

    /** Direction of a stepper tap intent (btmmhl://size/<id>/<-1|1>); 0 when bad. */
    private static int dirOf(Intent intent) {
        try {
            Uri u = intent.getData();
            String seg = u != null ? u.getLastPathSegment() : null;
            int d = seg != null ? Integer.parseInt(seg) : 0;
            return d < 0 ? -1 : (d > 0 ? 1 : 0);
        } catch (Exception e) {
            return 0;
        }
    }

    /** Chart type of one widget (ChartTypes.CANDLES default; bottom panel). */
    static int typeOf(Context context, int appWidgetId) {
        return ChartTypes.clamp(Api.prefs(context).getInt(ChartTypes.KEY_TYPE + appWidgetId, ChartTypes.CANDLES));
    }

    static void setType(Context context, int appWidgetId, int type) {
        Api.prefs(context).edit().putInt(ChartTypes.KEY_TYPE + appWidgetId, ChartTypes.clamp(type)).apply();
        LAST_SIG.remove(appWidgetId);
    }

    /** Saved stepper size of one widget in pips; 0 = not set (auto size). */
    static int savedPips(Context context, int appWidgetId) {
        return ChartTypes.validPips(Api.prefs(context).getInt(ChartTypes.KEY_SIZE + appWidgetId, 0));
    }

    static void setPips(Context context, int appWidgetId, int pips) {
        Api.prefs(context).edit().putInt(ChartTypes.KEY_SIZE + appWidgetId, pips).apply();
        LAST_SIG.remove(appWidgetId);
    }

    /** Widget id from the chip intent data (btmmhl://tf/<id>); -1 when bad. */
    private static int widgetIdOf(Intent intent) {
        try {
            Uri u = intent.getData();
            String seg = u != null ? u.getLastPathSegment() : null;
            return seg != null ? Integer.parseInt(seg) : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    /** High/low time frame of one widget: HlData.TF_15M, TF_H1 (default) or TF_H4. */
    static int tfOf(Context context, int appWidgetId) {
        Object v = Api.prefs(context).getAll().get(K_TF + appWidgetId);
        if (v instanceof String) return HlData.tfOfLabel((String) v);
        return HlData.TF_H1;
    }

    static void setTf(Context context, int appWidgetId, int tf) {
        Api.prefs(context).edit().putString(K_TF + appWidgetId, HlData.tfLabel(tf)).apply();
        LAST_SIG.remove(appWidgetId);
    }

    static String pairOf(Context context, int appWidgetId) {
        String e8 = Api.prefs(context).getString(K_PAIR + appWidgetId, null);
        return e8 != null && e8.length() > 0 ? e8 : null;
    }

    static void setPair(Context context, int appWidgetId, String e8) {
        Api.prefs(context).edit().putString(K_PAIR + appWidgetId, e8).apply();
        LAST_SIG.remove(appWidgetId);
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, HlWidgetProvider.class));
            renderIds(context, mgr, ids, null, false);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    /** Immediate redraw of one widget (after the pair picker closes). */
    static void renderOne(Context context, int appWidgetId) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            renderIds(context, mgr, new int[]{appWidgetId}, null, true);
        } catch (Exception ignored) {
            // onUpdate renders it again when the picker returns.
        }
    }

    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options, boolean force) {
        if (mgr == null || ids == null || ids.length == 0) return;
        HlData.Charts charts;
        Map<String, Double> live;
        try {
            charts = Api.currentHl(context);
            SharedPreferences p = Api.prefs(context);
            live = ChartData.pricesFromTracker(p.getString(Api.K_PAYLOAD, null), p.getLong(Api.K_LAST_OK, 0L), System.currentTimeMillis());
        } catch (Throwable t) {
            Diag.log(context, "hl.data", Diag.stack(t));
            return;
        }
        boolean one = ids.length == 1;
        long nowSec = System.currentTimeMillis() / 1000L;
        for (int id : ids) {
            try {
                String e8 = pairOf(context, id);
                int[] sz = ChartWidgetProvider.sizeDp(context, mgr, id, one ? options : null);
                int tf = tfOf(context, id);
                int type = typeOf(context, id);
                HlData.Pair p = charts.pair(e8);
                int pips = ChartTypes.pipsFor(type, savedPips(context, id), p != null ? p.m5 : null, p != null ? p.pip : 1);
                Double lp = e8 != null ? live.get(e8) : null;
                String sig = signature(e8, tf, type, pips, sz, charts, p, lp, nowSec);
                if (!force && sig.equals(LAST_SIG.get(id))) continue;
                boolean glow = (pulse++ & 1) == 0;
                RemoteViews rv = buildViews(context, id, p, e8, tf, type, pips, charts, lp != null ? lp : Double.NaN, sz[0], sz[1], glow, nowSec);
                mgr.updateAppWidget(id, rv);
                LAST_SIG.put(id, sig);
                Diag.log(context, "hl.ok" + id, "tf=" + HlData.tfLabel(tf) + " type=" + type + " pips=" + pips
                        + " " + sz[0] + "x" + sz[1] + " " + charts.state);
            } catch (Throwable t) {
                // Never crash from a widget refresh (e.g. a too large bitmap on a very big widget).
                Diag.log(context, "hl.id" + id, Diag.stack(t));
            }
        }
    }

    private static String signature(String e8, int tf, int type, int pips, int[] sz, HlData.Charts ch, HlData.Pair p, Double lp, long nowSec) {
        StringBuilder b = new StringBuilder();
        b.append(e8).append('|').append(tf).append('|').append(type).append(':').append(pips).append('|').append(sz[0]).append('x').append(sz[1]).append('|').append(ch.builtAt).append('|').append(ch.state);
        // The period window moves with the clock (new period start): redraw then.
        HlData.Level lv = HlData.levels(p, tf, nowSec);
        b.append('|').append(lv.prevFrom).append('|').append(lv.has ? lv.high + ":" + lv.low + ":" + lv.bars : "-");
        if (p != null) {
            b.append('|').append(p.hlFrom).append('|').append(p.m5.size());
            if (!p.m5.isEmpty()) {
                ChartData.Candle first = p.m5.get(0);
                ChartData.Candle last = p.m5.get(p.m5.size() - 1);
                b.append(':').append(first.t).append(':').append(first.o);
                b.append(':').append(last.t).append(':').append(last.h).append(':').append(last.l).append(':').append(last.c);
            }
        }
        b.append('|').append(p != null && p.hasSpread ? String.valueOf(p.spread) : "-"); // live spread line
        b.append('|').append(lp != null ? lp : "-");
        return b.toString();
    }

    /** Mini card for small widgets (1x1 and up to just under the full chart card size). */
    private static RemoteViews buildMini(Context context, int appWidgetId, HlData.Pair p, String e8, int tf,
                                         HlData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, long nowSec) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart_mini);
        float sc = ChartWidgetProvider.miniScaleFor(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        // "NO DATA" is too wide for the state chip of a 1x1 cell next to the pair name.
        rv.setTextViewText(R.id.m_state, "NO DATA".equals(charts.state) ? "EMPTY" : charts.state);
        setStateChip(rv, R.id.m_state, charts, glow);
        rv.setTextViewText(R.id.m_title, p != null ? p.name : (e8 != null ? e8 : "HIGH/LOW"));

        if (HlData.hasData(p)) {
            boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
            double lastPrice = liveOk ? livePrice : p.m5.get(p.m5.size() - 1).c;
            rv.setTextViewText(R.id.m_price, ChartData.px(lastPrice, p.prec));
            rv.setTextColor(R.id.m_price, C_LAST);
            if (hDp >= MINI_CHG_H_DP) {
                String chg = HlData.changePips(p, tf, nowSec, lastPrice);
                double d = changeOf(p, tf, nowSec, lastPrice);
                rv.setViewVisibility(R.id.m_chg, View.VISIBLE);
                rv.setTextViewText(R.id.m_chg, chg);
                rv.setTextColor(R.id.m_chg, d > 0 ? C_UP_TXT : (d < 0 ? C_DOWN_TXT : C_DIM_TXT));
            } else {
                rv.setViewVisibility(R.id.m_chg, View.GONE);
            }
            // Mini chart bitmap: close line + previous high/low lines + live dot.
            float padDp = 2f * Math.min(sc, 1.2f) + 2f * Math.min(sc, 1.3f);
            float chartDpW = Math.max(24f, wDp - padDp);
            float lineDp = 10.5f * sc + (hDp >= MINI_CHG_H_DP ? 9.5f * sc : 0f) + 2f * sc;
            float chartDpH = Math.max(12f, hDp - padDp - lineDp - 1.5f * sc);
            float natW = chartDpW * density;
            float natH = chartDpH * density;
            float k = 1f;
            double px = (double) natW * (double) natH;
            if (px > MAX_BITMAP_PIXELS) k = (float) Math.sqrt(MAX_BITMAP_PIXELS / px);
            int bmpW = Math.max(40, Math.round(natW * k));
            int bmpH = Math.max(24, Math.round(natH * k));
            try {
                Bitmap bmp = HlChartDraw.renderMini(p, tf, nowSec, livePrice, bmpW, bmpH, chartDpW);
                rv.setImageViewBitmap(R.id.m_chart, bmp);
                rv.setViewVisibility(R.id.m_chart, View.VISIBLE);
            } catch (Exception | OutOfMemoryError e) {
                rv.setViewVisibility(R.id.m_chart, View.GONE);
            }
        } else {
            rv.setViewVisibility(R.id.m_chart, View.GONE);
            rv.setViewVisibility(R.id.m_chg, View.GONE);
            rv.setTextViewText(R.id.m_price, "\u2014");
            rv.setTextColor(R.id.m_price, C_DIM_TXT);
        }

        miniSize(rv, R.id.m_title, 7.6f, sc);
        miniSize(rv, R.id.m_state, 6.0f, sc);
        miniSize(rv, R.id.m_price, 11.5f, sc);
        miniSize(rv, R.id.m_chg, 7.2f, sc);
        int pad = Math.max(1, Math.round(3f * Math.min(sc, 1.2f) * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(2, Math.round(4f * Math.min(sc, 1.3f) * density));
        rv.setViewPadding(R.id.m_card, cpad, cpad, cpad, cpad);

        // Card tap: vibrate, then open the tracker page (same as the full chart card).
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.BASE_URL + "/tracker"));
        return rv;
    }

    /** Change of the window in pips (price - first open of the 12 h window), for the mini card color. */
    private static double changeOf(HlData.Pair p, int tf, long nowSec, double price) {
        if (p == null || p.m5.isEmpty()) return 0;
        long from = HlData.winFrom(p);
        long winEnd = from + (long) HlData.WIN_SLOTS * HlData.M5_SEC;
        for (int i = 0; i < p.m5.size(); i++) {
            ChartData.Candle c = p.m5.get(i);
            if (c.t >= from && c.t < winEnd) return (price - c.o) / (p.pip > 0 ? p.pip : 1.0);
        }
        return 0;
    }

    private static void miniSize(RemoteViews rv, int viewId, float baseSp, float sc) {
        rv.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, baseSp * sc);
    }

    private static RemoteViews buildViews(Context context, int appWidgetId, HlData.Pair p, String e8, int tf, int type, int pips,
                                          HlData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, long nowSec) {
        if (ChartWidgetProvider.isMini(wDp, hDp)) return buildMini(context, appWidgetId, p, e8, tf, charts, livePrice, wDp, hDp, glow, nowSec);
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart);
        float sc = ChartWidgetProvider.scaleFor(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        rv.setTextViewText(R.id.w_title, p != null ? p.display : "HIGH/LOW BREAK");
        // Blue high/low time frame chip (tap = 15m -> H1 -> 4h) and the fixed "5m" chart chip.
        rv.setTextViewText(R.id.w_tf, HlData.tfLabel(tf) + " \u25be");
        rv.setTextViewText(R.id.w_date, HlData.SPAN);
        rv.setTextViewText(R.id.w_state, charts.state);
        setStateChip(rv, R.id.w_state, charts, glow);

        String footer;
        if (HlData.hasData(p)) {
            rv.setViewVisibility(R.id.w_chart, View.VISIBLE);
            rv.setViewVisibility(R.id.w_msg, View.GONE);
            // Chart area in dp: outer padding + white card padding + header row + footer line + bottom panel strip.
            float padDp = 4f * sc;
            float cardPadDp = 5f * sc;
            float headerDp = 22f * sc;
            float footerDp = 12f * sc;
            float panelDp = PANEL_DP * sc;
            float chartDpW = Math.max(60f, wDp - 2f * (padDp + cardPadDp));
            float chartDpH = Math.max(40f, hDp - 2f * (padDp + cardPadDp) - headerDp - footerDp - panelDp - 1.5f * sc);
            float natW = chartDpW * density;
            float natH = chartDpH * density;
            float k = 1f;
            double px = (double) natW * (double) natH;
            if (px > MAX_BITMAP_PIXELS) k = (float) Math.sqrt(MAX_BITMAP_PIXELS / px);
            int bmpW = Math.max(120, Math.round(natW * k));
            int bmpH = Math.max(80, Math.round(natH * k));
            try {
                Bitmap bmp = HlChartDraw.render(p, tf, nowSec, livePrice, sc, bmpW, bmpH, chartDpW, chartDpH, type, pips);
                rv.setImageViewBitmap(R.id.w_chart, bmp);
            } catch (Exception | OutOfMemoryError e) {
                Diag.log(context, "hl.draw" + appWidgetId, "tf=" + tf + " type=" + type + " " + Diag.stack(e));
                rv.setViewVisibility(R.id.w_chart, View.GONE);
                rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
                rv.setTextViewText(R.id.w_msg, "Chart draw error\nTap SYNC to refresh");
                rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            }
            footer = HlData.footer(p, tf, nowSec);
        } else {
            rv.setViewVisibility(R.id.w_chart, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            String msg;
            if (e8 == null) {
                msg = "No pair picked for this widget\nRemove it and add it again";
            } else if (charts.state.equals("NO DATA") || charts.state.equals("ERROR")) {
                msg = charts.message;
            } else {
                msg = "No 5-minute candles for " + (p != null ? p.display : e8) + " yet\nTap SYNC to refresh";
            }
            rv.setTextViewText(R.id.w_msg, msg);
            rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            footer = p != null ? HlData.footerBase(tf) + " \u00b7 tap SYNC to refresh" : charts.footer;
        }
        rv.setTextViewText(R.id.w_footer, footer);

        applyScale(context, rv, sc);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Chart tap: vibrate, then open the tracker page (the pair cards).
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.BASE_URL + "/tracker"));
        // Pink SYNC chip refreshes all APIs now.
        Intent ref = new Intent(context, HlWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        ref.setData(Uri.parse("btmmhl://refresh/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, appWidgetId * 10 + 3, ref, flags));
        // Blue time frame chip: 15m -> H1 -> 4h for this widget.
        Intent tfi = new Intent(context, HlWidgetProvider.class);
        tfi.setAction(ACTION_TF);
        tfi.setData(Uri.parse("btmmhl://tf/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_tf, PendingIntent.getBroadcast(context, appWidgetId * 10 + 4, tfi, flags));
        // Bottom panel (v3.17): blue type button (tap = next type) and the size stepper (Renko / Range / P&F only).
        rv.setTextViewText(R.id.w_type, ChartTypes.buttonText(type));
        boolean hasSize = ChartTypes.hasSize(type);
        int stepVis = hasSize ? View.VISIBLE : View.INVISIBLE;
        rv.setViewVisibility(R.id.w_minus, stepVis);
        rv.setViewVisibility(R.id.w_size, stepVis);
        rv.setViewVisibility(R.id.w_plus, stepVis);
        rv.setViewVisibility(R.id.w_unit, stepVis);
        rv.setTextViewText(R.id.w_size, String.valueOf(pips));
        Intent tyi = new Intent(context, HlWidgetProvider.class);
        tyi.setAction(ACTION_TYPE);
        tyi.setData(Uri.parse("btmmhl://type/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_type, PendingIntent.getBroadcast(context, appWidgetId * 10 + 5, tyi, flags));
        if (hasSize) {
            Intent mi = new Intent(context, HlWidgetProvider.class);
            mi.setAction(ACTION_SIZE);
            mi.setData(Uri.parse("btmmhl://size/" + appWidgetId + "/-1"));
            rv.setOnClickPendingIntent(R.id.w_minus, PendingIntent.getBroadcast(context, appWidgetId * 10 + 6, mi, flags));
            Intent pi = new Intent(context, HlWidgetProvider.class);
            pi.setAction(ACTION_SIZE);
            pi.setData(Uri.parse("btmmhl://size/" + appWidgetId + "/1"));
            rv.setOnClickPendingIntent(R.id.w_plus, PendingIntent.getBroadcast(context, appWidgetId * 10 + 7, pi, flags));
        }
        return rv;
    }

    /**
     * State chip (LIVE / STALE / NO DATA / ERROR) of the full and the mini card.
     * When the charts are live the chip is the breathing LIVE light: a green
     * glow that alternates between a bright and a dim phase on each rebuild.
     */
    private static void setStateChip(RemoteViews rv, int viewId, HlData.Charts charts, boolean glow) {
        if (charts.live) {
            rv.setInt(viewId, "setBackgroundResource", glow ? R.drawable.chip_live_bright : R.drawable.chip_live_dim);
            rv.setTextColor(viewId, 0xFFFFFFFF);
        } else {
            rv.setInt(viewId, "setBackgroundColor", charts.stateBg);
            rv.setTextColor(viewId, charts.stateColor);
        }
    }

    /**
     * Text sizes and padding for the current widget scale. v3.27 Option A chip
     * sizes (same as the Pair Chart card): taller TF, LIVE, SYNC chips, bigger
     * type button and stepper, title 11.5sp. The web page sliders (GET
     * /api/chip-settings, 70-140 %, 100 % = default) scale the chip text of TF,
     * LIVE, SYNC and the type button.
     */
    private static void applyScale(Context context, RemoteViews rv, float sc) {
        float density = context.getResources().getDisplayMetrics().density;
        float mulTf = Api.chipMul(context, "tf");
        float mulSt = Api.chipMul(context, "live");
        float mulSy = Api.chipMul(context, "sync");
        float mulTy = Api.chipMul(context, "type");
        rv.setTextViewTextSize(R.id.w_sync, TypedValue.COMPLEX_UNIT_SP, 7.6f * mulSy * sc);
        rv.setTextViewTextSize(R.id.w_title, TypedValue.COMPLEX_UNIT_SP, 11.5f * sc);
        rv.setTextViewTextSize(R.id.w_tf, TypedValue.COMPLEX_UNIT_SP, 8.2f * mulTf * sc);
        int tpx = Math.max(2, Math.round(5.8f * sc * density));
        int tpy = Math.max(1, Math.round(3.9f * sc * density));
        rv.setViewPadding(R.id.w_tf, tpx, tpy, tpx, tpy);
        rv.setTextViewTextSize(R.id.w_date, TypedValue.COMPLEX_UNIT_SP, 7.8f * sc);
        rv.setViewPadding(R.id.w_date, Math.max(1, Math.round(2.4f * sc * density)), 0, 0, 0);
        rv.setTextViewTextSize(R.id.w_state, TypedValue.COMPLEX_UNIT_SP, 7.6f * mulSt * sc);
        int stx = Math.max(1, Math.round(4.6f * sc * density));
        int sty = Math.max(1, Math.round(2.6f * sc * density));
        rv.setViewPadding(R.id.w_state, stx, sty, stx, sty);
        rv.setTextViewTextSize(R.id.w_footer, TypedValue.COMPLEX_UNIT_SP, 7.8f * sc);
        // Bottom panel (v3.17, Option A v3.27): type button, stepper buttons, size number and unit.
        rv.setTextViewTextSize(R.id.w_type, TypedValue.COMPLEX_UNIT_SP, 8.6f * mulTy * sc);
        rv.setTextViewTextSize(R.id.w_minus, TypedValue.COMPLEX_UNIT_SP, 8.0f * sc);
        rv.setTextViewTextSize(R.id.w_size, TypedValue.COMPLEX_UNIT_SP, 9.4f * sc);
        rv.setTextViewTextSize(R.id.w_plus, TypedValue.COMPLEX_UNIT_SP, 8.0f * sc);
        rv.setTextViewTextSize(R.id.w_unit, TypedValue.COMPLEX_UNIT_SP, 8.0f * sc);
        int tyPx = Math.max(2, Math.round(7.0f * sc * density));
        int tyPy = Math.max(1, Math.round(4.4f * sc * density));
        rv.setViewPadding(R.id.w_type, tyPx, tyPy, tyPx, tyPy);
        int stPx = Math.max(2, Math.round(3.6f * sc * density));
        int stPy = Math.max(1, Math.round(3.0f * sc * density));
        rv.setViewPadding(R.id.w_minus, stPx, stPy, stPx, stPy);
        rv.setViewPadding(R.id.w_plus, stPx, stPy, stPx, stPy);
        int spx = Math.max(1, Math.round(2.0f * sc * density));
        rv.setViewPadding(R.id.w_size, spx, 0, spx, 0);
        rv.setViewPadding(R.id.w_unit, Math.max(1, Math.round(3f * sc * density)), 0, 0, 0);
        int pnlX = Math.max(1, Math.round(3f * sc * density));
        int pnlY = Math.max(1, Math.round(1.5f * sc * density));
        rv.setViewPadding(R.id.w_panel, pnlX, pnlY, pnlX, pnlY);
        rv.setInt(R.id.w_panel, "setMinimumHeight", Math.round(26f * sc * density));
        int pad = Math.max(2, Math.round(4f * sc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(2, Math.round(5f * sc * density));
        rv.setViewPadding(R.id.w_card, cpad, cpad, cpad, cpad);
    }
}
