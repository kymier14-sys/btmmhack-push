package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;

/**
 * Data for the Pair Chart widget. One widget has four time frames (tap the
 * blue time frame chip on the card to cycle H1 -> M15 -> H8 -> M1), all
 * served by GET /api/charts (v8):
 *   - H1 last-week box card: hourly (H1) candles of last week and this week
 *     and the last-week box (high and low of last week's H1 candles). The
 *     week runs from Sunday 00:00 UTC to Sunday 00:00 UTC.
 *   - H8 last-month box card: 8-hour candles (00:00, 08:00, 16:00 UTC) of
 *     last month and this month and the last-month box (high and low of last
 *     month's H8 candles). Months are UTC calendar months.
 *   - M15 Asia range card (back in v3.18): 15-minute candles of the last 48
 *     hours (192 candles, ending at the newest candle) and a gold box on each
 *     Asia range (UTC day 00:00-07:00 = 19:00-02:00 ET): today's forming box,
 *     the day before in full, an older box clipped at the left edge.
 *   - M1 card: 1-minute candles of the last 2 hours and a gold box on the
 *     first half hour of each hour (HH:00-HH:30 UTC), up to 3 boxes.
 * The M5 card was removed (v3.14). The M15 chart fields (m15, m15From,
 * m15UpdatedAt) are optional on the wire: an older server sends none and the
 * M15 card then shows a message.
 * The M1 card is charts only: no alerts. Plus the live price from the saved
 * tracker payload and the live spread (ask - bid) from the E8 terminal ticks
 * (bid / ask fields of /api/charts). Pure Java + org.json, so the logic can be
 * checked on a desktop JVM against live data.
 */
final class ChartData {
    static final int V = 8;
    /** Built UTC seconds a chart may age before the state cell shows STALE. */
    static final long STALE_AFTER_SEC = Tracker.CRON_STALE_SEC;
    /** Length of one H1 candle, one H8 candle, one M1 candle, one day and one week. */
    static final long H1_SEC = 3600L;
    static final long H8_SEC = 28800L;
    static final long M1_SEC = 60L;
    static final long M15_SEC = 900L;
    static final long DAY_SEC = 86400L;
    static final long WEEK_SEC = 604800L;
    /** M15 Asia card: 48-hour window (192 fifteen-minute slots), Asia box = UTC day 00:00-07:00 (19:00-02:00 ET). */
    static final int M15_SLOTS = 192;
    static final long ASIA_END_SEC = 7 * 3600L;
    /** M1 card: 2-hour window, box = first 30 minutes of each hour, 120 one-minute slots. */
    static final long SHORT_WIN_SEC = 7200L;
    static final long M1_BOX_SEC = 1800L;
    static final int M1_SLOTS = 120;
    /** Dashed high/low extension slots right of a gold box (M1 card). */
    static final int EXT_SLOTS = 5;
    /**
     * Time frame of one Pair Chart widget: H1 (1), M15 (3, Asia range card,
     * back in v3.18), H8 (2) and M1 (4). The M5 time frame (3) was removed
     * (v3.14).
     */
    static final int TF_H1 = 1;
    static final int TF_H8 = 2;
    static final int TF_M15 = 3;
    static final int TF_M1 = 4;
    static final String TF_LABEL_H1 = "H1";
    static final String TF_LABEL_H8 = "H8";
    static final String TF_LABEL_M15 = "M15";
    static final String TF_LABEL_M1 = "M1";
    static final String SPAN_H1 = "2 weeks";
    static final String SPAN_H8 = "2 months";
    static final String SPAN_M15 = "48 hours";
    static final String SPAN_SHORT = "2 hours";
    static final String FOOTER_H1 = "Last week";
    static final String FOOTER_H8 = "Last month";
    static final String FOOTER_M15 = "Asia 19:00\u201302:00 ET";
    static final String FOOTER_M1 = "First 30 min";
    /** Footer line of the Pair Chart card when the boxes of this card are off (v3.29; tap hint updated in v3.33). */
    static final String FOOTER_BOXES_OFF = "Boxes off \u00b7 1 tap BOX = this card \u00b7 2 taps = all cards";
    static final String RULES = "Read only research chart. The Pair Chart widget has four time frames; tap the blue time frame chip (H1, M15, H8 or M1) on the card to change it. H1 card: hourly candles of last week and this week (UTC weeks: Sunday 00:00 UTC to Sunday 00:00 UTC) come from E8 through the phone server; the gold box is last week's range (high and low of last week's H1 candles). M15 card (Asia range): 15-minute candles of the last 48 hours (192 candles, ending at the newest candle); the gold boxes are the Asia ranges (19:00-02:00 ET, 00:00-07:00 UTC): today's box grows with the newest candle and its high and low run on the right axis with dashed lines, the day before shows in full with its H and L inside the box, an older box is clipped at the left edge. H8 card: 8-hour candles (00:00, 08:00, 16:00 UTC, built on the server from 1-hour candles) of last month and this month (UTC calendar months); the gold box is last month's range (high and low of last month's H8 candles). M1 card: 1-minute candles of the last 2 hours, ending at the newest candle; the gold box is the first half hour of each hour (HH:00-HH:30 UTC, up to 3 boxes in the window) with the same dashed high and low extension lines. The M15 and M1 cards are charts only: no alerts. Candle time labels on the chart are Eastern Time (ET). The bottom button panel changes the chart type: the blue button cycles Candles, Renko, Range and P&F (tap = next type); the arrows step the brick / range / box size in pips (hidden on Candles). Renko, Range and P&F are drawn from the candles of the card time frame (H1 = hourly, M15 = 15-minute, H8 = 8-hour, M1 = 1-minute) and have no time axis: the gold last-week / last-month band runs across the plot instead of the box, and the time labels and the boxes are left out. Two chips at the right end of the bottom panel (v3.29): MP = Master Pattern (look B) on / off; v3.49: ONE global switch for all Pair Chart cards (a tap on the MP chip of any Pair Chart full card turns the Master Pattern on or off for every Pair Chart full and mini card: the full cards show the grey box, the orange sensitive line and the orange price tag, and the mini cards show look M3, the grey contraction box and an orange dot on the right edge at the sensitive level, no line across the chart; the Pattern Agent card has an MP cell with the sensitive level of the newest confirmed box, a grey dash when there is none); BOX = the gold range boxes: 1 tap = on / off for this card only, 2 quick taps = on / off for all Pair Chart cards (off when every card already shows boxes, else on); blue = on, grey = off (default on); mini cards follow the all-cards choice; the footer says Boxes off when the boxes of this card are hidden. Mini cards (v3.50) draw real candles: the newest candle slots that fit (each at least 2.6 dp wide: about 25 on a 1x1 card, up to 48 on a 2x2 card), wick and body in the same blue / red as the full cards, instead of the old close line; the gold band and the Master Pattern box are clipped to the visible candles. Master Pattern box-count chip (v3.51): a chip right of MP on the Pair Chart full card reads MP 1 to MP 6 and sets how many Master Pattern boxes are drawn, from the OLDEST to the newest: MP 1 = the first (oldest) box only, MP 2 = the two oldest boxes, MP 3 = the three oldest, and so on to MP 6 = up to six boxes oldest to newest; the tap after MP 6 goes back to MP 1 (the oldest box, not the newest). When a chart has fewer boxes than the chip number, all boxes are drawn. ONE global setting for all Pair Chart cards (full + mini; blue when MP is on, grey when MP is off); mini cards draw the first boxes in the same order that touch their visible candle window. Master Pattern keeps the last 6 boxes (was 5). Not financial advice.";

