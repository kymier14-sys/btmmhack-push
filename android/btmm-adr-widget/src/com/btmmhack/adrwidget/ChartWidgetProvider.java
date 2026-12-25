package com.btmmhack.adrwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Pair Chart widget: one watchlist pair per widget, picked when the widget is
 * added (ChartConfigActivity). Style follows the FxBlue market-data cards: a
 * white card with the pair name, the blue time frame chip (H1, H8 or M1; tap
 * it to cycle H1 -> H8 -> M1, saved per widget), the span chip, a state chip
 * and the pink SYNC chip in the header, the chart below and one line of
 * numbers at the bottom. Three time frames (all on GET /api/charts v8):
 *   - H1 last-week box card: hourly candles of last week and this week (UTC
 *     weeks, one slot per candle with a 2-slot gap), gold box = last week's
 *     range (LAST WEEK tag, H and L on the right axis), footer "Last week
 *     13-18 Dec ET . H . L . pips", chip "2 weeks";
 *   - H8 last-month box card: 8-hour candles (00:00, 08:00, 16:00 UTC) of last
 *     month and this month (UTC calendar months, one slot per candle with a
 *     2-slot gap), gold box = last month's range (LAST MONTH tag, H and L on
 *     the right axis), footer "Last month Nov 2026 ET . H . L . pips", chip
 *     "2 months";
 *   - M1 first-half-hour box card: 1-minute candles of the last 2 hours (120
 *     slots + 5 extension slots), gold boxes = the first half hour of each
 *     UTC hour (HH:00-HH:30), dashed high/low lines 5 slots right, footer
 *     "First 30 min 10:00-10:30 ET . H . L . pips", chip "2 hours".
 * The M15 Asia range card and the M5 rolling box card were removed (v3.14).
 * The blue dot on the right edge shows the live last price (v3.28: dot only,
 * no price number, no spread line and no plate); the LIVE
 * chip glows (bright / dim on each rebuild). Small sizes (from 1x1 cell up
 * to just under the full card size) use a mini card: pair short name + state
 * chip, live last price, change in pips (when tall enough) and a tiny
 * close-line chart with the light gold band (last week on H1, last month on
 * H8, first-half-hour boxes on M1). The chart itself is a Bitmap (RemoteViews cannot host a custom view);
 * The blue dashed line is the live last price. Small sizes (from 1x1 cell up
 * to just under the full card size) use a mini card: pair short name + state
 * chip, live last price, change in pips (when tall enough) and a tiny
 * close-line chart with the light gold band (last week on H1, Asia window on
 * M15, last month on H8). The chart itself is a Bitmap (RemoteViews cannot host a custom view);
 * the phone server updates the candles every 2-minute run, so a widget is
 * redrawn only when its pair, time frame, size, chart data or live price
 * changed. Read only: the widget only calls the public GET /api/charts and
 * /api/tracker APIs. No orders. Not financial advice.
 */
