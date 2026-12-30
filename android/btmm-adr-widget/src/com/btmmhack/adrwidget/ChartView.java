package com.btmmhack.adrwidget;

/**
 * Pair Chart view window (v3.64): vertical price zoom and pan. Pure Java so
 * the JVM tests can check it.
 *
 * zoom = 0 is the automatic fit of the whole price range. The + / - buttons on
 * the bottom panel step the zoom 0..4 (1x, 1.4x, 2x, 2.9x, 4x of the automatic
 * range). The black scroller on the right side of the chart pans the zoomed
 * price window up or down: scrollPct = -100 shows the lowest part, 0 the
 * middle, +100 the highest part. At zoom 0 the whole range fits, so scroll has
 * no effect (the caller resets it to 0).
 */
final class ChartView {
    /** Price zoom factor for each zoom step (0 = automatic fit of all prices). */
    static final float[] ZOOM = {1.0f, 1.4f, 2.0f, 2.9f, 4.0f};
    static final int ZOOM_MAX = ZOOM.length - 1;
    static final int SCROLL_MAX = 100;
    /** Pan step (percent of the full range) of one tap on the scroller's upper / lower half. */
    static final int SCROLL_STEP = 25;

    private ChartView() {}

    /**
     * v3.68: true zoom count. Returns the number of candles / bricks / columns
     * visible at a zoom step: all of them at auto fit (zoom 0), otherwise the
     * newest 1/zoomFactor part, never fewer than min and never more than total.
     */
    static int visibleCount(int total, int zoom, int min) {
        if (total <= 0) return 0;
        if (zoom <= 0) return total;
        int n = (int) Math.ceil(total / zoomFactor(zoom));
        if (n < min) n = min;
        return Math.min(n, total);
    }

    static int clampZoom(int zoom) {
        if (zoom < 0) return 0;
        return zoom > ZOOM_MAX ? ZOOM_MAX : zoom;
    }

    static int clampScroll(int scrollPct) {
        if (scrollPct < -SCROLL_MAX) return -SCROLL_MAX;
        return scrollPct > SCROLL_MAX ? SCROLL_MAX : scrollPct;
    }

    static float zoomFactor(int zoom) {
        return ZOOM[clampZoom(zoom)];
    }

    /** Next zoom step: dir +1 = zoom in, -1 = zoom out (clamped 0..ZOOM_MAX). */
    static int stepZoom(int zoom, int dir) {
        return clampZoom(clampZoom(zoom) + (dir > 0 ? 1 : dir < 0 ? -1 : 0));
    }

    /**
     * Pan step: dir +1 = move the visible price window up (higher prices),
     * dir -1 = down (lower prices). Clamped to -100..100.
     */
    static int stepScroll(int scrollPct, int dir) {
        int s = clampScroll(scrollPct);
        int d = dir > 0 ? SCROLL_STEP : dir < 0 ? -SCROLL_STEP : 0;
        return clampScroll(s + d);
    }

    /**
     * Visible price window {high, low} after the zoom and pan. The input hi/lo
     * is the full price range of the chart candles (without padding). The 7 %
     * top / bottom padding is applied here, before zooming, exactly as the
     * chart did before v3.64 when zoom = 0.
     */
    static double[] priceWindow(double hi, double lo, int zoom, int scrollPct) {
        if (hi < lo) {
            double t = hi;
            hi = lo;
            lo = t;
        }
        double span = hi - lo;
        if (!(span > 0)) span = Math.max(Math.abs(hi) * 0.002, 1e-9);
        double fullHi = hi + span * 0.07;
        double fullLo = lo - span * 0.07;
        float z = zoomFactor(zoom);
        if (z <= 1.0001f) return new double[]{fullHi, fullLo};
        double full = fullHi - fullLo;
        double viewSpan = full / z;
        if (!(viewSpan > 0) || viewSpan >= full) return new double[]{fullHi, fullLo};
        double maxShift = (full - viewSpan) * 0.5;
        double center = (fullHi + fullLo) * 0.5 + (clampScroll(scrollPct) / 100.0) * maxShift;
        double loV = center - viewSpan * 0.5;
        double hiV = center + viewSpan * 0.5;
        if (loV < fullLo) {
            loV = fullLo;
            hiV = fullLo + viewSpan;
        }
        if (hiV > fullHi) {
            hiV = fullHi;
            loV = fullHi - viewSpan;
        }
        return new double[]{hiV, loV};
    }
}
