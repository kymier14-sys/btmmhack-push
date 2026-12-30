package com.btmmhack.adrwidget;

/**
 * Pure JVM test of the Pair Chart tap link parser (v3.65).
 * Covers the v3.64 bug: btmmchart://zoom/<id>/1 and btmmchart://size/<id>/1
 * must read the FIRST path segment as the widget id, not the direction.
 */
public class ChartLinksJvmTest {
    private static int fails = 0;

    private static void eq(String name, int got, int want) {
        if (got != want) {
            System.out.println("FAIL " + name + ": got " + got + " want " + want);
            fails++;
        }
    }

    public static void main(String[] args) {
        // Zoom links: id is the first path segment, dir is the second.
        eq("zoom in id", ChartLinks.id("btmmchart://zoom/501/1"), 501);
        eq("zoom in dir", ChartLinks.dir("btmmchart://zoom/501/1"), 1);
        eq("zoom out id", ChartLinks.id("btmmchart://zoom/501/-1"), 501);
        eq("zoom out dir", ChartLinks.dir("btmmchart://zoom/501/-1"), -1);
        eq("zoom big id", ChartLinks.id("btmmchart://zoom/2147483001/1"), 2147483001);

        // Size stepper links (same shape, existed before v3.64).
        eq("size id", ChartLinks.id("btmmchart://size/12/1"), 12);
        eq("size dir", ChartLinks.dir("btmmchart://size/12/1"), 1);
        eq("size down id", ChartLinks.id("btmmchart://size/12/-1"), 12);
        eq("size down dir", ChartLinks.dir("btmmchart://size/12/-1"), -1);

        // Time frame links: new scroller has a dir; the old chip link has none (dir 0 = next).
        eq("tf up id", ChartLinks.id("btmmchart://tf/502/1"), 502);
        eq("tf up dir", ChartLinks.dir("btmmchart://tf/502/1"), 1);
        eq("tf down id", ChartLinks.id("btmmchart://tf/502/-1"), 502);
        eq("tf down dir", ChartLinks.dir("btmmchart://tf/502/-1"), -1);
        eq("tf chip id", ChartLinks.id("btmmchart://tf/502"), 502);
        eq("tf chip dir", ChartLinks.dir("btmmchart://tf/502"), 0);

        // One-segment chip links.
        eq("box id", ChartLinks.id("btmmchart://box/7"), 7);
        eq("box dir", ChartLinks.dir("btmmchart://box/7"), 0);
        eq("type id", ChartLinks.id("btmmchart://type/9"), 9);

        // Bad or empty links never throw.
        eq("null id", ChartLinks.id(null), -1);
        eq("null dir", ChartLinks.dir(null), 0);
        eq("empty id", ChartLinks.id(""), -1);
        eq("no path id", ChartLinks.id("btmmchart://zoom"), -1);
        eq("bad id", ChartLinks.id("btmmchart://zoom/abc/1"), -1);
        eq("bad dir", ChartLinks.dir("btmmchart://zoom/5/xx"), 0);

        if (fails > 0) {
            System.out.println("ChartLinksJvmTest: " + fails + " FAIL");
            System.exit(1);
        }
        System.out.println("ChartLinksJvmTest: all passed");
    }
}
