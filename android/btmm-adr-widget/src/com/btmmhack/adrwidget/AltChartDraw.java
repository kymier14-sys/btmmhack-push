package com.btmmhack.adrwidget;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

import java.util.ArrayList;
import java.util.List;

/**
 * Builders and drawing helpers for the non-time chart types of the bottom
 * panel (v3.17): Renko (wicks), Range Bars and Point & Figure. All three are
 * made from the candles the card already has (Pair Chart H1: hourly candles,
 * H8: 8-hour candles, M1: 1-minute candles), and drawn in the card colours:
 * blue up, red down.
 *   - Renko (wicks): bricks of size S (price) from the candle closes, one
 *     brick per S the close moves past the last brick close. The wick of a
 *     brick is the high / low of the candle that made it where it goes past
 *     the brick body (at most one brick long).
 *   - Range Bars: bars of fixed range R (high - low = R). A bar opens at the
 *     previous bar close and closes when price reaches R from the bar's other
 *     extreme; built from the candle high / low / close path in the candle
 *     direction (up candle: high, low, close; down candle: low, high,
 *     close). Drawn like candles: body open -> close, wick to the other
 *     extreme. The last bar is the forming bar.
 *   - Point & Figure: boxes of size B (price), 3-box reversal, from the
 *     candle closes. Box k covers [k * B, (k + 1) * B). Up columns are blue
 *     X, down columns are red O. A new column starts one box beyond the old
 *     column extreme when the close moves 3 boxes against it.
 * None of these have a time axis. Not financial advice.
 */
final class AltChartDraw {
    // v3.66 webcard theme: same blue / rose as the candle charts.
    // v3.69: set by ChartDraw.useTheme (dark violet theme or white theme).
    private static int C_UP = 0xFF3B82F6;
    private static int C_DOWN = 0xFFF43F5E;

    private AltChartDraw() {}

    static void setTheme(boolean white) {
        C_UP = white ? 0xFF2563EB : 0xFF3B82F6;
        C_DOWN = white ? 0xFFE11D48 : 0xFFF43F5E;
    }

    /** One Renko brick or one Range bar. */
    static final class Obj {
        boolean up;
        double top, bot; // body (price)
        double wHi, wLo; // price extremes (wicks); Renko: body ends unless the candle went past them; Range: high / low
    }

    /** One Point & Figure column: n boxes starting at the box bottom price low. */
    static final class Col {
        boolean up;
        double low;
        int n;
    }

    private static float yOf(double v, double lo, float kY, float bot) {
        return (float) (bot - (v - lo) * kY);
    }

    /**
     * Renko (wicks): bricks of size B (price) from the candle closes. Brick
     * grid = multiples of B. A brick is added for each B the close moves past
     * the last brick close (both directions). The wick of the newest brick is
     * the high / low of the candles since it formed where they go past the
     * brick body, at most one brick long.
     */
    static List<Obj> renko(List<ChartData.Candle> cs, double B) {
        return renko(cs, B, 4000);
    }

    /** Renko bricks, stop after limit bricks (the auto size counts with a small limit). */
    static List<Obj> renko(List<ChartData.Candle> cs, double B, int limit) {
        List<Obj> out = new ArrayList<Obj>();
        if (cs == null || cs.isEmpty() || !(B > 0) || limit <= 0) return out;
        double last = Math.floor(cs.get(0).o / B + 0.5) * B;
        double eps = B * 1e-6;
        for (int i = 0; i < cs.size() && out.size() < limit; i++) {
            ChartData.Candle c = cs.get(i);
            int guard = 0;
            while (c.c - last >= B - eps && guard++ < 400 && out.size() < limit) {
                out.add(brick(true, last, last + B));
                last += B;
            }
            while (last - c.c >= B - eps && guard++ < 400 && out.size() < limit) {
                out.add(brick(false, last - B, last));
                last -= B;
            }
            if (!out.isEmpty()) {
                Obj o = out.get(out.size() - 1);
                double wh = Math.min(c.h, o.top + B);
                if (wh > o.wHi) o.wHi = wh;
                double wl = Math.max(c.l, o.bot - B);
                if (wl < o.wLo) o.wLo = wl;
            }
        }
        return out;
    }

    private static Obj brick(boolean up, double bot, double top) {
        Obj o = new Obj();
        o.up = up;
        o.bot = bot;
        o.top = top;
        o.wHi = top;
        o.wLo = bot;
        return o;
    }

    /**
     * Range Bars: bars of fixed range R (price), high - low = R. See the
     * class comment. The last object is the forming bar (when it has moved).
     */
    static List<Obj> range(List<ChartData.Candle> cs, double R) {
        return range(cs, R, 4000);
    }

