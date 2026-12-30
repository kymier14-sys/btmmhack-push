package com.btmmhack.adrwidget;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;

/**
 * Floating widget overlay (v3.36): pure helpers, no Android view or Context
 * use here, so a desktop JVM test (WidgetOverlayJvmTest) can check them beside
 * json.jar. The floating widget slots (v3.38: up to MAX_SLOTS = 24) each show
 * one of the 4 card widgets (Pair Chart, MM Cycle Guide, News Releases,
 * Trade Plan) in an overlay window under the virtual widget id ID +
 * slot: the providers render it with the same
 * RemoteViews code and the same per-widget prefs keys (chart_pair_990001 ...)
 * as a home-screen widget. A small white tab sits on the screen edge (edge
 * panel style); tap the tab = the widget card slides out; swipe the tab
 * toward the middle of the screen = the same (v3.57); drag the tab up / down
 * = move it along its edge (Edit > Edge moves it to the other edge). Card
 * size: Mini (v3.57: 150 x 160 dp, the mini card), 1x small, 2x medium
 * (default), 3x large. Research UI only: no orders, not financial advice.
 */
final class WidgetOverlay {
    /** Virtual widget id of the floating widget (far above launcher widget ids, which are small). */
    static final int ID = 990001;

    // Widget kinds (the 4 card widgets). v3.45: High/Low Break was removed; an old saved "hl" reads as chart.
    // v3.63: Pattern Agent was removed; the old saved "pattern" kind reads as the MM Cycle Guide (KIND_MM).
    static final String KIND_CHART = "chart";
    static final String KIND_MM = "mm";
    static final String KIND_LEGACY_PATTERN = "pattern";
    static final String KIND_NEWS = "news";
    static final String KIND_TRADEPLAN = "tradeplan";
    static final String[] KINDS = {KIND_CHART, KIND_MM, KIND_NEWS, KIND_TRADEPLAN};
    static final String[] KIND_NAMES = {"Pair Chart", "MM Cycle Guide", "News Releases", "Trade Plan"};

    // Overlay prefs keys. v3.37: slots; slot 0 keeps the v3.36 keys, slots 1.. add the slot number.
    // v3.38: MAX_SLOTS 24 (ids 990001..990024), managed in the overlay widget dashboard.
    static final String K_ON = "ov_on";       // floating widget is on (slot 0); slot i > 0: ov_on<i>
    static final String K_KIND = "ov_kind";   // chart | mm | news | tradeplan (old pattern reads as mm)
    static final String K_SIDE = "ov_side";   // "L" or "R" (docked edge of the tab)
    static final String K_Y = "ov_y";         // tab top, px (-1 = auto fit on its edge, see fitY)
    // v3.39: the free-floating card and its 1x / 2x / 3x size (slot 0: ov_cx, ov_cy, ov_scale; slots i > 0 add the slot number).
    static final String K_CX = "ov_cx";       // card left, dp (missing = the card opens next to its tab)
    static final String K_CY = "ov_cy";       // card top, dp
    static final String K_SCALE = "ov_scale"; // card size: 0 = Mini (v3.57), 1x small, 2x medium (default), 3x large
    static final String K_SEL = "ov_sel";     // selected slot (kept from v3.37; the dashboard edits one tab at a time)
    // v3.83: all floating tabs hidden at once (the slots stay on with their pairs and places);
    // cleared by Show overlay tabs, the AI Desk SHOW TABS row, or when the app opens.
    static final String K_HIDDEN = "ov_hidden";
    static final int MAX_SLOTS = 24;
    /** px per stacked tab on one edge (the step between two tabs that were not dragged). */
    static final int STACK_STEP_DP = 72;
    /**
     * Size scale steps: 1x small, 2x medium (default = the v3.36-v3.38 card size), 3x large
     * (v3.39); v3.57 adds SCALE_MINI = 0: the mini card the home-screen widgets draw at 1x1 / 2x2.
     */
    static final int SCALE_MINI = 0;
    static final int SCALE_MIN = SCALE_MINI;
    static final int SCALE_MAX = 3;
    static final int SCALE_DEFAULT = 2;

    /** Virtual widget id of slot i (0..MAX_SLOTS-1): ID + i. */
    static int slotId(int slot) {
        return ID + slot;
    }

