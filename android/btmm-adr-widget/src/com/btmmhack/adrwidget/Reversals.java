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
 * v3.77: Market Reversals dashboard widget model. Turns the /api/reversals
 * reply into the matrix SYMBOL | H1 | M15 | H8: one colored state cell per
 * watch-list pair and time frame, from the Market Reversal rule (the same
 * rule as the phone alerts: trailing rectangle, SHIFT when a candle closes
 * through it, RE-TEST when price comes back and closes beyond the break
 * close):
 *   UP 12p / DOWN 34p   current leg; pips from the last close to the break
 *                       edge of the trailing rectangle (no pips when there is
 *                       no rectangle yet)
 *   SHIFT S / SHIFT L   open reversal block, watched for a re-test
 *   RE-TEST S / RE-TEST L   re-test fired within the last 20 bars
 *   -                   no data
 * A failed block shows the current leg again (no SHIFT / RE-TEST cell).
 * Colors: same cell palette as the other BTMMHACK dashboard widgets (SHIFT
 * LONG blue, SHIFT SHORT red, RE-TEST yellow, UP dark blue, DOWN dark red).
 * Pure Java + org.json: no Android imports, so ReversalsJvmTest checks it.
 */
final class Reversals {
    static final int PAYLOAD_V = 1;
    static final String BASE_URL = "http://127.0.0.1:8787";
    /** Tap target: the alerts page (/) with the Market Reversal alerts. */
    static final String PAGE_URL = BASE_URL + "/";
    static final String[] TFS = {"H1", "M15", "H8"};
    static final long STALE_MS = Tracker.STALE_MS;
    static final long CRON_STALE_SEC = Tracker.CRON_STALE_SEC;
    static final int MINI_ROWS = Tracker.WIDGET_MINI_ROWS;

    // Cell colours (same palette as Tracker.java / Dash.java).
    static final int BG_SYMBOL = Tracker.BG_SYMBOL;
    static final int FG_SYM = Tracker.FG_SYM;
    static final int BG_NONE = Tracker.BG_OFF;
    static final int FG_NONE = Tracker.FG_OFF;
    static final int BG_UP = 0xFF24406E; // up leg (dark blue)
    static final int FG_UP = 0xFFCBDFFF;
    static final int BG_DOWN = 0xFF5A2634; // down leg (dark red)
    static final int FG_DOWN = 0xFFFFCDD6;
    static final int BG_SHIFT_LONG = 0xFF1E86E0; // SHIFT LONG: solid blue (same as Dash LOW fired)
    static final int BG_SHIFT_SHORT = 0xFFC0392B; // SHIFT SHORT: solid red
    static final int FG_SHIFT = 0xFFFFFFFF;
    static final int BG_RETEST = 0xFFF2C94C; // RE-TEST: solid yellow with dark text
    static final int FG_RETEST = Tracker.FG_DARK;
    static final int BG_STALE = Tracker.BG_AMBER;
    static final int FG_STALE = Tracker.FG_AMBER;
    static final int BG_LIVE = Tracker.BG_GREEN;
    static final int FG_LIVE = Tracker.FG_GREEN;
    static final int BG_OFF = Tracker.BG_RED;
    static final int BG_ERROR = Tracker.BG_RED;
    static final int BG_NODATA = Tracker.BG_GRAY;

    static final class Cell {
        String state = "none";
        String dir = "";
        int bars = 0;
        double zoneHi = Double.NaN;
        double zoneLo = Double.NaN;
        double breakClose = Double.NaN;
        double distPips = Double.NaN;
        String text = "\u2014";
        int bg = BG_NONE;
        int fg = FG_NONE;
    }

    static final class Row {
        String sym = "?";
        int symBg = BG_SYMBOL;
        int symColor = FG_SYM;
        final Cell[] cells = {new Cell(), new Cell(), new Cell()};
    }

    String state = "NO DATA";
    int stateBg = BG_NODATA;
    int stateTextColor = Tracker.FG_GRAY;
    String footer = "Tap to open the alerts page";
    String message = "Waiting for first update\nOpen the app and tap Start live updates";
    final List<Row> rows = new ArrayList<Row>();
    long lastRun = 0;

    private Reversals() {
    }

    // ---------- parsing ----------