    /** Range bars, stop after limit bars (the auto size counts with a small limit). */
    static List<Obj> range(List<ChartData.Candle> cs, double R, int limit) {
        List<Obj> out = new ArrayList<Obj>();
        if (cs == null || cs.isEmpty() || !(R > 0) || limit <= 0) return out;
        double open = cs.get(0).o;
        double price = open, hi = open, lo = open;
        double eps = R * 1e-9;
        for (int i = 0; i < cs.size() && out.size() < limit; i++) {
            ChartData.Candle c = cs.get(i);
            double[] path = c.c >= c.o ? new double[]{c.h, c.l, c.c} : new double[]{c.l, c.h, c.c};
            for (int q = 0; q < 3; q++) {
                double px = path[q];
                int guard = 0;
                while (guard++ < 2000 && out.size() < limit) {
                    if (px > price + eps) {
                        double closeAt = lo + R;
                        if (px >= closeAt - eps) {
                            hi = closeAt; // close = high: the bar's range is R
                            out.add(bar(open, hi, lo, hi));
                            open = hi;
                            price = hi;
                            hi = open;
                            lo = open;
                        } else {
                            if (px > hi) hi = px;
                            price = px;
                            break;
                        }
                    } else if (px < price - eps) {
                        double closeAt = hi - R;
                        if (px <= closeAt + eps) {
                            lo = closeAt; // close = low
                            out.add(bar(open, hi, lo, lo));
                            open = lo;
                            price = lo;
                            hi = open;
                            lo = open;
                        } else {
                            if (px < lo) lo = px;
                            price = px;
                            break;
                        }
                    } else {
                        break;
                    }
                }
            }
        }
        if ((hi - open > eps || open - lo > eps) && out.size() < limit) out.add(bar(open, hi, lo, price));
        return out;
    }

    private static Obj bar(double o, double h, double l, double c) {
        Obj b = new Obj();
        b.up = c >= o;
        b.top = Math.max(o, c);
        b.bot = Math.min(o, c);
        b.wHi = h;
        b.wLo = l;
        return b;
    }

    /**
     * Point & Figure: boxes of size B (price), 3-box reversal, from the candle
     * closes. Box k covers [k * B, (k + 1) * B) (k = floor(close / B)).
     */
    static List<Col> pnf(List<ChartData.Candle> cs, double B) {
        return pnf(cs, B, 4000);
    }

    /** Point & Figure columns, stop after boxLimit boxes (the auto size counts with a small limit). */
    static List<Col> pnf(List<ChartData.Candle> cs, double B, int boxLimit) {
        List<Col> out = new ArrayList<Col>();
        if (cs == null || cs.isEmpty() || !(B > 0) || boxLimit <= 0) return out;
        int rev = ChartTypes.PNF_REVERSAL;
        int boxes = 0;
        long first = (long) Math.floor(cs.get(0).c / B + 1e-9);
        long colLow = first, colHigh = first;
        boolean up = true, dir = false;
        for (int i = 1; i < cs.size() && boxes < boxLimit; i++) {
            long k = (long) Math.floor(cs.get(i).c / B + 1e-9);
            if (!dir) {
                if (k > colHigh) {
                    dir = true;
                    up = true;
                    colHigh = k;
                } else if (k < colLow) {
                    dir = true;
                    up = false;
                    colLow = k;
                }
                continue;
            }
            if (up) {
                if (k > colHigh) {
                    colHigh = k;
                } else if (k <= colHigh - rev) {
                    addCol(out, true, colLow, colHigh, B, boxLimit);
                    boxes += out.get(out.size() - 1).n;
                    up = false;
                    colHigh = colHigh - 1; // first O box below the top X box
                    colLow = k;
                }
            } else {
                if (k < colLow) {
                    colLow = k;
                } else if (k >= colLow + rev) {
                    addCol(out, false, colLow, colHigh, B, boxLimit);
                    boxes += out.get(out.size() - 1).n;
                    up = true;
                    colLow = colLow + 1; // first X box above the bottom O box
                    colHigh = k;
                }
            }
        }
        if (dir) addCol(out, up, colLow, colHigh, B, boxLimit);
        return out;
    }

    private static void addCol(List<Col> out, boolean up, long lowBox, long highBox, double B, int boxLimit) {
        if (highBox < lowBox || out.size() >= 4000) return;
        Col c = new Col();
        c.up = up;
        c.low = lowBox * B;
        c.n = (int) (highBox - lowBox + 1);
        out.add(c);
    }