    /** Slot 0..MAX_SLOTS-1 of a virtual widget id, or -1 when the id is not a floating slot. */
    static int slotOf(int id) {
        int i = id - ID;
        return i >= 0 && i < MAX_SLOTS ? i : -1;
    }

    static boolean isSlotId(int id) {
        return slotOf(id) >= 0;
    }

    /** Prefs key of one slot: slot 0 keeps the v3.36 key, slots i > 0 add the slot number (ov_on1 .. ov_on23). */
    static String slotKey(String prefix, int slot) {
        return slot == 0 ? prefix : prefix + slot;
    }

    // Card size (dp): scale 2 (medium, default) = base width 300 dp, max width 320 dp, 48 dp screen side margins;
    // v3.39: 1x small = 260 dp wide, 3x large = 420 dp wide (max screen - 16 dp); heights per kind and scale.
    static final int CARD_W_DP = 300;
    static final int CARD_MAX_W_DP = 320;
    static final int CARD_SIDE_DP = 48;
    static final int CARD_H_CHART_DP = 310;
    static final int CARD_H_MM_DP = 310;
    static final int CARD_H_NEWS_DP = 310;
    static final int CARD_H_TRADEPLAN_DP = 440;
    // Index = scale: width, max width and screen side margin in dp.
    // v3.57: index 0 = Mini: 150 x 160 dp. That is below the providers' mini thresholds (chart /
    // pattern / news below 162 x 174 dp, trade plan below 200 x 160 dp), so the card draws the
    // mini card layout, and inside the mini layouts' scale clamp.
    static final int[] CARD_W_BY_SCALE = { 150, 260, 300, 420 };
    static final int[] CARD_MAX_W_BY_SCALE = { 150, 260, 320, 420 };
    static final int[] CARD_SIDE_BY_SCALE = { 48, 48, 48, 16 };
    // Index = scale: height in dp per kind (Mini: 160 dp for every kind).
    static final int[] CARD_H_CHART_BY_SCALE = { 160, 250, 310, 380 };
    static final int[] CARD_H_MM_BY_SCALE = { 160, 255, 310, 400 };
    static final int[] CARD_H_NEWS_BY_SCALE = { 160, 250, 310, 380 };
    static final int[] CARD_H_TRADEPLAN_BY_SCALE = { 160, 360, 440, 540 };

    private WidgetOverlay() {
    }

    static int kindIndex(String kind) {
        if (kind == null) return -1;
        if (KIND_LEGACY_PATTERN.equals(kind)) kind = KIND_MM;
        for (int i = 0; i < KINDS.length; i++) if (KINDS[i].equals(kind)) return i;
        return -1;
    }

    static String normalizeKind(String kind) {
        if (KIND_LEGACY_PATTERN.equals(kind)) return KIND_MM;
        return kindIndex(kind) < 0 ? KIND_CHART : kind;
    }

    static String kindName(String kind) {
        int i = kindIndex(kind);
        return i < 0 ? KIND_NAMES[0] : KIND_NAMES[i];
    }

    /** Next kind of the "tap to change" button: chart -> mm -> news -> tradeplan -> chart. */
    static String nextKind(String kind) {
        int i = kindIndex(normalizeKind(kind));
        return KINDS[(i + 1) % KINDS.length];
    }

    /** True when the floating widget is on and shows this widget kind. */
    static boolean onFor(boolean on, String overlayKind, String kind) {
        return on && kind != null && kind.equals(normalizeKind(overlayKind));
    }

    /** True for the kinds that show one pair (the pair picker applies): Pair Chart, MM Cycle Guide (and old pattern). */
    static boolean isPairKind(String kind) {
        return KIND_CHART.equals(kind) || KIND_MM.equals(kind) || KIND_LEGACY_PATTERN.equals(kind);
    }

    /** Short pair label on the edge tab: BTCUSD -> BTC, GBPJPY -> GBP, NSDQ -> NSDQ, WTI -> WTI. */
    static String shortName(String pair) {
        if (pair == null) return "...";
        String s = pair.trim().toUpperCase(Locale.US);
        if (s.length() == 0) return "...";
        // 6-letter FX / metals / crypto codes (GBPUSD, XAUUSD, BTCUSD): the first 3 letters.
        if (s.length() == 6 && letters(s)) return s.substring(0, 3);
        return s.length() > 5 ? s.substring(0, 5) : s;
    }

