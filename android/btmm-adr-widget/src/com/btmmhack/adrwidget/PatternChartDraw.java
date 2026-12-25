package com.btmmhack.adrwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Bitmap renderer of the Pattern Agent card (v3.22): last 72 candles of the
 * card time frame (M15, H1 or H8), the 5 AI forecast candles (dashed, blue for
 * LONG, red for SHORT), the TP band and SL line with their price labels, the
 * W / M mark under the sweep swing, the blue live price, the date axis, the
 * scanning overlay and the verdict strip (bias chip, setup name, probability
 * bar, record label, %).
 *
 * One bitmap holds the chart and the strip, so the RemoteViews layout stays
 * small (one ImageView) and the same card works at half size (2x2) and up.
 * Colours follow the Pair Chart card. Not financial advice.
 */
final class PatternChartDraw {
    static final int C_UP = 0xFF2F7FE0;
    static final int C_DOWN = 0xFFE5484D;
    static final int C_TXT = 0xFF16233A;
    static final int C_DIM = 0xFF5E6F85;
    static final int C_MUTE = 0xFF8A9BB0;
    static final int C_SEP = 0xFFD9E2EC;
    static final int C_STRIP = 0xFFF6F9FD;
    static final int C_PURPLE = 0xFF6252E8;
    static final int C_PURPLE_BG = 0xFFEFECFF;
    static final int C_PURPLE_EDGE = 0xFFC9C2F8;
    static final int C_GREEN = 0xFF1E9E4A;
    static final int C_RED = 0xFFD93A44;
    static final int C_AMBER_TXT = 0xFF9A6B10;
    static final int C_CHIP_GREY = 0xFF55677C;
    static final int C_EMPTY_SEG = 0xFFDCE5EE;
    static final int C_GRID_H = 0xFFEDF1F6;
    static final int C_GRID_V = 0xFFE7EDF4;

    private PatternChartDraw() {
    }

