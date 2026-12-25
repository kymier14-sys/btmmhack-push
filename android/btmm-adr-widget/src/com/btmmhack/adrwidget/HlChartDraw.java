package com.btmmhack.adrwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

import java.util.Arrays;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Draws the High/Low Break widget cards into a Bitmap, in the style of the
 * approved mockup (shots/preview_hl_break_widget_mock.png) and of the Pair
 * Chart cards: white area, blue up and red down 5-minute candles, no axis box.
 *
 * Full card, Candles type (v3.17; tf = HlData.TF_15M / TF_H1 / TF_H4):
 *   - Window: the newest 144 five-minute buckets (12 h), ending at the newest
 *     candle, plus 5 empty extension slots on the right (Line Offset 5).
 *     Slots after the newest candle stay blank.
 *   - Previous period high and low: two solid black lines (width 1, like the
 *     "Show Previous High/Low Lines" setting: High / Low black, Solid, Width
 *     1) from the start of the previous period (or the left edge when it is
 *     older than the window) to 5 slots right of the newest candle. A small
 *     bold "H" and "L" label (Text Size: Small) sits right after each line
 *     end.
 *   - 90-minute vertical lines (second indicator from the user's other
 *     platform, "90-Min Vertical Lines (24h, Anchor 9:00 NY)"): solid black
 *     lines, width 1, from the top to the bottom of the plot at 09:00 New
 *     York time and every 90 minutes around the clock (24 h = 16 steps, so
 *     the same New York times repeat each day: 09:00, 10:30, 12:00 ... 07:30;
 *     New York Time follows DST). Only lines inside the candle window are
 *     drawn; none in the 5 extension slots.
 *   - Dotted vertical grid line at each ET 3-hour line (00:00, 03:00 ...
 *     21:00); time labels under the plot: window start, 3-hour lines, newest
 *     candle (Eastern Time).
 *   - Live last price: blue dot on the right edge only (ChartDraw.drawLive;
 *     v3.28: no price text, no spread text, no white plate).
 *     Same colors as the Pair Chart cards (C_UP, C_DOWN, C_LAST, C_AXIS).
 * Other chart types of the bottom panel (Renko (wicks), Range Bars, Point &
 * Figure, v3.17): renderAlt, see AltChartDraw. Mini card (sizes below
 * 162 x 174 dp): close-price line of the window, the two black previous
 * high/low lines and the live dot (no labels or candles).
 * RemoteViews can only show bitmaps, so the widget draws the chart itself.
 * Read only research chart. Not financial advice.
 */
final class HlChartDraw {
    private static final int C_BG = 0xFFFFFFFF;
    private static final int C_UP = 0xFF2F7FE0;
    private static final int C_DOWN = 0xFFE5484D;
    private static final int C_LAST = 0xFF1F6FEB;
    private static final int C_LINE = 0xFF141414; // previous high/low lines and H / L labels (black)
    private static final int C_GRID = 0xFFC9D3DF; // dotted period boundary lines
    private static final int C_AXIS = 0xFF6B7A90;
    /** 90-minute vertical lines: Step (minutes) 90, Anchor Hour (NY time) 9, Anchor Minute 0, 24 h. */
    static final long VSTEP_SEC = 90L * 60L;
    static final int VANCHOR_HOUR_NY = 9;
    static final int VANCHOR_MIN_NY = 0;
    static final int VLINES_PER_DAY = 16; // 24 h = 16 x 90 min

    private HlChartDraw() {}