    private static boolean letters(String s) {
        for (int i = 0; i < s.length(); i++) if (!Character.isLetter(s.charAt(i))) return false;
        return true;
    }

    /** First line of the edge tab: short pair (pair kinds), NEWS or PLAN. */
    static String tabLine1(String kind, String pair) {
        String k = normalizeKind(kind);
        if (KIND_NEWS.equals(k)) return "NEWS";
        if (KIND_TRADEPLAN.equals(k)) return "PLAN";
        return shortName(pair);
    }

    /** Second line of the edge tab: the time frame (Pair Chart, "H1" default), M15 for the MM guide, or empty. */
    static String tabLine2(String kind, String tf) {
        if (!isPairKind(kind)) return "";
        if (KIND_MM.equals(kind) || KIND_LEGACY_PATTERN.equals(kind)) return "M15";
        String def = "H1";
        if (tf == null) return def;
        String s = tf.trim().toUpperCase(Locale.US);
        return s.length() == 0 ? def : s;
    }

    /** Size scale: Mini (0) or 1..3; anything else (negative, 4+, missing) reads as 2 = medium. */
    static int normalizeScale(int scale) {
        return scale < SCALE_MIN || scale > SCALE_MAX ? SCALE_DEFAULT : scale;
    }

    /** Next size scale of the "tap to switch" button: Mini -> 1x -> 2x -> 3x -> Mini. */
    static int nextScale(int scale) {
        int s = normalizeScale(scale);
        return s >= SCALE_MAX ? SCALE_MINI : s + 1;
    }

    /** Size name shown in the dashboard: "Mini" / "1x small" / "2x medium" / "3x large". */
    static String scaleName(int scale) {
        int s = normalizeScale(scale);
        if (s == SCALE_MINI) return "Mini";
        return s == 1 ? "1x small" : s == SCALE_MAX ? "3x large" : "2x medium";
    }

    /** Base card size in dp {w, h} for a kind and size scale (Mini: the mini card size, 150 x 160 dp). */
    static int[] cardDp(String kind, int scale) {
        int s = normalizeScale(scale);
        int w = CARD_W_BY_SCALE[s];
        String k = normalizeKind(kind);
        if (KIND_MM.equals(k)) return new int[]{w, CARD_H_MM_BY_SCALE[s]};
        if (KIND_TRADEPLAN.equals(k)) return new int[]{w, CARD_H_TRADEPLAN_BY_SCALE[s]};
        if (KIND_NEWS.equals(kind)) return new int[]{w, CARD_H_NEWS_BY_SCALE[s]};
        return new int[]{w, CARD_H_CHART_BY_SCALE[s]};
    }

    /** Base card size in dp {w, h} at the default size (2x medium). */
    static int[] cardDp(String kind) {
        return cardDp(kind, SCALE_DEFAULT);
    }

    /**
     * Card size in px for a size scale: width = min(max width, screen width - side margin)
     * (Mini: 150/48 dp, 1x: 260/48 dp, 2x: 320/48 dp, 3x: 420/16 dp, min 120 dp); height per
     * kind and scale (Mini: 160 dp), clamped to the screen height minus the top limit
     * (status bar + 8 dp) and the bottom limit (24 dp + 8 dp).
     */
    static int[] cardSizePx(String kind, int screenW, int screenH, float density, int scale) {
        float d = density <= 0f ? 1f : density;
        int s = normalizeScale(scale);
        int[] dp = cardDp(kind, s);
        int w = Math.min(Math.round(CARD_MAX_W_BY_SCALE[s] * d), screenW - Math.round(CARD_SIDE_BY_SCALE[s] * d));
        // v3.57: floor 120 dp (was 160 dp) so the 150 dp Mini card keeps its size on a normal screen.
        if (w < Math.round(120f * d)) w = Math.round(120f * d);
        int h = Math.round(dp[1] * d);
        int maxH = screenH - Math.round((32 + 8 + 24 + 8) * d);
        if (maxH < Math.round(120f * d)) maxH = Math.round(120f * d);
        if (h > maxH) h = maxH;
        return new int[]{w, h};
    }

