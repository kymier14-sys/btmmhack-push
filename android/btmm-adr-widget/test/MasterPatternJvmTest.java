package com.btmmhack.adrwidget;

import java.util.ArrayList;
import java.util.List;

/**
 * Desktop JVM check of the v3.49 Master Pattern helpers (and v3.51: 6 boxes kept,
 * firstBoxes / nextBoxCount / boxCount for the MP box-count chip):
 *   - MasterPattern.detect on a synthetic contraction (box high / low / centre,
 *     leg 1 low, leg 2 high, waiting box) - unchanged v3.29 rules;
 *   - MasterPattern.mpLevel: newest confirmed box centre, waiting box skipped,
 *     newer confirmed box wins, no box / empty / short / trend -> NaN;
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/MasterPatternJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.MasterPatternJvmTest
 */
public class MasterPatternJvmTest {
    static int fails = 0;

    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static void eqD(String name, double got, double want) {
        if (!(Math.abs(got - want) <= 1e-9)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static final long T0 = 1000L;
    static final double BASE = 1.1000;

    static ChartData.Candle c(int i, double o, double h, double l, double cl) {
        ChartData.Candle k = new ChartData.Candle();
        k.t = T0 + i * 3600L;
        k.o = o;
        k.h = h;
        k.l = l;
        k.c = cl;
        return k;
    }

    /** Narrow baseline bar around 1.1000 (high 1.1005, low 1.0995). */
    static ChartData.Candle base(int i) {
        return c(i, BASE, BASE + 0.0005, BASE - 0.0005, BASE);
    }

    /**
     * Synthetic GBP/USD-like story, 25 bars (0..24), all narrow baseline bars
     * unless set: swing high bar 4 (1.1060), swing low bar 8 (1.0980), lower
     * swing high bar 12 (1.1050), higher swing low bar 16 (1.0985). Contraction
     * box = bars 4-16: high 1.1060, low 1.0980, centre 1.1020. Leg 1 = bar 20
     * low 1.0960 (below the box low, wide bar skipped as a swing); leg 2 = bar
     * 24 high 1.1080 (first high above the box high after leg 1): confirmed.
     */
    static List<ChartData.Candle> confirmed() {
        List<ChartData.Candle> cs = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < 25; i++) cs.add(base(i));
        cs.set(4, c(4, 1.1000, 1.1060, 1.1000, 1.1005));
        cs.set(8, c(8, 1.1000, 1.1000, 1.0980, 1.0990));
        cs.set(12, c(12, 1.1000, 1.1050, 1.1002, 1.1005));
        cs.set(16, c(16, 1.1000, 1.1003, 1.0985, 1.0990));
        cs.set(20, c(20, 1.1000, 1.1040, 1.0960, 1.1000));
        cs.set(24, c(24, 1.1000, 1.1080, 1.1000, 1.1040));
        return cs;
    }

    /**
     * Two confirmed boxes, 45 bars (0..44): the first box of confirmed() (bars
     * 4-16, centre 1.1020), then swing high bar 24 (1.1080), swing low bar 28
     * (1.0970, below the first box low: the window L16-H24-L28-H32 is not a
     * contraction and the box does not merge), lower swing high bar 32
     * (1.1070), higher swing low bar 36 (1.0990): second box = bars 24-36,
     * high 1.1080, low 1.0970, centre 1.1025. Leg 1 = bar 40 low 1.0950, leg 2
     * = bar 44 high 1.1100.
     */
    static List<ChartData.Candle> secondBox() {
        List<ChartData.Candle> cs = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < 45; i++) cs.add(base(i));
        for (int i = 0; i < 25; i++) cs.set(i, confirmed().get(i));
        cs.set(28, c(28, 1.1000, 1.1000, 1.0970, 1.0993));
        cs.set(32, c(32, 1.1000, 1.1070, 1.1002, 1.1005));
        cs.set(36, c(36, 1.1000, 1.1003, 1.0990, 1.0994));
        cs.set(40, c(40, 1.1000, 1.1040, 1.0950, 1.1000));
        cs.set(44, c(44, 1.1000, 1.1100, 1.1000, 1.1050));
        return cs;
    }

