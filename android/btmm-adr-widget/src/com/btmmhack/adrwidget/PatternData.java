package com.btmmhack.adrwidget;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Pattern Agent model (v3.24): the saved scan result of one widget, the JSON
 * save / load and the short texts of the card. Pure Java (org.json only) so
 * the desktop JVM test can check it.
 *
 * The Pattern Agent bot on the phone server scans the pairs of the Pattern
 * Agent widgets once per closed candle of each enabled time frame (M15, H1,
 * H8) and keeps the latest result per pair + time frame (GET
 * /api/pattern/signals). The widget is a table card in the ADR tracker Market
 * Maker table style (v3.24), no chart: three time frame buttons (M15 default,
 * H1, H8) select the time frame of that card and
 * show the latest result of that pair and time frame; a tap on ANALYZE sends
 * POST /api/pattern/analyze {e8, tf} for one pair + time frame right then.
 * The reply: bias (LONG / SHORT / NONE), setup name, blended probability
 * (50..95), TP / SL / entry prices with pips, a 5-candle forecast of that
 * time frame, a record label ("6/9") and a one-line note. Not financial
 * advice.
 */
final class PatternData {
    static final String K_PAIR = "pat_pair_";
    static final String K_RESULT = "pat_result_";
    static final String K_BUSY = "pat_busy_";
    static final String K_BUSY_AT = "pat_busy_at_";
    static final String K_ERR = "pat_err_";
    static final String K_TF = "pat_tf_";

    /** Time frame of the Pattern Agent widget chip: M15 (default), H1, H8. */
    static final String TF_M15 = "M15";
    static final String TF_H1 = "H1";
    static final String TF_H8 = "H8";
    static final String TF_DEFAULT = TF_M15;

    static final String LONG = "LONG";
    static final String SHORT = "SHORT";
    static final String NONE = "NONE";

    /** H1 candles behind the scan (72 = 3 days) and forecast candles after them. */
    static final int N_CANDLES = 72;
    static final int N_FORECAST = 5;

    /** Saved result of one scan (one widget). */
    static final class Result {
        String e8 = "";
        String tf = TF_H1; // old saved results (before v3.22) were H1 scans
        String bias = NONE;
        String setup = "";
        String note = "";
        String record = "";
        String et = "";
        int prec = 5;
        double pip = 0.0001;
        long at = 0;        // server scan time (epoch seconds, UTC)
        long savedMs = 0;   // phone clock at save
        double live = 0;    // live price at the scan
        double tp = 0, sl = 0, from = 0;
        double tpPips = 0, slPips = 0;
        Integer prob = null;   // blended probability on the card (50..95)
        Integer probAi = null; // model probability
        long ms = 0;           // scan time in ms
        final List<ChartData.Candle> candles = new ArrayList<ChartData.Candle>();  // scan snapshot, t = epoch s
        final List<ChartData.Candle> forecast = new ArrayList<ChartData.Candle>(); // 5 ghost candles, t = 0

        /** True for a LONG / SHORT result with levels. */
        boolean directional() {
            return (LONG.equals(bias) || SHORT.equals(bias)) && tp > 0 && sl > 0 && live > 0;
        }

        /** True when the card shows a bias, a probability and the 5 forecast candles. */
        boolean isSignal() {
            return directional() && prob != null;
        }

        boolean hasForecast() {
            return isSignal() && forecast.size() == N_FORECAST;
        }
    }

    /**
     * Parse the reply of POST /api/pattern/analyze. Returns null for a bad or
     * not-ok reply, a reply of another pair, or a directional reply without
     * usable levels and probability.
     */
    static Result fromJson(String body, String e8Wanted) {
        return fromJson(body, e8Wanted, null);
    }

