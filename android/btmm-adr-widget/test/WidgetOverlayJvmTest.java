package com.btmmhack.adrwidget;

import java.util.Arrays;

/**
 * Desktop JVM check of the floating widget overlay pure helpers (WidgetOverlay.java):
 * the virtual widget id, the 4 widget kinds, onFor, the edge tab lines, the card size
 * math (v3.57: Mini = scale 0 + the swipe-to-open helpers), the pair watch list
 * contribution, the default tab height and the state line.
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/WidgetOverlayJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.WidgetOverlayJvmTest
 */
public class WidgetOverlayJvmTest {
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
        // ---- virtual widget id + the 4 kinds ----
        eq("virtual id", WidgetOverlay.ID, 990001);
        eq("kinds: 4", WidgetOverlay.KINDS.length, 4);
        eq("kind names", Arrays.toString(WidgetOverlay.KIND_NAMES),
                "[Pair Chart, MM Cycle Guide, News Releases, Trade Plan]");
        eq("kind order", WidgetOverlay.KINDS[0] + "|" + WidgetOverlay.KINDS[1] + "|" + WidgetOverlay.KINDS[2] + "|"
                + WidgetOverlay.KINDS[3], "chart|mm|news|tradeplan");
        eq("legacy pattern reads as mm", WidgetOverlay.normalizeKind("pattern"), "mm");
        eq("normalize kind null -> chart", WidgetOverlay.normalizeKind(null), "chart");
        eq("normalize kind bad -> chart", WidgetOverlay.normalizeKind("nope"), "chart");
        eq("normalize kind old hl -> chart", WidgetOverlay.normalizeKind("hl"), "chart");
        eq("next kind chart -> mm", WidgetOverlay.nextKind("chart"), "mm");
        eq("next kind old hl -> mm", WidgetOverlay.nextKind("hl"), "mm");
        eq("next kind mm -> news", WidgetOverlay.nextKind("mm"), "news");
        eq("next kind old pattern -> news", WidgetOverlay.nextKind("pattern"), "news");
        eq("next kind news -> tradeplan", WidgetOverlay.nextKind("news"), "tradeplan");
        eq("next kind tradeplan -> chart", WidgetOverlay.nextKind("tradeplan"), "chart");
        eq("next kind unknown -> mm", WidgetOverlay.nextKind("zzz"), "mm");
        eq("kind name chart", WidgetOverlay.kindName("chart"), "Pair Chart");
        eq("kind name tradeplan", WidgetOverlay.kindName("tradeplan"), "Trade Plan");
        eq("kind name unknown -> Pair Chart", WidgetOverlay.kindName(null), "Pair Chart");

        // ---- onFor: the overlay shows only the kind saved in ov_kind, and only while on ----
        ok("onFor on chart chart", WidgetOverlay.onFor(true, "chart", "chart"));
        ok("onFor on old hl reads as chart", WidgetOverlay.onFor(true, "hl", "chart"));
        ok("onFor on old hl hl -> false", !WidgetOverlay.onFor(true, "hl", "hl"));
        ok("onFor on mm mm", WidgetOverlay.onFor(true, "mm", "mm"));
        ok("onFor on old pattern reads as mm", WidgetOverlay.onFor(true, "pattern", "mm"));
        ok("onFor on news news", WidgetOverlay.onFor(true, "news", "news"));
        ok("onFor on tradeplan tradeplan", WidgetOverlay.onFor(true, "tradeplan", "tradeplan"));
        ok("onFor off chart chart -> false", !WidgetOverlay.onFor(false, "chart", "chart"));
        ok("onFor on chart hl -> false", !WidgetOverlay.onFor(true, "chart", "hl"));
        ok("onFor on news chart -> false", !WidgetOverlay.onFor(true, "news", "chart"));
        ok("onFor on null kind -> false", !WidgetOverlay.onFor(true, null, "news"));
        ok("onFor on bad saved kind reads as chart", WidgetOverlay.onFor(true, "bad", "chart"));

        // ---- pair kinds ----
        ok("pair kind chart", WidgetOverlay.isPairKind("chart"));
        ok("old hl is not a pair kind", !WidgetOverlay.isPairKind("hl"));
        ok("pair kind mm", WidgetOverlay.isPairKind("mm"));
        ok("pair kind old pattern reads as mm", WidgetOverlay.isPairKind("pattern"));
        ok("news is not a pair kind", !WidgetOverlay.isPairKind("news"));
        ok("tradeplan is not a pair kind", !WidgetOverlay.isPairKind("tradeplan"));
        ok("null is not a pair kind", !WidgetOverlay.isPairKind(null));

        // ---- edge tab lines ----
        eq("shortName BTCUSD", WidgetOverlay.shortName("BTCUSD"), "BTC");
        eq("shortName GBPJPY", WidgetOverlay.shortName("GBPJPY"), "GBP");
        eq("shortName xauusd lower", WidgetOverlay.shortName("xauusd"), "XAU");
        eq("shortName NSDQ", WidgetOverlay.shortName("NSDQ"), "NSDQ");
        eq("shortName WTI", WidgetOverlay.shortName("WTI"), "WTI");
        eq("shortName NIKKEI (6 letters -> first 3)", WidgetOverlay.shortName("NIKKEI"), "NIK");
        eq("shortName BRENT (5)", WidgetOverlay.shortName("BRENT"), "BRENT");
        eq("shortName null", WidgetOverlay.shortName(null), "...");
        eq("shortName empty", WidgetOverlay.shortName("  "), "...");
        eq("tabLine1 chart", WidgetOverlay.tabLine1("chart", "BTCUSD"), "BTC");
        eq("tabLine1 hl", WidgetOverlay.tabLine1("hl", "GBPUSD"), "GBP");
        eq("tabLine1 old pattern reads as MM", WidgetOverlay.tabLine1("pattern", "NSDQ"), "NSDQ");
        eq("tabLine1 news", WidgetOverlay.tabLine1("news", null), "NEWS");
        eq("tabLine1 tradeplan", WidgetOverlay.tabLine1("tradeplan", null), "PLAN");
        eq("tabLine1 chart no pair", WidgetOverlay.tabLine1("chart", null), "...");
        eq("tabLine2 chart H1", WidgetOverlay.tabLine2("chart", "H1"), "H1");
        eq("tabLine2 old hl 4h -> empty", WidgetOverlay.tabLine2("hl", "4h"), "");
        eq("tabLine2 old hl 15m -> empty", WidgetOverlay.tabLine2("hl", "15m"), "");
        eq("tabLine2 chart null -> H1", WidgetOverlay.tabLine2("chart", null), "H1");
        eq("tabLine2 mm null -> M15", WidgetOverlay.tabLine2("mm", null), "M15");
        eq("tabLine2 old pattern ignores H8 -> M15", WidgetOverlay.tabLine2("pattern", "h8"), "M15");
        eq("tabLine2 news empty", WidgetOverlay.tabLine2("news", "H1"), "");
        eq("tabLine2 tradeplan empty", WidgetOverlay.tabLine2("tradeplan", null), "");

