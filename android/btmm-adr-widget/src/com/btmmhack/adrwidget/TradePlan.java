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
 * Data for the Trade Plan widget: the PROP FUNDING TRADE PLAN block of
 * TradePlan.xlsx (sheet "11") as a live table. The server (GET
 * /api/trade-plan) scales the 17-step ladder to the linked E8 account balance
 * (target n = base x 1.005^n, lots = step profit / (10 x TP pips)) and sends
 * the full 17-row ladder. The widget mirrors the sheet columns: month mark
 * (1MONTH on step 8, 2MONTH on step 17), STEP, BALANCE, PROFIT, lots at TP1 /
 * TP2 / TP3. The dollar columns show whole dollars with the currency sign and
 * thousands commas ("$200,120", "$996"); lots show at most 2 decimals
 * (trailing zeros dropped). After the header cells DEPOSIT (the account
 * balance the ladder starts from) and CHANGE > 0.005 < and the TP row, the
 * real account balance marks the current row.
 * Pure Java + org.json (no Android imports), so the logic can be checked on a
 * desktop JVM against live data. Read only research widget. No orders. Not
 * financial advice.
 */
final class TradePlan {
    static final int V = 1;
    static final String TITLE = "PROP FUNDING TRADE PLAN";
    static final String RULES = "Read only research widget. No orders. Not financial advice.";
    static final long STALE_SEC = 1800L; // 3 missed 10-minute syncs
    // Design size of the widget in dp: the 4x6 default (scale 1.0).
    static final float BASE_W_DP = 270f;
    static final float BASE_H_DP = 420f;
    // Fixed parts of the card (header, cells, TP row, buttons) and one table row, in scale-1 dp.
    static final float FIXED_DP = 86f;
    static final float ROW_DP = 18f;

    private TradePlan() {}

    /** One step of the sheet table. */
    static final class Row {
        int n; // step 1..17
        double target = Double.NaN; // BALANCE column (target balance)
        double profit = Double.NaN; // PROFIT column
        double[] lots = {Double.NaN, Double.NaN, Double.NaN}; // TP1 / TP2 / TP3
        String mark = ""; // "1MONTH" on step 8, "2MONTH" on step 17, else ""
    }

    /** One E8 account on the account chip cycle. */
    static final class Account {
        String id = "";
        String name = "";
        String status = "";
        boolean selected = false;
    }

    static final class Model {
        String state = "NO DATA";
        int stateBg = Tracker.BG_GRAY;
        int stateColor = Tracker.FG_GRAY;
        String title = TITLE;
        boolean linked = false;
        String activeAccountId = "";
        final List<Account> accounts = new ArrayList<Account>();
        double[] tps = {50, 375, 250};
        double[][] presets = {{50, 375, 250}, {50, 100, 500}, {50, 100, 1500}, {500, 1000, 1500}};
        String[] tpLabels = {"Forex", "Index", "N/A"};
        String deposit = ""; // plan.sub: the account balance the ladder starts from ("$199,125")
        double change = 0.005; // plan.stepPct: the sheet CHANGE value
        double base = Double.NaN;
        double balance = Double.NaN;
        String currency = "USD";
        int step = 1;
        int steps = 17;
        boolean complete = false;
        final List<Row> ladder = new ArrayList<Row>();
        long lastAt = 0;
        Boolean lastOk = null;
        String lastErr = null;
        long everySec = 600;
        long syncAt = 0;
        String message = "No trade plan data yet\nTap SYNC NOW or open the app.";
        String summaryLong = "";
    }

    private static Object num(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return JSONObject.NULL;
        double v = o.optDouble(k, Double.NaN);
        return Double.isNaN(v) || Double.isInfinite(v) ? JSONObject.NULL : (Object) Double.valueOf(v);
    }

    private static Object numOrNull(double v) {
        return Double.isNaN(v) || Double.isInfinite(v) ? JSONObject.NULL : (Object) Double.valueOf(v);
    }

    private static double dbl(JSONArray a, int i) {
        if (a == null || i < 0 || i >= a.length() || a.isNull(i)) return Double.NaN;
        return a.optDouble(i, Double.NaN);
    }

    private static String str(JSONArray a, int i) {
        if (a == null || i < 0 || i >= a.length() || a.isNull(i)) return "";
        return clean(a.optString(i, ""));
    }

    /** Text of a JSON value; a JSON null or the text "null" reads as empty. */
    private static String clean(String s) {
        return s == null || s.equals("null") ? "" : s;
    }

