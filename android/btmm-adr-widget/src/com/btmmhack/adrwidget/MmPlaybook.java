package com.btmmhack.adrwidget;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Data for the MM Playbook home-screen widget: the next-session schematic
 * projection from the MM Cycle Guide (15-minute bars), served by the phone
 * server at GET /api/mm-playbook (all E8 catalog pairs). One widget shows one
 * symbol (any E8 pair): Asia box, bear and bull cycle paths, T1/T2, PDH/PDL
 * and ADR(14) rails.
 * Pure Java + org.json, so the logic can be checked on a desktop JVM. Read
 * only: the widget only draws the guide schematic and never places an order.
 * Not financial advice.
 */
final class MmPlaybook {
    static final int V = 1;
    static final String[] SYMBOLS = {"BTCUSD", "NSDQ"};
    static final String[] SYMBOL_NAMES = {"Bitcoin", "Nasdaq 100"};
    static final String SOURCE = "MM Cycle Guide (15m bars)";
    static final String RULES = "Read only research guide. The MM Playbook widget draws the next-session schematic projection from the MM Cycle Guide (15-minute bars): projected Asia box, bear and bull cycle paths, T1/T2, PDH/PDL and ADR rails. Guide only: no orders, no bot, not financial advice.";

    static final double T7 = 7 * 3600.0;
    static final double T1230 = 12.5 * 3600.0;
    static final double T13 = 13 * 3600.0;
    static final double T16 = 16 * 3600.0;

    static final float BASE_W_DP = 270f;
    static final float BASE_H_DP = 290f;
    static final float MINI_UNDER_W_DP = 162f;
    static final float MINI_UNDER_H_DP = 174f;
    private static final float MINI_BASE_W_DP = 60f;
    private static final float MINI_BASE_H_DP = 66f;
    private static final float MINI_MIN_SCALE = 0.8f;
    private static final float MINI_MAX_SCALE = 1.9f;

    private MmPlaybook() {}

    /** One scenario path: raid extreme, stop, shift/RTO, T1 and T2. */
    static final class Path {
        double raid = Double.NaN;
        double stop = Double.NaN;
        double shift = Double.NaN;
        double rto = Double.NaN;
        double t1 = Double.NaN;
        double t2 = Double.NaN;
        String t2Src = "";
    }

    /** Next-session projection levels of one symbol. */
    static final class Next {
        String date = "";
        String label = "";
        double lastClose = Double.NaN;
        double adr = Double.NaN;
        double boxR = Double.NaN;
        double boxH = Double.NaN;
        double boxL = Double.NaN;
        double boxM = Double.NaN;
        double adrUp = Double.NaN;
        double adrDn = Double.NaN;
        double pdh = Double.NaN;
        double pdl = Double.NaN;
        Path bear = new Path();
        Path bull = new Path();

        boolean valid() {
            return !Double.isNaN(boxH) && !Double.isNaN(boxL) && !Double.isNaN(boxM)
                    && !Double.isNaN(lastClose) && !Double.isNaN(adr)
                    && !Double.isNaN(adrUp) && !Double.isNaN(adrDn)
                    && !Double.isNaN(bear.t1) && !Double.isNaN(bear.t2) && !Double.isNaN(bear.raid)
                    && !Double.isNaN(bear.stop) && !Double.isNaN(bear.shift) && !Double.isNaN(bear.rto)
                    && !Double.isNaN(bull.t1) && !Double.isNaN(bull.t2) && !Double.isNaN(bull.raid)
                    && !Double.isNaN(bull.stop) && !Double.isNaN(bull.shift) && !Double.isNaN(bull.rto);
        }
    }

    static final class Symbol {
        String e8 = "";
        String name = "";
        int decimals = 1;
        Next next = new Next();
    }

    static final class Model {
        boolean ok = false;
        String state = "NO DATA";
        String message = "No playbook data yet\nTap to open the MM guide";
        long generatedAt = 0;
        String generatedAtIso = "";
        String timeframe = "";
        long lastOk = 0;
        String lastErr = "";
        final Map<String, Symbol> symbols = new LinkedHashMap<String, Symbol>();

        Symbol symbol(String e8) {
            return symbols.get(e8);
        }
    }

    /** Keeps only what the widget draws from the /api/mm-playbook reply. */
    static JSONObject compact(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        c.put("v", d.optInt("v", 0));
        c.put("ok", d.optBoolean("ok", false));
        c.put("generatedAt", d.optLong("generatedAt", 0L));
        c.put("generatedAtIso", d.optString("generatedAtIso", ""));
        c.put("timeframe", d.optString("timeframe", ""));
        c.put("barSec", d.optInt("barSec", 0));
        JSONObject src = d.optJSONObject("symbols");
        JSONObject out = new JSONObject();
        if (src != null) {
            Iterator<String> it = src.keys();
            while (it.hasNext()) {
                String key = it.next();
                JSONObject s = src.optJSONObject(key);
                if (s == null) continue;
                JSONObject ns = new JSONObject();
                ns.put("e8", s.optString("e8", key));
                ns.put("name", s.optString("name", key));
                ns.put("decimals", s.optInt("decimals", 1));
                JSONObject nx = s.optJSONObject("next");
                if (nx != null) ns.put("next", nx);
                out.put(key, ns);
            }
        }
        c.put("symbols", out);
        return c;
    }

