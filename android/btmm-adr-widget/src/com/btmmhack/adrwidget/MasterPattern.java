package com.btmmhack.adrwidget;

import java.util.ArrayList;
import java.util.List;

/**
 * Master Pattern contraction points (TRADE ATS video) with fixed numbers for
 * the Pair Chart widget (v3.29, look B):
 *   - swing high / low: a bar with 3 higher highs / 3 lower lows on the left
 *     and 3 on the right (3 + 3 fractals); two swings of the same type in a
 *     row keep the more extreme one (simple zigzag);
 *   - contraction: 2 lower swing highs + 2 higher swing lows in a row: four
 *     alternating swings (H-L-H-L or L-H-L-H) where each high is below the
 *     previous high and each low is above the previous low; overlapping
 *     windows merge into one zone;
 *   - box = highest high and lowest low of the tightening zone (first swing
 *     bar to last swing bar); centre = (box high + box low) / 2 = sensitive
 *     price level;
 *   - expansion legs in the 20 bars after the zone: leg 1 = lowest low below
 *     the box low, leg 2 = first high above the box high after leg 1 (circle
 *     2 on the highest high up to that bar); the box is confirmed when both
 *     legs exist, else waiting;
 *   - the last 6 boxes are kept (v3.51; was 5).
 * Pure Java (no Android imports): checked on a desktop JVM.
 */
final class MasterPattern {
    /** Bars left and right of a swing high / low. */
    static final int LEFT = 3;
    static final int RIGHT = 3;
    /** Bars after the zone in which the two expansion legs must print. */
    static final int CONFIRM_BARS = 20;
    /** Boxes kept (newest last). v3.51: 6 (was 5), so the box-count chip can show up to 6 boxes. */
    static final int MAX_BOXES = 6;

    /** One contraction box. Bar indexes are indexes in the candle list passed to detect(). */
    static final class Box {
        int start, end;     // tightening zone, first swing bar to last swing bar (inclusive)
        double hi, lo;      // box high and low
        double centre;      // (hi + lo) / 2 = sensitive price level
        boolean confirmed;  // true when both expansion legs printed within CONFIRM_BARS
        int leg1 = -1, leg2 = -1;       // bar index of the low sweep / the high sweep (-1 = none)
        double leg1Low, leg2High;       // price of the two leg extremes
    }

    private MasterPattern() {}

    /** Detects the contraction boxes of one candle list (oldest first, at most the last 6). */
    static List<Box> detect(List<ChartData.Candle> cs) {
        List<Box> out = new ArrayList<Box>();
        if (cs == null || cs.size() < 2 * LEFT + 2) return out;
        int n = cs.size();

        // 1. Swing highs / lows (3 left + 3 right) and a simple zigzag.
        List<int[]> sw = new ArrayList<int[]>(); // {bar index, 1 = high, 0 = low}
        for (int i = LEFT; i < n - RIGHT; i++) {
            ChartData.Candle c = cs.get(i);
            boolean high = true, low = true;
            for (int k = 1; k <= LEFT && (high || low); k++) {
                ChartData.Candle a = cs.get(i - k);
                if (c.h <= a.h) high = false;
                if (c.l >= a.l) low = false;
            }
            for (int k = 1; k <= RIGHT && (high || low); k++) {
                ChartData.Candle a = cs.get(i + k);
                if (c.h <= a.h) high = false;
                if (c.l >= a.l) low = false;
            }
            if (high == low) continue; // no swing, or an outside bar (both): skipped
            if (!sw.isEmpty()) {
                int[] last = sw.get(sw.size() - 1);
                boolean lastHigh = last[1] == 1;
                if (lastHigh == high) {
                    double lp = lastHigh ? cs.get(last[0]).h : cs.get(last[0]).l;
                    double np = high ? c.h : c.l;
                    if (high ? np > lp : np < lp) last[0] = i;
                    continue;
                }
            }
            sw.add(new int[]{i, high ? 1 : 0});
        }

        // 2. Contraction zones: 2 lower swing highs + 2 higher swing lows in a row.
        for (int k = 3; k < sw.size(); k++) {
            int[] w0 = sw.get(k - 3), w1 = sw.get(k - 2), w2 = sw.get(k - 1), w3 = sw.get(k);
            boolean ok;
            if (w0[1] == 1) {
                // H L H L: w2 lower high than w0, w3 higher low than w1
                ok = cs.get(w2[0]).h < cs.get(w0[0]).h && cs.get(w3[0]).l > cs.get(w1[0]).l;
            } else {
                // L H L H: w2 higher low than w0, w3 lower high than w1
                ok = cs.get(w2[0]).l > cs.get(w0[0]).l && cs.get(w3[0]).h < cs.get(w1[0]).h;
            }
            if (!ok) continue;
            int a = w0[0], b = w3[0];
            if (!out.isEmpty()) {
                Box last = out.get(out.size() - 1);
                if (a <= last.end) {
                    // Overlapping window: the same contraction extended.
                    if (b > last.end) last.end = b;
                    setHL(cs, last);
                    continue;
                }
            }
            Box bx = new Box();
            bx.start = a;
            bx.end = b;
            setHL(cs, bx);
            out.add(bx);
        }

        // 3. Expansion legs and confirmation (20 bars after the zone).
        for (int q = 0; q < out.size(); q++) {
            Box bx = out.get(q);
            int from = bx.end + 1;
            int to = Math.min(n - 1, bx.end + CONFIRM_BARS);
            int loIdx = -1, confirm = -1;
            for (int i = from; i <= to; i++) {
                ChartData.Candle c = cs.get(i);
                if (c.l < bx.lo && (loIdx < 0 || c.l < cs.get(loIdx).l)) loIdx = i; // leg 1: lowest low below the box low
                if (loIdx >= 0 && c.h > bx.hi) { // leg 2: first high above the box high after leg 1
                    confirm = i;
                    break;
                }
            }
            if (confirm < 0) continue; // waiting box (no legs drawn)
            int hiIdx = confirm;
            for (int i = loIdx + 1; i <= confirm; i++) {
                if (cs.get(i).h > cs.get(hiIdx).h) hiIdx = i;
            }
            bx.confirmed = true;
            bx.leg1 = loIdx;
            bx.leg1Low = cs.get(loIdx).l;
            bx.leg2 = hiIdx;
            bx.leg2High = cs.get(hiIdx).h;
        }

        while (out.size() > MAX_BOXES) out.remove(0);
        return out;
    }

