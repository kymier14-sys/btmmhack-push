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
 * Builds the two pages of the 2 Page Dashboard widget from the public APIs:
 * page 1 HIGH LOW (High Low Alerts, GET /api/status: three level groups per
 * pair, last week high/low, last month high/low and the Asia 15m range
 * high/low, each with its ARMED / FIRED / BEYOND state) and page 2 PEAKS
 * (Peak Formations tracker, GET /api/tracker via Tracker.java). Same texts
 * and colours as the two live pages (/, /tracker) and the same cell style as
 * the 3x ADR widget (Market Maker dashboard look).
 *
 * v3.30: the state cells use the "new colours": CLEAR OFF (solid) ARMED deep
 * blue, FIRED red at a HIGH / blue at a LOW, BEYOND yellow; CLEAR ON
 * (see-through) ARMED clear, FIRED 50 % red / blue, BEYOND solid yellow, all
 * with black text and the dark card removed. A group whose alert switch is
 * OFF shows its 2 cells grey. The arrow cells change the page; the CLEAR
 * chip and the 3 switch cells live in DashWidgetProvider.
 *
 * v3.32: every 2 Page Dashboard widget shares one saved page (PREF_PAGE,
 * like the global BOX switch on the Pair Chart cards): an arrow tap on one
 * widget turns all of them to the same page. clampPage / flipPage hold the
 * page logic.
 *
 * Pure Java + org.json: no Android imports, so the logic can be checked on a
 * desktop JVM against live data.
 */
final class Dash {
    static final int PAGE_ALERTS = 0;
    static final int PAGE_TRACKER = 1;
    static final int PAGES = 2;
    // BTMMHACK phone server on this phone (127.0.0.1:8787, Termux service btmmhack-server; replaced the Cloudflare Worker on 2026-12-23).
    static final String BASE_URL = "http://127.0.0.1:8787";
    static final String[] TITLES = {"BTMM \u00b7 HIGH LOW", "BTMM \u00b7 PEAKS"};
    static final String[] PATHS = {"/", "/tracker"};
    /** Compact payload version of the High Low status cache. */
    static final int PAYLOAD_V = 2;
    /** The 3 level groups of page 1, in column order. */
    static final String[] GROUPS = {"week", "month", "asia"};
    /** The 2 sides of one level group, in cell order. */
    static final String[] SIDES = {"HIGH", "LOW"};
    /** SharedPreferences key: CLEAR chip (see-through look on / off), default off. */
    static final String PREF_CLEAR = "dash_clear_on";
    /** SharedPreferences key: one saved page shared by every 2 Page Dashboard widget (v3.32). */
    static final String PREF_PAGE = "dash_page";
    /** The 3 states of a level cell. */
    static final String ST_ARMED = "ARMED";
    static final String ST_FIRED = "FIRED";
    static final String ST_BEYOND = "BEYOND";

    // Cell colours (same palette as Tracker.java).
    static final int BG_SLATE = Tracker.BG_SLATE;
    static final int BG_SYMBOL = Tracker.BG_SYMBOL;
    static final int BG_OFF = Tracker.BG_OFF;
    static final int BG_RT = Tracker.BG_RT;
    static final int BG_HOT = Tracker.BG_HOT;
    static final int BG_GREEN = Tracker.BG_GREEN;
    static final int BG_RED = Tracker.BG_RED;
    static final int BG_AMBER = Tracker.BG_AMBER;
    static final int BG_GRAY = Tracker.BG_GRAY;
    static final int BG_DEEP = Tracker.BG_LAD_ON; // #1F5AA8
    static final int FG_TEXT = Tracker.FG_TEXT;
    static final int FG_SYM = Tracker.FG_SYM;
    static final int FG_OFF = Tracker.FG_OFF;
    static final int FG_DARK = Tracker.FG_DARK;
    static final int FG_GRAY = Tracker.FG_GRAY;
    static final int FG_GREEN = Tracker.FG_GREEN;
    static final int FG_AMBER = Tracker.FG_AMBER;
    static final int FG_RED = Tracker.FG_RED;