    /** Watchlist used by the pair picker until the first /api/charts reply (same 12 pairs as the alerts page). */
    static final String[] FALLBACK_E8 = {
            "GBPAUD", "GBPCAD", "GBPCHF", "GBPJPY", "GBPNZD", "GBPUSD",
            "DAX", "DOW", "NSDQ", "SP", "WTI", "BTCUSD"
    };
    static final String[] FALLBACK_NAME = {
            "GBPAUD", "GBPCAD", "GBPCHF", "GBPJPY", "GBPNZD", "GBPUSD",
            "GER30", "US30", "NAS100", "SPX", "WTI", "BTCUSD"
    };

    private ChartData() {}

    /** Time frame label of the chip: "H1", "M15", "H8" or "M1". */
    static String tfLabel(int tf) {
        if (tf == TF_H8) return TF_LABEL_H8;
        if (tf == TF_M15) return TF_LABEL_M15;
        if (tf == TF_M1) return TF_LABEL_M1;
        return TF_LABEL_H1;
    }

    /** Next time frame of the tap / slide up: H1 -> M15 -> H8 -> M1 -> H1. */
    static int nextTf(int tf) {
        if (tf == TF_H1) return TF_M15;
        if (tf == TF_M15) return TF_H8;
        if (tf == TF_H8) return TF_M1;
        return TF_H1;
    }

    /** Previous time frame of a slide down: H1 -> M1 -> H8 -> M15 -> H1. */
    static int prevTf(int tf) {
        if (tf == TF_M15) return TF_H1;
        if (tf == TF_H8) return TF_M15;
        if (tf == TF_M1) return TF_H8;
        return TF_M1;
    }

    /** Time frame after a vertical slide on a floating Pair Chart card: dir > 0 = next (slide up), dir < 0 = previous (slide down). */
    static int stepTf(int tf, int dir) {
        if (dir > 0) return nextTf(tf);
        if (dir < 0) return prevTf(tf);
        return tf;
    }

    /** Footer base text of the time frame: "Last week", "Asia 19:00-02:00 ET", "Last month" or "First 30 min". */
    static String footerBase(int tf) {
        if (tf == TF_H8) return FOOTER_H8;
        if (tf == TF_M15) return FOOTER_M15;
        if (tf == TF_M1) return FOOTER_M1;
        return FOOTER_H1;
    }

