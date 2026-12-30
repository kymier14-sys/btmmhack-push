package com.btmmhack.adrwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;

import java.util.ArrayList;
import java.util.List;

/**
 * Draws the Pair Chart widget cards into a Bitmap, in the style of the
 * approved mockups: white area, blue up and red down candles, dotted time
 * grid lines, no axis box. Four time frames (tf = ChartData.TF_H1 / TF_M15 /
 * TF_H8 / TF_M1). The M5 rolling box card was removed
 * (v3.14).
 *
 * H1 last-week box card: compressed x axis (last week's candles in time
 * order, a 2-slot gap, then this week's candles; one slot per candle). The
 * gold box covers last week's candles: top = last week's high, bottom = last
 * week's low, with both values in gold on the right and a LAST WEEK tag in
 * the top-left corner. Grid lines at each ET midnight candle; labels: first
 * candle day on the left, last candle day + time on the right, ET midnight
 * candles on Wed / Fri / Mon in between.
 *
 * H8 last-month box card: compressed x axis like the H1 card (8-hour candles
 * of last month in time order, a 2-slot gap, then this month's candles; one
 * slot per candle, 00:00 / 08:00 / 16:00 UTC buckets). The gold box covers
 * last month's candles: top = last month's high, bottom = last month's low,
 * with both values in gold on the right and a LAST MONTH tag in the top-left
 * corner. Dotted grid line and a day label at each UTC Monday 08:00 candle
 * (03:00 ET Monday); labels: first candle day on the left, last candle day +
 * time on the right. Time labels are Eastern Time (ET).
 *
 * M1 1-minute card: the last 2 hours of 1-minute candles (120 slots) plus 5
 * extension slots on the right (125 columns). The gold 30-minute boxes are
 * the first half hour of each hour (HH:00-HH:30 UTC, up to 4 in the window);
 * a forming box grows to the right until its half hour ends. Each box has a
 * gold fill, a dashed border, a "30 MIN" tag on a white plate and gold dashed
 * high/low extension lines 5 slots to the right (over the candles that follow
 * the box). Dotted grid line at each whole hour; labels: window start, whole
 * hours and window end (ET).
 *
 * All cards: the blue dot on the right edge shows the live last price (the
 * last close when no fresh price is available). There is no dashed price line
 * across the plot (it crossed the candles and boxes). v3.28: dot only, no
 * price number, no spread ("spread 0.6", from the E8 terminal bid/ask) and no
 * white plate: the plate hid the candles. Mini cards keep only the dot.
 * Mini cards (v3.50) draw candles: the newest candle slots that fit at a
 * readable slot width (MINI_CANDLE_DP dp), wick + body in the same blue /
 * red as the full cards, with two reused paints and float rects (no Path,
 * no RectF per candle).
 * RemoteViews can only show bitmaps, so the widget draws the chart itself.
 * The bitmap is capped in pixel count so it fits in the Binder transaction
 * that sends it to the launcher; the ImageView scales it to the widget size.
 */
final class ChartDraw {
    // v3.66 webcard theme: dark violet chart, blue/rose candles, cyan live dot, web amber boxes.
    // v3.69: palette fields are set per render (dark violet theme or white theme).
    private static int C_BG = 0xFF15112A;
    private static int C_UP = 0xFF3B82F6;
    private static int C_DOWN = 0xFFF43F5E;
    private static int C_LAST = 0xFF22D3EE;
    private static int C_BOX_FILL = 0x26F59E0B; // web amber, 15 % alpha
    private static int C_BOX_LINE = 0xFFF59E0B;
    private static int C_BOX_TEXT = 0xFFFBBF24;
    private static int C_AXIS = 0xFFA79FC8;
    private static int C_GRID = 0xFF2C2547;
    /** Master Pattern look B (v3.29, webcard palette v3.66): thin grey box, orange sensitive level, grey 1 / 2 circles. */
    private static int C_MP_BOX = 0xFF8E86AC;
    private static int C_MP_LINE = 0xFFFB923C;
    private static int C_MP_CIRC = 0xFF8E86AC;
    private static int C_PLATE = 0xCC15112A;
    private static int C_LABEL = 0xFFF1EEFF;
    private static int C_CIRC_TEXT = 0xFF0D0B18;
    /** Market Reversal indicator (v3.78, MR chip): grey trailing rectangle, amber SHIFT block, red / blue SHIFT triangle, yellow RE-TEST dot. */
    private static int C_REV_RECT = 0xFF8E86AC;
    private static int C_REV_FILL = 0x30F59E0B;
    private static int C_REV_LINE = 0xFFF59E0B;
    private static int C_REV_BREAK = 0xFFE5E7EB;
    private static int C_REV_SHORT = 0xFFF43F5E;
    private static int C_REV_LONG = 0xFF3B82F6;
    private static int C_REV_RETEST = 0xFFF2C94C;
    /** E8 SIM order dots (v3.81): blue order / fill, red stop loss, green take profit. */
    private static int C_ORD = 0xFF60A5FA;
    private static int C_ORD_SL = 0xFFEF4444;
    private static int C_ORD_TP = 0xFF22C55E;
    /** Empty slots between last week's candles and this week's candles (H1 card). */
    static final int GAP_SLOTS = 2;
    /** Mini card candles (v3.50): target slot width of one candle in dp. */
    static final float MINI_CANDLE_DP = 2.6f;
    /** Mini card candles (v3.50): most candles shown (the newest). */
    static final int MINI_CANDLE_MAX = 48;
    /** Mini card candles (v3.50): fewest candle slots shown. */
    static final int MINI_CANDLE_MIN = 12;

    private ChartDraw() {}

    /** v3.69: selects the chart palette: dark violet theme or white theme. */
    static void useTheme(boolean white) {
        if (white) {
            C_BG = 0xFFFFFFFF;
            C_UP = 0xFF2563EB;
            C_DOWN = 0xFFE11D48;
            C_LAST = 0xFF0891B2;
            C_BOX_FILL = 0x22F59E0B;
            C_BOX_LINE = 0xFFD97706;
            C_BOX_TEXT = 0xFFB45309;
            C_AXIS = 0xFF6B6488;
            C_GRID = 0xFFDDD6EE;
            C_MP_BOX = 0xFF7C7498;
            C_MP_LINE = 0xFFEA580C;
            C_MP_CIRC = 0xFF7C7498;
            C_PLATE = 0xF2FEF3C7;
            C_LABEL = 0xFF1B1630;
            C_CIRC_TEXT = 0xFFFFFFFF;
            C_REV_RECT = 0xFF7C7498;
            C_REV_FILL = 0x24F59E0B;
            C_REV_LINE = 0xFFD97706;
            C_REV_BREAK = 0xFF334155;
            C_REV_SHORT = 0xFFE11D48;
            C_REV_LONG = 0xFF2563EB;
            C_REV_RETEST = 0xFFB45309;
            C_ORD = 0xFF2563EB;
            C_ORD_SL = 0xFFDC2626;
            C_ORD_TP = 0xFF16A34A;
        } else {
            C_BG = 0xFF15112A;
            C_UP = 0xFF3B82F6;
            C_DOWN = 0xFFF43F5E;
            C_LAST = 0xFF22D3EE;
            C_BOX_FILL = 0x26F59E0B;
            C_BOX_LINE = 0xFFF59E0B;
            C_BOX_TEXT = 0xFFFBBF24;
            C_AXIS = 0xFFA79FC8;
            C_GRID = 0xFF2C2547;
            C_MP_BOX = 0xFF8E86AC;
            C_MP_LINE = 0xFFFB923C;
            C_MP_CIRC = 0xFF8E86AC;
            C_PLATE = 0xCC15112A;
            C_LABEL = 0xFFF1EEFF;
            C_CIRC_TEXT = 0xFF0D0B18;
            C_REV_RECT = 0xFF8E86AC;
            C_REV_FILL = 0x30F59E0B;
            C_REV_LINE = 0xFFF59E0B;
            C_REV_BREAK = 0xFFE5E7EB;
            C_REV_SHORT = 0xFFF43F5E;
            C_REV_LONG = 0xFF3B82F6;
            C_REV_RETEST = 0xFFF2C94C;
            C_ORD = 0xFF60A5FA;
            C_ORD_SL = 0xFFEF4444;
            C_ORD_TP = 0xFF22C55E;
        }
        AltChartDraw.setTheme(white);
    }

