package com.btmmhack.adrwidget;

/**
 * Pages screen data (v3.54, TODO item 12): all 10 web pages of the phone server in one list.
 * Same order and names as the web shell (alerts/ui_theme.mjs): 6 trade setup steps
 * (1 News Releases, 2 Asia Report, 3 High Low Alerts, 4 Peak Formations, 5 MM Cycle Guide,
 * 6 Trade Plan) and 4 extra tools (Box Sweeps, AI Desk, Portfolio, Trade Manager).
 * Pure data and helpers, no Android imports, so PagesJvmTest can check it.
 */
final class Pages {
    static final class Item {
        final int step;       // 1..6 for a setup step, 0 for an extra tool
        final String id;      // same id as ui_theme.mjs PAGES
        final String name;
        final String sub;     // one short line about the page
        final String path;    // phone server path, e.g. "/tracker"
        final String badge;   // "1".."6" for steps, 2-letter code for extras
        final int color;      // badge colour (ARGB)

        Item(int step, String id, String name, String sub, String path, String badge, int color) {
            this.step = step;
            this.id = id;
            this.name = name;
            this.sub = sub;
            this.path = path;
            this.badge = badge;
            this.color = color;
        }

        boolean isStep() { return step > 0; }
    }

    private static final Item[] STEPS = {
            new Item(1, "news", "News Releases",
                    "Check the news. Know when big events come.",
                    "/news", "1", 0xFF0E7FB8),
            new Item(2, "asia", "Asia Report",
                    "Read the Asia bias. See what price did in Asia.",
                    "/asia", "2", 0xFF148C96),
            new Item(3, "home", "High Low Alerts",
                    "Check the key levels. See where price is against last week, last month and Asia high / low.",
                    "/", "3", 0xFF7C4DE0),
            new Item(4, "tracker", "Peak Formations",
                    "Check the cycle. See the 3-day cycle and the ADR ladder.",
                    "/tracker", "4", 0xFF2E7BD6),
            new Item(5, "mm-guide", "MM Cycle Guide",
                    "Read the cycle. See the Asia box, the cycle path and the next-session playbook.",
                    "/mm-guide", "5", 0xFFC84682),
            new Item(6, "trade-plan", "Trade Plan",
                    "Check your plan. See your step, the lots and the target.",
                    "/trade-plan", "6", 0xFF1E9658),
    };

    private static final Item[] EXTRAS = {
            new Item(0, "box", "Box Sweeps",
                    "See the box sweep paper record. Research only.",
                    "/box", "BX", 0xFF9C3FBF),
            new Item(0, "desk", "AI Desk",
                    "Open the AI Desk chat page.",
                    "/desk", "AI", 0xFF6252E8),
            new Item(0, "portfolio", "Portfolio",
                    "See the trade portfolio on a calendar heat map.",
                    "/portfolio", "PF", 0xFFBE8210),
            new Item(0, "trade-manager", "Trade Manager",
                    "Open the order checklist and armed plans. Alerts only.",
                    "/trade-manager", "TM", 0xFF0E7C99),
    };

    private static final Item[] ALL = join();

    private Pages() {}

    private static Item[] join() {
        Item[] all = new Item[STEPS.length + EXTRAS.length];
        System.arraycopy(STEPS, 0, all, 0, STEPS.length);
        System.arraycopy(EXTRAS, 0, all, STEPS.length, EXTRAS.length);
        return all;
    }

    static int stepCount() { return STEPS.length; }

    static int extraCount() { return EXTRAS.length; }

    static int count() { return ALL.length; }

    /** Setup step i (0..5), or null when out of range. */
    static Item step(int i) {
        return i >= 0 && i < STEPS.length ? STEPS[i] : null;
    }

    /** Extra tool i (0..3), or null when out of range. */
    static Item extra(int i) {
        return i >= 0 && i < EXTRAS.length ? EXTRAS[i] : null;
    }

    /** Page i in screen order (6 steps, then 4 extra tools), or null when out of range. */
    static Item item(int i) {
        return i >= 0 && i < ALL.length ? ALL[i] : null;
    }

    /** Full phone server URL for a page (base = Api.BASE, no trailing slash needed), or null. */
    static String url(String base, Item it) {
        if (base == null || it == null || it.path == null) return null;
        String b = base.trim();
        while (b.endsWith("/")) b = b.substring(0, b.length() - 1);
        if (b.length() == 0) return null;
        return b + it.path;
    }
}