    /**
     * Times of the 90-minute vertical lines in [fromSec, toSec) (epoch seconds
     * UTC), ascending. The grid starts at 09:00 New York time every day and
     * steps 90 minutes around the clock: 24 h = 16 steps, so the lines repeat
     * at the same New York times each day (09:00, 10:30, 12:00 ... 07:30).
     * New York Time follows daylight saving time (EST / EDT).
     */
    static long[] vlines(long fromSec, long toSec) {
        if (toSec <= fromSec) return new long[0];
        TimeZone ny = TimeZone.getTimeZone("America/New_York");
        Calendar cal = Calendar.getInstance(ny, Locale.US);
        cal.setTimeInMillis((fromSec - 86400L) * 1000L); // one NY day early: its last lines fall in the window
        long[] buf = new long[VLINES_PER_DAY * 6];
        int n = 0;
        for (int day = 0; day < 6; day++) {
            cal.set(Calendar.HOUR_OF_DAY, VANCHOR_HOUR_NY);
            cal.set(Calendar.MINUTE, VANCHOR_MIN_NY);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            long a = cal.getTimeInMillis() / 1000L; // 09:00 NY of this day
            if (a >= toSec) break;
            for (int k = 0; k < VLINES_PER_DAY; k++) {
                long t = a + k * VSTEP_SEC;
                if (t >= fromSec && t < toSec && n < buf.length) buf[n++] = t;
            }
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        long[] out = Arrays.copyOf(buf, n);
        Arrays.sort(out);
        int m = 0; // drop duplicates (only possible around a daylight saving change)
        for (int i = 0; i < out.length; i++) {
            if (m == 0 || out[i] != out[m - 1]) out[m++] = out[i];
        }
        return m == out.length ? out : Arrays.copyOf(out, m);
    }

    /**
     * Full card of one high/low time frame.
     *
     * @param tf        HlData.TF_15M, HlData.TF_H1 or HlData.TF_H4
     * @param nowSec    current UTC seconds: sets the period window and the previous high/low
     * @param livePrice live price from the tracker (NaN if not fresh); it sets
     *                  the live price dot
     * @param sc        widget text scale (1.0 at the 4x4 default size)
     * @param wPx, hPx  bitmap size in pixels
     * @param dpW, dpH  chart area size in dp at the current scale (dpW sets px per dp)
     */
    static Bitmap render(HlData.Pair p, int tf, long nowSec, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        float u = wPx / dpW; // pixels per dp at the current scale
        if (p == null || p.m5.isEmpty()) return bmp;

        HlData.Level lv = HlData.levels(p, tf, nowSec);
        long winFrom = HlData.winFrom(p);
        int slots = HlData.WIN_SLOTS;
        int columns = slots + HlData.LINE_OFFSET;
        long winEnd = winFrom + (long) slots * HlData.M5_SEC;
        List<ChartData.Candle> cs = p.m5;
        boolean any = false;
        int newestIdx = -1;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = slotOf(c.t, winFrom, slots);
            if (idx < 0) continue;
            any = true;
            if (idx > newestIdx) newestIdx = idx;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (!any) return bmp;
        if (lv.has) {
            if (lv.high > hi) hi = lv.high;
            if (lv.low < lo) lo = lv.low;
        }
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        double lastClose = cs.get(cs.size() - 1).c;
        double lastPrice = liveOk ? livePrice : lastClose;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        hi += span * 0.07;
        lo -= span * 0.07;

        float mL = 3f * u, mR = 3f * u, mT = 8f * sc * u, mB = 20f * sc * u;
        float axisW = 42f * sc * u;
        float plotL = mL, plotR = wPx - mR - axisW, plotT = mT, plotB = hPx - mB;
        float plotW = plotR - plotL, plotH = plotB - plotT;
        if (plotW < 30f * u || plotH < 18f * u) return bmp;
        float slot = plotW / columns;
        final double loV = lo;
        final float kY = (float) (plotH / (hi - lo));

        Typeface medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        // ---- time grid: dotted vertical line at each ET 3-hour line (00:00, 03:00 ... 21:00) ----
        long step3 = 3L * 3600L;
        Paint grid = new Paint(Paint.ANTI_ALIAS_FLAG);
        grid.setStyle(Paint.Style.STROKE);
        grid.setStrokeWidth(Math.max(1f, 0.8f * u));
        grid.setColor(C_GRID);
        grid.setPathEffect(new DashPathEffect(new float[]{1.8f * u, 2.6f * u}, 0f));
        for (long t = ((winFrom + step3 - 1) / step3) * step3; t < winEnd; t += step3) {
            float x = plotL + ((t - winFrom) / (float) HlData.M5_SEC) * slot;
            if (x > plotL + 0.5f && x < plotR - 0.5f) cv.drawLine(x, plotT, x, plotB, grid);
        }
        grid.setPathEffect(null);

        // ---- 90-minute vertical lines: solid black, width 1 (behind the candles) ----
        long[] vl = vlines(winFrom, winEnd);
        if (vl.length > 0) {
            Paint vp = new Paint(Paint.ANTI_ALIAS_FLAG);
            vp.setStyle(Paint.Style.STROKE);
            vp.setStrokeWidth(Math.max(1.5f, 1.0f * u)); // "width 1"
            vp.setColor(C_LINE);
            for (int i = 0; i < vl.length; i++) {
                float x = plotL + ((vl[i] - winFrom) / (float) HlData.M5_SEC) * slot;
                if (x < plotL - 0.5f || x > plotR + 0.5f) continue;
                cv.drawLine(x, plotT, x, plotB, vp);
            }
        }

        // ---- 5-minute candles ----
        float bodyW = Math.min(slot * 0.62f, 12f * sc * u);
        if (bodyW < 1.2f) bodyW = 1.2f;
        float wickW = Math.max(1f, Math.min(1.2f * sc * u, slot * 0.14f));
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(wickW);
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        float br = Math.min(1.0f * u, bodyW * 0.25f);
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = slotOf(c.t, winFrom, slots);
            if (idx < 0) continue;
            float cx = plotL + (idx + 0.5f) * slot;
            ChartDraw.drawCandle(cv, c, cx, loV, kY, plotB, sc, u, bodyW, br, wick, body);
        }

        // ---- previous period high and low: solid black lines, previous period start (or left edge) -> newest slot + 5 ----
        if (lv.has) {
            Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(Math.max(1.5f, 1.0f * u)); // "width 1"
            line.setColor(C_LINE);
            float yH = ChartDraw.yOf(lv.high, loV, kY, plotB);
            float yL = ChartDraw.yOf(lv.low, loV, kY, plotB);
            if (yL - yH < 2f * u) {
                float mid = (yH + yL) * 0.5f;
                yH = mid - 1f * u;
                yL = mid + 1f * u;
            }
            // Labels: small bold "H" and "L" right after the line ends.
            Paint lab = new Paint(Paint.ANTI_ALIAS_FLAG);
            lab.setTypeface(bold);
            lab.setTextSize(8.4f * sc * u);
            lab.setColor(C_LINE);
            float th = lab.getTextSize();
            String hs = "H", ls = "L";
            float labW = Math.max(lab.measureText(hs), lab.measureText(ls));
            int startSlot = 0;
            if (lv.prevFrom > winFrom) {
                long ds = (lv.prevFrom - winFrom) / HlData.M5_SEC;
                if (ds > 0) startSlot = (int) Math.min(columns, ds);
            }
            float xStart = plotL + startSlot * slot;
            int endSlot = newestIdx >= 0 ? newestIdx + 1 + HlData.LINE_OFFSET : slots + HlData.LINE_OFFSET;
            float xEnd = plotL + Math.min(columns, endSlot) * slot;
            float xMax = plotR - labW - 2.4f * u;
            if (xEnd > xMax) xEnd = xMax;
            if (xEnd < xStart + 2f * u) xEnd = Math.min(plotR, xStart + 2f * u);
            cv.drawLine(xStart, yH, xEnd, yH, line);
            cv.drawLine(xStart, yL, xEnd, yL, line);
            float lx = Math.min(xEnd + 2.2f * u, plotR - labW);
            float tyH = ChartDraw.clamp(yH + th * 0.34f, plotT + th * 0.86f, plotB);
            float tyL = ChartDraw.clamp(yL + th * 0.34f, plotT + th * 0.86f, plotB);
            cv.drawText(hs, lx, tyH, lab);
            cv.drawText(ls, lx, tyL, lab);
        }

        // ---- live last price: blue dot on the right edge (after the lines; v3.28: dot only) ----
        float yP = ChartDraw.clamp(ChartDraw.yOf(lastPrice, loV, kY, plotB), plotT, plotB);
        ChartDraw.drawLive(cv, plotR, u, sc, yP);

        // ---- time labels under the plot (ET): window start, each 3-hour line, newest candle ----
        Paint tl = new Paint(Paint.ANTI_ALIAS_FLAG);
        tl.setTypeface(medium);
        tl.setTextSize(7.4f * sc * u);
        tl.setColor(C_AXIS);
        float tb = plotB + 8.4f * sc * u;
        String left = ChartData.hm(winFrom);
        cv.drawText(left, plotL, tb, tl);
        String right = ChartData.hm(winFrom + (long) (slots - 1) * HlData.M5_SEC);
        float rw = tl.measureText(right);
        float rx = plotR - rw;
        float leftEnd = plotL + tl.measureText(left) + 3f * u;
        for (long t = ((winFrom + step3 - 1) / step3) * step3; t < winEnd; t += step3) {
            String mid = ChartData.hm(t);
            float mw = tl.measureText(mid);
            float mx = plotL + ((t - winFrom) / (float) HlData.M5_SEC) * slot - mw * 0.5f;
            if (mx >= leftEnd && mx + mw + 3f * u <= rx) cv.drawText(mid, mx, tb, tl);
        }
        cv.drawText(right, rx, tb, tl);
        return bmp;
    }

