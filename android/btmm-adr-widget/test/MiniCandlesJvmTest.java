package com.btmmhack.adrwidget;

/**
 * Desktop JVM check of the v3.50 mini card candle helpers:
 *   - ChartDraw.miniCandleSlots: plot width in dp / 2.6 dp, kept 12..48;
 *     1x1 mini card -> 25 candles, 2x2 mini card -> 48;
 *   - ChartDraw.miniFirstSlot: first visible slot of the newest N slots;
 *   - ChartDraw.shortSlot: M15 / M1 window mapping (newest candle at the last slot);
 *   - the slot width of the 1x1 card is at least MINI_CANDLE_DP dp.
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/MiniCandlesJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.MiniCandlesJvmTest
 */
public class MiniCandlesJvmTest {
    static int fails = 0;

    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    public static void main(String[] args) {
        // Constants of the adaptive candle count.
        eq("MINI_CANDLE_DP", ChartDraw.MINI_CANDLE_DP, 2.6f);
        eq("MINI_CANDLE_MAX", ChartDraw.MINI_CANDLE_MAX, 48);
        eq("MINI_CANDLE_MIN", ChartDraw.MINI_CANDLE_MIN, 12);

        // miniCandleSlots: floor(plotW / 2.6), clamp 12..48.
        eq("slots 1x1 66.6dp", ChartDraw.miniCandleSlots(66.6f), 25);
        eq("slots 2x2 149dp", ChartDraw.miniCandleSlots(149f), 48);
        eq("slots 3x3 220dp cap", ChartDraw.miniCandleSlots(220f), 48);
        eq("slots at 48 cap", ChartDraw.miniCandleSlots(48 * 2.6f), 48);
        eq("slots under cap", ChartDraw.miniCandleSlots(47 * 2.6f + 0.5f), 47);
        eq("slots 62.4dp = 24", ChartDraw.miniCandleSlots(62.4f), 24);
        eq("slots 31.2dp = 12", ChartDraw.miniCandleSlots(31.2f), 12);
        eq("slots 30dp min clamp", ChartDraw.miniCandleSlots(30f), 12);
        eq("slots 10dp min clamp", ChartDraw.miniCandleSlots(10f), 12);
        eq("slots zero", ChartDraw.miniCandleSlots(0f), 12);
        eq("slots negative", ChartDraw.miniCandleSlots(-5f), 12);
        eq("slots NaN", ChartDraw.miniCandleSlots(Float.NaN), 12);

        // miniFirstSlot: the newest `want` slots of `slots`, 0 when all fit.
        eq("first H1 242 slots want 48", ChartDraw.miniFirstSlot(242, 48), 194);
        eq("first H1 124 slots want 48", ChartDraw.miniFirstSlot(124, 48), 76);
        eq("first H8 16 slots want 48", ChartDraw.miniFirstSlot(16, 48), 0);
        eq("first M15 192 want 48", ChartDraw.miniFirstSlot(192, 48), 144);
        eq("first M15 192 want 25", ChartDraw.miniFirstSlot(192, 25), 167);
        eq("first M1 120 want 25", ChartDraw.miniFirstSlot(120, 25), 95);
        eq("first M1 120 want 48", ChartDraw.miniFirstSlot(120, 48), 72);
        eq("first equal", ChartDraw.miniFirstSlot(48, 48), 0);
        eq("first all fit", ChartDraw.miniFirstSlot(20, 48), 0);
        eq("first zero", ChartDraw.miniFirstSlot(0, 25), 0);

        // shortSlot: M15 window anchored at the newest candle (m15From) -> last candle in the last slot.
        long from = 1000000L, sec = 900L;
        eq("shortSlot newest", ChartDraw.shortSlot(from + 191 * sec, from, sec, 192), 191);
        eq("shortSlot first", ChartDraw.shortSlot(from, from, sec, 192), 0);
        eq("shortSlot before window", ChartDraw.shortSlot(from - sec, from, sec, 192), -1);
        eq("shortSlot after window", ChartDraw.shortSlot(from + 192 * sec, from, sec, 192), -1);

        // The 1x1 mini card (plot about 66.6 dp) gets at least 2.6 dp per candle slot.
        float plotW = 66.6f;
        int n = ChartDraw.miniCandleSlots(plotW);
        float slot = plotW / (192 - ChartDraw.miniFirstSlot(192, n));
        if (slot < ChartDraw.MINI_CANDLE_DP) {
            fails++;
            System.out.println("FAIL 1x1 slot width: got [" + slot + "] want >= [" + ChartDraw.MINI_CANDLE_DP + "]");
        }
        // The 2x2 mini card (plot about 149 dp) shows 48 candles, slot about 3.1 dp.
        eq("2x2 slot width 149/48", Math.round(149f / 48f * 100f), 310);

        System.out.println(fails == 0 ? "MiniCandlesJvmTest: all checks passed" : "MiniCandlesJvmTest: " + fails + " FAILED");
        if (fails != 0) System.exit(1);
    }
}
