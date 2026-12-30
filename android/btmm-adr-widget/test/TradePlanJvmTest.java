package com.btmmhack.adrwidget;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;

/**
 * Desktop JVM check of the Trade Plan mirror model (TradePlan.java): sheet
 * precision text, the row window at the 4x6 size and smaller, and a compact
 * payload shaped like the server reply (path passed as the first argument).
 * Run: javac -cp android.jar:json.jar ... ; java -cp out:json.jar TradePlanJvmTest view.json
 */
public class TradePlanJvmTest {
    static int fails = 0;
    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }
    public static void main(String[] a) throws Exception {
        // Sheet precision from the literal raw numbers.
        eq("lots r1 tp1", TradePlan.sheetNum(2500 / (10 * 50.0), 10), "5");
        eq("lots r1 tp2", TradePlan.sheetNum(2500 / (10 * 375.0), 10), "0.6666666667");
        eq("lots r1 tp3", TradePlan.sheetNum(2500 / (10 * 250.0), 10), "1");
        eq("r2 bal", TradePlan.sheetNum(505012.5, 4), "505012.5");
        eq("r2 prof", TradePlan.sheetNum(2512.5, 6), "2512.5");
        eq("r8 bal", TradePlan.sheetNum(520353.522, 4), "520353.522");
        eq("r8 lots1", TradePlan.sheetNum(5.1776469847, 10), "5.1776469847");
        eq("r17 lots1", TradePlan.sheetNum(5.4153557564, 10), "5.4153557564");
        eq("no commas", TradePlan.sheetNum(200120.4038, 4), "200120.4038");
        eq("zero", TradePlan.sheetNum(0, 10), "0");
        eq("nan", TradePlan.sheetNum(Double.NaN, 4), "\u2014");
        eq("neg zero", TradePlan.sheetNum(-0.0000000001, 6), "0");
        // Whole dollars with the currency sign and commas; lots at most 2 decimals.
        eq("money 500k bal", TradePlan.money(502500, "USD"), "$502,500");
        eq("money 500k prof", TradePlan.money(2500, "USD"), "$2,500");
        eq("money whole dollars", TradePlan.money(200120.4038, ""), "$200,120");
        eq("money rounds up", TradePlan.money(995.623899, "USD"), "$996");
        eq("money negative", TradePlan.money(-996.2, "USD"), "-$996");
        eq("money eur", TradePlan.money(1000.4, "EUR"), "\u20ac1,000");
        eq("money gbp", TradePlan.money(1000, "GBP"), "\u00a31,000");
        eq("money nan", TradePlan.money(Double.NaN, "USD"), "\u2014");
        eq("lots 2 dp from 500k row1 tp2", TradePlan.sheetNum(0.6666666667, 2), "0.67");
        eq("lots 2 dp small", TradePlan.sheetNum(0.2654997065, 2), "0.27");
        // Rows window.
        eq("fit 4x6", TradePlan.rowsFit(420, 1f, 17), 17);
        eq("fit 160dp", TradePlan.rowsFit(160, 0.8f, 17), 5);
        eq("fit small", TradePlan.rowsFit(60, 0.8f, 17), 1);
        eq("win step 1", TradePlan.windowStart(1, 6, 17), 1);
        eq("win step 9", TradePlan.windowStart(9, 6, 17), 6);
        eq("win step 17", TradePlan.windowStart(17, 6, 17), 12);
        eq("win all", TradePlan.windowStart(9, 17, 17), 1);
        eq("scale 4x6", TradePlan.scaleFor(270, 420), 1f);
        eq("scale 4x3", TradePlan.scaleFor(270, 200), 0.8f);
        // v3.82 live equity: compact round trip of the server view fields + row states (base 500000, balance 507900, equity 513650).
        org.json.JSONObject view = new org.json.JSONObject();
        view.put("ok", true);
        view.put("v", 1);
        view.put("plan", new org.json.JSONObject().put("title", "PROP FUNDING TRADE PLAN").put("sub", "$500,000").put("stepPct", 0.005).put("tpLabels", new org.json.JSONArray().put("Forex").put("Index").put("N/A")));
        view.put("activeAccountId", "SIM-A");
        view.put("accounts", new org.json.JSONArray().put(new org.json.JSONObject().put("id", "SIM-A").put("name", "Sim A").put("status", "ACTIVE").put("selected", true)));
        view.put("tps", new org.json.JSONArray().put(50).put(375).put(250));
        view.put("presets", new org.json.JSONArray().put(new org.json.JSONArray().put(50).put(375).put(250)));
        view.put("linked", true);
        view.put("base", 500000);
        view.put("balance", 507900);
        view.put("equity", 513650);
        view.put("livePnl", 5750);
        view.put("currency", "USD");
        view.put("step", 4);
        view.put("steps", 17);
        view.put("complete", false);
        view.put("liveStep", 6);
        view.put("liveComplete", false);
        view.put("liveFrac", 0.3997);
        view.put("livePct", 40);
        org.json.JSONArray lad = new org.json.JSONArray();
        double prev = 500000;
        for (int n = 1; n <= 17; n++) {
            double target = Math.round(500000 * Math.pow(1.005, n) * 10000.0) / 10000.0;
            org.json.JSONObject row = new org.json.JSONObject();
            row.put("n", n).put("target", target).put("profit", Math.round((target - prev) * 1e6) / 1e6);
            row.put("lots", new org.json.JSONArray().put(5.0).put(0.67).put(1.0));
            row.put("mark", n == 8 ? "1MONTH" : n == 17 ? "2MONTH" : "");
            lad.put(row);
            prev = target;
        }
        view.put("ladder", lad);
        org.json.JSONObject auto = new org.json.JSONObject();
        auto.put("lastAt", 1790000000).put("lastOk", true).put("lastErr", "").put("everySec", 600).put("syncAt", 1790000000).put("eqAt", 1790000030).put("liveEverySec", 30);
        view.put("auto", auto);
        long now2 = 1790000060000L;
        org.json.JSONObject c2 = TradePlan.compact(view);
        TradePlan.Model lm = TradePlan.fromPayload(c2.toString(), now2 - 30000L, now2 - 20000L, null, now2);
        eq("live: compact keeps eq / lp / lst / lfr / lpc", java.util.Arrays.asList(c2.optDouble("eq", -1), c2.optDouble("lp", -1), c2.optInt("lst", -1), c2.optDouble("lfr", -1), c2.optInt("lpc", -1)), java.util.Arrays.asList(513650.0, 5750.0, 6, 0.3997, 40));
        eq("live: parsed model fields", java.util.Arrays.asList(lm.equity, lm.livePnl, lm.liveStep, lm.liveFrac, lm.livePct, lm.eqAt, lm.liveEverySec), java.util.Arrays.asList(513650.0, 5750.0, 6, 0.3997, 40, 1790000030L, 30L));
        eq("live: balance step kept, focus = live step", java.util.Arrays.asList(lm.step, TradePlan.focusStep(lm)), java.util.Arrays.asList(4, 6));
        eq("live: line", TradePlan.liveLine(lm), "BAL $507,900 \u00b7 EQ $513,650 +$5,750");
        eq("live: step pill", TradePlan.stepPill(lm), "STEP 4 / 17");
        eq("live: live pill", TradePlan.livePill(lm), "LIVE 6 \u00b7 40%");
        eq("live: row states 3 / 4 / 5 / 6 / 7", java.util.Arrays.asList(TradePlan.rowState(lm, lm.ladder.get(2)), TradePlan.rowState(lm, lm.ladder.get(3)), TradePlan.rowState(lm, lm.ladder.get(4)), TradePlan.rowState(lm, lm.ladder.get(5)), TradePlan.rowState(lm, lm.ladder.get(6))), java.util.Arrays.asList(TradePlan.ST_DONE, TradePlan.ST_FLOAT, TradePlan.ST_FLOAT, TradePlan.ST_CURRENT, TradePlan.ST_FUTURE));
        eq("live: closed fill done / row 4 / row 7", java.util.Arrays.asList(TradePlan.rowClosedPct(lm, 0), TradePlan.rowClosedPct(lm, 2), TradePlan.rowClosedPct(lm, 3), TradePlan.rowClosedPct(lm, 6)), java.util.Arrays.asList(100, 100, 14, 0));
        eq("live: wave fill done / row 4 / row 5 / row 6 / row 7", java.util.Arrays.asList(TradePlan.rowLivePct(lm, 0), TradePlan.rowLivePct(lm, 3), TradePlan.rowLivePct(lm, 4), TradePlan.rowLivePct(lm, 5), TradePlan.rowLivePct(lm, 6)), java.util.Arrays.asList(0, 100, 100, 40, 0));
        eq("live: bar closed ~0.185", Math.abs(TradePlan.barClosed(lm) - 0.1849) < 0.002, true);
        eq("live: bar live ~0.318", Math.abs(TradePlan.barLive(lm) - 0.3176) < 0.002, true);
        eq("live: mini window centres on live step 6 -> rows 5, 6", TradePlan.windowStart(TradePlan.focusStep(lm), 2, 17), 5);
        // Equity above the last target: live DONE, no current row.
        org.json.JSONObject vDone = new org.json.JSONObject(view.toString());
        vDone.put("equity", 550000).put("liveStep", 17).put("liveComplete", true).put("liveFrac", 1).put("livePct", 100);
        TradePlan.Model lmDone = TradePlan.fromPayload(TradePlan.compact(vDone).toString(), now2 - 30000L, now2 - 20000L, null, now2);
        eq("live done: pill", TradePlan.livePill(lmDone), "LIVE DONE");
        eq("live done: row 17 floating (balance below), row 6 floating (no current row)", java.util.Arrays.asList(TradePlan.rowState(lmDone, lmDone.ladder.get(16)), TradePlan.rowState(lmDone, lmDone.ladder.get(5))), java.util.Arrays.asList(TradePlan.ST_FLOAT, TradePlan.ST_FLOAT));
        eq("live done: bar live = 1, row 17 closed fill = 0", java.util.Arrays.asList(TradePlan.barLive(lmDone), TradePlan.rowClosedPct(lmDone, 16)), java.util.Arrays.asList(1.0, 0));
        // Old payload without the v3.82 fields: falls back to the balance step, no live pill.
        org.json.JSONObject old = new org.json.JSONObject(TradePlan.compact(view).toString());
        old.remove("eq"); old.remove("lp"); old.remove("lst"); old.remove("lcp"); old.remove("lfr"); old.remove("lpc"); old.remove("bse");
        old.put("au", new org.json.JSONArray().put(1790000000L).put(1).put("").put(600).put(1790000000L));
        TradePlan.Model om = TradePlan.fromPayload(old.toString(), now2 - 30000L, now2 - 20000L, null, now2);
        eq("old payload: focus = balance step 4", TradePlan.focusStep(om), 4);
        eq("old payload: no live pill", TradePlan.livePill(om), "");
        eq("old payload: equity falls back to balance in the live line", TradePlan.liveLine(om), "BAL $507,900 \u00b7 EQ $507,900 $0");
        eq("old payload: row 4 current (balance step)", TradePlan.rowState(om, om.ladder.get(3)), TradePlan.ST_CURRENT);
        // Closed balance plan complete: step pill DONE / 17, closed bar full.
        vDone.put("balance", 550000).put("step", 17).put("complete", true);
        TradePlan.Model bDone = TradePlan.fromPayload(TradePlan.compact(vDone).toString(), now2 - 30000L, now2 - 20000L, null, now2);
        eq("balance complete: step pill + bar closed", java.util.Arrays.asList(TradePlan.stepPill(bDone), TradePlan.barClosed(bDone)), java.util.Arrays.asList("DONE / 17", 1.0));
        if (a.length == 0) {
            System.out.println(fails == 0 ? "ALL TRADE PLAN JVM CHECKS PASSED (no payload)" : ("FAILED: " + fails));
            if (fails > 0) System.exit(1);
            return;
        }
        // Live-shaped payload from the server module.
        String json = new String(Files.readAllBytes(Paths.get(a[0])), StandardCharsets.UTF_8);
        org.json.JSONObject c = TradePlan.compact(new org.json.JSONObject(json));
        eq("compact ok", c.optBoolean("ok"), true);
        eq("compact rows", c.getJSONArray("lad").length(), 17);
        long now = 1790001200000L;
        TradePlan.Model m = TradePlan.fromPayload(c.toString(), now - 60000L, now - 50000L, null, now);
        eq("title", m.title, "PROP FUNDING TRADE PLAN");
        eq("deposit", TradePlan.depositLine(m), "DEPOSIT $199,125");
        eq("change", TradePlan.changeLine(m), "CHANGE \u25b6 0.005 \u25c0");
        eq("tp line", TradePlan.tpLine(m), "TP 50 | 375 | 250  \u00b7  Forex | Index | N/A");
        eq("state", m.state, "LIVE");
        eq("chip color", m.stateBg, Tracker.BG_GREEN);
        eq("step", m.step, 1);
        eq("rows", m.ladder.size(), 17);
        TradePlan.Row r1 = m.ladder.get(0);
        eq("row1 month", TradePlan.rowMonth(r1), "");
        eq("row1 step", TradePlan.rowStep(r1), "1");
        eq("row1 bal", TradePlan.rowBalance(r1, m.currency), "$200,120");
        eq("row1 prof", TradePlan.rowProfit(r1, m.currency), "$996");
        eq("row1 l1", TradePlan.rowLot(r1, 0), "1.99");
        eq("row1 l2", TradePlan.rowLot(r1, 1), "0.27");
        eq("row1 l3", TradePlan.rowLot(r1, 2), "0.4");
        eq("row17 bal", TradePlan.rowBalance(m.ladder.get(16), m.currency), "$216,745");
        eq("row17 prof", TradePlan.rowProfit(m.ladder.get(16), m.currency), "$1,078");
        eq("row17 l1", TradePlan.rowLot(m.ladder.get(16), 0), "2.16");
        eq("row8 mark", TradePlan.rowMonth(m.ladder.get(7)), "1MONTH");
        eq("row17 mark", TradePlan.rowMonth(m.ladder.get(16)), "2MONTH");
        eq("chip", TradePlan.accountChip(m), "SIM-MXVC10Y1F1\u2026 \u25be");
        // TP preset 50/100/500 -> labelled 15M-TP, 4H-TP, D1-TP.
        c.getJSONArray("tpl").put(0, "15M-TP").put(1, "4H-TP").put(2, "D1-TP");
        TradePlan.Model m2 = TradePlan.fromPayload(c.toString(), now - 60000L, now - 50000L, null, now);
        eq("tp line 4M", TradePlan.tpLine(m2), "TP 50 | 375 | 250  \u00b7  15M-TP | 4H-TP | D1-TP");
        c.getJSONArray("tpl").put(0, "").put(1, "").put(2, "");
        TradePlan.Model m3 = TradePlan.fromPayload(c.toString(), now - 60000L, now - 50000L, null, now);
        eq("tp line no labels", TradePlan.tpLine(m3), "TP 50 | 375 | 250");
        // Stale when server sync is old.
        c.getJSONArray("au").put(4, 1790001200 - 4000);
        TradePlan.Model m4 = TradePlan.fromPayload(c.toString(), now - 60000L, now - 50000L, null, now);
        eq("stale", m4.state, "STALE");
        // No data.
        TradePlan.Model m5 = TradePlan.fromPayload(null, 0, 0, null, now);
        eq("no data", TradePlan.depositLine(m5), "DEPOSIT \u2014");
        eq("no data tp", TradePlan.tpLine(m5), "TP 50 | 375 | 250  \u00b7  Forex | Index | N/A");
        eq("no data chip", TradePlan.accountChip(m5), "NO ACCOUNT \u25be");
        // mini card (2x2 square and other small sizes, v3.46)
        eq("mini 2x2", TradePlan.isMini(110, 110), true);
        eq("mini 3x2", TradePlan.isMini(180, 110), true);
        eq("mini 2x3", TradePlan.isMini(110, 180), true);
        eq("full 200x160", TradePlan.isMini(200, 160), false);
        eq("full 270x420", TradePlan.isMini(270, 420), false);
        eq("mini rows 17 -> 2", TradePlan.miniRows(17), 2);
        eq("mini rows 1 -> 1", TradePlan.miniRows(1), 1);
        eq("mini rows 0 -> 0", TradePlan.miniRows(0), 0);
        eq("mini scale 2x2 = 1.0", TradePlan.miniScale(110, 110), 1.0f);
        eq("mini scale clamps 0.75", TradePlan.miniScale(40, 40), 0.75f);
        eq("mini scale clamps 1.4", TradePlan.miniScale(400, 400), 1.4f);
        eq("mini scale zero uses 2x2 = 1.0", TradePlan.miniScale(0, 0), 1.0f);
        System.out.println(fails == 0 ? "ALL TRADE PLAN JVM CHECKS PASSED" : ("FAILED: " + fails));
        if (fails > 0) System.exit(1);
    }
}
