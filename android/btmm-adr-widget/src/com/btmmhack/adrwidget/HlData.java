package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Data for the High/Low Break widget: 5-minute candles of one pair and the
 * previous high/low period (15m, 1h or 4h). Charts only: no alerts (this
 * build). Same idea as the "High/Low Break Alerts" indicator on the user's
 * other platform, as a home screen card:
 *   - Time frame of the high/low lines: 15m, 1h or 4h (tap the blue chip on
 *     the card to cycle 15m -> H1 -> 4h, default H1).
 *   - The chart is 5-minute candles of the previous completed period plus the
 *     current period, aligned to UTC period starts (15m = 6 candles, 1h = 24,
 *     4h = 96) and 5 blank slots on the right (Line Offset 5).
 *   - The previous period high and low are two solid black lines from the
 *     start of the previous period to 5 slots right of the newest candle.
 *   - Footer: "Prev 1h H ... \u00b7 L ... \u00b7 ... pips".
 * The data comes from GET /api/charts v8: per symbol hlFrom (start of the
 * previous 4-hour period) and hl5 (the 5-minute candles of the last 12 h, at
 * most 144 rows, since v3.17; older app versions only use the rows from
 * hlFrom on). The previous high/low is rolled up from these 5-minute rows,
 * so the lines and the chart always agree. The Candles card and the Renko /
 * Range / P&F chart types (bottom panel) use the same rows. Live price from
 * the saved tracker payload; live spread (ask - bid) from the bid / ask
 * fields of /api/charts. Pure Java + org.json, so the logic can be checked on
 * a desktop JVM against live data.
 */
final class HlData {
    static final int V = 8;
    /** Built UTC seconds a chart may age before the state cell shows STALE. */
    static final long STALE_AFTER_SEC = Tracker.CRON_STALE_SEC;
    /** One 5-minute candle (the chart time frame is always 5m). */
    static final long M5_SEC = 300L;
    static final long HL4_SEC = 4 * 3600L;
    /** Line Offset: the high/low lines end this many bars right of the newest candle. */
    static final int LINE_OFFSET = 5;
    /** High/low time frames: 15m (0), 1h (1, default), 4h (2). */
    static final int TF_15M = 0;
    static final int TF_H1 = 1;
    static final int TF_H4 = 2;
    static final long[] TF_SEC = {900L, 3600L, HL4_SEC};
    static final String[] TF_LABEL = {"15m", "H1", "4h"};
    static final String[] TF_FOOT = {"Prev 15m", "Prev 1h", "Prev 4h"};
    /** Grey chip next to the blue chip: the chart time frame (fixed). */
    static final String SPAN = "5m";
    /**
     * Candles card window (v3.17): the newest 144 five-minute buckets (12 h),
     * ending at the newest candle, plus Line Offset 5 empty slots on the right.
     */
    static final int WIN_SLOTS = 144;
    static final String RULES = "Read only research chart. The High/Low Break widget shows 5-minute candles of one pair. Tap the blue time frame chip (15m, H1 or 4h) on the card to change the time frame of the high/low lines: 15m -> H1 -> 4h -> 15m. The Candles card shows the newest 12 hours of 5-minute candles (up to 144) plus 5 empty slots on the right (Line Offset 5). The two solid black lines are the previous period high (H) and low (L); they start at the start of the previous period (or the left edge when it is older) and end 5 bars right of the newest candle, with the H and L labels next to the line ends. The 90-minute vertical lines are drawn at 09:00 New York time and every 90 minutes around the clock. The grey chip next to the blue chip shows 5m (the chart time frame). The bottom button panel changes the chart type: blue button = Candles, Renko, Range, P&F (tap = next type); the arrows step the brick / range / box size in pips (hidden on Candles). Renko, Range and P&F use the same 5-minute rows and have no time axis (the H and L lines run across the plot). The footer shows the previous period high, low and range in pips. The blue dot on the right edge shows the live last price (v3.28: dot only; no price number, no spread text). Chart only: no alerts in this widget. Time labels are Eastern Time (ET). Not financial advice.";

    private HlData() {}

    /** Time frame label of the blue chip: "15m", "H1" or "4h". */
    static String tfLabel(int tf) {
        return TF_LABEL[clampTf(tf)];
    }

    /** Saved pref label ("15m", "H1", "4h") -> time frame; anything else is H1. */
    static int tfOfLabel(String s) {
        if ("15m".equals(s)) return TF_15M;
        if ("4h".equals(s)) return TF_H4;
        return TF_H1;
    }

    /** Next time frame of the chip tap: 15m -> H1 -> 4h -> 15m. */
    static int nextTf(int tf) {
        return (clampTf(tf) + 1) % 3;
    }