    /** Turns the saved compact payload into the widget model. */
    static Model fromPayload(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        Model m = new Model();
        m.lastOk = lastOk;
        m.lastErr = lastErr != null ? lastErr : "";
        if (payload == null || payload.length() == 0) {
            m.state = "NO DATA";
            m.message = m.lastErr.length() > 0 ? "No playbook data yet\n" + m.lastErr : "No playbook data yet\nTap to open the MM guide";
            return m;
        }
        try {
            JSONObject d = new JSONObject(payload);
            m.generatedAt = d.optLong("generatedAt", 0L);
            m.generatedAtIso = d.optString("generatedAtIso", "");
            m.timeframe = d.optString("timeframe", "");
            JSONObject syms = d.optJSONObject("symbols");
            if (syms != null) {
                Iterator<String> it = syms.keys();
                while (it.hasNext()) {
                    String key = it.next();
                    JSONObject s = syms.optJSONObject(key);
                    if (s == null) continue;
                    Symbol out = new Symbol();
                    out.e8 = s.optString("e8", key);
                    out.name = s.optString("name", key);
                    out.decimals = s.optInt("decimals", 1);
                    if (out.decimals < 0) out.decimals = 0;
                    if (out.decimals > 6) out.decimals = 6;
                    JSONObject nx = s.optJSONObject("next");
                    if (nx != null) {
                        Next n = new Next();
                        n.date = nx.optString("date", "");
                        n.label = nx.optString("label", "");
                        n.lastClose = nx.optDouble("lastClose", Double.NaN);
                        n.adr = nx.optDouble("adr", Double.NaN);
                        n.boxR = nx.optDouble("boxR", Double.NaN);
                        n.boxH = nx.optDouble("boxH", Double.NaN);
                        n.boxL = nx.optDouble("boxL", Double.NaN);
                        n.boxM = nx.optDouble("boxM", Double.NaN);
                        n.adrUp = nx.optDouble("adrUp", Double.NaN);
                        n.adrDn = nx.optDouble("adrDn", Double.NaN);
                        n.pdh = nx.optDouble("pdh", Double.NaN);
                        n.pdl = nx.optDouble("pdl", Double.NaN);
                        n.bear = parsePath(nx.optJSONObject("bear"));
                        n.bull = parsePath(nx.optJSONObject("bull"));
                        out.next = n;
                    }
                    m.symbols.put(key, out);
                }
            }
            Symbol first = m.symbols.get("BTCUSD");
            if (first == null && !m.symbols.isEmpty()) first = m.symbols.values().iterator().next();
            if (m.generatedAt <= 0 || first == null || !first.next.valid()) {
                m.ok = false;
                m.state = "NO DATA";
                m.message = "No playbook projection data yet\nTap to open the MM guide";
                return m;
            }
            m.ok = true;
            m.state = "READY";
            m.message = "";
            return m;
        } catch (Exception e) {
            m.ok = false;
            m.state = "ERROR";
            m.message = "Playbook data error\nTap to open the MM guide";
            return m;
        }
    }

    private static Path parsePath(JSONObject o) {
        Path p = new Path();
        if (o == null) return p;
        p.raid = o.optDouble("raid", Double.NaN);
        p.stop = o.optDouble("stop", Double.NaN);
        p.shift = o.optDouble("shift", Double.NaN);
        p.rto = o.optDouble("rto", Double.NaN);
        p.t1 = o.optDouble("t1", Double.NaN);
        p.t2 = o.optDouble("t2", Double.NaN);
        p.t2Src = o.optString("t2Src", "");
        return p;
    }