    /**
     * Full card of one time frame: H1 last-week box card, H8 last-month box
     * card or M1 1-minute card.
     *
     * @param tf        ChartData.TF_H1, ChartData.TF_M15, ChartData.TF_H8 or ChartData.TF_M1
     * @param livePrice live price from the tracker (NaN if not fresh); it sets
     *                  the live price dot
     * @param sc        widget text scale (1.0 at the 4x4 default size)
     * @param wPx, hPx  bitmap size in pixels
     * @param dpW, dpH  chart area size in dp at the current scale (dpW sets px per dp)
     */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, true, false, MasterPattern.MAX_BOXES);
    }

    /** Candle card with the range-box switch and the Master Pattern switch (v3.29): all kept boxes. */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, MasterPattern.MAX_BOXES);
    }

    /**
     * Candle card with the range-box switch, the Master Pattern switch (v3.29)
     * and the Master Pattern box count (v3.51): mpBoxes = boxes drawn, 1..6,
     * the oldest boxes first (1 = oldest box only, 6 = up to six boxes oldest
     * to newest).
     */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, 0, 0);
    }

    /** Full card with the v3.64 price zoom (0..4) and scroll pan (-100..100). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, false);
    }

    /** v3.69: full card with the theme switch (white = white theme, false = dark violet theme). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean white) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, white, false);
    }

    /** v3.78: full card with the theme switch and the Market Reversal indicator chip (mr; candles only). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean white, boolean mr) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, white, mr, null);
    }

    /** v3.81: candle card with the theme, the MR chip and the E8 SIM order dots (ords; null = none). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean white, boolean mr, List<ChartOrders.Dot> ords) {
        useTheme(white);
        if (tf == ChartData.TF_H8) return renderH8(p, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, mr, ords);
        if (tf == ChartData.TF_M15) return renderM15(p, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, mr, ords);
        if (tf == ChartData.TF_M1) return renderM1(p, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, mr, ords);
        return renderH1(p, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, mr, ords);
    }

    /** Full card of one time frame: candles (default) or another chart type of the bottom panel (v3.17). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, type, sizePips, true, false, MasterPattern.MAX_BOXES);
    }

    /** Full card with the range-box switch and the Master Pattern switch (v3.29): all kept boxes. */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips, boolean boxes, boolean mp) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, type, sizePips, boxes, mp, MasterPattern.MAX_BOXES);
    }

    /** Full card with the range-box switch, the Master Pattern switch and the Master Pattern box count (v3.51). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips, boolean boxes, boolean mp, int mpBoxes) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, type, sizePips, boxes, mp, mpBoxes, 0, 0);
    }

    /** Full card with the v3.64 price zoom (0..4) and scroll pan (-100..100), all chart types. */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, type, sizePips, boxes, mp, mpBoxes, zoom, scroll, false);
    }

    /** v3.69: all chart types with the theme switch (white = white theme, false = dark violet theme). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean white) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, type, sizePips, boxes, mp, mpBoxes, zoom, scroll, white, false);
    }

    /** v3.78: all chart types with the theme switch and the Market Reversal chip (mr; Candles only, other chart types ignore it). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean white, boolean mr) {
        return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, type, sizePips, boxes, mp, mpBoxes, zoom, scroll, white, mr, null);
    }

    /** v3.81: all chart types with the theme, the MR chip and the E8 SIM order dots (ords; null = none). */
    static Bitmap render(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean white, boolean mr, List<ChartOrders.Dot> ords) {
        useTheme(white);
        if (ChartTypes.clamp(type) == ChartTypes.CANDLES) return render(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, boxes, mp, mpBoxes, zoom, scroll, white, mr, ords);
        return renderAlt(p, tf, livePrice, sc, wPx, hPx, dpW, dpH, ChartTypes.clamp(type), sizePips, boxes, zoom, scroll, ords);
    }

    /**
     * Renko (wicks), Range Bars or Point & Figure card: bricks / bars /
     * columns from the candles of the time frame (AltChartDraw), the gold
     * last-week / last-month band across the full plot on the H1 / H8 cards
     * (price band: no time box), the live dot, price and spread. No time
     * axis: no time grid, no time labels, no 30-minute boxes.
     */
    private static Bitmap renderAlt(ChartData.Pair p, int tf, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, int type, int sizePips, boolean boxes, int zoom, int scroll, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        float u = wPx / dpW; // pixels per dp at the current scale
        if (p == null || sizePips <= 0) return bmp;
        List<ChartData.Candle> cs = ChartData.candlesOf(p, tf);
        if (cs.isEmpty()) return bmp;
        double size = sizePips * (p.pip > 0 ? p.pip : 1.0); // brick / range / box size in price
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

        // Gold band of the H1 / H8 card: last week / last month high and low, across the plot width.
        boolean band = false;
        double bandH = 0, bandL = 0;
        if (boxes && tf == ChartData.TF_H1 && p.hasBox) {
            band = true;
            bandH = p.boxH;
            bandL = p.boxL;
        } else if (boxes && tf == ChartData.TF_H8 && p.hasH8Box) {
            band = true;
            bandH = p.h8BoxH;
            bandL = p.h8BoxL;
        }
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
        // v3.68: zoom shows fewer bricks / bars / columns (rightmost 1/z) so they get wider and taller.
        int zv = ChartView.visibleCount(vis, zoom, 6);
        if (zv < vis) {
            vis = zv;
            from = total - vis;
        }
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
        if (band) {
            if (bandH > hi) hi = bandH;
            if (bandL < lo) lo = bandL;
        }
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double[] pv = ChartView.priceWindow(hi, lo, zoom, scroll);
        hi = pv[0];
        lo = pv[1];
        final double loV = lo;
        final float kY = (float) (plotH / (hi - lo));

        Typeface medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        // ---- gold band: fill + dashed border across the plot (behind the bricks / bars / columns) ----
        float bandT = 0, bandB = 0;
        if (band) {
            float yT = yOf(bandH, loV, kY, plotB);
            float yB = yOf(bandL, loV, kY, plotB);
            if (yB - yT < 2f * u) {
                float mid = (yT + yB) * 0.5f;
                yT = mid - 1f * u;
                yB = mid + 1f * u;
            }
            bandT = clamp(yT, plotT, plotB);
            bandB = clamp(yB, plotT, plotB);
            RectF r = new RectF(plotL, bandT, plotR, bandB);
            Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
            bf.setStyle(Paint.Style.FILL);
            bf.setColor(C_BOX_FILL);
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bf);
            Paint bs = new Paint(Paint.ANTI_ALIAS_FLAG);
            bs.setStyle(Paint.Style.STROKE);
            bs.setStrokeWidth(Math.max(1f, 1.25f * u));
            bs.setColor(C_BOX_LINE);
            bs.setPathEffect(new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bs);
        }

        // ---- bricks / bars / columns ----
        if (objs != null) AltChartDraw.drawObjs(cv, objs, from, loV, kY, plotB, plotL, slot, sc, u);
        else AltChartDraw.drawCols(cv, cols, from, size, loV, kY, plotB, plotL, slot, sc, u);

        // ---- gold band high / low values on the right axis ----
        if (band) {
            Paint ax = new Paint(Paint.ANTI_ALIAS_FLAG);
            ax.setTypeface(medium);
            ax.setTextSize(7.6f * sc * u);
            ax.setColor(C_BOX_TEXT);
            float th = ax.getTextSize();
            String hs = "H " + ChartData.px(bandH, p.prec);
            String ls = "L " + ChartData.px(bandL, p.prec);
            if (ax.measureText(hs) > axisW - 2f * u) hs = ChartData.px(bandH, p.prec);
            if (ax.measureText(ls) > axisW - 2f * u) ls = ChartData.px(bandL, p.prec);
            float bH = bandT + th * 0.36f;
            float bL = bandB + th * 0.36f;
            if (bL - bH < th * 1.06f) {
                float mid = (bH + bL) * 0.5f;
                bH = mid - th * 0.53f;
                bL = mid + th * 0.53f;
            }
            bH = clamp(bH, plotT + th * 0.85f, plotB);
            bL = clamp(bL, plotT + th * 0.85f, plotB);
            cv.drawText(hs, plotR + 2.5f * u, bH, ax);
            cv.drawText(ls, plotR + 2.5f * u, bL, ax);
        }

        // ---- live last price: blue dot on the right edge (v3.28: dot only) ----
        float yP = clamp(yOf(lastPrice, loV, kY, plotB), plotT, plotB);
        drawLive(cv, plotR, u, sc, yP);
        drawOrderDots(cv, ords, plotR, loV, kY, plotB, plotT, u, sc, false); // v3.81: E8 SIM order dots (order / SL / TP)
        return bmp;
    }

    /** H1 last-week box card (see the class comment). */
    private static Bitmap renderH1(ChartData.Pair p, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        float u = wPx / dpW; // pixels per dp at the current scale
        if (p == null || p.h1.isEmpty() || p.weekStart <= 0) return bmp;

        long ws = p.weekStart;
        // Split the candles: last week (before weekStart) and this week. One slot per
        // candle plus a 2-slot gap between the two weeks.
        List<ChartData.Candle> lw = new ArrayList<ChartData.Candle>();
        List<ChartData.Candle> tw = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < p.h1.size(); i++) {
            ChartData.Candle c = p.h1.get(i);
            if (c.t >= ws - ChartData.WEEK_SEC && c.t < ws) lw.add(c);
            else if (c.t >= ws && c.t < ws + ChartData.WEEK_SEC) tw.add(c);
        }
        int nLW = lw.size(), nTW = tw.size();
        if (nLW == 0 && nTW == 0) return bmp;
        int off = nLW + ((nLW == 0 || nTW == 0) ? 0 : GAP_SLOTS); // first slot of this week
        int slots = off + nTW;
        // v3.68: zoom shows fewer candles (rightmost 1/z slots) so the candles get wider and taller.
        if (zoom > 0) {
            int drop = slots - ChartView.visibleCount(slots, zoom, 8);
            if (drop > 0) {
                if (drop < nLW) {
                    lw = new ArrayList<ChartData.Candle>(lw.subList(drop, nLW));
                } else {
                    int d2 = drop - nLW - ((nLW > 0 && nTW > 0) ? GAP_SLOTS : 0);
                    lw = new ArrayList<ChartData.Candle>();
                    if (d2 > 0 && nTW > 0) tw = new ArrayList<ChartData.Candle>(tw.subList(Math.min(d2, nTW), nTW));
                }
                nLW = lw.size();
                nTW = tw.size();
                if (nLW == 0 && nTW == 0) return bmp;
                off = nLW + ((nLW == 0 || nTW == 0) ? 0 : GAP_SLOTS);
                slots = off + nTW;
            }
        }

        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < nLW; i++) {
            if (lw.get(i).h > hi) hi = lw.get(i).h;
            if (lw.get(i).l < lo) lo = lw.get(i).l;
        }
        for (int i = 0; i < nTW; i++) {
            if (tw.get(i).h > hi) hi = tw.get(i).h;
            if (tw.get(i).l < lo) lo = tw.get(i).l;
        }
        boolean box = boxes && p.hasBox && nLW > 0;
        if (box) {
            if (p.boxH > hi) hi = p.boxH;
            if (p.boxL < lo) lo = p.boxL;
        }
        if (hi == -Double.MAX_VALUE) return bmp;
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        ChartData.Candle lastCandle = nTW > 0 ? tw.get(nTW - 1) : lw.get(nLW - 1);
        double lastPrice = liveOk ? livePrice : lastCandle.c;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double[] pv = ChartView.priceWindow(hi, lo, zoom, scroll);
        hi = pv[0];
        lo = pv[1];

        float mL = 3f * u, mR = 3f * u, axisW = 42f * sc * u;
        float mT = 8f * sc * u, mB = 22f * sc * u;
        float plotL = mL, plotR = wPx - mR - axisW, plotT = mT, plotB = hPx - mB;
        float plotW = plotR - plotL, plotH = plotB - plotT;
        if (plotW < 30f * u || plotH < 18f * u) return bmp;
        float slot = plotW / slots;
        final double loV = lo;
        final float kY = (float) (plotH / (hi - lo));

        Typeface medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        // ---- time grid: a dotted vertical line at each ET midnight candle ----
        Paint grid = new Paint(Paint.ANTI_ALIAS_FLAG);
        grid.setStyle(Paint.Style.STROKE);
        grid.setStrokeWidth(Math.max(1f, 0.72f * u));
        grid.setColor(C_GRID);
        grid.setPathEffect(new DashPathEffect(new float[]{1.0f * u, 1.4f * u}, 0f));
        for (int i = 0; i < nLW; i++) gridLine(cv, grid, plotL + (i + 0.5f) * slot, plotT, plotB, lw.get(i).t);
        for (int i = 0; i < nTW; i++) gridLine(cv, grid, plotL + (off + i + 0.5f) * slot, plotT, plotB, tw.get(i).t);
        grid.setPathEffect(null);

        // ---- gold box: last week's high and low, over last week's slots ----
        float boxT = 0, boxB = 0, boxR = plotL;
        if (box) {
            float yT = yOf(p.boxH, loV, kY, plotB);
            float yB = yOf(p.boxL, loV, kY, plotB);
            if (yB - yT < 2f * u) {
                float mid = (yT + yB) * 0.5f;
                yT = mid - 1f * u;
                yB = mid + 1f * u;
            }
            boxT = clamp(yT, plotT, plotB);
            boxB = clamp(yB, plotT, plotB);
            boxR = Math.min(plotR, plotL + nLW * slot);
            RectF r = new RectF(plotL, boxT, boxR, boxB);
            Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
            bf.setStyle(Paint.Style.FILL);
            bf.setColor(C_BOX_FILL);
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bf);
            Paint bs = new Paint(Paint.ANTI_ALIAS_FLAG);
            bs.setStyle(Paint.Style.STROKE);
            bs.setStrokeWidth(Math.max(1f, 1.25f * u));
            bs.setColor(C_BOX_LINE);
            bs.setPathEffect(new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bs);
            // Small "LAST WEEK" tag inside the top-left corner of the box (above it when the box is thin).
            Paint tg = new Paint(Paint.ANTI_ALIAS_FLAG);
            tg.setTypeface(bold);
            tg.setTextSize(6.6f * sc * u);
            tg.setColor(C_BOX_TEXT);
            String tag = "LAST WEEK";
            float twd = tg.measureText(tag);
            float th = tg.getTextSize();
            float tx = plotL + 3f * u;
            float ty = boxT + 2.2f * u + th;
            if (boxB - boxT < th + 5f * u && boxT - plotT > th + 3f * u) ty = boxT - 2.2f * u;
            if (ty > plotB) ty = boxB - 1.6f * u;
            Paint plate = new Paint(Paint.ANTI_ALIAS_FLAG);
            plate.setColor(C_PLATE);
            cv.drawRoundRect(new RectF(tx - 1.4f * u, ty - th * 0.95f, tx + twd + 1.4f * u, ty + th * 0.22f), 1.4f * u, 1.4f * u, plate);
            cv.drawText(tag, tx, ty, tg);
        }

        // ---- candles (one slot per candle; thinner when the 2 weeks hold more candles) ----
        float bodyW = Math.max(0.7f * u, slot * 0.66f);
        float wickW = Math.max(1f, 0.5f * u);
        float br = Math.min(1.0f * u, bodyW * 0.25f);
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(wickW);
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        for (int i = 0; i < nLW; i++) {
            drawCandle(cv, lw.get(i), plotL + (i + 0.5f) * slot, loV, kY, plotB, sc, u, bodyW, br, wick, body);
        }
        for (int i = 0; i < nTW; i++) {
            drawCandle(cv, tw.get(i), plotL + (off + i + 0.5f) * slot, loV, kY, plotB, sc, u, bodyW, br, wick, body);
        }

        // ---- last-week high / low values on the right, in gold ----
        if (box) {
            Paint ax = new Paint(Paint.ANTI_ALIAS_FLAG);
            ax.setTypeface(medium);
            ax.setTextSize(7.6f * sc * u);
            ax.setColor(C_BOX_TEXT);
            float th = ax.getTextSize();
            String hs = "H " + ChartData.px(p.boxH, p.prec);
            String ls = "L " + ChartData.px(p.boxL, p.prec);
            if (ax.measureText(hs) > axisW - 2f * u) hs = ChartData.px(p.boxH, p.prec);
            if (ax.measureText(ls) > axisW - 2f * u) ls = ChartData.px(p.boxL, p.prec);
            float bH = boxT + th * 0.36f;
            float bL = boxB + th * 0.36f;
            if (bL - bH < th * 1.06f) {
                float mid = (bH + bL) * 0.5f;
                bH = mid - th * 0.53f;
                bL = mid + th * 0.53f;
            }
            bH = clamp(bH, plotT + th * 0.85f, plotB);
            bL = clamp(bL, plotT + th * 0.85f, plotB);
            cv.drawText(hs, plotR + 2.5f * u, bH, ax);
            cv.drawText(ls, plotR + 2.5f * u, bL, ax);
        }

        // ---- Master Pattern contraction boxes (look B, v3.29): per-widget MP chip ----
        if (mp) {
            int n = nLW + nTW;
            List<ChartData.Candle> seq = new ArrayList<ChartData.Candle>(n);
            seq.addAll(lw);
            seq.addAll(tw);
            // v3.51: box-count chip: the first mpBoxes boxes, oldest first (1 = the oldest box only).
            List<MasterPattern.Box> mpb = MasterPattern.firstBoxes(MasterPattern.detect(seq), mpBoxes);
            if (!mpb.isEmpty()) {
                float[] mpC = new float[n], mpL = new float[n], mpR = new float[n];
                for (int i = 0; i < nLW; i++) {
                    mpC[i] = plotL + (i + 0.5f) * slot;
                    mpL[i] = mpC[i] - 0.5f * slot;
                    mpR[i] = mpC[i] + 0.5f * slot;
                }
                for (int i = 0; i < nTW; i++) {
                    mpC[nLW + i] = plotL + (off + i + 0.5f) * slot;
                    mpL[nLW + i] = mpC[nLW + i] - 0.5f * slot;
                    mpR[nLW + i] = mpC[nLW + i] + 0.5f * slot;
                }
                drawMasterPattern(cv, mpb, mpL, mpR, mpC, loV, kY, plotB, plotT, plotL, plotR, axisW, u, sc, p.prec, bold);
            }
        }

        // ---- Market Reversal indicator (v3.78, MR chip): trailing rectangle, SHIFT block, re-test marker ----
        if (mr) {
            int n = nLW + nTW;
            List<ChartData.Candle> mrSeq = new ArrayList<ChartData.Candle>(n);
            mrSeq.addAll(lw);
            mrSeq.addAll(tw);
            float[] mrC = new float[n], mrL = new float[n], mrR = new float[n];
            for (int i = 0; i < nLW; i++) {
                mrC[i] = plotL + (i + 0.5f) * slot;
                mrL[i] = mrC[i] - 0.5f * slot;
                mrR[i] = mrC[i] + 0.5f * slot;
            }
            for (int i = 0; i < nTW; i++) {
                mrC[nLW + i] = plotL + (off + i + 0.5f) * slot;
                mrL[nLW + i] = mrC[nLW + i] - 0.5f * slot;
                mrR[nLW + i] = mrC[nLW + i] + 0.5f * slot;
            }
            drawReversal(cv, MarketReversal.detect(mrSeq, 3600L, System.currentTimeMillis() / 1000L), mrSeq, mrL, mrR, mrC, loV, kY, plotB, plotT, u, sc, false);
        }

        // ---- live last price: blue dot on the right edge (v3.13: no dashed price line across the plot) ----
        float yP = clamp(yOf(lastPrice, loV, kY, plotB), plotT, plotB);
        drawLive(cv, plotR, u, sc, yP);
        drawOrderDots(cv, ords, plotR, loV, kY, plotB, plotT, u, sc, false); // v3.81: E8 SIM order dots (order / SL / TP)

        // ---- time labels under the plot (ET): left = first candle day, right = last
        //      candle day and time, interior = ET midnight candles on Wed, Fri and Mon ----
        Paint tl = new Paint(Paint.ANTI_ALIAS_FLAG);
        tl.setTypeface(medium);
        tl.setTextSize(7.4f * sc * u);
        tl.setColor(C_AXIS);
        float tb = plotB + 8.4f * sc * u + tl.getTextSize() * 0.35f;
        ChartData.Candle firstCandle = nLW > 0 ? lw.get(0) : tw.get(0);
        String left = ChartData.dayLabel(firstCandle.t);
        String right = ChartData.dayTimeLabel(lastCandle.t);
        cv.drawText(left, plotL, tb, tl);
        float rw = tl.measureText(right);
        float rx = plotR - rw;
        List<float[]> used = new ArrayList<float[]>();
        used.add(new float[]{plotL, plotL + tl.measureText(left)});
        float gap = 3.5f * u;
        for (int k = 0; k < slots; k++) {
            ChartData.Candle c;
            if (k < nLW) c = lw.get(k);
            else if (k >= off && k < off + nTW) c = tw.get(k - off);
            else continue;
            int[] et = ChartData.etParts(c.t);
            if (et[3] != 0 || et[4] != 0) continue; // ET midnight candle only
            int wd = et[5]; // 0=Sun .. 6=Sat
            if (wd != 3 && wd != 5 && wd != 1) continue; // Wed, Fri, Mon
            String lab = ChartData.dayLabel(c.t);
            float lwd = tl.measureText(lab);
            float cx = plotL + (k + 0.5f) * slot;
            float x0 = cx - lwd * 0.5f, x1 = cx + lwd * 0.5f;
            if (x0 < plotL + 4f * u || x1 > rx - gap) continue;
            boolean clash = false;
            for (int q = 0; q < used.size(); q++) {
                float[] rg = used.get(q);
                if (!(x1 + gap < rg[0] || x0 - gap > rg[1])) {
                    clash = true;
                    break;
                }
            }
            if (clash) continue;
            used.add(new float[]{x0, x1});
            cv.drawText(lab, x0, tb, tl);
        }
        cv.drawText(right, rx, tb, tl);
        return bmp;
    }

    /** Dotted vertical grid line at an ET midnight candle. */
    /**
     * Live last price marker of the full cards (v3.28): a blue dot on the right
     * edge of the plot. Dot only: no price text, no spread text and no plate
     * (the white plate with the price and the spread hid the candles; removed
     * in v3.28). There is no dashed price line across the plot (removed v3.13).
     */
    static void drawLive(Canvas cv, float plotR, float u, float sc, float yP) {
        Paint dp = new Paint(Paint.ANTI_ALIAS_FLAG);
        dp.setStyle(Paint.Style.FILL);
        dp.setColor(C_LAST);
        float dotR = Math.max(2.2f * u, 2.4f * sc * u);
        cv.drawCircle(plotR, yP, dotR, dp);
    }

    /**
     * E8 SIM order dots on the right edge (v3.81): blue = order / fill, red =
     * stop loss, green = take profit. Dots only (no lines across the plot), at
     * their price on the price scale of the card. A dot outside the visible
     * price range is skipped (it does not squeeze the candles). Dots that would
     * overlap are pushed apart a little, in price order, so each dot stays
     * visible; each dot gets a thin background ring.
     */
    private static void drawOrderDots(Canvas cv, List<ChartOrders.Dot> dots, float x, double loV, float kY, float plotB, float plotT, float u, float sc, boolean mini) {
        if (dots == null || dots.isEmpty()) return;
        float r = mini ? Math.max(1.5f * u, 2.0f) : Math.max(2.0f * u, 2.2f * sc * u);
        int n = dots.size();
        float[] ys = new float[n];
        int[] cols = new int[n];
        int m = 0;
        for (int i = 0; i < n; i++) {
            ChartOrders.Dot d = dots.get(i);
            if (d == null || !(d.price > 0)) continue;
            float y = yOf(d.price, loV, kY, plotB);
            if (y < plotT || y > plotB) continue; // outside the visible price range
            int c = d.kind == 's' ? C_ORD_SL : (d.kind == 't' ? C_ORD_TP : C_ORD);
            // Insert by y (top first): the dots stay in price order when pushed apart.
            int j = m;
            while (j > 0 && ys[j - 1] > y) {
                ys[j] = ys[j - 1];
                cols[j] = cols[j - 1];
                j--;
            }
            ys[j] = y;
            cols[j] = c;
            m++;
        }
        if (m == 0) return;
        float gap = 2f * r + 0.5f * u;
        for (int i = 1; i < m; i++) {
            if (ys[i] < ys[i - 1] + gap) ys[i] = ys[i - 1] + gap;
        }
        float bot = plotB - r;
        if (ys[m - 1] > bot) {
            ys[m - 1] = bot;
            for (int i = m - 2; i >= 0; i--) {
                if (ys[i] > ys[i + 1] - gap) ys[i] = ys[i + 1] - gap;
            }
        }
        float top = plotT + r;
        if (ys[0] < top) {
            ys[0] = top;
            for (int i = 1; i < m; i++) {
                if (ys[i] < ys[i - 1] + gap) ys[i] = ys[i - 1] + gap;
            }
        }
        Paint ring = new Paint(Paint.ANTI_ALIAS_FLAG);
        ring.setStyle(Paint.Style.STROKE);
        ring.setStrokeWidth(Math.max(1f, 0.9f * u));
        ring.setColor(C_BG);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        for (int i = 0; i < m; i++) {
            float y = clamp(ys[i], plotT, plotB);
            fill.setColor(cols[i]);
            cv.drawCircle(x, y, r + ring.getStrokeWidth() * 0.5f, ring);
            cv.drawCircle(x, y, r, fill);
        }
    }

    private static void gridLine(Canvas cv, Paint grid, float x, float top, float bottom, long t) {
        int[] et = ChartData.etParts(t);
        if (et[3] == 0 && et[4] == 0) cv.drawLine(x, top, x, bottom, grid);
    }

    /** One H1 candle at center x (up = blue, down = red). */
    static void drawCandle(Canvas cv, ChartData.Candle c, float cx, double loV, float kY, float plotB,
                                   float sc, float u, float bodyW, float br, Paint wick, Paint body) {
        int col = c.c >= c.o ? C_UP : C_DOWN;
        float yH = yOf(c.h, loV, kY, plotB), yL = yOf(c.l, loV, kY, plotB);
        float yO = yOf(c.o, loV, kY, plotB), yC = yOf(c.c, loV, kY, plotB);
        float top = Math.min(yO, yC), bot = Math.max(yO, yC);
        if (bot - top < 1.2f * sc * u) {
            float mid = (top + bot) * 0.5f;
            top = mid - 0.6f * sc * u;
            bot = mid + 0.6f * sc * u;
        }
        if (yL - yH < 1f * sc * u) {
            float mid = (yL + yH) * 0.5f;
            yH = mid - 0.5f * sc * u;
            yL = mid + 0.5f * sc * u;
        }
        wick.setColor(col);
        cv.drawLine(cx, yH, cx, yL, wick);
        body.setColor(col);
        cv.drawRoundRect(new RectF(cx - bodyW * 0.5f, top, cx + bodyW * 0.5f, bot), br, br, body);
    }

    /**
     * Number of newest candle slots a mini card shows (v3.50): the plot width
     * in dp divided by MINI_CANDLE_DP, kept between MINI_CANDLE_MIN and
     * MINI_CANDLE_MAX. One 1x1 card (~66 dp plot) shows 25 candles, a 2x2 card
     * (~149 dp) shows 48. Pure helper (checked on a desktop JVM).
     */
    static int miniCandleSlots(float plotWDp) {
        if (!(plotWDp > 0f)) return MINI_CANDLE_MIN;
        int n = (int) Math.floor(plotWDp / MINI_CANDLE_DP);
        return n < MINI_CANDLE_MIN ? MINI_CANDLE_MIN : (n > MINI_CANDLE_MAX ? MINI_CANDLE_MAX : n);
    }

    /** First visible slot of the newest `want` slots out of `slots` (0 when all slots fit; v3.50). */
    static int miniFirstSlot(int slots, int want) {
        int k = slots - want;
        return k < 0 ? 0 : k;
    }

    /** Candle at slot k of the compressed two-period layout (a, gap, b); null on a gap slot. */
    private static ChartData.Candle miniSlotCandle(int k, List<ChartData.Candle> a, int nA, List<ChartData.Candle> b, int nB, int off) {
        if (k < nA) return a.get(k);
        if (k >= off && k < off + nB) return b.get(k - off);
        return null;
    }

    /**
     * One mini-card candle (v3.50): wick + body in the full-card colours (blue
     * up, red down). Floats only: no RectF, Path or other object per candle.
     * The body and the wick get a 1 px minimum so a flat bar is still visible.
     */
    private static void drawMiniCandle(Canvas cv, ChartData.Candle c, float cx, double loV, float kY, float plotB, float plotT,
                                       float bodyW, Paint wick, Paint body) {
        int col = c.c >= c.o ? C_UP : C_DOWN;
        float yH = clamp(yOf(c.h, loV, kY, plotB), plotT, plotB);
        float yL = clamp(yOf(c.l, loV, kY, plotB), plotT, plotB);
        float yO = clamp(yOf(c.o, loV, kY, plotB), plotT, plotB);
        float yC = clamp(yOf(c.c, loV, kY, plotB), plotT, plotB);
        float top = Math.min(yO, yC), bot = Math.max(yO, yC);
        if (bot - top < 1f) {
            float mid = (top + bot) * 0.5f;
            top = mid - 0.5f;
            bot = mid + 0.5f;
        }
        if (yL - yH < 1f) {
            yH -= 0.5f;
            yL += 0.5f;
        }
        wick.setColor(col);
        cv.drawLine(cx, yH, cx, yL, wick);
        body.setColor(col);
        cv.drawRect(cx - bodyW * 0.5f, top, cx + bodyW * 0.5f, bot, body);
    }

    /** Wick paint of the mini candles (v3.50): one paint per render, reused for every candle. */
    private static Paint miniWickPaint(float u) {
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(Math.max(1f, 0.5f * u));
        return wick;
    }

    /** Body paint of the mini candles (v3.50): one paint per render, reused for every candle. */
    private static Paint miniBodyPaint() {
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        return body;
    }

    /**
     * Small chart for the mini card of one time frame (v3.50 candles): no
     * axis or labels; the newest candles that fit at a readable slot width
     * (miniCandleSlots), each a wick + body. dpW sets px per dp.
     */
    static Bitmap renderMini(ChartData.Pair p, int tf, double livePrice, int wPx, int hPx, float dpW) {
        return renderMini(p, tf, livePrice, wPx, hPx, dpW, true);
    }

    /** Mini chart with the global range-box switch (v3.29): false hides the light gold band. */
    static Bitmap renderMini(ChartData.Pair p, int tf, double livePrice, int wPx, int hPx, float dpW, boolean boxes) {
        return renderMini(p, tf, livePrice, wPx, hPx, dpW, boxes, false, MasterPattern.MAX_BOXES);
    }

    /**
     * Mini chart with the global range-box switch (v3.29) and the global
     * Master Pattern switch (v3.49): mp = true draws the Master Pattern on the
     * mini card (look M3: grey contraction box + orange dot on the right edge
     * at the sensitive level, no line across the chart).
     */
    static Bitmap renderMini(ChartData.Pair p, int tf, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp) {
        return renderMini(p, tf, livePrice, wPx, hPx, dpW, boxes, mp, MasterPattern.MAX_BOXES);
    }

    /**
     * Mini chart with the global Master Pattern switch and the box count
     * (v3.51): mpBoxes = Master Pattern boxes drawn, 1..6, the oldest boxes
     * first; only the boxes that touch the visible candle window count.
     */
    static Bitmap renderMini(ChartData.Pair p, int tf, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes) {
        return renderMini(p, tf, livePrice, wPx, hPx, dpW, boxes, mp, mpBoxes, false);
    }

    /** v3.69: mini chart with the theme switch (white = white theme, false = dark violet theme). */
    static Bitmap renderMini(ChartData.Pair p, int tf, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes, boolean white) {
        return renderMini(p, tf, livePrice, wPx, hPx, dpW, boxes, mp, mpBoxes, white, false);
    }

    /** v3.78: mini card with the theme switch and the Market Reversal chip (mr). */
    static Bitmap renderMini(ChartData.Pair p, int tf, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes, boolean white, boolean mr) {
        return renderMini(p, tf, livePrice, wPx, hPx, dpW, boxes, mp, mpBoxes, white, mr, null);
    }

    /** v3.81: mini card with the theme, the MR chip and the E8 SIM order dots (ords; null = none). */
    static Bitmap renderMini(ChartData.Pair p, int tf, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes, boolean white, boolean mr, List<ChartOrders.Dot> ords) {
        useTheme(white);
        if (tf == ChartData.TF_H8) return renderMiniH8(p, livePrice, wPx, hPx, dpW, boxes, mp, mpBoxes, mr, ords);
        if (tf == ChartData.TF_M15) return renderMiniM15(p, livePrice, wPx, hPx, dpW, boxes, mp, mpBoxes, mr, ords);
        if (tf == ChartData.TF_M1) return renderMiniM1(p, livePrice, wPx, hPx, dpW, boxes, mp, mpBoxes, mr, ords);
        return renderMiniH1(p, livePrice, wPx, hPx, dpW, boxes, mp, mpBoxes, mr, ords);
    }

    /**
     * Mini card of the H1 card (v3.50 candles): the newest H1 candles of last
     * week and this week (compressed x axis with the same 2-slot gap) as
     * candlesticks, blue up and red down, over a light gold band for last
     * week, with a dot at the live last price. Optimized for the small card:
     * only the newest miniCandleSlots(plot) slots are drawn (target slot at
     * least MINI_CANDLE_DP dp wide; 12 to 48 candles), the price range uses
     * only the visible candles, and the candles use two reused paints and
     * float rects (no Path, no RectF per candle).
     */
    private static Bitmap renderMiniH1(ChartData.Pair p, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        if (p == null || p.h1.isEmpty() || p.weekStart <= 0) return bmp;
        long ws = p.weekStart;
        List<ChartData.Candle> lw = new ArrayList<ChartData.Candle>();
        List<ChartData.Candle> tw = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < p.h1.size(); i++) {
            ChartData.Candle c = p.h1.get(i);
            if (c.t >= ws - ChartData.WEEK_SEC && c.t < ws) lw.add(c);
            else if (c.t >= ws && c.t < ws + ChartData.WEEK_SEC) tw.add(c);
        }
        int nLW = lw.size(), nTW = tw.size();
        if (nLW == 0 && nTW == 0) return bmp;
        int off = nLW + ((nLW == 0 || nTW == 0) ? 0 : GAP_SLOTS);
        int slots = off + nTW;

        float u = wPx / dpW; // pixels per dp
        float pad = 1.2f * u;
        float top = pad, bot = hPx - pad;
        float plotW = wPx - 2f * pad;
        if (plotW < 8f * u || bot - top < 6f * u) return bmp;

        // v3.50: newest candle slots only, so each candle stays wide enough to read.
        int k0 = miniFirstSlot(slots, miniCandleSlots(plotW / u));
        int shown = slots - k0;
        float slot = plotW / shown;

        // Range of the visible candles only; last week's box joins it when its band is visible.
        boolean band = boxes && p.hasBox && nLW > 0 && nLW > k0;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        if (band) {
            if (p.boxH > hi) hi = p.boxH;
            if (p.boxL < lo) lo = p.boxL;
        }
        for (int k = k0; k < slots; k++) {
            ChartData.Candle c = miniSlotCandle(k, lw, nLW, tw, nTW, off);
            if (c == null) continue;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (hi == -Double.MAX_VALUE) return bmp;
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        ChartData.Candle lastCandle = nTW > 0 ? tw.get(nTW - 1) : lw.get(nLW - 1);
        double lastPrice = liveOk ? livePrice : lastCandle.c;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        hi += span * 0.08;
        lo -= span * 0.08;
        final double loV = lo;
        final float kY = (float) ((bot - top) / (hi - lo));

        // Light gold band over the visible part of last week (hidden when the global BOX switch is off).
        if (band) {
            Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
            bf.setStyle(Paint.Style.FILL);
            bf.setColor(C_BOX_FILL);
            cv.drawRect(pad, top, pad + Math.min(shown, nLW - k0) * slot, bot, bf);
        }

        // Candles of the visible slots (v3.50): wick + body, two reused paints, floats only.
        Paint wick = miniWickPaint(u);
        Paint body = miniBodyPaint();
        float bodyW = Math.max(1.4f, slot * 0.62f);
        float lastX = pad, lastY = bot;
        for (int k = k0; k < slots; k++) {
            ChartData.Candle c = miniSlotCandle(k, lw, nLW, tw, nTW, off);
            if (c == null) continue;
            float x = pad + (k - k0 + 0.5f) * slot;
            drawMiniCandle(cv, c, x, loV, kY, bot, top, bodyW, wick, body);
            lastX = x;
            lastY = yOf(c.c, loV, kY, bot);
        }

        // Master Pattern on the mini card (v3.49, look M3): above the candles, below the live dot.
        if (mp) drawMiniMasterPattern(cv, lw, tw, nLW, nTW, off, pad, slot, loV, kY, bot, top, plotW, u, k0, mpBoxes);
        // Market Reversal indicator (v3.78, MR chip): above the candles, below the live dot.
        if (mr) drawMiniReversal(cv, lw, tw, nLW, nTW, off, pad, slot, loV, kY, bot, top, plotW, u, k0, 3600L);

        // Dot at the live last price (v3.13): on the right edge when the price is
        // fresh, else on the last close. No link line.
        float yP = clamp(yOf(lastPrice, loV, kY, bot), top, bot);
        Paint dp = new Paint(Paint.ANTI_ALIAS_FLAG);
        dp.setStyle(Paint.Style.FILL);
        dp.setColor(C_LAST);
        float dotR = Math.max(1.6f * u, 2.2f);
        cv.drawCircle(liveOk ? pad + plotW : lastX, liveOk ? yP : lastY, dotR, dp);
        drawOrderDots(cv, ords, pad + plotW, loV, kY, bot, top, u, 1f, true); // v3.81: E8 SIM order dots (order / SL / TP)
        return bmp;
    }


    /**
     * True for the H8 card grid line: the candle that starts Monday 08:00 UTC
     * (03:00 ET on Monday). Epoch 0 is a Thursday, so Monday 08:00 UTC is at
     * t % 604800 == 4 * 86400 + 28800 = 374400.
     */
    static boolean isWeekLine(long t) {
        long w = ((t % ChartData.WEEK_SEC) + ChartData.WEEK_SEC) % ChartData.WEEK_SEC;
        return w == 374400L;
    }

    /**
     * H8 last-month box card: 8-hour candles of last month, a 2-slot gap, then
     * this month's candles (one slot per candle). The gold box covers last
     * month's candles (top = last month high, bottom = last month low) with
     * the LAST MONTH tag and the H and L values on the right axis.
     */
    private static Bitmap renderH8(ChartData.Pair p, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        float u = wPx / dpW; // pixels per dp at the current scale
        if (p == null || p.h8.isEmpty() || p.monthStart <= 0) return bmp;

        long ms = p.monthStart;
        long nextMs = ChartData.nextMonthStart(ms);
        List<ChartData.Candle> lm = new ArrayList<ChartData.Candle>();
        List<ChartData.Candle> tm = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < p.h8.size(); i++) {
            ChartData.Candle c = p.h8.get(i);
            if (c.t >= p.monthFrom && c.t < ms) lm.add(c);
            else if (c.t >= ms && c.t < nextMs) tm.add(c);
        }
        int nLM = lm.size(), nTM = tm.size();
        if (nLM == 0 && nTM == 0) return bmp;
        int off = nLM + ((nLM == 0 || nTM == 0) ? 0 : GAP_SLOTS);
        int slots = off + nTM;
        // v3.68: zoom shows fewer candles (rightmost 1/z slots) so the candles get wider and taller.
        if (zoom > 0) {
            int drop = slots - ChartView.visibleCount(slots, zoom, 8);
            if (drop > 0) {
                if (drop < nLM) {
                    lm = new ArrayList<ChartData.Candle>(lm.subList(drop, nLM));
                } else {
                    int d2 = drop - nLM - ((nLM > 0 && nTM > 0) ? GAP_SLOTS : 0);
                    lm = new ArrayList<ChartData.Candle>();
                    if (d2 > 0 && nTM > 0) tm = new ArrayList<ChartData.Candle>(tm.subList(Math.min(d2, nTM), nTM));
                }
                nLM = lm.size();
                nTM = tm.size();
                if (nLM == 0 && nTM == 0) return bmp;
                off = nLM + ((nLM == 0 || nTM == 0) ? 0 : GAP_SLOTS);
                slots = off + nTM;
            }
        }

        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < nLM; i++) {
            if (lm.get(i).h > hi) hi = lm.get(i).h;
            if (lm.get(i).l < lo) lo = lm.get(i).l;
        }
        for (int i = 0; i < nTM; i++) {
            if (tm.get(i).h > hi) hi = tm.get(i).h;
            if (tm.get(i).l < lo) lo = tm.get(i).l;
        }
        boolean box = boxes && p.hasH8Box && nLM > 0;
        if (box) {
            if (p.h8BoxH > hi) hi = p.h8BoxH;
            if (p.h8BoxL < lo) lo = p.h8BoxL;
        }
        if (hi == -Double.MAX_VALUE) return bmp;
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        ChartData.Candle lastCandle = nTM > 0 ? tm.get(nTM - 1) : lm.get(nLM - 1);
        double lastPrice = liveOk ? livePrice : lastCandle.c;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double[] pv = ChartView.priceWindow(hi, lo, zoom, scroll);
        hi = pv[0];
        lo = pv[1];

        float mL = 3f * u, mR = 3f * u, axisW = 42f * sc * u;
        float mT = 8f * sc * u, mB = 22f * sc * u;
        float plotL = mL, plotR = wPx - mR - axisW, plotT = mT, plotB = hPx - mB;
        float plotW = plotR - plotL, plotH = plotB - plotT;
        if (plotW < 30f * u || plotH < 18f * u) return bmp;
        float slot = plotW / slots;
        final double loV = lo;
        final float kY = (float) (plotH / (hi - lo));

        Typeface medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        // ---- time grid: a dotted vertical line at each UTC Monday 08:00 candle ----
        Paint grid = new Paint(Paint.ANTI_ALIAS_FLAG);
        grid.setStyle(Paint.Style.STROKE);
        grid.setStrokeWidth(Math.max(1f, 0.72f * u));
        grid.setColor(C_GRID);
        grid.setPathEffect(new DashPathEffect(new float[]{1.0f * u, 1.4f * u}, 0f));
        for (int i = 0; i < nLM; i++) {
            if (isWeekLine(lm.get(i).t)) cv.drawLine(plotL + (i + 0.5f) * slot, plotT, plotL + (i + 0.5f) * slot, plotB, grid);
        }
        for (int i = 0; i < nTM; i++) {
            if (isWeekLine(tm.get(i).t)) cv.drawLine(plotL + (off + i + 0.5f) * slot, plotT, plotL + (off + i + 0.5f) * slot, plotB, grid);
        }
        grid.setPathEffect(null);

        // ---- gold box: last month's high and low, over last month's slots ----
        float boxT = 0, boxB = 0, boxR = plotL;
        if (box) {
            float yT = yOf(p.h8BoxH, loV, kY, plotB);
            float yB = yOf(p.h8BoxL, loV, kY, plotB);
            if (yB - yT < 2f * u) {
                float mid = (yT + yB) * 0.5f;
                yT = mid - 1f * u;
                yB = mid + 1f * u;
            }
            boxT = clamp(yT, plotT, plotB);
            boxB = clamp(yB, plotT, plotB);
            boxR = Math.min(plotR, plotL + nLM * slot);
            RectF r = new RectF(plotL, boxT, boxR, boxB);
            Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
            bf.setStyle(Paint.Style.FILL);
            bf.setColor(C_BOX_FILL);
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bf);
            Paint bs = new Paint(Paint.ANTI_ALIAS_FLAG);
            bs.setStyle(Paint.Style.STROKE);
            bs.setStrokeWidth(Math.max(1f, 1.25f * u));
            bs.setColor(C_BOX_LINE);
            bs.setPathEffect(new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bs);
            // Small "LAST MONTH" tag inside the top-left corner of the box (above it when the box is thin).
            Paint tg = new Paint(Paint.ANTI_ALIAS_FLAG);
            tg.setTypeface(bold);
            tg.setTextSize(6.6f * sc * u);
            tg.setColor(C_BOX_TEXT);
            String tag = "LAST MONTH";
            float twd = tg.measureText(tag);
            float th = tg.getTextSize();
            float tx = plotL + 3f * u;
            float ty = boxT + 2.2f * u + th;
            if (boxB - boxT < th + 5f * u && boxT - plotT > th + 3f * u) ty = boxT - 2.2f * u;
            if (ty > plotB) ty = boxB - 1.6f * u;
            Paint plate = new Paint(Paint.ANTI_ALIAS_FLAG);
            plate.setColor(C_PLATE);
            cv.drawRoundRect(new RectF(tx - 1.4f * u, ty - th * 0.95f, tx + twd + 1.4f * u, ty + th * 0.22f), 1.4f * u, 1.4f * u, plate);
            cv.drawText(tag, tx, ty, tg);
        }

        // ---- candles (one slot per candle, 8-hour buckets) ----
        float bodyW = Math.max(0.7f * u, slot * 0.66f);
        float wickW = Math.max(1f, 0.5f * u);
        float br = Math.min(1.0f * u, bodyW * 0.25f);
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(wickW);
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        for (int i = 0; i < nLM; i++) {
            drawCandle(cv, lm.get(i), plotL + (i + 0.5f) * slot, loV, kY, plotB, sc, u, bodyW, br, wick, body);
        }
        for (int i = 0; i < nTM; i++) {
            drawCandle(cv, tm.get(i), plotL + (off + i + 0.5f) * slot, loV, kY, plotB, sc, u, bodyW, br, wick, body);
        }

        // ---- last-month high / low values on the right, in gold ----
        if (box) {
            Paint ax = new Paint(Paint.ANTI_ALIAS_FLAG);
            ax.setTypeface(medium);
            ax.setTextSize(7.6f * sc * u);
            ax.setColor(C_BOX_TEXT);
            float th = ax.getTextSize();
            String hs = "H " + ChartData.px(p.h8BoxH, p.prec);
            String ls = "L " + ChartData.px(p.h8BoxL, p.prec);
            if (ax.measureText(hs) > axisW - 2f * u) hs = ChartData.px(p.h8BoxH, p.prec);
            if (ax.measureText(ls) > axisW - 2f * u) ls = ChartData.px(p.h8BoxL, p.prec);
            float bH = boxT + th * 0.36f;
            float bL = boxB + th * 0.36f;
            if (bL - bH < th * 1.06f) {
                float mid = (bH + bL) * 0.5f;
                bH = mid - th * 0.53f;
                bL = mid + th * 0.53f;
            }
            bH = clamp(bH, plotT + th * 0.85f, plotB);
            bL = clamp(bL, plotT + th * 0.85f, plotB);
            cv.drawText(hs, plotR + 2.5f * u, bH, ax);
            cv.drawText(ls, plotR + 2.5f * u, bL, ax);
        }

        // ---- Master Pattern contraction boxes (look B, v3.29): per-widget MP chip ----
        if (mp) {
            int n = nLM + nTM;
            List<ChartData.Candle> seq = new ArrayList<ChartData.Candle>(n);
            seq.addAll(lm);
            seq.addAll(tm);
            // v3.51: box-count chip: the first mpBoxes boxes, oldest first (1 = the oldest box only).
            List<MasterPattern.Box> mpb = MasterPattern.firstBoxes(MasterPattern.detect(seq), mpBoxes);
            if (!mpb.isEmpty()) {
                float[] mpC = new float[n], mpL = new float[n], mpR = new float[n];
                for (int i = 0; i < nLM; i++) {
                    mpC[i] = plotL + (i + 0.5f) * slot;
                    mpL[i] = mpC[i] - 0.5f * slot;
                    mpR[i] = mpC[i] + 0.5f * slot;
                }
                for (int i = 0; i < nTM; i++) {
                    mpC[nLM + i] = plotL + (off + i + 0.5f) * slot;
                    mpL[nLM + i] = mpC[nLM + i] - 0.5f * slot;
                    mpR[nLM + i] = mpC[nLM + i] + 0.5f * slot;
                }
                drawMasterPattern(cv, mpb, mpL, mpR, mpC, loV, kY, plotB, plotT, plotL, plotR, axisW, u, sc, p.prec, bold);
            }
        }

        // ---- Market Reversal indicator (v3.78, MR chip): trailing rectangle, SHIFT block, re-test marker ----
        if (mr) {
            int n = nLM + nTM;
            List<ChartData.Candle> mrSeq = new ArrayList<ChartData.Candle>(n);
            mrSeq.addAll(lm);
            mrSeq.addAll(tm);
            float[] mrC = new float[n], mrL = new float[n], mrR = new float[n];
            for (int i = 0; i < nLM; i++) {
                mrC[i] = plotL + (i + 0.5f) * slot;
                mrL[i] = mrC[i] - 0.5f * slot;
                mrR[i] = mrC[i] + 0.5f * slot;
            }
            for (int i = 0; i < nTM; i++) {
                mrC[nLM + i] = plotL + (off + i + 0.5f) * slot;
                mrL[nLM + i] = mrC[nLM + i] - 0.5f * slot;
                mrR[nLM + i] = mrC[nLM + i] + 0.5f * slot;
            }
            drawReversal(cv, MarketReversal.detect(mrSeq, 28800L, System.currentTimeMillis() / 1000L), mrSeq, mrL, mrR, mrC, loV, kY, plotB, plotT, u, sc, false);
        }

        // ---- live last price: blue dot on the right edge (v3.13: no dashed price line across the plot) ----
        float yP = clamp(yOf(lastPrice, loV, kY, plotB), plotT, plotB);
        drawLive(cv, plotR, u, sc, yP);
        drawOrderDots(cv, ords, plotR, loV, kY, plotB, plotT, u, sc, false); // v3.81: E8 SIM order dots (order / SL / TP)

        // ---- time labels under the plot (ET): left = first candle day, right =
        //      last candle day and time, interior = UTC Monday 08:00 candles ----
        Paint tl = new Paint(Paint.ANTI_ALIAS_FLAG);
        tl.setTypeface(medium);
        tl.setTextSize(7.4f * sc * u);
        tl.setColor(C_AXIS);
        float tb = plotB + 8.4f * sc * u + tl.getTextSize() * 0.35f;
        ChartData.Candle firstCandle = nLM > 0 ? lm.get(0) : tm.get(0);
        String left = ChartData.dayLabel(firstCandle.t);
        String right = ChartData.dayTimeLabel(lastCandle.t);
        cv.drawText(left, plotL, tb, tl);
        float rw = tl.measureText(right);
        float rx = plotR - rw;
        List<float[]> used = new ArrayList<float[]>();
        used.add(new float[]{plotL, plotL + tl.measureText(left)});
        float gap = 3.5f * u;
        for (int k = 0; k < slots; k++) {
            ChartData.Candle c;
            if (k < nLM) c = lm.get(k);
            else if (k >= off && k < off + nTM) c = tm.get(k - off);
            else continue;
            if (!isWeekLine(c.t)) continue;
            String lab = ChartData.dayLabel(c.t);
            float lwd = tl.measureText(lab);
            float cx = plotL + (k + 0.5f) * slot;
            float x0 = cx - lwd * 0.5f, x1 = cx + lwd * 0.5f;
            if (x0 < plotL + 4f * u || x1 > rx - gap) continue;
            boolean clash = false;
            for (int q = 0; q < used.size(); q++) {
                float[] rg = used.get(q);
                if (!(x1 + gap < rg[0] || x0 - gap > rg[1])) {
                    clash = true;
                    break;
                }
            }
            if (clash) continue;
            used.add(new float[]{x0, x1});
            cv.drawText(lab, x0, tb, tl);
        }
        cv.drawText(right, rx, tb, tl);
        return bmp;
    }

    /**
     * Mini card of the H8 card (v3.50 candles): the newest 8-hour candles of
     * last month and this month (same 2-slot gap) as candlesticks, blue up
     * and red down, over a light gold band for last month, with a dot at the
     * live last price. Same optimization as the H1 mini card: newest
     * miniCandleSlots(plot) slots only, visible range only, reused paints,
     * floats only.
     */
    private static Bitmap renderMiniH8(ChartData.Pair p, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        if (p == null || p.h8.isEmpty() || p.monthStart <= 0) return bmp;
        long ms = p.monthStart;
        long nextMs = ChartData.nextMonthStart(ms);
        List<ChartData.Candle> lm = new ArrayList<ChartData.Candle>();
        List<ChartData.Candle> tm = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < p.h8.size(); i++) {
            ChartData.Candle c = p.h8.get(i);
            if (c.t >= p.monthFrom && c.t < ms) lm.add(c);
            else if (c.t >= ms && c.t < nextMs) tm.add(c);
        }
        int nLM = lm.size(), nTM = tm.size();
        if (nLM == 0 && nTM == 0) return bmp;
        int off = nLM + ((nLM == 0 || nTM == 0) ? 0 : GAP_SLOTS);
        int slots = off + nTM;

        float u = wPx / dpW; // pixels per dp
        float pad = 1.2f * u;
        float top = pad, bot = hPx - pad;
        float plotW = wPx - 2f * pad;
        if (plotW < 8f * u || bot - top < 6f * u) return bmp;

        // v3.50: newest candle slots only, so each candle stays wide enough to read.
        int k0 = miniFirstSlot(slots, miniCandleSlots(plotW / u));
        int shown = slots - k0;
        float slot = plotW / shown;

        // Range of the visible candles only; last month's box joins it when its band is visible.
        boolean band = boxes && p.hasH8Box && nLM > 0 && nLM > k0;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        if (band) {
            if (p.h8BoxH > hi) hi = p.h8BoxH;
            if (p.h8BoxL < lo) lo = p.h8BoxL;
        }
        for (int k = k0; k < slots; k++) {
            ChartData.Candle c = miniSlotCandle(k, lm, nLM, tm, nTM, off);
            if (c == null) continue;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (hi == -Double.MAX_VALUE) return bmp;
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        ChartData.Candle lastCandle = nTM > 0 ? tm.get(nTM - 1) : lm.get(nLM - 1);
        double lastPrice = liveOk ? livePrice : lastCandle.c;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        hi += span * 0.08;
        lo -= span * 0.08;
        final double loV = lo;
        final float kY = (float) ((bot - top) / (hi - lo));

        // Light gold band over the visible part of last month (hidden when the global BOX switch is off).
        if (band) {
            Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
            bf.setStyle(Paint.Style.FILL);
            bf.setColor(C_BOX_FILL);
            cv.drawRect(pad, top, pad + Math.min(shown, nLM - k0) * slot, bot, bf);
        }

        // Candles of the visible slots (v3.50): wick + body, two reused paints, floats only.
        Paint wick = miniWickPaint(u);
        Paint body = miniBodyPaint();
        float bodyW = Math.max(1.4f, slot * 0.62f);
        float lastX = pad, lastY = bot;
        for (int k = k0; k < slots; k++) {
            ChartData.Candle c = miniSlotCandle(k, lm, nLM, tm, nTM, off);
            if (c == null) continue;
            float x = pad + (k - k0 + 0.5f) * slot;
            drawMiniCandle(cv, c, x, loV, kY, bot, top, bodyW, wick, body);
            lastX = x;
            lastY = yOf(c.c, loV, kY, bot);
        }

        // Master Pattern on the mini card (v3.49, look M3): above the candles, below the live dot.
        if (mp) drawMiniMasterPattern(cv, lm, tm, nLM, nTM, off, pad, slot, loV, kY, bot, top, plotW, u, k0, mpBoxes);
        // Market Reversal indicator (v3.78, MR chip): above the candles, below the live dot.
        if (mr) drawMiniReversal(cv, lm, tm, nLM, nTM, off, pad, slot, loV, kY, bot, top, plotW, u, k0, 28800L);

        // Dot at the live last price (v3.13): on the right edge when the price is
        // fresh, else on the last close. No link line.
        float yP = clamp(yOf(lastPrice, loV, kY, bot), top, bot);
        Paint dp = new Paint(Paint.ANTI_ALIAS_FLAG);
        dp.setStyle(Paint.Style.FILL);
        dp.setColor(C_LAST);
        float dotR = Math.max(1.6f * u, 2.2f);
        cv.drawCircle(liveOk ? pad + plotW : lastX, liveOk ? yP : lastY, dotR, dp);
        drawOrderDots(cv, ords, pad + plotW, loV, kY, bot, top, u, 1f, true); // v3.81: E8 SIM order dots (order / SL / TP)
        return bmp;
    }

    /**
     * M1 1-minute card (rebuilt): the last 2 hours of 1-minute candles (120
     * slots, ending at the newest candle) plus 5 blank extension slots on the
     * right (125 columns). Gold 30-minute boxes: the first half hour of each
     * UTC hour (HH:00-HH:30, up to 3-4 in the window); a forming box grows to
     * the right until its half hour ends. Each box gets a gold fill, a dashed
     * gold border, a "30 MIN" tag on a white plate at its top-left corner and
     * gold dashed high/low lines that run 5 slots to the right of the box
     * (over the following candles) to show breaks. Right axis: gold H / L of
     * the newest box. Dotted grid line at every whole hour; labels: window
     * start, whole hours and window end (ET). Blue dot on the right edge (v3.28:
     * dot only, no price or spread text), as on the other cards.
     */
    private static Bitmap renderM1(ChartData.Pair p, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        float u = wPx / dpW; // pixels per dp at the current scale
        if (p == null || p.m1.isEmpty() || p.m1From <= 0) return bmp;
        List<ChartData.Candle> cs = p.m1;
        long winFrom = p.m1From;
        long sec = ChartData.M1_SEC;
        long boxSec = ChartData.M1_BOX_SEC;
        int candleSlots = ChartData.M1_SLOTS;
        int ext = ChartData.EXT_SLOTS;
        // v3.68: zoom shows the newest 1/z candles (and fewer extension slots) so the chart scales up.
        if (zoom > 0) {
            int visCandles = ChartView.visibleCount(candleSlots, zoom, 8);
            if (visCandles < candleSlots) {
                winFrom = winFrom + (long) (candleSlots - visCandles) * sec;
                candleSlots = visCandles;
                ext = Math.max(1, (int) Math.ceil(ext / ChartView.zoomFactor(zoom)));
            }
        }
        int cols = candleSlots + ext;
        long endT = winFrom + candleSlots * sec;

        int lastIdx = 0;
        boolean any = false;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < 0) continue;
            any = true;
            if (idx > lastIdx) lastIdx = idx;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (!any) return bmp;

        // 30-minute boxes (first half hour of each UTC hour), at most 4 in 2 hours (none when the global BOX switch is off).
        int nb = boxes ? Math.min(p.m1Boxes.size(), 4) : 0;
        long[] bFrom = new long[nb];
        double[] bHigh = new double[nb];
        double[] bLow = new double[nb];
        for (int i = 0; i < nb; i++) {
            ChartData.Box b = p.m1Boxes.get(i);
            bFrom[i] = b.from;
            bHigh[i] = b.high;
            bLow[i] = b.low;
            if (zoom > 0 && (b.from + boxSec <= winFrom || b.from >= endT)) continue; // outside the zoomed window
            if (b.high > hi) hi = b.high;
            if (b.low < lo) lo = b.low;
        }
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        double lastClose = cs.get(cs.size() - 1).c;
        double lastPrice = liveOk ? livePrice : lastClose;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double[] pv = ChartView.priceWindow(hi, lo, zoom, scroll);
        hi = pv[0];
        lo = pv[1];

        float mL = 3f * u, mR = 3f * u, mT = 4f * u, mB = 12f * sc * u;
        float axisW = 42f * sc * u;
        float plotL = mL, plotR = wPx - mR - axisW, plotT = mT, plotB = hPx - mB;
        float plotW = plotR - plotL, plotH = plotB - plotT;
        if (plotW < 30f * u || plotH < 18f * u) return bmp;
        float slot = plotW / cols;
        final double loV = lo;
        final float kY = (float) (plotH / (hi - lo));

        Typeface medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        // ---- time grid: a dotted vertical line at each whole hour ----
        Paint grid = new Paint(Paint.ANTI_ALIAS_FLAG);
        grid.setStyle(Paint.Style.STROKE);
        grid.setStrokeWidth(Math.max(1f, 0.75f * u));
        grid.setColor(C_GRID);
        grid.setPathEffect(new DashPathEffect(new float[]{1.6f * u, 2.6f * u}, 0f));
        long firstH = ((winFrom + sec - 1) / 3600L) * 3600L;
        for (long h = firstH; h < endT; h += 3600L) {
            int k = (int) ((h - winFrom) / sec);
            if (k <= 0 || k >= candleSlots) continue;
            float x = plotL + k * slot;
            cv.drawLine(x, plotT, x, plotB, grid);
        }
        grid.setPathEffect(null);

        // ---- 30-minute boxes: gold fill + dashed border first ----
        float maxX = plotL + candleSlots * slot;
        float candleEndX = plotL + (lastIdx + 1) * slot;
        float[] boxT = new float[nb];
        float[] boxB = new float[nb];
        float[] boxX0 = new float[nb];
        float[] boxX1 = new float[nb];
        float[] boxYH = new float[nb];
        float[] boxYL = new float[nb];
        Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
        bf.setStyle(Paint.Style.FILL);
        bf.setColor(C_BOX_FILL);
        Paint bs = new Paint(Paint.ANTI_ALIAS_FLAG);
        bs.setStyle(Paint.Style.STROKE);
        bs.setStrokeWidth(Math.max(1f, 1.3f * u));
        bs.setColor(C_BOX_LINE);
        bs.setPathEffect(new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
        for (int i = 0; i < nb; i++) {
            float x0 = plotL + ((bFrom[i] - winFrom) / (float) sec) * slot;
            if (x0 < plotL) x0 = plotL;
            float xEnd = plotL + ((bFrom[i] + boxSec - winFrom) / (float) sec) * slot;
            float x1 = Math.min(Math.min(xEnd, maxX), Math.max(candleEndX, x0)); // a box never runs past the newest candle
            if (bFrom[i] + boxSec <= winFrom) {
                boxX0[i] = plotL;
                boxX1[i] = plotL;
                continue;
            }
            float yT = yOf(bHigh[i], loV, kY, plotB);
            float yB = yOf(bLow[i], loV, kY, plotB);
            if (yB - yT < 2f * u) {
                float mid = (yT + yB) * 0.5f;
                yT = mid - 1f * u;
                yB = mid + 1f * u;
            }
            boxYH[i] = yT;
            boxYL[i] = yB;
            boxT[i] = Math.max(plotT, Math.min(plotB, yT));
            boxB[i] = Math.max(plotT, Math.min(plotB, yB));
            boxX0[i] = x0;
            boxX1[i] = x1;
            if (x1 <= x0 + 0.5f * u) continue;
            RectF r = new RectF(x0, boxT[i], x1, boxB[i]);
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bf);
            cv.drawRoundRect(r, 2.5f * u, 2.5f * u, bs);
        }
        bs.setPathEffect(null);

        // ---- 1-minute candles (thin: 120 slots + 5 extension slots) ----
        float bodyW = Math.max(1.2f, slot * 0.62f);
        float wickW = Math.max(1f, Math.min(0.8f * u, slot * 0.3f));
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(wickW);
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        float br = Math.min(1.0f * u, bodyW * 0.25f);
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < 0) continue;
            float cx = plotL + (idx + 0.5f) * slot;
            drawCandle(cv, c, cx, loV, kY, plotB, sc, u, bodyW, br, wick, body);
        }

        // ---- "30 MIN" tags on white plates (after the candles, so they stay readable) ----
        Paint tg = new Paint(Paint.ANTI_ALIAS_FLAG);
        tg.setTypeface(bold);
        tg.setTextSize(6.6f * sc * u);
        tg.setColor(C_BOX_TEXT);
        String tag = "30 MIN";
        float twd = tg.measureText(tag);
        float th = tg.getTextSize();
        Paint plate = new Paint(Paint.ANTI_ALIAS_FLAG);
        plate.setColor(C_PLATE);
        for (int i = 0; i < nb; i++) {
            if (boxX1[i] - boxX0[i] < twd + 6f * u) continue; // box too narrow for the tag
            float tx = boxX0[i] + 3f * u;
            float ty = boxT[i] + 2.2f * u + th;
            if (boxB[i] - boxT[i] < th + 5f * u && boxT[i] - plotT > th + 3f * u) ty = boxT[i] - 2.2f * u;
            if (ty > plotB) ty = boxB[i] - 1.6f * u;
            cv.drawRoundRect(new RectF(tx - 1.4f * u, ty - th * 0.92f, tx + twd + 1.4f * u, ty + th * 0.16f), 1.4f * u, 1.4f * u, plate);
            cv.drawText(tag, tx, ty, tg);
        }

        // ---- dashed high/low extension lines: from each box, 5 slots to the right ----
        // (drawn after the candles, so a break of the box high or low stays visible)
        Paint ex = new Paint(Paint.ANTI_ALIAS_FLAG);
        ex.setStyle(Paint.Style.STROKE);
        ex.setStrokeWidth(Math.max(1f, 1.2f * u));
        ex.setColor(C_BOX_LINE);
        ex.setPathEffect(new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
        for (int i = 0; i < nb; i++) {
            float xa = boxX1[i];
            if (xa <= plotL) continue;
            float xb = Math.min(plotL + cols * slot, xa + ext * slot);
            if (xb <= xa) continue;
            cv.drawLine(xa, boxYH[i], xb, boxYH[i], ex);
            cv.drawLine(xa, boxYL[i], xb, boxYL[i], ex);
        }
        ex.setPathEffect(null);

        // ---- box high / low values on the right, in gold (newest box) ----
        if (nb > 0) {
            int bi = nb - 1;
            Paint ax = new Paint(Paint.ANTI_ALIAS_FLAG);
            ax.setTypeface(medium);
            ax.setTextSize(7.6f * sc * u);
            ax.setColor(C_BOX_TEXT);
            float th2 = ax.getTextSize();
            String hs = "H " + ChartData.px(bHigh[bi], p.prec);
            String ls = "L " + ChartData.px(bLow[bi], p.prec);
            if (ax.measureText(hs) > axisW - 2f * u) hs = ChartData.px(bHigh[bi], p.prec);
            if (ax.measureText(ls) > axisW - 2f * u) ls = ChartData.px(bLow[bi], p.prec);
            float bH = boxT[bi] + th2 * 0.36f;
            float bL = boxB[bi] + th2 * 0.36f;
            if (bL - bH < th2 * 1.06f) {
                float mid = (bH + bL) * 0.5f;
                bH = mid - th2 * 0.53f;
                bL = mid + th2 * 0.53f;
            }
            bH = clamp(bH, plotT + th2 * 0.85f, plotB);
            bL = clamp(bL, plotT + th2 * 0.85f, plotB);
            cv.drawText(hs, plotR + 2.5f * u, bH, ax);
            cv.drawText(ls, plotR + 2.5f * u, bL, ax);
        }

        // ---- Master Pattern contraction boxes (look B, v3.29): per-widget MP chip ----
        if (mp) {
            // v3.51: box-count chip: the first mpBoxes boxes, oldest first (1 = the oldest box only).
            List<MasterPattern.Box> mpb = MasterPattern.firstBoxes(MasterPattern.detect(cs), mpBoxes);
            if (!mpb.isEmpty()) {
                int n = cs.size();
                float[] mpC = new float[n], mpL = new float[n], mpR = new float[n];
                for (int i = 0; i < n; i++) {
                    int idx = shortSlot(cs.get(i).t, winFrom, sec, candleSlots);
                    if (idx < 0) {
                        mpC[i] = Float.NaN;
                        mpL[i] = Float.NaN;
                        mpR[i] = Float.NaN;
                        continue;
                    }
                    mpC[i] = plotL + (idx + 0.5f) * slot;
                    mpL[i] = mpC[i] - 0.5f * slot;
                    mpR[i] = mpC[i] + 0.5f * slot;
                }
                drawMasterPattern(cv, mpb, mpL, mpR, mpC, loV, kY, plotB, plotT, plotL, plotR, axisW, u, sc, p.prec, bold);
            }
        }

        // ---- Market Reversal indicator (v3.78, MR chip): trailing rectangle, SHIFT block, re-test marker ----
        if (mr) {
            int n = cs.size();
            float[] mrC = new float[n], mrL = new float[n], mrR = new float[n];
            for (int i = 0; i < n; i++) {
                int idx = shortSlot(cs.get(i).t, winFrom, sec, candleSlots);
                if (idx < 0) {
                    mrC[i] = Float.NaN;
                    mrL[i] = Float.NaN;
                    mrR[i] = Float.NaN;
                    continue;
                }
                mrC[i] = plotL + (idx + 0.5f) * slot;
                mrL[i] = mrC[i] - 0.5f * slot;
                mrR[i] = mrC[i] + 0.5f * slot;
            }
            drawReversal(cv, MarketReversal.detect(cs, sec, System.currentTimeMillis() / 1000L), cs, mrL, mrR, mrC, loV, kY, plotB, plotT, u, sc, false);
        }

        // ---- live last price: blue dot on the right edge (v3.13: no dashed price line across the plot) ----
        float yP = clamp(yOf(lastPrice, loV, kY, plotB), plotT, plotB);
        drawLive(cv, plotR, u, sc, yP);
        drawOrderDots(cv, ords, plotR, loV, kY, plotB, plotT, u, sc, false); // v3.81: E8 SIM order dots (order / SL / TP)

        // ---- time labels under the plot: window start, whole hours, window end (ET) ----
        Paint tl = new Paint(Paint.ANTI_ALIAS_FLAG);
        tl.setTypeface(medium);
        tl.setTextSize(7.4f * sc * u);
        tl.setColor(C_AXIS);
        float tb = plotB + 8.4f * sc * u;
        String left = ChartData.hm(winFrom);
        cv.drawText(left, plotL, tb, tl);
        String right = ChartData.hm(endT);
        float rw = tl.measureText(right);
        float rx = plotR - rw;
        float leftEnd = plotL + tl.measureText(left) + 3f * u;
        float lastEnd = leftEnd;
        for (long h = firstH; h < endT; h += 3600L) {
            int k = (int) ((h - winFrom) / sec);
            if (k <= 0 || k >= candleSlots) continue;
            String lab = ChartData.hm(h);
            float lw = tl.measureText(lab);
            float hx = plotL + k * slot - lw * 0.5f;
            if (hx < lastEnd || hx + lw + 3f * u > rx) continue;
            cv.drawText(lab, hx, tb, tl);
            lastEnd = hx + lw + 3f * u;
        }
        cv.drawText(right, rx, tb, tl);
        return bmp;
    }

    /**
     * M15 Asia range card (v3.18): 15-minute candles of the last 48 hours
     * (192 slots) plus 5 extension slots on the right (197 columns).
     *
     * Gold boxes = the Asia ranges: UTC day 00:00-07:00 (19:00-02:00 ET).
     *   - Forming box (the box of the newest candle): grows with the newest
     *     candle; its high and low run as dashed gold lines from the box to
     *     the right edge, with gold H / L values on the right axis.
     *   - Previous full box: "H ..." and "L ..." plates inside the box at the
     *     top right and the bottom right.
     *   - Older box clipped by the left edge: gold fill and dashed border only.
     * Every box has an "ASIA" tag on a white plate above its top left corner.
     * Price range = window candles + box highs / lows + live price, +-7 %.
     * Dotted grid line every 6 hours ET (ET hours 00, 06, 12, 18): the ET date
     * is bold at midnight ("Wed 23"), the other lines show "HH:00" when they
     * stay 28 dp clear of a date label. Blue dot on the right edge (v3.28: dot
     * only, no price or spread text; no dashed price line across the plot).
     */
    private static Bitmap renderM15(ChartData.Pair p, double livePrice, float sc, int wPx, int hPx, float dpW, float dpH, boolean boxes, boolean mp, int mpBoxes, int zoom, int scroll, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        float u = wPx / dpW; // pixels per dp at the current scale
        if (p == null || p.m15.isEmpty() || p.m15From <= 0) return bmp;
        List<ChartData.Candle> cs = p.m15;
        long winFrom = p.m15From;
        long sec = ChartData.M15_SEC;
        int candleSlots = ChartData.M15_SLOTS;
        int ext = ChartData.EXT_SLOTS;
        // v3.68: zoom shows the newest 1/z candles (and fewer extension slots) so the chart scales up.
        if (zoom > 0) {
            int visCandles = ChartView.visibleCount(candleSlots, zoom, 8);
            if (visCandles < candleSlots) {
                winFrom = winFrom + (long) (candleSlots - visCandles) * sec;
                candleSlots = visCandles;
                ext = Math.max(1, (int) Math.ceil(ext / ChartView.zoomFactor(zoom)));
            }
        }
        int cols = candleSlots + ext;
        long endT = winFrom + candleSlots * sec;

        int lastIdx = 0;
        boolean any = false;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < 0) continue;
            any = true;
            if (idx > lastIdx) lastIdx = idx;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (!any) return bmp;
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        long lastT = winFrom + lastIdx * sec; // start of the newest candle (bucket aligned)
        long todayA0 = ChartData.utcDayStart(lastT);

        // Asia boxes: UTC day 00:00-07:00 (19:00-02:00 ET), at most 3 in 48 hours.
        long[] bA0 = new long[4];
        double[] bHigh = new double[4];
        double[] bLow = new double[4];
        float[] bX0T = new float[4];
        float[] bX1T = new float[4];
        boolean[] bCur = new boolean[4];
        boolean[] bFull = new boolean[4];
        int nb = 0, todayIdx = -1;
        if (boxes) { // global BOX switch (v3.29): no boxes, tags or gold H / L when off
            for (long a0 = ChartData.utcDayStart(winFrom); a0 < endT && nb < 4; a0 += ChartData.DAY_SEC) {
                long a1 = a0 + ChartData.ASIA_END_SEC;
                if (a1 <= winFrom) continue;
                double[] hl = ChartData.asiaHL(cs, a0);
                if (hl == null) continue;
                boolean cur = a0 <= lastT && lastT < a1; // forming box: grows with the newest candle
                float x0t = Math.max(a0, winFrom);
                float x1t = Math.min(a1, endT);
                if (cur) x1t = Math.min(endT, Math.max(x0t + sec, lastT + sec));
                if (x1t <= x0t) continue;
                bA0[nb] = a0;
                bHigh[nb] = hl[0];
                bLow[nb] = hl[1];
                bX0T[nb] = x0t;
                bX1T[nb] = x1t;
                bCur[nb] = cur;
                bFull[nb] = !cur && a0 >= winFrom;
                if (a0 == todayA0) todayIdx = nb;
                if (hl[0] > hi) hi = hl[0];
                if (hl[1] < lo) lo = hl[1];
                nb++;
            }
        }
        if (todayIdx < 0 && nb > 0) todayIdx = nb - 1; // today's box not built (no Asia rows yet): newest box

        double lastClose = cs.get(cs.size() - 1).c;
        double lastPrice = liveOk ? livePrice : lastClose;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double[] pv = ChartView.priceWindow(hi, lo, zoom, scroll);
        hi = pv[0];
        lo = pv[1];

        float mL = 3f * u, mR = 3f * u, mT = 4f * u, mB = 12f * sc * u;
        float axisW = 42f * sc * u;
        float plotL = mL, plotR = wPx - mR - axisW, plotT = mT, plotB = hPx - mB;
        float plotW = plotR - plotL, plotH = plotB - plotT;
        if (plotW < 30f * u || plotH < 18f * u) return bmp;
        float slot = plotW / cols;
        final double loV = lo;
        final float kY = (float) (plotH / (hi - lo));
        float maxX = plotL + candleSlots * slot;
        float candleEndX = plotL + (lastIdx + 1) * slot;

        Typeface medium = Typeface.create("sans-serif-medium", Typeface.NORMAL);
        Typeface bold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);

        // ---- time grid: a dotted vertical line every 6 hours ET (00, 06, 12, 18) ----
        float[] gx = new float[12];
        float[] glw = new float[12];
        float[] glx = new float[12];
        boolean[] gDate = new boolean[12];
        long[] gt = new long[12];
        int ng = 0;
        long hStart = ((winFrom + 3599) / 3600) * 3600;
        for (long h = hStart; h < endT && ng < 12; h += 3600) {
            // h == winFrom is kept: a 6-hour ET line that sits exactly on the left edge
            // still gets its grid line and its (date) label.
            int[] et = ChartData.etParts(h);
            if (et[4] != 0 || et[3] % 6 != 0) continue;
            gx[ng] = plotL + ((h - winFrom) / (float) sec) * slot;
            gDate[ng] = et[3] == 0;
            gt[ng] = h;
            ng++;
        }
        Paint grid = new Paint(Paint.ANTI_ALIAS_FLAG);
        grid.setStyle(Paint.Style.STROKE);
        grid.setStrokeWidth(Math.max(1f, 0.75f * u));
        grid.setColor(C_GRID);
        grid.setPathEffect(new DashPathEffect(new float[]{1.6f * u, 2.6f * u}, 0f));
        for (int i = 0; i < ng; i++) cv.drawLine(gx[i], plotT, gx[i], plotB, grid);
        grid.setPathEffect(null);

        // ---- Asia boxes: geometry, gold fill first (borders come after the candles) ----
        float[] boxX0 = new float[nb], boxX1 = new float[nb], boxT = new float[nb], boxB = new float[nb];
        float[] boxYH = new float[nb], boxYL = new float[nb];
        Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
        bf.setStyle(Paint.Style.FILL);
        bf.setColor(C_BOX_FILL);
        for (int i = 0; i < nb; i++) {
            float x0 = plotL + ((bX0T[i] - winFrom) / (float) sec) * slot;
            float x1 = bCur[i] ? Math.max(plotL + ((bX0T[i] - winFrom) / (float) sec) * slot + 0.5f * slot, candleEndX)
                    : plotL + ((bX1T[i] - winFrom) / (float) sec) * slot;
            if (x0 < plotL) x0 = plotL;
            if (x1 > maxX) x1 = maxX;
            if (x1 < x0) x1 = x0;
            float yT = yOf(bHigh[i], loV, kY, plotB);
            float yB = yOf(bLow[i], loV, kY, plotB);
            if (yB - yT < 2f * u) {
                float mid = (yT + yB) * 0.5f;
                yT = mid - 1f * u;
                yB = mid + 1f * u;
            }
            boxYH[i] = yT;
            boxYL[i] = yB;
            boxT[i] = Math.max(plotT, Math.min(plotB, yT));
            boxB[i] = Math.max(plotT, Math.min(plotB, yB));
            boxX0[i] = x0;
            boxX1[i] = x1;
            if (x1 <= x0 + 0.5f * u) continue;
            cv.drawRoundRect(new RectF(x0, boxT[i], x1, boxB[i]), 2.5f * u, 2.5f * u, bf);
        }

        // ---- 15-minute candles (thin: 192 slots + 5 extension slots) ----
        float bodyW = Math.max(1.2f, slot * 0.62f);
        float wickW = Math.max(1f, Math.min(0.8f * u, slot * 0.3f));
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(wickW);
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        float br = Math.min(1.0f * u, bodyW * 0.25f);
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < 0) continue;
            float cx = plotL + (idx + 0.5f) * slot;
            drawCandle(cv, c, cx, loV, kY, plotB, sc, u, bodyW, br, wick, body);
        }

        // ---- dashed gold borders of the boxes (after the candles, so the range stays visible) ----
        Paint bs = new Paint(Paint.ANTI_ALIAS_FLAG);
        bs.setStyle(Paint.Style.STROKE);
        bs.setStrokeWidth(Math.max(1f, 1.3f * u));
        bs.setColor(C_BOX_LINE);
        bs.setPathEffect(new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
        for (int i = 0; i < nb; i++) {
            if (boxX1[i] <= boxX0[i] + 0.5f * u) continue;
            cv.drawRoundRect(new RectF(boxX0[i], boxT[i], boxX1[i], boxB[i]), 2.5f * u, 2.5f * u, bs);
        }
        bs.setPathEffect(null);

        // ---- dashed high / low extension lines of the forming box: from the box to the right edge ----
        Paint ex = new Paint(Paint.ANTI_ALIAS_FLAG);
        ex.setStyle(Paint.Style.STROKE);
        ex.setStrokeWidth(Math.max(1f, 1.2f * u));
        ex.setColor(C_BOX_LINE);
        ex.setPathEffect(new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
        for (int i = 0; i < nb; i++) {
            if (!bCur[i]) continue;
            float xa = Math.min(boxX1[i], maxX);
            if (xa >= plotR) continue;
            float yh = clamp(boxYH[i], plotT, plotB), yl = clamp(boxYL[i], plotT, plotB);
            cv.drawLine(xa, yh, plotR, yh, ex);
            cv.drawLine(xa, yl, plotR, yl, ex);
        }
        ex.setPathEffect(null);

        // ---- "ASIA" tags on white plates above the top left corner of each box ----
        Paint tg = new Paint(Paint.ANTI_ALIAS_FLAG);
        tg.setTypeface(bold);
        tg.setTextSize(6.6f * sc * u);
        tg.setColor(C_BOX_TEXT);
        Paint.FontMetrics gfm = tg.getFontMetrics();
        float gInk = gfm.descent - gfm.ascent;
        float gPadX = 2.4f * u, gPadY = 1.2f * u;
        float gPlateH = gInk + 2f * gPadY;
        String tag = "ASIA";
        float twd = tg.measureText(tag);
        Paint plate = new Paint(Paint.ANTI_ALIAS_FLAG);
        plate.setColor(C_PLATE);
        float[] tagX = new float[nb], tagY = new float[nb];
        for (int i = 0; i < nb; i++) {
            float px0 = boxX0[i] + 1.5f * u;
            float right = Math.min(plotR, boxX1[i]);
            if (px0 + twd + 2f * gPadX + 1.5f * u > right) px0 = right - twd - 2f * gPadX - 1.5f * u;
            if (px0 < plotL) px0 = plotL;
            float py = boxT[i] - gPlateH - 1.8f * u;
            if (py < plotT) py = Math.min(plotB - gPlateH, boxT[i] + 1.8f * u); // no room above: inside the box top
            tagX[i] = px0;
            tagY[i] = py;
            cv.drawRoundRect(new RectF(px0, py, px0 + twd + 2f * gPadX, py + gPlateH), 1.8f * u, 1.8f * u, plate);
            cv.drawText(tag, px0 + gPadX, py + gPadY - gfm.ascent, tg);
        }

        // ---- previous full box: H / L plates inside the box (top right / bottom right) ----
        Paint vt = new Paint(Paint.ANTI_ALIAS_FLAG);
        vt.setTypeface(bold);
        vt.setTextSize(6.3f * sc * u);
        vt.setColor(C_BOX_TEXT);
        Paint.FontMetrics vfm = vt.getFontMetrics();
        float vInk = vfm.descent - vfm.ascent;
        float vPadX = 1.8f * u, vPadY = 1.0f * u;
        float vPlateH = vInk + 2f * vPadY;
        for (int i = 0; i < nb; i++) {
            if (!bFull[i]) continue;
            String hs = "H " + ChartData.px(bHigh[i], p.prec);
            String ls = "L " + ChartData.px(bLow[i], p.prec);
            float hw = vt.measureText(hs);
            float hpx = boxX1[i] - hw - 2f * vPadX - 1.5f * u;
            if (hpx < plotL) hpx = plotL;
            float hpy = boxT[i] + 1.6f * u;
            cv.drawRoundRect(new RectF(hpx, hpy, hpx + hw + 2f * vPadX, hpy + vPlateH), 1.8f * u, 1.8f * u, plate);
            cv.drawText(hs, hpx + vPadX, hpy + vPadY - vfm.ascent, vt);
            float lw2 = vt.measureText(ls);
            float lpx = boxX1[i] - lw2 - 2f * vPadX - 1.5f * u;
            if (lpx < plotL) lpx = plotL;
            float lpy = boxB[i] - 1.6f * u - vPlateH;
            cv.drawRoundRect(new RectF(lpx, lpy, lpx + lw2 + 2f * vPadX, lpy + vPlateH), 1.8f * u, 1.8f * u, plate);
            cv.drawText(ls, lpx + vPadX, lpy + vPadY - vfm.ascent, vt);
        }

        // ---- box high / low values on the right, in gold (today's box) ----
        if (todayIdx >= 0) {
            Paint ax = new Paint(Paint.ANTI_ALIAS_FLAG);
            ax.setTypeface(bold);
            ax.setTextSize(6.6f * sc * u);
            ax.setColor(C_BOX_TEXT);
            Paint.FontMetrics afm = ax.getFontMetrics();
            float ath = ax.getTextSize();
            String hs = "H " + ChartData.px(bHigh[todayIdx], p.prec);
            String ls = "L " + ChartData.px(bLow[todayIdx], p.prec);
            if (ax.measureText(hs) > axisW - 2f * u) hs = ChartData.px(bHigh[todayIdx], p.prec);
            if (ax.measureText(ls) > axisW - 2f * u) ls = ChartData.px(bLow[todayIdx], p.prec);
            float bh = boxYH[todayIdx] - (afm.ascent + afm.descent) * 0.5f;
            float bl = boxYL[todayIdx] - (afm.ascent + afm.descent) * 0.5f;
            if (bl - bh < ath * 1.20f) {
                float mid = (bh + bl) * 0.5f;
                bh = mid - ath * 0.60f;
                bl = mid + ath * 0.60f;
            }
            bh = clamp(bh, plotT - afm.ascent, plotB);
            bl = clamp(bl, plotT - afm.ascent, plotB);
            cv.drawText(hs, plotR + 2.5f * u, bh, ax);
            cv.drawText(ls, plotR + 2.5f * u, bl, ax);
        }

        // ---- Master Pattern contraction boxes (look B, v3.29): per-widget MP chip ----
        if (mp) {
            // v3.51: box-count chip: the first mpBoxes boxes, oldest first (1 = the oldest box only).
            List<MasterPattern.Box> mpb = MasterPattern.firstBoxes(MasterPattern.detect(cs), mpBoxes);
            if (!mpb.isEmpty()) {
                int n = cs.size();
                float[] mpC = new float[n], mpL = new float[n], mpR = new float[n];
                for (int i = 0; i < n; i++) {
                    int idx = shortSlot(cs.get(i).t, winFrom, sec, candleSlots);
                    if (idx < 0) {
                        mpC[i] = Float.NaN;
                        mpL[i] = Float.NaN;
                        mpR[i] = Float.NaN;
                        continue;
                    }
                    mpC[i] = plotL + (idx + 0.5f) * slot;
                    mpL[i] = mpC[i] - 0.5f * slot;
                    mpR[i] = mpC[i] + 0.5f * slot;
                }
                drawMasterPattern(cv, mpb, mpL, mpR, mpC, loV, kY, plotB, plotT, plotL, plotR, axisW, u, sc, p.prec, bold);
            }
        }

        // ---- Market Reversal indicator (v3.78, MR chip): trailing rectangle, SHIFT block, re-test marker (M15 block added v3.79: it was missing here) ----
        if (mr) {
            int n = cs.size();
            float[] mrC = new float[n], mrL = new float[n], mrR = new float[n];
            for (int i = 0; i < n; i++) {
                int idx = shortSlot(cs.get(i).t, winFrom, sec, candleSlots);
                if (idx < 0) {
                    mrC[i] = Float.NaN;
                    mrL[i] = Float.NaN;
                    mrR[i] = Float.NaN;
                    continue;
                }
                mrC[i] = plotL + (idx + 0.5f) * slot;
                mrL[i] = mrC[i] - 0.5f * slot;
                mrR[i] = mrC[i] + 0.5f * slot;
            }
            drawReversal(cv, MarketReversal.detect(cs, sec, System.currentTimeMillis() / 1000L), cs, mrL, mrR, mrC, loV, kY, plotB, plotT, u, sc, false);
        }

        // ---- live last price: blue dot on the right edge (v3.28: dot only, no plate) ----
        float yP = clamp(yOf(lastPrice, loV, kY, plotB), plotT, plotB);
        drawLive(cv, plotR, u, sc, yP);
        drawOrderDots(cv, ords, plotR, loV, kY, plotB, plotT, u, sc, false); // v3.81: E8 SIM order dots (order / SL / TP)

        // ---- time labels under the plot: ET date in bold at midnight ("Wed 23"),
        //      "HH:00" at the other 6-hour lines when 28 dp clear of a date label ----
        Paint tl = new Paint(Paint.ANTI_ALIAS_FLAG);
        tl.setTypeface(medium);
        tl.setTextSize(7.4f * sc * u);
        tl.setColor(C_AXIS);
        Paint.FontMetrics tfm = tl.getFontMetrics();
        float tbMid = plotB + mB * 0.55f - (tfm.ascent + tfm.descent) * 0.5f;
        for (int i = 0; i < ng; i++) {
            String lab = gDate[i] ? ChartData.dayLabel(gt[i]) : ChartData.hm(gt[i]);
            glw[i] = tl.measureText(lab);
            float x = gx[i] - glw[i] * 0.5f;
            if (x < plotL) x = plotL;
            if (x + glw[i] > plotR) x = plotR - glw[i];
            glx[i] = x;
        }
        Paint dtx = new Paint(Paint.ANTI_ALIAS_FLAG);
        dtx.setTypeface(bold);
        dtx.setTextSize(7.4f * sc * u);
        dtx.setColor(C_LABEL);
        for (int i = 0; i < ng; i++) {
            if (gDate[i]) cv.drawText(ChartData.dayLabel(gt[i]), glx[i], tbMid, dtx);
        }
        float minDate = 28f * sc * u;
        for (int i = 0; i < ng; i++) {
            if (gDate[i]) continue;
            boolean near = false;
            float ci = glx[i] + glw[i] * 0.5f;
            for (int j = 0; j < ng; j++) {
                if (!gDate[j]) continue;
                if (Math.abs(ci - (glx[j] + glw[j] * 0.5f)) < minDate) near = true;
            }
            if (!near) cv.drawText(ChartData.hm(gt[i]), glx[i], tbMid, tl);
        }
        return bmp;
    }

    /** Slot index of a candle start on a short card (0 .. candleSlots-1); -1 when outside the window. */
    static int shortSlot(long t, long winFrom, long sec, int candleSlots) {
        if (winFrom <= 0 || sec <= 0 || t < winFrom) return -1;
        long b = (t - winFrom) / sec;
        return b < 0 || b >= candleSlots ? -1 : (int) b;
    }

    /**
     * Mini card of the M1 card (v3.50 candles): the newest 1-minute candles
     * of the 2-hour window as candlesticks, blue up and red down, over a
     * light gold band on each box span (the first-half-hour boxes), with a
     * dot at the live last price. Same optimization as the H1 mini card:
     * newest miniCandleSlots(plot) slots only, visible range only, reused
     * paints, floats only.
     */
    private static Bitmap renderMiniM1(ChartData.Pair p, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        if (p == null) return bmp;
        List<ChartData.Candle> cs = p.m1;
        long winFrom = p.m1From;
        long sec = ChartData.M1_SEC;
        int candleSlots = ChartData.M1_SLOTS;
        if (cs.isEmpty() || winFrom <= 0) return bmp;

        float u = wPx / dpW; // pixels per dp
        float pad = 1.2f * u;
        float top = pad, bot = hPx - pad;
        float plotW = wPx - 2f * pad;
        if (plotW < 8f * u || bot - top < 6f * u) return bmp;

        // v3.50: newest candle slots only, so each candle stays wide enough to read.
        int k0 = miniFirstSlot(candleSlots, miniCandleSlots(plotW / u));
        int shown = candleSlots - k0;
        float slot = plotW / shown;

        int lastIdx = k0;
        boolean any = false;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < k0) continue;
            any = true;
            if (idx > lastIdx) lastIdx = idx;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (!any) return bmp;
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        double lastPrice = liveOk ? livePrice : cs.get(cs.size() - 1).c;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        hi += span * 0.08;
        lo -= span * 0.08;
        final double loV = lo;
        final float kY = (float) ((bot - top) / (hi - lo));

        // Light gold band over the visible part of each box span (hidden when the global BOX switch is off).
        if (boxes) {
            Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
            bf.setStyle(Paint.Style.FILL);
            bf.setColor(C_BOX_FILL);
            for (int i = 0; i < p.m1Boxes.size(); i++) {
                ChartData.Box b = p.m1Boxes.get(i);
                float s0 = Math.max((float) k0, (b.from - winFrom) / (float) sec);
                float s1 = Math.min((float) candleSlots, Math.min((float) (lastIdx + 1), (b.from + ChartData.M1_BOX_SEC - winFrom) / (float) sec));
                if (s1 <= s0) continue;
                float bx0 = pad + (s0 - k0) * slot;
                float bx1 = pad + (s1 - k0) * slot;
                if (bx1 > bx0) cv.drawRect(bx0, top, bx1, bot, bf);
            }
        }

        // Candles of the visible slots (v3.50): wick + body, two reused paints, floats only.
        Paint wick = miniWickPaint(u);
        Paint body = miniBodyPaint();
        float bodyW = Math.max(1.4f, slot * 0.62f);
        float lastX = pad, lastY = bot;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < k0) continue;
            float x = pad + (idx - k0 + 0.5f) * slot;
            drawMiniCandle(cv, c, x, loV, kY, bot, top, bodyW, wick, body);
            lastX = x;
            lastY = yOf(c.c, loV, kY, bot);
        }

        // Master Pattern on the mini card (v3.49, look M3): above the candles, below the live dot.
        if (mp) drawMiniMasterPatternSlots(cv, cs, winFrom, sec, candleSlots, pad, slot, loV, kY, bot, top, plotW, u, k0, mpBoxes);
        // Market Reversal indicator (v3.78, MR chip): above the candles, below the live dot.
        if (mr) drawMiniReversalSlots(cv, cs, winFrom, sec, candleSlots, pad, slot, loV, kY, bot, top, plotW, u, k0, sec);

        // Dot at the live last price (v3.13): on the right edge when the price is
        // fresh, else on the last close. No link line.
        float yP = clamp(yOf(lastPrice, loV, kY, bot), top, bot);
        Paint dp = new Paint(Paint.ANTI_ALIAS_FLAG);
        dp.setStyle(Paint.Style.FILL);
        dp.setColor(C_LAST);
        float dotR = Math.max(1.6f * u, 2.2f);
        cv.drawCircle(liveOk ? pad + plotW : lastX, liveOk ? yP : lastY, dotR, dp);
        drawOrderDots(cv, ords, pad + plotW, loV, kY, bot, top, u, 1f, true); // v3.81: E8 SIM order dots (order / SL / TP)
        return bmp;
    }

    /**
     * Mini card of the M15 Asia card (v3.50 candles): the newest 15-minute
     * candles of the 48-hour window as candlesticks, blue up and red down,
     * over a light gold band on each Asia box (UTC day 00:00-07:00), with a
     * dot at the live last price. Same optimization as the H1 mini card:
     * newest miniCandleSlots(plot) slots only, visible range only, reused
     * paints, floats only.
     */
    private static Bitmap renderMiniM15(ChartData.Pair p, double livePrice, int wPx, int hPx, float dpW, boolean boxes, boolean mp, int mpBoxes, boolean mr, List<ChartOrders.Dot> ords) {
        Bitmap bmp = Bitmap.createBitmap(wPx, hPx, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        if (p == null) return bmp;
        List<ChartData.Candle> cs = p.m15;
        long winFrom = p.m15From;
        long sec = ChartData.M15_SEC;
        int candleSlots = ChartData.M15_SLOTS;
        if (cs.isEmpty() || winFrom <= 0) return bmp;

        float u = wPx / dpW; // pixels per dp
        float pad = 1.2f * u;
        float top = pad, bot = hPx - pad;
        float plotW = wPx - 2f * pad;
        if (plotW < 8f * u || bot - top < 6f * u) return bmp;

        // v3.50: newest candle slots only, so each candle stays wide enough to read.
        int k0 = miniFirstSlot(candleSlots, miniCandleSlots(plotW / u));
        int shown = candleSlots - k0;
        float slot = plotW / shown;

        int lastIdx = k0;
        boolean any = false;
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < k0) continue;
            any = true;
            if (idx > lastIdx) lastIdx = idx;
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (!any) return bmp;
        boolean liveOk = !Double.isNaN(livePrice) && livePrice > 0;
        double lastPrice = liveOk ? livePrice : cs.get(cs.size() - 1).c;
        if (lastPrice > hi) hi = lastPrice;
        if (lastPrice < lo) lo = lastPrice;
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        hi += span * 0.08;
        lo -= span * 0.08;
        final double loV = lo;
        final float kY = (float) ((bot - top) / (hi - lo));

        // Light gold band over the visible part of each Asia box span (UTC day 00:00-07:00) that has rows (hidden when the global BOX switch is off).
        if (boxes) {
            Paint bf = new Paint(Paint.ANTI_ALIAS_FLAG);
            bf.setStyle(Paint.Style.FILL);
            bf.setColor(C_BOX_FILL);
            long endT = winFrom + candleSlots * sec;
            for (long a0 = ChartData.utcDayStart(winFrom); a0 < endT; a0 += ChartData.DAY_SEC) {
                long a1 = a0 + ChartData.ASIA_END_SEC;
                if (a1 <= winFrom || ChartData.asiaHL(cs, a0) == null) continue;
                float s0 = Math.max((float) k0, (a0 - winFrom) / (float) sec);
                float s1 = Math.min((float) candleSlots, Math.min((float) (lastIdx + 1), (a1 - winFrom) / (float) sec));
                if (s1 <= s0) continue;
                float bx0 = pad + (s0 - k0) * slot;
                float bx1 = pad + (s1 - k0) * slot;
                if (bx1 > bx0) cv.drawRect(bx0, top, bx1, bot, bf);
            }
        }

        // Candles of the visible slots (v3.50): wick + body, two reused paints, floats only.
        Paint wick = miniWickPaint(u);
        Paint body = miniBodyPaint();
        float bodyW = Math.max(1.4f, slot * 0.62f);
        float lastX = pad, lastY = bot;
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            int idx = shortSlot(c.t, winFrom, sec, candleSlots);
            if (idx < k0) continue;
            float x = pad + (idx - k0 + 0.5f) * slot;
            drawMiniCandle(cv, c, x, loV, kY, bot, top, bodyW, wick, body);
            lastX = x;
            lastY = yOf(c.c, loV, kY, bot);
        }

        // Master Pattern on the mini card (v3.49, look M3): above the candles, below the live dot.
        if (mp) drawMiniMasterPatternSlots(cv, cs, winFrom, sec, candleSlots, pad, slot, loV, kY, bot, top, plotW, u, k0, mpBoxes);
        // Market Reversal indicator (v3.78, MR chip): above the candles, below the live dot.
        if (mr) drawMiniReversalSlots(cv, cs, winFrom, sec, candleSlots, pad, slot, loV, kY, bot, top, plotW, u, k0, sec);

        // Dot at the live last price: on the right edge when the price is fresh, else on the last close. No link line.
        float yP = clamp(yOf(lastPrice, loV, kY, bot), top, bot);
        Paint dp = new Paint(Paint.ANTI_ALIAS_FLAG);
        dp.setStyle(Paint.Style.FILL);
        dp.setColor(C_LAST);
        float dotR = Math.max(1.6f * u, 2.2f);
        cv.drawCircle(liveOk ? pad + plotW : lastX, liveOk ? yP : lastY, dotR, dp);
        drawOrderDots(cv, ords, pad + plotW, loV, kY, bot, top, u, 1f, true); // v3.81: E8 SIM order dots (order / SL / TP)
        return bmp;
    }

    /**
     * Master Pattern on the mini cards (v3.49, look M3): only the grey
     * contraction box (solid when confirmed, dashed while waiting) and a small
     * orange dot on the right edge of the plot at the sensitive level. No line
     * across the chart, no leg dots, no text, no price tag. xL / xR = left and
     * right pixel edge of each candle of the list passed to MasterPattern.detect.
     * v3.51: maxBoxes = how many boxes are drawn (1..6, the oldest boxes that
     * touch the visible plot first; boxes outside the window are skipped and
     * do not count).
     */
    /** v3.78: Market Reversal indicator on the mini H1 / H8 card (MR chip): bar positions of the two candle lists. */
    private static void drawMiniReversal(Canvas cv, List<ChartData.Candle> a, List<ChartData.Candle> b, int nA, int nB, int off,
                                         float pad, float slot, double loV, float kY, float bot, float top, float plotW, float u, int k0, long tfSec) {
        int n = nA + nB;
        if (n == 0) return;
        List<ChartData.Candle> seq = new ArrayList<ChartData.Candle>(n);
        seq.addAll(a);
        seq.addAll(b);
        float[] rC = new float[n], rL = new float[n], rR = new float[n];
        for (int i = 0; i < nA; i++) {
            int k = i - k0;
            if (k < 0) { rC[i] = Float.NaN; rL[i] = Float.NaN; rR[i] = Float.NaN; continue; }
            rC[i] = pad + (k + 0.5f) * slot;
            rL[i] = rC[i] - 0.5f * slot;
            rR[i] = rC[i] + 0.5f * slot;
        }
        for (int i = 0; i < nB; i++) {
            int ix = nA + i;
            int k = off + i - k0;
            if (k < 0) { rC[ix] = Float.NaN; rL[ix] = Float.NaN; rR[ix] = Float.NaN; continue; }
            rC[ix] = pad + (k + 0.5f) * slot;
            rL[ix] = rC[ix] - 0.5f * slot;
            rR[ix] = rC[ix] + 0.5f * slot;
        }
        drawReversal(cv, MarketReversal.detect(seq, tfSec, System.currentTimeMillis() / 1000L), seq, rL, rR, rC, loV, kY, bot, top, u, 1f, true);
    }

    /** v3.78: Market Reversal indicator on the mini M1 / M15 card (MR chip). */
    private static void drawMiniReversalSlots(Canvas cv, List<ChartData.Candle> cs, long winFrom, long sec, int candleSlots,
                                              float pad, float slot, double loV, float kY, float bot, float top, float plotW, float u, int k0, long tfSec) {
        int n = cs.size();
        if (n == 0) return;
        float[] rC = new float[n], rL = new float[n], rR = new float[n];
        for (int i = 0; i < n; i++) {
            int idx = shortSlot(cs.get(i).t, winFrom, sec, candleSlots);
            if (idx < k0) { rC[i] = Float.NaN; rL[i] = Float.NaN; rR[i] = Float.NaN; continue; }
            rC[i] = pad + (idx - k0 + 0.5f) * slot;
            rL[i] = rC[i] - 0.5f * slot;
            rR[i] = rC[i] + 0.5f * slot;
        }
        drawReversal(cv, MarketReversal.detect(cs, tfSec, System.currentTimeMillis() / 1000L), cs, rL, rR, rC, loV, kY, bot, top, u, 1f, true);
    }

    /**
     * v3.78: Market Reversal indicator (MR chip) on a candle chart. v3.80 (user pick): current
     * setup only - the trailing grey rectangle that follows price (the newest run, when it is
     * newer than the last shift), the open or re-tested SHIFT block (amber fill and outline,
     * dashed break-close line across it; a block that failed, expired or was replaced by a newer
     * shift is not drawn), a red (SHORT, above the high) or blue (LONG, below the low) triangle
     * at the SHIFT candle, and a yellow dot at the RE-TEST close. Old runs and old blocks are
     * not drawn.
     * cs: the candle list passed to MarketReversal.detect; xL / xR / xC: its bar edges and
     * centre in pixels (NaN = bar not visible).
     */
    /** v3.79 diagnostics: what the last drawReversal call drew (rectangle / block / block end); logged as rev= in chart.ok<id>. */
    static volatile String lastRev = "-";

    private static void drawReversal(Canvas cv, MarketReversal.Result res, List<ChartData.Candle> cs,
                                     float[] xL, float[] xR, float[] xC, double loV, float kY, float plotB, float plotT,
                                     float u, float sc, boolean mini) {
        if (res == null || cs == null || xL == null || xR == null || xC == null) return;
        final int n = Math.min(cs.size(), xC.length);
        final MarketReversal.Block lb = res.blocks.isEmpty() ? null : res.blocks.get(res.blocks.size() - 1);
        final boolean blockLive = lb != null && (lb.end.length() == 0 || "retest".equals(lb.end));
        int visRect = 0, visBlock = 0;

        // 1. the trailing rectangle that follows price: the newest run only, and only when it is
        //    newer than the last shift (or when there is no block yet).
        MarketReversal.Run lr = res.runs.isEmpty() ? null : res.runs.get(res.runs.size() - 1);
        if (lr != null && (lb == null || lr.to > lb.from)) {
            int a = -1, e = -1;
            for (int i = Math.max(0, lr.from); i <= lr.to && i < n; i++) {
                if (Float.isNaN(xC[i])) continue;
                if (a < 0) a = i;
                e = i;
            }
            if (a >= 0) {
                Paint rp = new Paint(Paint.ANTI_ALIAS_FLAG);
                rp.setStyle(Paint.Style.STROKE);
                rp.setStrokeWidth(Math.max(1f, 0.9f * u));
                rp.setColor(C_REV_RECT);
                if (!mini) rp.setPathEffect(new DashPathEffect(new float[]{2.4f * u, 2.0f * u}, 0f));
                float y0 = clamp(yOf(lr.hi, loV, kY, plotB), plotT, plotB);
                float y1 = clamp(yOf(lr.lo, loV, kY, plotB), plotT, plotB);
                if (y1 - y0 < 1.4f * u) {
                    float mid = (y0 + y1) * 0.5f;
                    y0 = mid - 0.7f * u;
                    y1 = mid + 0.7f * u;
                }
                if (y0 < plotT) y0 = plotT;
                if (y1 > plotB) y1 = plotB;
                if (y1 > y0) {
                    cv.drawRect(xL[a], y0, xR[e], y1, rp);
                    visRect = 1;
                }
            }
        }

        // 2. the SHIFT block (open or re-tested only): amber fill and outline, dashed break close across it.
        if (blockLive) {
            Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
            fill.setStyle(Paint.Style.FILL);
            fill.setColor(C_REV_FILL);
            Paint line = new Paint(Paint.ANTI_ALIAS_FLAG);
            line.setStyle(Paint.Style.STROKE);
            line.setStrokeWidth(Math.max(1f, (mini ? 0.9f : 1.1f) * u));
            line.setColor(C_REV_LINE);
            int a = -1, e = -1;
            for (int i = Math.max(0, lb.from); i <= lb.to && i < n; i++) {
                if (Float.isNaN(xC[i])) continue;
                if (a < 0) a = i;
                e = i;
            }
            if (a >= 0) {
                float y0 = clamp(yOf(lb.hi, loV, kY, plotB), plotT, plotB);
                float y1 = clamp(yOf(lb.lo, loV, kY, plotB), plotT, plotB);
                if (y1 - y0 < 1.8f * u) {
                    float mid = (y0 + y1) * 0.5f;
                    y0 = mid - 0.9f * u;
                    y1 = mid + 0.9f * u;
                }
                if (y0 < plotT) y0 = plotT;
                if (y1 > plotB) y1 = plotB;
                if (y1 > y0) {
                    cv.drawRect(xL[a], y0, xR[e], y1, fill);
                    cv.drawRect(xL[a], y0, xR[e], y1, line);
                    visBlock = 1;
                    Paint dash = new Paint(Paint.ANTI_ALIAS_FLAG);
                    dash.setStyle(Paint.Style.STROKE);
                    dash.setStrokeWidth(Math.max(0.8f, 0.9f * u));
                    dash.setColor(C_REV_BREAK);
                    dash.setPathEffect(new DashPathEffect(new float[]{2.8f * u, 2.2f * u}, 0f));
                    float yB = clamp(yOf(lb.breakClose, loV, kY, plotB), plotT, plotB);
                    cv.drawLine(xL[a], yB, xR[e], yB, dash);
                }
            }

            // 3. markers: SHIFT triangle at the shift candle, yellow RE-TEST dot at the re-test close.
            Paint tri = new Paint(Paint.ANTI_ALIAS_FLAG);
            tri.setStyle(Paint.Style.FILL);
            float s = (mini ? 2.0f : 3.0f * sc) * u;
            int i = lb.from;
            if (i >= 0 && i < n && !Float.isNaN(xC[i])) {
                ChartData.Candle c = cs.get(i);
                float cx = xC[i];
                Path pth = new Path();
                if ("SHORT".equals(lb.dir)) {
                    tri.setColor(C_REV_SHORT);
                    float tip = clamp(yOf(c.h, loV, kY, plotB) - 1.6f * u, plotT + 2f * s + 0.5f * u, plotB);
                    pth.moveTo(cx, tip);
                    pth.lineTo(cx - s, tip - 2f * s);
                    pth.lineTo(cx + s, tip - 2f * s);
                } else {
                    tri.setColor(C_REV_LONG);
                    float tip = clamp(yOf(c.l, loV, kY, plotB) + 1.6f * u, plotT, plotB - 2f * s - 0.5f * u);
                    pth.moveTo(cx, tip);
                    pth.lineTo(cx - s, tip + 2f * s);
                    pth.lineTo(cx + s, tip + 2f * s);
                }
                pth.close();
                cv.drawPath(pth, tri);
            }
            int rb = "retest".equals(lb.end) ? lb.retestBar : -1;
            if (rb >= 0 && rb < n && !Float.isNaN(xC[rb])) {
                Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
                dot.setStyle(Paint.Style.FILL);
                dot.setColor(C_REV_RETEST);
                float r = Math.max(1.4f, (mini ? 1.6f : 2.4f * sc) * u);
                float yD = clamp(yOf(cs.get(rb).c, loV, kY, plotB), plotT, plotB);
                cv.drawCircle(xC[rb], yD, r, dot);
            }
        }
        lastRev = "rect" + visRect + " blk" + visBlock + " end=" + (lb == null ? "none" : (lb.end.length() == 0 ? "open" : lb.end)) + "/n" + n;
    }

    private static void drawMasterPatternMini(Canvas cv, List<MasterPattern.Box> boxes, float[] xL, float[] xR,
                                              double loV, float kY, float plotB, float plotT, float plotL, float plotR, float u, int maxBoxes) {
        if (boxes == null || boxes.isEmpty()) return;
        int n = xL.length;
        int lim = MasterPattern.boxCount(maxBoxes);
        Paint ln = new Paint(Paint.ANTI_ALIAS_FLAG);
        ln.setStyle(Paint.Style.STROKE);
        ln.setStrokeWidth(Math.max(1f, 1.3f * u));
        Paint dot = new Paint(Paint.ANTI_ALIAS_FLAG);
        dot.setStyle(Paint.Style.FILL);
        dot.setColor(C_MP_LINE);
        float dotR = Math.max(1.5f * u, 2f);
        int drawn = 0;
        for (int q = 0; q < boxes.size() && drawn < lim; q++) {
            MasterPattern.Box b = boxes.get(q);
            if (b.start < 0 || b.end >= n || Float.isNaN(xL[b.start]) || Float.isNaN(xR[b.end])) continue;
            float xa = Math.max(plotL, xL[b.start]);
            float xb = Math.min(plotR, xR[b.end]);
            if (xb <= xa) continue;
            float yH = yOf(b.hi, loV, kY, plotB), yL = yOf(b.lo, loV, kY, plotB);
            if (yL - yH < 2f * u) {
                float mid = (yH + yL) * 0.5f;
                yH = mid - 1f * u;
                yL = mid + 1f * u;
            }
            float yT = clamp(yH, plotT, plotB), yB = clamp(yL, plotT, plotB);
            float yC = clamp(yOf(b.centre, loV, kY, plotB), plotT, plotB);
            ln.setColor(C_MP_BOX);
            ln.setPathEffect(b.confirmed ? null : new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
            cv.drawRect(new RectF(xa, yT, xb, yB), ln);
            cv.drawCircle(plotR, yC, dotR, dot);
            drawn++;
        }
        ln.setPathEffect(null);
    }

    /** H1 / H8 mini card: Master Pattern on the last-period + this-period candles (2-slot gap between them); k0 = first visible slot (v3.50), maxBoxes = boxes drawn (v3.51). */
    private static void drawMiniMasterPattern(Canvas cv, List<ChartData.Candle> a, List<ChartData.Candle> b,
                                              int nA, int nB, int off, float pad, float slot,
                                              double loV, float kY, float plotB, float plotT, float plotW, float u, int k0, int maxBoxes) {
        int n = nA + nB;
        if (n <= 0) return;
        List<ChartData.Candle> seq = new ArrayList<ChartData.Candle>(n);
        seq.addAll(a);
        seq.addAll(b);
        List<MasterPattern.Box> boxes = MasterPattern.detect(seq);
        if (boxes.isEmpty()) return;
        float[] xL = new float[n], xR = new float[n];
        for (int i = 0; i < nA; i++) {
            float cx = pad + (i - k0 + 0.5f) * slot;
            xL[i] = cx - 0.5f * slot;
            xR[i] = cx + 0.5f * slot;
        }
        for (int i = 0; i < nB; i++) {
            float cx = pad + (off + i - k0 + 0.5f) * slot;
            xL[nA + i] = cx - 0.5f * slot;
            xR[nA + i] = cx + 0.5f * slot;
        }
        drawMasterPatternMini(cv, boxes, xL, xR, loV, kY, plotB, plotT, pad, pad + plotW, u, maxBoxes);
    }

    /** M15 / M1 mini card: Master Pattern on the window candles (candles outside the slot window are skipped); k0 = first visible slot (v3.50), maxBoxes = boxes drawn (v3.51). */
    private static void drawMiniMasterPatternSlots(Canvas cv, List<ChartData.Candle> cs, long winFrom, long sec, int candleSlots,
                                                   float pad, float slot, double loV, float kY, float plotB, float plotT, float plotW, float u, int k0, int maxBoxes) {
        List<ChartData.Candle> seq = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < cs.size(); i++) {
            ChartData.Candle c = cs.get(i);
            if (shortSlot(c.t, winFrom, sec, candleSlots) >= 0) seq.add(c);
        }
        int n = seq.size();
        if (n <= 0) return;
        List<MasterPattern.Box> boxes = MasterPattern.detect(seq);
        if (boxes.isEmpty()) return;
        float[] xL = new float[n], xR = new float[n];
        for (int i = 0; i < n; i++) {
            int idx = shortSlot(seq.get(i).t, winFrom, sec, candleSlots);
            float cx = pad + (idx - k0 + 0.5f) * slot;
            xL[i] = cx - 0.5f * slot;
            xR[i] = cx + 0.5f * slot;
        }
        drawMasterPatternMini(cv, boxes, xL, xR, loV, kY, plotB, plotT, pad, pad + plotW, u, maxBoxes);
    }

    /**
     * Master Pattern contraction boxes in look B (v3.29): no fill, thin grey
     * box (solid when confirmed, dashed when waiting), orange sensitive price
     * line from the box left edge to the right edge of the plot, orange price
     * tag on the right axis and a small orange "sensitive level" label above
     * the line (newest confirmed box), grey circles "1" and "2" on the two
     * expansion legs. xL / xR / xC = left edge, right edge and centre of each
     * bar in the candle list (NaN = bar not drawn).
     */
    private static void drawMasterPattern(Canvas cv, List<MasterPattern.Box> boxes,
                                          float[] xL, float[] xR, float[] xC,
                                          double loV, float kY, float plotB, float plotT, float plotL, float plotR,
                                          float axisW, float u, float sc, int prec, Typeface bold) {
        if (boxes == null || boxes.isEmpty()) return;
        int n = xL.length;
        int newest = -1;
        for (int q = boxes.size() - 1; q >= 0; q--) {
            MasterPattern.Box b = boxes.get(q);
            if (b.start < 0 || b.end >= n || Float.isNaN(xL[b.start]) || Float.isNaN(xR[b.end])) continue;
            if (b.confirmed) {
                newest = q;
                break;
            }
            if (newest < 0) newest = q;
        }
        Paint ln = new Paint(Paint.ANTI_ALIAS_FLAG);
        ln.setStyle(Paint.Style.STROKE);
        ln.setStrokeWidth(Math.max(1f, 1.3f * u));
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        for (int q = 0; q < boxes.size(); q++) {
            MasterPattern.Box b = boxes.get(q);
            if (b.start < 0 || b.end >= n || Float.isNaN(xL[b.start]) || Float.isNaN(xR[b.end])) continue;
            float xa = Math.max(plotL, xL[b.start]);
            float xb = Math.min(plotR, xR[b.end]);
            if (xb <= xa) continue;
            float yH = yOf(b.hi, loV, kY, plotB), yL = yOf(b.lo, loV, kY, plotB);
            if (yL - yH < 2f * u) {
                float mid = (yH + yL) * 0.5f;
                yH = mid - 1f * u;
                yL = mid + 1f * u;
            }
            float yT = clamp(yH, plotT, plotB), yB = clamp(yL, plotT, plotB);
            float yC = clamp(yOf(b.centre, loV, kY, plotB), plotT, plotB);
            boolean solid = b.confirmed;
            ln.setColor(C_MP_BOX);
            ln.setPathEffect(solid ? null : new DashPathEffect(new float[]{4.2f * u, 2.6f * u}, 0f));
            cv.drawRect(new RectF(xa, yT, xb, yB), ln);
            ln.setColor(C_MP_LINE);
            cv.drawLine(xa, yC, plotR, yC, ln);
            ln.setPathEffect(null);
            if (!solid) continue;
            // Grey circles "1" (low sweep) and "2" (high sweep).
            Paint ct = new Paint(Paint.ANTI_ALIAS_FLAG);
            ct.setTypeface(bold);
            ct.setTextSize(6.6f * sc * u);
            ct.setColor(C_CIRC_TEXT);
            ct.setTextAlign(Paint.Align.CENTER);
            Paint.FontMetrics cfm = ct.getFontMetrics();
            float cr = 5.2f * sc * u;
            if (b.leg1 >= 0 && b.leg1 < n && !Float.isNaN(xC[b.leg1])) {
                float cy = clamp(yOf(b.leg1Low, loV, kY, plotB) + cr + 3.2f * sc * u, plotT + cr, plotB - cr);
                fill.setColor(C_MP_CIRC);
                cv.drawCircle(xC[b.leg1], cy, cr, fill);
                cv.drawText("1", xC[b.leg1], cy - (cfm.ascent + cfm.descent) * 0.5f, ct);
            }
            if (b.leg2 >= 0 && b.leg2 < n && !Float.isNaN(xC[b.leg2])) {
                float cy = clamp(yOf(b.leg2High, loV, kY, plotB) - cr - 3.2f * sc * u, plotT + cr, plotB - cr);
                fill.setColor(C_MP_CIRC);
                cv.drawCircle(xC[b.leg2], cy, cr, fill);
                cv.drawText("2", xC[b.leg2], cy - (cfm.ascent + cfm.descent) * 0.5f, ct);
            }
            if (q != newest) continue;
            // Orange price tag on the right axis with the centre price.
            float ax0 = plotR + 3f * u, ax1 = plotR + axisW - 1f * u;
            float th = 7.6f * sc * u * 1.5f;
            fill.setColor(C_MP_LINE);
            cv.drawRect(new RectF(ax0, yC - th * 0.5f, ax1, yC + th * 0.5f), fill);
            Paint tag = new Paint(Paint.ANTI_ALIAS_FLAG);
            tag.setTypeface(bold);
            tag.setTextSize(7.6f * sc * u);
            tag.setColor(0xFFFFFFFF);
            tag.setTextAlign(Paint.Align.CENTER);
            Paint.FontMetrics tfm = tag.getFontMetrics();
            cv.drawText(ChartData.px(b.centre, prec), (ax0 + ax1) * 0.5f, yC - (tfm.ascent + tfm.descent) * 0.5f, tag);
            // Small orange "sensitive level" label above the line, right aligned near the axis, white halo.
            String txt = "sensitive level";
            Paint lab = new Paint(Paint.ANTI_ALIAS_FLAG);
            lab.setTypeface(bold);
            lab.setTextSize(6.4f * sc * u);
            lab.setTextAlign(Paint.Align.RIGHT);
            Paint.FontMetrics lfm = lab.getFontMetrics();
            float lmid = Math.max(plotT - lfm.ascent + 1f * u, yC - 5.8f * sc * u);
            float lbase = lmid - (lfm.ascent + lfm.descent) * 0.5f;
            float lx = plotR - 2.5f * u;
            Paint halo = new Paint(Paint.ANTI_ALIAS_FLAG);
            halo.setStyle(Paint.Style.STROKE);
            halo.setStrokeWidth(Math.max(1.5f, 1.6f * u));
            halo.setColor(C_BG);
            halo.setTypeface(bold);
            halo.setTextSize(6.4f * sc * u);
            halo.setTextAlign(Paint.Align.RIGHT);
            cv.drawText(txt, lx, lbase, halo);
            lab.setColor(C_MP_LINE);
            cv.drawText(txt, lx, lbase, lab);
        }
    }

    static float yOf(double v, double lo, float kY, float plotB) {
        return (float) (plotB - (v - lo) * kY);
    }

    static float clamp(float v, float a, float b) {
        return v < a ? a : (v > b ? b : v);
    }
}
