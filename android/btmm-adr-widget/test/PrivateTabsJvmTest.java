package com.btmmhack.adrwidget;

/**
 * Desktop JVM check of the private tabs folder model (PrivateTabs.java): URL accept, page
 * titles, row labels, add-or-focus, retarget / merge, remove, clear, title clean, the
 * MAX_TABS cap and JSON save / load. Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/PrivateTabsJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.PrivateTabsJvmTest
 */
public class PrivateTabsJvmTest {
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
        // ---- accept: http / https only ----
        ok("accept http", PrivateTabs.accept(B + "/tracker"));
        ok("accept https", PrivateTabs.accept("https://example.com/a"));
        ok("accept trimmed", PrivateTabs.accept("  " + B + "/news  "));
        ok("reject null", !PrivateTabs.accept(null));
        ok("reject javascript", !PrivateTabs.accept("javascript:alert(1)"));
        ok("reject file", !PrivateTabs.accept("file:///sdcard/x"));
        ok("reject intent", !PrivateTabs.accept("intent://x"));
        ok("reject blank", !PrivateTabs.accept("   "));

        // ---- path / pathLabel ----
        eq("path tracker", PrivateTabs.path(B + "/tracker"), "/tracker");
        eq("path root", PrivateTabs.path(B + "/"), "/");
        eq("path no slash", PrivateTabs.path(B), "/");
        eq("path query dropped", PrivateTabs.path(B + "/desk?mode=chart"), "/desk");
        eq("path hash dropped", PrivateTabs.path(B + "/box#top"), "/box");
        eq("path localhost", PrivateTabs.path("http://localhost:8787/news"), "/news");
        eq("path other host", PrivateTabs.path("https://Example.com/a/b?x=1"), "example.com");
        eq("path null", PrivateTabs.path(null), null);
        eq("label tracker", PrivateTabs.pathLabel(B + "/tracker"), "/tracker");
        eq("label desk keeps query", PrivateTabs.pathLabel(B + "/desk?mode=chart"), "/desk?mode=chart");
        eq("label root", PrivateTabs.pathLabel(B + "/"), "/");
        eq("label other host full", PrivateTabs.pathLabel("https://example.com/a"), "https://example.com/a");
        String longUrl = "https://example.com/" + "abcdefghij".repeat(8);
        String lbl = PrivateTabs.pathLabel(longUrl);
        eq("label long url cut 64", lbl.length(), 64);
        ok("label long url ellipsis", lbl.endsWith("\u2026"));

        // ---- defaultTitle ----
        eq("title root", PrivateTabs.defaultTitle(B + "/"), "High Low Alerts");
        eq("title tracker", PrivateTabs.defaultTitle(B + "/tracker"), "Peak Formations");
        eq("title old pattern link -> MM Cycle Guide", PrivateTabs.defaultTitle(B + "/pattern"), "MM Cycle Guide");
        eq("title trade plan", PrivateTabs.defaultTitle(B + "/trade-plan"), "Trade Plan");
        eq("title news", PrivateTabs.defaultTitle(B + "/news"), "News Releases");
        eq("title asia", PrivateTabs.defaultTitle(B + "/asia"), "Asia Report");
        eq("title box", PrivateTabs.defaultTitle(B + "/box"), "Box Record");
        eq("title desk", PrivateTabs.defaultTitle(B + "/desk"), "AI Desk");
        eq("title desk chart", PrivateTabs.defaultTitle(B + "/desk?mode=chart"), "AI Desk");
        eq("title mm guide", PrivateTabs.defaultTitle(B + "/mm-guide"), "MM Cycle Guide");
        eq("title api", PrivateTabs.defaultTitle(B + "/api/tracker"), "Server reply");
        eq("title unknown path", PrivateTabs.defaultTitle(B + "/foo"), "/foo");
        eq("title other host", PrivateTabs.defaultTitle("https://example.com/a"), "example.com");
        eq("title null", PrivateTabs.defaultTitle(null), "Private tab");