    // High Low state colours (v3.30, the "new colours"). ARGB.
    static final int FG_BLACK = 0xFF12161D;          // text on clear / 50 % / yellow
    static final int FG_WHITE = 0xFFFFFFFF;          // text on solid red / blue
    static final int BG_ARMED = 0xFF1F5AA8;          // CLEAR OFF: solid deep blue
    static final int BG_FIRED_HI = 0xFFC0392B;       // CLEAR OFF: solid red (fired at a HIGH)
    static final int BG_FIRED_LO = 0xFF1E86E0;       // CLEAR OFF: solid blue (fired at a LOW)
    static final int BG_FIRED_HI_CLEAR = 0x80C0392B; // CLEAR ON: 50 % red
    static final int BG_FIRED_LO_CLEAR = 0x801E86E0; // CLEAR ON: 50 % blue
    static final int BG_BEYOND = 0xFFF2C94C;         // solid yellow (both modes)
    static final int BG_NONE = 0x00000000;           // CLEAR ON ARMED: no fill (wallpaper shows)
    static final int BG_OFF_SOLID = 0xFF3D4B5C;      // switch OFF, CLEAR OFF: grey cell
    static final int FG_OFF_SOLID = 0xFF9FB0C4;      // switch OFF, CLEAR OFF: grey text
    static final int FG_OFF_CLEAR = 0xFF55677C;      // switch OFF / no state, CLEAR ON: grey text
    // Switch cells and the CLEAR chip.
    static final int BG_SW_ON = 0xFF2E9E44;          // green
    static final int BG_SW_OFF = 0xFF55677C;         // grey
    static final int FG_SW = 0xFFF4F8FC;
    /** Footer text colour on page 1: normal on the dark card, dark slate on the wallpaper (CLEAR ON). */
    static final int FG_FOOTER = 0xFF9DB2CC;
    static final int FG_FOOTER_CLEAR = 0xFFF1EEFF; // v3.66 webcard theme: light footer text

    private Dash() {}

    static String title(int page) {
        return TITLES[((page % PAGES) + PAGES) % PAGES];
    }

    static String url(int page) {
        return BASE_URL + PATHS[((page % PAGES) + PAGES) % PAGES];
    }

    /** Page number clamped to a real page (0 or 1). */
    static int clampPage(int page) {
        return page < 0 || page >= PAGES ? 0 : page;
    }

    /** Page after an arrow tap: dir >= 0 = next, else previous. */
    static int flipPage(int page, int dir) {
        int p = clampPage(page);
        return dir >= 0 ? (p + 1) % PAGES : (p + PAGES - 1) % PAGES;
    }

