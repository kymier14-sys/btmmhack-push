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
        eq("fit 160dp", TradePlan.rowsFit(160, 0.8f, 17), 6);
        eq("fit small", TradePlan.rowsFit(60, 0.8f, 17), 1);
        eq("win step 1", TradePlan.windowStart(1, 6, 17), 1);
        eq("win step 9", TradePlan.windowStart(9, 6, 17), 6);
        eq("win step 17", TradePlan.windowStart(17, 6, 17), 12);
        eq("win all", TradePlan.windowStart(9, 17, 17), 1);
        eq("scale 4x6", TradePlan.scaleFor(270, 420), 1f);
        eq("scale 4x3", TradePlan.scaleFor(270, 200), 0.8f);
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
        System.out.println(fails == 0 ? "ALL TRADE PLAN JVM CHECKS PASSED" : ("FAILED: " + fails));
        if (fails > 0) System.exit(1);
    }
}
