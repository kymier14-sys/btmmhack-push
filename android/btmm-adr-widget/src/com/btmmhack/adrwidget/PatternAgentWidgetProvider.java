package com.btmmhack.adrwidget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Pattern Agent widget (v3.24): the card in the style of the ADR tracker
 * Market Maker table (dark table, gold header cells, blue SYMBOL cell,
 * coloured value cells, gaps between the cells) and no chart. One pair per
 * widget (same pair picker as the Pair Chart widget). Three time frame
 * buttons (M15, H1, H8; M15 is the default, the Asia range TYP setups)
 * select the time frame of this widget; the bright blue ANALYZE button scans
 * that pair and time frame right then and there (POST /api/pattern/analyze
 * {e8, tf}, loopback only) and the table shows the assessment: BIAS cell
 * (green LONG / red SHORT / grey NO SETUP), TF cell, PROB cell (blue, bright
 * blue from 70 %), RECORD cell and the NOTE cell with the setup, TP / SL and
 * time. The chart with the Asia box stays on the Pair Chart widget (M15 card).
 *
 * The card also shows the latest signal of the Pattern Agent bot for its pair
 * and time frame: the bot on the phone server scans the pairs of the Pattern
 * Agent widgets on the home screen once per closed candle of every time frame
 * that is on in the dashboard (/pattern); GET /api/pattern/signals is polled
 * with the other data every 30 s. A local ANALYZE reply wins when it is newer.
 * Tap the table to open the /pattern dashboard.
 *
 * A failed reply keeps the old result and shows an amber error line. A scan
 * in flight shows the scanning state on every Pattern widget of that pair and
 * time frame. The widget is read only: no orders. Not financial advice.
 */
public class PatternAgentWidgetProvider extends AppWidgetProvider {
    static final String ACTION_ANALYZE = "com.btmmhack.adrwidget.PATTERN_ANALYZE";
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.PATTERN_REFRESH";
    static final String ACTION_TF = "com.btmmhack.adrwidget.PATTERN_TF";

    private static final float BASE_W_DP = 270f;
    private static final float BASE_H_DP = 290f;
    /** Base and minimum text size of the NOTE cell (sp at scale 1). */
    private static final float NOTE_BASE_SP = 9.2f;
    private static final float NOTE_MIN_SP = 5.0f;

    /** The three time frame buttons and their names. */
    private static final int[] TF_VIEWS = {R.id.p_tf_m15, R.id.p_tf_h1, R.id.p_tf_h8};
    private static final String[] TF_NAMES = {PatternData.TF_M15, PatternData.TF_H1, PatternData.TF_H8};

    private static final int C_WHITE = 0xFFFFFFFF;
    private static final int C_SOFT = 0xFFDCE5F0;
    private static final int C_MUTED = 0xFFB4C2D4;
    private static final int C_ERR_TXT = 0xFFFFB4BF;

    /** Last rendered signature per widget id: skips updates when nothing changed. */
    private static final Map<Integer, String> LAST_SIG = new HashMap<Integer, String>();
    /** LIVE chip glow phase. */
    private static int pulse = 0;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        try {
            Diag.log(context, "pat.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
            AdrStatusService.ensureRunning(context);
            renderIds(context, appWidgetManager, appWidgetIds, null, true);
            // The pattern pair joins the monitored pairs of the phone server (like the chart widgets).
            ChartWidgetProvider.syncPairs(context);
        } catch (Throwable t) {
            Diag.log(context, "pat.onUpdate", Diag.stack(t));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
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
            e.remove(PatternData.K_PAIR + id);
            e.remove(PatternData.K_TF + id);
            e.remove(PatternData.K_RESULT + id);
            e.remove(PatternData.K_BUSY + id);
            e.remove(PatternData.K_ERR + id);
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
            // Time frame button tap: select M15, H1 or H8 on this widget (no scan).
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            String tf = tfFromIntent(intent);
            if (id >= 0 && tf != null) setTf(context, id, tf);
            return;
        }
        if (ACTION_ANALYZE.equals(action)) {
            // ANALYZE tap: one scan of this widget's pair + time frame on the phone server.
            Haptic.tick(context);
            int id = widgetIdOf(intent);
            if (id >= 0) startScan(context, id);
            return;
        }
        super.onReceive(context, intent);
    }

