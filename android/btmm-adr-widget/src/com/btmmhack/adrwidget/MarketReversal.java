package com.btmmhack.adrwidget;

import java.util.ArrayList;
import java.util.List;

/**
 * v3.78: Market Reversal indicator (MR chip) for the Pair Chart cards. The same rule as the
 * Market Reversal alerts and dashboard widget (alerts/reversal_alerts.mjs simulate), run on
 * the closed candles of the card. Pure Java, no Android imports (JVM test: MarketReversalJvmTest).
 *
 *   - new high / new low: above / below the high / low of the LOOKBACK closed bars before it.
 *   - up leg: each new high sets the support rectangle = high / low of the last DOWN candle at
 *     or before that bar (the rectangle trails price). A close below the rectangle low is a
 *     SHIFT SHORT: the rectangle becomes the reversal block, break close = close of the break
 *     candle. Down leg: mirror (last UP candle, close above the high = SHIFT LONG).
 *   - re-test: watched from bar break + 1 + PAUSE up to MAX_BARS bars. SHORT: high >= block low
 *     and close < break close; LONG: low <= block high and close > break close. Failed when a
 *     candle closes through the far side of the block first. Expired after MAX_BARS bars.
 *     One re-test per block.
 * Direction at the start of the data: first candle colour.
 */
final class MarketReversal {
    static final int LOOKBACK = 5; // new high / low vs the LOOKBACK closed bars before
    static final int PAUSE = 1; // bars to wait after the shift bar before a re-test
    static final int MAX_BARS = 20; // bars a broken block stays watched for a re-test
    static final double EPS = 1e-9;

    /** Trailing rectangle run: bars from..to (caller list indices) share the rectangle of candle j. */
    static final class Run {
        int from, to, j; // from / to: bar indices in the caller list; j: rectangle candle index
        int kFrom, kTo; // closed-sequence indices (used to join neighbouring runs only)
        double hi, lo;
    }

    /** Reversal block: SIGNAL bar from, watched to bar to, zone hi / lo, break close. */
    static final class Block {
        String dir = ""; // "SHORT" or "LONG"
        double hi, lo, breakClose;
        int from, to, j; // caller list indices: shift bar, last bar watched, rectangle candle
        String end = ""; // "" open, "retest", "failed", "expired"
        int retestBar = -1; // caller list index of the re-test bar (-1 = none)
    }

    static final class Result {
        final List<Run> runs = new ArrayList<Run>();
        final List<Block> blocks = new ArrayList<Block>();
        String dirAtEnd = "";
        int closed = 0;
    }

    private MarketReversal() {}

    /** Bar length in seconds of a chart time frame (H1 default). */
    static long tfSeconds(int tf) {
        if (tf == ChartData.TF_H8) return 28800L;
        if (tf == ChartData.TF_M15) return 900L;
        if (tf == ChartData.TF_M1) return 60L;
        return 3600L;
    }

