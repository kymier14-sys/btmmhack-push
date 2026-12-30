package com.btmmhack.adrwidget;

import org.json.JSONObject;

/**
 * Desktop JVM check of the AI Desk overlay pure helpers (AiDesk.java): the 7
 * page ids / paths / URLs, the desk URLs, the tap JSON for POST /api/desk/tap,
 * the dock side / height snap and clamp math and the live strip text from the
 * GET /api/desk/state JSON.
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/AiDeskJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.AiDeskJvmTest
 */
public class AiDeskJvmTest {
    static int fails = 0;

    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static void ok(String name, boolean v) {
        eq(name, v, true);
    }

    public static void main(String[] args) throws Exception {
        // ---- the 7 dashboard pages ----
        eq("pages: 7 ids", AiDesk.PAGE_IDS.length, 7);
        eq("pagePath hl", AiDesk.pagePath("hl"), "/");
        eq("pagePath tracker", AiDesk.pagePath("tracker"), "/tracker");
        eq("pagePath mm-guide", AiDesk.pagePath("mm-guide"), "/mm-guide");
        eq("pagePath trade-plan", AiDesk.pagePath("trade-plan"), "/trade-plan");
        eq("pagePath news", AiDesk.pagePath("news"), "/news");
        eq("pagePath asia", AiDesk.pagePath("asia"), "/asia");
        eq("pagePath box", AiDesk.pagePath("box"), "/box");
        eq("pagePath unknown", AiDesk.pagePath("nope"), null);
        eq("pagePath null", AiDesk.pagePath(null), null);
        // ---- v3.38: the app-screen row of the DASHBOARDS panel (Overlay widgets), not a web page ----
        eq("app page id", AiDesk.APP_PAGE_ID, "overlay");
        eq("app page name", AiDesk.APP_PAGE_NAME, "Overlay widgets");
        eq("app page sub + col", AiDesk.APP_PAGE_SUB + "|" + Integer.toHexString(AiDesk.APP_PAGE_COL), "app screen \u00b7 tabs on the screen edge|ff0f766e");
        ok("isAppPage overlay", AiDesk.isAppPage("overlay"));
        ok("isAppPage hl -> false", !AiDesk.isAppPage("hl"));
        ok("isAppPage null -> false", !AiDesk.isAppPage(null));
        eq("pagePath overlay -> null", AiDesk.pagePath("overlay"), null);
        eq("pageUrl overlay -> null", AiDesk.pageUrl("http://127.0.0.1:8787", "overlay"), null);
        eq("page names row 3 (MM Cycle Guide)", AiDesk.PAGE_NAMES[2] + "|" + AiDesk.PAGE_PATHS[2] + "|" + Integer.toHexString(AiDesk.PAGE_COLS[2]),
                "MM Cycle Guide|/mm-guide|ff6252e8");
        eq("page names row 1 (High Low Alerts)", AiDesk.PAGE_NAMES[0] + "|" + AiDesk.PAGE_PATHS[0], "High Low Alerts|/");
        eq("page names row 7 (Box Record)", AiDesk.PAGE_NAMES[6] + "|" + AiDesk.PAGE_PATHS[6], "Box Record|/box");
        // ---- v3.48: DASHBOARDS panel Option B (grouped tiles) ----
        eq("dash tiles: 8", AiDesk.dashTileCount(), 8);
        eq("dash groups: 3", AiDesk.dashGroupCount(), 3);
        eq("dash group labels", AiDesk.dashGroupName(0) + "|" + AiDesk.dashGroupName(1) + "|" + AiDesk.dashGroupName(2), "TRADING|BRIEFING|RECORDS & TOOLS");
        eq("dash group label out of range", AiDesk.dashGroupName(3) + "|" + AiDesk.dashGroupName(-1), "null|null");
        eq("dash group 0 tiles TRADING", java.util.Arrays.toString(AiDesk.dashGroupTiles(0)), "[0, 1, 2, 3]");
        eq("dash group 1 tiles BRIEFING", java.util.Arrays.toString(AiDesk.dashGroupTiles(1)), "[4, 5]");
        eq("dash group 2 tiles RECORDS & TOOLS", java.util.Arrays.toString(AiDesk.dashGroupTiles(2)), "[6, 7]");
        eq("dash group tiles out of range", AiDesk.dashGroupTiles(3) + "|" + AiDesk.dashGroupTiles(-1), "null|null");
        boolean[] seenDash = new boolean[AiDesk.dashTileCount()];
        int dashSeen = 0;
        for (int g = 0; g < AiDesk.dashGroupCount(); g++) {
            int[] gs = AiDesk.dashGroupTiles(g);
            for (int j = 0; j < gs.length; j++) {
                int i = gs[j];
                if (i >= 0 && i < seenDash.length && !seenDash[i]) {
                    seenDash[i] = true;
                    dashSeen++;
                }
            }
        }
        eq("dash groups cover all 8 tiles once", dashSeen, 8);
        StringBuilder dashIds = new StringBuilder();
        StringBuilder dashCodes = new StringBuilder();
        for (int i = 0; i < AiDesk.dashTileCount(); i++) {
            if (i > 0) {
                dashIds.append(',');
                dashCodes.append(',');
            }
            dashIds.append(AiDesk.dashId(i));
            dashCodes.append(AiDesk.dashCode(i));
        }
        eq("dash ids order", dashIds.toString(), "hl,tracker,mm-guide,trade-plan,news,asia,box,overlay");
        eq("dash badge codes", dashCodes.toString(), "HL,PF,MM,TP,NR,AR,BR,");
        for (int i = 0; i < 7; i++) {
            eq("dash tile " + i + " id/name/col", AiDesk.dashId(i) + "|" + AiDesk.dashName(i) + "|" + Integer.toHexString(AiDesk.dashCol(i)),
                    AiDesk.PAGE_IDS[i] + "|" + AiDesk.PAGE_NAMES[i] + "|" + Integer.toHexString(AiDesk.PAGE_COLS[i]));
            ok("dash tile " + i + " not app", !AiDesk.dashTileIsApp(i));
        }
        eq("dash tile 7 = app", AiDesk.dashId(7) + "|" + AiDesk.dashName(7) + "|" + Integer.toHexString(AiDesk.dashCol(7)) + "|" + AiDesk.dashCode(7) + "|" + AiDesk.dashTileIsApp(7),
                "overlay|Overlay widgets|ff0f766e||true");
        eq("dash out of range", AiDesk.dashId(8) + "|" + AiDesk.dashName(-1) + "|" + AiDesk.dashCode(8) + "|" + AiDesk.dashCol(8), "null|null|null|-1");
        for (int i = 0; i < 8; i++) {
            String id = AiDesk.dashId(i);
            boolean web = AiDesk.pageUrl("http://127.0.0.1:8787", id) != null;
            ok("dash tile " + id + " destination", AiDesk.isAppPage(id) ? !web : web);
        }
        eq("pageUrl mm-guide", AiDesk.pageUrl("http://127.0.0.1:8787", "mm-guide"), "http://127.0.0.1:8787/mm-guide");
        eq("pageUrl root", AiDesk.pageUrl("http://127.0.0.1:8787", "hl"), "http://127.0.0.1:8787/");
        eq("pageUrl unknown", AiDesk.pageUrl("http://127.0.0.1:8787", "x"), null);
        eq("deskUrl", AiDesk.deskUrl("http://127.0.0.1:8787"), "http://127.0.0.1:8787/desk");
        eq("deskChartUrl", AiDesk.deskChartUrl("http://127.0.0.1:8787"), "http://127.0.0.1:8787/desk?mode=chart");

        // ---- tap JSON (POST /api/desk/tap) ----
        eq("tap button", AiDesk.tapJson(AiDesk.TAP_BUTTON), "{\"k\":\"button\"}");
        eq("tap ask", AiDesk.tapJson(AiDesk.TAP_ASK), "{\"k\":\"ask\"}");
        eq("tap chart", AiDesk.tapJson(AiDesk.TAP_CHART), "{\"k\":\"chart\"}");
        eq("tap close", AiDesk.tapJson(AiDesk.TAP_CLOSE), "{\"k\":\"close\"}");
        eq("tap cat ai", AiDesk.tapJson(AiDesk.TAP_CAT, "which", "ai"), "{\"k\":\"cat\",\"which\":\"ai\"}");
        eq("tap cat dash", AiDesk.tapJson(AiDesk.TAP_CAT, "which", "dash"), "{\"k\":\"cat\",\"which\":\"dash\"}");
        eq("tap page mm-guide", AiDesk.tapJson(AiDesk.TAP_PAGE, "page", "mm-guide"), "{\"k\":\"page\",\"page\":\"mm-guide\"}");
        eq("tap soon voice", AiDesk.tapJson(AiDesk.TAP_SOON, "tile", "voice"), "{\"k\":\"soon\",\"tile\":\"voice\"}");
        JSONObject chk = new JSONObject(AiDesk.tapJson(AiDesk.TAP_PAGE, "page", "trade-plan"));
        eq("tap json parses", chk.optString("k") + "|" + chk.optString("page"), "page|trade-plan");
        for (String id : AiDesk.PAGE_IDS) eq("tap page id " + id, new JSONObject(AiDesk.tapJson("page", "page", id)).optString("page"), id);

        // ---- dock: nearest edge, docked x, clamp ----
        eq("side: left -> L", AiDesk.sideForX(0, 32, 1000), "L");
        eq("side: right -> R", AiDesk.sideForX(900, 32, 1000), "R");
        eq("side: just left of centre -> L", AiDesk.sideForX(480, 32, 1000), "L");
        eq("side: just right of centre -> R", AiDesk.sideForX(492, 32, 1000), "R");
        eq("dockX R", AiDesk.dockX("R", 32, 1000, 4), 964);
        eq("dockX L", AiDesk.dockX("L", 32, 1000, 4), 4);
        // edge panel handle (v3.35): flush on the screen edge, square corners at the edge, round inside.
        eq("dockX R flush", AiDesk.dockX("R", 32, 1000, 0), 968);
        eq("dockX L flush", AiDesk.dockX("L", 32, 1000, 0), 0);
        eq("pillRadii L: square left, round right", java.util.Arrays.toString(AiDesk.pillRadii("L", 16f)), "[0.0, 0.0, 16.0, 16.0, 16.0, 16.0, 0.0, 0.0]");
        eq("pillRadii R: square right, round left", java.util.Arrays.toString(AiDesk.pillRadii("R", 16f)), "[16.0, 16.0, 0.0, 0.0, 0.0, 0.0, 16.0, 16.0]");
        eq("pillRadii null -> R", java.util.Arrays.toString(AiDesk.pillRadii(null, 8f)), "[8.0, 8.0, 0.0, 0.0, 0.0, 0.0, 8.0, 8.0]");
        eq("sideIsRight: R, L, null", AiDesk.sideIsRight("R") + "|" + AiDesk.sideIsRight("L") + "|" + AiDesk.sideIsRight(null), "true|false|true");
        eq("clampX low", AiDesk.clampX(-50, 32, 1000), 0);
        eq("clampX high", AiDesk.clampX(990, 32, 1000), 968);
        eq("clampX mid", AiDesk.clampX(300, 32, 1000), 300);
        eq("clampY top", AiDesk.clampY(0, 56, 80, 2000), 80);
        eq("clampY bottom", AiDesk.clampY(1990, 56, 80, 2000), 1944);
        eq("clampY mid", AiDesk.clampY(800, 56, 80, 2000), 800);
        eq("clampY tiny screen stays at top", AiDesk.clampY(100, 56, 80, 100), 80);
        eq("defaultY: 45 % down, centred", AiDesk.defaultY(2000, 56), 872);

        // ---- live strip text ----
        // at = 2026-12-25 20:32 UTC = 15:32 EST (winter).
        String good = "{\"ok\":true,\"now\":1798230730,\"lastTap\":{\"at\":1798230720,\"k\":\"page\",\"label\":\"MM Cycle Guide \\u00b7 BTCUSD M15\"},"
                + "\"lastLine\":{\"at\":1798230720,\"kind\":\"tick\",\"text\":\"GBP/USD M15 new LONG signal at 1.2768\",\"engine\":\"gemini\"},"
                + "\"feed\":[],\"taps\":12,\"ai\":{\"mode\":\"auto\",\"callsToday\":19,\"cap\":400}}";
        AiDesk.State s = AiDesk.parseState(good);
        ok("state ok", s.ok);
        eq("strip1 from lastTap", AiDesk.strip1(s), "Watching your taps \u00b7 last: MM Cycle Guide \u00b7 BTCUSD M15");
        eq("strip2 from lastLine with ET time", AiDesk.strip2(s), "Last answer: GBP/USD M15 new LONG signal at 1.2768 \u00b7 15:32 ET");
        eq("etHHMM winter (EST)", AiDesk.etHHMM(1798230720L), "15:32");
        eq("etHHMM summer (EDT)", AiDesk.etHHMM(1782907200L), "08:00");

        AiDesk.State e = AiDesk.parseState("{\"ok\":true,\"lastTap\":null,\"lastLine\":null}");
        ok("empty state ok", e.ok);
        eq("strip1 empty -> nothing yet", AiDesk.strip1(e), "Watching your taps \u00b7 last: nothing yet");
        eq("strip2 empty -> no line yet", AiDesk.strip2(e), "Last answer: no line yet");

        AiDesk.State w = AiDesk.parseState("{\"ok\":true,\"lastTap\":{\"k\":\"button\"},\"lastLine\":{\"at\":0,\"text\":\"\"}}");
        eq("label missing -> nothing yet", AiDesk.strip1(w), "Watching your taps \u00b7 last: nothing yet");
        eq("text missing -> no line yet", AiDesk.strip2(w), "Last answer: no line yet");

        // ---- offline (null, empty, bad JSON, ok false) ----
        AiDesk.State o1 = AiDesk.parseState(null);
        AiDesk.State o2 = AiDesk.parseState("");
        AiDesk.State o3 = AiDesk.parseState("not json");
        AiDesk.State o4 = AiDesk.parseState("{\"ok\":false,\"error\":\"x\"}");
        ok("offline states: ok false", !o1.ok && !o2.ok && !o3.ok && !o4.ok);
        eq("offline strip1", AiDesk.strip1(o4), "Desk offline \u00b7 server not reachable");
        eq("offline strip2 empty", AiDesk.strip2(o4), "");
        eq("null state offline", AiDesk.strip1(null) + "|" + AiDesk.strip2(null), "Desk offline \u00b7 server not reachable|");

        // ---- v3.55 build 2: input tile keys, ask/live reply parsers ----
        eq("input tiles: 6 in order", java.util.Arrays.toString(AiDesk.INPUT_TILES), "[screen, voice, live, camera, gallery, file]");
        eq("input tile constants", AiDesk.TAP_SCREEN + "|" + AiDesk.TAP_VOICE + "|" + AiDesk.TAP_LIVE + "|" + AiDesk.TAP_CAMERA + "|" + AiDesk.TAP_GALLERY + "|" + AiDesk.TAP_FILE,
                "screen|voice|live|camera|gallery|file");
        for (String tile : AiDesk.INPUT_TILES) {
            ok("isInputTile " + tile, AiDesk.isInputTile(tile));
            eq("inputTapJson " + tile, AiDesk.inputTapJson(tile), "{\"k\":\"" + tile + "\"}");
        }
        ok("isInputTile rejects old keys", !AiDesk.isInputTile("soon") && !AiDesk.isInputTile("ask") && !AiDesk.isInputTile("") && !AiDesk.isInputTile(null));
        eq("inputTapJson unknown -> null", AiDesk.inputTapJson("soon") + "|" + AiDesk.inputTapJson(null), "null|null");
        eq("old soon tap still builds", AiDesk.tapJson(AiDesk.TAP_SOON, "tile", "voice"), "{\"k\":\"soon\",\"tile\":\"voice\"}");

        AiDesk.AskReply ar = AiDesk.parseAskReply("{\"ok\":true,\"answer\":\"GBP/USD is near the H1 high.\",\"engine\":\"gemini\",\"at\":5}");
        eq("parseAskReply ok", ar.ok + "|" + ar.answer + "|" + ar.engine + "|" + ar.error, "true|GBP/USD is near the H1 high.|gemini|");
        AiDesk.AskReply ae = AiDesk.parseAskReply("{\"ok\":false,\"error\":\"Gemini quota is out\"}");
        eq("parseAskReply error", ae.ok + "|" + ae.error, "false|Gemini quota is out");
        eq("parseAskReply ok false no error -> default", AiDesk.parseAskReply("{\"ok\":false}").error, "The desk did not answer.");
        eq("parseAskReply null/empty/bad JSON", AiDesk.parseAskReply(null).ok + "|" + AiDesk.parseAskReply("").ok + "|" + AiDesk.parseAskReply("<html>").error, "false|false|Server reply is not JSON.");

        AiDesk.LiveReply lr = AiDesk.parseLiveReply("{\"ok\":true,\"answer\":\"Watch the H1 box.\",\"heard\":\"what changed\",\"audio\":\"AAAA\",\"audioMime\":\"audio/pcm;rate=24000\",\"engine\":\"gemini-live\"}");
        eq("parseLiveReply ok", lr.ok + "|" + lr.answer + "|" + lr.heard + "|" + lr.audio + "|" + lr.audioMime + "|" + lr.engine + "|" + lr.error,
                "true|Watch the H1 box.|what changed|AAAA|audio/pcm;rate=24000|gemini-live|");
        AiDesk.LiveReply le = AiDesk.parseLiveReply("{\"ok\":false,\"error\":\"Gemini Live timed out\"}");
        eq("parseLiveReply error", le.ok + "|" + le.error, "false|Gemini Live timed out");
        eq("parseLiveReply ok false no error -> default", AiDesk.parseLiveReply("{\"ok\":false}").error, "Gemini Live did not answer.");
        eq("parseLiveReply null/bad JSON", AiDesk.parseLiveReply(null).ok + "|" + AiDesk.parseLiveReply("nope").error, "false|Server reply is not JSON.");

        System.out.println(fails == 0 ? "AiDeskJvmTest PASS" : "AiDeskJvmTest FAIL " + fails);
        if (fails > 0) System.exit(1);
    }
}