    /** Card size in px at the default size (2x medium = the v3.36-v3.38 size). */
    static int[] cardSizePx(String kind, int screenW, int screenH, float density) {
        return cardSizePx(kind, screenW, screenH, density, SCALE_DEFAULT);
    }

    /** Card size in dp (the widget builders lay out in dp): rounded cardSizePx / density. */
    static int[] cardSizeDp(String kind, int screenW, int screenH, float density, int scale) {
        float d = density <= 0f ? 1f : density;
        int[] px = cardSizePx(kind, screenW, screenH, d, scale);
        return new int[]{Math.max(1, Math.round(px[0] / d)), Math.max(1, Math.round(px[1] / d))};
    }

    /** Card size in dp at the default size (2x medium). */
    static int[] cardSizeDp(String kind, int screenW, int screenH, float density) {
        return cardSizeDp(kind, screenW, screenH, density, SCALE_DEFAULT);
    }

    /**
     * v3.39: y of auto tab k (0..n-1) among the n tabs that sit on one edge without a saved y
     * (a dragged tab keeps its own y). The stack starts like defaultY and steps 72 dp while it
     * fits; then the tabs touch (tabH step, no overlap); when even that does not fit they
     * spread evenly from top to bottom (bottom = the lowest allowed bottom edge of a tab).
     * With more than about 12 tabs on one edge they overlap evenly.
     */
    static int fitY(int k, int n, int screenH, int unitH, int top, int bottom, float density) {
        float d = density <= 0f ? 1f : density;
        int first = AiDesk.defaultY(screenH, unitH) + Math.round(STACK_STEP_DP * d);
        int step = Math.round(STACK_STEP_DP * d);
        int lo = top;
        int hi = Math.max(lo, bottom - unitH);
        if (n <= 1) return Math.max(lo, Math.min(first, hi));
        int kk = Math.max(0, Math.min(k, n - 1));
        if (first + (n - 1) * step <= hi) return Math.max(lo, Math.min(first + kk * step, hi));
        if (first + (n - 1) * unitH <= hi) return Math.max(lo, Math.min(first + kk * unitH, hi));
        return lo + (int) ((long) (hi - lo) * kk / (n - 1));
    }

    /**
     * Auto-stack tab y (v3.38): the AI Desk default height plus 72 dp, then 72 dp more for
     * each active tab already on the same edge with a lower slot index (so a new tab lands
     * below the tabs on its edge). A dragged tab keeps its saved y and is not moved.
     */
    static int stackY(int screenH, int unitH, float density, int sameSideBefore) {
        float d = density <= 0f ? 1f : density;
        int n = Math.max(0, sameSideBefore);
        return AiDesk.defaultY(screenH, unitH) + Math.round(STACK_STEP_DP * d) * (n + 1);
    }

    /** First-run tab y of the first tab: the AI Desk default height plus 72 dp (a little below the AI Desk button). */
    static int defaultY(int screenH, int unitH, float density) {
        return stackY(screenH, unitH, density, 0);
    }

    /** Pairs this widget kind adds to the phone server chart watch list (POST /api/widget-pairs): {e8} or empty. */
    static String[] pairsOf(String kind, String e8) {
        if (e8 == null || e8.trim().length() == 0) return new String[0];
        if (!isPairKind(kind)) return new String[0];
        return new String[]{e8.trim()};
    }

    /** State body: "OFF" or "ON · Pair Chart · BTCUSD · H1 · right edge (tap the tab to open)". */
    static String stateBody(boolean on, String kind, String pair, String tf, String side) {
        String k = normalizeKind(kind);
        if (!on) return "OFF";
        StringBuilder b = new StringBuilder("ON \u00b7 ").append(kindName(k));
        if (isPairKind(k)) {
            b.append(" \u00b7 ").append(pair == null || pair.length() == 0 ? "pick a pair" : pair).append(" \u00b7 ").append(tabLine2(k, tf));
        }
        b.append(" \u00b7 ").append("L".equals(side) ? "left" : "right").append(" edge (tap the tab to open)");
        return b.toString();
    }

    /** v3.36 state line (kept): "Floating widget: OFF" or "Floating widget: ON · Pair Chart · BTCUSD · H1 · right edge (tap the tab to open)". */
    static String stateText(boolean on, String kind, String pair, String tf, String side) {
        return "Floating widget: " + stateBody(on, kind, pair, tf, side);
    }