    /** Full card, candles or another chart type of the bottom panel (v3.17). */
    static Bitmap render(HlData.Pair p, int tf, long nowSec, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips) {
        if (ChartTypes.clamp(type) == ChartTypes.CANDLES) return render(p, tf, nowSec, livePrice, sc, wPx, hPx, dpW, dpH);
        return renderAlt(p, tf, nowSec, livePrice, sc, wPx, hPx, dpW, dpH, ChartTypes.clamp(type), sizePips);
    }

    /**
     * Renko (wicks), Range Bars or Point & Figure card: bricks / bars /
     * columns from the 5-minute rows (AltChartDraw), the previous period high
     * and low as two solid black lines across the full plot with the small
     * bold "H" / "L" labels, the live dot, price and spread. No time axis: no
     * period grid, no 90-minute lines, no ET labels.
     */
    private static Bitmap renderAlt(HlData.Pair p, int tf, long nowSec, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        float u = wPx / dpW; // pixels per dp at the current scale
        if (p == null || p.m5.isEmpty() || sizePips <= 0) return bmp;
        double size = sizePips * (p.pip > 0 ? p.pip : 1.0); // brick / range / box size in price
        List<ChartData.Candle> cs = p.m5;
        List<AltChartDraw.Obj> objs = null;
        List<AltChartDraw.Col> cols = null;
        int total;
        if (type == ChartTypes.RENKO) {
            objs = AltChartDraw.renko(cs, size);
            total = objs.size();
        } else if (type == ChartTypes.RANGE) {
            objs = AltChartDraw.range(cs, size);
            total = objs.size();
        } else {
            cols = AltChartDraw.pnf(cs, size);
            total = cols.size();
        }
        if (total == 0) return bmp;

        HlData.Level lv = HlData.levels(p, tf, nowSec);
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        double lastPrice = liveOk ? livePrice : cs.get(cs.size() - 1).c;

        float mL = 3f * u, mR = 3f * u, mT = 8f * sc * u, mB = 6f * u;
        float axisW = 42f * sc * u;
        float plotL = mL, plotR = wPx - mR - axisW, plotT = mT, plotB = hPx - mB;
        float plotW = plotR - plotL, plotH = plotB - plotT;
        if (plotW < 30f * u || plotH < 18f * u) return bmp;

        // The newest bricks / bars fill the width (up to 200, about 1 dp each); P&F shows
        // the newest columns that hold about 150 boxes (at most 64 columns).
        int from;
        if (type == ChartTypes.PNF) {
            from = AltChartDraw.pnfFrom(cols, ChartTypes.TARGET_OBJ, 64);
        } else {
            int maxObjs = (int) Math.floor(plotW / (1.0f * sc * u));
            if (maxObjs < 8) maxObjs = 8;
            if (maxObjs > ChartTypes.MAX_OBJ) maxObjs = ChartTypes.MAX_OBJ;
            from = Math.max(0, total - maxObjs);
        }
        int vis = total - from;
        float slot = plotW / vis;

        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        if (objs != null) {
            for (int i = from; i < total; i++) {
                AltChartDraw.Obj o = objs.get(i);
                if (o.top > hi) hi = o.top;
                if (o.wHi > hi) hi = o.wHi;
                if (o.bot < lo) lo = o.bot;
                if (o.wLo < lo) lo = o.wLo;
            }
        } else {
            for (int i = from; i < total; i++) {
                AltChartDraw.Col c = cols.get(i);
                if (c.low + c.n * size > hi) hi = c.low + c.n * size;
                if (c.low < lo) lo = c.low;
            }
        }
        if (lv.has) {
            if (lv.high > hi) hi = lv.high;
            if (lv.low < lo) lo = lv.low;
        }
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        hi += span * 0.07;
        lo -= span * 0.07;
        final double loV = lo;
        final float kY = (float) (plotH / (hi - lo));

        Typeface medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        // ---- bricks / bars / columns ----
        if (objs != null) AltChartDraw.drawObjs(cv, objs, from, loV, kY, plotB, plotL, slot, sc, u);
        else AltChartDraw.drawCols(cv, cols, from, size, loV, kY, plotB, plotL, slot, sc, u);

        // ---- previous period high and low: solid black lines across the plot, small bold H / L labels ----
        if (lv.has) {
            Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(Math.max(1.5f, 1.0f * u)); // "width 1"
            line.setColor(C_LINE);
            float yH = ChartDraw.yOf(lv.high, loV, kY, plotB);
            float yL = ChartDraw.yOf(lv.low, loV, kY, plotB);
            if (yL - yH < 2f * u) {
                float mid = (yH + yL) * 0.5f;
                yH = mid - 1f * u;
                yL = mid + 1f * u;
            }
            Paint lab = new Paint(Paint.ANTI_ALIAS_FLAG);
            lab.setTypeface(bold);
            lab.setTextSize(8.4f * sc * u);
            lab.setColor(C_LINE);
            float th = lab.getTextSize();
            String hs = "H", ls = "L";
            float labW = Math.max(lab.measureText(hs), lab.measureText(ls));
            float xEnd = plotR - labW - 2.4f * u;
            if (xEnd < plotL + 2f * u) xEnd = Math.min(plotR, plotL + 2f * u);
            cv.drawLine(plotL, yH, xEnd, yH, line);
            cv.drawLine(plotL, yL, xEnd, yL, line);
            float lx = Math.min(xEnd + 2.2f * u, plotR - labW);
            float tyH = ChartDraw.clamp(yH + th * 0.34f, plotT + th * 0.86f, plotB);
            float tyL = ChartDraw.clamp(yL + th * 0.34f, plotT + th * 0.86f, plotB);
            cv.drawText(hs, lx, tyH, lab);
            cv.drawText(ls, lx, tyL, lab);
        }

        // ---- live last price: blue dot on the right edge (v3.28: dot only) ----
        float yP = ChartDraw.clamp(ChartDraw.yOf(lastPrice, loV, kY, plotB), plotT, plotB);
        ChartDraw.drawLive(cv, plotR, u, sc, yP);
        return bmp;
    }