    private static String s(JSONObject o, String k, String def) {
        if (o == null || o.isNull(k)) return def;
        String v = clean(o.optString(k, def));
        return v.length() == 0 ? def : v;
    }

    /** Keeps only what the mirror widget shows from the /api/trade-plan reply. */
    static JSONObject compact(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        if (d == null || !d.optBoolean("ok", false)) {
            c.put("ok", false);
            c.put("v", 0);
            return c;
        }
        c.put("ok", true);
        c.put("v", d.optInt("v", 0));
        JSONObject plan = d.optJSONObject("plan");
        String title = TITLE;
        if (s(plan, "title", "").length() > 0) title = s(plan, "title", "");
        c.put("title", title);
        c.put("dep", s(plan, "sub", ""));
        c.put("chg", plan != null ? plan.optDouble("stepPct", 0.005) : 0.005);
        JSONArray tpl = new JSONArray();
        JSONArray tplIn = plan != null ? plan.optJSONArray("tpLabels") : null;
        for (int i = 0; i < 3; i++) tpl.put(tplIn != null ? str(tplIn, i) : "");
        c.put("tpl", tpl);
        c.put("aid", s(d, "activeAccountId", ""));
        c.put("linked", d.optBoolean("linked", false));
        c.put("bal", num(d, "balance"));
        c.put("cur", s(d, "currency", "USD"));
        c.put("step", d.optInt("step", 1));
        c.put("steps", d.optInt("steps", 17));
        c.put("done", d.optBoolean("complete", false));
        JSONArray tps = new JSONArray();
        JSONArray tpIn = d.optJSONArray("tps");
        for (int i = 0; i < 3; i++) tps.put(tpIn != null ? tpIn.optDouble(i, Double.NaN) : Double.NaN);
        c.put("tps", tps);
        JSONArray presets = new JSONArray();
        JSONArray prIn = d.optJSONArray("presets");
        if (prIn != null) {
            for (int i = 0; i < prIn.length(); i++) {
                JSONArray row = prIn.optJSONArray(i);
                if (row == null || row.length() < 3) continue;
                JSONArray pr = new JSONArray();
                for (int j = 0; j < 3; j++) pr.put(row.optDouble(j, Double.NaN));
                presets.put(pr);
            }
        }
        c.put("presets", presets);
        JSONArray lad = new JSONArray();
        JSONArray ladIn = d.optJSONArray("ladder");
        if (ladIn != null) {
            for (int i = 0; i < ladIn.length(); i++) {
                JSONObject r = ladIn.optJSONObject(i);
                if (r == null) continue;
                JSONArray q = new JSONArray();
                q.put(r.optInt("n", 0));
                q.put(num(r, "target"));
                q.put(num(r, "profit"));
                JSONArray lo = r.optJSONArray("lots");
                for (int j = 0; j < 3; j++) q.put(lo != null ? numOrNull(lo.optDouble(j, Double.NaN)) : JSONObject.NULL);
                q.put(r.isNull("mark") ? "" : clean(r.optString("mark", "")));
                lad.put(q);
            }
        }
        c.put("lad", lad);
        JSONArray ac = new JSONArray();
        JSONArray acIn = d.optJSONArray("accounts");
        if (acIn != null) {
            for (int i = 0; i < acIn.length(); i++) {
                JSONObject a = acIn.optJSONObject(i);
                if (a == null) continue;
                JSONArray r = new JSONArray();
                r.put(s(a, "id", ""));
                r.put(s(a, "name", ""));
                r.put(s(a, "status", ""));
                r.put(a.optBoolean("selected", false) ? 1 : 0);
                ac.put(r);
            }
        }
        c.put("ac", ac);
        JSONObject au = d.optJSONObject("auto");
        JSONArray a = new JSONArray();
        a.put(au != null ? au.optLong("lastAt", 0) : 0);
        int okFlag = -1;
        if (au != null && !au.isNull("lastOk")) okFlag = au.optBoolean("lastOk", false) ? 1 : 0;
        a.put(okFlag);
        a.put(s(au, "lastErr", ""));
        a.put(au != null ? au.optLong("everySec", 600) : 600);
        a.put(au != null ? au.optLong("syncAt", 0) : 0);
        c.put("au", a);
        return c;
    }