    static Reversals fromPayload(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        Reversals r = new Reversals();
        if (payload == null || payload.length() == 0) {
            if (lastErr != null && lastErr.length() > 0) return error(r, lastErr);
            r.state = "NO DATA";
            r.stateBg = BG_NODATA;
            r.stateTextColor = Tracker.FG_GRAY;
            return r;
        }
        JSONObject d;
        try {
            d = new JSONObject(payload);
        } catch (Exception e) {
            return error(r, "Bad data");
        }
        if (!d.optBoolean("ok", false) || d.optInt("v", 0) != PAYLOAD_V) return error(r, "Bad data");
        return parse(r, d, lastOk, nowMs);
    }

    private static Reversals error(Reversals r, String err) {
        r.state = "ERROR";
        r.stateBg = BG_ERROR;
        r.stateTextColor = Tracker.FG_TEXT;
        r.message = "No reversals data yet\nOpen the app and tap Start live updates";
        return r;
    }

    private static Reversals parse(Reversals r, JSONObject d, long lastOk, long nowMs) {
        long lastRun = d.optLong("lastRun", 0);
        long nowSec = nowMs / 1000L;
        long payloadNow = d.optLong("now", 0);
        long ownAgeMs = lastOk > 0 ? nowMs - lastOk : Long.MAX_VALUE;
        boolean apiFresh = lastOk > 0 && ownAgeMs <= STALE_MS;
        long fetchSec = lastOk > 0 ? lastOk / 1000L : nowSec;
        long baseSec = payloadNow > 0 ? payloadNow : fetchSec;
        long cronAgeSec = lastRun > 0 ? (baseSec - lastRun) + Math.max(0L, nowSec - fetchSec) : -1;
        boolean cronFresh = lastRun > 0 && cronAgeSec <= CRON_STALE_SEC;
        boolean live = apiFresh && cronFresh;
        boolean off = d.optBoolean("alertsOff", false);
        r.lastRun = lastRun;

        if (!live) {
            r.state = "STALE";
            r.stateBg = BG_STALE;
            r.stateTextColor = FG_STALE;
        } else if (off) {
            r.state = "OFF";
            r.stateBg = BG_OFF;
            r.stateTextColor = Tracker.FG_TEXT;
        } else {
            r.state = "LIVE";
            r.stateBg = BG_LIVE;
            r.stateTextColor = FG_LIVE;
        }

        JSONArray arr = d.optJSONArray("rows");
        if (arr != null) {
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                Row row = new Row();
                String e8 = o.optString("e8", "");
                String name = o.optString("name", "");
                String sym = name.length() > 0 ? name : (e8.length() > 0 ? e8 : "?");
                row.sym = sym;
                JSONArray cs = o.optJSONArray("cells");
                for (int k = 0; k < 3; k++) {
                    JSONObject co = cs != null ? cs.optJSONObject(k) : null;
                    Cell c = row.cells[k];
                    if (co != null) {
                        c.state = co.optString("state", "none");
                        c.dir = co.optString("dir", "");
                        c.bars = co.optInt("bars", 0);
                        if (co.has("zoneHi") && !co.isNull("zoneHi")) c.zoneHi = co.optDouble("zoneHi", Double.NaN);
                        if (co.has("zoneLo") && !co.isNull("zoneLo")) c.zoneLo = co.optDouble("zoneLo", Double.NaN);
                        if (co.has("breakClose") && !co.isNull("breakClose")) c.breakClose = co.optDouble("breakClose", Double.NaN);
                        if (co.has("distPips") && !co.isNull("distPips")) c.distPips = co.optDouble("distPips", Double.NaN);
                    }
                    style(c);
                }
                r.rows.add(row);
            }
        }

        r.footer = footer(r.rows, d.optJSONObject("last"), lastRun);