    /** Number with thousands commas and fixed decimals (0-6); "—" when empty. */
    static String fmtPx(double v, int decimals) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "\u2014";
        int dec = decimals;
        if (dec < 0) dec = 0;
        if (dec > 6) dec = 6;
        return String.format(Locale.US, "%,." + dec + "f", v);
    }

    /** Subtitle line, e.g. "Schematic projection for Tue 29 Dec (2026-12-29) · based on last close 48,673.1 and ADR(14) 2,377.9". */
    static String subtitle(Symbol s) {
        if (s == null || !s.next.valid()) return "Schematic projection: no data yet";
        Next n = s.next;
        String lab = n.label != null && n.label.length() > 0 ? n.label : n.date;
        String dt = n.date != null && n.date.length() > 0 ? " (" + n.date + ")" : "";
        return "Schematic projection for " + lab + dt + " \u00b7 based on last close "
                + fmtPx(n.lastClose, s.decimals) + " and ADR(14) " + fmtPx(n.adr, s.decimals);
    }

    /** Footer line: 15m guide data time and tap hint. */
    static String footer(long generatedAt) {
        return "15m guide \u00b7 generated " + generatedLabel(generatedAt) + " \u00b7 tap = full guide";
    }

    /** UTC stamp like "29 Dec 02:15 UTC". */
    static String generatedLabel(long epochSec) {
        if (epochSec <= 0) return "\u2014";
        SimpleDateFormat f = new SimpleDateFormat("dd MMM HH:mm", Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(epochSec * 1000L)) + " UTC";
    }

    /** True when the payload has both symbols (for the data health check). */
    static boolean hasBoth(Model m) {
        return m != null && m.symbol("BTCUSD") != null && m.symbol("NSDQ") != null
                && m.symbol("BTCUSD").next.valid() && m.symbol("NSDQ").next.valid();
    }

    /** Price range of the schematic plot: all rails, box edges and T1/T2 targets plus 7 % padding. */
    static double[] range(Symbol s) {
        Next n = s.next;
        double lo = Double.POSITIVE_INFINITY;
        double hi = Double.NEGATIVE_INFINITY;
        double[] lows = {n.adrDn, n.pdl, n.boxL, n.bull.t1, n.bull.t2};
        double[] highs = {n.adrUp, n.pdh, n.boxH, n.bear.t1, n.bear.t2};
        for (double v : lows) if (!Double.isNaN(v) && !Double.isInfinite(v)) lo = Math.min(lo, v);
        for (double v : highs) if (!Double.isNaN(v) && !Double.isInfinite(v)) hi = Math.max(hi, v);
        if (Double.isInfinite(lo)) lo = n.boxL;
        if (Double.isInfinite(hi)) hi = n.boxH;
        if (hi <= lo) hi = lo + 1.0;
        double pad = (hi - lo) * 0.07;
        return new double[]{lo - pad, hi + pad};
    }

    /** Bear scenario path points {secondsFromSessionStart, price}. */
    static List<double[]> bearPoints(Next n) {
        return pathPoints(n, n.bear);
    }

    /** Bull scenario path points {secondsFromSessionStart, price}. */
    static List<double[]> bullPoints(Next n) {
        return pathPoints(n, n.bull);
    }

    private static List<double[]> pathPoints(Next n, Path p) {
        List<double[]> pts = new ArrayList<double[]>();
        pts.add(new double[]{T7, n.boxM});
        pts.add(new double[]{8 * 3600.0, p.raid});
        pts.add(new double[]{9.5 * 3600.0, p.shift});
        pts.add(new double[]{10.5 * 3600.0, p.rto});
        pts.add(new double[]{14 * 3600.0, p.t1});
        pts.add(new double[]{15.5 * 3600.0, p.t2});
        return pts;
    }

    /** Chart x of a session time in seconds: 00:00 UTC on the left, 16:00 UTC at plot right. */
    static double chartX(double relSec, double plotL, double plotR) {
        double t = Math.max(0.0, Math.min(T16, relSec));
        return plotL + t / T16 * (plotR - plotL);
    }

    /** Chart y of a price inside [lo, hi]: hi on top, lo at plot bottom. */
    static double chartY(double price, double lo, double hi, double plotT, double plotB) {
        if (hi <= lo) return plotB;
        return plotT + (hi - price) / (hi - lo) * (plotB - plotT);
    }

    /** Full card scale: 1.0 at the 4x4 default (270 x 290 dp), clamp 0.6 - 2.4. */
    static float scaleFor(int wDp, int hDp) {
        float sc = Math.min(wDp / BASE_W_DP, hDp / BASE_H_DP);
        if (sc < 0.6f) sc = 0.6f;
        if (sc > 2.4f) sc = 2.4f;
        return sc;
    }

    /** True for small widgets: 1x1 cell up to just under the full card size. */
    static boolean isMini(int wDp, int hDp) {
        return wDp < MINI_UNDER_W_DP || hDp < MINI_UNDER_H_DP;
    }

    /** Mini card scale: 1.0 near 60 x 66 dp (1x1), clamp 0.8 - 1.9. */
    static float miniScaleFor(int wDp, int hDp) {
        float sc = Math.min(wDp / MINI_BASE_W_DP, hDp / MINI_BASE_H_DP);
        if (sc < MINI_MIN_SCALE) sc = MINI_MIN_SCALE;
        if (sc > MINI_MAX_SCALE) sc = MINI_MAX_SCALE;
        return sc;
    }
}