    /** Widget id from the button intent data (btmmpat://analyze/<id> or btmmpat://tf/<id>/<tf>); -1 when bad. */
    private static int widgetIdOf(Intent intent) {
        try {
            Uri u = intent.getData();
            List<String> segs = u != null ? u.getPathSegments() : null;
            if (segs == null || segs.isEmpty()) return -1;
            return Integer.parseInt(segs.get(0));
        } catch (Exception e) {
            return -1;
        }
    }

    /** Time frame from the time frame button data (btmmpat://tf/<id>/<TF>); null when bad. */
    private static String tfFromIntent(Intent intent) {
        try {
            Uri u = intent.getData();
            List<String> segs = u != null ? u.getPathSegments() : null;
            if (segs == null || segs.size() < 2) return null;
            String tf = segs.get(1).trim().toUpperCase(Locale.US);
            return PatternData.isTf(tf) ? tf : null;
        } catch (Exception e) {
            return null;
        }
    }

    static String pairOf(Context context, int appWidgetId) {
        String e8 = Api.prefs(context).getString(PatternData.K_PAIR + appWidgetId, null);
        return e8 != null && e8.length() > 0 ? e8 : null;
    }

    static void setPair(Context context, int appWidgetId, String e8) {
        // A new pair starts with no old result.
        Api.prefs(context).edit().putString(PatternData.K_PAIR + appWidgetId, e8)
                .remove(PatternData.K_RESULT + appWidgetId)
                .remove(PatternData.K_BUSY + appWidgetId)
                .remove(PatternData.K_ERR + appWidgetId).apply();
        LAST_SIG.remove(appWidgetId);
    }

    /** Time frame of one Pattern widget: M15 (default), H1 or H8. */
    static String tfOf(Context context, int appWidgetId) {
        String tf = Api.prefs(context).getString(PatternData.K_TF + appWidgetId, null);
        return PatternData.isTf(tf) ? tf : PatternData.TF_DEFAULT;
    }

    /** Save the selected time frame (M15, H1 or H8) on one widget and redraw it. */
    static void setTf(Context context, int appWidgetId, String tf) {
        if (!PatternData.isTf(tf)) return;
        if (tf.equals(tfOf(context, appWidgetId))) return;
        Api.prefs(context).edit().putString(PatternData.K_TF + appWidgetId, tf).apply();
        LAST_SIG.remove(appWidgetId);
        renderOne(context, appWidgetId);
    }