        // ---- cleanTitle ----
        eq("clean trim + spaces", PrivateTabs.cleanTitle("  Peak \n  Formations\t"), "Peak Formations");
        eq("clean empty", PrivateTabs.cleanTitle("   "), "");
        eq("clean null", PrivateTabs.cleanTitle(null), "");
        eq("clean keeps short", PrivateTabs.cleanTitle("Trade Plan"), "Trade Plan");
        String longTitle = PrivateTabs.cleanTitle("A".repeat(80));
        eq("clean long length", longTitle.length(), PrivateTabs.TITLE_MAX);
        ok("clean long ends ellipsis", longTitle.endsWith("\u2026"));

        // ---- addOrFocus ----
        PrivateTabs f = new PrivateTabs();
        ok("new folder empty", f.isEmpty());
        eq("new folder size", f.size(), 0);
        eq("add tracker", f.addOrFocus(B + "/tracker"), 0);
        eq("add news", f.addOrFocus(B + "/news"), 1);
        eq("add trade plan", f.addOrFocus(B + "/trade-plan"), 2);
        eq("size 3", f.size(), 3);
        eq("re-open tracker focuses tab 0", f.addOrFocus(B + "/tracker"), 0);
        eq("focus keeps size 3", f.size(), 3);
        eq("trimmed url focuses same tab", f.addOrFocus(" " + B + "/news "), 1);
        eq("bad url -1", f.addOrFocus("javascript:x"), -1);
        eq("bad url keeps size", f.size(), 3);
        eq("tab 0 title", f.get(0).title, "Peak Formations");
        eq("tab 1 title", f.get(1).title, "News Releases");
        eq("out of range get null", f.get(9), null);
        eq("negative get null", f.get(-1), null);
        ok("indexOf found", f.indexOf(B + "/trade-plan") == 2);
        eq("indexOf missing", f.indexOf(B + "/box"), -1);
        eq("indexOf null", f.indexOf(null), -1);

        // ---- setTitle ----
        f.setTitle(0, "Peak Formations \u2014 3x ADR");
        eq("setTitle saved", f.get(0).title, "Peak Formations \u2014 3x ADR");
        f.setTitle(0, "   ");
        eq("setTitle empty keeps old", f.get(0).title, "Peak Formations \u2014 3x ADR");
        f.setTitle(9, "x");
        eq("setTitle out of range no crash", f.size(), 3);

        // ---- retarget: same tab, new URL ----
        eq("retarget 0 -> box", f.retarget(0, B + "/box"), 0);
        eq("retarget new url", f.get(0).url, B + "/box");
        eq("retarget default title", f.get(0).title, "Box Record");
        eq("retarget keeps size", f.size(), 3);
        eq("retarget bad url no change", f.retarget(0, "mailto:a@b.c"), 0);
        eq("retarget bad url keeps url", f.get(0).url, B + "/box");
        eq("retarget out of range", f.retarget(9, B + "/asia"), 9);

        // ---- retarget: merge into another tab (other index before the tab) ----
        // tabs: 0 /box, 1 /news, 2 /trade-plan; tab 2 navigates to /box: tab 0 merges into tab 2
        eq("merge tab 2 onto tab 0 index", f.retarget(2, B + "/box"), 1);
        eq("merge lowered size", f.size(), 2);
        eq("merge other tab stays first", f.get(0).url, B + "/news");
        eq("merge moved url to tab index 1", f.get(1).url, B + "/box");
        eq("merge kept title default", f.get(1).title, "Box Record");
        // tabs: 0 /news, 1 /box; tab 0 navigates to /box: tab 1 merges into tab 0
        eq("merge later tab into earlier index", f.retarget(0, B + "/box"), 0);
        eq("merge later size", f.size(), 1);
        eq("merge later url", f.get(0).url, B + "/box");