    static int clampTf(int tf) {
        return tf == TF_15M || tf == TF_H4 ? tf : TF_H1;
    }

    /** Footer base text of the time frame: "Prev 15m", "Prev 1h" or "Prev 4h". */
    static String footerBase(int tf) {
        return TF_FOOT[clampTf(tf)];
    }

    /** One 5-minute candle of the pair (live list, do not change). */
    static final class Pair {
        String e8 = "?";
        String name = "?";
        String display = "?";
        int prec = 2;
        double pip = 1;
        // Live bid/ask of the E8 terminal ticks (bid / ask fields of /api/charts).
        boolean hasSpread = false;
        double spread = 0; // ask - bid, in pips
        /** Start of the previous 4-hour period on the wire (epoch seconds). */
        long hlFrom = 0;
        long updatedAt = 0;
        final List<ChartData.Candle> m5 = new ArrayList<ChartData.Candle>();
    }

    /** True when the pair has 5-minute candles. */
    static boolean hasData(Pair p) {
        return p != null && !p.m5.isEmpty();
    }

    static final class Charts {
        String state = "NO DATA";
        int stateBg = Tracker.BG_GRAY;
        int stateColor = Tracker.FG_GRAY;
        String footer = "High/Low Break \u00b7 tap = /tracker";
        String message = "Waiting for first chart update\nOpen the app and tap Start live updates";
        boolean live = false;
        long builtAt = 0;
        long lastOk = 0;
        final Map<String, Pair> pairs = new LinkedHashMap<String, Pair>();
        String summaryLong = "";

        Pair pair(String e8) {
            return e8 == null ? null : pairs.get(e8);
        }
    }

    /** Previous high/low period of one time frame on the 5-minute chart. */
    static final class Level {
        boolean has = false; // previous period high/low from the 5-minute rows
        int bars = 0; // 5-minute candles in the previous period
        double high, low;
        long prevFrom = 0; // start of the previous period (slot 0), epoch seconds
        long curFrom = 0; // start of the current period
        int slots = 0; // 5-minute slots of two periods (6, 24 or 96)
        int columns = 0; // slots + Line Offset 5
        int newestIdx = -1; // slot of the newest candle in the window (-1 = none)
    }

    /** Start of the UTC-aligned high/low period that holds sec. */
    static long periodStart(long sec, int tf) {
        long per = TF_SEC[clampTf(tf)];
        return (sec / per) * per;
    }

    /**
     * Previous period high/low and window of one time frame. The previous
     * period is [prevFrom, curFrom), the current period is [curFrom, curFrom +
     * period). Only the 5-minute rows of the pair count.
     */
    /**
     * Start of the Candles card window (v3.17): the newest 144 five-minute
     * buckets (12 h), ending at the newest candle of the pair. 0 without data.
     */
    static long winFrom(Pair p) {
        if (p == null || p.m5.isEmpty()) return 0;
        long newest = (p.m5.get(p.m5.size() - 1).t / M5_SEC) * M5_SEC;
        return newest - (WIN_SLOTS - 1) * M5_SEC;
    }

    static Level levels(Pair p, int tf, long nowSec) {
        int t = clampTf(tf);
        Level lv = new Level();
        long per = TF_SEC[t];
        lv.curFrom = periodStart(nowSec, t);
        lv.prevFrom = lv.curFrom - per;
        lv.slots = (int) (per / M5_SEC) * 2;
        lv.columns = lv.slots + LINE_OFFSET;
        if (p == null) return lv;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        boolean any = false;
        long winEnd = lv.curFrom + per;
        for (int i = 0; i < p.m5.size(); i++) {
            ChartData.Candle c = p.m5.get(i);
            if (c.t < lv.prevFrom || c.t >= winEnd) continue;
            int idx = (int) ((c.t - lv.prevFrom) / M5_SEC);
            if (idx < 0 || idx >= lv.slots) continue;
            if (idx > lv.newestIdx) lv.newestIdx = idx;
            if (c.t < lv.curFrom) {
                any = true;
                lv.bars++;
                if (c.h > hi) hi = c.h;
                if (c.l < lo) lo = c.l;
            }
        }
        if (any) {
            lv.has = true;
            lv.high = hi;
            lv.low = lo;
        }
        return lv;
    }

