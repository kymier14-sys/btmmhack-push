package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Desktop JVM check of the HIGH LOW page model (Dash.java, v3.30, v3.32): the
 * new state colours with CLEAR on / off, the grey look of a level whose alert
 * switch is OFF, the compact /api/status payload (3 switches + 3 level
 * groups), the page model (rows, 6 cells per row, footer, LIVE / OFF / STALE
 * / NO DATA / ERROR states), the switch helper and the shared page key /
 * page flip (v3.32: all 2 Page Dashboard widgets share one page).
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d out test/DashJvmTest.java
 *   java -cp out:build/classes:json.jar:android.jar com.btmmhack.adrwidget.DashJvmTest
 */
public class DashJvmTest {
    static int fails = 0;

    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static String col(int[] c) {
        return String.format("%08X/%08X", c[0], c[1]);
    }

    static String cell(Dash.AlertsRow r, int i) {
        Dash.StateCell c = r.cells[i];
        return c.text + " " + String.format("%08X/%08X", c.bg, c.fg);
    }

    static JSONObject lvl(Object hi, Object lo, String hiState, String loState) throws Exception {
        JSONObject o = new JSONObject();
        o.put("high", hi == null ? JSONObject.NULL : hi);
        o.put("low", lo == null ? JSONObject.NULL : lo);
        o.put("hiState", hiState);
        o.put("loState", loState);
        return o;
    }

    static JSONObject symbol(String e8, JSONObject week, JSONObject month, JSONObject asia) throws Exception {
        JSONObject o = new JSONObject();
        o.put("name", e8);
        o.put("e8", e8);
        o.put("prec", 2);
        o.put("pip", 1);
        o.put("price", 100.5);
        JSONObject lv = new JSONObject();
        lv.put("week", week);
        lv.put("month", month);
        lv.put("asia", asia);
        o.put("levels", lv);
        return o;
    }

    static JSONObject status(boolean week, boolean month, boolean asia, long lastRun, JSONArray syms) throws Exception {
        JSONObject d = new JSONObject();
        d.put("ok", true);
        d.put("now", 1798123000L);
        d.put("lastRun", lastRun);
        JSONObject sw = new JSONObject();
        sw.put("week", week);
        sw.put("month", month);
        sw.put("asia", asia);
        d.put("switches", sw);
        d.put("symbols", syms);
        return d;
    }

