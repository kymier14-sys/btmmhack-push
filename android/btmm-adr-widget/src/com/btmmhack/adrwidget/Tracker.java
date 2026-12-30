package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Turns the /api/tracker reply into the cells of the 3x ADR all-pairs table.
 * Same columns, colours and rules as the table at the top of /tracker
 * (Market Maker Dashboard look, MQL5 product 58535):
 * SYMBOL | PF H/L | STATUS | REAL TIME | ADR PIPS | DR | 3x ADR LADDER.
 *
 * Pure Java + org.json: no Android imports, so the table logic can be checked
 * on a desktop JVM against live data.
 */
final class Tracker {
    // Colours copied from the /tracker table CSS.
    static final int BG_SLATE = 0xFF3D4B5C;
    static final int BG_SYMBOL = 0xFF2E7BD6;
    static final int BG_PFL = 0xFF2E9E44;
    static final int BG_PFH = 0xFFC0392B;
    static final int BG_OFF = 0xFF3D4B5C;
    static final int BG_RT = 0xFF3F6F9F;
    static final int BG_HOT = 0xFF1E86E0;
    static final int BG_OVER = 0xFFC0392B;
    static final int BG_LAD_ON = 0xFF1F5AA8;
    static final int BG_LAD_X3 = 0xFFCFA93C;
    // Top bar and state colours (same as the bot widget).
    static final int BG_GRAY = 0xFF55677C;
    static final int BG_GREEN = 0xFF2E9E44;
    static final int BG_AMBER = 0xFFC9941A;
    static final int BG_RED = 0xFFC0392B;
    static final int FG_TEXT = 0xFFF2F6FB;
    static final int FG_SYM = 0xFFF4F8FC;
    static final int FG_OFF = 0xFF9FB0C4;
    static final int FG_DARK = 0xFF12161D;
    static final int FG_GRAY = 0xFF8AA0BD;
    static final int FG_GREEN = 0xFF7EE2A8;
    static final int FG_AMBER = 0xFFFFD84D;
    static final int FG_RED = 0xFFFFB1BF;

    /** The phone fetch must be this fresh (5 missed 30 s polls). */
    static final long STALE_MS = 150000L;
    /** The Worker cron must have run this recently (cron runs every 2 min). */
    static final long CRON_STALE_SEC = 900L;
    /** Compact payload version: v3 = table (v2 was the short-lived v1.1 card payload). */
    static final int PAYLOAD_V = 3;

    static final class Row {
        String sym = "-";
        int symBg = BG_SYMBOL;
        int symColor = FG_SYM;
        String pf = "-";
        int pfBg = BG_OFF;
        int pfColor = FG_OFF;
        String status = "-";
        int statusBg = BG_OFF;
        int statusColor = FG_OFF;
        String rt = "-";
        int rtBg = BG_OFF;
        int rtColor = FG_OFF;
        String adr = "-";
        int adrBg = BG_OFF;
        int adrColor = FG_OFF;
        String dr = "-";
        int drBg = BG_OFF;
        int drColor = FG_OFF;
        String lad = "-";
        int ladBg = BG_OFF;
        int ladColor = FG_OFF;
    }

    String state = "NO DATA";
    int stateBg = BG_GRAY;
    int stateTextColor = FG_GRAY;
    String footer = "Tap to open the /tracker dashboard";
    String message = "Waiting for first update\nOpen the app and tap Start live updates";
    String summaryLong = "";
    final List<Row> rows = new ArrayList<Row>();
    int pairs = 0;
    int threeXToday = 0;
    int threeXWeek = 0;
    int liveEvents = 0;
    int eventsToday = 0;
    long lastRun = 0;
    long lastOk = 0;

