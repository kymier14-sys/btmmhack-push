package com.btmmhack.adrwidget;

import java.util.ArrayList;
import java.util.List;

/**
 * Desktop JVM check of the v3.78 Market Reversal indicator (MarketReversal, MR chip on the
 * Pair Chart cards): the same rule as alerts/reversal_alerts.mjs simulate.
 *   - sample GBP/USD H1 story (same 61 bars as the server test): SHIFT SHORT bar 28, RE-TEST
 *     SHORT bar 35, SHIFT LONG bar 47, RE-TEST LONG bar 52, trailing rectangle runs;
 *   - forming candle ignored (closed only: t + tfSec <= now);
 *   - failed shift, 1-bar pause, expiry after MAX_BARS bars, no re-test without a close beyond
 *     the break close, SHIFT LONG mirror, tfSeconds, empty input.
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/MarketReversalJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.MarketReversalJvmTest
 */
public class MarketReversalJvmTest {
    static int fails = 0;
    static int checks = 0;

    static void eq(String name, Object got, Object want) {
        checks++;
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static final long T0 = 1798110000L; // 2026-12-24 11:00 UTC
    static final double P = 1.2700; // price tolerance base (5-decimal pair)

    static ChartData.Candle c(long t, double o, double h, double l, double cl) {
        ChartData.Candle k = new ChartData.Candle();
        k.t = t;
        k.o = o;
        k.h = h;
        k.l = l;
        k.c = cl;
        return k;
    }

    static List<ChartData.Candle> bars(double[]... rows) {
        List<ChartData.Candle> out = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < rows.length; i++) out.add(c(T0 + i * 3600L, rows[i][0], rows[i][1], rows[i][2], rows[i][3]));
        return out;
    }

    static String blockStr(MarketReversal.Block b) {
        return b.dir + "|" + b.hi + "|" + b.lo + "|" + b.from + "|" + b.to + "|" + b.j + "|" + b.end + "|" + b.retestBar + "|" + b.breakClose;
    }

    static void eqD(String name, double got, double want) {
        eq(name, Math.abs(got - want) <= 1e-9, true);
    }