    /**
     * Builds the trade plan model from the saved compact /api/trade-plan
     * payload. lastOk / lastTry are phone clock milliseconds of the last GET,
     * lastErr is the last fetch error.
     */
    static Model fromPayload(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        Model m = new Model();
        long nowSec = nowMs / 1000L;
        if (payload == null) {
            m.summaryLong = "No trade plan data yet.\n"
                    + (lastErr != null ? "Last fetch error: " + lastErr + "\n"
                    : "Last fetch: " + (lastTry > 0 ? etHM(lastTry / 1000L) : "not yet") + "\n")
                    + "Tap SYNC NOW or open the app. " + RULES;
            return m;
        }
        JSONObject d;
        try {
            d = new JSONObject(payload);
        } catch (Exception e) {
            d = null;
        }
        if (d == null || !d.optBoolean("ok", false)) {
            m.state = "ERROR";
            m.stateBg = Tracker.BG_RED;
            m.stateColor = Tracker.FG_RED;
            m.message = "Bad trade plan reply" + (lastErr != null ? " " + lastErr : "");
            m.summaryLong = m.message + "\n" + RULES;
            return m;
        }
        if (d.optInt("v", 0) != V) {
            m.state = "STALE";
            m.stateBg = Tracker.BG_AMBER;
            m.stateColor = Tracker.FG_AMBER;
            m.message = "Trade plan data needs an update. Tap SYNC NOW.";
            m.summaryLong = m.message + "\n" + RULES;
            return m;
        }
        String title = clean(d.optString("title", ""));
        if (title.length() > 0) m.title = title;
        m.deposit = clean(d.optString("dep", ""));
        double chg = d.optDouble("chg", 0.005);
        if (!Double.isNaN(chg) && !Double.isInfinite(chg)) m.change = chg;
        JSONArray tpl = d.optJSONArray("tpl");
        if (tpl != null) {
            for (int i = 0; i < 3; i++) m.tpLabels[i] = str(tpl, i);
        }
        m.linked = d.optBoolean("linked", false);
        m.activeAccountId = clean(d.optString("aid", ""));
        m.balance = d.optDouble("bal", Double.NaN);
        String cur = clean(d.optString("cur", "USD"));
        m.currency = cur.length() > 0 ? cur : "USD";
        m.step = d.optInt("step", 1);
        m.steps = d.optInt("steps", 17);
        if (m.steps < 1) m.steps = 17;
        if (m.step < 1) m.step = 1;
        if (m.step > m.steps) m.step = m.steps;
        m.complete = d.optBoolean("done", false);
        JSONArray tps = d.optJSONArray("tps");
        for (int i = 0; i < 3; i++) {
            double v = dbl(tps, i);
            if (!Double.isNaN(v) && v > 0) m.tps[i] = v;
        }
        JSONArray presets = d.optJSONArray("presets");
        if (presets != null && presets.length() > 0) {
            List<double[]> pl = new ArrayList<double[]>();
            for (int i = 0; i < presets.length(); i++) {
                JSONArray row = presets.optJSONArray(i);
                if (row == null || row.length() < 3) continue;
                double[] p = {dbl(row, 0), dbl(row, 1), dbl(row, 2)};
                if (Double.isNaN(p[0]) || Double.isNaN(p[1]) || Double.isNaN(p[2])) continue;
                pl.add(p);
            }
            if (!pl.isEmpty()) m.presets = pl.toArray(new double[pl.size()][]);
        }
        JSONArray lad = d.optJSONArray("lad");
        if (lad != null) {
            for (int i = 0; i < lad.length(); i++) {
                JSONArray q = lad.optJSONArray(i);
                if (q == null || q.length() < 7) continue;
                Row r = new Row();
                r.n = q.optInt(0, 0);
                if (r.n < 1) continue;
                r.target = dbl(q, 1);
                r.profit = dbl(q, 2);
                r.lots[0] = dbl(q, 3);
                r.lots[1] = dbl(q, 4);
                r.lots[2] = dbl(q, 5);
                r.mark = str(q, 6);
                if (r.mark.equals("null")) r.mark = "";
                m.ladder.add(r);
            }
        }
        JSONArray ac = d.optJSONArray("ac");
        if (ac != null) {
            for (int i = 0; i < ac.length(); i++) {
                JSONArray r = ac.optJSONArray(i);
                if (r == null || r.length() < 4) continue;
                Account a = new Account();
                a.id = str(r, 0);
                a.name = str(r, 1);
                a.status = str(r, 2);
                a.selected = r.optInt(3, 0) == 1;
                if (a.id.length() == 0) continue;
                if (a.name.length() == 0) a.name = a.id;
                m.accounts.add(a);
            }
        }
        JSONArray au = d.optJSONArray("au");
        if (au != null) {
            m.lastAt = au.optLong(0, 0);
            int okFlag = au.optInt(1, -1);
            m.lastOk = okFlag < 0 ? null : Boolean.valueOf(okFlag == 1);
            String e = str(au, 2);
            m.lastErr = e.length() > 0 ? e : null;
            m.everySec = au.optLong(3, 600);
            m.syncAt = au.optLong(4, 0);
        }

        boolean fetchFresh = lastOk > 0 && lastErr == null && (nowMs - lastOk) <= 600000L;
        boolean serverFresh = m.syncAt > 0 && nowSec - m.syncAt <= STALE_SEC && nowSec - m.syncAt >= -300;
        if (m.lastOk != null && !m.lastOk.booleanValue()) {
            m.state = "SYNC ERR";
            m.stateBg = Tracker.BG_RED;
            m.stateColor = Tracker.FG_RED;
        } else if (m.lastOk == null || m.lastAt <= 0) {
            m.state = "NO SYNC";
            m.stateBg = Tracker.BG_GRAY;
            m.stateColor = Tracker.FG_GRAY;
        } else if (fetchFresh && serverFresh) {
            m.state = "LIVE";
            m.stateBg = Tracker.BG_GREEN;
            m.stateColor = Tracker.FG_GREEN;
        } else {
            m.state = "STALE";
            m.stateBg = Tracker.BG_AMBER;
            m.stateColor = Tracker.FG_AMBER;
        }
        if (!m.linked) {
            m.message = lastErr != null ? "Tap failed: " + lastErr : "No account linked yet. Tap SYNC NOW.";
        }
        if (m.ladder.isEmpty()) {
            m.message = "No trade plan table yet. Tap SYNC NOW.";
        }
        StringBuilder b = new StringBuilder();
        b.append("Trade Plan: ").append(m.state);
        b.append("\n").append(m.title);
        if (m.deposit.length() > 0) b.append(" \u00b7 deposit ").append(m.deposit);
        b.append(" \u00b7 step ").append(m.step).append(" / ").append(m.steps);
        b.append(m.complete ? " (complete)" : "");
        b.append("\nLadder: ").append(m.ladder.size()).append(" rows \u00b7 TP ").append(tpsPipe(m.tps));
        b.append("\nLast sync: ").append(m.lastAt > 0 ? etHM(m.lastAt) : "not yet");
        b.append("\nLast fetch: ").append(lastErr == null ? "ok " + etHM(lastOk / 1000L) : "error: " + lastErr);
        b.append("\n").append(RULES);
        m.summaryLong = b.toString();
        return m;
    }