public class ChartWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.CHART_REFRESH";
    /** Time frame chip tap: cycles this widget H1 -> H8 -> M1 (saved in prefs). */
    static final String ACTION_TF = "com.btmmhack.adrwidget.CHART_TF";
    /** Bottom panel blue button tap (v3.17): cycles the chart type Candles -> Renko -> Range -> P&F. */
    static final String ACTION_TYPE = "com.btmmhack.adrwidget.CHART_TYPE";
    /** Bottom panel stepper tap (v3.17): btmmchart://size/<id>/<dir>, dir -1 = smaller, +1 = bigger (pips). */
    static final String ACTION_SIZE = "com.btmmhack.adrwidget.CHART_SIZE";
    /** Bottom panel MP chip tap (v3.29): Master Pattern look B on / off for this widget. */
    static final String ACTION_MP = "com.btmmhack.adrwidget.CHART_MP";
    /** Bottom panel BOX chip tap (v3.29): range boxes on / off for ALL Pair Chart widgets and time frames (global). */
    static final String ACTION_BOX = "com.btmmhack.adrwidget.CHART_BOX";
    private static final String K_PAIR = "chart_pair_";
    private static final String K_TF = "chart_tf_";
    /** Prefs key: Master Pattern drawing of one widget (default off). */
    private static final String K_MP = "chart_mp_";
    /** Prefs key: range boxes on / off, global for all Pair Chart widgets and time frames (default on). */
    private static final String K_BOXES = "chart_boxes_on";
    /** Bottom panel strip height (dp at scale 1) reserved under the footer line: chart height minus this. */
    private static final float PANEL_DP = 26f;
    // Design size of the widget in dp: the 4x4 default (scale 1.0).
    private static final float BASE_W_DP = 270f;
    private static final float BASE_H_DP = 290f;
    /**
     * Bitmap pixel cap. RGB_565 uses 2 bytes per pixel, so 320,000 pixels =
     * 640 KB: well inside the 1 MB Binder limit for one RemoteViews update.
     */
    private static final int MAX_BITMAP_PIXELS = 320000;
    // Small-size mode (mini card). The full chart card needs at least 162 x 174 dp
    // (scale 0.6, about 3x3); below that, down to 1x1 cell, the mini card is used.
    private static final float MINI_UNDER_W_DP = 162f;
    private static final float MINI_UNDER_H_DP = 174f;
    private static final float MINI_BASE_W_DP = 60f;
    private static final float MINI_BASE_H_DP = 66f;
    private static final float MINI_MIN_SCALE = 0.8f;
    private static final float MINI_MAX_SCALE = 1.9f;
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
            Diag.log(context, "chart.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
            AdrStatusService.ensureRunning(context);
            renderIds(context, appWidgetManager, appWidgetIds, null, true);
            syncPairs(context);
        } catch (Throwable t) {
            Diag.log(context, "chart.onUpdate", Diag.stack(t));
        }
    }

    /** Prefs key: the widget pair list signature last accepted by the phone server. */
    private static final String K_PAIRS_SIG = "pairs_sig";
    /** Prefs key: the Pattern Agent bot pair list signature last accepted by the phone server. */
    private static final String K_PAT_PAIRS_SIG = "pat_pairs_sig";
    private static volatile boolean pairsSending = false;

    /**
     * Different pairs of the chart widgets on the home screen: the Pair Chart
     * widgets first, then the High/Low Break widgets and the Pattern Agent
     * widgets (lowest widget id first in each group). No chart widgets gives
     * an empty list.
     */
    static List<String> widgetPairs(Context context) {
        List<String> out = new ArrayList<String>();
        addWidgetPairs(context, ChartWidgetProvider.class, out);
        addWidgetPairs(context, HlWidgetProvider.class, out);
        addWidgetPairs(context, PatternAgentWidgetProvider.class, out);
        return out;
    }

    /**
     * Different pairs of the Pattern Agent widgets on the home screen: the pair
     * list of the Pattern Agent bot (POST /api/pattern/pairs). An empty list
     * stops the bot.
     */
    static List<String> patternWidgetPairs(Context context) {
        List<String> out = new ArrayList<String>();
        addWidgetPairs(context, PatternAgentWidgetProvider.class, out);
        return out;
    }

    private static void addWidgetPairs(Context context, Class<?> cls, List<String> out) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, cls));
            if (ids != null) {
                Arrays.sort(ids);
                for (int id : ids) {
                    String e8 = cls == HlWidgetProvider.class ? HlWidgetProvider.pairOf(context, id)
                            : cls == PatternAgentWidgetProvider.class ? PatternAgentWidgetProvider.pairOf(context, id)
                            : pairOf(context, id);
                    if (e8 != null && e8.length() > 0 && !out.contains(e8)) out.add(e8);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static String pairsSig(List<String> pairs) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < pairs.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append(pairs.get(i));
        }
        return sb.toString();
    }

    /**
     * Send the widget pairs to the phone server when a list differs from the
     * last accepted list: the chart widget pairs (Pair Chart + High/Low Break
     * + Pattern Agent widgets; POST /api/widget-pairs: monitored pairs for the
     * dashboards, alerts, tracker, charts) and the Pattern Agent widget pairs
     * (POST /api/pattern/pairs: the pairs the Pattern Agent bot scans). The two
     * lists go one after the other on one worker thread.
     */
    static void syncPairs(final Context context) {
        final Context app;
        final List<String> pairs;
        final String sig;
        final List<String> patPairs;
        final String patSig;
        try {
            app = context.getApplicationContext();
            pairs = widgetPairs(app);
            sig = pairsSig(pairs);
            patPairs = patternWidgetPairs(app);
            patSig = pairsSig(patPairs);
            boolean needChart = !sig.equals(Api.prefs(app).getString(K_PAIRS_SIG, ""));
            boolean needPat = !patSig.equals(Api.prefs(app).getString(K_PAT_PAIRS_SIG, ""));
            if (!needChart && !needPat) return;
            if (pairsSending) return;
            pairsSending = true;
        } catch (Exception e) {
            pairsSending = false;
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                boolean sent = false;
                try {
                    if (!sig.equals(Api.prefs(app).getString(K_PAIRS_SIG, ""))) {
                        JSONArray arr = new JSONArray();
                        for (int i = 0; i < pairs.size(); i++) arr.put(pairs.get(i));
                        JSONObject body = new JSONObject();
                        body.put("pairs", arr);
                        String err = Api.postWidgetPairs(app, body.toString());
                        if (err == null) {
                            Api.prefs(app).edit().putString(K_PAIRS_SIG, sig).apply();
                            sent = true;
                            AdrStatusService.requestRefresh(app);
                        }
                    }
                    if (!patSig.equals(Api.prefs(app).getString(K_PAT_PAIRS_SIG, ""))) {
                        JSONArray arr2 = new JSONArray();
                        for (int i = 0; i < patPairs.size(); i++) arr2.put(patPairs.get(i));
                        JSONObject body2 = new JSONObject();
                        body2.put("pairs", arr2);
                        String err2 = Api.postPatternPairs(app, body2.toString());
                        if (err2 == null) {
                            Api.prefs(app).edit().putString(K_PAT_PAIRS_SIG, patSig).apply();
                            sent = true;
                            AdrStatusService.requestRefresh(app);
                        }
                    }
                } catch (Exception ignored) {
                } finally {
                    pairsSending = false;
                }
                // The widgets changed while this sync was in flight: send again.
                if (sent) {
                    boolean again = !pairsSig(widgetPairs(app)).equals(Api.prefs(app).getString(K_PAIRS_SIG, ""))
                            || !pairsSig(patternWidgetPairs(app)).equals(Api.prefs(app).getString(K_PAT_PAIRS_SIG, ""));
                    if (again) syncPairs(app);
                }
            }
        }, "chart-pairs").start();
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
            e.remove(K_MP + id);
            LAST_SIG.remove(id);
        }
        e.apply();
        // A removed widget leaves the monitored pairs on the phone server.
        syncPairs(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            onReceiveSafe(context, intent);
        } catch (Throwable t) {
            Diag.log(context, "chart.onReceive", Diag.stack(t));
        }
    }

    private void onReceiveSafe(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action)) {
            Haptic.tick(context);
            AdrStatusService.requestRefresh(context);
            return;
        }
        if (ACTION_TF.equals(action)) {
            // Time frame chip: H1 -> H8 -> M1 for this widget, then redraw it now.
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            if (id >= 0) {
                int next = ChartData.nextTf(tfOf(context, id));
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
                    ChartData.Pair p = Api.currentCharts(context).pair(pairOf(context, id));
                    if (p != null) {
                        cs = ChartData.candlesOf(p, tfOf(context, id));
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
        if (ACTION_MP.equals(action)) {
            // Bottom panel MP chip: Master Pattern (look B) on / off for this widget, then redraw it now.
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            if (id >= 0) {
                setMp(context, id, !mpOf(context, id));
                renderOne(context, id);
            }
            return;
        }
        if (ACTION_BOX.equals(action)) {
            // Bottom panel BOX chip: the gold range boxes on / off for ALL Pair Chart widgets and time frames (one global pref).
            Haptic.tick(context);
            setBoxes(context, !boxesOn(context));
            renderAll(context);
            return;
        }
        super.onReceive(context, intent);
    }

    /** Direction of a stepper tap intent (btmmchart://size/<id>/<-1|1>); 0 when bad. */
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

    /** Master Pattern drawing of one widget (off by default; MP chip). */
    static boolean mpOf(Context context, int appWidgetId) {
        return Api.prefs(context).getBoolean(K_MP + appWidgetId, false);
    }

    static void setMp(Context context, int appWidgetId, boolean on) {
        Api.prefs(context).edit().putBoolean(K_MP + appWidgetId, on).apply();
        LAST_SIG.remove(appWidgetId);
    }

    /** Range boxes on / off: one global switch for every Pair Chart widget and time frame (on by default; BOX chip). */
    static boolean boxesOn(Context context) {
        return Api.prefs(context).getBoolean(K_BOXES, true);
    }

    static void setBoxes(Context context, boolean on) {
        Api.prefs(context).edit().putBoolean(K_BOXES, on).apply();
        LAST_SIG.clear();
    }

    /** Widget id from the chip intent data (btmmchart://tf/<id>); -1 when bad. */
    private static int widgetIdOf(Intent intent) {
        try {
            Uri u = intent.getData();
            String seg = u != null ? u.getLastPathSegment() : null;
            return seg != null ? Integer.parseInt(seg) : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    /**
     * Time frame of one widget: ChartData.TF_H1 (default), TF_H8 or TF_M1.
     * New prefs store the label ("H1", "H8", "M1"). Older app versions stored
     * an int: 0 M15, 1 H1, 2 H8, 3 M5 (or M1 before v3.9), 4 M1. The M15 and M5
     * cards were removed (v3.14): a saved M15 (label or int 0) reads as H1, a
     * saved M5 (label or int 3) reads as M1, so those widgets keep a chart.
     */
    static int tfOf(Context context, int appWidgetId) {
        Object v = Api.prefs(context).getAll().get(K_TF + appWidgetId);
        if (v instanceof String) {
            String s = (String) v;
            if ("H8".equals(s)) return ChartData.TF_H8;
            if ("M15".equals(s)) return ChartData.TF_M15;
            if ("M1".equals(s) || "M5".equals(s)) return ChartData.TF_M1;
            return ChartData.TF_H1;
        }
        if (v instanceof Integer) {
            int n = (Integer) v;
            if (n == 2) return ChartData.TF_H8;
            if (n == 0 || n == 3) return ChartData.TF_M15; // old M15 (0) / old M5 (3)
            if (n == 4) return ChartData.TF_M1;
            return ChartData.TF_H1;
        }
        return ChartData.TF_H1;
    }

    static void setTf(Context context, int appWidgetId, int tf) {
        String s = tf == ChartData.TF_H8 ? "H8" : tf == ChartData.TF_M15 ? "M15" : tf == ChartData.TF_M1 ? "M1" : "H1";
        Api.prefs(context).edit().putString(K_TF + appWidgetId, s).apply();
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
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, ChartWidgetProvider.class));
            renderIds(context, mgr, ids, null, false);
        } catch (Throwable t) {
            // Never crash from a widget refresh.
            Diag.log(context, "chart.renderAll", Diag.stack(t));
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
        ChartData.Charts charts;
        Map<String, Double> live;
        try {
            charts = Api.currentCharts(context);
            SharedPreferences p = Api.prefs(context);
            live = ChartData.pricesFromTracker(p.getString(Api.K_PAYLOAD, null), p.getLong(Api.K_LAST_OK, 0L), System.currentTimeMillis());
        } catch (Throwable t) {
            Diag.log(context, "chart.data", Diag.stack(t));
            return;
        }
        boolean one = ids.length == 1;
        for (int id : ids) {
            try {
                String e8 = pairOf(context, id);
                int[] sz = sizeDp(context, mgr, id, one ? options : null);
                int tf = tfOf(context, id);
                int type = typeOf(context, id);
                ChartData.Pair p = charts.pair(e8);
                int pips = ChartTypes.pipsFor(type, savedPips(context, id), p != null ? ChartData.candlesOf(p, tf) : null, p != null ? p.pip : 1);
                Double lp = e8 != null ? live.get(e8) : null;
                boolean boxes = boxesOn(context);
                boolean mp = mpOf(context, id);
                String sig = signature(e8, tf, type, pips, sz, charts, p, lp, boxes, mp);
                if (!force && sig.equals(LAST_SIG.get(id))) continue;
                boolean glow = (pulse++ & 1) == 0;
                RemoteViews rv = buildViews(context, id, p, e8, tf, type, pips, charts, lp != null ? lp : Double.NaN, sz[0], sz[1], glow, boxes, mp);
                mgr.updateAppWidget(id, rv);
                LAST_SIG.put(id, sig);
                Diag.log(context, "chart.ok" + id, "tf=" + ChartData.tfLabel(tf) + " type=" + type + " pips=" + pips
                        + " " + sz[0] + "x" + sz[1] + " mini=" + isMini(sz[0], sz[1])
                        + " " + charts.state + " m15=" + (p != null ? p.m15.size() : -1));
            } catch (Throwable t) {
                // Never crash from a widget refresh (e.g. a too large bitmap on a very big widget).
                Diag.log(context, "chart.id" + id, Diag.stack(t));
                try {
                    // Show the error on the card instead of a dead placeholder.
                    mgr.updateAppWidget(id, errorViews(context, id, t.getClass().getSimpleName() + ": " + t.getMessage()));
                } catch (Throwable ignored) {
                }
            }
        }
    }

    /** Plain error card of one widget (v3.19): error text instead of the chart, tap = SYNC. */
    private static RemoteViews errorViews(Context context, int appWidgetId, String err) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart);
        try {
            rv.setViewVisibility(R.id.w_chart, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_msg, "Chart error\n" + err);
            rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f);
            rv.setTextViewText(R.id.w_footer, "Tap SYNC to refresh");
            Intent ref = new Intent(context, ChartWidgetProvider.class);
            ref.setAction(ACTION_REFRESH);
            ref.setData(Uri.parse("btmmchart://refresh/" + appWidgetId));
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(context, appWidgetId * 10 + 3, ref, flags);
            rv.setOnClickPendingIntent(R.id.w_sync, pi);
            rv.setOnClickPendingIntent(R.id.widget_root, pi);
        } catch (Throwable ignored) {
        }
        return rv;
    }

    private static String signature(String e8, int tf, int type, int pips, int[] sz, ChartData.Charts ch, ChartData.Pair p, Double lp, boolean boxes, boolean mp) {
        StringBuilder b = new StringBuilder();
        b.append(boxes ? 'b' : 'B').append(mp ? 'm' : 'M').append('|');
        b.append(e8).append('|').append(tf).append('|').append(type).append(':').append(pips).append('|').append(sz[0]).append('x').append(sz[1]).append('|').append(ch.builtAt).append('|').append(ch.state);
        if (p != null) {
            // H1 last-week box card.
            b.append('|').append(p.weekStart).append('|').append(p.hasBox ? p.boxH + ":" + p.boxL : "-").append('|').append(p.h1.size());
            if (!p.h1.isEmpty()) {
                ChartData.Candle first = p.h1.get(0);
                ChartData.Candle last = p.h1.get(p.h1.size() - 1);
                b.append(':').append(first.t).append(':').append(first.o);
                b.append(':').append(last.t).append(':').append(last.h).append(':').append(last.l).append(':').append(last.c);
            }
            // H8 last-month box card.
            b.append('|').append(p.monthStart).append('|').append(p.hasH8Box ? p.h8BoxH + ":" + p.h8BoxL : "-").append('|').append(p.h8.size());
            if (!p.h8.isEmpty()) {
                ChartData.Candle first = p.h8.get(0);
                ChartData.Candle last = p.h8.get(p.h8.size() - 1);
                b.append(':').append(first.t).append(':').append(first.o);
                b.append(':').append(last.t).append(':').append(last.h).append(':').append(last.l).append(':').append(last.c);
            }
            // M1 first-half-hour box card.
            b.append('|').append(p.m1From).append('|').append(p.m1.size());
            for (int k = 0; k < p.m1Boxes.size(); k++) {
                ChartData.Box bx = p.m1Boxes.get(k);
                b.append(':').append(bx.from).append(':').append(bx.high).append(':').append(bx.low);
            }
            if (!p.m1.isEmpty()) {
                ChartData.Candle last = p.m1.get(p.m1.size() - 1);
                b.append(':').append(last.t).append(':').append(last.h).append(':').append(last.l).append(':').append(last.c);
            }
            // M15 Asia range card (v3.18).
            b.append('|').append(p.m15From).append('|').append(p.m15.size());
            if (!p.m15.isEmpty()) {
                ChartData.Candle first = p.m15.get(0);
                ChartData.Candle last = p.m15.get(p.m15.size() - 1);
                b.append(':').append(first.t).append(':').append(first.o);
                b.append(':').append(last.t).append(':').append(last.h).append(':').append(last.l).append(':').append(last.c);
            }
        }
        b.append('|').append(p != null && p.hasSpread ? String.valueOf(p.spread) : "-"); // live spread line
        b.append('|').append(lp != null ? lp : "-");
        return b.toString();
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

    /** True for small widgets: 1x1 cell up to just under the full chart card size. */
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

    /** Mini card for small widgets (1x1 and up to just under the full chart card size). */
    private static RemoteViews buildMini(Context context, int appWidgetId, ChartData.Pair p, String e8, int tf,
                                         ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart_mini);
        float sc = miniScaleFor(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        // "NO DATA" is too wide for the state chip of a 1x1 cell next to the pair name.
        rv.setTextViewText(R.id.m_state, "NO DATA".equals(charts.state) ? "EMPTY" : charts.state);
        setStateChip(rv, R.id.m_state, charts, glow);
        rv.setTextViewText(R.id.m_title, p != null ? p.name : (e8 != null ? e8 : "CHART"));

        boolean hasChart = ChartData.hasData(p, tf);
        if (hasChart) {
            boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
            java.util.List<ChartData.Candle> cs = ChartData.candlesOf(p, tf);
            double lastPrice = liveOk ? livePrice : cs.get(cs.size() - 1).c;
            rv.setTextViewText(R.id.m_price, ChartData.px(lastPrice, p.prec));
            rv.setTextColor(R.id.m_price, C_LAST);
            if (hDp >= MINI_CHG_H_DP) {
                double d = lastPrice - cs.get(0).o;
                rv.setViewVisibility(R.id.m_chg, View.VISIBLE);
                rv.setTextViewText(R.id.m_chg, ChartData.changePips(p, lastPrice, tf));
                rv.setTextColor(R.id.m_chg, d > 0 ? C_UP_TXT : (d < 0 ? C_DOWN_TXT : C_DIM_TXT));
            } else {
                rv.setViewVisibility(R.id.m_chg, View.GONE);
            }
            // Mini chart bitmap of the time frame (close line + gold band): natural size in px.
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
                Bitmap bmp = ChartDraw.renderMini(p, tf, livePrice, bmpW, bmpH, chartDpW, boxes);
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
        // Paddings stop growing at mid scale so the text keeps the room in small cells.
        int pad = Math.max(1, Math.round(3f * Math.min(sc, 1.2f) * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(2, Math.round(4f * Math.min(sc, 1.3f) * density));
        rv.setViewPadding(R.id.m_card, cpad, cpad, cpad, cpad);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Card tap: vibrate, then open the tracker page (same as the full chart card).
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.BASE_URL + "/tracker"));
        return rv;
    }

    private static void miniSize(RemoteViews rv, int viewId, float baseSp, float sc) {
        rv.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, baseSp * sc);
    }

    private static RemoteViews buildViews(Context context, int appWidgetId, ChartData.Pair p, String e8, int tf, int type, int pips,
                                          ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes, boolean mp) {
        if (isMini(wDp, hDp)) return buildMini(context, appWidgetId, p, e8, tf, charts, livePrice, wDp, hDp, glow, boxes);
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart);
        float sc = scaleFor(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        rv.setTextViewText(R.id.w_title, p != null ? p.display : "PAIR CHART");
        // Blue time frame chip (tap = H1 -> M15 -> H8 -> M1) and the span chip.
        rv.setTextViewText(R.id.w_tf, ChartData.tfLabel(tf) + " \u25be");
        rv.setTextViewText(R.id.w_date, ChartData.spanLabel(p, tf, System.currentTimeMillis()));
        rv.setTextViewText(R.id.w_state, charts.state);
        setStateChip(rv, R.id.w_state, charts, glow);

        boolean hasChart = ChartData.hasData(p, tf);
        String footer;
        if (hasChart) {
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
                // M15 card (v3.25): entry / TP / SL lines of the latest bot M15 signal of this pair (max 48 h old).
                PatternData.Result patLv = null;
                if (tf == ChartData.TF_M15 && e8 != null) {
                    PatternData.Result rp = PatternData.fromSignals(Api.savedPatternSignals(context), e8, PatternData.TF_M15);
                    if (rp != null && rp.isSignal() && rp.at > 0 && System.currentTimeMillis() / 1000L - rp.at < 2L * 86400L) patLv = rp;
                }
                Bitmap bmp = ChartDraw.render(p, tf, livePrice, sc, bmpW, bmpH, chartDpW, chartDpH, type, pips, patLv, boxes, mp);
                rv.setImageViewBitmap(R.id.w_chart, bmp);
            } catch (Exception | OutOfMemoryError e) {
                Diag.log(context, "chart.draw" + appWidgetId, "tf=" + tf + " type=" + type + " " + Diag.stack(e));
                rv.setViewVisibility(R.id.w_chart, View.GONE);
                rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
                rv.setTextViewText(R.id.w_msg, "Chart draw error\nTap SYNC to refresh");
                rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            }
            footer = boxes ? ChartData.footer(p, tf) : ChartData.FOOTER_BOXES_OFF;
        } else {
            rv.setViewVisibility(R.id.w_chart, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            String msg;
            if (e8 == null) {
                msg = "No pair picked for this widget\nRemove it and add it again";
            } else if (charts.state.equals("NO DATA") || charts.state.equals("ERROR")) {
                msg = charts.message;
            } else if (tf == ChartData.TF_H8) {
                msg = "No candles for " + (p != null ? p.display : e8) + " this month yet\nTap SYNC to refresh";
            } else if (tf == ChartData.TF_M15) {
                msg = "No 15-minute candles for " + (p != null ? p.display : e8) + " in the last 48 hours yet\nTap SYNC to refresh";
            } else if (tf == ChartData.TF_M1) {
                msg = "No candles for " + (p != null ? p.display : e8) + " in the last 2 hours yet\nTap SYNC to refresh";
            } else {
                msg = "No candles for " + (p != null ? p.display : e8) + " in the last 2 weeks yet\nTap SYNC to refresh";
            }
            rv.setTextViewText(R.id.w_msg, msg);
            rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            footer = p != null ? ChartData.footerBase(tf) + " \u00b7 tap SYNC to refresh" : charts.footer;
        }
        rv.setTextViewText(R.id.w_footer, footer);

        applyScale(context, rv, sc);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Chart tap: vibrate, then open the tracker page (the pair cards).
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.BASE_URL + "/tracker"));
        // Pink SYNC chip refreshes all APIs now.
        Intent ref = new Intent(context, ChartWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        ref.setData(Uri.parse("btmmchart://refresh/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, appWidgetId * 10 + 3, ref, flags));
        // Blue time frame chip: H1 -> M15 -> H8 -> M1 for this widget.
        Intent tfi = new Intent(context, ChartWidgetProvider.class);
        tfi.setAction(ACTION_TF);
        tfi.setData(Uri.parse("btmmchart://tf/" + appWidgetId));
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
        Intent tyi = new Intent(context, ChartWidgetProvider.class);
        tyi.setAction(ACTION_TYPE);
        tyi.setData(Uri.parse("btmmchart://type/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_type, PendingIntent.getBroadcast(context, appWidgetId * 10 + 5, tyi, flags));
        // Right end of the panel (v3.29, option 3): MP chip (Master Pattern, this widget) and BOX chip (range boxes, all widgets).
        rv.setInt(R.id.w_mp, "setBackgroundColor", mp ? 0xFF2F7FE0 : 0xFF55677C);
        rv.setInt(R.id.w_box, "setBackgroundColor", boxes ? 0xFF2F7FE0 : 0xFF55677C);
        Intent mpi = new Intent(context, ChartWidgetProvider.class);
        mpi.setAction(ACTION_MP);
        mpi.setData(Uri.parse("btmmchart://mp/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_mp, PendingIntent.getBroadcast(context, appWidgetId * 10 + 8, mpi, flags));
        Intent bxi = new Intent(context, ChartWidgetProvider.class);
        bxi.setAction(ACTION_BOX);
        bxi.setData(Uri.parse("btmmchart://box/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_box, PendingIntent.getBroadcast(context, appWidgetId * 10 + 9, bxi, flags));
        if (hasSize) {
            Intent mi = new Intent(context, ChartWidgetProvider.class);
            mi.setAction(ACTION_SIZE);
            mi.setData(Uri.parse("btmmchart://size/" + appWidgetId + "/-1"));
            rv.setOnClickPendingIntent(R.id.w_minus, PendingIntent.getBroadcast(context, appWidgetId * 10 + 6, mi, flags));
            Intent pi = new Intent(context, ChartWidgetProvider.class);
            pi.setAction(ACTION_SIZE);
            pi.setData(Uri.parse("btmmchart://size/" + appWidgetId + "/1"));
            rv.setOnClickPendingIntent(R.id.w_plus, PendingIntent.getBroadcast(context, appWidgetId * 10 + 7, pi, flags));
        }
        return rv;
    }

    /**
     * State chip (LIVE / STALE / NO DATA / ERROR) of the full and the mini card.
     * When the charts are live the chip is the breathing LIVE light: a green
     * glow that alternates between a bright and a dim phase on each rebuild
     * (home screen widgets cannot run animations, so the glow steps between
     * two drawables). Other states keep the flat state color.
     */
    private static void setStateChip(RemoteViews rv, int viewId, ChartData.Charts charts, boolean glow) {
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
     * sizes: taller TF, LIVE, SYNC chips, bigger type button and stepper, title
     * 11.5sp. The web page sliders (GET /api/chip-settings, 70-140 %, 100 % =
     * default) scale the chip text of TF, LIVE, SYNC and the type button.
     */
    private static void applyScale(Context context, RemoteViews rv, float sc) {
        float density = context.getResources().getDisplayMetrics().density;
        float mulTf = Api.chipMul(context, "tf");
        float mulSt = Api.chipMul(context, "live");
        float mulSy = Api.chipMul(context, "sync");
        float mulTy = Api.chipMul(context, "type");
        rv.setTextViewTextSize(R.id.w_sync, TypedValue.COMPLEX_UNIT_SP, 7.6f * mulSy * sc);
        rv.setTextViewTextSize(R.id.w_title, TypedValue.COMPLEX_UNIT_SP, 11.5f * sc);
        // Time frame chip: Option A (8.2sp, more padding).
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
        // MP and BOX chips (v3.29): same chip text size as the time frame chip, smaller padding.
        rv.setTextViewTextSize(R.id.w_mp, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc);
        rv.setTextViewTextSize(R.id.w_box, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc);
        int cpx = Math.max(2, Math.round(5.2f * sc * density));
        int cpy = Math.max(1, Math.round(3.4f * sc * density));
        rv.setViewPadding(R.id.w_mp, cpx, cpy, cpx, cpy);
        rv.setViewPadding(R.id.w_box, cpx, cpy, cpx, cpy);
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