    public static void main(String[] args) {
        // ------------------------------------------------------------------ 1. sample story
        final double[][] RAW = {
            {1.266, 1.26645, 1.26582, 1.26628}, {1.26628, 1.26662, 1.2661, 1.26618}, {1.26618, 1.2664, 1.26596, 1.2663}, {1.2663, 1.2667, 1.26622, 1.26658},
            {1.26658, 1.26702, 1.2665, 1.26684}, {1.26684, 1.26708, 1.26662, 1.2667}, {1.2667, 1.2672, 1.26668, 1.26712}, {1.26712, 1.26746, 1.26702, 1.2674},
            {1.2674, 1.26755, 1.2671, 1.26718}, {1.26718, 1.26762, 1.26714, 1.26754}, {1.26754, 1.26795, 1.26746, 1.26786}, {1.26786, 1.2682, 1.26778, 1.26812},
            {1.26812, 1.2683, 1.26792, 1.26798}, {1.26798, 1.26852, 1.26796, 1.26844}, {1.26844, 1.26874, 1.26836, 1.26868}, {1.26868, 1.26882, 1.26848, 1.26855},
            {1.26855, 1.26902, 1.26852, 1.26896}, {1.26896, 1.26934, 1.2689, 1.26928}, {1.26928, 1.26942, 1.26905, 1.2691}, {1.2691, 1.26968, 1.26908, 1.2696},
            {1.2696, 1.26992, 1.26952, 1.26986}, {1.26986, 1.27002, 1.26968, 1.26976}, {1.26976, 1.27024, 1.26974, 1.27018}, {1.27018, 1.2704, 1.2701, 1.27032},
            {1.27032, 1.2705, 1.27014, 1.2702}, {1.2702, 1.27058, 1.27016, 1.2705}, {1.2705, 1.2707, 1.27044, 1.27064}, {1.27064, 1.27066, 1.2704, 1.27044},
            {1.27044, 1.27048, 1.27005, 1.2699}, {1.2699, 1.26998, 1.26952, 1.26958}, {1.26958, 1.26966, 1.26936, 1.26942}, {1.26942, 1.2695, 1.26928, 1.26936},
            {1.26936, 1.26982, 1.26934, 1.26974}, {1.26974, 1.27008, 1.2697, 1.27002}, {1.27002, 1.27024, 1.26998, 1.27016}, {1.27016, 1.2702, 1.26978, 1.26985},
            {1.26985, 1.2699, 1.26944, 1.2695}, {1.2695, 1.26958, 1.2692, 1.26926}, {1.26926, 1.26934, 1.26908, 1.26914}, {1.26914, 1.26946, 1.2691, 1.2694},
            {1.2694, 1.26944, 1.26908, 1.26912}, {1.26912, 1.26918, 1.2688, 1.26886}, {1.26886, 1.26894, 1.26862, 1.26868}, {1.26868, 1.269, 1.26864, 1.26894},
            {1.26894, 1.26898, 1.2686, 1.26866}, {1.26866, 1.26872, 1.26842, 1.26848}, {1.26848, 1.26892, 1.26844, 1.26886}, {1.26886, 1.2691, 1.26882, 1.26904},
            {1.26904, 1.26924, 1.269, 1.26918}, {1.26918, 1.26922, 1.26886, 1.26892}, {1.26892, 1.26898, 1.2687, 1.26878}, {1.26878, 1.26902, 1.26874, 1.26898},
            {1.26898, 1.2693, 1.26894, 1.26922}, {1.26922, 1.2694, 1.26918, 1.26936}, {1.26936, 1.26952, 1.2693, 1.26946}, {1.26946, 1.26964, 1.2694, 1.26958},
            {1.26958, 1.2697, 1.26944, 1.2695}, {1.2695, 1.26988, 1.26948, 1.26982}, {1.26982, 1.27004, 1.26976, 1.26996}, {1.26996, 1.2701, 1.26988, 1.26992},
            {1.26992, 1.27018, 1.26988, 1.27012},
        };
        eq("RAW rows", RAW.length, 61);
        List<ChartData.Candle> story = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < RAW.length; i++) {
            story.add(c(T0 + i * 3600L, RAW[i][0], RAW[i][1], RAW[i][2], RAW[i][3]));
        }
        long nowAll = T0 + 62 * 3600L;
        MarketReversal.Result s = MarketReversal.detect(story, 3600L, nowAll);
        eq("story: all 61 bars closed", s.closed, 61);
        eq("story: 2 blocks", s.blocks.size(), 2);
        eq("story: block 0 SHIFT SHORT bar 28 -> RE-TEST SHORT bar 35 (zone 1.27014-1.27050, break 1.26990, rect bar 24)",
                blockStr(s.blocks.get(0)), "SHORT|1.2705|1.27014|28|35|24|retest|35|1.2699");
        eq("story: block 1 SHIFT LONG bar 47 -> RE-TEST LONG bar 52 (zone 1.26864-1.269, break 1.26904, rect bar 43)",
                blockStr(s.blocks.get(1)), "LONG|1.269|1.26864|47|52|43|retest|52|1.26904");
        eq("story: direction at the end is up", s.dirAtEnd, "up");
        eq("story: 15 trailing rectangle runs", s.runs.size(), 15);
        MarketReversal.Run r0 = s.runs.get(0);
        eq("story: run 0 = rect bars 5-7 (rect candle 5, 1.26662-1.26708)", r0.from + "-" + r0.to + " j" + r0.j + " " + r0.lo + "-" + r0.hi, "5-7 j5 1.26662-1.26708");
        eq("story: run 6 = rect bars 24-27 (rect candle 24, 1.27014-1.2705)", s.runs.get(6).from + "-" + s.runs.get(6).to + " j" + s.runs.get(6).j, "24-27 j24");
        MarketReversal.Run rl = s.runs.get(s.runs.size() - 1);
        eq("story: last run = rect bars 59-60 (rect candle 59, 1.26988-1.2701)", rl.from + "-" + rl.to + " j" + rl.j + " " + rl.lo + "-" + rl.hi, "59-60 j59 1.26988-1.2701");
        // bar 52 (forming at T0+52h+900): only bars 0..51 count -> the SHIFT LONG block is still open.
        MarketReversal.Result f52 = MarketReversal.detect(story, 3600L, T0 + 52 * 3600L + 900);
        eq("closed only: bar 52 forming -> 52 closed bars, SHIFT LONG block open, watched to bar 51",
                f52.closed + "|" + f52.blocks.get(1).end + "|" + f52.blocks.get(1).to + "|" + f52.blocks.get(1).retestBar,
                "52||51|-1");
        eq("closed only: SHIFT SHORT block of bar 28 still has its RE-TEST at bar 35", f52.blocks.get(0).retestBar, 35);
        // bar 60 forming 1 s before T0+61h (bar 60 closes at T0+61h): bars 0..59 count -> last run stops at bar 59.
        MarketReversal.Result f60 = MarketReversal.detect(story, 3600L, T0 + 61 * 3600L - 1);
        eq("closed only: bar 60 forming -> 60 closed bars, last run ends at bar 59",
                f60.closed + "|" + f60.runs.get(f60.runs.size() - 1).from + "-" + f60.runs.get(f60.runs.size() - 1).to,
                "60|59-59");
        // M15 bar length on the same list: every bar is 3600 s apart, so with tfSec 900 all closed at T0+61h+900.
        MarketReversal.Result m15 = MarketReversal.detect(story, 900L, T0 + 61 * 3600L + 900);
        eq("M15 tfSec: all 61 bars closed at T0+61h+900", m15.closed, 61);