    /** v3.37 per-tab state line: "Tab 2: OFF" or "Tab 2: ON · Pair Chart · BTCUSD · H1 · right edge (tap the tab to open)". */
    static String slotStateText(int slot, boolean on, String kind, String pair, String tf, String side) {
        return "Tab " + (slot + 1) + ": " + stateBody(on, kind, pair, tf, side);
    }

    // ---------- v3.83 hide / show all floating tabs ----------

    /** v3.83: true when the tab of a slot is drawn: its slot is on with a pair and the tabs are not hidden. */
    static boolean tabShown(boolean on, boolean ready, boolean hidden) {
        return !hidden && on && ready;
    }

    /** v3.83: label of the AI Desk menu row that hides or shows all floating tabs. */
    static String tabsToggleLabel(boolean hidden) {
        return hidden ? "SHOW TABS" : "HIDE TABS";
    }

    /** v3.83: status suffix of the Overlay widgets card while all tabs are hidden. */
    static String hiddenNote(boolean hidden) {
        return hidden ? " \u00b7 HIDDEN (opens again with this app)" : "";
    }

    // ---------- v3.38 overlay widget dashboard rows ----------

    /** Edge name shown in the dashboard: "left" or "right". */
    static String sideName(String side) {
        return "L".equals(side) ? "left" : "right";
    }

    /** Line 1 of a dashboard tab row: "Tab 2 \u00b7 Pair Chart". */
    static String rowTitle(int slot, String kind) {
        int s = Math.max(0, Math.min(slot, MAX_SLOTS - 1));
        return "Tab " + (s + 1) + " \u00b7 " + kindName(normalizeKind(kind));
    }

    /** Line 2 of a dashboard tab row: "BTCUSD \u00b7 H1 \u00b7 right edge" (pair kinds) or "right edge" (news / trade plan). */
    static String rowSub(String kind, String pair, String tf, String side) {
        String k = normalizeKind(kind);
        String edge = sideName(side) + " edge";
        if (!isPairKind(k)) return edge;
        String name = pair == null || pair.trim().length() == 0 ? "no pair yet" : pair.trim();
        return name + " \u00b7 " + tabLine2(k, tf) + " \u00b7 " + edge;
    }

    /** Dashboard state line: "3 of 24 tabs on \u00b7 overlay permission: yes". */
    static String dashboardState(int active, boolean permission) {
        return active + " of " + MAX_SLOTS + " tabs on \u00b7 overlay permission: " + (permission ? "yes" : "NO");
    }

    /** Dashboard add-row hint for a kind: one short line under its button. */
    static String kindHint(String kind) {
        String k = normalizeKind(kind);
        if (KIND_MM.equals(k)) return "one symbol \u00b7 next-session playbook (15-minute bars)";
        if (KIND_NEWS.equals(k)) return "next high-priority releases";
        if (KIND_TRADEPLAN.equals(kind)) return "PROP FUNDING plan + E8 trade log";
        return "one pair \u00b7 H1 / M15 / H8 / M1 chart";
    }

    // ---------- v3.57 swipe the edge tab toward the screen center to open the card ----------

    /** Shortest inward swipe that opens the card (dp). */
    static final float SWIPE_MIN_DP = 24f;

    /**
     * v3.57: true when a tab touch that moved (dx, dy) px from its start is a swipe toward the
     * middle of the screen: mostly horizontal (|dx| > |dy|) and inward (a "R" tab moves left:
     * dx < 0; a "L" tab moves right: dx > 0). Used at the first move past the touch slop to
     * choose swipe mode instead of the tab drag.
     */
    static boolean swipeAim(String side, float dx, float dy) {
        if (Math.abs(dx) <= Math.abs(dy)) return false;
        return "L".equals(side) ? dx > 0f : dx < 0f;
    }

    /**
     * v3.57: true when the release of a swipe opens the card: swipeAim and at least minPx px
     * inward (24 dp in px, see SWIPE_MIN_DP). Shorter swipes cancel and leave the tab as it is.
     */
    static boolean swipeOpen(String side, float dx, float dy, float minPx) {
        return swipeAim(side, dx, dy) && Math.abs(dx) >= minPx;
    }

    // ---------- v3.62 vertical slide on a floating Pair Chart card = time frame step ----------