        if (r.rows.isEmpty()) {
            r.message = "No pairs on the watch list\nPick pairs with the Pair Chart widget or on the alerts page";
        }
        return r;
    }

    /** Footer line: newest Market Reversal alert, else the last run time (ET), else the tap hint. */
    static String footer(List<Row> rows, JSONObject last, long lastRun) {
        if (rows == null || rows.isEmpty()) return "Tap to open the alerts page";
        String s = lastLine(last);
        if (s.length() > 0) return "Last: " + s + " \u00b7 tap = alerts";
        if (lastRun > 0) return "Run " + etTime(lastRun) + " ET \u00b7 tap = alerts";
        return "Tap to open the alerts page";
    }

    /** "GBPUSD H1 RE-TEST LONG" from the newest rev alert, or "" when there is none. */
    static String lastLine(JSONObject a) {
        if (a == null) return "";
        String kind = a.optString("kind", "");
        String dir = a.optString("dir", "");
        String tf = a.optString("tf", "");
        String name = a.optString("name", "");
        if (name.length() == 0) name = a.optString("e8", "");
        if (name.length() == 0 || kind.length() == 0) return "";
        String k = "retest".equals(kind) ? "RE-TEST" : ("shift".equals(kind) ? "SHIFT" : kind.toUpperCase(Locale.US));
        StringBuilder sb = new StringBuilder(name);
        if (tf.length() > 0) sb.append(' ').append(tf);
        sb.append(' ').append(k);
        if (dir.length() > 0) sb.append(' ').append(dir.toUpperCase(Locale.US));
        return sb.toString();
    }

    static String etTime(long sec) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
            return f.format(new Date(sec * 1000L));
        } catch (Exception e) {
            return "";
        }
    }

    // ---------- cell text, colors, primary TF ----------

    /** Pips text: whole number without decimals ("22"), else one decimal ("12.4"); "" for no value. */
    static String pipsText(double v) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "";
        double r = Math.round(v * 10.0) / 10.0;
        if (Math.abs(r - Math.rint(r)) < 1e-9) return String.valueOf((long) Math.rint(r));
        return String.format(Locale.US, "%.1f", r);
    }

    /** Short cell text: "-", "UP", "UP 12p", "DOWN 34p", "SHIFT S", "SHIFT L", "RE-TEST S", "RE-TEST L". */
    static String cellText(String state, String dir, double distPips) {
        if ("shift".equals(state)) {
            if ("SHORT".equals(dir)) return "SHIFT S";
            if ("LONG".equals(dir)) return "SHIFT L";
            return "SHIFT";
        }
        if ("retest".equals(state)) {
            if ("SHORT".equals(dir)) return "RE-TEST S";
            if ("LONG".equals(dir)) return "RE-TEST L";
            return "RE-TEST";
        }
        if ("up".equals(state) || "down".equals(state)) {
            String p = pipsText(distPips);
            return state.toUpperCase(Locale.US) + (p.length() > 0 ? " " + p + "p" : "");
        }
        return "\u2014";
    }

    private static void style(Cell c) {
        c.text = cellText(c.state, c.dir, c.distPips);
        if ("shift".equals(c.state)) {
            c.bg = "SHORT".equals(c.dir) ? BG_SHIFT_SHORT : BG_SHIFT_LONG;
            c.fg = FG_SHIFT;
        } else if ("retest".equals(c.state)) {
            c.bg = BG_RETEST;
            c.fg = FG_RETEST;
        } else if ("up".equals(c.state)) {
            c.bg = BG_UP;
            c.fg = FG_UP;
        } else if ("down".equals(c.state)) {
            c.bg = BG_DOWN;
            c.fg = FG_DOWN;
        } else {
            c.bg = BG_NONE;
            c.fg = FG_NONE;
        }
    }

    private static int cellScore(Cell c) {
        if ("retest".equals(c.state)) return 4;
        if ("shift".equals(c.state)) return 3;
        if ("up".equals(c.state) || "down".equals(c.state)) return 2;
        return 0;
    }

    /**
     * Time frame index (0 = H1, 1 = M15, 2 = H8) shown in the mini card:
     * the strongest cell of the pair (RE-TEST > SHIFT > UP / DOWN > none);
     * on a tie the newest signal wins, else the first time frame.
     */
    static int primary(Row r) {
        int best = 0;
        int bestScore = -1;
        int bestBars = Integer.MAX_VALUE;
        for (int i = 0; i < 3; i++) {
            Cell c = r.cells[i];
            int sc = cellScore(c);
            if (sc > bestScore || (sc == bestScore && sc >= 3 && c.bars < bestBars)) {
                best = i;
                bestScore = sc;
                bestBars = c.bars;
            }
        }
        return best;
    }
}