    /** Slot index of a candle start in a window (winFrom + slots 5-minute buckets); -1 when outside. */
    static int slotOf(long t, long winFrom, int slots) {
        if (t < winFrom) return -1;
        long b = (t - winFrom) / HlData.M5_SEC;
        return b < 0 || b >= slots ? -1 : (int) b;
    }

    /**
     * Mini card of the High/Low Break widget: the close price of the 12 h
     * window as one line (blue when the window is up, red when it is down),
     * the two black previous high/low lines (no labels) and the dot at the
     * live price.
     */
    static Bitmap renderMini(HlData.Pair p, int tf, long nowSec, double livePrice, int wPx, int hPx, float dpW) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        if (p == null || p.m5.isEmpty()) return bmp;
        HlData.Level lv = HlData.levels(p, tf, nowSec);
        long winFrom = HlData.winFrom(p);
        int slots = HlData.WIN_SLOTS;
        int columns = slots + HlData.LINE_OFFSET;
        long winEnd = winFrom + (long) slots * HlData.M5_SEC;
        List<ChartData.Candle> cs = p.m5;
        boolean any = false;
        int newestIdx = -1;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        double firstOpen = Double.NaN;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = slotOf(c.t, winFrom, slots);
            if (idx < 0) continue;
            any = true;
            if (idx > newestIdx) newestIdx = idx;
            if (Double.isNaN(firstOpen)) firstOpen = c.o;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (!any) return bmp;
        if (lv.has) {
            if (lv.high > hi) hi = lv.high;
            if (lv.low < lo) lo = lv.low;
        }
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        double lastPrice = liveOk ? livePrice : cs.get(cs.size() - 1).c;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        hi += span * 0.08;
        lo -= span * 0.08;