    /** Vertical distance (dp) that changes the time frame one step. */
    static final float TF_SWIPE_DP = 18f;

    /**
     * v3.62: true when a card touch that moved (dx, dy) px from its start is a vertical slide:
     * mostly vertical (|dy| > 1.25 * |dx|) and past the touch slop. A horizontal move still drags
     * the floating card.
     */
    static boolean tfSwipeStart(float dx, float dy, float slopPx) {
        float adx = Math.abs(dx);
        float ady = Math.abs(dy);
        return ady > adx * 1.25f && ady * ady + adx * adx > slopPx * slopPx;
    }

    /**
     * v3.62: time frame step of a vertical slide: +1 = next time frame (slide up, dy <= -thresholdPx),
     * -1 = previous time frame (slide down, dy >= thresholdPx), 0 = not far enough yet.
     */
    static int tfSwipeDir(float dy, float thresholdPx) {
        if (dy <= -thresholdPx) return 1;
        if (dy >= thresholdPx) return -1;
        return 0;
    }

    // ---------- v3.46 drag-to-trash ----------

    /** Size of the trash bin shown at the bottom of the screen while an overlay tab is dragged (dp). */
    static final float TRASH_DP = 58f;
    /** Gap between the trash bin and the gesture area at the bottom (dp). */
    static final float TRASH_MARGIN_DP = 18f;

    /**
     * v3.46 trash bin box {x, y, size} in px: a square at the bottom center of the
     * screen, above the bottom inset (gesture area) plus a small margin, never
     * above the top limit (24 dp).
     */
    static int[] trashBox(int screenW, int screenH, int bottomInsetPx, float density) {
        float d = density <= 0f ? 1f : density;
        int size = Math.round(TRASH_DP * d);
        int margin = Math.round(TRASH_MARGIN_DP * d);
        int x = Math.max(0, (screenW - size) / 2);
        int y = screenH - Math.max(0, bottomInsetPx) - margin - size;
        int top = Math.round(24f * d);
        if (y < top) y = top;
        return new int[]{x, y, size};
    }

    /**
     * v3.46: true when the center of a dragged tab is on the trash bin: inside a
     * circle at the bin center with radius half the bin size plus a quarter (a
     * grab margin that makes the bin easy to hit while dragging).
     */
    static boolean trashHit(int tabX, int tabY, int tabW, int tabH, int[] box) {
        if (box == null || box.length < 3 || box[2] <= 0) return false;
        float cx = box[0] + box[2] / 2f;
        float cy = box[1] + box[2] / 2f;
        float r = box[2] / 2f + box[2] / 4f;
        float dx = (tabX + tabW / 2f) - cx;
        float dy = (tabY + tabH / 2f) - cy;
        return dx * dx + dy * dy <= r * r;
    }

    // ---------- v3.43 bulk add ----------

    /** Result of bulkPlan: the pairs to add, in the order picked, and what was skipped. */
    static final class BulkPlan {
        final ArrayList<String> add = new ArrayList<String>();
        int skippedSlots;
        int skippedPairs;
    }

    /**
     * v3.43: which pairs of a bulk selection fit. In the order picked: every pair needs a free
     * tab slot (freeSlots); a pair that is not yet in the watch list needs a free watch-list
     * place (maxPairs different pairs); a pair already in the watch list uses no new place.
     * A pair picked twice is added once; null / empty codes are ignored.
     */
    static BulkPlan bulkPlan(List<String> selected, int freeSlots, Collection<String> watchList, int maxPairs) {
        BulkPlan plan = new BulkPlan();
        int slots = Math.max(0, freeSlots);
        HashSet<String> wl = new HashSet<String>();
        if (watchList != null) {
            for (String w : watchList) if (w != null && w.length() > 0) wl.add(w);
        }
        if (selected != null) {
            for (String e8 : selected) {
                if (e8 == null || e8.length() == 0) continue;
                if (plan.add.contains(e8)) continue;
                if (plan.add.size() >= slots) {
                    plan.skippedSlots++;
                    continue;
                }
                if (!wl.contains(e8)) {
                    if (wl.size() >= maxPairs) {
                        plan.skippedPairs++;
                        continue;
                    }
                    wl.add(e8);
                }
                plan.add.add(e8);
            }
        }
        return plan;
    }
}