        // ---- card size (dp per kind, px with the 320 dp / 48 dp margin rule, screen clamp) ----
        eq("cardDp chart", Arrays.toString(WidgetOverlay.cardDp("chart")), "[300, 310]");
        eq("cardDp old hl falls to chart", Arrays.toString(WidgetOverlay.cardDp("hl")), "[300, 310]");
        eq("cardDp mm", Arrays.toString(WidgetOverlay.cardDp("mm")), "[300, 310]");
        eq("cardDp old pattern reads as mm", Arrays.toString(WidgetOverlay.cardDp("pattern")), "[300, 310]");
        eq("cardDp news", Arrays.toString(WidgetOverlay.cardDp("news")), "[300, 310]");
        eq("cardDp tradeplan", Arrays.toString(WidgetOverlay.cardDp("tradeplan")), "[300, 440]");
        // 1080 px / 3.0: min(960, 1080 - 144 = 936) = 936 wide; chart 930 high; max 2400 - 216 = 2184.
        eq("cardSizePx chart 1080x2400 @3", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 3.0f)), "[936, 930]");
        eq("cardSizeDp chart 1080x2400 @3", Arrays.toString(WidgetOverlay.cardSizeDp("chart", 1080, 2400, 3.0f)), "[312, 310]");
        eq("cardSizeDp mm 1080x2400 @3", Arrays.toString(WidgetOverlay.cardSizeDp("mm", 1080, 2400, 3.0f)), "[312, 310]");
        eq("cardSizeDp news 1080x2400 @3", Arrays.toString(WidgetOverlay.cardSizeDp("news", 1080, 2400, 3.0f)), "[312, 310]");
        eq("cardSizeDp tradeplan 1080x1920 @3", Arrays.toString(WidgetOverlay.cardSizeDp("tradeplan", 1080, 1920, 3.0f)), "[312, 440]");
        // Trade Plan card taller than a 1280 px screen: height clamped to 1280 - 216 = 1064 px (355 dp).
        eq("cardSizePx tradeplan clamped 1080x1280 @3", Arrays.toString(WidgetOverlay.cardSizePx("tradeplan", 1080, 1280, 3.0f)), "[936, 1064]");
        // 2.75 density: min(880, 1080 - 132 = 948) = 880 wide; mm 310 * 2.75 = 852.5 -> 853 high.
        eq("cardSizePx mm 1080x2400 @2.75", Arrays.toString(WidgetOverlay.cardSizePx("mm", 1080, 2400, 2.75f)), "[880, 853]");
        // Narrow screen: width = 900 - 144 = 756.
        eq("cardSizePx chart 900x1600 @3", Arrays.toString(WidgetOverlay.cardSizePx("chart", 900, 1600, 3.0f)), "[756, 930]");
        // Bad density reads as 1.0: chart on 1080x2400 -> width min(320, 1032) = 320, height 310.
        eq("cardSizePx chart density 0 -> 1.0", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 0f)), "[320, 310]");

        // ---- default tab height: AI Desk default + 72 dp ----
        eq("defaultY 2000 @1", WidgetOverlay.defaultY(2000, 56, 1.0f), 944);
        eq("defaultY 2400 @3", WidgetOverlay.defaultY(2400, 168, 3.0f), AiDesk.defaultY(2400, 168) + 216);

        // ---- phone server watch list contribution ----
        eq("pairsOf chart", Arrays.toString(WidgetOverlay.pairsOf("chart", "BTCUSD")), "[BTCUSD]");
        eq("pairsOf old hl empty", Arrays.toString(WidgetOverlay.pairsOf("hl", "GBPUSD")), "[]");
        eq("pairsOf mm", Arrays.toString(WidgetOverlay.pairsOf("mm", "NSDQ")), "[NSDQ]");
        eq("pairsOf old pattern reads as mm", Arrays.toString(WidgetOverlay.pairsOf("pattern", "NSDQ")), "[NSDQ]");
        eq("pairsOf news empty", Arrays.toString(WidgetOverlay.pairsOf("news", "BTCUSD")), "[]");
        eq("pairsOf tradeplan empty", Arrays.toString(WidgetOverlay.pairsOf("tradeplan", "BTCUSD")), "[]");
        eq("pairsOf chart no pair", Arrays.toString(WidgetOverlay.pairsOf("chart", null)), "[]");
        eq("pairsOf chart blank pair", Arrays.toString(WidgetOverlay.pairsOf("chart", "  ")), "[]");

        // ---- MainActivity state line ----
        eq("state off", WidgetOverlay.stateText(false, "chart", "BTCUSD", "H1", "R"), "Floating widget: OFF");
        eq("state chart on right", WidgetOverlay.stateText(true, "chart", "BTCUSD", "H1", "R"),
                "Floating widget: ON \u00b7 Pair Chart \u00b7 BTCUSD \u00b7 H1 \u00b7 right edge (tap the tab to open)");
        eq("state old hl reads as Pair Chart", WidgetOverlay.stateText(true, "hl", null, null, "L"),
                "Floating widget: ON \u00b7 Pair Chart \u00b7 pick a pair \u00b7 H1 \u00b7 left edge (tap the tab to open)");
        eq("state mm M15", WidgetOverlay.stateText(true, "mm", "NSDQ", null, "R"),
                "Floating widget: ON \u00b7 MM Cycle Guide \u00b7 NSDQ \u00b7 M15 \u00b7 right edge (tap the tab to open)");
        eq("state old pattern reads as MM", WidgetOverlay.stateText(true, "pattern", "NSDQ", "H8", "R"),
                "Floating widget: ON \u00b7 MM Cycle Guide \u00b7 NSDQ \u00b7 M15 \u00b7 right edge (tap the tab to open)");
        eq("state news", WidgetOverlay.stateText(true, "news", null, "", "R"),
                "Floating widget: ON \u00b7 News Releases \u00b7 right edge (tap the tab to open)");
        eq("state tradeplan left", WidgetOverlay.stateText(true, "tradeplan", null, "", "L"),
                "Floating widget: ON \u00b7 Trade Plan \u00b7 left edge (tap the tab to open)");

        // ---- v3.37 / v3.38: up to 24 tab slots, virtual ids ID + i, per-slot prefs keys ----
        eq("MAX_SLOTS", WidgetOverlay.MAX_SLOTS, 24);
        eq("slot ids 0..23", WidgetOverlay.slotId(0) + "|" + WidgetOverlay.slotId(1) + "|" + WidgetOverlay.slotId(23), "990001|990002|990024");
        eq("slotOf 990001", WidgetOverlay.slotOf(990001), 0);
        eq("slotOf 990002", WidgetOverlay.slotOf(990002), 1);
        eq("slotOf 990024", WidgetOverlay.slotOf(990024), 23);
        eq("slotOf 990025 -> -1", WidgetOverlay.slotOf(990025), -1);
        eq("slotOf 990000 -> -1", WidgetOverlay.slotOf(990000), -1);
        eq("slotOf 312 (launcher widget) -> -1", WidgetOverlay.slotOf(312), -1);
        eq("slotOf -1 -> -1", WidgetOverlay.slotOf(-1), -1);
        ok("isSlotId 990003", WidgetOverlay.isSlotId(990003));
        ok("isSlotId 990024", WidgetOverlay.isSlotId(990024));
        ok("isSlotId 990025 -> false", !WidgetOverlay.isSlotId(990025));
        ok("isSlotId 42 -> false", !WidgetOverlay.isSlotId(42));
        eq("slotKey slot 0 = v3.36 key", WidgetOverlay.slotKey(WidgetOverlay.K_ON, 0), "ov_on");
        eq("slotKey slot 1", WidgetOverlay.slotKey(WidgetOverlay.K_ON, 1), "ov_on1");
        eq("slotKey slot 5 kind", WidgetOverlay.slotKey(WidgetOverlay.K_KIND, 5), "ov_kind5");
        eq("slotKey slot 23 kind", WidgetOverlay.slotKey(WidgetOverlay.K_KIND, 23), "ov_kind23");
        eq("slotKey slot 2 side", WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, 2), "ov_side2");
        eq("slotKey slot 3 y", WidgetOverlay.slotKey(WidgetOverlay.K_Y, 3), "ov_y3");
        eq("selected slot key", WidgetOverlay.K_SEL, "ov_sel");
        // v3.38 auto-stack: base (AI Desk default + 72 dp) + 72 dp per active tab on the same edge before this slot
        eq("STACK_STEP_DP", WidgetOverlay.STACK_STEP_DP, 72);
        eq("stackY 0 before @1", WidgetOverlay.stackY(2000, 56, 1.0f, 0), 944);
        eq("stackY 1 before @1", WidgetOverlay.stackY(2000, 56, 1.0f, 1), 1016);
        eq("stackY 5 before @1", WidgetOverlay.stackY(2000, 56, 1.0f, 5), 1304);
        eq("stackY -3 before -> 0 @1", WidgetOverlay.stackY(2000, 56, 1.0f, -3), 944);
        eq("stackY 1 before @3", WidgetOverlay.stackY(2400, 168, 3.0f, 1), AiDesk.defaultY(2400, 168) + 432);
        eq("stackY 0 before @3", WidgetOverlay.stackY(2400, 168, 3.0f, 0), AiDesk.defaultY(2400, 168) + 216);
        eq("defaultY = stackY 0 before", WidgetOverlay.defaultY(2000, 56, 1.0f), 944);
        // per-tab state line
        eq("slot state off", WidgetOverlay.slotStateText(2, false, "chart", "BTCUSD", "H1", "R"), "Tab 3: OFF");
        eq("slot state chart on", WidgetOverlay.slotStateText(1, true, "chart", "BTCUSD", "H1", "R"),
                "Tab 2: ON \u00b7 Pair Chart \u00b7 BTCUSD \u00b7 H1 \u00b7 right edge (tap the tab to open)");
        eq("slot state news left", WidgetOverlay.slotStateText(0, true, "news", null, "", "L"),
                "Tab 1: ON \u00b7 News Releases \u00b7 left edge (tap the tab to open)");

        // ---- v3.38: overlay widget dashboard rows ----
        eq("sideName L", WidgetOverlay.sideName("L"), "left");
        eq("sideName R", WidgetOverlay.sideName("R"), "right");
        eq("sideName null -> right", WidgetOverlay.sideName(null), "right");
        eq("rowTitle slot 1 chart", WidgetOverlay.rowTitle(1, "chart"), "Tab 2 \u00b7 Pair Chart");
        eq("rowTitle slot 23 bad kind -> Pair Chart", WidgetOverlay.rowTitle(23, "bad"), "Tab 24 \u00b7 Pair Chart");
        eq("rowTitle slot 99 clamped to 24", WidgetOverlay.rowTitle(99, "news"), "Tab 24 \u00b7 News Releases");
        eq("rowSub chart", WidgetOverlay.rowSub("chart", "BTCUSD", "H1", "R"), "BTCUSD \u00b7 H1 \u00b7 right edge");
        eq("rowSub hl default tf left", WidgetOverlay.rowSub("hl", "GBPUSD", null, "L"), "GBPUSD \u00b7 H1 \u00b7 left edge");
        eq("rowSub mm no pair", WidgetOverlay.rowSub("mm", null, null, "R"), "no pair yet \u00b7 M15 \u00b7 right edge");
        eq("rowSub news", WidgetOverlay.rowSub("news", null, "", "L"), "left edge");
        eq("rowSub tradeplan", WidgetOverlay.rowSub("tradeplan", null, null, "R"), "right edge");
        eq("dashboardState 3 yes", WidgetOverlay.dashboardState(3, true), "3 of 24 tabs on \u00b7 overlay permission: yes");
        eq("dashboardState 0 no", WidgetOverlay.dashboardState(0, false), "0 of 24 tabs on \u00b7 overlay permission: NO");
        eq("kindHint chart", WidgetOverlay.kindHint("chart"), "one pair \u00b7 H1 / M15 / H8 / M1 chart");
        eq("kindHint old hl falls to chart", WidgetOverlay.kindHint("hl"), "one pair \u00b7 H1 / M15 / H8 / M1 chart");
        eq("kindHint mm", WidgetOverlay.kindHint("mm"), "one symbol \u00b7 next-session playbook (15-minute bars)");
        eq("kindHint old pattern reads as mm", WidgetOverlay.kindHint("pattern"), "one symbol \u00b7 next-session playbook (15-minute bars)");
        eq("kindHint news", WidgetOverlay.kindHint("news"), "next high-priority releases");
        eq("kindHint tradeplan", WidgetOverlay.kindHint("tradeplan"), "PROP FUNDING plan + E8 trade log");

        // ---- v3.39: 1x / 2x / 3x card size scale ----
        eq("K_CX", WidgetOverlay.K_CX, "ov_cx");
        eq("K_CY", WidgetOverlay.K_CY, "ov_cy");
        eq("K_SCALE", WidgetOverlay.K_SCALE, "ov_scale");
        eq("slotKey cx slot 0", WidgetOverlay.slotKey(WidgetOverlay.K_CX, 0), "ov_cx");
        eq("slotKey cy slot 2", WidgetOverlay.slotKey(WidgetOverlay.K_CY, 2), "ov_cy2");
        eq("slotKey scale slot 1", WidgetOverlay.slotKey(WidgetOverlay.K_SCALE, 1), "ov_scale1");
        eq("slotKey scale slot 23", WidgetOverlay.slotKey(WidgetOverlay.K_SCALE, 23), "ov_scale23");
        eq("scale default", WidgetOverlay.SCALE_DEFAULT, 2);
        eq("normalizeScale 1", WidgetOverlay.normalizeScale(1), 1);
        eq("normalizeScale 2", WidgetOverlay.normalizeScale(2), 2);
        eq("normalizeScale 3", WidgetOverlay.normalizeScale(3), 3);
        eq("normalizeScale 0 = Mini (v3.57)", WidgetOverlay.normalizeScale(0), 0);
        eq("normalizeScale 9 -> default 2", WidgetOverlay.normalizeScale(9), 2);
        eq("nextScale 1 -> 2", WidgetOverlay.nextScale(1), 2);
        eq("nextScale 2 -> 3", WidgetOverlay.nextScale(2), 3);
        eq("nextScale 3 -> 0 (Mini)", WidgetOverlay.nextScale(3), 0);
        eq("nextScale 0 (Mini) -> 1", WidgetOverlay.nextScale(0), 1);
        eq("scaleName 1", WidgetOverlay.scaleName(1), "1x small");
        eq("scaleName 2", WidgetOverlay.scaleName(2), "2x medium");
        eq("scaleName 3", WidgetOverlay.scaleName(3), "3x large");
        eq("scaleName 0 -> Mini", WidgetOverlay.scaleName(0), "Mini");
        eq("scaleName 9 -> 2x medium (9 reads as 2)", WidgetOverlay.scaleName(9), "2x medium");
        // card size in dp per kind and scale
        eq("cardDp chart 1x", Arrays.toString(WidgetOverlay.cardDp("chart", 1)), "[260, 250]");
        eq("cardDp chart 2x", Arrays.toString(WidgetOverlay.cardDp("chart", 2)), "[300, 310]");
        eq("cardDp chart 3x", Arrays.toString(WidgetOverlay.cardDp("chart", 3)), "[420, 380]");
        eq("cardDp old hl 1x falls to chart", Arrays.toString(WidgetOverlay.cardDp("hl", 1)), "[260, 250]");
        eq("cardDp old hl 3x falls to chart", Arrays.toString(WidgetOverlay.cardDp("hl", 3)), "[420, 380]");
        eq("cardDp mm 1x", Arrays.toString(WidgetOverlay.cardDp("mm", 1)), "[260, 255]");
        eq("cardDp mm 3x", Arrays.toString(WidgetOverlay.cardDp("mm", 3)), "[420, 400]");
        eq("cardDp news 1x", Arrays.toString(WidgetOverlay.cardDp("news", 1)), "[260, 250]");
        eq("cardDp news 3x", Arrays.toString(WidgetOverlay.cardDp("news", 3)), "[420, 380]");
        eq("cardDp tradeplan 1x", Arrays.toString(WidgetOverlay.cardDp("tradeplan", 1)), "[260, 360]");
        eq("cardDp tradeplan 2x", Arrays.toString(WidgetOverlay.cardDp("tradeplan", 2)), "[300, 440]");
        eq("cardDp tradeplan 3x", Arrays.toString(WidgetOverlay.cardDp("tradeplan", 3)), "[420, 540]");
        // the 4-arg/2-arg defaults are the 2x medium size (same as the old 3-arg calls)
        eq("cardDp chart default = 2x", Arrays.toString(WidgetOverlay.cardDp("chart")), Arrays.toString(WidgetOverlay.cardDp("chart", 2)));
        // phone screen 1080 x 2400 @ 2.625: 1x = 683 px (260 dp), 2x = 840 px (320 dp), 3x = 1038 px (screen - 16 dp = 395 dp)
        eq("cardSizePx chart 1x phone", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 1)), "[683, 656]");
        eq("cardSizePx chart 2x phone", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 2)), "[840, 814]");
        eq("cardSizePx chart 3x phone", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 3)), "[1038, 998]");
        eq("cardSizePx mm 3x phone", Arrays.toString(WidgetOverlay.cardSizePx("mm", 1080, 2400, 2.625f, 3)), "[1038, 1050]");
        eq("cardSizePx tradeplan 1x phone", Arrays.toString(WidgetOverlay.cardSizePx("tradeplan", 1080, 2400, 2.625f, 1)), "[683, 945]");
        eq("cardSizePx tradeplan 3x phone", Arrays.toString(WidgetOverlay.cardSizePx("tradeplan", 1080, 2400, 2.625f, 3)), "[1038, 1418]");
        eq("cardSizePx chart 1x 1080x2400 @3", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 3.0f, 1)), "[780, 750]");
        eq("cardSizePx chart 3x 1080x2400 @3", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 3.0f, 3)), "[1032, 1140]");
        eq("cardSizeDp chart 1x phone", Arrays.toString(WidgetOverlay.cardSizeDp("chart", 1080, 2400, 2.625f, 1)), "[260, 250]");
        eq("cardSizeDp chart 2x phone", Arrays.toString(WidgetOverlay.cardSizeDp("chart", 1080, 2400, 2.625f, 2)), "[320, 310]");
        eq("cardSizeDp chart 3x phone", Arrays.toString(WidgetOverlay.cardSizeDp("chart", 1080, 2400, 2.625f, 3)), "[395, 380]");
        eq("cardSizeDp 3-arg = 2x", Arrays.toString(WidgetOverlay.cardSizeDp("chart", 1080, 2400, 2.625f)), "[320, 310]");
        ok("3x wider than 2x wider than 1x", WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 3)[0]
                > WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 2)[0]
                && WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 2)[0]
                > WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 1)[0]);
        ok("3x card fits the screen", WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 3)[0] <= 1080 - 16 * 2.625f + 0.5f);
        // scale 9 / -1 read as 2x (medium) = the default
        eq("cardSizePx scale 9 = 2x", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 9)), "[840, 814]");
        eq("cardSizePx scale -1 = 2x", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, -1)), "[840, 814]");

        // ---- v3.57: Mini size (scale 0 = the mini card, 150 x 160 dp) ----
        eq("SCALE_MINI", WidgetOverlay.SCALE_MINI, 0);
        eq("SCALE_MIN", WidgetOverlay.SCALE_MIN, 0);
        eq("SCALE_MAX", WidgetOverlay.SCALE_MAX, 3);
        eq("K_SCALE still ov_scale", WidgetOverlay.K_SCALE, "ov_scale");
        eq("normalizeScale -1 -> 2", WidgetOverlay.normalizeScale(-1), 2);
        eq("normalizeScale 4 -> 2", WidgetOverlay.normalizeScale(4), 2);
        eq("scaleName 4 -> 2x medium", WidgetOverlay.scaleName(4), "2x medium");
        eq("scaleName -1 -> 2x medium", WidgetOverlay.scaleName(-1), "2x medium");
        eq("nextScale -1 (2x) -> 3", WidgetOverlay.nextScale(-1), 3);
        eq("nextScale 4 (2x) -> 3", WidgetOverlay.nextScale(4), 3);
        eq("nextScale cycle 0 -> 1 -> 2 -> 3 -> 0",
                WidgetOverlay.nextScale(WidgetOverlay.nextScale(WidgetOverlay.nextScale(WidgetOverlay.nextScale(0)))), 0);
        eq("cardDp chart mini", Arrays.toString(WidgetOverlay.cardDp("chart", 0)), "[150, 160]");
        eq("cardDp mm mini", Arrays.toString(WidgetOverlay.cardDp("mm", 0)), "[150, 160]");
        eq("cardDp news mini", Arrays.toString(WidgetOverlay.cardDp("news", 0)), "[150, 160]");
        eq("cardDp tradeplan mini", Arrays.toString(WidgetOverlay.cardDp("tradeplan", 0)), "[150, 160]");
        eq("cardDp old hl mini falls to chart", Arrays.toString(WidgetOverlay.cardDp("hl", 0)), "[150, 160]");
        // phone 1080 x 2400 @ 2.625: 150 * 2.625 = 393.75 -> 394 px, 160 * 2.625 = 420 px
        eq("cardSizePx chart mini phone", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 0)), "[394, 420]");
        eq("cardSizePx mm mini phone", Arrays.toString(WidgetOverlay.cardSizePx("mm", 1080, 2400, 2.625f, 0)), "[394, 420]");
        eq("cardSizePx news mini phone", Arrays.toString(WidgetOverlay.cardSizePx("news", 1080, 2400, 2.625f, 0)), "[394, 420]");
        eq("cardSizePx tradeplan mini phone", Arrays.toString(WidgetOverlay.cardSizePx("tradeplan", 1080, 2400, 2.625f, 0)), "[394, 420]");
        eq("cardSizeDp chart mini phone", Arrays.toString(WidgetOverlay.cardSizeDp("chart", 1080, 2400, 2.625f, 0)), "[150, 160]");
        eq("cardSizeDp mm mini phone", Arrays.toString(WidgetOverlay.cardSizeDp("mm", 1080, 2400, 2.625f, 0)), "[150, 160]");
        eq("cardSizeDp news mini phone", Arrays.toString(WidgetOverlay.cardSizeDp("news", 1080, 2400, 2.625f, 0)), "[150, 160]");
        eq("cardSizeDp tradeplan mini phone", Arrays.toString(WidgetOverlay.cardSizeDp("tradeplan", 1080, 2400, 2.625f, 0)), "[150, 160]");
        eq("cardSizeDp chart mini @3", Arrays.toString(WidgetOverlay.cardSizeDp("chart", 1080, 2400, 3.0f, 0)), "[150, 160]");
        eq("cardSizeDp tradeplan mini @2.75", Arrays.toString(WidgetOverlay.cardSizeDp("tradeplan", 1080, 2400, 2.75f, 0)), "[150, 160]");
        eq("cardSizePx chart mini density 0 -> 1.0", Arrays.toString(WidgetOverlay.cardSizePx("chart", 1080, 2400, 0f, 0)), "[150, 160]");
        // narrow screen: the width floor is now 120 dp (160 px screen @1.0: min(150, 160 - 48 = 112) -> 120)
        eq("cardSizePx mini narrow screen floor 120 dp", Arrays.toString(WidgetOverlay.cardSizePx("chart", 160, 400, 1.0f, 0)), "[120, 160]");
        ok("Mini smaller than 1x (px)", WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 0)[0]
                < WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 1)[0]
                && WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 0)[1]
                < WidgetOverlay.cardSizePx("chart", 1080, 2400, 2.625f, 1)[1]);
        ok("1x taller than Mini for tradeplan", WidgetOverlay.cardSizePx("tradeplan", 1080, 2400, 2.625f, 0)[1]
                < WidgetOverlay.cardSizePx("tradeplan", 1080, 2400, 2.625f, 1)[1]);
        // a Mini card is below every provider's mini threshold, so all 4 kinds draw their mini layout
        for (String kind : WidgetOverlay.KINDS) {
            int[] miniDp = WidgetOverlay.cardSizeDp(kind, 1080, 2400, 2.625f, 0);
            eq("mini card triggers the provider mini layout: " + kind,
                    ChartWidgetProvider.isMini(miniDp[0], miniDp[1]) && MmPlaybook.isMini(miniDp[0], miniDp[1])
                            && NewsWidgetProvider.isMini(miniDp[0], miniDp[1])
                            && TradePlan.isMini(miniDp[0], miniDp[1]), true);
        }
        // 1x chart / mm / news / trade plan stay full cards (mm 1x is 260 x 255 dp)
        ok("1x chart / news / tradeplan sizes are not mini", !ChartWidgetProvider.isMini(260, 250)
                && !NewsWidgetProvider.isMini(260, 250) && !TradePlan.isMini(260, 360));
        ok("2x / 3x sizes are not mini", !ChartWidgetProvider.isMini(320, 310) && !NewsWidgetProvider.isMini(320, 310)
                && !TradePlan.isMini(320, 440) && !ChartWidgetProvider.isMini(420, 380));
        ok("Mini scale inside the mini layouts' clamp", ChartWidgetProvider.miniScaleFor(150, 160) > 0.8f
                && ChartWidgetProvider.miniScaleFor(150, 160) <= 1.9f && NewsWidgetProvider.miniScaleFor(150, 160) > 0.8f
                && NewsWidgetProvider.miniScaleFor(150, 160) <= 1.9f
                && TradePlan.miniScale(150, 160) > 0.75f && TradePlan.miniScale(150, 160) <= 1.4f);

        // ---- v3.57: swipe helpers (swipe the edge tab toward the screen center = open the card) ----
        eq("SWIPE_MIN_DP", WidgetOverlay.SWIPE_MIN_DP, 24f);
        ok("swipeAim R inward", WidgetOverlay.swipeAim("R", -30f, -4f));
        ok("swipeAim R inward up-right slant", WidgetOverlay.swipeAim("R", -30f, 20f));
        ok("swipeAim R outward false", !WidgetOverlay.swipeAim("R", 30f, -4f));
        ok("swipeAim L inward", WidgetOverlay.swipeAim("L", 30f, 4f));
        ok("swipeAim L outward false", !WidgetOverlay.swipeAim("L", -30f, 4f));
        ok("swipeAim vertical false", !WidgetOverlay.swipeAim("R", -5f, -30f));
        ok("swipeAim vertical L false", !WidgetOverlay.swipeAim("L", 5f, 30f));
        ok("swipeAim diagonal equal false", !WidgetOverlay.swipeAim("R", -30f, -30f));
        ok("swipeAim zero false", !WidgetOverlay.swipeAim("R", 0f, 0f));
        ok("swipeAim null side reads as R", WidgetOverlay.swipeAim(null, -30f, -4f) && !WidgetOverlay.swipeAim(null, 30f, -4f));
        ok("swipeOpen R -30 at 24", WidgetOverlay.swipeOpen("R", -30f, -4f, 24f));
        ok("swipeOpen R -24 at 24 (edge)", WidgetOverlay.swipeOpen("R", -24f, 6f, 24f));
        ok("swipeOpen R -20 at 24 false", !WidgetOverlay.swipeOpen("R", -20f, -4f, 24f));
        ok("swipeOpen R outward false", !WidgetOverlay.swipeOpen("R", 30f, -4f, 24f));
        ok("swipeOpen L +30 at 24", WidgetOverlay.swipeOpen("L", 30f, 4f, 24f));
        ok("swipeOpen L -30 false", !WidgetOverlay.swipeOpen("L", -30f, 4f, 24f));
        ok("swipeOpen vertical false", !WidgetOverlay.swipeOpen("R", -30f, -40f, 24f));
        ok("swipeOpen 24 dp in px on the phone (63 px) opens", WidgetOverlay.swipeOpen("R", -63f, 10f, WidgetOverlay.SWIPE_MIN_DP * 2.625f));
        ok("swipeOpen 60 px < 24 dp (63 px) does not open", !WidgetOverlay.swipeOpen("R", -60f, 10f, WidgetOverlay.SWIPE_MIN_DP * 2.625f));

        // ---- v3.62: vertical slide on a floating Pair Chart card = time frame step ----
        eq("TF_SWIPE_DP", WidgetOverlay.TF_SWIPE_DP, 18f);
        ok("tfSwipeStart up", WidgetOverlay.tfSwipeStart(2f, -30f, 8f));
        ok("tfSwipeStart down", WidgetOverlay.tfSwipeStart(-3f, 25f, 8f));
        ok("tfSwipeStart horizontal false", !WidgetOverlay.tfSwipeStart(-30f, 4f, 8f));
        ok("tfSwipeStart diagonal equal false", !WidgetOverlay.tfSwipeStart(-20f, -20f, 8f));
        ok("tfSwipeStart below slop false", !WidgetOverlay.tfSwipeStart(1f, -5f, 8f));
        eq("tfSwipeDir up = next", WidgetOverlay.tfSwipeDir(-20f, 18f), 1);
        eq("tfSwipeDir down = previous", WidgetOverlay.tfSwipeDir(20f, 18f), -1);
        eq("tfSwipeDir short up = 0", WidgetOverlay.tfSwipeDir(-17f, 18f), 0);
        eq("tfSwipeDir short down = 0", WidgetOverlay.tfSwipeDir(17f, 18f), 0);
        eq("tfSwipeDir edge up = next", WidgetOverlay.tfSwipeDir(-18f, 18f), 1);
        eq("tfSwipeDir edge down = previous", WidgetOverlay.tfSwipeDir(18f, 18f), -1);
        eq("tfSwipeDir zero = 0", WidgetOverlay.tfSwipeDir(0f, 18f), 0);
        eq("TF slide up H1 -> M15", ChartData.stepTf(ChartData.TF_H1, 1), ChartData.TF_M15);
        eq("TF slide up M15 -> H8", ChartData.stepTf(ChartData.TF_M15, 1), ChartData.TF_H8);
        eq("TF slide up H8 -> M1", ChartData.stepTf(ChartData.TF_H8, 1), ChartData.TF_M1);
        eq("TF slide up M1 -> H1", ChartData.stepTf(ChartData.TF_M1, 1), ChartData.TF_H1);
        eq("TF slide down H1 -> M1", ChartData.stepTf(ChartData.TF_H1, -1), ChartData.TF_M1);
        eq("TF slide down M1 -> H8", ChartData.stepTf(ChartData.TF_M1, -1), ChartData.TF_H8);
        eq("TF slide down H8 -> M15", ChartData.stepTf(ChartData.TF_H8, -1), ChartData.TF_M15);
        eq("TF slide down M15 -> H1", ChartData.stepTf(ChartData.TF_M15, -1), ChartData.TF_H1);
        eq("TF step 0 keeps frame", ChartData.stepTf(ChartData.TF_H8, 0), ChartData.TF_H8);
        eq("TF prevTf inverse of nextTf", ChartData.prevTf(ChartData.nextTf(ChartData.TF_M15)), ChartData.TF_M15);

        // ---- v3.39: auto tabs fit the screen edge (fitY) ----
        // 2000 px screen @1.0, tab 56, top 32, bottom 1920: first = 944, hi = 1864, 72 dp step.
        eq("fitY n=1", WidgetOverlay.fitY(0, 1, 2000, 56, 32, 1920, 1.0f), 944);
        eq("fitY n=1 = defaultY", WidgetOverlay.fitY(0, 1, 2000, 56, 32, 1920, 1.0f), WidgetOverlay.defaultY(2000, 56, 1.0f));
        eq("fitY 2 tabs k=0", WidgetOverlay.fitY(0, 2, 2000, 56, 32, 1920, 1.0f), 944);
        eq("fitY 2 tabs k=1", WidgetOverlay.fitY(1, 2, 2000, 56, 32, 1920, 1.0f), 1016);
        eq("fitY 8 tabs stack fits k=7", WidgetOverlay.fitY(7, 8, 2000, 56, 32, 1920, 1.0f), 1448);
        eq("fitY 8 tabs stack fits k=3", WidgetOverlay.fitY(3, 8, 2000, 56, 32, 1920, 1.0f), 1160);
        // 13 steps of 72 dp do not fit (1880 > 1864) -> touching at tabH (56): 944 + k * 56
        eq("fitY 14 tabs touching k=0", WidgetOverlay.fitY(0, 14, 2000, 56, 32, 1920, 1.0f), 944);
        eq("fitY 14 tabs touching k=13", WidgetOverlay.fitY(13, 14, 2000, 56, 32, 1920, 1.0f), 1672);
        eq("fitY 14 tabs touching k=5", WidgetOverlay.fitY(5, 14, 2000, 56, 32, 1920, 1.0f), 1224);
        // 19 steps of 56 dp do not fit (2008 > 1864) -> even spread from 32 to 1864 over 19 steps (1832 px)
        eq("fitY 20 tabs spread k=0", WidgetOverlay.fitY(0, 20, 2000, 56, 32, 1920, 1.0f), 32);
        eq("fitY 20 tabs spread k=1", WidgetOverlay.fitY(1, 20, 2000, 56, 32, 1920, 1.0f), 128);
        eq("fitY 20 tabs spread k=10", WidgetOverlay.fitY(10, 20, 2000, 56, 32, 1920, 1.0f), 996);
        eq("fitY 20 tabs spread k=19", WidgetOverlay.fitY(19, 20, 2000, 56, 32, 1920, 1.0f), 1864);
        eq("fitY 24 tabs spread k=0", WidgetOverlay.fitY(0, 24, 2000, 56, 32, 1920, 1.0f), 32);
        eq("fitY 24 tabs spread k=11", WidgetOverlay.fitY(11, 24, 2000, 56, 32, 1920, 1.0f), 908);
        eq("fitY 24 tabs spread k=23", WidgetOverlay.fitY(23, 24, 2000, 56, 32, 1920, 1.0f), 1864);
        eq("fitY k past n-1 clamps", WidgetOverlay.fitY(99, 20, 2000, 56, 32, 1920, 1.0f), 1864);
        eq("fitY n=0 reads as 1", WidgetOverlay.fitY(0, 0, 2000, 56, 32, 1920, 1.0f), 944);
        // clamping: first is above the top limit / below the bottom limit
        eq("fitY below top clamps to top", WidgetOverlay.fitY(0, 1, 2000, 56, 1000, 1100, 1.0f), 1000);
        eq("fitY above bottom clamps to bottom", WidgetOverlay.fitY(0, 1, 2000, 56, 32, 900, 1.0f), 844);
        eq("fitY density 0 -> 1.0", WidgetOverlay.fitY(0, 1, 2000, 56, 32, 1920, 0f), 944);
        // 2400 px @3.0 (168 px tab): first = defaultY + 216 = 1212
        eq("fitY 2400 @3 k=0", WidgetOverlay.fitY(0, 2, 2400, 168, 60, 2300, 3.0f), AiDesk.defaultY(2400, 168) + 216);
        eq("fitY 2400 @3 k=1", WidgetOverlay.fitY(1, 2, 2400, 168, 60, 2300, 3.0f), AiDesk.defaultY(2400, 168) + 432);
        ok("fitY spread monotonic", WidgetOverlay.fitY(3, 24, 2000, 56, 32, 1920, 1.0f) > WidgetOverlay.fitY(2, 24, 2000, 56, 32, 1920, 1.0f));

        // ---- v3.43: bulk add planner (WidgetOverlay.bulkPlan) ----
        // order kept, all fit
        WidgetOverlay.BulkPlan bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD", "GBPUSD", "XAUUSD"), 4, Arrays.asList("NSDQ"), 12);
        eq("bulk all fit: add in order", bp.add.toString(), "[EURUSD, GBPUSD, XAUUSD]");
        eq("bulk all fit: skipped", bp.skippedSlots + "|" + bp.skippedPairs, "0|0");
        // free slot limit: 2 free, 3 picked -> first 2 added, 1 skipped for slots
        bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD", "GBPUSD", "XAUUSD"), 2, Arrays.asList("NSDQ"), 12);
        eq("bulk slots limit: add", bp.add.toString(), "[EURUSD, GBPUSD]");
        eq("bulk slots limit: skipped", bp.skippedSlots + "|" + bp.skippedPairs, "1|0");
        // zero free slots -> nothing added, all skipped for slots
        bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD", "GBPUSD"), 0, Arrays.asList("NSDQ"), 12);
        eq("bulk zero slots: add empty", bp.add.toString(), "[]");
        eq("bulk zero slots: skipped", bp.skippedSlots + "|" + bp.skippedPairs, "2|0");
        // negative free slots reads as 0
        bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD"), -3, Arrays.asList("NSDQ"), 12);
        eq("bulk negative slots: add empty", bp.add.toString(), "[]");
        eq("bulk negative slots: skipped", bp.skippedSlots + "|" + bp.skippedPairs, "1|0");
        // a pair already in the watch list does not count against maxPairs
        bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD"), 3, Arrays.asList("EURUSD", "GBPUSD"), 2);
        eq("bulk existing watch-list pair fits at the limit", bp.add.toString(), "[EURUSD]");
        eq("bulk existing watch-list pair: skipped", bp.skippedSlots + "|" + bp.skippedPairs, "0|0");
        // a new pair is skipped once the watch list reaches maxPairs (NSDQ + EURUSD + GBPUSD = 3)
        bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD", "GBPUSD", "XAUUSD"), 3, Arrays.asList("NSDQ"), 3);
        eq("bulk pairs limit: add", bp.add.toString(), "[EURUSD, GBPUSD]");
        eq("bulk pairs limit: skipped", bp.skippedSlots + "|" + bp.skippedPairs, "0|1");
        // watch list already full: only pairs already in it fit
        bp = WidgetOverlay.bulkPlan(Arrays.asList("XAUUSD", "NSDQ", "EURUSD"), 5, Arrays.asList("NSDQ", "BTCUSD"), 2);
        eq("bulk full watch list: only known pair", bp.add.toString(), "[NSDQ]");
        eq("bulk full watch list: skipped pairs", bp.skippedSlots + "|" + bp.skippedPairs, "0|2");
        // a pair that is picked twice is added once (no counter)
        bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD", "GBPUSD", "EURUSD"), 5, Arrays.asList("NSDQ"), 12);
        eq("bulk duplicate picked once", bp.add.toString(), "[EURUSD, GBPUSD]");
        eq("bulk duplicate: skipped 0", bp.skippedSlots + "|" + bp.skippedPairs, "0|0");
        // null / empty codes ignored; null watch list reads as empty; null selection -> empty plan
        bp = WidgetOverlay.bulkPlan(Arrays.asList(null, "", "EURUSD", null), 1, null, 12);
        eq("bulk null/empty ignored, null watch list", bp.add.toString() + "|" + bp.skippedSlots + "|" + bp.skippedPairs, "[EURUSD]|0|0");
        bp = WidgetOverlay.bulkPlan(null, 4, Arrays.asList("NSDQ"), 12);
        eq("bulk null selection: empty plan", bp.add.toString() + "|" + bp.skippedSlots + "|" + bp.skippedPairs, "[]|0|0");
        // slot limit is checked before the pair limit: with 2 free slots and maxPairs 3 (NSDQ + 2 new),
        // the third pair counts as a slot skip, not a pair skip
        bp = WidgetOverlay.bulkPlan(Arrays.asList("EURUSD", "GBPUSD", "XAUUSD"), 2, Arrays.asList("NSDQ"), 3);
        eq("bulk slot limit before pair limit", bp.add.toString() + "|" + bp.skippedSlots + "|" + bp.skippedPairs, "[EURUSD, GBPUSD]|1|0");
        // mixed: 1 free slot, maxPairs 1 (NSDQ already in the watch list): the first picked new pair is skipped
        // for the pair limit, then the known pair NSDQ fits in the free slot
        bp = WidgetOverlay.bulkPlan(Arrays.asList("BTCUSD", "NSDQ"), 1, Arrays.asList("NSDQ"), 1);
        eq("bulk mixed limits: new pair skipped, known pair fits", bp.add.toString() + "|" + bp.skippedSlots + "|" + bp.skippedPairs, "[NSDQ]|0|1");

        // ---- v3.46 drag-to-trash bin ----
        float td = 2.625f;
        int[] tb = WidgetOverlay.trashBox(1080, 2340, 63, td);
        int tsize = Math.round(58f * td);
        eq("trash box size 58dp", tb[2], tsize);
        eq("trash box centered", tb[0], (1080 - tsize) / 2);
        eq("trash box above inset + margin", tb[1], 2340 - 63 - Math.round(18f * td) - tsize);
        eq("trash box clamps to top 24dp", WidgetOverlay.trashBox(400, 80, 0, 1f)[1], 24);
        eq("trash box density 0 -> 1", WidgetOverlay.trashBox(400, 400, 0, 0f)[2], 58);
        int[] box = {471, 1924, 58}; // 1000x2000, density 1, inset 0: center (500, 1953), grab radius 43.5
        ok("trash hit center", WidgetOverlay.trashHit(486, 1925, 28, 56, box));
        ok("trash hit inside grab radius (40 px right)", WidgetOverlay.trashHit(526, 1925, 28, 56, box));
        ok("trash miss outside grab radius (60 px right)", !WidgetOverlay.trashHit(546, 1925, 28, 56, box));
        ok("trash miss far above", !WidgetOverlay.trashHit(486, 1400, 28, 56, box));
        ok("trash miss null box", !WidgetOverlay.trashHit(486, 1925, 28, 56, null));
        ok("trash miss empty box", !WidgetOverlay.trashHit(486, 1925, 28, 56, new int[]{0, 0, 0}));

        // ---- v3.83 hide / show all floating tabs ----
        eq("hidden pref key", WidgetOverlay.K_HIDDEN, "ov_hidden");
        ok("tab shown: on + ready + not hidden", WidgetOverlay.tabShown(true, true, false));
        ok("tab not shown when hidden", !WidgetOverlay.tabShown(true, true, true));
        ok("tab not shown when slot off", !WidgetOverlay.tabShown(false, true, false));
        ok("tab not shown when no pair yet", !WidgetOverlay.tabShown(true, false, false));
        eq("AI Desk menu row: hide", WidgetOverlay.tabsToggleLabel(false), "HIDE TABS");
        eq("AI Desk menu row: show", WidgetOverlay.tabsToggleLabel(true), "SHOW TABS");
        eq("hidden note on", WidgetOverlay.hiddenNote(true), " \u00b7 HIDDEN (opens again with this app)");
        eq("hidden note off", WidgetOverlay.hiddenNote(false), "");

        System.out.println(fails == 0 ? "WidgetOverlayJvmTest PASS" : "WidgetOverlayJvmTest FAIL " + fails);
        if (fails > 0) System.exit(1);
    }
}