    /**
     * Same as fromJson(body, e8Wanted) with a time frame guard: a reply of
     * another time frame is rejected (tfWanted null = any; old replies without
     * tf count as H1).
     */
    static Result fromJson(String body, String e8Wanted, String tfWanted) {
        if (body == null) return null;
        try {
            JSONObject o = new JSONObject(body);
            if (!o.optBoolean("ok", false)) return null;
            String e8 = o.optString("e8", "");
            if (e8Wanted != null && e8Wanted.length() > 0 && !e8Wanted.equals(e8)) return null;
            String tfRaw = o.optString("tf", TF_H1);
            String tf = isTf(tfRaw) ? tfRaw : TF_H1;
            if (tfWanted != null && tfWanted.length() > 0 && !tfWanted.equals(tf)) return null;
            Result r = new Result();
            r.e8 = e8;
            r.tf = tf;
            String bias = o.optString("bias", NONE).toUpperCase(Locale.US);
            r.bias = LONG.equals(bias) || SHORT.equals(bias) ? bias : NONE;
            r.setup = o.optString("setup", "");
            r.note = o.optString("note", "");
            r.record = o.optString("record", "");
            r.et = o.optString("et", "");
            r.prec = Math.max(0, Math.min(8, o.optInt("prec", 5)));
            double pip = num(o, "pip");
            r.pip = pip > 0 ? pip : 0.0001;
            r.at = o.optLong("at", 0);
            r.live = num(o, "live");
            r.tp = num(o, "tp");
            r.sl = num(o, "sl");
            r.from = num(o, "from");
            r.tpPips = num(o, "tpPips");
            r.slPips = num(o, "slPips");
            Object p = o.opt("prob");
            r.prob = p instanceof Number ? Integer.valueOf(((Number) p).intValue()) : null;
            Object pa = o.opt("probAi");
            r.probAi = pa instanceof Number ? Integer.valueOf(((Number) pa).intValue()) : null;
            r.ms = o.optLong("ms", 0);
            r.savedMs = System.currentTimeMillis();
            parseCandles(o.optJSONArray("candles"), r.candles, true);
            parseCandles(o.optJSONArray("forecast"), r.forecast, false);
            if (NONE.equals(r.bias)) {
                r.prob = null;
                return r;
            }
            // A directional reply must carry its levels, the probability and the right side order.
            if (!r.directional() || r.prob == null) return null;
            if (LONG.equals(r.bias) ? !(r.sl < r.tp) : !(r.tp < r.sl)) return null;
            return r;
        } catch (Exception e) {
            return null;
        }
    }

    /** True for the three time frame keys of the Pattern Agent. */
    static boolean isTf(String s) {
        return TF_M15.equals(s) || TF_H1.equals(s) || TF_H8.equals(s);
    }

    /** Chip cycle: M15 -> H1 -> H8 -> M15. */
    static String nextTf(String tf) {
        if (TF_M15.equals(tf)) return TF_H1;
        if (TF_H1.equals(tf)) return TF_H8;
        return TF_M15;
    }

    /** ChartData time frame constant (TF_M15 / TF_H1 / TF_H8) of a time frame key. */
    static int chartTf(String tf) {
        if (TF_M15.equals(tf)) return ChartData.TF_M15;
        if (TF_H8.equals(tf)) return ChartData.TF_H8;
        return ChartData.TF_H1;
    }

    /**
     * Latest bot result of one pair + time frame from the saved
     * /api/pattern/signals payload: last["E8|TF"]. Null when there is none.
     */
    static Result fromSignals(String json, String e8, String tf) {
        if (json == null || e8 == null || e8.length() == 0 || tf == null || tf.length() == 0) return null;
        try {
            JSONObject o = new JSONObject(json);
            JSONObject last = o.optJSONObject("last");
            if (last == null) return null;
            JSONObject r = last.optJSONObject(e8 + "|" + tf);
            if (r == null) return null;
            return fromJson(r.toString(), e8, tf);
        } catch (Exception e) {
            return null;
        }
    }

    private static double num(JSONObject o, String k) {
        Object v = o.opt(k);
        if (v instanceof Number) {
            double d = ((Number) v).doubleValue();
            return Double.isFinite(d) ? d : 0;
        }
        return 0;
    }

    private static void parseCandles(JSONArray a, List<ChartData.Candle> out, boolean withT) {
        if (a == null) return;
        int max = withT ? N_CANDLES : N_FORECAST;
        int need = withT ? 5 : 4;
        for (int i = 0; i < a.length() && out.size() < max; i++) {
            JSONArray row = a.optJSONArray(i);
            if (row == null || row.length() < need) continue;
            int k = withT ? 1 : 0;
            ChartData.Candle c = new ChartData.Candle();
            c.t = withT ? row.optLong(0, 0) : 0;
            c.o = row.optDouble(k, Double.NaN);
            c.h = row.optDouble(k + 1, Double.NaN);
            c.l = row.optDouble(k + 2, Double.NaN);
            c.c = row.optDouble(k + 3, Double.NaN);
            if (Double.isNaN(c.o) || Double.isNaN(c.h) || Double.isNaN(c.l) || Double.isNaN(c.c)) continue;
            out.add(c);
        }
    }