    private static String fmt(String pattern, long ms) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
        return f.format(new Date(ms));
    }

    /** Clock time "HH:mm ET" (Eastern Time, America/New_York). */
    static String timeHM(long sec) {
        return sec > 0 ? fmt("HH:mm", sec * 1000L) + " ET" : "-";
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

    private static String str(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return "";
        String s = o.optString(k, "");
        return s == null ? "" : s.trim();
    }

    private static String upper(String s) {
        return s == null ? "" : s.toUpperCase(Locale.US);
    }

    private static String priceText(JSONObject o, String k, int prec) {
        double v = dbl(o, k);
        if (Double.isNaN(v) || Double.isInfinite(v)) return "-";
        if (prec < 0) prec = 0;
        if (prec > 8) prec = 8;
        return String.format(Locale.US, "%." + prec + "f", v);
    }

    /** Same as the page: 12 -> "12", 12.5 -> "12.5", with a "+" sign for zero and up. */
    static String distText(double v) {
        double r = Math.round(v * 10.0) / 10.0;
        String s;
        if (Math.abs(r - Math.rint(r)) < 1e-9) s = String.valueOf((long) Math.rint(r));
        else s = String.format(Locale.US, "%.1f", r);
        return (r >= 0 ? "+" : "") + s;
    }

    // ------------------------------------------------------------------
    // Compact payloads (only what the widget shows)
    // ------------------------------------------------------------------

    /**
     * Keeps only what page 1 shows from the /api/status reply: the 3 alert
     * switches and, per pair, its name and the 3 level groups with their
     * HIGH / LOW state words. high / low prices are kept for completeness.
     */
    static JSONObject compactStatus(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        c.put("v", PAYLOAD_V);
        c.put("ok", true);
        c.put("now", d.optLong("now", 0));
        c.put("lastRun", d.optLong("lastRun", 0));
        JSONObject sw = d.optJSONObject("switches");
        JSONObject csw = new JSONObject();
        for (int g = 0; g < GROUPS.length; g++) csw.put(GROUPS[g], sw == null ? true : sw.optBoolean(GROUPS[g], true));
        c.put("switches", csw);
        JSONArray out = new JSONArray();
        JSONArray syms = d.optJSONArray("symbols");
        if (syms != null) {
            for (int i = 0; i < syms.length(); i++) {
                JSONObject s = syms.optJSONObject(i);
                if (s == null) continue;
                JSONObject t = new JSONObject();
                String name = str(s, "name");
                String e8 = str(s, "e8");
                t.put("name", name.length() > 0 ? name : (e8.length() > 0 ? e8 : "?"));
                t.put("e8", e8);
                t.put("prec", s.optInt("prec", 2));
                t.put("pip", val(s, "pip"));
                t.put("price", val(s, "price"));
                JSONObject lv = s.optJSONObject("levels");
                JSONObject cl = new JSONObject();
                for (int g = 0; g < GROUPS.length; g++) {
                    JSONObject l = lv == null ? null : lv.optJSONObject(GROUPS[g]);
                    JSONObject o = new JSONObject();
                    o.put("high", l == null ? JSONObject.NULL : val(l, "high"));
                    o.put("low", l == null ? JSONObject.NULL : val(l, "low"));
                    o.put("hiState", l == null ? "" : upper(str(l, "hiState")));
                    o.put("loState", l == null ? "" : upper(str(l, "loState")));
                    cl.put(GROUPS[g], o);
                }
                t.put("levels", cl);
                out.put(t);
            }
        }
        c.put("symbols", out);
        return c;
    }

    /** The 3 alert switches stored in a compact status payload: {week, month, asia}. All true when missing. */
    static boolean[] switchesOf(String payload) {
        boolean[] out = {true, true, true};
        if (payload == null) return out;
        try {
            JSONObject d = new JSONObject(payload);
            JSONObject sw = d.optJSONObject("switches");
            if (sw != null) for (int g = 0; g < GROUPS.length; g++) out[g] = sw.optBoolean(GROUPS[g], true);
        } catch (Exception ignored) {
            // Keep all switches on.
        }
        return out;
    }

    // ------------------------------------------------------------------
    // Page 1: High Low Alerts (from /api/status)
    // ------------------------------------------------------------------

    /** One state cell of a pair row: the state word and its two colours. */
    static final class StateCell {
        String text = "-";
        int bg = BG_OFF;
        int fg = FG_OFF;
    }

    static final class AlertsRow {
        String sym = "-";
        int symBg = BG_SYMBOL;
        int symColor = FG_SYM;
        // 6 state cells: [week HIGH, week LOW, month HIGH, month LOW, asia HIGH, asia LOW]
        final StateCell[] cells = new StateCell[6];
        AlertsRow() {
            for (int i = 0; i < cells.length; i++) cells[i] = new StateCell();
        }
    }

    static final class Alerts {
        String state = "NO DATA";
        int stateBg = BG_GRAY;
        int stateColor = FG_GRAY;
        String footer = "Page 1/2 \u00b7 tap = /";
        String message = "Waiting for first update\nOpen the app and tap Start live updates";
        boolean live = false;
        /** Alert switches from the server: last week, last month, Asia 15m. */
        boolean swWeek = true;
        boolean swMonth = true;
        boolean swAsia = true;
        /** CLEAR chip: true = see-through look (used when the payload was parsed). */
        boolean clearOn = false;
        String summaryLong = "";
        final List<AlertsRow> rows = new ArrayList<AlertsRow>();
    }

    /**
     * ARMED / FIRED / BEYOND cell colours. side "HIGH" or "LOW"; clearOn = the
     * CLEAR chip (see-through look); groupOn = the alert switch of that level.
     * Returns {background, text} as ARGB ints.
     *   CLEAR ON : ARMED clear + black text; FIRED 50 % red (HIGH) / blue (LOW)
     *              + black text; BEYOND solid yellow + black text.
     *   CLEAR OFF: ARMED solid deep blue + light text; FIRED solid red (HIGH) /
     *              blue (LOW) + white text; BEYOND solid yellow + black text.
     * Switch OFF or no state: grey (clear + grey text when CLEAR ON, grey cell
     * when CLEAR OFF).
     */
    static int[] stateCell(String state, String side, boolean clearOn, boolean groupOn) {
        String s = upper(state);
        boolean known = ST_ARMED.equals(s) || ST_FIRED.equals(s) || ST_BEYOND.equals(s);
        if (!known || !groupOn) {
            return clearOn ? new int[]{BG_NONE, FG_OFF_CLEAR} : new int[]{BG_OFF_SOLID, FG_OFF_SOLID};
        }
        if (ST_BEYOND.equals(s)) return new int[]{BG_BEYOND, FG_BLACK};
        if (ST_FIRED.equals(s)) {
            boolean high = "HIGH".equals(upper(side));
            if (clearOn) return new int[]{high ? BG_FIRED_HI_CLEAR : BG_FIRED_LO_CLEAR, FG_BLACK};
            return new int[]{high ? BG_FIRED_HI : BG_FIRED_LO, FG_WHITE};
        }
        // ARMED
        if (clearOn) return new int[]{BG_NONE, FG_BLACK};
        return new int[]{BG_ARMED, FG_SYM};
    }

    private static AlertsRow alertsRow(JSONObject s, boolean clearOn, boolean[] swOn) {
        AlertsRow r = new AlertsRow();
        String name = str(s, "name");
        if (name.length() == 0) name = str(s, "e8");
        r.sym = name.length() == 0 ? "?" : name;
        JSONObject levels = s.optJSONObject("levels");
        for (int g = 0; g < GROUPS.length; g++) {
            JSONObject lv = levels == null ? null : levels.optJSONObject(GROUPS[g]);
            for (int side = 0; side < 2; side++) {
                String st = lv == null ? "" : upper(str(lv, side == 0 ? "hiState" : "loState"));
                if (!ST_ARMED.equals(st) && !ST_FIRED.equals(st) && !ST_BEYOND.equals(st)) st = "";
                StateCell c = r.cells[g * 2 + side];
                c.text = st.length() == 0 ? "-" : st;
                int[] col = stateCell(st, SIDES[side], clearOn, swOn[g]);
                c.bg = col[0];
                c.fg = col[1];
            }
        }
        return r;
    }

    /**
     * Builds the HIGH LOW page from the saved compact /api/status payload
     * (CLEAR chip off). lastOk / lastTry are phone clock milliseconds, lastErr
     * is the last fetch error.
     */
    static Alerts alertsFrom(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        return alertsFrom(payload, lastOk, lastTry, lastErr, nowMs, false);
    }

    /**
     * Builds the HIGH LOW page from the saved compact /api/status payload.
     * clearOn = the CLEAR chip (true = see-through state cells).
     */
    static Alerts alertsFrom(String payload, long lastOk, long lastTry, String lastErr, long nowMs, boolean clearOn) {
        Alerts a = new Alerts();
        a.clearOn = clearOn;
        if (payload == null) {
            a.state = "NO DATA";
            a.summaryLong = "No status yet.\n"
                    + (lastErr != null ? "Last fetch error: " + lastErr + "\n"
                    : "Last fetch: " + (lastTry > 0 ? timeHM(lastTry / 1000L) : "not yet") + "\n")
                    + "Tap Start live updates and keep internet on.";
            return a;
        }
        JSONObject d = null;
        try {
            d = new JSONObject(payload);
        } catch (Exception e) {
            d = null;
        }
        if (d == null || !d.optBoolean("ok", false)) {
            a.state = "ERROR";
            a.stateBg = BG_RED;
            a.stateColor = FG_RED;
            a.message = "Bad status reply" + (lastErr != null ? "\n" + lastErr : "");
            a.footer = "Page 1/2 \u00b7 last try " + timeHM(lastTry / 1000L) + " \u00b7 tap = /";
            a.summaryLong = a.message;
            return a;
        }
        int pv = d.optInt("v", 0);
        if (pv != 0 && pv != PAYLOAD_V) {
            a.state = "STALE";
            a.stateBg = BG_AMBER;
            a.stateColor = FG_AMBER;
            a.message = "Alerts need fresh data\nTap SYNC to refresh";
            a.footer = "Page 1/2 \u00b7 tap SYNC to refresh \u00b7 tap = /";
            a.summaryLong = "Tap SYNC to load fresh High Low Alerts data.";
            return a;
        }

        JSONObject sw = d.optJSONObject("switches");
        a.swWeek = sw == null ? true : sw.optBoolean("week", true);
        a.swMonth = sw == null ? true : sw.optBoolean("month", true);
        a.swAsia = sw == null ? true : sw.optBoolean("asia", true);
        boolean[] swOn = {a.swWeek, a.swMonth, a.swAsia};
        boolean allOff = !a.swWeek && !a.swMonth && !a.swAsia;

        long lastRun = d.optLong("lastRun", 0);
        long nowSec = nowMs / 1000L;
        long payloadNow = d.optLong("now", 0);
        long ownAgeMs = lastOk > 0 ? nowMs - lastOk : Long.MAX_VALUE;
        boolean apiFresh = lastOk > 0 && ownAgeMs <= Tracker.STALE_MS;
        long fetchSec = lastOk > 0 ? lastOk / 1000L : nowSec;
        long baseSec = payloadNow > 0 ? payloadNow : fetchSec;
        long cronAgeSec = lastRun > 0 ? (baseSec - lastRun) + Math.max(0L, nowSec - fetchSec) : -1;
        boolean cronFresh = lastRun > 0 && cronAgeSec <= Tracker.CRON_STALE_SEC;
        boolean live = apiFresh && cronFresh;
        a.live = live;

        if (!live) {
            a.state = "STALE";
            a.stateBg = BG_AMBER;
            a.stateColor = FG_AMBER;
        } else if (allOff) {
            a.state = "OFF";
            a.stateBg = BG_RED;
            a.stateColor = FG_TEXT;
        } else {
            a.state = "LIVE";
            a.stateBg = BG_GREEN;
            a.stateColor = FG_GREEN;
        }

        JSONArray syms = d.optJSONArray("symbols");
        if (syms != null) {
            for (int i = 0; i < syms.length(); i++) {
                JSONObject s = syms.optJSONObject(i);
                if (s == null) continue;
                a.rows.add(alertsRow(s, clearOn, swOn));
            }
        }

        if (a.rows.isEmpty()) {
            a.message = lastRun > 0
                    ? "No pairs selected\nPick pairs on the High Low Alerts page"
                    : "Waiting for first check";
            a.footer = lastRun > 0
                    ? "Page 1/2 \u00b7 no pairs \u00b7 tap = /"
                    : "Page 1/2 \u00b7 waiting for first check \u00b7 tap = /";
        } else if (lastRun > 0) {
            a.footer = "Page 1/2 \u00b7 " + timeHM(lastRun) + " \u00b7 tap = /";
        } else {
            a.footer = "Page 1/2 \u00b7 no run yet \u00b7 tap = /";
        }

        StringBuilder b = new StringBuilder();
        b.append("High Low Alerts: ").append(a.state).append(live ? " (fresh)" : " (stale)");
        b.append("\nSwitches: last week ").append(a.swWeek ? "ON" : "OFF")
                .append(" \u00b7 last month ").append(a.swMonth ? "ON" : "OFF")
                .append(" \u00b7 Asia 15m ").append(a.swAsia ? "ON" : "OFF");
        if (lastRun > 0) b.append("\nLast check: ").append(timeHM(lastRun));
        b.append("\nPairs: ").append(a.rows.size());
        b.append("\nLast fetch: ").append(lastErr == null ? "ok " + timeHM(fetchSec) : "error: " + lastErr);
        b.append("\nTap the widget to open /. Tap SYNC to refresh now.");
        b.append("\nResearch logger only. No orders. Not financial advice.");
        a.summaryLong = b.toString();
        return a;
    }

    // ---------- mini card (v3.46: 2x2 square and other small sizes) ----------

    /** Mini card: below the full table minimum (240 x 230 dp). */
    static final float MINI_UNDER_W_DP = 240f;
    static final float MINI_UNDER_H_DP = 230f;
    /** 2x2 reference size (dp) and scale limits of the mini card. */
    static final float MINI_BASE_DP = 110f;
    static final float MINI_SC_MIN = 0.75f;
    static final float MINI_SC_MAX = 1.4f;
    /** Rows shown in the mini card (both pages). */
    static final int MINI_ROWS = 3;

    static boolean isMini(int wDp, int hDp) {
        return wDp < MINI_UNDER_W_DP || hDp < MINI_UNDER_H_DP;
    }

    /** Scale of the mini card: 1.0 at 2x2 (110 x 110 dp), clamp 0.75 - 1.4. */
    static float miniScale(int wDp, int hDp) {
        int w = wDp > 0 ? wDp : 110;
        int h = hDp > 0 ? hDp : 110;
        float sc = Math.min(w / MINI_BASE_DP, h / MINI_BASE_DP);
        if (sc < MINI_SC_MIN) sc = MINI_SC_MIN;
        if (sc > MINI_SC_MAX) sc = MINI_SC_MAX;
        return sc;
    }

    /**
     * v3.46: one summary cell for a level group of an alert row in the mini card
     * (group 0 = week, 1 = month, 2 = Asia). It shows the strongest state of the
     * HIGH and LOW cells of that group: FIRED (HIGH first) > BEYOND > ARMED >
     * the off / no-state cell (HIGH). The colours of the chosen cell are kept.
     */
    static StateCell groupCell(AlertsRow r, int g) {
        if (r == null || g < 0 || g >= 3) return new StateCell();
        StateCell hi = r.cells[g * 2];
        StateCell lo = r.cells[g * 2 + 1];
        if (ST_FIRED.equals(hi.text)) return hi;
        if (ST_FIRED.equals(lo.text)) return lo;
        if (ST_BEYOND.equals(hi.text)) return hi;
        if (ST_BEYOND.equals(lo.text)) return lo;
        if (ST_ARMED.equals(hi.text)) return hi;
        if (ST_ARMED.equals(lo.text)) return lo;
        return hi;
    }

    /** Footer of the PEAKS page (same numbers as the 3x ADR widget footer). */
    static String trackerFooter(Tracker t) {
        if (t.rows.isEmpty()) {
            return t.lastRun > 0 ? "Page 2/2 \u00b7 no pairs \u00b7 tap = /tracker"
                    : "Page 2/2 \u00b7 waiting for first build \u00b7 tap = /tracker";
        }
        if (t.lastRun > 0) {
            return "Page 2/2 \u00b7 " + timeHM(t.lastRun) + " \u00b7 3x today " + t.threeXToday
                    + " \u00b7 week " + t.threeXWeek + " \u00b7 tap = /tracker";
        }
        return "Page 2/2 \u00b7 no run yet \u00b7 tap = /tracker";
    }
}