        // ------------------------------------------------------------------ 2. failed shift (SHIFT SHORT, close through the far side)
        List<ChartData.Candle> failed = bars(
                new double[]{1.1000, 1.1006, 1.0995, 1.1004}, // 0 up (direction)
                new double[]{1.1004, 1.1005, 1.0990, 1.0992}, // 1 down = the rectangle (1.0990-1.1005)
                new double[]{1.0992, 1.1002, 1.0991, 1.1000}, // 2 up
                new double[]{1.1000, 1.1003, 1.0997, 1.1001}, // 3 up
                new double[]{1.1001, 1.1004, 1.0998, 1.1002}, // 4 up
                new double[]{1.1002, 1.1012, 1.1001, 1.1010}, // 5 new high -> rect bar 1
                new double[]{1.1010, 1.1011, 1.0985, 1.0988}, // 6 close below 1.0990 -> SHIFT SHORT
                new double[]{1.0988, 1.0998, 1.0985, 1.0992}, // 7 inside
                new double[]{1.0992, 1.1015, 1.0996, 1.1012}); // 8 close above block high -> failed
        MarketReversal.Result sf = MarketReversal.detect(failed, 3600L, T0 + 20 * 3600L);
        eq("failed shift: 1 block", sf.blocks.size(), 1);
        eq("failed shift: SHIFT SHORT bar 6, zone 1.0990-1.1005, failed at bar 8, no re-test",
                blockStr(sf.blocks.get(0)), "SHORT|1.1005|1.099|6|8|1|failed|-1|1.0988");
        eq("failed shift: one trailing run at bar 5", sf.runs.size() + "|" + sf.runs.get(0).from + "-" + sf.runs.get(0).to, "1|5-5");
        eq("failed shift: direction at the end is down", sf.dirAtEnd, "down");

        // ------------------------------------------------------------------ 3. 1-bar pause + re-test SHORT
        List<ChartData.Candle> retest = bars(
                new double[]{1.1000, 1.1006, 1.0995, 1.1004},
                new double[]{1.1004, 1.1005, 1.0990, 1.0992},
                new double[]{1.0992, 1.1002, 1.0991, 1.1000},
                new double[]{1.1000, 1.1003, 1.0997, 1.1001},
                new double[]{1.1001, 1.1004, 1.0998, 1.1002},
                new double[]{1.1002, 1.1012, 1.1001, 1.1010},
                new double[]{1.1010, 1.1011, 1.0985, 1.0988}, // 6 SHIFT SHORT (break close 1.0988)
                new double[]{1.0990, 1.0995, 1.0980, 1.0980}, // 7 touch + close below, but pause: bar break+1 does not fire
                new double[]{1.0980, 1.0994, 1.0970, 1.0975}); // 8 bar break+2: touch + close below 1.0988 -> RE-TEST
        MarketReversal.Result sr = MarketReversal.detect(retest, 3600L, T0 + 20 * 3600L);
        eq("pause 1: RE-TEST SHORT at bar 8 (not bar 7)", blockStr(sr.blocks.get(0)), "SHORT|1.1005|1.099|6|8|1|retest|8|1.0988");
        MarketReversal.Result sr7 = MarketReversal.detect(retest.subList(0, 8), 3600L, T0 + 20 * 3600L);
        eq("pause 1: at bar 7 the block is still open (no re-test yet)", blockStr(sr7.blocks.get(0)), "SHORT|1.1005|1.099|6|7|1||-1|1.0988");

