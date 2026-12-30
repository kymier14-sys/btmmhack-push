package com.btmmhack.adrwidget;

import java.util.HashSet;
import java.util.Set;

/**
 * Desktop JVM check of the Pages screen data (Pages.java, v3.54 / TODO item 12): 6 setup
 * steps + 4 extra tools, order, names, paths, badges, colours, descriptions, URLs and
 * out-of-range handling. Also checks the PrivateTabs title for the two newer pages.
 */
public class PagesJvmTest {
    static int fails = 0;
    static int checks = 0;

    static void eq(String name, Object got, Object want) {
        checks++;
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static void ok(String name, boolean v) {
        eq(name, v, true);
    }

    static final String B = "http://127.0.0.1:8787";

    public static void main(String[] args) {
        // ---- counts ----
        eq("steps = 6", Pages.stepCount(), 6);
        eq("extras = 4", Pages.extraCount(), 4);
        eq("all = 10", Pages.count(), 10);

        // ---- setup steps: order, ids, names, paths, badges ----
        String[][] steps = {
                { "1", "news", "News Releases", "/news" },
                { "2", "asia", "Asia Report", "/asia" },
                { "3", "home", "High Low Alerts", "/" },
                { "4", "tracker", "Peak Formations", "/tracker" },
                { "5", "mm-guide", "MM Cycle Guide", "/mm-guide" },
                { "6", "trade-plan", "Trade Plan", "/trade-plan" },
        };
        for (int i = 0; i < steps.length; i++) {
            Pages.Item it = Pages.step(i);
            ok("step " + i + " present", it != null);
            if (it == null) continue;
            eq("step " + i + " number", it.step, i + 1);
            eq("step " + i + " isStep", it.isStep(), true);
            eq("step " + i + " id", it.id, steps[i][1]);
            eq("step " + i + " name", it.name, steps[i][2]);
            eq("step " + i + " path", it.path, steps[i][3]);
            eq("step " + i + " badge", it.badge, steps[i][0]);
            ok("step " + i + " sub", it.sub != null && it.sub.length() > 10 && it.sub.length() <= 110);
            ok("step " + i + " colour", it.color != 0);
            eq("step " + i + " item order", Pages.item(i), it);
        }

        // ---- extra tools: order, ids, names, paths, badges ----
        String[][] extras = {
                { "BX", "box", "Box Sweeps", "/box" },
                { "AI", "desk", "AI Desk", "/desk" },
                { "PF", "portfolio", "Portfolio", "/portfolio" },
                { "TM", "trade-manager", "Trade Manager", "/trade-manager" },
        };
        for (int i = 0; i < extras.length; i++) {
            Pages.Item it = Pages.extra(i);
            ok("extra " + i + " present", it != null);
            if (it == null) continue;
            eq("extra " + i + " step 0", it.step, 0);
            eq("extra " + i + " isStep", it.isStep(), false);
            eq("extra " + i + " id", it.id, extras[i][1]);
            eq("extra " + i + " name", it.name, extras[i][2]);
            eq("extra " + i + " path", it.path, extras[i][3]);
            eq("extra " + i + " badge", it.badge, extras[i][0]);
            ok("extra " + i + " sub", it.sub != null && it.sub.length() > 10 && it.sub.length() <= 110);
            ok("extra " + i + " colour", it.color != 0);
            eq("extra " + i + " item order", Pages.item(Pages.stepCount() + i), it);
        }

        // ---- unique paths and badge colours ----
        Set<String> paths = new HashSet<String>();
        Set<String> idd = new HashSet<String>();
        Set<Integer> cols = new HashSet<Integer>();
        for (int i = 0; i < Pages.count(); i++) {
            Pages.Item it = Pages.item(i);
            ok("item " + i + " present", it != null);
            if (it == null) continue;
            ok("item " + i + " path starts /", it.path != null && it.path.startsWith("/"));
            ok("item " + i + " path unique", paths.add(it.path));
            ok("item " + i + " id unique", idd.add(it.id));
            ok("item " + i + " colour unique", cols.add(it.color));
            ok("item " + i + " URL accepted by PrivateTabs", PrivateTabs.accept(Pages.url(B, it)));
        }
        eq("unique path count", paths.size(), 10);
        eq("unique id count", idd.size(), 10);
        eq("unique colour count", cols.size(), 10);

        // ---- URLs ----
        eq("url news", Pages.url(B, Pages.step(0)), B + "/news");
        eq("url home keeps one slash", Pages.url(B + "/", Pages.step(2)), B + "/");
        eq("url trade manager", Pages.url(B, Pages.extra(3)), B + "/trade-manager");
        eq("url null base", Pages.url(null, Pages.step(0)), null);
        eq("url blank base", Pages.url("   ", Pages.step(0)), null);
        eq("url slash base", Pages.url("/", Pages.step(0)), null);
        eq("url null item", Pages.url(B, null), null);

        // ---- out-of-range ----
        eq("step -1", Pages.step(-1), null);
        eq("step 6", Pages.step(6), null);
        eq("extra -1", Pages.extra(-1), null);
        eq("extra 4", Pages.extra(4), null);
        eq("item -1", Pages.item(-1), null);
        eq("item 10", Pages.item(10), null);

        // ---- PrivateTabs titles for the newer pages ----
        eq("PrivateTabs title /portfolio", PrivateTabs.defaultTitle(B + "/portfolio"), "Portfolio");
        eq("PrivateTabs title /trade-manager", PrivateTabs.defaultTitle(B + "/trade-manager"), "Trade Manager");
        eq("PrivateTabs title /mm-guide", PrivateTabs.defaultTitle(B + "/mm-guide"), "MM Cycle Guide");
        eq("PrivateTabs title /news", PrivateTabs.defaultTitle(B + "/news"), "News Releases");
        eq("PrivateTabs title /tracker", PrivateTabs.defaultTitle(B + "/tracker"), "Peak Formations");

        System.out.println(fails == 0 ? "PagesJvmTest PASS (" + checks + " checks)" : "PagesJvmTest FAIL " + fails + " of " + checks);
        if (fails > 0) System.exit(1);
    }
}