    // ---------- sizing helpers ----------

    /** Scale factor: 1.0 at the base 4x6 size (270 x 420 dp), clamp 0.80 - 2.4. */
    static float scaleFor(int wDp, int hDp) {
        float sc = Math.min(wDp / BASE_W_DP, hDp / BASE_H_DP);
        if (sc < 0.80f) sc = 0.80f;
        if (sc > 2.4f) sc = 2.4f;
        return sc;
    }

    /** How many table rows fit in the rows box at this size (1..total). */
    static int rowsFit(int hDp, float sc, int total) {
        if (total < 1) return 0;
        float avail = hDp - FIXED_DP * sc;
        int n = (int) Math.floor(avail / (ROW_DP * sc));
        if (n < 1) n = 1;
        if (n > total) n = total;
        return n;
    }

    /** First step number of the window of n rows that shows step (centred when the table does not fit). */
    static int windowStart(int step, int n, int total) {
        if (n >= total) return 1;
        int start = step - n / 2;
        if (start < 1) start = 1;
        if (start > total - n + 1) start = total - n + 1;
        return start;
    }

    // ---------- text helpers ----------

    /** Currency sign of the account: "$", "\u20ac", "\u00a3", or "CUR ". */
    static String curSym(String currency) {
        String c = currency == null ? "" : currency.trim().toUpperCase(Locale.US);
        if (c.length() == 0 || c.equals("USD")) return "$";
        if (c.equals("EUR")) return "\u20ac";
        if (c.equals("GBP")) return "\u00a3";
        return c + " ";
    }