    /** Plain up trend: no swing low, no contraction box. */
    static List<ChartData.Candle> trend() {
        List<ChartData.Candle> cs = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < 40; i++) {
            double p = 1.1000 + i * 0.0005;
            cs.add(c(i, p, p + 0.0004, p - 0.0001, p + 0.0003));
        }
        return cs;
    }

    public static void main(String[] a) {
        // --- detect: the synthetic contraction box (rules unchanged)
        List<MasterPattern.Box> bx = MasterPattern.detect(confirmed());
        eq("one box", bx.size(), 1);
        MasterPattern.Box b = bx.get(0);
        eq("box start", b.start, 4);
        eq("box end", b.end, 16);
        eqD("box high", b.hi, 1.1060);
        eqD("box low", b.lo, 1.0980);
        eqD("box centre (sensitive level)", b.centre, 1.1020);
        eq("box confirmed", b.confirmed, true);
        eq("leg 1 bar (lowest low below the box low)", b.leg1, 20);
        eq("leg 2 bar (first high above the box high after leg 1)", b.leg2, 24);
        eqD("leg 1 low", b.leg1Low, 1.0960);
        eqD("leg 2 high", b.leg2High, 1.1080);

        // --- mpLevel: newest confirmed box
        eqD("mpLevel confirmed box", MasterPattern.mpLevel(confirmed()), 1.1020);

        // --- waiting box (leg 1 printed, leg 2 missing): no MP level
        List<MasterPattern.Box> wait = MasterPattern.detect(confirmed().subList(0, 24));
        eq("waiting box detected", wait.size(), 1);
        eq("waiting box not confirmed", wait.get(0).confirmed, false);
        eqD("waiting box centre still set", wait.get(0).centre, 1.1020);
        eq("waiting box: no MP level", Double.isNaN(MasterPattern.mpLevel(confirmed().subList(0, 24))), true);

        // --- two confirmed boxes: the NEWEST confirmed box wins
        List<MasterPattern.Box> two = MasterPattern.detect(secondBox());
        eq("two boxes", two.size(), 2);
        eqD("first box centre", two.get(0).centre, 1.1020);
        eq("first box confirmed", two.get(0).confirmed, true);
        eq("second box start", two.get(1).start, 24);
        eq("second box end", two.get(1).end, 36);
        eqD("second box high", two.get(1).hi, 1.1080);
        eqD("second box low", two.get(1).lo, 1.0970);
        eqD("second box centre", two.get(1).centre, 1.1025);
        eq("second box confirmed", two.get(1).confirmed, true);
        eq("second box leg 1", two.get(1).leg1, 40);
        eq("second box leg 2", two.get(1).leg2, 44);
        eqD("second box leg 1 low", two.get(1).leg1Low, 1.0950);
        eqD("second box leg 2 high", two.get(1).leg2High, 1.1100);
        eqD("mpLevel newest confirmed box", MasterPattern.mpLevel(secondBox()), 1.1025);

        // --- no box / empty / short / null / trend: NaN
        eq("empty: NaN", Double.isNaN(MasterPattern.mpLevel(new ArrayList<ChartData.Candle>())), true);
        eq("null: NaN", Double.isNaN(MasterPattern.mpLevel(null)), true);
        eq("short list: NaN", Double.isNaN(MasterPattern.mpLevel(confirmed().subList(0, 7))), true);
        eq("trend (no box): NaN", Double.isNaN(MasterPattern.mpLevel(trend())), true);
        eq("trend detect empty", MasterPattern.detect(trend()).size(), 0);

        // --- v3.51: box-count chip helpers (1..6 boxes, oldest first) + 6 boxes kept
        eq("MAX_BOXES = 6 (was 5)", MasterPattern.MAX_BOXES, 6);
        eq("nextBoxCount 1 -> 2", MasterPattern.nextBoxCount(1), 2);
        eq("nextBoxCount 2 -> 3", MasterPattern.nextBoxCount(2), 3);
        eq("nextBoxCount 3 -> 4", MasterPattern.nextBoxCount(3), 4);
        eq("nextBoxCount 4 -> 5", MasterPattern.nextBoxCount(4), 5);
        eq("nextBoxCount 5 -> 6", MasterPattern.nextBoxCount(5), 6);
        eq("nextBoxCount 6 -> 1 (back to the oldest box)", MasterPattern.nextBoxCount(6), 1);
        eq("nextBoxCount 0 -> 1", MasterPattern.nextBoxCount(0), 1);
        eq("nextBoxCount 7 -> 1", MasterPattern.nextBoxCount(7), 1);
        eq("nextBoxCount -1 -> 1", MasterPattern.nextBoxCount(-1), 1);
        eq("boxCount 1", MasterPattern.boxCount(1), 1);
        eq("boxCount 6", MasterPattern.boxCount(6), 6);
        eq("boxCount 0 -> 1", MasterPattern.boxCount(0), 1);
        eq("boxCount -4 -> 1", MasterPattern.boxCount(-4), 1);
        eq("boxCount 7 -> 6", MasterPattern.boxCount(7), 6);
        eq("boxCount 99 -> 6", MasterPattern.boxCount(99), 6);

        List<MasterPattern.Box> six = MasterPattern.detect(sixBoxes());
        eq("detect keeps all 6 boxes (v3.51)", six.size(), 6);
        eq("6 boxes: first box bars", six.get(0).start + "-" + six.get(0).end, "4-16");
        eq("6 boxes: last box bars", six.get(5).start + "-" + six.get(5).end, "104-116");
        eqD("6 boxes: newest box centre", six.get(5).centre, 1.1030);
        eq("6 boxes: all confirmed", six.get(0).confirmed && six.get(5).confirmed, true);
        eqD("mpLevel with 6 boxes: newest confirmed centre", MasterPattern.mpLevel(sixBoxes()), 1.1030);

        // firstBoxes: the OLDEST boxes first (1 = box 1 only, 2 = box 1 + 2, ..., 6 = all boxes oldest to newest).
        List<MasterPattern.Box> fb1 = MasterPattern.firstBoxes(six, 1);
        eq("firstBoxes 1: count", fb1.size(), 1);
        eq("firstBoxes 1: the OLDEST box (bars 4-16)", fb1.get(0).start + "-" + fb1.get(0).end, "4-16");
        List<MasterPattern.Box> fb2 = MasterPattern.firstBoxes(six, 2);
        eq("firstBoxes 2: count", fb2.size(), 2);
        eq("firstBoxes 2: the two oldest boxes (4-16, 24-36)", fb2.get(0).start + "-" + fb2.get(0).end + "," + fb2.get(1).start + "-" + fb2.get(1).end, "4-16,24-36");
        eq("firstBoxes 3: oldest three", MasterPattern.firstBoxes(six, 3).get(2).start, 44);
        eq("firstBoxes 4: oldest four", MasterPattern.firstBoxes(six, 4).get(3).start, 64);
        eq("firstBoxes 5: oldest five", MasterPattern.firstBoxes(six, 5).get(4).start, 84);
        List<MasterPattern.Box> fb6 = MasterPattern.firstBoxes(six, 6);
        eq("firstBoxes 6: all six", fb6.size(), 6);
        eq("firstBoxes 6: newest is the 6th box (104-116)", fb6.get(5).start, 104);
        eq("firstBoxes 6: same box objects as detect", fb6.get(0) == six.get(0) && fb6.get(5) == six.get(5), true);
        eq("firstBoxes 99: clamped to six", MasterPattern.firstBoxes(six, 99).size(), 6);
        List<MasterPattern.Box> fb0 = MasterPattern.firstBoxes(six, 0);
        eq("firstBoxes 0: clamped to the oldest box", fb0.size() + ":" + fb0.get(0).start, "1:4");
        List<MasterPattern.Box> one = MasterPattern.detect(confirmed());
        eq("firstBoxes 4 with one box: all one", MasterPattern.firstBoxes(one, 4).size(), 1);
        eq("firstBoxes on empty list", MasterPattern.firstBoxes(new ArrayList<MasterPattern.Box>(), 3).size(), 0);
        eq("firstBoxes on null list", MasterPattern.firstBoxes(null, 3).size(), 0);
        eq("firstBoxes on trend boxes (none)", MasterPattern.firstBoxes(MasterPattern.detect(trend()), 3).size(), 0);

        if (fails == 0) System.out.println("MasterPatternJvmTest: all checks passed");
        else {
            System.out.println("MasterPatternJvmTest: " + fails + " check(s) FAILED");
            System.exit(1);
        }
    }

    /**
     * Six contraction boxes in one series (bars 0..124), the v3.51 port of
     * sixBoxesRows() in alerts/master-pattern-test.mjs: box 1 = confirmed()
     * (4-16), then box 2 (24-36), box 3 (44-56), box 4 (64-76), box 5
     * (84-96), box 6 (104-116). Every box has its two expansion legs.
     */
    static List<ChartData.Candle> sixBoxes() {
        List<ChartData.Candle> rows = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < 125; i++) rows.add(base(i));
        List<ChartData.Candle> f = confirmed();
        for (int i = 0; i < 25; i++) rows.set(i, f.get(i));
        // box 2 (24-36): hi 1.1080, lo 1.0970; legs 40 (1.0950) / 44 (1.1100)
        rows.set(28, c(28, 1.1, 1.1, 1.097, 1.0993));
        rows.set(32, c(32, 1.1, 1.107, 1.1002, 1.1005));
        rows.set(36, c(36, 1.1, 1.1003, 1.099, 1.0994));
        rows.set(40, c(40, 1.1, 1.104, 1.095, 1.1));
        rows.set(44, c(44, 1.1, 1.11, 1.1, 1.105));
        // box 3 (44-56): hi 1.1100, lo 1.0960; legs 60 (1.0940) / 64 (1.1110)
        rows.set(48, c(48, 1.1, 1.1, 1.096, 1.0985));
        rows.set(52, c(52, 1.1, 1.109, 1.1002, 1.1005));
        rows.set(56, c(56, 1.1, 1.1, 1.097, 1.099));
        rows.set(60, c(60, 1.1, 1.104, 1.094, 1.1));
        rows.set(64, c(64, 1.1, 1.111, 1.1, 1.105));
        // box 4 (64-76): hi 1.1110, lo 1.0950; legs 80 (1.0930) / 84 (1.1120)
        rows.set(68, c(68, 1.1, 1.1, 1.095, 1.098));
        rows.set(72, c(72, 1.1, 1.1095, 1.1002, 1.1005));
        rows.set(76, c(76, 1.1, 1.1, 1.0965, 1.0985));
        rows.set(80, c(80, 1.1, 1.104, 1.093, 1.1));
        rows.set(84, c(84, 1.1, 1.112, 1.1, 1.106));
        // box 5 (84-96): hi 1.1120, lo 1.0940; legs 100 (1.0920) / 104 (1.1130)
        rows.set(88, c(88, 1.1, 1.1, 1.094, 1.0975));
        rows.set(92, c(92, 1.1, 1.1105, 1.1002, 1.1005));
        rows.set(96, c(96, 1.1, 1.1, 1.096, 1.098));
        rows.set(100, c(100, 1.1, 1.104, 1.092, 1.1));
        rows.set(104, c(104, 1.1, 1.113, 1.1, 1.106));
        // box 6 (104-116): hi 1.1130, lo 1.0930; legs 120 (1.0910) / 124 (1.1140)
        rows.set(108, c(108, 1.1, 1.1, 1.093, 1.0965));
        rows.set(112, c(112, 1.1, 1.1115, 1.1002, 1.1005));
        rows.set(116, c(116, 1.1, 1.1, 1.095, 1.0975));
        rows.set(120, c(120, 1.1, 1.104, 1.091, 1.1));
        rows.set(124, c(124, 1.1, 1.114, 1.1, 1.107));
        return rows;
    }
}
