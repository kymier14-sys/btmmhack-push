package com.btmmhack.adrwidget;

/**
 * Pure JVM test of the v3.77 Market Reversals dashboard widget model:
 * payload parsing, cell texts / colors, mini-card primary cell, state
 * (LIVE / STALE / OFF / NO DATA / ERROR), footer lines and bad payloads.
 * Run (after build.sh, with a real org.json jar):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/ReversalsJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.ReversalsJvmTest
 */
public class ReversalsJvmTest {
    private static int fails = 0;
    private static int checks = 0;

    private static void eq(String name, Object got, Object want) {
        checks++;
        boolean ok = got == null ? want == null : got.equals(want);
        if (!ok) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    private static void ok(String name, boolean cond) {
        checks++;
        if (!cond) {
            fails++;
            System.out.println("FAIL " + name);
        }
    }

    static final String PAYLOAD = "{\"ok\":true,\"v\":1,\"now\":1000000,\"lastRun\":999970,\"alertsOff\":false,\"tfs\":[\"H1\",\"M15\",\"H8\"],"
            + "\"rows\":["
            + "{\"e8\":\"GBPUSD\",\"name\":\"GBPUSD\",\"cells\":["
            + "{\"state\":\"retest\",\"dir\":\"LONG\",\"bars\":8,\"zoneHi\":1.269,\"zoneLo\":1.26864,\"breakClose\":1.26904,\"distPips\":null,\"close\":1.27012,\"bar\":999000},"
            + "{\"state\":\"shift\",\"dir\":\"SHORT\",\"bars\":0,\"zoneHi\":1.1,\"zoneLo\":1.09,\"breakClose\":1.0895,\"distPips\":null,\"close\":1.0895,\"bar\":999000},"
            + "{\"state\":\"up\",\"dir\":\"\",\"bars\":0,\"zoneHi\":1.2,\"zoneLo\":1.19,\"breakClose\":null,\"distPips\":12.46,\"close\":1.2012,\"bar\":999000}]},"
            + "{\"e8\":\"DOW\",\"name\":\"US30\",\"cells\":["
            + "{\"state\":\"down\",\"dir\":\"\",\"bars\":0,\"zoneHi\":null,\"zoneLo\":null,\"breakClose\":null,\"distPips\":34,\"close\":50000,\"bar\":999000},"
            + "{\"state\":\"none\",\"dir\":\"\",\"bars\":0,\"zoneHi\":null,\"zoneLo\":null,\"breakClose\":null,\"distPips\":null},"
            + "{\"state\":\"shift\",\"dir\":\"LONG\",\"bars\":2,\"zoneHi\":100,\"zoneLo\":99,\"breakClose\":100.5,\"distPips\":null}]}"
            + "],"
            + "\"last\":{\"kind\":\"retest\",\"dir\":\"LONG\",\"e8\":\"GBPUSD\",\"name\":\"GBPUSD\",\"tf\":\"H1\",\"t\":1000000,\"candleTs\":999000}}";

    public static void main(String[] args) throws Exception {
        long nowMs = 1000000L * 1000L;

        // Texts and pips.
        eq("pips whole", Reversals.pipsText(22.0), "22");
        eq("pips round one decimal", Reversals.pipsText(12.46), "12.5");
        eq("pips 34", Reversals.pipsText(34), "34");
        eq("pips NaN", Reversals.pipsText(Double.NaN), "");
        eq("text retest long", Reversals.cellText("retest", "LONG", Double.NaN), "RE-TEST L");
        eq("text retest short", Reversals.cellText("retest", "SHORT", Double.NaN), "RE-TEST S");
        eq("text shift long", Reversals.cellText("shift", "LONG", Double.NaN), "SHIFT L");
        eq("text shift short", Reversals.cellText("shift", "SHORT", Double.NaN), "SHIFT S");
        eq("text shift no dir", Reversals.cellText("shift", "", Double.NaN), "SHIFT");
        eq("text up with pips", Reversals.cellText("up", "", 12.0), "UP 12p");
        eq("text down with pips", Reversals.cellText("down", "", 34.5), "DOWN 34.5p");
        eq("text up no zone", Reversals.cellText("up", "", Double.NaN), "UP");
        eq("text none", Reversals.cellText("none", "", Double.NaN), "\u2014");
        eq("tfs", Reversals.TFS[0] + Reversals.TFS[1] + Reversals.TFS[2], "H1M15H8");
        eq("page url", Reversals.PAGE_URL, "http://127.0.0.1:8787/");
        eq("json object is Android org.json", Reversals.PAYLOAD_V, 1);

        // Full payload, live.
        Reversals m = Reversals.fromPayload(PAYLOAD, nowMs, nowMs, null, nowMs);
        eq("state LIVE", m.state, "LIVE");
        eq("state colors", m.stateBg + "," + m.stateTextColor, Reversals.BG_LIVE + "," + Reversals.FG_LIVE);
        eq("rows parsed", m.rows.size(), 2);
        Reversals.Row r0 = m.rows.get(0);
        eq("row0 sym", r0.sym, "GBPUSD");
        eq("row0 tf 1 text", r0.cells[0].text, "RE-TEST L");
        eq("row0 tf 2 text", r0.cells[1].text, "SHIFT S");
        eq("row0 tf 3 text", r0.cells[2].text, "UP 12.5p");
        eq("row0 tf 1 colors (RE-TEST yellow, dark text)", r0.cells[0].bg + "," + r0.cells[0].fg, Reversals.BG_RETEST + "," + Reversals.FG_RETEST);
        eq("row0 tf 2 colors (SHIFT SHORT red, white text)", r0.cells[1].bg + "," + r0.cells[1].fg, Reversals.BG_SHIFT_SHORT + "," + Reversals.FG_SHIFT);
        eq("row0 tf 3 colors (UP dark blue)", r0.cells[2].bg + "," + r0.cells[2].fg, Reversals.BG_UP + "," + Reversals.FG_UP);
        eq("row0 tf 1 values", r0.cells[0].state + "," + r0.cells[0].dir + "," + r0.cells[0].bars + "," + r0.cells[0].breakClose, "retest,LONG,8,1.26904");
        eq("row0 tf 3 pips", r0.cells[2].distPips, 12.46);

        Reversals.Row r1 = m.rows.get(1);
        eq("row1 sym from chart name", r1.sym, "US30");
        eq("row1 texts", r1.cells[0].text + "|" + r1.cells[1].text + "|" + r1.cells[2].text, "DOWN 34p|\u2014|SHIFT L");
        eq("row1 colors", r1.cells[0].bg + "," + r1.cells[1].bg + "," + r1.cells[2].bg, Reversals.BG_DOWN + "," + Reversals.BG_NONE + "," + Reversals.BG_SHIFT_LONG);
        eq("row1 none colors (neutral, maps in white theme)", r1.cells[1].fg, Reversals.FG_NONE);

        // Mini-card primary time frame: RE-TEST > SHIFT > UP / DOWN > none.
        eq("primary row0 (RE-TEST at H1)", Reversals.primary(r0), 0);
        eq("primary row1 (SHIFT L at H8 beats DOWN at H1)", Reversals.primary(r1), 2);
        Reversals.Row tie = new Reversals.Row();
        tie.cells[0].state = "shift";
        tie.cells[0].dir = "SHORT";
        tie.cells[0].bars = 5;
        tie.cells[1].state = "shift";
        tie.cells[1].dir = "LONG";
        tie.cells[1].bars = 1;
        tie.cells[2].state = "up";
        eq("primary tie on two SHIFTs: newest wins (M15)", Reversals.primary(tie), 1);
        Reversals.Row legs = new Reversals.Row();
        legs.cells[0].state = "down";
        legs.cells[1].state = "down";
        legs.cells[2].state = "none";
        eq("primary legs only: H1", Reversals.primary(legs), 0);

        // Footer and last line.
        eq("footer with last alert", m.footer, "Last: GBPUSD H1 RE-TEST LONG \u00b7 tap = alerts");
        eq("last line shift SHORT", Reversals.lastLine(new org.json.JSONObject("{\"kind\":\"shift\",\"dir\":\"SHORT\",\"name\":\"US30\",\"tf\":\"H8\"}")), "US30 H8 SHIFT SHORT");
        eq("last line uses e8 when name is empty", Reversals.lastLine(new org.json.JSONObject("{\"kind\":\"retest\",\"dir\":\"LONG\",\"e8\":\"DOW\",\"tf\":\"M15\"}")), "DOW M15 RE-TEST LONG");
        eq("last line null", Reversals.lastLine(null), "");
        eq("footer rows + lastRun only: run time ET", Reversals.footer(m.rows, null, 999970).startsWith("Run ") && Reversals.footer(m.rows, null, 999970).endsWith(" ET \u00b7 tap = alerts"), true);
        eq("footer no rows", Reversals.footer(new java.util.ArrayList<Reversals.Row>(), new org.json.JSONObject("{\"kind\":\"shift\"}"), 5), "Tap to open the alerts page");
        eq("et time 1000000 UTC = 08:46 EST", Reversals.etTime(1000000L), "08:46");

        // alertsOff -> OFF (still fresh).
        Reversals off = Reversals.fromPayload(PAYLOAD.replace("\"alertsOff\":false", "\"alertsOff\":true"), nowMs, nowMs, null, nowMs);
        eq("alertsOff -> OFF", off.state, "OFF");
        eq("OFF colors", off.stateBg + "," + off.stateTextColor, Reversals.BG_OFF + "," + Tracker.FG_TEXT);
        eq("OFF keeps rows", off.rows.size(), 2);

        // Stale: old fetch or old server run.
        Reversals st1 = Reversals.fromPayload(PAYLOAD, nowMs - 200000L, nowMs, null, nowMs);
        eq("old fetch -> STALE", st1.state + "," + st1.stateBg + "," + st1.stateTextColor, "STALE," + Reversals.BG_STALE + "," + Reversals.FG_STALE);
        Reversals st2 = Reversals.fromPayload(PAYLOAD.replace("\"lastRun\":999970", "\"lastRun\":990000"), nowMs, nowMs, null, nowMs);
        eq("old server run -> STALE", st2.state, "STALE");
        eq("STALE keeps rows", st2.rows.size(), 2);
        // The payload time is old but the fetch is fresh: run age counts from the payload time + elapsed fetch time.
        Reversals st3 = Reversals.fromPayload(PAYLOAD.replace("\"lastRun\":999970", "\"lastRun\":999400"), nowMs + 1000L, nowMs, null, nowMs + 1000L);
        eq("cron age = payload age + time since fetch (630 s) -> LIVE", st3.state, "LIVE");

        // Empty watch list.
        Reversals empty = Reversals.fromPayload("{\"ok\":true,\"v\":1,\"now\":1000000,\"lastRun\":999970,\"rows\":[],\"last\":null}", nowMs, nowMs, null, nowMs);
        eq("no rows: LIVE, footer hint, message", empty.state + "|" + empty.footer + "|" + (empty.message.length() > 0), "LIVE|Tap to open the alerts page|true");

        // No data / error payloads.
        Reversals nd = Reversals.fromPayload(null, 0L, 0L, null, nowMs);
        eq("null payload -> NO DATA", nd.state + "," + nd.stateBg + "," + nd.rows.size(), "NO DATA," + Reversals.BG_NODATA + ",0");
        Reversals er = Reversals.fromPayload(null, 0L, 5L, "HTTP 500", nowMs);
        eq("null payload + fetch error -> ERROR", er.state + "," + er.stateBg, "ERROR," + Reversals.BG_ERROR);
        eq("bad json -> ERROR", Reversals.fromPayload("not json", nowMs, nowMs, null, nowMs).state, "ERROR");
        eq("ok false -> ERROR", Reversals.fromPayload("{\"ok\":false}", nowMs, nowMs, null, nowMs).state, "ERROR");
        eq("wrong version -> ERROR", Reversals.fromPayload("{\"ok\":true,\"v\":2}", nowMs, nowMs, null, nowMs).state, "ERROR");

        // A cell with no text fields defaults to none; a row without cells = 3 dashes.
        Reversals partial = Reversals.fromPayload("{\"ok\":true,\"v\":1,\"now\":1000000,\"lastRun\":999970,\"rows\":[{\"e8\":\"EURUSD\",\"cells\":[{\"state\":\"retest\"}]},{\"e8\":\"XAUUSD\"}]}", nowMs, nowMs, null, nowMs);
        eq("partial row: missing cells default to none", partial.rows.get(0).cells[1].text + "|" + partial.rows.get(0).cells[2].text + "|" + partial.rows.get(0).sym, "\u2014|\u2014|EURUSD");
        eq("row without cells array: 3 none cells", partial.rows.get(1).cells[0].text + "|" + partial.rows.get(1).cells[2].state, "\u2014|none");

        System.out.println(fails == 0 ? "ReversalsJvmTest PASS (" + checks + " checks)" : "ReversalsJvmTest FAIL " + fails + "/" + checks);
        System.exit(fails == 0 ? 0 : 1);
    }
}
