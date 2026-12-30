package com.btmmhack.adrwidget;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * AI Desk overlay button (v3.34): pure helpers, no Android view or Context use
 * here, so a desktop JVM test (AiDeskJvmTest) can check them beside json.jar.
 * Holds the tap keys and the tap JSON for POST /api/desk/tap, the 7 dashboard
 * page ids / names / paths, the desk URLs, the dock side / height snap math and
 * the live strip text from GET /api/desk/state.
 */
final class AiDesk {
    static final String K_WANT = "desk_want";     // the button service is on
    static final String K_HIDDEN = "desk_hidden"; // hidden with X / the Hide button until the app opens
    static final String K_SIDE = "desk_side";     // "L" or "R" (docked edge)
    static final String K_Y = "desk_y";           // pill top, px
    static final String K_STRIP1 = "desk_strip1"; // last strip line 1 (shown while the fresh GET runs)
    static final String K_STRIP2 = "desk_strip2";

    // Tap keys (POST /api/desk/tap {"k": ...}).
    static final String TAP_BUTTON = "button";
    static final String TAP_CAT = "cat";       // + which: ai | dash
    static final String TAP_BACK = "back";
    static final String TAP_CLOSE = "close";
    static final String TAP_HIDE = "hide";
    static final String TAP_ASK = "ask";
    static final String TAP_CHART = "chart";
    static final String TAP_PAGE = "page";     // + page: hl | tracker | mm-guide | trade-plan | news | asia | box
    static final String TAP_SOON = "soon";     // old v3.34..v3.54 tag (kept so old app builds still log)
    // Build 2 (v3.55): the six input tiles log their own key (POST /api/desk/tap {"k":"screen"} ...).
    static final String TAP_SCREEN = "screen";
    static final String TAP_VOICE = "voice";
    static final String TAP_LIVE = "live";
    static final String TAP_CAMERA = "camera";
    static final String TAP_GALLERY = "gallery";
    static final String TAP_FILE = "file";
    static final String[] INPUT_TILES = { "screen", "voice", "live", "camera", "gallery", "file" };

    // The 7 dashboard pages, same order as the menu.
    static final String[] PAGE_IDS = { "hl", "tracker", "mm-guide", "trade-plan", "news", "asia", "box" };
    static final String[] PAGE_NAMES = { "High Low Alerts", "Peak Formations", "MM Cycle Guide", "Trade Plan", "News Releases", "Asia Report", "Box Record" };
    static final String[] PAGE_PATHS = { "/", "/tracker", "/mm-guide", "/trade-plan", "/news", "/asia", "/box" };
    static final int[] PAGE_COLS = { 0xFF2E7BD6, 0xFF1E9658, 0xFF6252E8, 0xFFBE8210, 0xFFC84682, 0xFF148C96, 0xFF5A6E8C };

    // The DASHBOARDS panel row after the 7 web pages (v3.38): an app screen (not a web page), the overlay widget dashboard.
    static final String APP_PAGE_ID = "overlay";
    static final String APP_PAGE_NAME = "Overlay widgets";
    static final String APP_PAGE_SUB = "app screen \u00b7 tabs on the screen edge";
    static final int APP_PAGE_COL = 0xFF0F766E;

    // DASHBOARDS panel Option B (v3.48): grouped tiles. The 8 tiles in panel order = the 7 web pages,
    // then the Overlay widgets app screen; 3 groups with a label each.
    static final String[] DASH_IDS = { "hl", "tracker", "mm-guide", "trade-plan", "news", "asia", "box", "overlay" };
    static final String[] DASH_CODES = { "HL", "PF", "MM", "TP", "NR", "AR", "BR", "" }; // "" = 4-square app icon
    static final String[] DASH_GROUP_NAMES = { "TRADING", "BRIEFING", "RECORDS & TOOLS" };
    static final int[][] DASH_GROUPS = { { 0, 1, 2, 3 }, { 4, 5 }, { 6, 7 } };

    // Strip text (GET /api/desk/state).
    static final String STRIP_WATCH = "Watching your taps \u00b7 last: ";
    static final String STRIP_NONE = "Watching your taps \u00b7 last: nothing yet";
    static final String STRIP_OFFLINE = "Desk offline \u00b7 server not reachable";
    static final String STRIP_NO_LINE = "Last answer: no line yet";

    private AiDesk() {}

    static int pageIndex(String id) {
        if (id == null) return -1;
        for (int i = 0; i < PAGE_IDS.length; i++) if (PAGE_IDS[i].equals(id)) return i;
        return -1;
    }

    /** Page path ("/mm-guide") of a page id, or null when the id is unknown. */
    static String pagePath(String id) {
        int i = pageIndex(id);
        return i < 0 ? null : PAGE_PATHS[i];
    }