    public static void main(String[] a) throws Exception {
        // Titles + clock text.
        eq("title page 1", Dash.title(0), "BTMM \u00b7 HIGH LOW");
        eq("title page 2", Dash.title(1), "BTMM \u00b7 PEAKS");
        eq("title wraps", Dash.title(2), "BTMM \u00b7 HIGH LOW");
        eq("timeHM ET", Dash.timeHM(1798122720L), "09:32 ET");
        eq("clear pref key", Dash.PREF_CLEAR, "dash_clear_on");
        // v3.32: one shared page for every 2 Page Dashboard widget.
        eq("page pref key", Dash.PREF_PAGE, "dash_page");
        eq("clamp page -1/0/1/2", Dash.clampPage(-1) + "," + Dash.clampPage(0) + "," + Dash.clampPage(1) + "," + Dash.clampPage(2), "0,0,1,0");
        eq("page next 0 -> 1", Dash.flipPage(0, 1), 1);
        eq("page next 1 -> 0", Dash.flipPage(1, 1), 0);
        eq("page prev 0 -> 1", Dash.flipPage(0, -1), 1);
        eq("page prev 1 -> 0", Dash.flipPage(1, -1), 0);
        eq("page flip bad page 7 -> 1", Dash.flipPage(7, 1), 1);

        // ---- state colours: CLEAR OFF (solid new colours) ----
        eq("solid ARMED HIGH", col(Dash.stateCell("ARMED", "HIGH", false, true)), "FF1F5AA8/FFF4F8FC");
        eq("solid ARMED LOW", col(Dash.stateCell("ARMED", "LOW", false, true)), "FF1F5AA8/FFF4F8FC");
        eq("solid FIRED HIGH red", col(Dash.stateCell("FIRED", "HIGH", false, true)), "FFC0392B/FFFFFFFF");
        eq("solid FIRED LOW blue", col(Dash.stateCell("FIRED", "LOW", false, true)), "FF1E86E0/FFFFFFFF");
        eq("solid BEYOND yellow black text", col(Dash.stateCell("BEYOND", "HIGH", false, true)), "FFF2C94C/FF12161D");
        eq("solid BEYOND LOW yellow", col(Dash.stateCell("BEYOND", "LOW", false, true)), "FFF2C94C/FF12161D");
        eq("lower case state works", col(Dash.stateCell("fired", "low", false, true)), "FF1E86E0/FFFFFFFF");
        // ---- state colours: CLEAR ON (see-through) ----
        eq("clear ARMED no fill black text", col(Dash.stateCell("ARMED", "HIGH", true, true)), "00000000/FF12161D");
        eq("clear FIRED HIGH 50 % red", col(Dash.stateCell("FIRED", "HIGH", true, true)), "80C0392B/FF12161D");
        eq("clear FIRED LOW 50 % blue", col(Dash.stateCell("FIRED", "LOW", true, true)), "801E86E0/FF12161D");
        eq("clear BEYOND solid yellow black text", col(Dash.stateCell("BEYOND", "LOW", true, true)), "FFF2C94C/FF12161D");
        // ---- switch OFF / no state: grey ----
        eq("switch off CLEAR OFF grey cell", col(Dash.stateCell("FIRED", "HIGH", false, false)), "FF3D4B5C/FF9FB0C4");
        eq("switch off CLEAR ON clear + grey text", col(Dash.stateCell("FIRED", "HIGH", true, false)), "00000000/FF55677C");
        eq("no state CLEAR OFF grey", col(Dash.stateCell("", "LOW", false, true)), "FF3D4B5C/FF9FB0C4");
        eq("no state CLEAR ON grey text", col(Dash.stateCell("", "LOW", true, true)), "00000000/FF55677C");
        eq("bad state treated as no state", col(Dash.stateCell("TOUCHED", "HIGH", false, true)), "FF3D4B5C/FF9FB0C4");
        eq("null state treated as no state", col(Dash.stateCell(null, "HIGH", true, true)), "00000000/FF55677C");
        // ---- footer colours ----
        eq("footer colours", String.format("%08X/%08X", Dash.FG_FOOTER, Dash.FG_FOOTER_CLEAR), "FF9DB2CC/FFF1EEFF");

        // ---- status -> compact payload ----
        JSONArray syms = new JSONArray();
        syms.put(symbol("DOW",
                lvl(26840, 26550, "FIRED", "FIRED"),
                lvl(27210, 26020, "ARMED", "BEYOND"),
                lvl(27280, 27080, "", "")));
        syms.put(symbol("GBPUSD",
                lvl(1.2684, 1.2655, "ARMED", "ARMED"),
                lvl(1.2721, 1.2602, "FIRED", "FIRED"),
                lvl(1.2728, 1.2708, "BEYOND", "ARMED")));
        JSONObject st = status(true, false, true, 1798122720L, syms);
        JSONObject c = Dash.compactStatus(st);
        eq("compact v", c.optInt("v", 0), Dash.PAYLOAD_V);
        eq("compact v is 2", Dash.PAYLOAD_V, 2);
        eq("compact switches", c.getJSONObject("switches").optBoolean("week") + "/" + c.getJSONObject("switches").optBoolean("month") + "/" + c.getJSONObject("switches").optBoolean("asia"), "true/false/true");
        eq("compact symbols", c.getJSONArray("symbols").length(), 2);
        JSONObject s0 = c.getJSONArray("symbols").getJSONObject(0);
        eq("compact symbol 0 name", s0.optString("name"), "DOW");
        eq("compact symbol 0 week states", s0.getJSONObject("levels").getJSONObject("week").optString("hiState") + "/" + s0.getJSONObject("levels").getJSONObject("week").optString("loState"), "FIRED/FIRED");
        eq("compact symbol 0 asia states empty", "[" + s0.getJSONObject("levels").getJSONObject("asia").optString("hiState") + "][" + s0.getJSONObject("levels").getJSONObject("asia").optString("loState") + "]", "[][]");
        eq("compact symbol 0 month BEYOND", s0.getJSONObject("levels").getJSONObject("month").optString("loState"), "BEYOND");
        eq("compact missing levels -> empty states", Dash.compactStatus(new JSONObject().put("ok", true).put("symbols", new JSONArray().put(new JSONObject().put("name", "X")))).getJSONArray("symbols").getJSONObject(0).getJSONObject("levels").getJSONObject("week").optString("hiState"), "");
        eq("switchesOf payload", join(Dash.switchesOf(c.toString())), "true,false,true");
        eq("switchesOf null -> all on", join(Dash.switchesOf(null)), "true,true,true");
        eq("switchesOf bad json -> all on", join(Dash.switchesOf("not json")), "true,true,true");

        // ---- page model, CLEAR OFF ----
        long nowSec = 1798123000L;
        long nowMs = nowSec * 1000L + 7000L;
        long lastOk = nowMs - 10000L;
        long lastTry = nowMs - 12000L;
        Dash.Alerts al = Dash.alertsFrom(c.toString(), lastOk, lastTry, null, nowMs, false);
        eq("alerts state LIVE", al.state, "LIVE");
        eq("alerts live flag", al.live, true);
        eq("alerts switches", (al.swWeek ? "1" : "0") + (al.swMonth ? "1" : "0") + (al.swAsia ? "1" : "0"), "101");
        eq("alerts clearOn false", al.clearOn, false);
        eq("alerts footer time", al.footer, "Page 1/2 \u00b7 09:32 ET \u00b7 tap = /");
        eq("alerts rows", al.rows.size(), 2);
        Dash.AlertsRow dow = al.rows.get(0);
        Dash.AlertsRow gbp = al.rows.get(1);
        eq("DOW sym cell", String.format("%s %08X/%08X", dow.sym, dow.symBg, dow.symColor), "DOW FF2E7BD6/FFF4F8FC");
        eq("DOW week HIGH FIRED = solid red", cell(dow, 0), "FIRED FFC0392B/FFFFFFFF");
        eq("DOW week LOW FIRED = solid blue", cell(dow, 1), "FIRED FF1E86E0/FFFFFFFF");
        eq("DOW month HIGH (switch OFF) = grey, state word stays", cell(dow, 2), "ARMED FF3D4B5C/FF9FB0C4");
        eq("DOW month LOW BEYOND (switch OFF) = grey", cell(dow, 3), "BEYOND FF3D4B5C/FF9FB0C4");
        eq("DOW asia HIGH no state = - grey", cell(dow, 4), "- FF3D4B5C/FF9FB0C4");
        eq("DOW asia LOW no state = - grey", cell(dow, 5), "- FF3D4B5C/FF9FB0C4");
        eq("GBPUSD week HIGH ARMED = solid deep blue", cell(gbp, 0), "ARMED FF1F5AA8/FFF4F8FC");
        eq("GBPUSD week LOW ARMED = solid deep blue", cell(gbp, 1), "ARMED FF1F5AA8/FFF4F8FC");
        eq("GBPUSD month FIRED HIGH (switch OFF) = grey", cell(gbp, 2), "FIRED FF3D4B5C/FF9FB0C4");
        eq("GBPUSD month FIRED LOW (switch OFF) = grey", cell(gbp, 3), "FIRED FF3D4B5C/FF9FB0C4");
        eq("GBPUSD asia HIGH BEYOND = solid yellow black text", cell(gbp, 4), "BEYOND FFF2C94C/FF12161D");
        eq("GBPUSD asia LOW ARMED = solid deep blue", cell(gbp, 5), "ARMED FF1F5AA8/FFF4F8FC");

        // ---- page model, CLEAR ON (see-through) ----
        Dash.Alerts ac = Dash.alertsFrom(c.toString(), lastOk, lastTry, null, nowMs, true);
        eq("clear alerts clearOn true", ac.clearOn, true);
        Dash.AlertsRow dowC = ac.rows.get(0);
        Dash.AlertsRow gbpC = ac.rows.get(1);
        eq("CLEAR ON DOW week HIGH FIRED = 50 % red black text", cell(dowC, 0), "FIRED 80C0392B/FF12161D");
        eq("CLEAR ON DOW week LOW FIRED = 50 % blue black text", cell(dowC, 1), "FIRED 801E86E0/FF12161D");
        eq("CLEAR ON DOW month cells (switch OFF) = clear grey text", cell(dowC, 2) + " | " + cell(dowC, 3), "ARMED 00000000/FF55677C | BEYOND 00000000/FF55677C");
        eq("CLEAR ON GBPUSD week ARMED = clear black text", cell(gbpC, 0), "ARMED 00000000/FF12161D");
        eq("CLEAR ON GBPUSD month FIRED (switch OFF) = clear grey text", cell(gbpC, 3), "FIRED 00000000/FF55677C");
        eq("CLEAR ON GBPUSD asia BEYOND = solid yellow black text", cell(gbpC, 4), "BEYOND FFF2C94C/FF12161D");
        eq("CLEAR ON GBPUSD ARMED = clear black text", cell(gbpC, 5), "ARMED 00000000/FF12161D");
        eq("CLEAR ON footer text is same footer", ac.footer, "Page 1/2 \u00b7 09:32 ET \u00b7 tap = /");

        // ---- old 5-arg call keeps CLEAR OFF ----
        eq("5-arg alertsFrom = CLEAR OFF", Dash.alertsFrom(c.toString(), lastOk, lastTry, null, nowMs).clearOn, false);

        // ---- all 3 switches OFF -> state OFF, all cells grey ----
        JSONArray syms1 = new JSONArray();
        syms1.put(symbol("DOW", lvl(26840, 26550, "FIRED", "ARMED"), lvl(27210, 26020, "ARMED", "BEYOND"), lvl(27280, 27080, "FIRED", "FIRED")));
        Dash.Alerts off = Dash.alertsFrom(Dash.compactStatus(status(false, false, false, 1798122720L, syms1)).toString(), lastOk, lastTry, null, nowMs, false);
        eq("all off -> state OFF", off.state, "OFF");
        eq("all off -> red state cell", String.format("%08X/%08X", off.stateBg, off.stateColor), "FFC0392B/FFF2F6FB");
        eq("all off -> 6 grey cells", cell(off.rows.get(0), 0) + " " + cell(off.rows.get(0), 5), "FIRED FF3D4B5C/FF9FB0C4 FIRED FF3D4B5C/FF9FB0C4");

        // ---- STALE: old fetch / old run / old payload version / no run ----
        Dash.Alerts stale = Dash.alertsFrom(c.toString(), nowMs - 200000L, lastTry, null, nowMs, false);
        eq("stale API age -> STALE amber", stale.state + " " + String.format("%08X/%08X", stale.stateBg, stale.stateColor), "STALE FFC9941A/FFFFD84D");
        JSONObject oldV = new JSONObject(c.toString());
        oldV.put("v", 1);
        Dash.Alerts ov = Dash.alertsFrom(oldV.toString(), lastOk, lastTry, null, nowMs, false);
        eq("old payload version -> STALE message", ov.state + " | " + ov.message + " | " + ov.footer, "STALE | Alerts need fresh data\nTap SYNC to refresh | Page 1/2 \u00b7 tap SYNC to refresh \u00b7 tap = /");
        JSONObject noRun = status(true, true, true, 0L, syms1);
        Dash.Alerts nr = Dash.alertsFrom(Dash.compactStatus(noRun).toString(), lastOk, lastTry, null, nowMs, false);
        eq("no run yet -> not live, footer no run yet", nr.state + " | " + nr.footer, "STALE | Page 1/2 \u00b7 no run yet \u00b7 tap = /");
        JSONObject empty = status(true, true, true, 1798122720L, new JSONArray());
        Dash.Alerts em = Dash.alertsFrom(Dash.compactStatus(empty).toString(), lastOk, lastTry, null, nowMs, false);
        eq("no pairs -> message + footer", em.rows.size() + " | " + em.message + " | " + em.footer, "0 | No pairs selected\nPick pairs on the High Low Alerts page | Page 1/2 \u00b7 no pairs \u00b7 tap = /");
        Dash.Alerts nod = Dash.alertsFrom(null, 0L, 0L, null, nowMs, false);
        eq("no payload -> NO DATA", nod.state + " | " + nod.footer, "NO DATA | Page 1/2 \u00b7 tap = /");
        Dash.Alerts bad = Dash.alertsFrom("not json", lastOk, lastTry, "boom", nowMs, false);
        eq("bad payload -> ERROR", bad.state + " | " + bad.message, "ERROR | Bad status reply\nboom");

        // ---- summary text for the app ----
        eq("summary has switches + pairs", al.summaryLong.contains("High Low Alerts: LIVE (fresh)") && al.summaryLong.contains("Switches: last week ON \u00b7 last month OFF \u00b7 Asia 15m ON") && al.summaryLong.contains("Pairs: 2") && al.summaryLong.contains("Not financial advice."), true);

        // ---- tracker page footer text (page 2) stays the same ----
        Tracker tr = new Tracker();
        eq("tracker footer empty", Dash.trackerFooter(tr), "Page 2/2 \u00b7 waiting for first build \u00b7 tap = /tracker");

        // ---- mini card (2x2 square and other small sizes, v3.46) ----
        eq("dash mini 2x2", Dash.isMini(110, 110), true);
        eq("dash mini 4x2", Dash.isMini(250, 110), true);
        eq("dash full 240x230", Dash.isMini(240, 230), false);
        eq("dash full 270x320", Dash.isMini(270, 320), false);
        eq("dash mini rows", Dash.MINI_ROWS, 3);
        eq("dash mini scale 2x2 = 1.0", Dash.miniScale(110, 110), 1.0f);
        eq("dash mini scale clamps 0.75", Dash.miniScale(40, 40), 0.75f);
        eq("dash mini scale clamps 1.4", Dash.miniScale(400, 400), 1.4f);
        eq("tracker mini 2x2", Tracker.widgetIsMini(110, 110), true);
        eq("tracker mini 3x3", Tracker.widgetIsMini(180, 180), true);
        eq("tracker full 220x230", Tracker.widgetIsMini(220, 230), false);
        eq("tracker mini rows", Tracker.WIDGET_MINI_ROWS, 3);
        eq("tracker mini scale 2x2 = 1.0", Tracker.widgetMiniScale(110, 110), 1.0f);
        eq("tracker mini scale clamps 1.4", Tracker.widgetMiniScale(400, 400), 1.4f);
        // groupCell: the strongest state of the HIGH and LOW cells of a group.
        Dash.AlertsRow ar = new Dash.AlertsRow();
        ar.sym = "GBPUSD";
        ar.cells[0].text = "ARMED";
        ar.cells[1].text = "FIRED";
        ar.cells[1].bg = 0xFF1E86E0;
        eq("groupCell FIRED wins", Dash.groupCell(ar, 0).text, "FIRED");
        eq("groupCell keeps the FIRED cell colours", Dash.groupCell(ar, 0).bg, 0xFF1E86E0);
        ar.cells[2].text = "ARMED";
        ar.cells[3].text = "-";
        eq("groupCell ARMED from HIGH", Dash.groupCell(ar, 1).text, "ARMED");
        ar.cells[4].text = "-";
        ar.cells[5].text = "BEYOND";
        eq("groupCell BEYOND from LOW", Dash.groupCell(ar, 2).text, "BEYOND");
        Dash.AlertsRow emptyRow = new Dash.AlertsRow();
        eq("groupCell no state -> HIGH cell", Dash.groupCell(emptyRow, 0).text, "-");
        eq("groupCell null row", Dash.groupCell(null, 0).text, "-");
        eq("groupCell bad group", Dash.groupCell(emptyRow, 9).text, "-");

        System.out.println(fails == 0 ? "DashJvmTest: all checks passed" : "DashJvmTest: " + fails + " check(s) FAILED");
        if (fails > 0) System.exit(1);
    }

    static String join(boolean[] v) {
        return v[0] + "," + v[1] + "," + v[2];
    }
}