    /** Keeps only what the High/Low Break widget shows from the /api/charts reply. */
    static JSONObject compact(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        c.put("v", d.optInt("v", 0));
        c.put("ok", d.optBoolean("ok", false));
        c.put("builtAt", d.optLong("builtAt", 0));
        JSONArray out = new JSONArray();
        JSONArray syms = d.optJSONArray("symbols");
        if (syms != null) {
            for (int i = 0; i < syms.length(); i++) {
                JSONObject s = syms.optJSONObject(i);
                if (s == null) continue;
                JSONObject t = new JSONObject();
                t.put("e8", s.optString("e8", ""));
                t.put("name", s.optString("name", ""));
                t.put("prec", s.optInt("prec", 2));
                t.put("pip", val(s, "pip"));
                t.put("bid", val(s, "bid"));
                t.put("ask", val(s, "ask"));
                t.put("hlFrom", s.optLong("hlFrom", 0));
                t.put("hl5UpdatedAt", s.optLong("hl5UpdatedAt", 0));
                JSONArray hl5 = s.optJSONArray("hl5");
                t.put("hl5", hl5 != null ? hl5 : new JSONArray());
                out.put(t);
            }
        }
        c.put("symbols", out);
        return c;
    }

    private static Object val(JSONObject o, String k) {
        Object v = o.opt(k);
        return v == null || v == JSONObject.NULL ? JSONObject.NULL : v;
    }

    /**
     * Builds the High/Low Break model from the saved compact /api/charts
     * payload. lastOk / lastTry are phone clock milliseconds, lastErr is the
     * last fetch error.
     */
    static Charts fromPayload(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        Charts c = new Charts();
        c.lastOk = lastOk;
        if (payload == null) {
            c.summaryLong = "No chart data yet.\n"
                    + (lastErr != null ? "Last fetch error: " + lastErr + "\n"
                    : "Last fetch: " + (lastTry > 0 ? ChartData.timeHM(lastTry / 1000L) : "not yet") + "\n")
                    + "Tap Start live updates and keep internet on.";
            return c;
        }
        JSONObject d;
        try {
            d = new JSONObject(payload);
        } catch (Exception e) {
            d = null;
        }
        if (d == null || !d.optBoolean("ok", false)) {
            c.state = "ERROR";
            c.stateBg = Tracker.BG_RED;
            c.stateColor = Tracker.FG_RED;
            c.message = "Bad chart reply" + (lastErr != null ? "\n" + lastErr : "");
            c.footer = "High/Low Break \u00b7 last try " + ChartData.timeHM(lastTry / 1000L);
            c.summaryLong = c.message;
            return c;
        }
        if (d.optInt("v", 0) != V) {
            c.state = "STALE";
            c.stateBg = Tracker.BG_AMBER;
            c.stateColor = Tracker.FG_AMBER;
            c.message = "Chart data needs an update\nTap SYNC to refresh";
            c.footer = "High/Low Break \u00b7 tap SYNC to refresh";
            c.summaryLong = "Tap SYNC to load fresh chart data.";
            return c;
        }
        long nowSec = nowMs / 1000L;
        c.builtAt = d.optLong("builtAt", 0);
        long builtAge = c.builtAt > 0 ? nowSec - c.builtAt : Long.MAX_VALUE;
        boolean apiFresh = lastOk > 0 && (nowMs - lastOk) <= Tracker.STALE_MS;
        boolean chartsFresh = c.builtAt > 0 && builtAge <= STALE_AFTER_SEC && builtAge >= -120;
        c.live = apiFresh && chartsFresh;
        if (c.live) {
            c.state = "LIVE";
            c.stateBg = Tracker.BG_GREEN;
            c.stateColor = Tracker.FG_GREEN;
        } else {
            c.state = "STALE";
            c.stateBg = Tracker.BG_AMBER;
            c.stateColor = Tracker.FG_AMBER;
        }
        JSONArray syms = d.optJSONArray("symbols");
        if (syms != null) {
            for (int i = 0; i < syms.length(); i++) {
                JSONObject s = syms.optJSONObject(i);
                if (s == null) continue;
                String e8 = s.optString("e8", "");
                if (e8.length() == 0) continue;
                Pair p = new Pair();
                p.e8 = e8;
                p.name = s.optString("name", e8);
                if (p.name.length() == 0) p.name = e8;
                p.display = ChartData.displayName(e8);
                p.prec = Math.max(0, Math.min(8, s.optInt("prec", 2)));
                p.pip = s.optDouble("pip", 1);
                if (!(p.pip > 0)) p.pip = 1;
                Object bv = s.opt("bid");
                Object av = s.opt("ask");
                if (bv instanceof Number && av instanceof Number) {
                    double bid = ((Number) bv).doubleValue();
                    double ask = ((Number) av).doubleValue();
                    if (bid > 0 && ask >= bid) {
                        p.hasSpread = true;
                        p.spread = (ask - bid) / p.pip;
                    }
                }
                p.hlFrom = s.optLong("hlFrom", 0);
                if (p.hlFrom <= 0) p.hlFrom = periodStart(nowSec, TF_H4) - HL4_SEC;
                p.updatedAt = s.optLong("hl5UpdatedAt", 0);
                JSONArray hl5 = s.optJSONArray("hl5");
                if (hl5 != null) {
                    for (int k = 0; k < hl5.length(); k++) {
                        ChartData.Candle cd = parseRow(hl5.optJSONArray(k));
                        if (cd == null) continue;
                        // v3.17: keep the rows older than hlFrom too (up to 12 h of 5m rows);
                        // the period windows and levels() filter by time.
                        p.m5.add(cd);
                    }
                }
                sortCandles(p.m5);
                c.pairs.put(e8, p);
            }
        }
        c.summaryLong = c.state + " \u00b7 built " + ChartData.timeHM(c.builtAt) + " \u00b7 " + c.pairs.size() + " pairs";
        return c;
    }