    /** True for the app-screen tile of the DASHBOARDS panel (Overlay widgets, v3.38): opens the app screen, not a web page. */
    static boolean isAppPage(String id) {
        return APP_PAGE_ID.equals(id);
    }

    // ---- DASHBOARDS panel Option B (v3.48): grouped tiles, pure helpers ----

    /** Number of tiles in the DASHBOARDS panel (7 web pages + Overlay widgets). */
    static int dashTileCount() {
        return DASH_IDS.length;
    }

    /** Number of tile groups in the DASHBOARDS panel (TRADING, BRIEFING, RECORDS & TOOLS). */
    static int dashGroupCount() {
        return DASH_GROUPS.length;
    }

    /** Tile id at index i ("hl" ... "overlay"), or null when out of range. */
    static String dashId(int i) {
        return i < 0 || i >= DASH_IDS.length ? null : DASH_IDS[i];
    }

    /** Tile name at index i, or null when out of range. */
    static String dashName(int i) {
        if (i < 0 || i >= DASH_IDS.length) return null;
        return i < PAGE_NAMES.length ? PAGE_NAMES[i] : APP_PAGE_NAME;
    }

    /** Tile badge code at index i (HL, PF, MM, TP, NR, AR, BR; "" = 4-square app icon), or null when out of range. */
    static String dashCode(int i) {
        return i < 0 || i >= DASH_CODES.length ? null : DASH_CODES[i];
    }

    /** Tile badge colour at index i, or -1 when out of range. */
    static int dashCol(int i) {
        if (i < 0 || i >= DASH_IDS.length) return -1;
        return i < PAGE_COLS.length ? PAGE_COLS[i] : APP_PAGE_COL;
    }

    /** True when tile i is the Overlay widgets app screen (not a web page). */
    static boolean dashTileIsApp(int i) {
        return i >= 0 && i < DASH_IDS.length && isAppPage(DASH_IDS[i]);
    }

    /** Group label g (TRADING, BRIEFING, RECORDS & TOOLS), or null when out of range. */
    static String dashGroupName(int g) {
        return g < 0 || g >= DASH_GROUP_NAMES.length ? null : DASH_GROUP_NAMES[g];
    }

    /** Tile indices of group g, or null when out of range. */
    static int[] dashGroupTiles(int g) {
        return g < 0 || g >= DASH_GROUPS.length ? null : DASH_GROUPS[g];
    }

    /** Full page URL for the browser (base = Api.BASE, no trailing slash). */
    static String pageUrl(String base, String id) {
        String p = pagePath(id);
        return p == null ? null : base + p;
    }

    static String deskUrl(String base) {
        return base + "/desk";
    }

    static String deskChartUrl(String base) {
        return base + "/desk?mode=chart";
    }

    /** True when the tile is one of the six build 2 inputs (screen, voice, live, camera, gallery, file). */
    static boolean isInputTile(String tile) {
        if (tile == null) return false;
        for (int i = 0; i < INPUT_TILES.length; i++) if (INPUT_TILES[i].equals(tile)) return true;
        return false;
    }

    /** Tap JSON for an input tile: {"k":"screen"} ... (only known tile names). */
    static String inputTapJson(String tile) {
        return isInputTile(tile) ? tapJson(tile) : null;
    }

    /** Parsed reply of POST /api/desk/ask (text, chart, picture or file). */
    static final class AskReply {
        boolean ok = false;
        String answer = "";
        String engine = "";
        String error = "";
    }

    static AskReply parseAskReply(String json) {
        AskReply a = new AskReply();
        if (json == null || json.length() == 0) {
            a.error = "Server reply is empty.";
            return a;
        }
        try {
            JSONObject o = new JSONObject(json);
            a.ok = o.optBoolean("ok", false);
            a.answer = o.optString("answer", "");
            a.engine = o.optString("engine", "");
            a.error = o.optString("error", "");
            if (!a.ok && a.error.length() == 0) a.error = "The desk did not answer.";
        } catch (Exception e) {
            a.error = "Server reply is not JSON.";
        }
        return a;
    }

    /** Parsed reply of POST /api/desk/live (Gemini Live voice): text, heard words, PCM 24 kHz audio (base64). */
    static final class LiveReply {
        boolean ok = false;
        String answer = "";
        String heard = "";
        String audio = "";
        String audioMime = "";
        String engine = "";
        String error = "";
    }