    /** Readable name of an E8 symbol (like the FxBlue card titles: GBP/USD). */
    static String displayName(String e8) {
        if (e8 == null) return "?";
        if (e8.equals("DAX")) return "Germany 40";
        if (e8.equals("DOW")) return "US 30";
        if (e8.equals("NSDQ")) return "US Tech 100";
        if (e8.equals("SP")) return "S&P 500";
        if (e8.equals("WTI")) return "WTI Crude Oil";
        if (e8.equals("BTCUSD")) return "Bitcoin";
        if (e8.equals("NIKKEI")) return "Japan 225";
        if (e8.equals("ASX")) return "Australia 200";
        if (e8.equals("BRENT")) return "Brent Crude Oil";
        if (e8.equals("XAUUSD")) return "Gold";
        if (e8.equals("XAGUSD")) return "Silver";
        if (e8.length() == 6 && e8.endsWith("USD") || e8.length() == 6 && isFx(e8)) {
            return e8.substring(0, 3) + "/" + e8.substring(3);
        }
        return e8;
    }

    private static boolean isFx(String e8) {
        String[] fx = {"AUD", "CAD", "CHF", "EUR", "GBP", "JPY", "NZD", "USD"};
        String a = e8.substring(0, 3);
        String b = e8.substring(3);
        boolean okA = false, okB = false;
        for (String c : fx) {
            if (c.equals(a)) okA = true;
            if (c.equals(b)) okB = true;
        }
        return okA && okB;
    }

    private static Object val(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return JSONObject.NULL;
        Object v = o.opt(k);
        return v == null ? JSONObject.NULL : v;
    }

    /** One candle (open time, epoch seconds UTC; bucket aligned). */
    static final class Candle {
        long t;
        double o, h, l, c;
    }

    static final class Pair {
        String e8 = "?";
        String name = "?";
        String display = "?";
        int prec = 2;
        double pip = 1;
        // Live bid/ask of the E8 terminal ticks (bid / ask fields of /api/charts).
        boolean hasSpread = false;
        double spread = 0; // ask - bid, in pips
        // H1 last-week box card
        long weekStart = 0; // Sunday 00:00 UTC of this week, epoch seconds
        long from = 0; // weekStart - 7 days: start of the chart window (last week)
        boolean hasBox = false; // last-week high and low present
        double boxH, boxL;
        long updatedAt = 0;
        final List<Candle> h1 = new ArrayList<Candle>(); // last week + this week, sorted by time
        // H8 last-month box card
        long monthStart = 0; // 1st of this month 00:00 UTC, epoch seconds
        long monthFrom = 0; // 1st of last month 00:00 UTC: start of the chart window
        boolean hasH8Box = false; // last-month high and low present
        double h8BoxH, h8BoxL;
        long h8UpdatedAt = 0;
        final List<Candle> h8 = new ArrayList<Candle>(); // last month + this month, sorted by time
        // M15 Asia range card: last 48 hours of 15-minute candles (192 slots)
        long m15From = 0; // start of the 48-hour window, epoch seconds
        long m15UpdatedAt = 0;
        final List<Candle> m15 = new ArrayList<Candle>();
        // M1 card: last 2 hours of 1-minute candles + first-half-hour boxes
        long m1From = 0; // start of the 2-hour window, epoch seconds
        long shortUpdatedAt = 0;
        final List<Candle> m1 = new ArrayList<Candle>();
        final List<Box> m1Boxes = new ArrayList<Box>();
    }

    /** Gold box of the M1 card: the first half hour of one hour (from = HH:00 UTC). */
    static final class Box {
        long from;
        double high, low;
    }

    /** Candles of the time frame (live list, do not change). */
    static List<Candle> candlesOf(Pair p, int tf) {
        if (p == null) return new ArrayList<Candle>();
        if (tf == TF_H8) return p.h8;
        if (tf == TF_M15) return p.m15;
        if (tf == TF_M1) return p.m1;
        return p.h1;
    }

    /** Start of the UTC day of epoch seconds (00:00 UTC). */
    static long utcDayStart(long sec) {
        return sec - ((sec % DAY_SEC) + DAY_SEC) % DAY_SEC;
    }

    /**
     * High and low of the Asia box of one UTC day: rows in [dayStart, dayStart + 7 h)
     * (00:00-07:00 UTC = 19:00-02:00 ET). Returns {high, low} or null when no row is inside.
     */
    static double[] asiaHL(List<Candle> cs, long dayStart) {
        if (cs == null) return null;
        double h = -Double.MAX_VALUE, l = Double.MAX_VALUE;
        boolean any = false;
        long end = dayStart + ASIA_END_SEC;
        for (int i = 0; i < cs.size(); i++) {
            Candle c = cs.get(i);
            if (c.t < dayStart || c.t >= end) continue;
            if (c.h > h) h = c.h;
            if (c.l < l) l = c.l;
            any = true;
        }
        return any ? new double[]{h, l} : null;
    }

    /** True when the pair has candles for the time frame. */
    static boolean hasData(Pair p, int tf) {
        return p != null && !candlesOf(p, tf).isEmpty();
    }

    static final class Charts {
        String state = "NO DATA";
        int stateBg = Tracker.BG_GRAY;
        int stateColor = Tracker.FG_GRAY;
        String footer = "Pair chart \u00b7 tap = /tracker";
        String message = "Waiting for first chart update\nOpen the app and tap Start live updates";
        boolean live = false;
        long builtAt = 0;
        long weekStart = 0;
        long lastOk = 0;
        final Map<String, Pair> pairs = new LinkedHashMap<String, Pair>();
        String summaryLong = "";