    /**
     * Walk the closed candles with the Market Reversal rule. A candle counts as closed when
     * t + tfSec <= nowSec (tfSec <= 0: every candle). All indices in the result point into
     * `candles` (the caller list, not the closed subset).
     */
    static Result detect(List<ChartData.Candle> candles, long tfSec, long nowSec) {
        Result out = new Result();
        if (candles == null || candles.isEmpty()) return out;
        int[] idx = new int[candles.size()];
        int m = 0;
        for (int i = 0; i < candles.size(); i++) {
            ChartData.Candle c = candles.get(i);
            if (c == null) continue;
            if (tfSec > 0 && c.t + tfSec > nowSec) continue;
            idx[m++] = i;
        }
        out.closed = m;
        if (m == 0) return out;
        final int n = m;
        final double[] o = new double[n], h = new double[n], l = new double[n], cl = new double[n];
        for (int k = 0; k < n; k++) {
            ChartData.Candle c = candles.get(idx[k]);
            o[k] = c.o;
            h[k] = c.h;
            l[k] = c.l;
            cl[k] = c.c;
        }

        List<Run> raw = new ArrayList<Run>();
        String direction = null;
        boolean hasRect = false;
        double rHi = 0, rLo = 0;
        int rJ = -1;
        Block pend = null;
        int pendBar = -1;
        boolean touched = false;

        for (int k = 0; k < n; k++) {
            final double ok = o[k], hk = h[k], lk = l[k], ck = cl[k];
            double hiMax = -Double.MAX_VALUE, loMin = Double.MAX_VALUE;
            if (k >= LOOKBACK) {
                for (int q = k - LOOKBACK; q < k; q++) {
                    if (h[q] > hiMax) hiMax = h[q];
                    if (l[q] < loMin) loMin = l[q];
                }
            }
            boolean newHigh = k >= LOOKBACK && hk > hiMax;
            boolean newLow = k >= LOOKBACK && lk < loMin;

            // Re-test watch on an open block (the walk still goes on: a bar can shift again).
            if (pend != null) {
                int age = k - pendBar;
                pend.to = idx[k];
                boolean failed = ("LONG".equals(pend.dir) && ck < pend.lo - EPS)
                        || ("SHORT".equals(pend.dir) && ck > pend.hi + EPS);
                if (failed || age > MAX_BARS) {
                    pend.end = failed ? "failed" : "expired";
                    pend = null;
                } else if (age >= 1 + PAUSE) {
                    if ("SHORT".equals(pend.dir)) {
                        if (hk >= pend.lo - EPS) touched = true;
                        if (touched && ck < pend.breakClose - EPS) {
                            pend.end = "retest";
                            pend.retestBar = idx[k];
                            pend = null;
                        }
                    } else {
                        if (lk <= pend.hi + EPS) touched = true;
                        if (touched && ck > pend.breakClose + EPS) {
                            pend.end = "retest";
                            pend.retestBar = idx[k];
                            pend = null;
                        }
                    }
                }
            }

            if (direction == null) {
                if (ck > ok) direction = "up";
                else if (ck < ok) direction = "down";
                out.dirAtEnd = direction != null ? direction : "";
                continue;
            }

            boolean shifted = false;
            if ("up".equals(direction)) {
                if (newHigh) {
                    int j = k;
                    while (j >= 0 && !(cl[j] < o[j])) j--;
                    if (j >= 0) {
                        rHi = h[j];
                        rLo = l[j];
                        rJ = idx[j];
                        hasRect = true;
                    }
                }
                if (hasRect && ck < rLo - EPS) {
                    Block b = new Block();
                    b.dir = "SHORT";
                    b.hi = rHi;
                    b.lo = rLo;
                    b.breakClose = ck;
                    b.from = idx[k];
                    b.to = idx[k];
                    b.j = rJ;
                    out.blocks.add(b);
                    pend = b;
                    pendBar = k;
                    touched = false;
                    hasRect = false;
                    direction = "down";
                    shifted = true;
                }
            } else {
                if (newLow) {
                    int j = k;
                    while (j >= 0 && !(cl[j] > o[j])) j--;
                    if (j >= 0) {
                        rHi = h[j];
                        rLo = l[j];
                        rJ = idx[j];
                        hasRect = true;
                    }
                }
                if (hasRect && ck > rHi + EPS) {
                    Block b = new Block();
                    b.dir = "LONG";
                    b.hi = rHi;
                    b.lo = rLo;
                    b.breakClose = ck;
                    b.from = idx[k];
                    b.to = idx[k];
                    b.j = rJ;
                    out.blocks.add(b);
                    pend = b;
                    pendBar = k;
                    touched = false;
                    hasRect = false;
                    direction = "up";
                    shifted = true;
                }
            }
            if (!shifted && hasRect) {
                Run r = new Run();
                r.from = idx[k];
                r.to = idx[k];
                r.j = rJ;
                r.kFrom = k;
                r.kTo = k;
                r.hi = rHi;
                r.lo = rLo;
                raw.add(r);
            }
            out.dirAtEnd = direction;
        }

        // Group the per-bar rectangles into runs (same rectangle on neighbouring closed bars).
        for (int i = 0; i < raw.size(); i++) {
            Run x = raw.get(i);
            Run last = out.runs.isEmpty() ? null : out.runs.get(out.runs.size() - 1);
            if (last != null && last.kTo == x.kFrom - 1 && last.hi == x.hi && last.lo == x.lo && last.j == x.j) {
                last.to = x.to;
                last.kTo = x.kTo;
            } else {
                Run r = new Run();
                r.from = x.from;
                r.to = x.to;
                r.j = x.j;
                r.kFrom = x.kFrom;
                r.kTo = x.kTo;
                r.hi = x.hi;
                r.lo = x.lo;
                out.runs.add(r);
            }
        }
        return out;
    }
}