        float u = wPx / dpW; // pixels per dp
        float pad = 1.2f * u;
        float top = pad, bot = hPx - pad;
        float plotW = wPx - 2f * pad;
        float slot = plotW / columns;
        if (plotW < 8f * u || bot - top < 6f * u) return bmp;
        final double loV = lo;
        final float kY = (float) ((bot - top) / (hi - lo));

        // 90-minute vertical lines (solid black, width 1), behind the close line.
        long[] vl = vlines(winFrom, winEnd);
        if (vl.length > 0) {
            Paint vp = new Paint(Paint.ANTI_ALIAS_FLAG);
            vp.setStyle(Paint.Style.STROKE);
            vp.setStrokeWidth(Math.max(1f, 0.7f * u));
            vp.setColor(C_LINE);
            for (int i = 0; i < vl.length; i++) {
                float x = pad + ((vl[i] - winFrom) / (float) HlData.M5_SEC) * slot;
                if (x < pad || x > pad + plotW) continue;
                cv.drawLine(x, top, x, bot, vp);
            }
        }

        // Close-price line of the window: blue when the window is up, red when down.
        int col = !Double.isNaN(firstOpen) && lastPrice >= firstOpen ? C_UP : C_DOWN;
        Paint ln = new Paint(Paint.ANTI_ALIAS_FLAG);
        ln.setStyle(Paint.Style.STROKE);
        ln.setStrokeWidth(Math.max(1f, 1.3f * u));
        ln.setStrokeJoin(Paint.Join.ROUND);
        ln.setStrokeCap(Paint.Cap.ROUND);
        ln.setColor(col);
        Path path = new Path();
        boolean started = false;
        float lastX = pad + plotW / 2f, lastY = bot;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = slotOf(c.t, winFrom, slots);
            if (idx < 0) continue;
            float x = pad + (idx + 0.5f) * slot;
            float y = yOf(c.c, loV, kY, bot);
            if (!started) {
                path.moveTo(x, y);
                started = true;
            } else {
                path.lineTo(x, y);
            }
            lastX = x;
            lastY = y;
        }
        if (started) cv.drawPath(path, ln);

        // Previous high/low: two black lines, slot 0 -> newest candle slot + 5.
        if (lv.has) {
            Paint hl = new Paint(Paint.ANTI_ALIAS_FLAG);
            hl.setStyle(Paint.Style.STROKE);
            hl.setStrokeWidth(Math.max(1f, 0.9f * u));
            hl.setColor(C_LINE);
            int endSlot = newestIdx >= 0 ? newestIdx + 1 + HlData.LINE_OFFSET : slots + HlData.LINE_OFFSET;
            float xEnd = pad + Math.min(columns, endSlot) * slot;
            cv.drawLine(pad, yOf(lv.high, loV, kY, bot), xEnd, yOf(lv.high, loV, kY, bot), hl);
            cv.drawLine(pad, yOf(lv.low, loV, kY, bot), xEnd, yOf(lv.low, loV, kY, bot), hl);
        }

        // Dot at the live last price: on the right edge when the price is fresh, else on the last close.
        float yP = clamp(yOf(lastPrice, loV, kY, bot), top, bot);
        Paint dp = new Paint(Paint.ANTI_ALIAS_FLAG);
        dp.setStyle(Paint.Style.FILL);
        dp.setColor(C_LAST);
        float dotR = Math.max(1.6f * u, 2.2f);
        cv.drawCircle(liveOk ? pad + plotW : lastX, liveOk ? yP : lastY, dotR, dp);
        return bmp;
    }

    private static float yOf(double v, double lo, float kY, float bot) {
        return (float) (bot - (v - lo) * kY);
    }

    private static float clamp(float v, float a, float b) {
        return v < a ? a : (v > b ? b : v);
    }
}