    static LiveReply parseLiveReply(String json) {
        LiveReply a = new LiveReply();
        if (json == null || json.length() == 0) {
            a.error = "Server reply is empty.";
            return a;
        }
        try {
            JSONObject o = new JSONObject(json);
            a.ok = o.optBoolean("ok", false);
            a.answer = o.optString("answer", "");
            a.heard = o.optString("heard", "");
            a.audio = o.optString("audio", "");
            a.audioMime = o.optString("audioMime", "");
            a.engine = o.optString("engine", "");
            a.error = o.optString("error", "");
            if (!a.ok && a.error.length() == 0) a.error = "Gemini Live did not answer.";
        } catch (Exception e) {
            a.error = "Server reply is not JSON.";
        }
        return a;
    }

    /** Tap JSON without a field: {"k":"button"}. */
    static String tapJson(String k) {
        return "{\"k\":\"" + k + "\"}";
    }

    /** Tap JSON with one field: {"k":"page","page":"mm-guide"}. Inputs are internal constants only. */
    static String tapJson(String k, String field, String value) {
        return "{\"k\":\"" + k + "\"," + "\"" + field + "\":\"" + value + "\"}";
    }

    static boolean sideIsRight(String side) {
        return !"L".equals(side);
    }

    /** Docked edge for a pill whose left edge is x: "L" or "R" (nearest edge by the pill centre). */
    static String sideForX(int x, int pillW, int screenW) {
        return x + pillW / 2 < screenW / 2 ? "L" : "R";
    }

    /** Docked x for a side: margin from the left edge, or margin from the right edge. margin 0 = flush on the edge (edge panel handle). */
    static int dockX(String side, int pillW, int screenW, int margin) {
        if ("L".equals(side)) return margin;
        return screenW - pillW - margin;
    }

    /** Pill corner radii (x, y x 4: top-left, top-right, bottom-right, bottom-left) for a docked side, like an edge panel handle: square at the screen edge, round inside. */
    static float[] pillRadii(String side, float r) {
        if ("L".equals(side)) return new float[] { 0f, 0f, r, r, r, r, 0f, 0f };
        return new float[] { r, r, 0f, 0f, 0f, 0f, r, r };
    }

    /** Pill x kept on the screen while dragging. */
    static int clampX(int x, int pillW, int screenW) {
        int hi = Math.max(0, screenW - pillW);
        return Math.max(0, Math.min(x, hi));
    }

    /** Pill y kept between the top limit and the bottom limit (the lowest y of the pill top edge). */
    static int clampY(int y, int pillH, int top, int bottom) {
        int hi = Math.max(top, bottom - pillH);
        return Math.max(top, Math.min(y, hi));
    }

    /** First-run height: about 45 % down the screen, pill centred on that line. */
    static int defaultY(int screenH, int pillH) {
        return Math.round(screenH * 0.45f) - pillH / 2;
    }

    /** Parsed GET /api/desk/state (only what the strip shows). */
    static final class State {
        boolean ok = false;
        String lastLabel = null;
        String lastLineText = null;
        long lastLineAt = 0L;
    }

    static State parseState(String json) {
        State s = new State();
        if (json == null || json.length() == 0) return s;
        try {
            JSONObject o = new JSONObject(json);
            if (!o.optBoolean("ok", false)) return s;
            s.ok = true;
            JSONObject tap = o.optJSONObject("lastTap");
            if (tap != null) {
                String lbl = tap.optString("label", "");
                if (lbl.length() > 0) s.lastLabel = lbl;
            }
            JSONObject line = o.optJSONObject("lastLine");
            if (line != null) {
                String txt = line.optString("text", "");
                if (txt.length() > 0) {
                    s.lastLineText = txt;
                    s.lastLineAt = line.optLong("at", 0L);
                }
            }
        } catch (Exception e) {
            return new State();
        }
        return s;
    }

    /** Strip line 1: what the desk watched last, or the offline text. */
    static String strip1(State s) {
        if (s == null || !s.ok) return STRIP_OFFLINE;
        if (s.lastLabel == null || s.lastLabel.length() == 0) return STRIP_NONE;
        return STRIP_WATCH + s.lastLabel;
    }

    /** Strip line 2: the last desk line with its Eastern Time, or "no line yet" (empty when offline). */
    static String strip2(State s) {
        if (s == null || !s.ok) return "";
        if (s.lastLineText == null || s.lastLineText.length() == 0) return STRIP_NO_LINE;
        return "Last answer: " + s.lastLineText + " \u00b7 " + etHHMM(s.lastLineAt) + " ET";
    }

    /** HH:mm in Eastern Time (America/New_York: EST in winter, EDT in summer). */
    static String etHHMM(long atSec) {
        try {
            SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
            return f.format(new Date(atSec * 1000L));
        } catch (Exception e) {
            return "--:--";
        }
    }
}