        // ------------------------------------------------------------------ 4. expiry after MAX_BARS bars, touch without close
        List<ChartData.Candle> exp = new ArrayList<ChartData.Candle>(retest.subList(0, 7));
        for (int i = 7; i <= 27; i++) exp.add(c(T0 + i * 3600L, 1.0990, 1.0998, 1.0986, 1.0992)); // inside, close above break close
        MarketReversal.Result se = MarketReversal.detect(exp, 3600L, T0 + 40 * 3600L);
        eq("maxBars 20: block expired at bar 27 (age 21), no re-test",
                blockStr(se.blocks.get(0)), "SHORT|1.1005|1.099|6|27|1|expired|-1|1.0988");
        MarketReversal.Result se20 = MarketReversal.detect(exp.subList(0, 27), 3600L, T0 + 40 * 3600L);
        eq("maxBars 20: at age 20 the block is still open, no re-test (touch but close not below the break close)",
                blockStr(se20.blocks.get(0)), "SHORT|1.1005|1.099|6|26|1||-1|1.0988");
        eq("maxBars 20: no second block", se.blocks.size(), 1);

        // ------------------------------------------------------------------ 5. SHIFT LONG mirror
        List<ChartData.Candle> longs = bars(
                new double[]{1.1000, 1.1004, 1.0994, 1.0995}, // 0 down (direction)
                new double[]{1.0995, 1.1010, 1.0994, 1.1008}, // 1 up = the resistance rectangle (1.0994-1.1010)
                new double[]{1.1008, 1.1009, 1.0996, 1.0998}, // 2 down
                new double[]{1.0998, 1.1000, 1.0995, 1.0996}, // 3 down
                new double[]{1.0996, 1.0999, 1.0992, 1.0994}, // 4 down
                new double[]{1.0994, 1.0996, 1.0985, 1.0988}, // 5 new low -> rect bar 1
                new double[]{1.0988, 1.0992, 1.0980, 1.0985}, // 6 new low -> same rect (trails)
                new double[]{1.0985, 1.1015, 1.0985, 1.1012}, // 7 close above 1.1010 -> SHIFT LONG
                new double[]{1.1012, 1.1013, 1.1000, 1.1004}, // 8 (age 1)
                new double[]{1.1004, 1.1008, 1.0990, 1.1006}, // 9 touched (low <= block high), close not above break close
                new double[]{1.1006, 1.1020, 1.1004, 1.1016}); // 10 touch + close above 1.1012 -> RE-TEST LONG
        MarketReversal.Result sl = MarketReversal.detect(longs, 3600L, T0 + 30 * 3600L);
        eq("mirror: 1 block", sl.blocks.size(), 1);
        eq("mirror: SHIFT LONG bar 7, zone 1.0994-1.101, RE-TEST LONG bar 10, rect candle bar 1",
                blockStr(sl.blocks.get(0)), "LONG|1.101|1.0994|7|10|1|retest|10|1.1012");
        eq("mirror: trailing rectangle run bars 5-6, then a new rectangle at bar 10 (rect candle 8)",
                sl.runs.size() + "|" + sl.runs.get(0).from + "-" + sl.runs.get(0).to + " j" + sl.runs.get(0).j + "|" + sl.runs.get(1).from + "-" + sl.runs.get(1).to + " j" + sl.runs.get(1).j,
                "2|5-6 j1|10-10 j8");
        eq("mirror: direction at the end is up", sl.dirAtEnd, "up");

        // ------------------------------------------------------------------ 6. tfSeconds + empty input
        eq("tfSeconds: H1 3600, M15 900, H8 28800, M1 60",
                MarketReversal.tfSeconds(ChartData.TF_H1) + "," + MarketReversal.tfSeconds(ChartData.TF_M15) + ","
                        + MarketReversal.tfSeconds(ChartData.TF_H8) + "," + MarketReversal.tfSeconds(ChartData.TF_M1),
                "3600,900,28800,60");
        MarketReversal.Result empty = MarketReversal.detect(null, 3600L, 0L);
        eq("empty input: no blocks, no runs, closed 0", empty.blocks.size() + "|" + empty.runs.size() + "|" + empty.closed, "0|0|0");
        List<ChartData.Candle> future = new ArrayList<ChartData.Candle>();
        future.add(c(T0, 1.1, 1.2, 1.0, 1.15));
        MarketReversal.Result none = MarketReversal.detect(future, 3600L, T0);
        eq("all candles forming: closed 0, no blocks", none.closed + "|" + none.blocks.size(), "0|0");
        eq("closed at exactly t + tfSec: bar 0 counts", MarketReversal.detect(future, 3600L, T0 + 3600L).closed, 1);

        if (fails == 0) System.out.println("MarketReversalJvmTest: all " + checks + " checks passed");
        else {
            System.out.println("MarketReversalJvmTest: " + fails + " of " + checks + " checks FAILED");
            System.exit(1);
        }
    }
}