    private static String fmt(String pattern, long ms) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
        return f.format(new Date(ms));
    }

    private static String timeSec(long sec) {
        return sec > 0 ? fmt("HH:mm:ss", sec * 1000L) + " ET" : "-";
    }

    private static String fullSec(long sec) {
        return sec > 0 ? fmt("yyyy-MM-dd HH:mm:ss", sec * 1000L) + " ET" : "-";
    }

    private static String rel(long ms) {
        if (ms == Long.MAX_VALUE || ms < 0) return "never";
        long s = ms / 1000L;
        if (s < 60) return s + " s";
        long m = s / 60L;
        if (m < 60) return m + " min";
        return (m / 60L) + " h " + (m % 60L) + " min";
    }

    private static String num(double v, int digits) {
        return String.format(Locale.US, "%." + digits + "f", v);
    }

    /** 0.5 -> "0.5", 1.0 -> "1", 1.5 -> "1.5" (same as the page text). */
    private static String multText(double m) {
        if (Math.abs(m - Math.rint(m)) < 1e-9) return String.valueOf((long) Math.rint(m));
        return num(m, 1);
    }

    private static Object val(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return JSONObject.NULL;
        Object v = o.opt(k);
        return v == null ? JSONObject.NULL : v;
    }

    private static double dbl(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return Double.NaN;
        Object v = o.opt(k);
        if (v instanceof Number) return ((Number) v).doubleValue();
        try {
            return Double.parseDouble(String.valueOf(v));
        } catch (Exception e) {
            return Double.NaN;
        }
    }

    private static int integer(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return 0;
        return o.optInt(k, 0);
    }

    /** UTC day number (days since 1970-01-01) of a "YYYY-MM-DD" text, or -1. */
    private static int dayNumber(String ymd) {
        if (ymd == null || ymd.length() < 10) return -1;
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("UTC"));
            f.setLenient(false);
            return (int) (f.parse(ymd.substring(0, 10)).getTime() / 86400000L);
        } catch (Exception e) {
            return -1;
        }
    }

    /**
     * Keeps only what the widget shows: time stamps, the summary counts and
     * the per-symbol table fields. The full reply also carries up to 250
     * events and the rule texts, which the widget does not need.
     */
    static JSONObject compact(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        c.put("v", PAYLOAD_V);
        c.put("ok", true);
        c.put("now", d.optLong("now", 0));
        c.put("day", d.optString("day", ""));
        c.put("lastRun", d.optLong("lastRun", 0));
        JSONObject sm = d.optJSONObject("summary");
        if (sm != null) {
            JSONObject s2 = new JSONObject();
            s2.put("threeXToday", integer(sm, "threeXToday"));
            s2.put("threeXWeek", integer(sm, "threeXWeek"));
            s2.put("liveEvents", integer(sm, "liveEvents"));
            s2.put("eventsToday", integer(sm, "eventsToday"));
            c.put("summary", s2);
        }
        JSONArray out = new JSONArray();
        JSONArray syms = d.optJSONArray("symbols");
        if (syms != null) {
            for (int i = 0; i < syms.length(); i++) {
                JSONObject s = syms.optJSONObject(i);
                if (s == null) continue;
                JSONObject t = new JSONObject();
                String name = s.optString("name", "");
                if (name.length() == 0) name = s.optString("e8", "?");
                t.put("name", name);
                t.put("e8", s.optString("e8", ""));
                t.put("empty", s.optBoolean("empty", false));
                t.put("pip", val(s, "pip"));
                t.put("price", val(s, "price"));
                t.put("high", val(s, "high"));
                t.put("low", val(s, "low"));
                t.put("adr", val(s, "adr"));
                t.put("adrPips", val(s, "adrPips"));
                JSONArray path = s.optJSONArray("path");
                JSONArray pth = new JSONArray();
                if (path != null) {
                    for (int k = 0; k < path.length(); k++) {
                        JSONObject pe = path.optJSONObject(k);
                        if (pe == null) continue;
                        JSONObject q = new JSONObject();
                        q.put("mult", val(pe, "mult"));
                        q.put("side", pe.optString("side", ""));
                        pth.put(q);
                    }
                }
                t.put("path", pth);
                JSONObject cy = s.optJSONObject("cycle");
                if (cy != null) {
                    JSONObject c2 = new JSONObject();
                    c2.put("dir", cy.optString("dir", ""));
                    c2.put("peakLabel", cy.optString("peakLabel", ""));
                    c2.put("peakPrice", val(cy, "peakPrice"));
                    c2.put("peakTs", cy.optLong("peakTs", 0));
                    t.put("cycle", c2);
                } else {
                    t.put("cycle", JSONObject.NULL);
                }
                out.put(t);
            }
        }
        c.put("symbols", out);
        return c;
    }

    private static Row rowFrom(JSONObject s, int todayNum) {
        Row r = new Row();
        String name = s.optString("name", "");
        if (name.length() == 0) name = s.optString("e8", "?");
        r.sym = name;
        if (s.optBoolean("empty", false)) return r;

        double pip = dbl(s, "pip");
        if (!(pip > 0)) pip = 0.0001;
        double adr = dbl(s, "adr");
        double adrPips = dbl(s, "adrPips");
        double price = dbl(s, "price");
        double high = dbl(s, "high");
        double low = dbl(s, "low");

        JSONObject c = s.optJSONObject("cycle");
        if (c != null && adr > 0) {
            long peakTs = c.optLong("peakTs", 0);
            int back = 0;
            if (peakTs > 0 && todayNum > 0) {
                back = Math.max(0, todayNum - (int) Math.floor(peakTs / 86400.0));
            }
            boolean pfl = "PFL".equals(c.optString("peakLabel", ""));
            r.pf = back + (pfl ? " PF L" : " PF H");
            r.pfBg = back >= 1 ? (pfl ? BG_PFL : BG_PFH) : BG_OFF;
            r.pfColor = back >= 1 ? FG_TEXT : FG_OFF;

            boolean down = "DOWN".equals(c.optString("dir", ""));
            double peak = dbl(c, "peakPrice");
            double ext = down ? low : high;
            if (!Double.isNaN(peak) && !Double.isNaN(ext)) {
                double st = (down ? peak - ext : ext - peak) / adr;
                if (!Double.isNaN(st) && !Double.isInfinite(st)) {
                    r.status = num(st, 2) + "*ADR";
                    r.statusBg = st >= 3 ? BG_HOT : BG_RT;
                    r.statusColor = FG_TEXT;
                }
            }
            if (!Double.isNaN(peak) && !Double.isNaN(price)) {
                double rt = (down ? peak - price : price - peak) / adr;
                if (!Double.isNaN(rt) && !Double.isInfinite(rt)) {
                    r.rt = num(rt, 2) + "*ADR";
                    r.rtBg = rt >= 3 ? BG_HOT : BG_RT;
                    r.rtColor = FG_TEXT;
                }
            }
        }

        if (!Double.isNaN(adrPips)) {
            r.adr = String.valueOf(Math.round(adrPips));
            r.adrBg = BG_SLATE;
            r.adrColor = FG_TEXT;
        }

        if (!Double.isNaN(high) && !Double.isNaN(low)) {
            double dr = (high - low) / pip;
            r.dr = num(dr, 1);
            boolean over = !Double.isNaN(adrPips) && dr > adrPips;
            r.drBg = over ? BG_OVER : BG_SLATE;
            r.drColor = FG_TEXT;
        }

        JSONArray path = s.optJSONArray("path");
        if (path != null) {
            double topMult = Double.NaN;
            String topSide = "";
            for (int i = 0; i < path.length(); i++) {
                JSONObject pe = path.optJSONObject(i);
                if (pe == null) continue;
                double m = dbl(pe, "mult");
                if (Double.isNaN(m)) continue;
                if (Double.isNaN(topMult) || m > topMult) {
                    topMult = m;
                    topSide = pe.optString("side", "");
                }
            }
            if (!Double.isNaN(topMult)) {
                r.lad = multText(topMult) + "x " + topSide;
                boolean x3 = topMult >= 3;
                r.ladBg = x3 ? BG_LAD_X3 : BG_LAD_ON;
                r.ladColor = x3 ? FG_DARK : FG_TEXT;
            }
        }
        return r;
    }

    /**
     * Builds the table from the saved compact payload (null = not fetched yet).
     * lastOk / lastTry are phone clock milliseconds, lastErr is the last fetch error.
     */
    static Tracker fromPayload(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        Tracker t = new Tracker();
        if (payload == null) {
            t.state = "NO DATA";
            t.stateBg = BG_GRAY;
            t.stateTextColor = FG_GRAY;
            t.message = "Waiting for first update\nOpen the app and tap Start live updates";
            t.footer = "Tap to open the /tracker dashboard";
            t.summaryLong = "No status yet.\n"
                    + (lastErr != null ? "Last fetch error: " + lastErr + "\n"
                    : "Last fetch: " + (lastTry > 0 ? timeSec(lastTry / 1000L) : "not yet") + "\n")
                    + "Tap Start live updates and keep internet on.";
            return t;
        }

        JSONObject d = null;
        try {
            d = new JSONObject(payload);
        } catch (Exception e) {
            d = null;
        }
        if (d == null || !d.optBoolean("ok", false)) {
            t.state = "ERROR";
            t.stateBg = BG_RED;
            t.stateTextColor = FG_RED;
            t.message = "Bad status reply" + (lastErr != null ? "\n" + lastErr : "");
            t.footer = "Last try " + timeSec(lastTry / 1000L);
            t.summaryLong = "Bad status reply" + (lastErr != null ? "\n" + lastErr : "");
            return t;
        }
        int pv = d.optInt("v", 0);
        if (pv != 0 && pv != PAYLOAD_V) {
            // v1.1 card payload in the cache: it has no table fields, fetch once more.
            t.state = "STALE";
            t.stateBg = BG_AMBER;
            t.stateTextColor = FG_AMBER;
            t.message = "Table needs fresh data\nTap SYNC to refresh";
            t.footer = "Tap SYNC to refresh";
            t.summaryLong = "Widget updated.\nTap SYNC on the widget to load the table data.";
            return t;
        }

        t.lastOk = lastOk;
        long nowSec = nowMs / 1000L;
        long payloadNow = d.optLong("now", 0);
        long lastRun = d.optLong("lastRun", 0);
        t.lastRun = lastRun;
        long ownAgeMs = lastOk > 0 ? nowMs - lastOk : Long.MAX_VALUE;
        boolean apiFresh = lastOk > 0 && ownAgeMs <= STALE_MS;
        long fetchSec = lastOk > 0 ? lastOk / 1000L : nowSec;
        long baseSec = payloadNow > 0 ? payloadNow : fetchSec;
        long cronAgeSec = lastRun > 0 ? (baseSec - lastRun) + Math.max(0L, nowSec - fetchSec) : -1;
        boolean cronFresh = lastRun > 0 && cronAgeSec <= CRON_STALE_SEC;
        boolean live = apiFresh && cronFresh;

        t.state = live ? "LIVE" : "STALE";
        t.stateBg = live ? BG_GREEN : BG_AMBER;
        t.stateTextColor = live ? FG_GREEN : FG_AMBER;

        String day = d.optString("day", "");
        if (day.length() == 0) day = fmt("yyyy-MM-dd", nowMs);
        int todayNum = dayNumber(day);

        JSONObject sm = d.optJSONObject("summary");
        t.threeXToday = integer(sm, "threeXToday");
        t.threeXWeek = integer(sm, "threeXWeek");
        t.liveEvents = integer(sm, "liveEvents");
        t.eventsToday = integer(sm, "eventsToday");

        JSONArray syms = d.optJSONArray("symbols");
        if (syms != null) {
            for (int i = 0; i < syms.length(); i++) {
                JSONObject s = syms.optJSONObject(i);
                if (s == null) continue;
                t.rows.add(rowFrom(s, todayNum));
            }
        }
        t.pairs = t.rows.size();

        if (t.rows.isEmpty()) {
            t.message = lastRun > 0
                    ? "No pairs selected\nPick pairs on the weekly alerts page"
                    : "Waiting for first tracker build";
            t.footer = lastRun > 0
                    ? "Run " + fmt("HH:mm", lastRun * 1000L) + " ET \u00b7 tap = /tracker"
                    : "No run yet \u00b7 tap = /tracker";
        } else if (lastRun > 0) {
            t.footer = "Run " + fmt("HH:mm", lastRun * 1000L) + " ET \u00b7 3x today " + t.threeXToday
                    + " \u00b7 week " + t.threeXWeek + " \u00b7 tap = /tracker";
        } else {
            t.footer = "No run yet \u00b7 tap = /tracker";
        }

        StringBuilder b = new StringBuilder();
        b.append("State: ").append(t.state);
        if (apiFresh) {
            b.append(" (checked ").append(rel(ownAgeMs)).append(" ago)");
        } else {
            b.append(" (no fresh status for ").append(lastOk > 0 ? rel(ownAgeMs) : "never")
                    .append("; limit 150 s)");
        }
        if (lastRun > 0) {
            long runAgeMs = Math.max(0L, nowSec - lastRun) * 1000L;
            b.append("\nTracker run: ").append(fullSec(lastRun)).append(" (").append(rel(runAgeMs)).append(" ago)");
        } else {
            b.append("\nTracker run: not yet");
        }
        b.append("\nPairs: ").append(t.pairs).append(" \u00b7 day ").append(day);
        b.append("\n3x ADR: today ").append(t.threeXToday).append(" \u00b7 this week ").append(t.threeXWeek);
        b.append("\nLive events: ").append(t.liveEvents).append(" \u00b7 events today ").append(t.eventsToday);
        b.append("\nLast fetch: ").append(lastErr == null ? "ok " + timeSec(fetchSec) : "error: " + lastErr);
        if (t.rows.isEmpty()) b.append("\n").append(t.message.replace("\n", " "));
        b.append("\nTap the widget to open /tracker. Tap SYNC on the widget to refresh now.");
        b.append("\nResearch logger only. No orders. Not financial advice.");
        t.summaryLong = b.toString();
        return t;
    }

    // ---------- widget mini card (v3.46: 2x2 square and other small sizes) ----------

    /** Mini card: below the full table minimum (220 x 230 dp). */
    static final float WIDGET_MINI_UNDER_W_DP = 220f;
    static final float WIDGET_MINI_UNDER_H_DP = 230f;
    /** 2x2 reference size (dp) and scale limits of the mini card. */
    static final float WIDGET_MINI_BASE_DP = 110f;
    static final float WIDGET_MINI_SC_MIN = 0.75f;
    static final float WIDGET_MINI_SC_MAX = 1.4f;
    /** Pair rows shown in the mini card (SYMBOL | PF H/L | DR). */
    static final int WIDGET_MINI_ROWS = 3;

    static boolean widgetIsMini(int wDp, int hDp) {
        return wDp < WIDGET_MINI_UNDER_W_DP || hDp < WIDGET_MINI_UNDER_H_DP;
    }

    /** Scale of the mini card: 1.0 at 2x2 (110 x 110 dp), clamp 0.75 - 1.4. */
    static float widgetMiniScale(int wDp, int hDp) {
        int w = wDp > 0 ? wDp : 110;
        int h = hDp > 0 ? hDp : 110;
        float sc = Math.min(w / WIDGET_MINI_BASE_DP, h / WIDGET_MINI_BASE_DP);
        if (sc < WIDGET_MINI_SC_MIN) sc = WIDGET_MINI_SC_MIN;
        if (sc > WIDGET_MINI_SC_MAX) sc = WIDGET_MINI_SC_MAX;
        return sc;
    }
}