        // ---- remove ----
        f = new PrivateTabs();
        f.addOrFocus(B + "/tracker");
        f.addOrFocus(B + "/news");
        f.addOrFocus(B + "/pattern");
        eq("remove middle url", f.remove(1), B + "/news");
        eq("remove shrinks", f.size(), 2);
        eq("remove kept order 0", f.get(0).url, B + "/tracker");
        eq("remove kept order 1", f.get(1).url, B + "/pattern");
        eq("remove out of range null", f.remove(5), null);
        eq("remove last url", f.remove(1), B + "/pattern");
        eq("remove last url 2", f.remove(0), B + "/tracker");
        ok("folder empty after last remove", f.isEmpty());
        eq("remove empty null", f.remove(0), null);
        eq("next open after empty starts tab 0", f.addOrFocus(B + "/news"), 0);
        eq("next open size 1", f.size(), 1);

        // ---- clear ----
        f.addOrFocus(B + "/pattern");
        eq("size before clear", f.size(), 2);
        f.clear();
        ok("clear empties", f.isEmpty());
        eq("open after clear index 0", f.addOrFocus(B + "/news"), 0);
        eq("open after clear size 1", f.size(), 1);

        // ---- JSON round trip ----
        f = new PrivateTabs();
        eq("toJson empty", f.toJson(), "[]");
        f.addOrFocus(B + "/tracker");
        f.addOrFocus(B + "/desk?mode=chart");
        f.setTitle(0, "Peak \"Formations\" \u2014 live");
        String json = f.toJson();
        PrivateTabs g = PrivateTabs.fromJson(json);
        eq("json size", g.size(), 2);
        eq("json url 0", g.get(0).url, B + "/tracker");
        eq("json title 0", g.get(0).title, "Peak \"Formations\" \u2014 live");
        eq("json url 1", g.get(1).url, B + "/desk?mode=chart");
        eq("json title 1", g.get(1).title, "AI Desk");
        eq("fromJson null empty", PrivateTabs.fromJson(null).size(), 0);
        eq("fromJson empty string empty", PrivateTabs.fromJson("").size(), 0);
        eq("fromJson bad json empty", PrivateTabs.fromJson("{oops").size(), 0);
        eq("fromJson non-array empty", PrivateTabs.fromJson("{\"url\":\"" + B + "/tracker\"}").size(), 0);
        PrivateTabs h = PrivateTabs.fromJson("[{\"url\":\"" + B + "/news\"},{\"url\":\"javascript:x\",\"title\":\"bad\"},"
                + "{\"url\":\"" + B + "/news\",\"title\":\"dup\"},{\"url\":\"" + B + "/box\",\"title\":\"   \"},"
                + "\"not an object\"]");
        eq("fromJson filters bad + dup", h.size(), 2);
        eq("fromJson missing title -> default", h.get(0).title, "News Releases");
        eq("fromJson blank title -> default", h.get(1).title, "Box Record");

        // ---- MAX_TABS cap: the oldest tab goes when the folder is full ----
        PrivateTabs c = new PrivateTabs();
        for (int i = 0; i < PrivateTabs.MAX_TABS + 5; i++) {
            c.addOrFocus(B + "/p" + i);
        }
        eq("cap size", c.size(), PrivateTabs.MAX_TABS);
        eq("cap oldest dropped", c.get(0).url, B + "/p5");
        eq("cap newest kept", c.get(PrivateTabs.MAX_TABS - 1).url, B + "/p" + (PrivateTabs.MAX_TABS + 4));
        eq("cap focus existing", c.addOrFocus(B + "/p10"), 5);
        eq("cap still full", c.size(), PrivateTabs.MAX_TABS);
        PrivateTabs d = new PrivateTabs();
        for (int i = 0; i < PrivateTabs.MAX_TABS + 5; i++) c.addOrFocus(B + "/q" + i);
        eq("cap again size", c.size(), PrivateTabs.MAX_TABS);
        eq("cap again oldest", c.get(0).url, B + "/q5");
        eq("cap again newest", c.get(PrivateTabs.MAX_TABS - 1).url, B + "/q" + (PrivateTabs.MAX_TABS + 4));
        eq("unused d empty", d.size(), 0);

        System.out.println(fails == 0 ? "PrivateTabsJvmTest PASS (" + checks + " checks)" : "PrivateTabsJvmTest FAIL " + fails + "/" + checks);
        if (fails != 0) System.exit(1);
    }
}
