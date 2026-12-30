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
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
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
 * white card with the pair name, the blue time frame + span line (H1 / M15 /
 * H8 / M1; tap it on a home-screen card to cycle H1 -> M15 -> H8 -> M1 ->
 * H1, saved per widget; on a floating overlay Pair Chart card, slide your
 * thumb up or down on the chart: slide up = next, slide down = previous, one
 * step per slide), a state chip and the pink SYNC chip in the header, the
 * chart below and one line of numbers at the bottom. Three time frames (all on GET /api/charts v8):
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
 * changed. Range boxes and the BOX chip (v3.33): one tap on BOX turns the
 * gold range boxes on or off for that card only (saved per widget,
 * chart_boxes_card_<id>); two quick taps on the same BOX chip turn them on
 * or off for ALL Pair Chart cards (all off when every card already shows
 * boxes, else all on; saved as the all-cards choice, chart_boxes_on, which
 * the mini cards follow). A single tap acts after about a third of a second,
 * to tell one tap from two. New cards start with boxes on; existing cards
 * keep their look. Master Pattern switch (v3.49): ONE global switch for all
 * Pair Chart cards, saved as chart_mp_on (default off). A tap on the MP chip
 * of any Pair Chart full card turns the Master Pattern on or off for every
 * Pair Chart card: the full cards keep look B (box + orange sensitive line +
 * axis price tag + leg circles) and the mini cards draw look M3 (grey box +
 * orange dot on the right edge at the sensitive level, no line across the
 * chart). The old per-widget chart_mp_<id> keys are no longer read. MM chip
 * (v3.58, v3.59): violet link chip at the far right of the bottom panel; a tap
 * opens the phone server's MM Cycle Guide + Backtest page (/mm-guide) in the
 * app's private tabs folder. Read only:
 * the widget only calls the public GET /api/charts and /api/tracker APIs. No
 * orders. Not financial advice.
 */