        Pair pair(String e8) {
            return e8 == null ? null : pairs.get(e8);
        }
    }

    /** Keeps only what the widget shows from the /api/charts reply. */
    static JSONObject compact(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        c.put("v", d.optInt("v", 0));
        c.put("ok", d.optBoolean("ok", false));
        c.put("builtAt", d.optLong("builtAt", 0));
        c.put("weekStart", d.optLong("weekStart", 0));
        c.put("from", d.optLong("from", 0));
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
                t.put("weekStart", s.optLong("weekStart", 0));
                t.put("boxH", val(s, "boxH"));
                t.put("boxL", val(s, "boxL"));
                t.put("updatedAt", s.optLong("updatedAt", 0));
                JSONArray h1 = s.optJSONArray("h1");
                t.put("h1", h1 != null ? h1 : new JSONArray());
                t.put("monthStart", s.optLong("monthStart", 0));
                t.put("h8BoxH", val(s, "h8BoxH"));
                t.put("h8BoxL", val(s, "h8BoxL"));
                t.put("h8UpdatedAt", s.optLong("h8UpdatedAt", 0));
                JSONArray h8 = s.optJSONArray("h8");
                t.put("h8", h8 != null ? h8 : new JSONArray());
                // M15 Asia range card (v3.18; optional fields, older servers leave them out).
                t.put("m15From", s.optLong("m15From", 0));
                t.put("m15UpdatedAt", s.optLong("m15UpdatedAt", 0));
                JSONArray m15 = s.optJSONArray("m15");
                t.put("m15", m15 != null ? m15 : new JSONArray());
                // M1 card.
                t.put("m1From", s.optLong("m1From", 0));
                t.put("shortUpdatedAt", s.optLong("shortUpdatedAt", 0));
                JSONArray m1 = s.optJSONArray("m1");
                t.put("m1", m1 != null ? m1 : new JSONArray());
                JSONArray m1b = s.optJSONArray("m1Boxes");
                t.put("m1Boxes", m1b != null ? m1b : new JSONArray());
                out.put(t);
            }
        }
        c.put("symbols", out);
        return c;
    }


    private static String pdf(String pattern, long ms) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(ms));
    }

    // Clock times shown to the user are Eastern Time (America/New_York).
    private static final SimpleDateFormat ET_HM_FMT = etFormat("HH:mm");
    private static final TimeZone ET_ZONE = TimeZone.getTimeZone("America/New_York");
    private static final String[] MONTHS = {"Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"};
    private static final String[] WDAYS = {"Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"};

    private static SimpleDateFormat etFormat(String pattern) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
        return f;
    }

    private static Calendar utcCal(long sec) {
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.US);
        cal.setTimeInMillis(sec * 1000L);
        return cal;
    }

    /** 00:00 UTC on the 1st of the UTC month that holds sec. */
    static long monthStartOf(long sec) {
        Calendar cal = utcCal(sec);
        cal.set(Calendar.DAY_OF_MONTH, 1);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis() / 1000L;
    }

    /** 00:00 UTC on the 1st of the UTC month before the month of monthStart. */
    static long prevMonthStart(long monthStart) {
        Calendar cal = utcCal(monthStart);
        cal.add(Calendar.MONTH, -1);
        return cal.getTimeInMillis() / 1000L;
    }

    /** 00:00 UTC on the 1st of the UTC month after the month of monthStart. */
    static long nextMonthStart(long monthStart) {
        Calendar cal = utcCal(monthStart);
        cal.add(Calendar.MONTH, 1);
        return cal.getTimeInMillis() / 1000L;
    }

    static String timeHM(long sec) {
        return sec > 0 ? ET_HM_FMT.format(new Date(sec * 1000L)) + " ET" : "-";
    }

    /** Clock label in Eastern Time: "22:55". */
    static String hm(long sec) {
        return sec > 0 ? ET_HM_FMT.format(new Date(sec * 1000L)) : "-";
    }

    /**
     * Eastern Time calendar parts of epoch seconds:
     * {year, month 0-11, day of month, hour, minute, weekday 0=Sun..6=Sat}.
     */
    static int[] etParts(long sec) {
        Calendar cal = Calendar.getInstance(ET_ZONE, Locale.US);
        cal.setTimeInMillis(sec * 1000L);
        return new int[]{
                cal.get(Calendar.YEAR), cal.get(Calendar.MONTH), cal.get(Calendar.DAY_OF_MONTH),
                cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE), cal.get(Calendar.DAY_OF_WEEK) - 1
        };
    }

    /** Day label in Eastern Time: "Sun 13". */
    static String dayLabel(long sec) {
        int[] e = etParts(sec);
        return WDAYS[e[5]] + " " + e[2];
    }

    /** Right-edge label in Eastern Time: "Wed 23 12:00". */
    static String dayTimeLabel(long sec) {
        int[] e = etParts(sec);
        return WDAYS[e[5]] + " " + e[2] + " " + String.format(Locale.US, "%02d:%02d", e[3], e[4]);
    }

    /**
     * Change of the chart shown in pips, from the first open of the time frame
     * to price: "+12.4 pips", "-8 pips", "0 pips"; "" when there are no candles.
     */
    static String changePips(Pair p, double price, int tf) {
        List<Candle> cs = candlesOf(p, tf);
        if (p == null || cs.isEmpty() || !(price > 0)) return "";
        double d = (price - cs.get(0).o) / (p.pip > 0 ? p.pip : 1.0);
        double r = Math.round(d * 10.0) / 10.0;
        double a = Math.abs(r);
        String num = a == Math.rint(a) ? String.valueOf((long) Math.rint(a)) : String.format(Locale.US, "%.1f", a);
        String sign = r > 0 ? "+" : (r < 0 ? "-" : "");
        return sign + num + " pips";
    }

    /**
     * Builds the chart model from the saved compact /api/charts payload.
     * lastOk / lastTry are phone clock milliseconds, lastErr is the last fetch error.
     */
    static Charts fromPayload(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        Charts c = new Charts();
        c.lastOk = lastOk;
        if (payload == null) {
            c.summaryLong = "No chart data yet.\n"
                    + (lastErr != null ? "Last fetch error: " + lastErr + "\n"
                    : "Last fetch: " + (lastTry > 0 ? timeHM(lastTry / 1000L) : "not yet") + "\n")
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
            c.footer = "Pair chart \u00b7 last try " + timeHM(lastTry / 1000L);
            c.summaryLong = c.message;
            return c;
        }
        if (d.optInt("v", 0) != V) {
            c.state = "STALE";
            c.stateBg = Tracker.BG_AMBER;
            c.stateColor = Tracker.FG_AMBER;
            c.message = "Chart data needs an update\nTap SYNC to refresh";
            c.footer = "Pair chart \u00b7 tap SYNC to refresh";
            c.summaryLong = "Tap SYNC to load fresh chart data.";
            return c;
        }
        long nowSec = nowMs / 1000L;
        c.builtAt = d.optLong("builtAt", 0);
        c.weekStart = d.optLong("weekStart", 0);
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
                p.display = displayName(e8);
                p.prec = Math.max(0, Math.min(8, s.optInt("prec", 2)));
                p.pip = s.optDouble("pip", 1);
                if (!(p.pip > 0)) p.pip = 1;
                // Live spread (ask - bid, pips). No quote -> no spread value (not drawn since v3.28).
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
                // H1 last-week box card.
                p.weekStart = s.optLong("weekStart", c.weekStart);
                if (p.weekStart <= 0) p.weekStart = c.weekStart;
                if (p.weekStart > 0) {
                    p.from = p.weekStart - WEEK_SEC;
                    Object bh = s.opt("boxH");
                    Object bl = s.opt("boxL");
                    if (bh instanceof Number && bl instanceof Number) {
                        double h = ((Number) bh).doubleValue();
                        double l = ((Number) bl).doubleValue();
                        if (!Double.isNaN(h) && !Double.isNaN(l) && h >= l) {
                            p.hasBox = true;
                            p.boxH = h;
                            p.boxL = l;
                        }
                    }
                    JSONArray h1 = s.optJSONArray("h1");
                    if (h1 != null) {
                        for (int k = 0; k < h1.length(); k++) {
                            Candle cd = parseRow(h1.optJSONArray(k));
                            if (cd == null || cd.t < p.from || cd.t >= p.weekStart + WEEK_SEC) continue;
                            p.h1.add(cd);
                        }
                    }
                    sortCandles(p.h1);
                }
                p.updatedAt = s.optLong("updatedAt", 0);
                // H8 last-month box card.
                p.monthStart = s.optLong("monthStart", 0);
                if (p.monthStart <= 0) p.monthStart = monthStartOf(nowSec);
                p.monthFrom = prevMonthStart(p.monthStart);
                p.h8UpdatedAt = s.optLong("h8UpdatedAt", 0);
                Object mh = s.opt("h8BoxH");
                Object ml = s.opt("h8BoxL");
                if (mh instanceof Number && ml instanceof Number) {
                    double h = ((Number) mh).doubleValue();
                    double l = ((Number) ml).doubleValue();
                    if (!Double.isNaN(h) && !Double.isNaN(l) && h >= l) {
                        p.hasH8Box = true;
                        p.h8BoxH = h;
                        p.h8BoxL = l;
                    }
                }
                JSONArray h8 = s.optJSONArray("h8");
                if (h8 != null) {
                    long h8End = nextMonthStart(p.monthStart);
                    for (int k = 0; k < h8.length(); k++) {
                        Candle cd = parseRow(h8.optJSONArray(k));
                        if (cd == null || cd.t < p.monthFrom || cd.t >= h8End) continue;
                        p.h8.add(cd);
                    }
                }
                sortCandles(p.h8);
                // M15 Asia range card: last 48 hours of 15-minute candles (192 slots ending at the newest candle).
                p.m15UpdatedAt = s.optLong("m15UpdatedAt", 0);
                p.m15From = s.optLong("m15From", 0);
                JSONArray m15 = s.optJSONArray("m15");
                if (m15 != null) {
                    for (int k = 0; k < m15.length(); k++) {
                        Candle cd = parseRow(m15.optJSONArray(k));
                        if (cd != null) p.m15.add(cd);
                    }
                }
                sortCandles(p.m15);
                if (p.m15From <= 0 && !p.m15.isEmpty()) p.m15From = p.m15.get(p.m15.size() - 1).t - (M15_SLOTS - 1) * M15_SEC;
                if (p.m15From > 0) {
                    for (int k = p.m15.size() - 1; k >= 0; k--) {
                        Candle cd = p.m15.get(k);
                        if (cd.t < p.m15From || cd.t >= p.m15From + M15_SLOTS * M15_SEC) p.m15.remove(k);
                    }
                }
                // M1 card: last 2 hours of 1-minute candles + first-half-hour boxes.
                p.shortUpdatedAt = s.optLong("shortUpdatedAt", 0);
                p.m1From = s.optLong("m1From", 0);
                JSONArray m1 = s.optJSONArray("m1");
                if (m1 != null) {
                    for (int k = 0; k < m1.length(); k++) {
                        Candle cd = parseRow(m1.optJSONArray(k));
                        if (cd != null) p.m1.add(cd);
                    }
                }
                sortCandles(p.m1);
                if (p.m1From <= 0 && !p.m1.isEmpty()) p.m1From = p.m1.get(p.m1.size() - 1).t - (M1_SLOTS - 1) * M1_SEC;
                if (p.m1From > 0) {
                    for (int k = p.m1.size() - 1; k >= 0; k--) {
                        Candle cd = p.m1.get(k);
                        if (cd.t < p.m1From || cd.t >= p.m1From + SHORT_WIN_SEC) p.m1.remove(k);
                    }
                }
                JSONArray m1b = s.optJSONArray("m1Boxes");
                if (m1b != null && p.m1From > 0) {
                    for (int k = 0; k < m1b.length(); k++) {
                        JSONObject b = m1b.optJSONObject(k);
                        if (b == null) continue;
                        long bf = b.optLong("from", 0);
                        Object bh2 = b.opt("high");
                        Object bl2 = b.opt("low");
                        if (bf <= 0 || !(bh2 instanceof Number) || !(bl2 instanceof Number)) continue;
                        double h = ((Number) bh2).doubleValue();
                        double l = ((Number) bl2).doubleValue();
                        if (Double.isNaN(h) || Double.isNaN(l) || h < l) continue;
                        if (bf + M1_BOX_SEC <= p.m1From || bf >= p.m1From + SHORT_WIN_SEC) continue;
                        Box bx = new Box();
                        bx.from = bf;
                        bx.high = h;
                        bx.low = l;
                        p.m1Boxes.add(bx);
                    }
                    for (int bi = 1; bi < p.m1Boxes.size(); bi++) {
                        Box x = p.m1Boxes.get(bi);
                        int bj = bi - 1;
                        while (bj >= 0 && p.m1Boxes.get(bj).from > x.from) {
                            p.m1Boxes.set(bj + 1, p.m1Boxes.get(bj));
                            bj--;
                        }
                        p.m1Boxes.set(bj + 1, x);
                    }
                }
                c.pairs.put(e8, p);
            }
        }

        if (c.pairs.isEmpty()) {
            c.message = "No chart data yet\nPick pairs on the weekly alerts page, then tap SYNC";
            c.footer = "Pair chart \u00b7 no chart data \u00b7 tap SYNC";
        }
        StringBuilder b = new StringBuilder();
        b.append("Charts: ").append(c.state).append(c.live ? " (fresh)" : " (stale)");
        b.append("\nBuilt: ").append(timeHM(c.builtAt));
        b.append("\nPairs: ").append(c.pairs.size());
        b.append("\nLast fetch: ").append(lastErr == null ? "ok " + timeHM(lastOk / 1000L) : "error: " + lastErr);
        b.append("\nChart: four time frames on /api/charts v8. H1 = last week + this week (UTC weeks, Sunday 00:00 UTC) + last-week box. M15 = 15-minute candles of the last 48 hours (192 candles) + Asia range boxes (UTC day 00:00-07:00 = 19:00-02:00 ET): today's forming box, the day before in full, an older clipped box. H8 = 8-hour candles of last month + this month (UTC calendar months) + last-month box. M1 = last 2 hours of 1-minute candles + first-half-hour boxes (HH:00-HH:30 UTC) + dashed high/low lines 5 slots right. M5 card removed (v3.14). Time labels are Eastern Time (ET). Tap the blue time frame chip on the card to cycle H1 -> M15 -> H8 -> M1.");
        b.append("\nAdd one Pair Chart widget for each pair you want to watch.");
        b.append("\n").append(RULES);
        c.summaryLong = b.toString();
        return c;
    }

    /** One [t,o,h,l,c] row; null when the row is bad. */
    private static Candle parseRow(JSONArray row) {
        if (row == null || row.length() < 5) return null;
        Candle cd = new Candle();
        cd.t = row.optLong(0, 0);
        cd.o = row.optDouble(1, Double.NaN);
        cd.h = row.optDouble(2, Double.NaN);
        cd.l = row.optDouble(3, Double.NaN);
        cd.c = row.optDouble(4, Double.NaN);
        if (cd.t <= 0 || Double.isNaN(cd.o) || Double.isNaN(cd.h) || Double.isNaN(cd.l) || Double.isNaN(cd.c)) return null;
        return cd;
    }

    /** Sorts the candles by open time (insertion sort; the lists are short). */
    private static void sortCandles(List<Candle> a) {
        for (int i = 1; i < a.size(); i++) {
            Candle x = a.get(i);
            int j = i - 1;
            while (j >= 0 && a.get(j).t > x.t) {
                a.set(j + 1, a.get(j));
                j--;
            }
            a.set(j + 1, x);
        }
    }

    /** Price with the pair precision (no thousands separator), e.g. 26119.94 or 1.96730. */
    static String px(double v, int prec) {
        int p = Math.max(0, Math.min(8, prec));
        return String.format(Locale.US, "%." + p + "f", v);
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
     * Footer of one Pair Chart for the time frame.
     * H1: "Last week 13\u201318 Dec ET \u00b7 H ... \u00b7 L ... \u00b7 ... pips" (ET dates
     * of the first and last candle of last week; same month "13\u201318 Dec", two
     * months "28 Nov\u20134 Dec").
     * H8: "Last month Nov 2026 ET \u00b7 H ... \u00b7 L ... \u00b7 ... pips" (UTC
     * month of last month, shown by its name).
     * M1: "First 30 min 10:00\u201310:30 ET \u00b7 H ... \u00b7 L ... \u00b7 ... pips"
     * (the newest first-half-hour box in the window).
     */
    static String footer(Pair p, int tf) {
        if (tf == TF_M15) {
            if (p == null || p.m15.isEmpty()) return FOOTER_M15 + " \u00b7 no candles yet";
            long lastT = p.m15.get(p.m15.size() - 1).t;
            double[] hl = asiaHL(p.m15, utcDayStart(lastT));
            if (hl == null) return FOOTER_M15 + " \u00b7 no Asia candles yet";
            double pips = (hl[0] - hl[1]) / (p.pip > 0 ? p.pip : 1.0);
            return FOOTER_M15 + " \u00b7 H " + px(hl[0], p.prec) + " \u00b7 L " + px(hl[1], p.prec) + " \u00b7 " + pips1(pips) + " pips";
        }
        if (tf == TF_M1) {
            if (p == null || p.m1.isEmpty()) return FOOTER_M1 + " \u00b7 no candles yet";
            Box b = p.m1Boxes.isEmpty() ? null : p.m1Boxes.get(p.m1Boxes.size() - 1);
            if (b == null) return FOOTER_M1 + " \u00b7 no box yet";
            double pips = (b.high - b.low) / (p.pip > 0 ? p.pip : 1.0);
            return FOOTER_M1 + " " + hm(b.from) + "\u2013" + hm(b.from + M1_BOX_SEC) + " ET \u00b7 H "
                    + px(b.high, p.prec) + " \u00b7 L " + px(b.low, p.prec) + " \u00b7 " + pips1(pips) + " pips";
        }
        if (tf == TF_H8) {
            if (p == null || p.h8.isEmpty()) return FOOTER_H8 + " \u00b7 no candles yet";
            if (!p.hasH8Box) return FOOTER_H8 + " \u00b7 no box yet";
            double pips = (p.h8BoxH - p.h8BoxL) / (p.pip > 0 ? p.pip : 1.0);
            String mon = p.monthFrom > 0 ? pdf("MMM yyyy", p.monthFrom * 1000L) : "";
            return FOOTER_H8 + (mon.length() > 0 ? " " + mon : "") + " ET \u00b7 H " + px(p.h8BoxH, p.prec)
                    + " \u00b7 L " + px(p.h8BoxL, p.prec) + " \u00b7 " + pips1(pips) + " pips";
        }
        if (p == null || p.h1.isEmpty()) return FOOTER_H1 + " \u00b7 no candles yet";
        Candle first = null, last = null;
        for (int i = 0; i < p.h1.size(); i++) {
            Candle cd = p.h1.get(i);
            if (cd.t < p.weekStart) {
                if (first == null) first = cd;
                last = cd;
            }
        }
        if (first == null) return FOOTER_H1 + " \u00b7 no candles yet";
        if (!p.hasBox) return FOOTER_H1 + " \u00b7 no box yet";
        int[] a = etParts(first.t), b = etParts(last.t);
        String span;
        if (a[1] == b[1]) {
            span = a[2] + "\u2013" + b[2] + " " + MONTHS[b[1]];
        } else {
            span = a[2] + " " + MONTHS[a[1]] + "\u2013" + b[2] + " " + MONTHS[b[1]];
        }
        double pips = (p.boxH - p.boxL) / (p.pip > 0 ? p.pip : 1.0);
        return FOOTER_H1 + " " + span + " ET \u00b7 H " + px(p.boxH, p.prec) + " \u00b7 L " + px(p.boxL, p.prec)
                + " \u00b7 " + pips1(pips) + " pips";
    }

    /** Second header chip: "2 weeks" (H1), "48 hours" (M15), "2 months" (H8) or "2 hours" (M1). */
    static String spanLabel(Pair p, int tf, long nowMs) {
        if (tf == TF_H1) return SPAN_H1;
        if (tf == TF_M15) return SPAN_M15;
        if (tf == TF_H8) return SPAN_H8;
        return SPAN_SHORT;
    }

    /**
     * Live prices from the saved tracker payload (e8 -> price), only when the
     * tracker fetch is fresh. Used for the live price dot and label and for
     * the forming candle.
     */
    static Map<String, Double> pricesFromTracker(String trackerPayload, long trackerOkMs, long nowMs) {
        Map<String, Double> m = new HashMap<String, Double>();
        if (trackerPayload == null || trackerOkMs <= 0 || (nowMs - trackerOkMs) > Tracker.STALE_MS) return m;
        try {
            JSONObject t = new JSONObject(trackerPayload);
            if (!t.optBoolean("ok", false)) return m;
            JSONArray a = t.optJSONArray("symbols");
            if (a == null) return m;
            for (int i = 0; i < a.length(); i++) {
                JSONObject s = a.optJSONObject(i);
                if (s == null) continue;
                String e8 = s.optString("e8", "");
                Object v = s.opt("price");
                if (e8.length() > 0 && v instanceof Number) {
                    double p = ((Number) v).doubleValue();
                    if (p > 0) m.put(e8, p);
                }
            }
        } catch (Exception ignored) {
            // No live price overlay; the chart uses the last candle close.
        }
        return m;
    }

    /** One row of the pair picker: e8 code, short name (GER30) and display name (Germany 40). */
    static final class Choice {
        final String e8;
        final String name;
        final String display;

        Choice(String e8, String name) {
            this.e8 = e8;
            this.name = name == null || name.length() == 0 ? e8 : name;
            this.display = displayName(e8);
        }
    }

    /** Pairs for the picker: from the saved charts when present, else the 12-pair watchlist. */
    static List<Choice> choices(Charts c) {
        List<Choice> out = new ArrayList<Choice>();
        if (c != null && !c.pairs.isEmpty()) {
            for (Pair p : c.pairs.values()) out.add(new Choice(p.e8, p.name));
            return out;
        }
        for (int i = 0; i < FALLBACK_E8.length; i++) out.add(new Choice(FALLBACK_E8[i], FALLBACK_NAME[i]));
        return out;
    }

    /** Maximum number of different monitored pairs (E8 call limit): 12. */
    static final int MAX_WIDGET_PAIRS = 12;

    /** One group of the pair picker (Forex, Indices, Commodities, Crypto). */
    static final class Group {
        String label;
        final List<Choice> items = new ArrayList<Choice>();
    }

    /** The 12-pair watchlist as one picker group (fallback when no catalog is saved). */
    static List<Group> watchlistGroups() {
        List<Group> out = new ArrayList<Group>();
        Group g = new Group();
        g.label = "Watchlist";
        for (int i = 0; i < FALLBACK_E8.length; i++) g.items.add(new Choice(FALLBACK_E8[i], FALLBACK_NAME[i]));
        out.add(g);
        return out;
    }

    /** Compact copy of /api/catalog for the pair picker: groups of [e8, name] rows. */
    static JSONObject catalogCompact(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        c.put("ok", true);
        JSONArray out = new JSONArray();
        JSONArray gs = d.optJSONArray("groups");
        if (gs != null) {
            for (int i = 0; i < gs.length(); i++) {
                JSONObject g = gs.optJSONObject(i);
                if (g == null) continue;
                JSONArray items = new JSONArray();
                JSONArray src = g.optJSONArray("items");
                if (src != null) {
                    for (int k = 0; k < src.length(); k++) {
                        JSONObject it = src.optJSONObject(k);
                        if (it == null) continue;
                        String e8 = it.optString("symbol", "");
                        if (e8.length() == 0) continue;
                        JSONArray row = new JSONArray();
                        row.put(e8);
                        row.put(it.optString("name", e8));
                        items.put(row);
                    }
                }
                if (items.length() == 0) continue;
                JSONObject t = new JSONObject();
                t.put("label", g.optString("label", ""));
                t.put("items", items);
                out.put(t);
            }
        }
        c.put("groups", out);
        return c;
    }

    /** All E8 pairs from the saved catalog payload, grouped; empty list when no catalog is saved. */
    static List<Group> catalogFromPayload(String payload) {
        List<Group> out = new ArrayList<Group>();
        if (payload == null) return out;
        try {
            JSONObject d = new JSONObject(payload);
            JSONArray gs = d.optJSONArray("groups");
            if (gs == null) return out;
            for (int i = 0; i < gs.length(); i++) {
                JSONObject g = gs.optJSONObject(i);
                if (g == null) continue;
                Group grp = new Group();
                grp.label = g.optString("label", "");
                JSONArray items = g.optJSONArray("items");
                if (items != null) {
                    for (int k = 0; k < items.length(); k++) {
                        JSONArray row = items.optJSONArray(k);
                        if (row == null || row.length() < 2) continue;
                        String e8 = row.optString(0, "");
                        if (e8.length() == 0) continue;
                        grp.items.add(new Choice(e8, row.optString(1, e8)));
                    }
                }
                if (!grp.items.isEmpty()) out.add(grp);
            }
        } catch (Exception ignored) {
        }
        return out;
    }
}