    /** Compact JSON of a result (saved in the widget prefs). */
    static String toJson(Result r) {
        if (r == null) return null;
        try {
            JSONObject o = new JSONObject();
            o.put("ok", true);
            o.put("e8", r.e8);
            o.put("tf", r.tf);
            o.put("bias", r.bias);
            o.put("setup", r.setup);
            o.put("note", r.note);
            o.put("record", r.record);
            o.put("et", r.et);
            o.put("prec", r.prec);
            o.put("pip", r.pip);
            o.put("at", r.at);
            o.put("live", r.live);
            o.put("tp", r.tp);
            o.put("sl", r.sl);
            o.put("from", r.from);
            o.put("tpPips", r.tpPips);
            o.put("slPips", r.slPips);
            o.put("prob", r.prob != null ? r.prob.intValue() : JSONObject.NULL);
            o.put("probAi", r.probAi != null ? r.probAi.intValue() : JSONObject.NULL);
            o.put("ms", r.ms);
            JSONArray cs = new JSONArray();
            for (ChartData.Candle c : r.candles) {
                cs.put(new JSONArray().put(c.t).put(c.o).put(c.h).put(c.l).put(c.c));
            }
            o.put("candles", cs);
            JSONArray fs = new JSONArray();
            for (ChartData.Candle c : r.forecast) {
                fs.put(new JSONArray().put(c.o).put(c.h).put(c.l).put(c.c));
            }
            o.put("forecast", fs);
            return o.toString();
        } catch (Exception e) {
            return null;
        }
    }

    static Result load(Context c, int appWidgetId) {
        String s = Api.prefs(c).getString(K_RESULT + appWidgetId, null);
        return s != null ? fromJson(s, null) : null;
    }

    static void save(Context c, int appWidgetId, Result r) {
        String s = toJson(r);
        if (s != null) Api.prefs(c).edit().putString(K_RESULT + appWidgetId, s).apply();
    }

    /** Price with the pair precision (no thousands separator), e.g. 1.27675 or 206.741. */
    static String px(double v, int prec) {
        return ChartData.px(v, prec);
    }

    /** Small grey label above the probability bar: "probability" or "probability · record 6/9". */
    static String probLabel(String record) {
        return record != null && record.length() > 0 ? "probability \u00b7 record " + record : "probability";
    }

    /** Filled segments (0..10) of the 10-segment probability bar; 72 -> 7. */
    static int probSegments(int prob) {
        int n = (int) Math.round(prob / 10.0);
        return Math.max(0, Math.min(10, n));
    }

    /** Signed pips text with one decimal, e.g. "+45.5" or "\u221225.5". */
    static String pipsSigned(double pips) {
        double v = Math.abs(pips) < 0.05 ? 0 : pips;
        double r = Math.round(v * 10.0) / 10.0;
        String s = String.format(Locale.US, "%.1f", Math.abs(r));
        return (r < 0 ? "\u2212" : "+") + s;
    }

    /** Label of the ANALYZE button: ready -> chart -> again; while busy ANALYZING…. */
    static String buttonText(Result r, boolean busy) {
        if (busy) return "\u2726 ANALYZING\u2026";
        return r != null ? "\u2726 ANALYZE AGAIN" : "\u2726 ANALYZE CHART";
    }

    /** Right side text of the bottom panel (always on the card, also during a scan). */
    static final String HINT = "not financial advice";

    /** Setup line of the verdict strip (NONE shows the reason setup name). */
    static String setupLine(Result r) {
        if (r == null || r.setup == null || r.setup.trim().length() == 0) return NONE.equals(r != null ? r.bias : "") ? "no clean setup" : "";
        return r.setup.trim();
    }

    /**
     * Note line under the strip: the scan note of a result, the time frame
     * footer line when there is no result yet, or the live-price line while a
     * scan runs. On an error the old result note stays.
     */
    static String noteLine(Result r, String footer, String liveTxt, boolean busy, String err) {
        return noteLine(r, footer, liveTxt, busy, err, TF_H1);
    }

    /** Same as noteLine with the time frame of the widget chip (M15, H1, H8). */
    static String noteLine(Result r, String footer, String liveTxt, boolean busy, String err, String tf) {
        if (busy) return (isTf(tf) ? tf : TF_H1) + " \u00b7 last 72 candles \u00b7 live price " + liveTxt;
        if (err != null && err.length() > 0) {
            return r != null && r.note.length() > 0 ? r.note : "tap ANALYZE to try again";
        }
        if (r != null && r.note.length() > 0) return r.note;
        return footer != null ? footer : "";
    }