    /** One [t,o,h,l,c] row; null when the row is bad. */
    private static ChartData.Candle parseRow(JSONArray row) {
        if (row == null || row.length() < 5) return null;
        double t = row.optDouble(0, Double.NaN);
        double o = row.optDouble(1, Double.NaN);
        double h = row.optDouble(2, Double.NaN);
        double l = row.optDouble(3, Double.NaN);
        double cl = row.optDouble(4, Double.NaN);
        if (Double.isNaN(t) || Double.isNaN(o) || Double.isNaN(h) || Double.isNaN(l) || Double.isNaN(cl)) return null;
        ChartData.Candle c = new ChartData.Candle();
        c.t = (long) t;
        c.o = o;
        c.h = h;
        c.l = l;
        c.c = cl;
        return c;
    }

    /** Sorts the candles by open time (insertion sort; the lists are short). */
    private static void sortCandles(List<ChartData.Candle> a) {
        for (int i = 1; i < a.size(); i++) {
            ChartData.Candle x = a.get(i);
            int j = i - 1;
            while (j >= 0 && a.get(j).t > x.t) {
                a.set(j + 1, a.get(j));
                j--;
            }
            a.set(j + 1, x);
        }
    }

    /** Spread text: "spread 0.6" (pips); "" when there is no live quote. Not drawn since v3.28 (live price = blue dot only). */
    static String spreadLabel(Pair p) {
        if (p == null || !p.hasSpread || !(p.spread > 0)) return "";
        return "spread " + String.format(Locale.US, "%.1f", p.spread);
    }

    private static String pips1(double v) {
        double r = Math.round(v * 10.0) / 10.0;
        if (Math.abs(r - Math.rint(r)) < 1e-9) return String.valueOf((long) Math.rint(r));
        return String.format(Locale.US, "%.1f", r);
    }

    /**
     * Footer of the High/Low Break widget: "Prev 1h H 27883.07 \u00b7 L 27778.67
     * \u00b7 104.4 pips" (previous period high, low and range in pips).
     */
    static String footer(Pair p, int tf, long nowSec) {
        String base = footerBase(tf);
        if (p == null || p.m5.isEmpty()) return base + " \u00b7 no 5m candles yet";
        Level lv = levels(p, tf, nowSec);
        if (!lv.has) return base + " \u00b7 no high/low yet";
        double pips = (lv.high - lv.low) / (p.pip > 0 ? p.pip : 1.0);
        return base + " H " + ChartData.px(lv.high, p.prec) + " \u00b7 L " + ChartData.px(lv.low, p.prec)
                + " \u00b7 " + pips1(pips) + " pips";
    }

    /**
     * Change of the window shown in pips, from the first open of the window
     * to price: "+12.4 pips", "-8 pips", "0 pips"; "" when there are no candles.
     */
    static String changePips(Pair p, int tf, long nowSec, double price) {
        if (p == null || p.m5.isEmpty() || !(price > 0)) return "";
        double first = Double.NaN;
        long from = winFrom(p);
        long winEnd = from + (long) WIN_SLOTS * M5_SEC;
        for (int i = 0; i < p.m5.size(); i++) {
            ChartData.Candle c = p.m5.get(i);
            if (c.t >= from && c.t < winEnd) {
                first = c.o;
                break;
            }
        }
        if (Double.isNaN(first)) return "";
        double d = (price - first) / (p.pip > 0 ? p.pip : 1.0);
        double r = Math.round(d * 10.0) / 10.0;
        double a = Math.abs(r);
        String num = a == Math.rint(a) ? String.valueOf((long) Math.rint(a)) : String.format(Locale.US, "%.1f", a);
        String sign = r > 0 ? "+" : (r < 0 ? "-" : "");
        return sign + num + " pips";
    }
}