    /**
     * Draw the card chart + verdict strip.
     *
     * @param res      saved scan result (null = no scan yet)
     * @param h1       live candles of the card time frame (used when there is no result, while scanning, or if the result has no candles)
     * @param tf       time frame of the widget chip (M15, H1, H8): empty chart text + forecast pill
     * @param prec     price precision of the pair
     * @param pip      pip size of the pair
     * @param livePrice live price (0 = none)
     * @param hasPair  false when the widget has no pair yet
     * @param busy     true while a scan runs
     * @param err      short error text of a failed scan ("" = none)
     * @param wPx      bitmap width in pixels
     * @param hPx      bitmap height in pixels
     * @param dpW      bitmap width in dp (bitmap scale: u = wPx / dpW)
     * @param sc       widget scale (1.0 at 270 x 290 dp)
     */
    static Bitmap render(PatternData.Result res, List<ChartData.Candle> h1, String tf, int prec, double pip, double livePrice,
                         boolean hasPair, boolean busy, String err, int wPx, int hPx, float dpW, float sc) {
        int W = Math.max(48, wPx);
        int H = Math.max(40, hPx);
        Bitmap bmp = Bitmap.createBitmap(W, H, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(0xFFFFFFFF);
        float u = W / Math.max(1f, dpW);
        float s = Math.max(0.4f, sc);
        Typeface bold = Typeface.DEFAULT_BOLD;
        Typeface med = Typeface.DEFAULT;
        double safePip = pip > 0 ? pip : 0.0001;

        // Strip (verdict) at the bottom of the bitmap.
        float stripH = Math.min(H * 0.36f, 21.5f * s * u);
        float gap = 3f * s * u;
        float stripB = H - 0.5f * u;
        float stripT = stripB - stripH;
        float chartT = 1.5f * s * u;
        float chartB = stripT - gap;

        List<ChartData.Candle> cands = pickCandles(res, h1, busy);
        boolean errOn = err != null && err.length() > 0 && !busy;
        boolean signal = res != null && res.isSignal();
        boolean showLevels = signal && !busy && !errOn;
        List<ChartData.Candle> fc = showLevels && res.hasForecast() ? res.forecast : new ArrayList<ChartData.Candle>();
        int usePrec = res != null ? res.prec : prec;

        String ftf = PatternData.isTf(tf) ? tf : PatternData.TF_H1;
        if (cands.isEmpty()) {
            // No chart data yet: message in the chart area, then the strip.
            String msg = hasPair ? "No " + ftf + " chart for this pair yet\nTap \u21bb SYNC to refresh" : "No pair picked yet";
            Paint pm = tp(bold, 9f * s * u, C_DIM);
            String[] lines = msg.split("\n");
            float lh = pm.getTextSize() * 1.35f;
            float y0 = (chartT + chartB) / 2f - lh * (lines.length - 1) / 2f;
            for (int i = 0; i < lines.length; i++) {
                float tw = pm.measureText(lines[i]);
                cv.drawText(lines[i], Math.max(2f * u, (W - tw) / 2f), y0 + i * lh, pm);
            }
            drawStrip(cv, W, stripT, stripB, s, u, res, busy, errOn ? err : "", bold, med);
            return bmp;
        }

        float axH = 9.5f * s * u;
        float plotT = chartT;
        float plotB = chartB - axH;
        float labelW = W * 0.23f;
        float plotL = 4f * s * u;
        float plotR = W - labelW;

        double livePx = livePrice > 0 ? livePrice : (signal ? res.live : 0);
        if (livePx <= 0) livePx = cands.get(cands.size() - 1).c;

        // Price window: candles + forecast + levels + live price.
        double hi = -Double.MAX_VALUE, lo = Double.MAX_VALUE;
        for (int i = 0; i < cands.size(); i++) {
            ChartData.Candle c = cands.get(i);
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        for (int i = 0; i < fc.size(); i++) {
            ChartData.Candle c = fc.get(i);
            if (c.h > hi) hi = c.h;
            if (c.l < lo) lo = c.l;
        }
        if (showLevels) {
            double band = 3.0 * safePip;
            hi = Math.max(hi, Math.max(res.tp + band, res.sl));
            lo = Math.min(lo, Math.min(res.tp - band, res.sl));
            if (res.from > 0) {
                hi = Math.max(hi, res.from);
                lo = Math.min(lo, res.from);
            }
        }
        if (livePx > 0) {
            hi = Math.max(hi, livePx);
            lo = Math.min(lo, livePx);
        }
        double rng = hi - lo;
        if (!(rng > 0)) rng = safePip * 20;
        hi += rng * 0.07;
        lo -= rng * 0.07;
        float kY = (plotB - plotT) / (float) (hi - lo);

        int n = cands.size();
        int nf = fc.size();
        float total = n + nf + (nf > 0 ? 0.35f : 0f);
        float slot = (plotR - plotL) / total;
        float bodyW = Math.max(1f, slot * 0.62f);

        // 1. Grid: light horizontal lines and dashed vertical lines at ET 00 / 06 / 12.
        Paint grid = stroke(C_GRID_H, 0.8f * s * u);
        for (int g = 1; g <= 3; g++) {
            float gy = plotT + (plotB - plotT) * g / 4f;
            cv.drawLine(plotL, gy, plotR, gy, grid);
        }
        Paint vgrid = stroke(C_GRID_V, 0.8f * s * u);
        vgrid.setPathEffect(new DashPathEffect(new float[]{2.2f * u, 2.2f * u}, 0));
        for (int i = 0; i < n; i++) {
            int[] et = ChartData.etParts(cands.get(i).t);
            if (et[4] == 0 && (et[3] == 0 || et[3] == 6 || et[3] == 12)) {
                float gx = plotL + (i + 0.5f) * slot;
                cv.drawLine(gx, plotT, gx, plotB, vgrid);
            }
        }

        // 2. TP band (green) and SL dashed line (red) with labels in the right column.
        if (showLevels) {
            double band = 3.0 * safePip;
            float yTpA = yOf(res.tp + band, lo, kY, plotB);
            float yTpB = yOf(res.tp - band, lo, kY, plotB);
            float yTpLo = Math.min(yTpA, yTpB), yTpHi = Math.max(yTpA, yTpB);
            cv.drawRoundRect(new RectF(plotL, yTpLo, plotR, yTpHi), 1.2f * u, 1.2f * u, fill(0x2E34B15A));
            Paint dashTp = stroke(C_GREEN, 1.1f * s * u);
            dashTp.setPathEffect(new DashPathEffect(new float[]{3f * u, 2f * u}, 0));
            cv.drawLine(plotL, yTpLo, plotR, yTpLo, dashTp);
            cv.drawLine(plotL, yTpHi, plotR, yTpHi, dashTp);
            Paint dashSl = stroke(C_RED, 1.3f * s * u);
            dashSl.setPathEffect(new DashPathEffect(new float[]{3.2f * u, 2.2f * u}, 0));
            cv.drawLine(plotL, yOf(res.sl, lo, kY, plotB), plotR, yOf(res.sl, lo, kY, plotB), dashSl);

            float s1 = 6.8f * s * u, s2 = 5.9f * s * u;
            float blkH = s1 * 0.9f + s2 * 1.05f + 1.0f * u;
            float lx = plotR + 2.0f * s * u;
            float maxLW = W - lx - 1.5f * u;
            float yTpC = yOf(res.tp, lo, kY, plotB);
            float ySlC = yOf(res.sl, lo, kY, plotB);
            float tpTop = clampF(yTpC - blkH / 2f, plotT, Math.max(plotT, plotB - blkH));
            float slTop = clampF(ySlC - blkH / 2f, plotT, Math.max(plotT, plotB - blkH));
            if (tpTop < slTop + blkH + 1.0f * u && slTop < tpTop + blkH + 1.0f * u) {
                if (yTpC <= ySlC) {
                    slTop = Math.min(Math.max(plotT, plotB - blkH), tpTop + blkH + 1.0f * u);
                    tpTop = Math.max(plotT, Math.min(tpTop, slTop - blkH - 1.0f * u));
                } else {
                    tpTop = Math.min(Math.max(plotT, plotB - blkH), slTop + blkH + 1.0f * u);
                    slTop = Math.max(plotT, Math.min(slTop, tpTop - blkH - 1.0f * u));
                }
            }
            drawLevel(cv, lx, tpTop, "TP " + PatternData.px(res.tp, res.prec),
                    PatternData.pipsSigned(res.tpPips) + " pips", C_GREEN, s1, s2, maxLW, u, bold, med);
            drawLevel(cv, lx, slTop, "SL " + PatternData.px(res.sl, res.prec),
                    PatternData.pipsSigned(res.slPips) + " pips", C_RED, s1, s2, maxLW, u, bold, med);
        }

        // 3. Candles (dimmed while a scan runs).
        Paint wick = new Paint(Paint.ANTI_ALIAS_FLAG);
        wick.setStyle(Paint.Style.STROKE);
        wick.setStrokeWidth(Math.max(1f, 1.05f * s * u));
        Paint body = new Paint(Paint.ANTI_ALIAS_FLAG);
        body.setStyle(Paint.Style.FILL);
        if (busy) {
            wick.setAlpha(135);
            body.setAlpha(135);
        }
        for (int i = 0; i < n; i++) {
            ChartDraw.drawCandle(cv, cands.get(i), plotL + (i + 0.5f) * slot, lo, kY, plotB, s, u, bodyW, 0.7f * u, wick, body);
        }

        // 4. Forecast ghost candles + pill.
        if (nf > 0) {
            int col = PatternData.LONG.equals(res.bias) ? C_UP : C_DOWN;
            Paint gw = new Paint(Paint.ANTI_ALIAS_FLAG);
            gw.setStyle(Paint.Style.STROKE);
            gw.setStrokeWidth(Math.max(1f, 1.05f * s * u));
            gw.setColor(col);
            gw.setPathEffect(new DashPathEffect(new float[]{1.6f * u, 1.2f * u}, 0));
            Paint gbF = new Paint(Paint.ANTI_ALIAS_FLAG);
            gbF.setStyle(Paint.Style.FILL);
            gbF.setColor(col);
            gbF.setAlpha(48);
            Paint gbS = new Paint(Paint.ANTI_ALIAS_FLAG);
            gbS.setStyle(Paint.Style.STROKE);
            gbS.setStrokeWidth(Math.max(1f, 1.0f * s * u));
            gbS.setColor(col);
            gbS.setAlpha(235);
            gbS.setPathEffect(new DashPathEffect(new float[]{1.8f * u, 1.1f * u}, 0));
            for (int k = 0; k < nf; k++) {
                ChartData.Candle c = fc.get(k);
                float cx = plotL + (n + k + 0.5f) * slot;
                float yH = yOf(c.h, lo, kY, plotB), yL = yOf(c.l, lo, kY, plotB);
                float yO = yOf(c.o, lo, kY, plotB), yC = yOf(c.c, lo, kY, plotB);
                float top = Math.min(yO, yC), bot = Math.max(yO, yC);
                float minH = 1.1f * u;
                if (bot - top < minH) {
                    float mid = (top + bot) / 2f;
                    top = mid - minH / 2f;
                    bot = mid + minH / 2f;
                }
                if (yL - yH < 1f * u) {
                    float mid = (yL + yH) / 2f;
                    yH = mid - 0.5f * u;
                    yL = mid + 0.5f * u;
                }
                cv.drawLine(cx, yH, cx, yL, gw);
                RectF rr = new RectF(cx - bodyW * 0.5f, top, cx + bodyW * 0.5f, bot);
                cv.drawRoundRect(rr, 0.7f * u, 0.7f * u, gbF);
                cv.drawRoundRect(rr, 0.7f * u, 0.7f * u, gbS);
            }
            Paint pp = tp(bold, 5.8f * s * u, C_PURPLE);
            String pt = "\u2726 AI forecast \u00b7 next 5 " + (res != null && PatternData.isTf(res.tf) ? res.tf : ftf);
            fitText(pp, pt, Math.min(plotR - plotL * 2f, W * 0.52f));
            float pw = pp.measureText(pt) + 6.4f * s * u;
            float ph = pp.getTextSize() * 1.78f;
            float px2 = plotR - 1f * u;
            float px1 = Math.max(plotL + 1.5f * u, px2 - pw);
            float py1 = plotT + 1.2f * u;
            cv.drawRoundRect(new RectF(px1, py1, px2, py1 + ph), 3f * s * u, 3f * s * u, fill(C_PURPLE_BG));
            cv.drawRoundRect(new RectF(px1, py1, px2, py1 + ph), 3f * s * u, 3f * s * u, stroke(C_PURPLE_EDGE, 0.8f * s * u));
            cv.drawText(pt, px1 + 3.2f * s * u, py1 + ph * 0.70f, pp);
        }

        // 5. W / M mark at the extreme swing candle (long = lowest low, short = highest high).
        if (showLevels) {
            boolean isL = PatternData.LONG.equals(res.bias);
            int idx = 0;
            double ext = isL ? Double.MAX_VALUE : -Double.MAX_VALUE;
            for (int i = 0; i < n; i++) {
                double v = isL ? cands.get(i).l : cands.get(i).h;
                if (isL ? v < ext : v > ext) {
                    ext = v;
                    idx = i;
                }
            }
            float cx = plotL + (idx + 0.5f) * slot;
            float yExt = yOf(ext, lo, kY, plotB);
            float r = Math.max(2.4f * u, 3.8f * s * u);
            float cy = isL ? yExt + 3.0f * s * u + r : yExt - 3.0f * s * u - r;
            cy = clampF(cy, plotT + r + 1f * u, Math.max(plotT + r + 1f * u, plotB - r - 1f * u));
            Paint dl = stroke(C_PURPLE, 1.0f * s * u);
            dl.setPathEffect(new DashPathEffect(new float[]{1.5f * u, 1.5f * u}, 0));
            cv.drawLine(cx, yExt, cx, cy, dl);
            Paint ring = stroke(C_PURPLE, 1.3f * s * u);
            cv.drawCircle(cx, cy, r, ring);
            Paint lblP = tp(bold, 6.0f * s * u, C_PURPLE);
            String m = isL ? "W" : "M";
            float tw = lblP.measureText(m);
            float ly = isL ? Math.min(plotB - 0.5f * u, cy + r + lblP.getTextSize() + 0.4f * u)
                    : Math.max(plotT + lblP.getTextSize(), cy - r - 1.4f * s * u);
            cv.drawText(m, cx - tw / 2f, ly, lblP);
        }

        // 6. Scanning overlay: purple laser at the live price + pill.
        if (busy && livePx > 0) {
            float yL = yOf(livePx, lo, kY, plotB);
            cv.drawLine(plotL, yL, plotR, yL, stroke(0x336252E8, 7f * u));
            cv.drawLine(plotL, yL, plotR, yL, stroke(0x886252E8, 3f * u));
            cv.drawLine(plotL, yL, plotR, yL, stroke(C_PURPLE, 1.2f * u));
            Paint sp = tp(bold, 6.2f * s * u, C_PURPLE);
            String st = "\u2726 scanning \u00b7 candles \u2192 levels \u2192 setups";
            fitText(sp, st, plotR - plotL - 12f * u);
            float sw = sp.measureText(st) + 7f * s * u;
            float sh = sp.getTextSize() * 1.85f;
            float sx1 = plotL + (plotR - plotL - sw) / 2f;
            float sy1 = yL - sh - 4.5f * s * u;
            if (sy1 < plotT + 1f * u) sy1 = yL + 4.5f * s * u;
            cv.drawRoundRect(new RectF(sx1, sy1, sx1 + sw, sy1 + sh), 4f * s * u, 4f * s * u, fill(C_PURPLE_BG));
            cv.drawRoundRect(new RectF(sx1, sy1, sx1 + sw, sy1 + sh), 4f * s * u, 4f * s * u, stroke(C_PURPLE_EDGE, 0.8f * s * u));
            cv.drawText(st, sx1 + 3.5f * s * u, sy1 + sh * 0.70f, sp);
        }

        // 7. Live price dot (right edge of the plot), crisp in every state (v3.28: dot only).
        if (livePx > 0) {
            float yP = yOf(livePx, lo, kY, plotB);
            yP = clampF(yP, plotT, plotB);
            ChartDraw.drawLive(cv, plotR, u, s, yP);
        }

        // 8. Date axis (ET): bold day labels at 00:00, light time labels at 06:00 and 12:00.
        Paint pa = tp(med, 6.4f * s * u, C_MUTE);
        Paint pd = tp(bold, 6.6f * s * u, C_TXT);
        float base = chartB - 1.2f * s * u;
        for (int i = 0; i < n; i++) {
            ChartData.Candle c = cands.get(i);
            int[] et = ChartData.etParts(c.t);
            if (et[4] != 0 || !(et[3] == 0 || et[3] == 6 || et[3] == 12)) continue;
            boolean day = et[3] == 0;
            Paint p = day ? pd : pa;
            String lbl = day ? ChartData.dayLabel(c.t) : String.format(Locale.US, "%02d:00", et[3]);
            float w = p.measureText(lbl);
            float x = plotL + (i + 0.5f) * slot - w / 2f;
            if (x < 1f * u) x = 1f * u;
            if (x + w > plotR) x = plotR - w;
            cv.drawText(lbl, x, base, p);
        }

        // 9. Verdict strip.
        drawStrip(cv, W, stripT, stripB, s, u, res, busy, errOn ? err : "", bold, med);
        return bmp;
    }

    /** Candles to draw: the scan snapshot with a result (not while busy), else live candles of the time frame (last 72). */
    static List<ChartData.Candle> pickCandles(PatternData.Result res, List<ChartData.Candle> h1, boolean busy) {
        List<ChartData.Candle> out = new ArrayList<ChartData.Candle>();
        if (!busy && res != null && res.candles.size() >= 2) {
            out.addAll(res.candles);
            return out;
        }
        if (h1 != null) {
            int from = Math.max(0, h1.size() - PatternData.N_CANDLES);
            for (int i = from; i < h1.size(); i++) out.add(h1.get(i));
        }
        if (out.isEmpty() && res != null) out.addAll(res.candles);
        return out;
    }

    // ------------------------------------------------------------------ strip

    private static void drawStrip(Canvas cv, float W, float stripT, float stripB, float s, float u,
                                  PatternData.Result res, boolean busy, String err, Typeface bold, Typeface med) {
        float stripH = stripB - stripT;
        RectF r = new RectF(0.25f * u, stripT, W - 0.25f * u, stripB);
        cv.drawRoundRect(r, 3.5f * s * u, 3.5f * s * u, fill(C_STRIP));
        cv.drawRoundRect(r, 3.5f * s * u, 3.5f * s * u, stroke(C_SEP, 0.9f * s * u));

        if (busy) {
            messageStrip(cv, W, stripT, stripH, s, u, "\u2726 Agent is reading the chart\u2026", C_PURPLE,
                    "\u00b7 candles \u2192 levels \u2192 patterns \u2192\u2026", C_DIM, bold, med);
            return;
        }
        if (err != null && err.length() > 0) {
            messageStrip(cv, W, stripT, stripH, s, u, PatternData.errorLine(err), C_AMBER_TXT, "", C_DIM, bold, med);
            return;
        }
        if (res == null) {
            messageStrip(cv, W, stripT, stripH, s, u, "No scan yet", C_TXT,
                    "tap ANALYZE: the live agent reads this chart", C_DIM, bold, med);
            return;
        }
        if (!res.isSignal()) {
            noneStrip(cv, W, stripT, stripH, s, u, res, bold, med);
            return;
        }
        signalStrip(cv, W, stripT, stripH, s, u, res, bold, med);
    }

    private static void signalStrip(Canvas cv, float W, float stripT, float stripH, float s, float u,
                                    PatternData.Result res, Typeface bold, Typeface med) {
        boolean isL = PatternData.LONG.equals(res.bias);
        int col = isL ? C_GREEN : C_RED;
        float x = 3.5f * s * u;

        // Bias chip.
        Paint pc = tp(bold, 6.6f * s * u, 0xFFFFFFFF);
        String chipTxt = isL ? "\u25b2 LONG" : "\u25bc SHORT";
        float cw = pc.measureText(chipTxt) + 6.4f * s * u;
        float chH = Math.min(stripH - 4f * s * u, 12.5f * s * u);
        float chT = stripT + (stripH - chH) / 2f;
        cv.drawRoundRect(new RectF(x, chT, x + cw, chT + chH), 3f * s * u, 3f * s * u, fill(col));
        cv.drawText(chipTxt, x + 3.2f * s * u, chT + chH * 0.71f, pc);

        // Right block: big %, 10-segment bar, small label above the bar.
        int prob = res.prob != null ? Math.max(0, Math.min(100, res.prob.intValue())) : 0;
        Paint pp = tp(bold, 12.5f * s * u, col);
        String pct = prob + "%";
        float pctW = pp.measureText(pct);
        float pctR = W - 4f * s * u;
        float pctX = pctR - pctW;
        cv.drawText(pct, pctX, stripT + stripH * 0.68f, pp);

        float segW = 2.9f * s * u, segH = 4.2f * s * u, segG = 0.9f * s * u;
        float barW = 10f * segW + 9f * segG;
        float barR = pctX - 3.5f * s * u;
        float barL = barR - barW;
        float barB = stripT + stripH - 4.6f * s * u;
        float barT = barB - segH;
        Paint pFull = fill(col);
        Paint pEmpty = fill(C_EMPTY_SEG);
        int filled = PatternData.probSegments(prob);
        for (int i = 0; i < 10; i++) {
            float sx = barL + i * (segW + segG);
            cv.drawRoundRect(new RectF(sx, barT, sx + segW, barB), 0.9f * s * u, 0.9f * s * u, i < filled ? pFull : pEmpty);
        }
        Paint pl = tp(med, 5.7f * s * u, C_DIM);
        String lbl = PatternData.probLabel(res.record);
        fitText(pl, lbl, W * 0.50f);
        float lblW = pl.measureText(lbl);
        cv.drawText(lbl, barR - lblW, barT - 1.3f * s * u, pl);

        // Setup name between the chip and the right block.
        Paint ps = tp(bold, 9.2f * s * u, C_TXT);
        float setupX = x + cw + 3f * s * u;
        float rightL = Math.min(barL, barR - lblW);
        float maxW = Math.max(8f * u, rightL - 2.5f * s * u - setupX);
        String setup = ellipsize(ps, PatternData.setupLine(res), maxW);
        if (ps.measureText(setup) > maxW) fitText(ps, setup, maxW);
        cv.drawText(setup, setupX, stripT + stripH * 0.64f, ps);
    }

    private static void noneStrip(Canvas cv, float W, float stripT, float stripH, float s, float u,
                                  PatternData.Result res, Typeface bold, Typeface med) {
        float x = 3.5f * s * u;
        Paint pc = tp(bold, 6.6f * s * u, 0xFFFFFFFF);
        String chipTxt = "NO SETUP";
        float cw = pc.measureText(chipTxt) + 6.4f * s * u;
        float chH = Math.min(stripH - 4f * s * u, 12.5f * s * u);
        float chT = stripT + (stripH - chH) / 2f;
        cv.drawRoundRect(new RectF(x, chT, x + cw, chT + chH), 3f * s * u, 3f * s * u, fill(C_CHIP_GREY));
        cv.drawText(chipTxt, x + 3.2f * s * u, chT + chH * 0.71f, pc);

        Paint pr = tp(med, 6.6f * s * u, C_DIM);
        String rt = "no trade \u00b7 wait";
        float rtW = pr.measureText(rt);
        float rtX = W - 4f * s * u - rtW;
        float base = stripT + stripH * 0.64f;

        Paint ps = tp(bold, 9.0f * s * u, C_TXT);
        float setupX = x + cw + 3f * s * u;
        float maxW = Math.max(8f * u, rtX - 3f * s * u - setupX);
        String setup = ellipsize(ps, PatternData.setupLine(res), maxW);
        if (ps.measureText(setup) > maxW) fitText(ps, setup, maxW);
        cv.drawText(setup, setupX, base, ps);
        if (rtX > setupX + ps.measureText(setup) + 4f * u) cv.drawText(rt, rtX, base + 0.3f * s * u, pr);
    }

    private static void messageStrip(Canvas cv, float W, float stripT, float stripH, float s, float u,
                                     String t1, int c1, String t2, int c2, Typeface bold, Typeface med) {
        float x = 4f * s * u;
        float maxW = W - 2f * x;
        float s1 = 8.8f * s * u, s2 = 7.5f * s * u;
        Paint p1 = tp(bold, s1, c1);
        Paint p2 = tp(med, s2, c2);
        float sep = 3.5f * s * u;
        float w1 = p1.measureText(t1);
        float w2 = t2.length() > 0 ? p2.measureText(t2) + sep : 0f;
        float total = w1 + w2;
        if (total > maxW && total > 0) {
            float k = maxW / total;
            p1.setTextSize(Math.max(4f * s * u, s1 * k));
            p2.setTextSize(Math.max(4f * s * u, s2 * k));
            w1 = p1.measureText(t1);
        }
        float base = stripT + stripH * 0.64f;
        cv.drawText(t1, x, base, p1);
        if (t2.length() > 0) cv.drawText(t2, x + w1 + sep, base, p2);
    }

    // ------------------------------------------------------------------ helpers

    private static void drawLevel(Canvas cv, float x, float top, String l1, String l2, int col,
                                  float s1, float s2, float maxW, float u, Typeface bold, Typeface med) {
        Paint p1 = tp(bold, s1, col);
        fitText(p1, l1, maxW);
        Paint p2 = tp(med, s2, col);
        fitText(p2, l2, maxW);
        float b1 = top + p1.getTextSize() * 0.9f;
        cv.drawText(l1, x, b1, p1);
        cv.drawText(l2, x, b1 + p2.getTextSize() * 1.05f + 0.6f * u, p2);
    }

    static float yOf(double v, double lo, float kY, float plotB) {
        return ChartDraw.yOf(v, lo, kY, plotB);
    }

    private static float clampF(float v, float a, float b) {
        return v < a ? a : (v > b ? b : v);
    }

    private static Paint tp(Typeface tf, float sizePx, int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setTypeface(tf);
        p.setTextSize(Math.max(1f, sizePx));
        p.setColor(color);
        return p;
    }

    private static Paint fill(int color) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
        return p;
    }

    private static Paint stroke(int color, float w) {
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(Math.max(0.6f, w));
        p.setColor(color);
        return p;
    }

    /** Shrink a text paint until the text fits in maxW pixels. */
    private static void fitText(Paint p, String text, float maxW) {
        float w = p.measureText(text);
        if (w > maxW && w > 0 && maxW > 0) p.setTextSize(Math.max(4f, p.getTextSize() * maxW / w));
    }

    /** Cut the text and add an ellipsis when it is wider than maxW pixels. */
    private static String ellipsize(Paint p, String text, float maxW) {
        String t = text != null ? text : "";
        if (p.measureText(t) <= maxW) return t;
        while (t.length() > 1 && p.measureText(t + "\u2026") > maxW) t = t.substring(0, t.length() - 1);
        return t + "\u2026";
    }
}
