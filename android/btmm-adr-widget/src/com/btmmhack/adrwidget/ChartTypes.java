package com.btmmhack.adrwidget;

import java.util.List;

/**
 * Chart types of the bottom panel (v3.17): Candles, Renko (wicks), Range Bars
 * and Point & Figure, plus the size stepper values and the per-widget prefs.
 *
 * The type button on the card cycles CANDLES -> RENKO -> RANGE -> PNF ->
 * CANDLES (prefs ctype_&lt;id&gt;, int). The stepper sets a size in pips (the
 * pair pip: FX 0.0001, JPY 0.01, indices / oil / BTC 1 point) on a fixed
 * ladder (prefs csize_&lt;id&gt;, int pips). Without a saved size the card
 * picks the ladder value whose Renko bricks / Range bars / Point & Figure
 * boxes come nearest to 150 (band 100 - 200), so the chart area shows about
 * 100 - 200 objects from the candles the card has. Widget ids are unique
 * across the providers, so the two chart widgets share these keys. Read only
 * chart setting; no orders. Not financial advice.
 */
final class ChartTypes {
    static final int CANDLES = 0;
    static final int RENKO = 1;
    static final int RANGE = 2;
    static final int PNF = 3;
    static final int COUNT = 4;
    /** Button label of each type (the button adds a small down arrow). */
    static final String[] LABEL = {"Candles", "Renko", "Range", "P&F"};
    /** Stepper ladder in pips. */
    static final int[] LADDER = {
            1, 2, 3, 5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100,
            150, 200, 250, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000
    };
    /** Point & Figure reversal: 3 boxes. */
    static final int PNF_REVERSAL = 3;
    /** Auto size: the chart area shows about 100 - 200 bricks / bars / boxes (target 150). */
    static final int TARGET_OBJ = 150;
    static final int MIN_OBJ = 100;
    static final int MAX_OBJ = 200;
    /** Count cap while the auto size tries the ladder values (above this = too many). */
    static final int COUNT_LIMIT = 600;

    /** Prefs key prefix of the chart type (int) and the size in pips (int); add the widget id. */
    static final String KEY_TYPE = "ctype_";
    static final String KEY_SIZE = "csize_";

    private ChartTypes() {}

    static int clamp(int type) {
        return type >= 0 && type < COUNT ? type : CANDLES;
    }

    /** Next type of the blue button tap: Candles -> Renko -> Range -> P&F -> Candles. */
    static int next(int type) {
        return (clamp(type) + 1) % COUNT;
    }

    static String label(int type) {
        return LABEL[clamp(type)];
    }

    /** Blue button text, e.g. "Renko \u25be". */
    static String buttonText(int type) {
        return label(type) + " \u25be";
    }

    /** True when the type has a size to step (Renko, Range Bars, Point & Figure). */
    static boolean hasSize(int type) {
        return clamp(type) != CANDLES;
    }

    /** Saved size as kept in prefs: 0 or an out-of-ladder value reads as 0 (auto size). */
    static int validPips(int raw) {
        return raw > 0 && raw <= LADDER[LADDER.length - 1] ? raw : 0;
    }

    /** Ladder value nearest to a raw pip size (ratio distance, so 12 -> 10 and 140 -> 150). */
    static int nearestLadder(double pips) {
        int last = LADDER.length - 1;
        if (!(pips > LADDER[0])) return LADDER[0];
        if (pips >= LADDER[last]) return LADDER[last];
        int bi = 0;
        double bd = Double.MAX_VALUE;
        for (int i = 0; i < LADDER.length; i++) {
            double d = Math.abs(Math.log(pips / LADDER[i]));
            if (d < bd) {
                bd = d;
                bi = i;
            }
        }
        return LADDER[bi];
    }

    /** Step of the ◀ / ▶ buttons (dir -1 = smaller, +1 = bigger) along the ladder. */
    static int ladderStep(int pips, int dir) {
        int i = 0;
        int bd = Integer.MAX_VALUE;
        for (int k = 0; k < LADDER.length; k++) {
            int d = Math.abs(LADDER[k] - pips);
            if (d < bd) {
                bd = d;
                i = k;
            }
        }
        int j = i + (dir >= 0 ? 1 : -1);
        if (j < 0) j = 0;
        if (j > LADDER.length - 1) j = LADDER.length - 1;
        return LADDER[j];
    }

    /** Price range of a candle list in pips (0 when the list is empty). */
    static double rangePips(List<ChartData.Candle> cs, double pip) {
        if (cs == null || cs.isEmpty()) return 0;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        return (hi - lo) / (pip > 0 ? pip : 1.0);
    }

    /**
     * Size in pips of one widget: the saved value, or the auto size. The auto
     * size tries every ladder value and picks the one whose object count
     * (Renko bricks, Range bars or Point & Figure boxes) comes nearest to
     * TARGET_OBJ; counts inside the 100 - 200 band get a bonus, so the chart
     * area shows about 100 - 200 objects when the candles allow it.
     */
    static int pipsFor(int type, int savedPips, List<ChartData.Candle> cs, double pip) {
        int t = clamp(type);
        if (t == CANDLES) return 0;
        if (savedPips > 0) return savedPips;
        if (cs == null || cs.isEmpty()) return LADDER[5]; // 10 pips until candles arrive
        double unit = pip > 0 ? pip : 1.0;
        int best = LADDER[0];
        double bestScore = Double.MAX_VALUE;
        for (int i = 0; i < LADDER.length; i++) {
            int n = AltChartDraw.count(t, cs, LADDER[i] * unit, COUNT_LIMIT);
            double d = Math.abs(Math.log(Math.max(1, n) / (double) TARGET_OBJ));
            if (n >= MIN_OBJ && n <= MAX_OBJ) d -= 0.4; // prefer the 100 - 200 band
            if (d < bestScore - 1e-9) {
                bestScore = d;
                best = LADDER[i];
            }
        }
        return best;
    }
}