public class ChartWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.CHART_REFRESH";
    /** Time frame tap (time frame line or black scroller; v3.65 dir optional): btmmchart://tf/<id>[/<dir>], cycles H1 -> M15 -> H8 -> M1 (no dir = next). */
    static final String ACTION_TF = "com.btmmhack.adrwidget.CHART_TF";
    /** Theme chip tap (v3.69): btmmchart://theme/<id>, switches ALL widgets between the dark violet theme and the white theme. */
    static final String ACTION_THEME = "com.btmmhack.adrwidget.CHART_THEME";
    /** Bottom panel blue button tap (v3.17): cycles the chart type Candles -> Renko -> Range -> P&F. */
    static final String ACTION_TYPE = "com.btmmhack.adrwidget.CHART_TYPE";
    /** Bottom panel stepper tap (v3.17): btmmchart://size/<id>/<dir>, dir -1 = smaller, +1 = bigger (pips). */
    static final String ACTION_SIZE = "com.btmmhack.adrwidget.CHART_SIZE";
    /** Bottom panel zoom buttons (v3.64; id parsing fixed v3.65): btmmchart://zoom/<id>/<dir>, dir +1 = zoom in, -1 = zoom out (price scale). */
    static final String ACTION_ZOOM = "com.btmmhack.adrwidget.CHART_ZOOM";
    /** Bottom panel MP chip tap (v3.49): ONE global Master Pattern switch for all Pair Chart cards (full + mini). */
    static final String ACTION_MP = "com.btmmhack.adrwidget.CHART_MP";
    /** Bottom panel MP box-count chip tap (v3.51): btmmchart://mpn/<id>, 1 -> 2 -> ... -> 6 boxes -> 1 (oldest boxes first), ONE global count for all Pair Chart cards. */
    static final String ACTION_MPN = "com.btmmhack.adrwidget.CHART_MPN";
    /** Bottom panel MR chip tap (v3.78): ONE global Market Reversal indicator switch for all Pair Chart cards (full + mini, Candles cards). */
    static final String ACTION_MR = "com.btmmhack.adrwidget.CHART_MR";
    /** Bottom panel BOX chip tap (v3.29, v3.33): 1 tap = range boxes on / off for THIS card only; 2 quick taps = all Pair Chart cards. */
    static final String ACTION_BOX = "com.btmmhack.adrwidget.CHART_BOX";
    /** Bottom panel MM chip (v3.58, v3.59): opens the MM Cycle Guide + Backtest page on the phone server in the app's private tabs folder. */
    static final String MM_GUIDE_URL = Dash.BASE_URL + "/mm-guide";
    private static final String K_PAIR = "chart_pair_";
    private static final String K_TF = "chart_tf_";
    /** Prefs key prefix (v3.64): saved price zoom step of one Pair Chart card (0 = auto fit, 1..4 = 1.4x .. 4x). */
    private static final String K_ZOOM = "chart_zoom_";
    /** Prefs key (v3.49): ONE global Master Pattern switch for all Pair Chart cards (full + mini, default off). */
    private static final String K_MP = "chart_mp_on";
    /** Prefs key (v3.51): ONE global Master Pattern box count for all Pair Chart cards (1..6, default 1 = the oldest box only). */
    private static final String K_MP_COUNT = "chart_mp_count";
    /** Prefs key (v3.78): Market Reversal indicator all-cards choice (MR chip, default off; v3.80: mini cards follow it, like BOX). */
    private static final String K_MR = "chart_mr_on";
    /** Prefs key prefix (v3.80): Market Reversal indicator on / off for ONE full Pair Chart card (single tap on MR; no key = follow the all-cards choice). */
    private static final String K_MR_CARD = "chart_mr_card_";
    /** Prefs key (v3.33): the all-cards range boxes choice (double tap on BOX; mini cards follow it; default on). */
    private static final String K_BOXES = "chart_boxes_on";
    /** Prefs key prefix (v3.33): range boxes on / off for one full Pair Chart card (single tap on BOX; no key = follow the all-cards choice). */
    private static final String K_BOXES_CARD = "chart_boxes_card_";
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
    // v3.66 webcard palette for the mini cards.
    private static final int C_LAST = 0xFF22D3EE;
    private static final int C_UP_TXT = 0xFF3B82F6;
    private static final int C_DOWN_TXT = 0xFFF43F5E;
    private static final int C_DIM_TXT = 0xFF8E86AC;
    /** Last rendered signature per widget id: skips updates when nothing changed. */
    private static final Map<Integer, String> LAST_SIG = new HashMap<Integer, String>();
    /** LIVE chip glow phase: flips on each rebuild, so the chip looks like it breathes. */
    private static int pulse = 0;
    /** v3.79 diagnostics: count of chip / link broadcasts received in this app process (chart.rx lines in the server log). */
    private static int rxSeq = 0;

    /** v3.38: drop the cached render signature of one widget id (floating tab show / edit / delete). */
    static void forgetSlot(int id) {
        LAST_SIG.remove(id);
    }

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

    /** Prefs key: the Pair Chart pair list signature last accepted by the phone server. */
    private static final String K_PAIRS_SIG = "pairs_sig";
    /** Prefs key (v3.63): the MM Cycle Guide symbol list signature last accepted by the phone server. */
    private static final String K_MM_PAIRS_SIG = "mm_pairs_sig";
    private static volatile boolean pairsSending = false;

    /**
     * Different pairs of the Pair Chart widgets on the home screen and the floating Pair Chart tabs
     * (lowest widget id first). No Pair Chart widgets gives an empty list.
     */
    static List<String> widgetPairs(Context context) {
        List<String> out = new ArrayList<String>();
        addChartPairs(context, out);
        return out;
    }

    /**
     * Different symbols of the MM Cycle Guide widgets on the home screen and the floating
     * MM Cycle Guide tabs (v3.63; replaces the removed Pattern Agent pair list). They sync to
     * the phone server (POST /api/mm-widget-pairs) with no 12-pair limit.
     */
    static List<String> mmWidgetPairs(Context context) {
        List<String> out = new ArrayList<String>();
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, MmPlaybookWidgetProvider.class));
            if (ids != null) {
                Arrays.sort(ids);
                for (int id : ids) {
                    String e8 = MmPlaybookWidgetProvider.symbolOf(context, id);
                    if (e8 != null && e8.length() > 0 && !out.contains(e8)) out.add(e8);
                }
            }
            // Floating MM Cycle Guide tabs: the symbol of every active tab joins the server list too.
            if (WidgetOverlayService.isOn(context)) {
                for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
                    if (!WidgetOverlayService.isSlotOn(context, s) || !WidgetOverlayService.overlayReady(context, s)) continue;
                    if (!WidgetOverlay.KIND_MM.equals(WidgetOverlayService.kindOf(context, s))) continue;
                    String ovE8 = WidgetOverlayService.overlayPair(context, s);
                    if (ovE8 != null && ovE8.length() > 0 && !out.contains(ovE8)) out.add(ovE8);
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    private static void addChartPairs(Context context, List<String> out) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, ChartWidgetProvider.class));
            if (ids != null) {
                Arrays.sort(ids);
                for (int id : ids) {
                    String e8 = pairOf(context, id);
                    if (e8 != null && e8.length() > 0 && !out.contains(e8)) out.add(e8);
                }
            }
            // Floating Pair Chart tabs: the pair of every active floating tab joins the watch list.
            if (WidgetOverlayService.isOn(context)) {
                for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
                    if (!WidgetOverlayService.isSlotOn(context, s) || !WidgetOverlayService.overlayReady(context, s)) continue;
                    if (!WidgetOverlay.KIND_CHART.equals(WidgetOverlayService.kindOf(context, s))) continue;
                    String ovE8 = pairOf(context, WidgetOverlay.slotId(s));
                    if (ovE8 != null && ovE8.length() > 0 && !out.contains(ovE8)) out.add(ovE8);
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
     * Send the widget lists to the phone server when a list differs from the
     * last accepted list: the Pair Chart pairs (POST /api/widget-pairs:
     * monitored pairs for the dashboards, alerts, tracker, charts) and the
     * MM Cycle Guide symbols (POST /api/mm-widget-pairs, v3.63). The two lists
     * go one after the other on one worker thread.
     */
    static void syncPairs(final Context context) {
        final Context app;
        final List<String> pairs;
        final String sig;
        final List<String> mmPairs;
        final String mmSig;
        try {
            app = context.getApplicationContext();
            pairs = widgetPairs(app);
            sig = pairsSig(pairs);
            mmPairs = mmWidgetPairs(app);
            mmSig = pairsSig(mmPairs);
            boolean needChart = !sig.equals(Api.prefs(app).getString(K_PAIRS_SIG, ""));
            boolean needMm = !mmSig.equals(Api.prefs(app).getString(K_MM_PAIRS_SIG, ""));
            if (!needChart && !needMm) return;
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
                    if (!mmSig.equals(Api.prefs(app).getString(K_MM_PAIRS_SIG, ""))) {
                        JSONArray arr2 = new JSONArray();
                        for (int i = 0; i < mmPairs.size(); i++) arr2.put(mmPairs.get(i));
                        JSONObject body2 = new JSONObject();
                        body2.put("pairs", arr2);
                        String err2 = Api.postMmWidgetPairs(app, body2.toString());
                        if (err2 == null) {
                            Api.prefs(app).edit().putString(K_MM_PAIRS_SIG, mmSig).apply();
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
                            || !pairsSig(mmWidgetPairs(app)).equals(Api.prefs(app).getString(K_MM_PAIRS_SIG, ""));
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
            e.remove(K_ZOOM + id);
            e.remove(ChartTypes.KEY_TYPE + id);
            e.remove(ChartTypes.KEY_SIZE + id);
            e.remove(K_BOXES_CARD + id);
            e.remove(K_MR_CARD + id);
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
        // v3.79 diagnostics: every chip / link broadcast that reaches the app is counted (chart.rx line in the server log).
        if (action != null && action.startsWith("com.btmmhack.adrwidget.CHART_")) {
            rxSeq++;
            Diag.log(context, "chart.rx", "#" + rxSeq + " " + action.substring(action.lastIndexOf('.') + 1) + " id=" + widgetIdOf(intent));
        }
        if (ACTION_REFRESH.equals(action)) {
            Haptic.tick(context);
            AdrStatusService.requestRefresh(context);
            return;
        }
        if (ACTION_TF.equals(action)) {
            // Time frame tap (v3.65: optional dir; no dir = next) for this widget, then redraw it now.
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            int dir = dirOf(intent);
            if (dir == 0) dir = 1;
            if (id >= 0) {
                int cur = tfOf(context, id);
                int next = ChartData.stepTf(cur, dir);
                if (next != cur) {
                    setTf(context, id, next);
                    renderOne(context, id);
                    Diag.log(context, "chart.tf" + id, ChartData.tfLabel(cur) + "->" + ChartData.tfLabel(next));
                }
            }
            return;
        }
        if (ACTION_THEME.equals(action)) {
            // v3.69 global theme chip: flip ALL widgets between the dark violet theme and the white theme, then redraw.
            Haptic.tick(context);
            boolean white = WidgetTheme.toggle(context);
            WidgetTheme.refreshAll(context);
            Diag.log(context, "chart.theme", white ? "white" : "dark");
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
        if (ACTION_ZOOM.equals(action)) {
            // Bottom panel zoom buttons (v3.64): + zooms the price scale in, - zooms it out (this card only).
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            int dir = dirOf(intent);
            if (id >= 0 && dir != 0) stepZoom(context, id, dir);
            return;
        }
        if (ACTION_MP.equals(action)) {
            // Bottom panel MP chip (v3.49): ONE global Master Pattern switch for all Pair Chart cards, then redraw them now.
            Haptic.tick(context);
            setMp(context, !mpOf(context));
            renderAll(context);
            return;
        }
        if (ACTION_MPN.equals(action)) {
            // Bottom panel MP box-count chip (v3.51): ONE global box count for all Pair Chart cards (1 -> 2 -> ... -> 6 -> 1), then redraw them now.
            Haptic.tick(context);
            setMpBoxes(context, MasterPattern.nextBoxCount(mpBoxesOf(context)));
            renderAll(context);
            return;
        }
        if (ACTION_MR.equals(action)) {
            // Bottom panel MR chip (v3.78, v3.80 like BOX): 1 tap = Market Reversal indicator on / off for THIS card only;
            // 2 quick taps on the same chip = all Pair Chart cards (off when every card shows it, else on).
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            if (id >= 0) mrTap(context, id);
            return;
        }
        if (ACTION_BOX.equals(action)) {
            // Bottom panel BOX chip (v3.33): 1 tap = the range boxes of this card only; 2 quick taps = the range boxes of all cards.
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            if (id >= 0) boxTap(context, id);
            return;
        }
        super.onReceive(context, intent);
    }

    /** Direction of a step intent (btmmchart://<host>/<id>/<-1|1>); 0 when bad or absent. */
    static int dirOf(Intent intent) {
        Uri u = intent != null ? intent.getData() : null;
        return ChartLinks.dir(u != null ? u.toString() : null);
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

    /** Master Pattern switch (v3.49): ONE global switch for all Pair Chart cards (full + mini), off by default. */
    static boolean mpOf(Context context) {
        return Api.prefs(context).getBoolean(K_MP, false);
    }

    /** Save the global Master Pattern switch and drop the render signatures so every Pair Chart card redraws. */
    static void setMp(Context context, boolean on) {
        Api.prefs(context).edit().putBoolean(K_MP, on).apply();
        LAST_SIG.clear();
    }

    /** All-cards Market Reversal choice (v3.78, v3.80 like BOX): mini cards follow it; default off. */
    static boolean mrAllOn(Context context) {
        return Api.prefs(context).getBoolean(K_MR, false);
    }

    /** Market Reversal indicator on / off of one full Pair Chart card: its own setting, else the all-cards choice (v3.80). */
    static boolean mrOn(Context context, int appWidgetId) {
        SharedPreferences p = Api.prefs(context);
        boolean all = p.getBoolean(K_MR, false);
        String k = K_MR_CARD + appWidgetId;
        Boolean own = p.contains(k) ? Boolean.valueOf(p.getBoolean(k, all)) : null;
        return BoxRule.cardOn(all, own);
    }

    /** One tap on MR: save the Market Reversal indicator state of this card only (v3.80). */
    static void setMrCard(Context context, int appWidgetId, boolean on) {
        Api.prefs(context).edit().putBoolean(K_MR_CARD + appWidgetId, on).apply();
        LAST_SIG.remove(appWidgetId);
    }

    /** Two quick taps on MR: set ALL Pair Chart cards (and mini cards) on or off; drops the per-card MR settings. */
    static void setMrAll(Context context, boolean on) {
        SharedPreferences p = Api.prefs(context);
        SharedPreferences.Editor e = p.edit().putBoolean(K_MR, on);
        for (String k : new ArrayList<String>(p.getAll().keySet())) {
            if (k != null && k.startsWith(K_MR_CARD)) e.remove(k);
        }
        e.apply();
        LAST_SIG.clear();
    }

    /**
     * True when every Pair Chart card on the home screen shows the Market Reversal indicator
     * now: full cards by their own setting (or the all-cards choice), mini cards by the
     * all-cards choice. A double tap on MR hides all when this is true, else shows all (like BOX).
     */
    static boolean everyCardMrOn(Context context) {
        boolean all = mrAllOn(context);
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr != null ? mgr.getAppWidgetIds(new ComponentName(context, ChartWidgetProvider.class)) : null;
            if (ids == null || ids.length == 0) return all;
            for (int id : ids) {
                int[] sz = sizeDp(context, mgr, id, null);
                boolean on = isMini(sz[0], sz[1]) ? all : mrOn(context, id);
                if (!on) return false;
            }
            return true;
        } catch (Exception e) {
            return all;
        }
    }

    /** Pending single MR taps (v3.80, like BOX): widget id, first tap uptime, runnable (main-thread Handler shared with BOX); -1 / null when none. */
    private static int mrPendingId = -1;
    private static long mrPendingAt = 0L;
    private static Runnable mrPendingRun;

    /**
     * MR chip tap (v3.80, same rule as the BOX chip). One tap flips this card only, after
     * BoxRule.DOUBLE_TAP_MS in case a second tap follows. Two quick taps on the same MR chip
     * set ALL Pair Chart cards: off when every card already shows the indicator, else on.
     */
    private static void mrTap(Context context, int appWidgetId) {
        Handler h = boxHandler();
        long now = SystemClock.uptimeMillis();
        if (mrPendingRun != null && BoxRule.isDoubleTap(mrPendingAt, mrPendingId, now, appWidgetId)) {
            // Second quick tap on the same chip: the all-cards choice.
            h.removeCallbacks(mrPendingRun);
            mrPendingRun = null;
            mrPendingId = -1;
            boolean on = BoxRule.allAfterDoubleTap(everyCardMrOn(context));
            setMrAll(context, on);
            Diag.log(context, "chart.mr", "double id=" + appWidgetId + " -> all " + (on ? "on" : "off"));
            renderAll(context);
            return;
        }
        // A slow second tap or a tap on another card: the earlier single tap acts now.
        flushMrTap();
        final Context app = context.getApplicationContext();
        final int id = appWidgetId;
        final Runnable r = new Runnable() {
            @Override
            public void run() {
                if (mrPendingRun == this) {
                    mrPendingRun = null;
                    mrPendingId = -1;
                }
                boolean on = BoxRule.afterSingleTap(mrOn(app, id));
                setMrCard(app, id, on);
                Diag.log(app, "chart.mr", "single id=" + id + " -> " + (on ? "on" : "off"));
                renderOne(app, id);
            }
        };
        mrPendingId = id;
        mrPendingAt = now;
        mrPendingRun = r;
        h.postDelayed(r, BoxRule.DOUBLE_TAP_MS);
    }

    /** Run a pending single MR tap now (the next tap is not its quick second tap). */
    private static void flushMrTap() {
        Runnable r = mrPendingRun;
        if (r == null) return;
        if (boxHandler != null) boxHandler.removeCallbacks(r);
        mrPendingRun = null;
        mrPendingId = -1;
        r.run();
    }

    /** Master Pattern box count (v3.51): ONE global count for all Pair Chart cards (full + mini), 1..6, default 1 (the oldest box only). */
    static int mpBoxesOf(Context context) {
        return MasterPattern.boxCount(Api.prefs(context).getInt(K_MP_COUNT, 1));
    }

    /** Save the global Master Pattern box count and drop the render signatures so every Pair Chart card redraws. */
    static void setMpBoxes(Context context, int n) {
        Api.prefs(context).edit().putInt(K_MP_COUNT, MasterPattern.boxCount(n)).apply();
        LAST_SIG.clear();
    }

    /** All-cards range boxes choice (v3.33): set by two quick taps on BOX; mini cards follow it. On by default. */
    static boolean boxesAllOn(Context context) {
        return Api.prefs(context).getBoolean(K_BOXES, true);
    }

    /** Range boxes on / off of one full Pair Chart card: its own BOX setting, else the all-cards choice. */
    static boolean boxesOn(Context context, int appWidgetId) {
        SharedPreferences p = Api.prefs(context);
        boolean all = p.getBoolean(K_BOXES, true);
        String k = K_BOXES_CARD + appWidgetId;
        Boolean own = p.contains(k) ? Boolean.valueOf(p.getBoolean(k, all)) : null;
        return BoxRule.cardOn(all, own);
    }

    /** One tap on BOX: save the range boxes state of this card only. */
    static void setBoxesCard(Context context, int appWidgetId, boolean on) {
        Api.prefs(context).edit().putBoolean(K_BOXES_CARD + appWidgetId, on).apply();
        LAST_SIG.remove(appWidgetId);
    }

    /** Two quick taps on BOX: set ALL Pair Chart cards (and mini cards) on or off; drops the per-card BOX settings. */
    static void setBoxesAll(Context context, boolean on) {
        SharedPreferences p = Api.prefs(context);
        SharedPreferences.Editor e = p.edit().putBoolean(K_BOXES, on);
        for (String k : new ArrayList<String>(p.getAll().keySet())) {
            if (k != null && k.startsWith(K_BOXES_CARD)) e.remove(k);
        }
        e.apply();
        LAST_SIG.clear();
    }

    /**
     * True when every Pair Chart card on the home screen shows range boxes now:
     * full cards by their own setting (or the all-cards choice), mini cards by
     * the all-cards choice. A double tap on BOX hides all when this is true,
     * else shows all.
     */
    static boolean everyCardOn(Context context) {
        boolean all = boxesAllOn(context);
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr != null ? mgr.getAppWidgetIds(new ComponentName(context, ChartWidgetProvider.class)) : null;
            if (ids == null || ids.length == 0) return all;
            for (int id : ids) {
                int[] sz = sizeDp(context, mgr, id, null);
                boolean on = isMini(sz[0], sz[1]) ? all : boxesOn(context, id);
                if (!on) return false;
            }
            return true;
        } catch (Exception e) {
            return all;
        }
    }

    /** Single BOX taps wait this long (ms) for a second tap on the same chip before they act. */
    static final long BOX_DOUBLE_MS = BoxRule.DOUBLE_TAP_MS;
    /** Main-thread Handler for the delayed single BOX tap (onReceive runs on the main thread). */
    private static Handler boxHandler;
    /** Pending single BOX tap: widget id, uptime of its first tap, and the runnable; -1 / null when none. */
    private static int boxPendingId = -1;
    private static long boxPendingAt = 0L;
    private static Runnable boxPendingRun;

    /**
     * BOX chip tap (v3.33). One tap flips this card only, after a short wait
     * (about a third of a second) in case a second tap follows. Two quick
     * taps on the same BOX chip set ALL Pair Chart cards: off when every card
     * already shows boxes, else on.
     */
    private static void boxTap(Context context, int appWidgetId) {
        Handler h = boxHandler();
        long now = SystemClock.uptimeMillis();
        if (boxPendingRun != null && BoxRule.isDoubleTap(boxPendingAt, boxPendingId, now, appWidgetId)) {
            // Second quick tap on the same chip: the all-cards choice.
            h.removeCallbacks(boxPendingRun);
            boxPendingRun = null;
            boxPendingId = -1;
            setBoxesAll(context, BoxRule.allAfterDoubleTap(everyCardOn(context)));
            renderAll(context);
            return;
        }
        // A slow second tap or a tap on another card: the earlier single tap acts now.
        flushBoxTap();
        final Context app = context.getApplicationContext();
        final int id = appWidgetId;
        final Runnable r = new Runnable() {
            @Override
            public void run() {
                if (boxPendingRun == this) {
                    boxPendingRun = null;
                    boxPendingId = -1;
                }
                setBoxesCard(app, id, BoxRule.afterSingleTap(boxesOn(app, id)));
                renderOne(app, id);
            }
        };
        boxPendingId = id;
        boxPendingAt = now;
        boxPendingRun = r;
        h.postDelayed(r, BoxRule.DOUBLE_TAP_MS);
    }

    private static Handler boxHandler() {
        if (boxHandler == null) boxHandler = new Handler(Looper.getMainLooper());
        return boxHandler;
    }

    /** Run a pending single BOX tap now (the next tap is not its quick second tap). */
    private static void flushBoxTap() {
        Runnable r = boxPendingRun;
        if (r == null) return;
        if (boxHandler != null) boxHandler.removeCallbacks(r);
        boxPendingRun = null;
        boxPendingId = -1;
        r.run();
    }

    /** Widget id from the tap intent data (btmmchart://<host>/<id>[/dir]); -1 when bad. v3.65: first segment, not last. */
    static int widgetIdOf(Intent intent) {
        Uri u = intent != null ? intent.getData() : null;
        return ChartLinks.id(u != null ? u.toString() : null);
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
        Api.prefs(context).edit().putString(K_TF + appWidgetId, s)
                .putInt(K_ZOOM + appWidgetId, 0).apply();
        LAST_SIG.remove(appWidgetId);
    }

    /** v3.62: one time frame step from a vertical slide on a floating Pair Chart card (+1 = next, -1 = previous), then redraw now. */
    static boolean stepTf(Context context, int appWidgetId, int dir) {
        if (context == null || dir == 0) return false;
        int cur = tfOf(context, appWidgetId);
        int next = ChartData.stepTf(cur, dir);
        if (next == cur) return false;
        setTf(context, appWidgetId, next);
        renderOne(context, appWidgetId);
        return true;
    }

    /** v3.64: saved price zoom step of one Pair Chart card (0 = auto fit, 1..4 = 1.4x .. 4x). */
    static int zoomOf(Context context, int appWidgetId) {
        return ChartView.clampZoom(Api.prefs(context).getInt(K_ZOOM + appWidgetId, 0));
    }

    /** v3.64: + / - zoom button on a Pair Chart card (+1 zoom in, -1 zoom out); redraws now. */
    static boolean stepZoom(Context context, int appWidgetId, int dir) {
        if (context == null || dir == 0) return false;
        int cur = zoomOf(context, appWidgetId);
        int z = ChartView.stepZoom(cur, dir);
        if (z == cur) return false;
        Api.prefs(context).edit().putInt(K_ZOOM + appWidgetId, z).apply();
        LAST_SIG.remove(appWidgetId);
        renderOne(context, appWidgetId);
        Diag.log(context, "chart.zoom" + appWidgetId, cur + "->" + z);
        return true;
    }

    static String pairOf(Context context, int appWidgetId) {
        String e8 = Api.prefs(context).getString(K_PAIR + appWidgetId, null);
        return e8 != null && e8.length() > 0 ? e8 : null;
    }

    static void setPair(Context context, int appWidgetId, String e8) {
        SharedPreferences p = Api.prefs(context);
        SharedPreferences.Editor ed = p.edit().putString(K_PAIR + appWidgetId, e8)
                .putInt(K_ZOOM + appWidgetId, 0);
        if (!p.contains(K_PAIR + appWidgetId) && !p.contains(K_BOXES_CARD + appWidgetId)) {
            // A new Pair Chart card starts with boxes on (v3.33); existing cards keep their look.
            ed.putBoolean(K_BOXES_CARD + appWidgetId, true);
        }
        ed.apply();
        LAST_SIG.remove(appWidgetId);
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, ChartWidgetProvider.class));
            // Floating widget (v3.36): the overlay's virtual id joins the render list when it shows a Pair Chart.
            renderIds(context, mgr, WidgetOverlayService.withOverlay(context, WidgetOverlay.KIND_CHART, ids), null, false);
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
        ChartOrders.Model ordModel;
        try {
            charts = Api.currentCharts(context);
            ordModel = Api.currentChartOrders(context); // v3.81: E8 SIM order dots (order / SL / TP)
            SharedPreferences p = Api.prefs(context);
            live = ChartData.pricesFromTracker(p.getString(Api.K_PAYLOAD, null), p.getLong(Api.K_LAST_OK, 0L), System.currentTimeMillis());
        } catch (Throwable t) {
            Diag.log(context, "chart.data", Diag.stack(t));
            return;
        }
        boolean one = ids.length == 1;
        boolean boxesAll = boxesAllOn(context);
        boolean mrAll = mrAllOn(context); // v3.78 / v3.80: Market Reversal all-cards choice (mini cards follow it, like BOX)
        boolean mp = mpOf(context); // v3.49: one global Master Pattern switch for all Pair Chart cards
        int mpBoxes = mpBoxesOf(context); // v3.51: one global Master Pattern box count (1..6, oldest boxes first) for all Pair Chart cards
        boolean white = WidgetTheme.isWhite(context); // v3.69: global white / dark theme
        for (int id : ids) {
            try {
                String e8 = pairOf(context, id);
                int[] sz = sizeDp(context, mgr, id, one ? options : null);
                int tf = tfOf(context, id);
                int type = typeOf(context, id);
                ChartData.Pair p = charts.pair(e8);
                int pips = ChartTypes.pipsFor(type, savedPips(context, id), p != null ? ChartData.candlesOf(p, tf) : null, p != null ? p.pip : 1);
                Double lp = e8 != null ? live.get(e8) : null;
                // v3.33: mini cards follow the all-cards BOX choice; full cards use their own setting (else all-cards).
                boolean boxes = isMini(sz[0], sz[1]) ? boxesAll : boxesOn(context, id);
                // v3.80: same for the MR chip (Market Reversal indicator).
                boolean mr = isMini(sz[0], sz[1]) ? mrAll : mrOn(context, id);
                int zoom = zoomOf(context, id);
                List<ChartOrders.Dot> ords = ordModel.forPair(e8); // v3.81: E8 SIM order dots of this pair
                String sig = signature(e8, tf, type, pips, sz, charts, p, lp, boxes, mp, mpBoxes, zoom, white, mr, ords);
                if (!force && sig.equals(LAST_SIG.get(id))) continue;
                boolean glow = (pulse++ & 1) == 0;
                RemoteViews rv = buildViews(context, id, p, e8, tf, type, pips, charts, lp != null ? lp : Double.NaN, sz[0], sz[1], glow, boxes, mp, mpBoxes, zoom, white, mr, ords);
                // Floating widget (v3.36): the overlay id goes to the overlay service instead of the launcher.
                WidgetOverlayService.applyRemoteViews(context, mgr, id, rv);
                LAST_SIG.put(id, sig);
                Diag.log(context, "chart.ok" + id, "tf=" + ChartData.tfLabel(tf) + " type=" + type + " pips=" + pips
                        + " " + sz[0] + "x" + sz[1] + " mini=" + isMini(sz[0], sz[1])
                        + " " + charts.state + " m15=" + (p != null ? p.m15.size() : -1)
                        + " mr=" + mr + (mr ? " rev=" + ChartDraw.lastRev : "") + " ord=" + ords.size()); // v3.79 diagnostics, v3.81 ord dots
            } catch (Throwable t) {
                // Never crash from a widget refresh (e.g. a too large bitmap on a very big widget).
                Diag.log(context, "chart.id" + id, Diag.stack(t));
                try {
                    // Show the error on the card instead of a dead placeholder.
                    WidgetOverlayService.applyRemoteViews(context, mgr, id, errorViews(context, id, t.getClass().getSimpleName() + ": " + t.getMessage(), white));
                } catch (Throwable ignored) {
                }
            }
        }
    }

    /** Plain error card of one widget (v3.19): error text instead of the chart, tap = SYNC. */
    private static RemoteViews errorViews(Context context, int appWidgetId, String err, boolean white) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart);
        try {
            WidgetTheme.apply(rv, R.layout.widget_chart, white);
            rv.setViewVisibility(R.id.w_chart, View.GONE);
            rv.setViewVisibility(R.id.w_scroll, View.GONE);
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

    private static String signature(String e8, int tf, int type, int pips, int[] sz, ChartData.Charts ch, ChartData.Pair p, Double lp, boolean boxes, boolean mp, int mpBoxes, int zoom, boolean white, boolean mr, List<ChartOrders.Dot> ords) {
        StringBuilder b = new StringBuilder();
        b.append(white ? 'w' : 'd').append(boxes ? 'b' : 'B').append(mp ? 'm' : 'M').append(mpBoxes).append(mr ? 'r' : 'R').append('z').append(zoom).append('|'); // v3.69: theme, v3.64: zoom too, v3.78: MR chip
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
        b.append('|').append("O").append(ChartOrders.key(ords)); // v3.81: E8 SIM order dots (redraw on change)
        b.append('|').append(p != null && p.hasSpread ? String.valueOf(p.spread) : "-"); // live spread line
        b.append('|').append(lp != null ? lp : "-");
        return b.toString();
    }

    /** Widget size in dp (portrait: MIN_WIDTH x MAX_HEIGHT; landscape: MAX_WIDTH x MIN_HEIGHT). */
    static int[] sizeDp(Context context, AppWidgetManager mgr, int appWidgetId, Bundle options) {
        // Floating widget (v3.36 / v3.37 / v3.39): a slot card has the size of its widget kind and its 1x / 2x / 3x size scale.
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
                                         ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes, boolean mp, int mpBoxes, boolean white, boolean mr, List<ChartOrders.Dot> ords) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart_mini);
        WidgetTheme.apply(rv, R.layout.widget_chart_mini, white);
        int cLast = white ? 0xFF0891B2 : C_LAST;
        int cUp = white ? 0xFF2563EB : C_UP_TXT;
        int cDown = white ? 0xFFE11D48 : C_DOWN_TXT;
        int cDim = white ? WidgetTheme.DIM : C_DIM_TXT;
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
            rv.setTextColor(R.id.m_price, cLast);
            if (hDp >= MINI_CHG_H_DP) {
                double d = lastPrice - cs.get(0).o;
                rv.setViewVisibility(R.id.m_chg, View.VISIBLE);
                rv.setTextViewText(R.id.m_chg, ChartData.changePips(p, lastPrice, tf));
                rv.setTextColor(R.id.m_chg, d > 0 ? cUp : (d < 0 ? cDown : cDim));
            } else {
                rv.setViewVisibility(R.id.m_chg, View.GONE);
            }
            // Mini chart bitmap of the time frame (v3.50 candles + gold band): natural size in px.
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
                Bitmap bmp = ChartDraw.renderMini(p, tf, livePrice, bmpW, bmpH, chartDpW, boxes, mp, mpBoxes, white, mr, ords);
                rv.setImageViewBitmap(R.id.m_chart, bmp);
                rv.setViewVisibility(R.id.m_chart, View.VISIBLE);
            } catch (Exception | OutOfMemoryError e) {
                rv.setViewVisibility(R.id.m_chart, View.GONE);
            }
        } else {
            rv.setViewVisibility(R.id.m_chart, View.GONE);
            rv.setViewVisibility(R.id.m_chg, View.GONE);
            rv.setTextViewText(R.id.m_price, "\u2014");
            rv.setTextColor(R.id.m_price, cDim);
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
                                          ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes, boolean mp, int mpBoxes,
                                          int zoom, boolean white, boolean mr, List<ChartOrders.Dot> ords) {
        if (isMini(wDp, hDp)) return buildMini(context, appWidgetId, p, e8, tf, charts, livePrice, wDp, hDp, glow, boxes, mp, mpBoxes, white, mr, ords);
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_chart);
        WidgetTheme.apply(rv, R.layout.widget_chart, white);
        float sc = scaleFor(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        rv.setTextViewText(R.id.w_title, p != null ? p.display : "PAIR CHART");
        // v3.67: the blue time frame chip is back in the header (tap cycles the frame);
        // the span text sits next to it. A floating overlay card adds "↕ " to the span
        // and still changes the time frame with a vertical slide on the chart or the scroller.
        boolean overlayCard = WidgetOverlay.slotOf(appWidgetId) >= 0;
        rv.setTextViewText(R.id.w_tf, ChartData.tfLabel(tf) + " \u25be");
        // v3.69: theme chip next to the blue time frame chip; shows the current global theme.
        rv.setTextViewText(R.id.w_theme, white ? "WHITE" : "DARK");
        rv.setInt(R.id.w_theme, "setBackgroundResource", WidgetTheme.offChip(white));
        rv.setTextColor(R.id.w_theme, white ? WidgetTheme.INK : 0xFFFFFFFF);
        rv.setTextViewText(R.id.w_date, (overlayCard ? "\u2195 " : "") + ChartData.spanLabel(p, tf, System.currentTimeMillis()));
        rv.setTextViewText(R.id.w_state, charts.state);
        setStateChip(rv, R.id.w_state, charts, glow);

        boolean hasChart = ChartData.hasData(p, tf);
        String footer;
        if (hasChart) {
            rv.setViewVisibility(R.id.w_chart, View.VISIBLE);
            rv.setViewVisibility(R.id.w_msg, View.GONE);
            rv.setViewVisibility(R.id.w_scroll, View.VISIBLE);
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
                Bitmap bmp = ChartDraw.render(p, tf, livePrice, sc, bmpW, bmpH, chartDpW, chartDpH, type, pips, boxes, mp, mpBoxes, zoom, 0, white, mr, ords);
                rv.setImageViewBitmap(R.id.w_chart, bmp);
            } catch (Exception | OutOfMemoryError e) {
                Diag.log(context, "chart.draw" + appWidgetId, "tf=" + tf + " type=" + type + " " + Diag.stack(e));
                rv.setViewVisibility(R.id.w_chart, View.GONE);
                rv.setViewVisibility(R.id.w_scroll, View.GONE);
                rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
                rv.setTextViewText(R.id.w_msg, "Chart draw error\nTap SYNC to refresh");
                rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            }
            footer = boxes ? ChartData.footer(p, tf) : ChartData.FOOTER_BOXES_OFF;
        } else {
            rv.setViewVisibility(R.id.w_chart, View.GONE);
            rv.setViewVisibility(R.id.w_scroll, View.GONE);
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

        applyScale(context, rv, sc, wDp, type);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        // Chart tap: vibrate, then open the tracker page (the pair cards).
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 10, Dash.BASE_URL + "/tracker"));
        // Pink SYNC chip refreshes all APIs now.
        Intent ref = new Intent(context, ChartWidgetProvider.class);
        ref.setAction(ACTION_REFRESH);
        ref.setData(Uri.parse("btmmchart://refresh/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_sync, PendingIntent.getBroadcast(context, appWidgetId * 10 + 3, ref, flags));
        // v3.67: blue time frame chip: tap cycles H1 -> M15 -> H8 -> M1 for this widget (home screen and floating cards).
        // The span line stays a tap target on home-screen cards too.
        Intent tfi = new Intent(context, ChartWidgetProvider.class);
        tfi.setAction(ACTION_TF);
        tfi.setData(Uri.parse("btmmchart://tf/" + appWidgetId));
        PendingIntent tfiPi = PendingIntent.getBroadcast(context, appWidgetId * 10 + 4, tfi, flags);
        rv.setOnClickPendingIntent(R.id.w_tf, tfiPi);
        // v3.69: theme chip toggles the theme of ALL widgets (white / dark violet).
        Intent thi = new Intent(context, ChartWidgetProvider.class);
        thi.setAction(ACTION_THEME);
        thi.setData(Uri.parse("btmmchart://theme/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_theme, PendingIntent.getBroadcast(context, appWidgetId * 10 + 16, thi, flags));
        if (!overlayCard) rv.setOnClickPendingIntent(R.id.w_date, tfiPi);
        // Bottom panel (v3.17): blue type button (tap = next type) and the size stepper (Renko / Range / P&F only).
        rv.setTextViewText(R.id.w_type, ChartTypes.buttonText(type));
        boolean hasSize = ChartTypes.hasSize(type);
        int stepVis = hasSize ? View.VISIBLE : View.GONE;
        rv.setViewVisibility(R.id.w_minus, stepVis);
        rv.setViewVisibility(R.id.w_size, stepVis);
        rv.setViewVisibility(R.id.w_plus, stepVis);
        rv.setViewVisibility(R.id.w_unit, stepVis);
        // v3.64: black + / - zoom pill on the Candles card; the other chart types keep the pips stepper.
        rv.setViewVisibility(R.id.w_zoom, hasSize ? View.GONE : View.VISIBLE);
        // v3.78: MR chip (Market Reversal indicator) on the Candles card only, like the zoom pill.
        rv.setViewVisibility(R.id.w_mr, hasSize ? View.GONE : View.VISIBLE);
        rv.setTextViewText(R.id.w_size, String.valueOf(pips));
        Intent tyi = new Intent(context, ChartWidgetProvider.class);
        tyi.setAction(ACTION_TYPE);
        tyi.setData(Uri.parse("btmmchart://type/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_type, PendingIntent.getBroadcast(context, appWidgetId * 10 + 5, tyi, flags));
        // v3.64: zoom in (left +) and zoom out (right -).
        Intent zin = new Intent(context, ChartWidgetProvider.class);
        zin.setAction(ACTION_ZOOM);
        zin.setData(Uri.parse("btmmchart://zoom/" + appWidgetId + "/1"));
        rv.setOnClickPendingIntent(R.id.w_zoom_in, PendingIntent.getBroadcast(context, appWidgetId * 10 + 12, zin, flags));
        Intent zout = new Intent(context, ChartWidgetProvider.class);
        zout.setAction(ACTION_ZOOM);
        zout.setData(Uri.parse("btmmchart://zoom/" + appWidgetId + "/-1"));
        rv.setOnClickPendingIntent(R.id.w_zoom_out, PendingIntent.getBroadcast(context, appWidgetId * 10 + 13, zout, flags));
        // v3.65: black scroller halves on a home-screen card change the time frame: upper half = next, lower half = previous.
        Intent sup = new Intent(context, ChartWidgetProvider.class);
        sup.setAction(ACTION_TF);
        sup.setData(Uri.parse("btmmchart://tf/" + appWidgetId + "/1"));
        rv.setOnClickPendingIntent(R.id.w_scroll_up, PendingIntent.getBroadcast(context, appWidgetId * 10 + 14, sup, flags));
        Intent sdn = new Intent(context, ChartWidgetProvider.class);
        sdn.setAction(ACTION_TF);
        sdn.setData(Uri.parse("btmmchart://tf/" + appWidgetId + "/-1"));
        rv.setOnClickPendingIntent(R.id.w_scroll_down, PendingIntent.getBroadcast(context, appWidgetId * 10 + 15, sdn, flags));
        // Right end of the panel (v3.29, option 3): MP chip (Master Pattern, this widget) and BOX chip (range boxes: 1 tap = this card, 2 quick taps = all cards).
        int offChip = WidgetTheme.offChip(white);
        int offTxt = white ? WidgetTheme.INK : 0xFFFFFFFF;
        rv.setInt(R.id.w_mp, "setBackgroundResource", mp ? R.drawable.chip_accent_bg : offChip);
        rv.setTextColor(R.id.w_mp, mp ? 0xFFFFFFFF : offTxt);
        // v3.51: MP box-count chip right of MP: tap = 1 -> 2 -> ... -> 6 boxes -> 1 (the oldest boxes first), all Pair Chart cards.
        rv.setTextViewText(R.id.w_mpn, "MP " + mpBoxes);
        rv.setInt(R.id.w_mpn, "setBackgroundResource", mp ? R.drawable.chip_accent_bg : offChip);
        rv.setTextColor(R.id.w_mpn, mp ? 0xFFFFFFFF : offTxt);
        // v3.78: MR chip (Market Reversal indicator, global switch for all Pair Chart cards): blue = on, grey = off.
        rv.setInt(R.id.w_mr, "setBackgroundResource", mr ? R.drawable.chip_accent_bg : offChip);
        rv.setTextColor(R.id.w_mr, mr ? 0xFFFFFFFF : offTxt);
        rv.setInt(R.id.w_box, "setBackgroundResource", boxes ? R.drawable.chip_accent_bg : offChip);
        rv.setTextColor(R.id.w_box, boxes ? 0xFFFFFFFF : offTxt);
        Intent mpi = new Intent(context, ChartWidgetProvider.class);
        mpi.setAction(ACTION_MP);
        mpi.setData(Uri.parse("btmmchart://mp/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_mp, PendingIntent.getBroadcast(context, appWidgetId * 10 + 8, mpi, flags));
        Intent mni = new Intent(context, ChartWidgetProvider.class);
        mni.setAction(ACTION_MPN);
        mni.setData(Uri.parse("btmmchart://mpn/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_mpn, PendingIntent.getBroadcast(context, appWidgetId * 10 + 10, mni, flags));
        // v3.78: MR chip: global Market Reversal indicator on / off for all Pair Chart cards.
        Intent mri = new Intent(context, ChartWidgetProvider.class);
        mri.setAction(ACTION_MR);
        mri.setData(Uri.parse("btmmchart://mr/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_mr, PendingIntent.getBroadcast(context, appWidgetId * 10 + 17, mri, flags));
        Intent bxi = new Intent(context, ChartWidgetProvider.class);
        bxi.setAction(ACTION_BOX);
        bxi.setData(Uri.parse("btmmchart://box/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_box, PendingIntent.getBroadcast(context, appWidgetId * 10 + 9, bxi, flags));
        // MM chip (v3.58): violet link chip; tap = open the MM Cycle Guide in the app's private tabs folder (no toggle).
        rv.setOnClickPendingIntent(R.id.w_mm, OpenActivity.pending(context, appWidgetId * 10 + 11, MM_GUIDE_URL));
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
    /**
     * v3.79: scale factor (0.62 .. 1) for the bottom panel chips so the whole row fits inside the
     * panel at the phone's system font scale (e.g. 150 % font); 1 = no shrink needed. Both
     * measures are in pixels: the panel inner width and the row with the type chip, the zoom pill
     * (or the pips stepper) and the MP / MP n / MR / BOX / MM chips.
     */
    private static float panelFit(Context context, float sc, int wDp, int type) {
        try {
            android.util.DisplayMetrics dm = context.getResources().getDisplayMetrics();
            float den = dm.density;
            float sd = dm.scaledDensity; // density * system font scale
            float avail = (wDp - 24f * sc) * den; // card width minus widget_root 8, w_card 10 and w_panel 6 dp * sc
            android.graphics.Paint p = new android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG);
            p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            p.setTextSize(8.6f * Api.chipMul(context, "type") * sc * sd);
            float need = p.measureText(ChartTypes.buttonText(type)) + 2f * 7.0f * sc * den;
            if (!ChartTypes.hasSize(type)) {
                p.setTextSize(11.0f * sc * sd);
                float b1 = Math.max(18f * den, p.measureText("+") + 2f * 4.0f * sc * den);
                float b2 = Math.max(18f * den, p.measureText("\u2212") + 2f * 4.0f * sc * den);
                need += b1 + b2 + 2f * (1f + 2f) * den * sc; // zoom pill inner padding 1 dp each side + 2 dp gap
            } else {
                p.setTextSize(8.0f * sc * sd);
                float a1 = Math.max(16f * den, p.measureText("\u25c0") + 2f * 3.6f * sc * den);
                float a2 = Math.max(16f * den, p.measureText("\u25b6") + 2f * 3.6f * sc * den);
                p.setTextSize(9.4f * sc * sd);
                float s = Math.max(22f * den, p.measureText("25") + 2f * 2.0f * sc * den);
                p.setTypeface(android.graphics.Typeface.DEFAULT);
                p.setTextSize(8.0f * sc * sd);
                need += a1 + a2 + s + p.measureText("pips") + 3f * sc * den;
            }
            p.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            p.setTextSize(8.2f * sc * sd);
            String[] labels = {"MP", "MP 1", "MR", "BOX", "MM"};
            float[] ml = {2.6f, 2.0f, 2.0f, 2.0f, 2.0f};
            for (int i = 0; i < labels.length; i++) {
                need += ml[i] * den + p.measureText(labels[i]) + 2f * 5.2f * sc * den;
            }
            float fit = need > 0f ? avail / need : 1f;
            return fit >= 0.99f ? 1f : Math.max(0.62f, fit);
        } catch (Throwable t) {
            return 1f;
        }
    }

    private static void applyScale(Context context, RemoteViews rv, float sc, int wDp, int type) {
        float density = context.getResources().getDisplayMetrics().density;
        float fit = panelFit(context, sc, wDp, type); // v3.79: shrink the bottom panel chips when the row is wider than the card (large system font)
        float mulTf = Api.chipMul(context, "tf");
        float mulSt = Api.chipMul(context, "live");
        float mulSy = Api.chipMul(context, "sync");
        float mulTy = Api.chipMul(context, "type");
        rv.setTextViewTextSize(R.id.w_sync, TypedValue.COMPLEX_UNIT_SP, 7.6f * mulSy * sc);
        rv.setTextViewTextSize(R.id.w_title, TypedValue.COMPLEX_UNIT_SP, 11.5f * sc);
        // Time frame + span line (v3.62, replaces the blue chip); the TF chip-size slider still scales it.
        rv.setTextViewTextSize(R.id.w_tf, TypedValue.COMPLEX_UNIT_SP, 7.6f * mulTf * sc);
        int tfPx = Math.max(1, Math.round(4.6f * mulTf * sc * density));
        int tfPy = Math.max(1, Math.round(2.6f * mulTf * sc * density));
        rv.setViewPadding(R.id.w_tf, tfPx, tfPy, tfPx, tfPy);
        // v3.69 theme chip uses the same size and padding as the time frame chip.
        rv.setTextViewTextSize(R.id.w_theme, TypedValue.COMPLEX_UNIT_SP, 7.6f * mulTf * sc);
        rv.setViewPadding(R.id.w_theme, tfPx, tfPy, tfPx, tfPy);
        rv.setTextViewTextSize(R.id.w_date, TypedValue.COMPLEX_UNIT_SP, 7.4f * mulTf * sc);
        rv.setViewPadding(R.id.w_date, Math.max(1, Math.round(4f * sc * density)), 0, 0, 0);
        rv.setTextViewTextSize(R.id.w_state, TypedValue.COMPLEX_UNIT_SP, 7.6f * mulSt * sc);
        int stx = Math.max(1, Math.round(4.6f * sc * density));
        int sty = Math.max(1, Math.round(2.6f * sc * density));
        rv.setViewPadding(R.id.w_state, stx, sty, stx, sty);
        rv.setTextViewTextSize(R.id.w_footer, TypedValue.COMPLEX_UNIT_SP, 7.8f * sc);
        // Bottom panel (v3.17, Option A v3.27): type button, stepper buttons, size number and unit.
        // v3.79: the panel chips shrink together (fit) when the row is wider than the card at a large system font.
        rv.setTextViewTextSize(R.id.w_type, TypedValue.COMPLEX_UNIT_SP, 8.6f * mulTy * fit * sc);
        rv.setTextViewTextSize(R.id.w_minus, TypedValue.COMPLEX_UNIT_SP, 8.0f * fit * sc);
        rv.setTextViewTextSize(R.id.w_size, TypedValue.COMPLEX_UNIT_SP, 9.4f * fit * sc);
        rv.setTextViewTextSize(R.id.w_plus, TypedValue.COMPLEX_UNIT_SP, 8.0f * fit * sc);
        rv.setTextViewTextSize(R.id.w_unit, TypedValue.COMPLEX_UNIT_SP, 8.0f * fit * sc);
        int tyPx = Math.max(1, Math.round(7.0f * fit * sc * density));
        int tyPy = Math.max(1, Math.round(4.4f * fit * sc * density));
        rv.setViewPadding(R.id.w_type, tyPx, tyPy, tyPx, tyPy);
        // MP, BOX and MM chips (v3.29, v3.58): same chip text size as the time frame chip, smaller padding.
        rv.setTextViewTextSize(R.id.w_zoom_in, TypedValue.COMPLEX_UNIT_SP, 11.0f * fit * sc);
        rv.setTextViewTextSize(R.id.w_zoom_out, TypedValue.COMPLEX_UNIT_SP, 11.0f * fit * sc);
        int zpx = Math.max(1, Math.round(4.0f * fit * sc * density));
        int zpy = Math.max(1, Math.round(2.6f * fit * sc * density));
        rv.setViewPadding(R.id.w_zoom_in, zpx, zpy, zpx, zpy);
        rv.setViewPadding(R.id.w_zoom_out, zpx, zpy, zpx, zpy);
        int zmin = Math.max(8, Math.round(18f * fit * density));
        rv.setInt(R.id.w_zoom_in, "setMinWidth", zmin);
        rv.setInt(R.id.w_zoom_out, "setMinWidth", zmin);
        rv.setTextViewTextSize(R.id.w_mp, TypedValue.COMPLEX_UNIT_SP, 8.2f * fit * sc);
        rv.setTextViewTextSize(R.id.w_mpn, TypedValue.COMPLEX_UNIT_SP, 8.2f * fit * sc); // v3.51 MP box-count chip
        rv.setTextViewTextSize(R.id.w_mr, TypedValue.COMPLEX_UNIT_SP, 8.2f * fit * sc); // v3.78 MR Market Reversal chip
        rv.setTextViewTextSize(R.id.w_box, TypedValue.COMPLEX_UNIT_SP, 8.2f * fit * sc);
        rv.setTextViewTextSize(R.id.w_mm, TypedValue.COMPLEX_UNIT_SP, 8.2f * fit * sc); // v3.58 MM guide link chip
        int cpx = Math.max(2, Math.round(5.2f * fit * sc * density));
        int cpy = Math.max(1, Math.round(3.4f * sc * density));
        rv.setViewPadding(R.id.w_mp, cpx, cpy, cpx, cpy);
        rv.setViewPadding(R.id.w_box, cpx, cpy, cpx, cpy);
        rv.setViewPadding(R.id.w_mpn, cpx, cpy, cpx, cpy);
        rv.setViewPadding(R.id.w_mr, cpx, cpy, cpx, cpy);
        rv.setViewPadding(R.id.w_mm, cpx, cpy, cpx, cpy);
        int stPx = Math.max(1, Math.round(3.6f * fit * sc * density));
        int stPy = Math.max(1, Math.round(3.0f * fit * sc * density));
        rv.setViewPadding(R.id.w_minus, stPx, stPy, stPx, stPy);
        rv.setViewPadding(R.id.w_plus, stPx, stPy, stPx, stPy);
        int stMinW = Math.max(8, Math.round(16f * fit * density));
        rv.setInt(R.id.w_minus, "setMinWidth", stMinW);
        rv.setInt(R.id.w_plus, "setMinWidth", stMinW);
        rv.setInt(R.id.w_size, "setMinWidth", Math.max(10, Math.round(22f * fit * density)));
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