    /** Whole dollars with the currency sign and thousands commas: "$200,120", "-$996", "\u2014". */
    static String money(double v, String currency) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "\u2014";
        long n = Math.round(v);
        String s = String.format(Locale.US, "%,d", Math.abs(n));
        return (n < 0 ? "-" : "") + curSym(currency) + s;
    }

    /** Number with up to maxDec decimals, trailing zeros dropped, no thousands commas (sheet style). */
    static String sheetNum(double v, int maxDec) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "\u2014";
        if (maxDec < 0) maxDec = 0;
        if (maxDec > 10) maxDec = 10;
        String s = String.format(Locale.US, "%." + maxDec + "f", v);
        if (s.indexOf('.') >= 0) {
            while (s.endsWith("0")) s = s.substring(0, s.length() - 1);
            if (s.endsWith(".")) s = s.substring(0, s.length() - 1);
        }
        if (s.equals("-0")) s = "0";
        return s;
    }

    private static String tpNum(double v) {
        if (Double.isNaN(v)) return "?";
        if (Math.abs(v - Math.rint(v)) < 1e-9) return String.valueOf((long) Math.rint(v));
        return sheetNum(v, 2);
    }

    /** "50 | 375 | 250" */
    static String tpsPipe(double[] tps) {
        if (tps == null || tps.length < 3) return "? | ? | ?";
        return tpNum(tps[0]) + " | " + tpNum(tps[1]) + " | " + tpNum(tps[2]);
    }

    private static final TimeZone ET_ZONE = TimeZone.getTimeZone("America/New_York");

    /** Clock time "HH:mm ET" (Eastern Time). */
    static String etHM(long sec) {
        if (sec <= 0) return "-";
        SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.US);
        f.setTimeZone(ET_ZONE);
        return f.format(new Date(sec * 1000L)) + " ET";
    }

    static Account selected(Model m) {
        if (m == null) return null;
        for (int i = 0; i < m.accounts.size(); i++) if (m.accounts.get(i).selected) return m.accounts.get(i);
        if (m.accounts.size() == 1) return m.accounts.get(0);
        return null;
    }

    private static String cut(String s, int n) {
        if (s == null) return "";
        if (s.length() <= n) return s;
        return s.substring(0, n - 1) + "\u2026";
    }

    /** Account chip text: "SIM-MXVC10Y1\u2026 \u25be" or "NO ACCOUNT \u25be". */
    static String accountChip(Model m) {
        Account a = selected(m);
        if (a == null) return m != null && m.linked && m.activeAccountId.length() > 0 ? cut(m.activeAccountId, 12) + " \u25be" : "NO ACCOUNT \u25be";
        String label = a.name.equals(a.id) ? cut(a.id, 12) : cut(a.name, 15);
        return label + " \u25be";
    }

    /** DEPOSIT cell: the account balance the ladder starts from ("DEPOSIT $199,125"). */
    static String depositLine(Model m) {
        return "DEPOSIT " + (m.deposit != null && m.deposit.length() > 0 ? m.deposit : "\u2014");
    }

    /** CHANGE cell: the sheet's step change ("CHANGE \u25b6 0.005 \u25c0"). */
    static String changeLine(Model m) {
        return "CHANGE \u25b6 " + sheetNum(m.change, 6) + " \u25c0";
    }

    /** TP row: "TP 50 | 375 | 250 \u00b7 Forex | Index | N/A" (labels only when the preset has them). */
    static String tpLine(Model m) {
        StringBuilder b = new StringBuilder("TP ").append(tpsPipe(m.tps));
        StringBuilder l = new StringBuilder();
        for (int i = 0; i < 3; i++) {
            String s = m.tpLabels != null && i < m.tpLabels.length && m.tpLabels[i] != null ? m.tpLabels[i] : "";
            if (l.length() > 0) l.append(" | ");
            l.append(s);
        }
        String ls = l.toString().replace("|  |", "|").trim();
        boolean any = false;
        for (int i = 0; i < 3; i++) if (m.tpLabels != null && i < m.tpLabels.length && m.tpLabels[i] != null && m.tpLabels[i].length() > 0) any = true;
        if (any) b.append("  \u00b7  ").append(ls.replace(" |  | ", " | ").replace(" |  |", "").trim());
        return b.toString();
    }

    static String rowMonth(Row r) {
        return r.mark == null ? "" : r.mark;
    }

    static String rowStep(Row r) {
        return String.valueOf(r.n);
    }

    static String rowBalance(Row r, String currency) {
        return money(r.target, currency);
    }

    static String rowProfit(Row r, String currency) {
        return money(r.profit, currency);
    }

    static String rowLot(Row r, int i) {
        return sheetNum(r.lots[i], 2);
    }
}