    /**
     * Start one scan for the pair + time frame of this widget. Every Pattern
     * widget of the same pair and time frame shows the scanning state; the
     * reply goes to all of them.
     */
    static void startScan(final Context context, final int appWidgetId) {
        final Context app = context.getApplicationContext();
        final String e8 = pairOf(app, appWidgetId);
        final String tf = tfOf(app, appWidgetId);
        if (e8 == null) {
            Api.prefs(app).edit().putString(PatternData.K_ERR + appWidgetId, "bad pair").apply();
            renderOne(app, appWidgetId);
            return;
        }
        final List<Integer> targets = new ArrayList<Integer>();
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(app);
            int[] ids = mgr != null ? mgr.getAppWidgetIds(new ComponentName(app, PatternAgentWidgetProvider.class)) : null;
            SharedPreferences p = Api.prefs(app);
            if (ids != null) {
                for (int w : ids) {
                    if (!e8.equals(pairOf(app, w))) continue;
                    if (!tf.equals(tfOf(app, w))) continue; // same pair AND same time frame
                    if (p.getBoolean(PatternData.K_BUSY + w, false)) continue; // a scan already runs for this pair + time frame
                    targets.add(w);
                }
            }
        } catch (Exception ignored) {
            targets.add(appWidgetId);
        }
        if (targets.isEmpty()) return;
        SharedPreferences.Editor ed = Api.prefs(app).edit();
        for (int w : targets) {
            ed.putBoolean(PatternData.K_BUSY + w, true).putLong(PatternData.K_BUSY_AT + w, System.currentTimeMillis() / 1000L).remove(PatternData.K_ERR + w);
            LAST_SIG.remove(w);
        }
        ed.apply();
        // Redraw now: the card shows the scanning state and the busy button at once.
        renderAll(app);

        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Api.PostResult pr = Api.postPatternAnalyze(app, e8, tf);
                    PatternData.Result res = pr.body != null ? PatternData.fromJson(pr.body, e8, tf) : null;
                    String json = res != null ? PatternData.toJson(res) : null;
                    String err = json == null ? (pr.err != null && pr.err.length() > 0 ? pr.err : "AI reply failed checks") : null;
                    SharedPreferences.Editor e = Api.prefs(app).edit();
                    for (int w : targets) {
                        if (json != null) {
                            e.putString(PatternData.K_RESULT + w, json).putBoolean(PatternData.K_BUSY + w, false).remove(PatternData.K_ERR + w);
                        } else {
                            // A failed reply keeps the old result and shows the error line.
                            e.putBoolean(PatternData.K_BUSY + w, false).putString(PatternData.K_ERR + w, err);
                        }
                        LAST_SIG.remove(w);
                    }
                    e.apply();
                    Diag.log(app, "pat.scan", e8 + " " + tf + (json != null ? " ok " + res.bias + " " + (res.prob != null ? res.prob + "%" : "no trade") : " FAIL " + err));
                    renderAll(app);
                } catch (Throwable t) {
                    Diag.log(app, "pat.scan", Diag.stack(t));
                    SharedPreferences.Editor e = Api.prefs(app).edit();
                    for (int w : targets) {
                        e.putBoolean(PatternData.K_BUSY + w, false).putString(PatternData.K_ERR + w, "AI call failed");
                        LAST_SIG.remove(w);
                    }
                    e.apply();
                    renderAll(app);
                }
            }
        }, "pattern-scan").start();
    }

    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, PatternAgentWidgetProvider.class));
            renderIds(context, mgr, ids, null, false);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    /** Immediate redraw of one widget (after the pair picker closes or a time frame button tap). */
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
        try {
            charts = Api.currentCharts(context);
        } catch (Throwable t) {
            Diag.log(context, "pat.data", Diag.stack(t));
            return;
        }
        boolean one = ids.length == 1;
        SharedPreferences prefs = Api.prefs(context);
        for (int id : ids) {
            try {
                String e8 = pairOf(context, id);
                String tf = tfOf(context, id);
                int[] sz = ChartWidgetProvider.sizeDp(context, mgr, id, one ? options : null);
                ChartData.Pair p = charts.pair(e8);
                PatternData.Result res = pickResult(context, id, e8, tf);
                boolean busy = prefs.getBoolean(PatternData.K_BUSY + id, false);
                String err = prefs.getString(PatternData.K_ERR + id, "");
                if (err == null) err = "";
                // Stuck ANALYZING fix (v3.25): a busy mark older than BUSY_MAX_SEC means the reply was lost.
                if (busy && PatternData.busyExpired(prefs.getLong(PatternData.K_BUSY_AT + id, 0L), System.currentTimeMillis() / 1000L)) {
                    busy = false;
                    err = "AI reply timed out";
                    prefs.edit().putBoolean(PatternData.K_BUSY + id, false).putString(PatternData.K_ERR + id, err).apply();
                }
                String sigJson = Api.savedPatternSignals(context);
                boolean botOff = !PatternData.botTfOn(sigJson, tf);
                String nextTxt = PatternData.nextScanLabel(sigJson, System.currentTimeMillis());
                String sig = signature(e8, tf, sz, charts, p, res, busy, err, botOff, nextTxt);
                if (!force && sig.equals(LAST_SIG.get(id))) continue;
                boolean glow = (pulse++ & 1) == 0;
                RemoteViews rv = buildViews(context, id, p, e8, tf, res, busy, err, charts, sz[0], sz[1], glow, sigJson);
                mgr.updateAppWidget(id, rv);
                LAST_SIG.put(id, sig);
                Diag.log(context, "pat.ok" + id, "e8=" + e8 + " " + tf + " " + sz[0] + "x" + sz[1] + " " + charts.state
                        + (busy ? " scan" : (err.length() > 0 ? " err" : (res != null ? " " + res.bias : " ready"))));
            } catch (Throwable t) {
                // Never crash from a widget refresh.
                Diag.log(context, "pat.id" + id, Diag.stack(t));
            }
        }
    }

    /**
     * Result shown on one widget: the latest bot signal of its pair + time
     * frame (GET /api/pattern/signals, saved by the 30 s service poll), or the
     * local reply of an ANALYZE tap when it is newer.
     */
    private static PatternData.Result pickResult(Context context, int appWidgetId, String e8, String tf) {
        if (e8 == null) return null;
        PatternData.Result polled = PatternData.fromSignals(Api.savedPatternSignals(context), e8, tf);
        PatternData.Result local = PatternData.load(context, appWidgetId);
        if (local != null && !(e8.equals(local.e8) && tf.equals(local.tf))) local = null;
        if (local != null && (polled == null || local.at >= polled.at)) return local;
        return polled;
    }

    private static String signature(String e8, String tf, int[] sz, ChartData.Charts ch, ChartData.Pair p,
                                    PatternData.Result res, boolean busy, String err, boolean botOff, String nextTxt) {
        StringBuilder b = new StringBuilder();
        b.append(e8).append('|').append(tf).append('|').append(sz[0]).append('x').append(sz[1]).append('|').append(ch.builtAt).append('|').append(ch.state);
        b.append('|').append(PatternData.sig(res)).append('|').append(busy ? "1" : "0").append('|').append(err);
        b.append('|').append(botOff ? "off" : "on").append('|').append(nextTxt);
        if (p != null) b.append('|').append(p.prec).append(':').append(p.name).append(':').append(p.m15.isEmpty() ? 0 : p.m15.size());
        return b.toString();
    }

    private static RemoteViews buildViews(Context context, int appWidgetId, ChartData.Pair p, String e8, String tf,
                                          PatternData.Result res, boolean busy, String err, ChartData.Charts charts,
                                          int wDp, int hDp, boolean glow, String sigJson) {
        boolean botOff = !PatternData.botTfOn(sigJson, tf);
        if (ChartWidgetProvider.isMini(wDp, hDp)) return buildMiniViews(context, appWidgetId, p, e8, tf, res, busy, err, wDp, hDp, botOff);
        String nextTxt = PatternData.nextScanLabel(sigJson, System.currentTimeMillis());
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_pattern);
        float sc = ChartWidgetProvider.scaleFor(wDp, hDp);
        String symName = p != null ? p.display : (e8 != null ? ChartData.displayName(e8) : "PAIR");

        rv.setTextViewText(R.id.p_title, "PATTERN AGENT");
        rv.setTextViewText(R.id.p_state, charts.live ? "LIVE" : charts.state);
        setStateChip(rv, R.id.p_state, charts, glow);
        rv.setTextViewText(R.id.p_hint, PatternData.HINT + (nextTxt.length() > 0 ? " \u00b7 " + nextTxt : ""));

        // Data cells: SYMBOL (blue), TF (blue; grey "H1 off" when the bot does not scan this time frame).
        rv.setTextViewText(R.id.p_sym, symName);
        rv.setTextViewText(R.id.p_tf, botOff ? tf + " off" : tf);
        rv.setInt(R.id.p_tf, "setBackgroundResource", botOff ? R.drawable.pattern_cell_grey : R.drawable.pattern_cell_sym);
        rv.setTextColor(R.id.p_tf, botOff ? C_SOFT : C_WHITE);

        // Time frame buttons: the selected one is blue (SYMBOL cell), the others grey cells.
        for (int i = 0; i < TF_VIEWS.length; i++) {
            boolean on = TF_NAMES[i].equals(tf);
            rv.setTextViewText(TF_VIEWS[i], TF_NAMES[i]);
            rv.setInt(TF_VIEWS[i], "setBackgroundResource", on ? R.drawable.pattern_cell_sym : R.drawable.pattern_cell_grey);
            rv.setTextColor(TF_VIEWS[i], on ? C_WHITE : C_SOFT);
        }

        // Cells: BIAS (green LONG / red SHORT / grey NO SETUP / bright blue READING),
        // PROB (blue, bright blue from 70 %), RECORD (grey) and the NOTE cell.
        int tfInt = PatternData.chartTf(tf);
        String footer = p != null ? ChartData.footer(p, tfInt) : tf + " \u00b7 waiting for chart data";
        if (footer == null) footer = "";
        boolean sig = res != null && res.isSignal();
        boolean none = res != null && PatternData.NONE.equals(res.bias);
        int biasBg = R.drawable.pattern_cell_grey;
        int biasTxt = C_SOFT;
        String biasText = "NO SCAN";
        String probText = "-";
        int probBg = R.drawable.pattern_cell_grey;
        int probTxt = C_MUTED;
        String recText = "-";
        int recTxt = C_MUTED;
        String note;
        if (busy) {
            biasBg = R.drawable.pattern_cell_hot;
            biasTxt = C_WHITE;
            biasText = "\u2726 READING";
            note = "agent is reading the chart \u00b7 1\u20133 s, or up to 3 min on the local backup";
        } else if (err != null && err.length() > 0 && res == null) {
            biasTxt = C_ERR_TXT;
            biasText = "ERROR";
            note = PatternData.errorLine(err) + " \u00b7 tap ANALYZE to try again";
        } else {
            if (sig) {
                boolean isL = PatternData.LONG.equals(res.bias);
                biasBg = isL ? R.drawable.pattern_cell_green : R.drawable.pattern_cell_red;
                biasTxt = C_WHITE;
                biasText = isL ? "\u25b2 LONG" : "\u25bc SHORT";
                int prob = res.prob != null ? Math.max(0, Math.min(100, res.prob.intValue())) : 0;
                probText = prob + "%";
                probBg = prob >= 70 ? R.drawable.pattern_cell_hot : R.drawable.pattern_cell_blue;
                probTxt = C_WHITE;
                boolean hasRec = res.record != null && res.record.length() > 0;
                recText = hasRec ? res.record : "-";
                recTxt = hasRec ? C_WHITE : C_MUTED;
                note = res.note != null && res.note.length() > 0 ? res.note : footer;
            } else if (none) {
                biasText = "NO SETUP";
                note = res.note != null && res.note.length() > 0 ? res.note : footer;
            } else {
                note = botOff ? "bot off for " + tf + " \u00b7 tap ANALYZE to scan now" : "tap ANALYZE: the agent reads " + symName + " " + tf + " now";
            }
            // A failed reply keeps the old result and puts the error line first.
            if (err != null && err.length() > 0) {
                note = PatternData.errorLine(err) + (note.length() > 0 ? " \u00b7 " + note : "");
            }
        }
        rv.setTextViewText(R.id.p_bias, biasText);
        rv.setInt(R.id.p_bias, "setBackgroundResource", biasBg);
        rv.setTextColor(R.id.p_bias, biasTxt);
        rv.setTextViewText(R.id.p_prob, probText);
        rv.setInt(R.id.p_prob, "setBackgroundResource", probBg);
        rv.setTextColor(R.id.p_prob, probTxt);
        rv.setTextViewText(R.id.p_record, recText);
        rv.setInt(R.id.p_record, "setBackgroundResource", R.drawable.pattern_cell_grey);
        rv.setTextColor(R.id.p_record, recTxt);
        rv.setTextViewText(R.id.p_note, note);

        rv.setTextViewText(R.id.p_analyze, busy ? "\u2726 ANALYZING\u2026" : "\u2726 ANALYZE " + tf);
        rv.setInt(R.id.p_analyze, "setBackgroundResource", busy ? R.drawable.pattern_cell_grey : R.drawable.pattern_cell_hot);
        rv.setTextColor(R.id.p_analyze, busy ? C_SOFT : C_WHITE);

        applyScale(context, rv, sc);

        // NOTE cell: fit up to 2 lines into the cell width (big text, no cut).
        float innerW = Math.max(40f, wDp - 44f * sc);
        float baseSp = NOTE_BASE_SP * sc;
        float est = (float) Math.ceil(note.length() * baseSp * 0.53f / innerW);
        float lines = Math.max(1f, Math.min(2f, est));
        float fitSp = innerW / Math.max(1f, (note.length() / lines) * 0.53f);
        rv.setTextViewTextSize(R.id.p_note, TypedValue.COMPLEX_UNIT_SP, Math.max(NOTE_MIN_SP * sc, Math.min(baseSp, fitSp)));

        // ANALYZE button: broadcast to this provider (no service start delay).
        Intent an = new Intent(context, PatternAgentWidgetProvider.class).setAction(ACTION_ANALYZE)
                .setData(Uri.parse("btmmpat://analyze/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.p_analyze, PendingIntent.getBroadcast(context, appWidgetId * 10 + 1, an,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        // SYNC chip: refresh all widgets (GET /api/charts, tracker, ...).
        Intent rf = new Intent(context, PatternAgentWidgetProvider.class).setAction(ACTION_REFRESH)
                .setData(Uri.parse("btmmpat://refresh/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.p_sync, PendingIntent.getBroadcast(context, appWidgetId * 10 + 2, rf,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        // Time frame buttons: select M15, H1 or H8 on this widget (no scan).
        for (int i = 0; i < TF_VIEWS.length; i++) {
            Intent ti = new Intent(context, PatternAgentWidgetProvider.class).setAction(ACTION_TF)
                    .setData(Uri.parse("btmmpat://tf/" + appWidgetId + "/" + TF_NAMES[i]));
            rv.setOnClickPendingIntent(TF_VIEWS[i], PendingIntent.getBroadcast(context, appWidgetId * 10 + 4 + i, ti,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        // Result panel tap: open the Pattern Agent bot dashboard.
        rv.setOnClickPendingIntent(R.id.p_result, OpenActivity.pending(context, appWidgetId * 10 + 7, Dash.BASE_URL + "/pattern"));
        return rv;
    }

    /**
     * Mini card (v3.25), used when the widget is smaller than 2x2 (isMini):
     * compact table SYMBOL | BIAS, NOTE, M15 | H1 | H8 + bright blue ANALYZE.
     * Own scale (msc) so the text stays readable at a small size.
     */
    private static RemoteViews buildMiniViews(Context context, int appWidgetId, ChartData.Pair p, String e8, String tf,
                                              PatternData.Result res, boolean busy, String err, int wDp, int hDp, boolean botOff) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_pattern_mini);
        float density = context.getResources().getDisplayMetrics().density;
        float msc = Math.max(0.75f, Math.min(1.25f, Math.min(wDp / 110f, hDp / 112f)));
        String symName = p != null ? p.display : (e8 != null ? ChartData.displayName(e8) : "PAIR");
        int biasBg = R.drawable.pattern_cell_grey;
        int biasTxt = C_SOFT;
        String biasText = "NO SCAN";
        String note;
        boolean sig = res != null && res.isSignal();
        boolean none = res != null && PatternData.NONE.equals(res.bias);
        if (busy) {
            biasBg = R.drawable.pattern_cell_hot;
            biasTxt = C_WHITE;
            biasText = "\u2726 READING";
            note = "agent is reading the chart \u2026";
        } else if (err != null && err.length() > 0 && res == null) {
            biasTxt = C_ERR_TXT;
            biasText = "ERROR";
            note = PatternData.errorLine(err) + " \u00b7 tap ANALYZE";
        } else {
            if (sig) {
                boolean isL = PatternData.LONG.equals(res.bias);
                biasBg = isL ? R.drawable.pattern_cell_green : R.drawable.pattern_cell_red;
                biasTxt = C_WHITE;
                biasText = isL ? "\u25b2 LONG" : "\u25bc SHORT";
                note = res.note != null && res.note.length() > 0 ? res.note : "";
            } else if (none) {
                biasText = "NO SETUP";
                note = res.note != null && res.note.length() > 0 ? res.note : "";
            } else if (botOff) {
                note = "bot off for " + tf + " \u00b7 tap ANALYZE";
            } else {
                note = "tap ANALYZE to scan " + symName + " " + tf + " now";
            }
            if (err != null && err.length() > 0) {
                note = PatternData.errorLine(err) + (note.length() > 0 ? " \u00b7 " + note : "");
            }
        }
        rv.setTextViewText(R.id.p_sym, symName);
        rv.setTextViewText(R.id.p_bias, biasText);
        rv.setInt(R.id.p_bias, "setBackgroundResource", biasBg);
        rv.setTextColor(R.id.p_bias, biasTxt);
        rv.setTextViewText(R.id.p_note, note);
        for (int i = 0; i < TF_VIEWS.length; i++) {
            boolean on = TF_NAMES[i].equals(tf);
            rv.setTextViewText(TF_VIEWS[i], TF_NAMES[i]);
            rv.setInt(TF_VIEWS[i], "setBackgroundResource", on ? R.drawable.pattern_cell_sym : R.drawable.pattern_cell_grey);
            rv.setTextColor(TF_VIEWS[i], on ? C_WHITE : C_SOFT);
        }
        rv.setTextViewText(R.id.p_analyze, busy ? "\u2726 ANALYZING\u2026" : "\u2726 ANALYZE " + tf);
        rv.setInt(R.id.p_analyze, "setBackgroundResource", busy ? R.drawable.pattern_cell_grey : R.drawable.pattern_cell_hot);
        rv.setTextColor(R.id.p_analyze, busy ? C_SOFT : C_WHITE);

        rv.setTextViewTextSize(R.id.p_sym, TypedValue.COMPLEX_UNIT_SP, 8.6f * msc);
        rv.setTextViewTextSize(R.id.p_bias, TypedValue.COMPLEX_UNIT_SP, 8.2f * msc);
        rv.setTextViewTextSize(R.id.p_note, TypedValue.COMPLEX_UNIT_SP, 6.6f * msc);
        for (int v : TF_VIEWS) rv.setTextViewTextSize(v, TypedValue.COMPLEX_UNIT_SP, 7.4f * msc);
        rv.setTextViewTextSize(R.id.p_analyze, TypedValue.COMPLEX_UNIT_SP, 7.4f * msc);
        int pad = Math.max(1, Math.round(2f * msc * density));
        int cx = Math.max(1, Math.round(2.5f * msc * density));
        int cy = Math.max(1, Math.round(2f * msc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        rv.setViewPadding(R.id.p_sym, cx, cy, cx, cy);
        rv.setViewPadding(R.id.p_bias, cx, cy, cx, cy);
        rv.setViewPadding(R.id.p_note, cx, cy, cx, cy);
        for (int v : TF_VIEWS) rv.setViewPadding(v, Math.max(1, cx / 2), cy, Math.max(1, cx / 2), cy);
        rv.setViewPadding(R.id.p_analyze, cx, cy, cx, cy);

        // ANALYZE, time frame buttons and table tap (same actions as the full card).
        Intent an = new Intent(context, PatternAgentWidgetProvider.class).setAction(ACTION_ANALYZE)
                .setData(Uri.parse("btmmpat://analyze/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.p_analyze, PendingIntent.getBroadcast(context, appWidgetId * 10 + 1, an,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        for (int i = 0; i < TF_VIEWS.length; i++) {
            Intent ti = new Intent(context, PatternAgentWidgetProvider.class).setAction(ACTION_TF)
                    .setData(Uri.parse("btmmpat://tf/" + appWidgetId + "/" + TF_NAMES[i]));
            rv.setOnClickPendingIntent(TF_VIEWS[i], PendingIntent.getBroadcast(context, appWidgetId * 10 + 4 + i, ti,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        }
        rv.setOnClickPendingIntent(R.id.p_result, OpenActivity.pending(context, appWidgetId * 10 + 7, Dash.BASE_URL + "/pattern"));
        return rv;
    }

    /** State cell (LIVE / STALE / NO DATA / ERROR): green cell with the breathing LIVE light when charts are live. */
    private static void setStateChip(RemoteViews rv, int viewId, ChartData.Charts charts, boolean glow) {
        if (charts.live) {
            rv.setInt(viewId, "setBackgroundResource", glow ? R.drawable.pattern_cell_green : R.drawable.pattern_cell_green_dim);
            rv.setTextColor(viewId, C_WHITE);
        } else if ("ERROR".equals(charts.state)) {
            rv.setInt(viewId, "setBackgroundResource", R.drawable.pattern_cell_red);
            rv.setTextColor(viewId, C_WHITE);
        } else {
            rv.setInt(viewId, "setBackgroundResource", R.drawable.pattern_cell_grey);
            rv.setTextColor(viewId, "STALE".equals(charts.state) ? C_SOFT : C_MUTED);
        }
    }

    /** Text sizes and padding for the current widget scale (same card at half size and up). */
    private static void applyScale(Context context, RemoteViews rv, float sc) {
        float density = context.getResources().getDisplayMetrics().density;
        rv.setTextViewTextSize(R.id.p_title, TypedValue.COMPLEX_UNIT_SP, 12f * sc);
        rv.setTextViewTextSize(R.id.p_state, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc);
        rv.setTextViewTextSize(R.id.p_sync, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc);
        int[] heads = {R.id.p_h_sym, R.id.p_h_tf, R.id.p_h_bias, R.id.p_h_prob, R.id.p_h_record, R.id.p_h_note};
        for (int v : heads) rv.setTextViewTextSize(v, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc);
        rv.setTextViewTextSize(R.id.p_sym, TypedValue.COMPLEX_UNIT_SP, 11.5f * sc);
        rv.setTextViewTextSize(R.id.p_tf, TypedValue.COMPLEX_UNIT_SP, 11.5f * sc);
        rv.setTextViewTextSize(R.id.p_bias, TypedValue.COMPLEX_UNIT_SP, 11f * sc);
        rv.setTextViewTextSize(R.id.p_prob, TypedValue.COMPLEX_UNIT_SP, 13.5f * sc);
        rv.setTextViewTextSize(R.id.p_record, TypedValue.COMPLEX_UNIT_SP, 11f * sc);
        rv.setTextViewTextSize(R.id.p_note, TypedValue.COMPLEX_UNIT_SP, NOTE_BASE_SP * sc);
        // v3.27 Option A: bigger time frame cells (wider, M15 fits again) and ANALYZE button;
        // the web page sliders (GET /api/chip-settings) scale the cell text (patTf) and ANALYZE (patAn).
        float mulPatTf = Api.chipMul(context, "patTf");
        float mulPatAn = Api.chipMul(context, "patAn");
        for (int v : TF_VIEWS) rv.setTextViewTextSize(v, TypedValue.COMPLEX_UNIT_SP, 11.5f * mulPatTf * sc);
        rv.setTextViewTextSize(R.id.p_analyze, TypedValue.COMPLEX_UNIT_SP, 12f * mulPatAn * sc);
        rv.setTextViewTextSize(R.id.p_hint, TypedValue.COMPLEX_UNIT_SP, 7f * sc);
        // Cell paddings: grey value cells, blue SYMBOL cell, gold NOTE label, note cell.
        int cx = Math.max(1, Math.round(3f * sc * density));
        int cy = Math.max(1, Math.round(3f * sc * density));
        rv.setViewPadding(R.id.p_tf, cx, cy, cx, cy);
        rv.setViewPadding(R.id.p_bias, cx, cy, cx, cy);
        rv.setViewPadding(R.id.p_prob, cx, cy, cx, cy);
        rv.setViewPadding(R.id.p_record, cx, cy, cx, cy);
        rv.setViewPadding(R.id.p_sym, Math.max(1, Math.round(4f * sc * density)), cy, cx, cy);
        int hx = Math.max(1, Math.round(4f * sc * density));
        int hy = Math.max(1, Math.round(2.4f * sc * density));
        rv.setViewPadding(R.id.p_h_note, hx, hy, hx, hy);
        rv.setViewPadding(R.id.p_note, hx, hy, hx, hy);
        // Buttons: time frame cells and the bright blue ANALYZE cell (Option A: taller, TF pad x 1.9dp, ANALYZE pad x 5.2dp).
        int bx = Math.max(1, Math.round(5.2f * sc * density));
        int tfx = Math.max(1, Math.round(1.9f * sc * density));
        int by = Math.max(1, Math.round(6.2f * sc * density));
        for (int v : TF_VIEWS) rv.setViewPadding(v, tfx, by, tfx, by);
        rv.setViewPadding(R.id.p_analyze, bx, by, bx, by);
        // Strip: LIVE and SYNC cells, logo strip padding.
        int sp = Math.max(2, Math.round(3f * sc * density));
        rv.setViewPadding(R.id.p_strip, sp, Math.max(1, sp / 3), sp, sp);
        int sy = Math.max(1, Math.round(2.6f * sc * density));
        rv.setViewPadding(R.id.p_state, bx, sy, bx, sy);
        rv.setViewPadding(R.id.p_sync, bx, sy, bx, sy);
        int pad = Math.max(2, Math.round(3f * sc * density));
        rv.setViewPadding(R.id.widget_root, pad, pad, pad, pad);
        int cpad = Math.max(1, Math.round(1f * sc * density));
        rv.setViewPadding(R.id.p_card, cpad, cpad, cpad, cpad);
    }
}