    /**
     * Box-count chip (v3.51): the next box count after a tap on the MP n chip:
     * 1 -> 2 -> ... -> MAX_BOXES -> 1 (the tap after 6 goes back to 1 = the
     * oldest box). Bad values go to 1.
     */
    static int nextBoxCount(int cur) {
        return cur >= 1 && cur < MAX_BOXES ? cur + 1 : 1;
    }

    /** Box count kept in 1..MAX_BOXES (below 1 -> 1, above -> MAX_BOXES). */
    static int boxCount(int v) {
        if (v < 1) return 1;
        return v > MAX_BOXES ? MAX_BOXES : v;
    }

    /**
     * Boxes drawn by the box-count chip (v3.51): the first count boxes from
     * the OLDEST up to the newest (1 = the oldest box only, 2 = the two oldest
     * boxes, ..., MAX_BOXES = all kept boxes, oldest to newest). count is
     * clamped to 1..MAX_BOXES; when there are fewer boxes than count, all
     * boxes are returned. Never null, never the input list.
     */
    static List<Box> firstBoxes(List<Box> boxes, int count) {
        List<Box> out = new ArrayList<Box>();
        if (boxes == null || boxes.isEmpty()) return out;
        int n = Math.min(boxCount(count), boxes.size());
        for (int i = 0; i < n; i++) out.add(boxes.get(i));
        return out;
    }

    /**
     * Sensitive level (centre) of the newest confirmed contraction box in the
     * candle list, or NaN when there is no confirmed box yet (v3.49: the MP
     * cell of the Pattern Agent card; the caller passes the last 72 closed
     * candles of the card time frame, oldest first). Waiting boxes are skipped.
     */
    static double mpLevel(List<ChartData.Candle> cs) {
        List<Box> boxes = detect(cs);
        for (int q = boxes.size() - 1; q >= 0; q--) {
            Box b = boxes.get(q);
            if (b.confirmed) return b.centre;
        }
        return Double.NaN;
    }

    /** Highest high and lowest low of the bars [start, end] plus the centre price. */
    private static void setHL(List<ChartData.Candle> cs, Box b) {
        double h = -Double.MAX_VALUE, l = Double.MAX_VALUE;
        for (int i = b.start; i <= b.end; i++) {
            ChartData.Candle c = cs.get(i);
            if (c.h > h) h = c.h;
            if (c.l < l) l = c.l;
        }
        b.hi = h;
        b.lo = l;
        b.centre = (h + l) * 0.5;
    }
}