    /**
     * Number of objects the auto size aims at: bricks (Renko), bars (Range
     * Bars) or boxes (Point & Figure), counted up to limit.
     */
    static int count(int type, List<ChartData.Candle> cs, double size, int limit) {
        if (!(size > 0) || cs == null || cs.isEmpty()) return 0;
        if (type == ChartTypes.RENKO) return renko(cs, size, limit).size();
        if (type == ChartTypes.RANGE) return range(cs, size, limit).size();
        List<Col> cols = pnf(cs, size, limit);
        int n = 0;
        for (int i = 0; i < cols.size(); i++) n += cols.get(i).n;
        return Math.min(n, limit);
    }

    /** First visible Point & Figure column: the newest columns that hold about targetBoxes boxes (at most maxCols). */
    static int pnfFrom(List<Col> cols, int targetBoxes, int maxCols) {
        int total = cols.size();
        if (total == 0) return 0;
        int sum = 0;
        int from = total - 1;
        for (int i = total - 1; i >= 0; i--) {
            sum += cols.get(i).n;
            from = i;
            if (sum >= targetBoxes || total - i >= maxCols) break;
        }
        return from;
    }

    /** Draws the visible Renko bricks / Range bars (index from .. end): wick behind the body. */
    static void drawObjs(Canvas cv, List<Obj> objs, int from, double loV, float kY, float plotB,
                         float plotL, float slot, float sc, float u) {
        int n = objs.size() - from;
        if (n <= 0) return;
        float bw = Math.max(1.4f, slot * 0.84f);
        float br = Math.min(1.0f * u, bw * 0.25f);
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(Math.max(1f, Math.min(1.2f * sc * u, slot * 0.16f)));
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        for (int i = from; i < objs.size(); i++) {
            Obj o = objs.get(i);
            float cx = plotL + (i - from + 0.5f) * slot;
            float yT = yOf(o.top, loV, kY, plotB);
            float yB = yOf(o.bot, loV, kY, plotB);
            if (yB - yT < 1.4f) {
                float mid = (yT + yB) * 0.5f;
                yT = mid - 0.7f;
                yB = mid + 0.7f;
            }
            int col = o.up ? C_UP : C_DOWN;
            float yWi = yOf(o.wHi, loV, kY, plotB);
            float yWo = yOf(o.wLo, loV, kY, plotB);
            if (yWi < yT - 0.3f || yWo > yB + 0.3f) {
                wick.setColor(col);
                if (yWi < yT - 0.3f) cv.drawLine(cx, yWi, cx, yT, wick);
                if (yWo > yB + 0.3f) cv.drawLine(cx, yB, cx, yWo, wick);
            }
            body.setColor(col);
            cv.drawRoundRect(new RectF(cx - bw * 0.5f, yT, cx + bw * 0.5f, yB), br, br, body);
        }
    }

    /** Draws the visible Point & Figure columns (index from .. end): blue X up, red O down. */
    static void drawCols(Canvas cv, List<Col> cols, int from, double box, double loV, float kY, float plotB,
                         float plotL, float slot, float sc, float u) {
        if (cols.size() - from <= 0) return;
        float sw = Math.max(1.3f, 0.9f * sc * u);
        Paint xp = new Paint(Paint.ANTI_ALIAS_FLAG);
        xp.setStyle(Paint.Style.STROKE);
        xp.setStrokeWidth(sw);
        xp.setStrokeCap(Paint.Cap.ROUND);
        xp.setColor(C_UP);
        Paint op = new Paint(Paint.ANTI_ALIAS_FLAG);
        op.setStyle(Paint.Style.STROKE);
        op.setStrokeWidth(sw);
        op.setColor(C_DOWN);
        float padX = Math.max(1.0f, slot * 0.16f);
        for (int i = from; i < cols.size(); i++) {
            Col c = cols.get(i);
            float x0 = plotL + (i - from) * slot + padX;
            float x1 = plotL + (i - from + 1) * slot - padX;
            float cx = (x0 + x1) * 0.5f;
            for (int j = 0; j < c.n; j++) {
                double b0 = c.low + j * box;
                double b1 = b0 + box;
                float yT = yOf(b1, loV, kY, plotB);
                float yB = yOf(b0, loV, kY, plotB);
                if (yB - yT < 1.2f) continue; // box too thin to read
                float py = Math.max(1.0f, (yB - yT) * 0.14f);
                if (c.up) {
                    cv.drawLine(x0, yB - py, x1, yT + py, xp);
                    cv.drawLine(x0, yT + py, x1, yB - py, xp);
                } else {
                    float r = Math.min((x1 - x0) * 0.5f, (yB - yT) * 0.5f) * 0.78f;
                    if (r > 0.6f) cv.drawCircle(cx, (yT + yB) * 0.5f, r, op);
                }
            }
        }
    }
}