    /**
     * Short amber strip text for a failed scan. The server messages are long
     * (HTTP detail, AI text); the card shows one short line:
     * "Agent not ready · <short reason>" or "Agent busy · <wait>".
     */
    static String errorLine(String raw) {
        String e = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
        if (e.length() == 0) return "";
        String low = e.toLowerCase(Locale.US);
        String line;
        if (low.startsWith("busy")) {
            String rest = e.length() > 4 ? e.substring(4).replaceFirst("^[:\\s]+", "") : "";
            line = "Agent busy" + (rest.length() > 0 ? " \u00b7 " + rest : " \u00b7 try again in a moment");
        } else if (low.contains("ai key") || low.contains("gemini")) {
            line = "Agent not ready \u00b7 AI key is not set";
        } else if (low.contains("no h1 chart") || low.contains("no m15 chart") || low.contains("no h8 chart")) {
            line = "Agent not ready \u00b7 no chart yet";
        } else if (low.contains("bad time frame") || low.contains("tf must be")) {
            line = "Agent not ready \u00b7 bad time frame";
        } else if (low.contains("ai call failed")) {
            line = "Agent not ready \u00b7 AI call failed";
        } else if (low.contains("failed checks") || low.contains("not json") || low.contains("reply")) {
            line = "Agent not ready \u00b7 reply not usable";
        } else if (low.contains("forbidden") || low.contains("ui key") || low.contains("ui-key")) {
            line = "Agent not ready \u00b7 not allowed";
        } else if (low.contains("timeout") || low.contains("timed out")) {
            line = "Agent not ready \u00b7 AI timeout";
        } else if (low.contains("bad pair")) {
            line = "Agent not ready \u00b7 bad pair";
        } else if (low.equals("scan failed") || low.contains("http 5")) {
            line = "Agent not ready \u00b7 server error";
        } else {
            String s = e;
            if (s.length() > 24) s = s.substring(0, 23) + "\u2026";
            line = "Agent not ready \u00b7 " + s;
        }
        if (line.length() > 56) line = line.substring(0, 55) + "\u2026";
        return line;
    }

    /** Seconds after which a busy mark without a reply counts as timed out (Gemini worst ~91 s; local 0.8B backup scan ~200 s, up to 3 min; app read timeout 300 s; v3.31). */
    static final long BUSY_MAX_SEC = 330L;

    /** True when a busy mark is older than BUSY_MAX_SEC: the reply was lost and the card must not stay ANALYZING…. */
    static boolean busyExpired(long busyAtSec, long nowSec) {
        return busyAtSec > 0 && nowSec - busyAtSec > BUSY_MAX_SEC;
    }

    /** True when the bot scans time frame tf: settings.tfs[tf] of the saved /api/pattern/signals payload (default true). */
    static boolean botTfOn(String signalsJson, String tf) {
        if (signalsJson == null || tf == null) return true;
        try {
            JSONObject o = new JSONObject(signalsJson);
            JSONObject s = o.optJSONObject("settings");
            JSONObject t = s != null ? s.optJSONObject("tfs") : null;
            if (t == null || !t.has(tf)) return true;
            return t.optBoolean(tf, true);
        } catch (Exception e) {
            return true;
        }
    }

    /** ET clock of an epoch (seconds): "10:46"; "" for 0 / bad input. */
    static String etTime(long sec) {
        if (sec <= 0) return "";
        try {
            int[] et = ChartData.etParts(sec);
            return String.format(Locale.US, "%02d:%02d", et[3], et[4]);
        } catch (Exception e) {
            return "";
        }
    }

    /**
     * Short hint of the next bot scan from the saved /api/pattern/signals payload:
     * "next bot scan M15 ~11:01 ET" (nextRunAt in ET + nextRunTf), or "" when the
     * bot is off (no pairs / no time frame on) or the payload has no next run.
     */
    static String nextScanLabel(String signalsJson, long nowMs) {
        if (signalsJson == null) return "";
        try {
            JSONObject o = new JSONObject(signalsJson);
            long at = o.optLong("nextRunAt", 0L);
            if (at <= 0) return "";
            String tf = o.optString("nextRunTf", "");
            return "next bot scan " + (tf.length() > 0 ? tf + " " : "") + "~" + etTime(at) + " ET";
        } catch (Exception e) {
            return "";
        }
    }

    /** Signature part of a result: a changed scan always redraws. */
    static String sig(Result r) {
        if (r == null) return "-";
        return r.tf + ":" + r.at + ":" + r.ms + ":" + r.bias + ":" + r.prob + ":" + r.tp + ":" + r.sl + ":" + r.from + ":" + r.setup + ":" + r.note;
    }
}
