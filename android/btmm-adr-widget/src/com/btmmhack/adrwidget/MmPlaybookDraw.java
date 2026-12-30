package com.btmmhack.adrwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.PathEffect;
import android.graphics.RectF;
import android.graphics.Typeface;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Draws the next-session playbook schematic as a Bitmap for the MM Playbook
 * widget (RemoteViews cannot host a custom canvas view). Same drawing as the
 * guide page's "NEXT SESSION PLAYBOOK - SCHEMATIC PROJECTION" panel: dark plot
 * with ASIA / LONDON / NY time bands, gold projected Asia box, dashed bear and
 * bull cycle paths with dots, T1 / T2, PDH / PDL and ADR(14) rails, a left
 * price axis, a bottom UTC time axis and a right callout column with all level
 * labels (so labels never cover the paths). Small widgets get a compact mini
 * plot without text labels. Read only research schematic; no orders. Not
 * financial advice.
 */
final class MmPlaybookDraw {
    // v3.69: palette fields are set per render (dark violet theme or white theme).
    private static int C_BG = 0xFF15112A;
    private static int C_ASIA = 0x11F6C453;
    private static int C_LONDON = 0x0DFF8C5A;
    private static int C_NY = 0x0E2FD08B;
    private static int C_GRID = 0x0CFFFFFF;
    private static int C_AXIS = 0xD9A79FC8;
    private static int C_AXIS_UTC = 0xB08E86AC;
    private static int C_BAND = 0xB8AAC0DC;
    private static int C_BOX_FILL = 0x1AF6C453;
    private static int C_BOX_STROKE = 0xC7F6C453;
    private static int C_BOX_MID_DIM = 0x7AF6C453;
    private static int C_BOX_MID = 0xE6F6C453;
    private static int C_BOX_TEXT = 0xE6F6C453;
    private static int C_BEAR = 0xF2FF8FA3;
    private static int C_BULL = 0xF234D399;
    private static int C_DOT_BG = 0xFF15112A;
    private static int C_ADR_RAIL = 0x5A5FD3FF;
    private static int C_PD_RAIL = 0x52BECDE1;
    private static int C_PILL_BG = 0xE815112A;
    private static int C_PILL_BORDER = 0xB32A4568;
    private static int C_BOX_AXIS = 0xFFF6C453;
    private static int C_ADR_AXIS = 0xFF7DD9F7;
    private static int C_PD_AXIS = 0xFFC7D4E6;
    private static int C_BEAR_PILL_BG = 0xFF2A1418;
    private static int C_BEAR_PILL_BORDER = 0xFF6B2F39;
    private static int C_BEAR_PILL_TEXT = 0xFFFFB0B8;
    private static int C_BULL_PILL_BG = 0xFF0F2B20;
    private static int C_BULL_PILL_BORDER = 0xFF26614B;
    private static int C_BULL_PILL_TEXT = 0xFF8BEEC6;
    private static int C_DIVIDER = 0x1F2A4568;

    private MmPlaybookDraw() {}

    /** v3.69: selects the playbook schematic palette: dark violet theme or white theme. */
    private static void useTheme(boolean white) {
        if (white) {
            C_BG = 0xFFFFFFFF;
            C_ASIA = 0x14F6C453;
            C_LONDON = 0x10FF8C5A;
            C_NY = 0x102FD08B;
            C_GRID = 0xFFE6E0F2;
            C_AXIS = 0xFF6B6488;
            C_AXIS_UTC = 0xFF8A82A6;
            C_BAND = 0xFF6B6488;
            C_BOX_FILL = 0x24F6C453;
            C_BOX_STROKE = 0xC7D97706;
            C_BOX_MID_DIM = 0x80D97706;
            C_BOX_MID = 0xE6D97706;
            C_BOX_TEXT = 0xFFB45309;
            C_BEAR = 0xFFE11D48;
            C_BULL = 0xFF059669;
            C_DOT_BG = 0xFFFFFFFF;
            C_ADR_RAIL = 0x992563EB;
            C_PD_RAIL = 0x9994A3B8;
            C_PILL_BG = 0xF2F4F1FC;
            C_PILL_BORDER = 0xB3CFC6E8;
            C_BOX_AXIS = 0xFFB45309;
            C_ADR_AXIS = 0xFF0369A1;
            C_PD_AXIS = 0xFF5B5475;
            C_BEAR_PILL_BG = 0xFFFDECEF;
            C_BEAR_PILL_BORDER = 0xFFF3B4BE;
            C_BEAR_PILL_TEXT = 0xFFBE123C;
            C_BULL_PILL_BG = 0xFFE7F8F0;
            C_BULL_PILL_BORDER = 0xFF9ADBBF;
            C_BULL_PILL_TEXT = 0xFF047857;
            C_DIVIDER = 0x1FCFC6E8;
        } else {
            C_BG = 0xFF15112A;
            C_ASIA = 0x11F6C453;
            C_LONDON = 0x0DFF8C5A;
            C_NY = 0x0E2FD08B;
            C_GRID = 0x0CFFFFFF;
            C_AXIS = 0xD9A79FC8;
            C_AXIS_UTC = 0xB08E86AC;
            C_BAND = 0xB8AAC0DC;
            C_BOX_FILL = 0x1AF6C453;
            C_BOX_STROKE = 0xC7F6C453;
            C_BOX_MID_DIM = 0x7AF6C453;
            C_BOX_MID = 0xE6F6C453;
            C_BOX_TEXT = 0xE6F6C453;
            C_BEAR = 0xF2FF8FA3;
            C_BULL = 0xF234D399;
            C_DOT_BG = 0xFF15112A;
            C_ADR_RAIL = 0x5A5FD3FF;
            C_PD_RAIL = 0x52BECDE1;
            C_PILL_BG = 0xE815112A;
            C_PILL_BORDER = 0xB32A4568;
            C_BOX_AXIS = 0xFFF6C453;
            C_ADR_AXIS = 0xFF7DD9F7;
            C_PD_AXIS = 0xFFC7D4E6;
            C_BEAR_PILL_BG = 0xFF2A1418;
            C_BEAR_PILL_BORDER = 0xFF6B2F39;
            C_BEAR_PILL_TEXT = 0xFFFFB0B8;
            C_BULL_PILL_BG = 0xFF0F2B20;
            C_BULL_PILL_BORDER = 0xFF26614B;
            C_BULL_PILL_TEXT = 0xFF8BEEC6;
            C_DIVIDER = 0x1F2A4568;
        }
    }

    /** One labelled level pill in the right callout column. */
    private static final class Item {
        double px;
        float yy;
        float ya;
        String label;
        int color;
        int bg;
        int border;
        Item(double px, float yy, String label, int color) {
            this(px, yy, label, color, C_PILL_BG, C_PILL_BORDER);
        }
        Item(double px, float yy, String label, int color, int bg, int border) {
            this.px = px;
            this.yy = yy;
            this.label = label;
            this.color = color;
            this.bg = bg;
            this.border = border;
        }
    }

    /** Full schematic for the normal widget card. */
    static Bitmap render(MmPlaybook.Symbol s, int wPx, int hPx) {
        return render(s, wPx, hPx, false);
    }

    /** v3.69: full schematic with the theme switch (white = white theme). */
    static Bitmap render(MmPlaybook.Symbol s, int wPx, int hPx, boolean white) {
        useTheme(white);
        int bw = Math.max(40, wPx);
        int bh = Math.max(40, hPx);
        Bitmap bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        if (s == null || !s.next.valid()) {
            drawEmpty(cv, "No playbook data", bw, bh, bw / 270f);
            return bmp;
        }
        MmPlaybook.Next n = s.next;
        int dec = s.decimals;
        float u = bw / 270f; // pixel size of one design dp at the 270 dp card width
        if (u < 0.5f) u = 0.5f;
        // Plot: left 40u price axis, right 86u callout column, centre time plot (0-16h).
        float plotL = 40f * u;
        float plotR = bw - 86f * u;
        float plotT = 30f * u;
        float plotB = bh - 22f * u;
        if (plotR - plotL < 30f * u) plotR = plotL + 30f * u;
        if (plotR > bw - 40f * u) plotR = bw - 40f * u;
        if (plotB - plotT < 30f * u) {
            plotT = 18f * u;
            plotB = bh - 16f * u;
        }
        double[] rng = MmPlaybook.range(s);
        final double lo = rng[0], hi = rng[1];

        Typeface sansBold = Typeface.create(Typeface.DEFAULT, Typeface.BOLD);
        Typeface mono = Typeface.create(Typeface.MONOSPACE, Typeface.NORMAL);
        Typeface monoBold = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD);
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        Paint txt = new Paint(Paint.ANTI_ALIAS_FLAG);
        txt.setTypeface(mono);

        // Time bands: ASIA 00-07, LONDON 07-12:30, NY 13-16 UTC.
        fillBand(cv, fill, x(0, plotL, plotR), plotT, x(MmPlaybook.T7, plotL, plotR), plotB, C_ASIA);
        fillBand(cv, fill, x(MmPlaybook.T7, plotL, plotR), plotT, x(MmPlaybook.T1230, plotL, plotR), plotB, C_LONDON);
        fillBand(cv, fill, x(MmPlaybook.T13, plotL, plotR), plotT, x(MmPlaybook.T16, plotL, plotR), plotB, C_NY);
        txt.setTypeface(monoBold);
        txt.setTextSize(7.6f * u);
        txt.setColor(C_BAND);
        txt.setTextAlign(Paint.Align.LEFT);
        float bandY = plotT + 9.5f * u;
        cv.drawText("ASIA", x(0, plotL, plotR) + 4f * u, bandY, txt);
        cv.drawText("LONDON", x(MmPlaybook.T7, plotL, plotR) + 4f * u, bandY, txt);
        cv.drawText("NY", x(MmPlaybook.T13, plotL, plotR) + 4f * u, bandY, txt);

        // Vertical time grid every 2 hours; x-axis labels every 4 hours (00:00 ... 16:00 UTC).
        stroke.setStrokeWidth(1f);
        stroke.setColor(C_GRID);
        stroke.setPathEffect(null);
        for (int h = 0; h <= 16; h += 2) {
            float xx = x(h * 3600.0, plotL, plotR);
            cv.drawLine(xx, plotT, xx, plotB, stroke);
        }
        txt.setTypeface(monoBold);
        txt.setTextSize(6.9f * u);
        txt.setColor(C_AXIS);
        float xLabelY = plotB + 12.5f * u;
        for (int h = 0; h <= 16; h += 4) {
            String lab = (h < 10 ? "0" + h : String.valueOf(h)) + ":00";
            float xx = x(h * 3600.0, plotL, plotR);
            if (h == 0) {
                txt.setTextAlign(Paint.Align.LEFT);
                cv.drawText(lab, plotL, xLabelY, txt);
            } else if (h == 16) {
                txt.setTextAlign(Paint.Align.RIGHT);
                cv.drawText(lab, plotR, xLabelY, txt);
            } else {
                txt.setTextAlign(Paint.Align.CENTER);
                cv.drawText(lab, xx, xLabelY, txt);
            }
        }
        txt.setTextAlign(Paint.Align.LEFT);
        txt.setColor(C_AXIS_UTC);
        cv.drawText("UTC", plotR + 4f * u, xLabelY, txt);

        // Horizontal price grid (6 lines) + left price axis labels.
        txt.setTypeface(mono);
        int nY = 6;
        for (int i = 0; i <= nY; i++) {
            double px = hi - (hi - lo) * i / nY;
            float yy = y(px, lo, hi, plotT, plotB);
            stroke.setColor(C_GRID);
            cv.drawLine(plotL, yy, plotR, yy, stroke);
            txt.setTextSize(6.6f * u);
            txt.setColor(C_AXIS);
            txt.setTextAlign(Paint.Align.RIGHT);
            cv.drawText(MmPlaybook.fmtPx(px, dec), plotL - 3f * u, yy + 2.4f * u, txt);
        }

        // ADR(14) rails (+1x / -1x) and PDH / PDL rails.
        rail(cv, stroke, n.adrUp, lo, hi, plotL, plotR, plotT, plotB, C_ADR_RAIL, new DashPathEffect(new float[]{2f * u, 4f * u}, 0f), 1.1f * u);
        rail(cv, stroke, n.adrDn, lo, hi, plotL, plotR, plotT, plotB, C_ADR_RAIL, new DashPathEffect(new float[]{2f * u, 4f * u}, 0f), 1.1f * u);
        rail(cv, stroke, n.pdh, lo, hi, plotL, plotR, plotT, plotB, C_PD_RAIL, new DashPathEffect(new float[]{7f * u, 5f * u}, 0f), 1.1f * u);
        rail(cv, stroke, n.pdl, lo, hi, plotL, plotR, plotT, plotB, C_PD_RAIL, new DashPathEffect(new float[]{7f * u, 5f * u}, 0f), 1.1f * u);

        // Projected Asia box (00:00 - 07:00 UTC) with its gold mid line.
        float bx0 = x(0, plotL, plotR), bx1 = x(MmPlaybook.T7, plotL, plotR);
        float yh = y(n.boxH, lo, hi, plotT, plotB), yl = y(n.boxL, lo, hi, plotT, plotB);
        float yTopBox = Math.min(yh, yl), yBotBox = Math.max(yh, yl);
        fill.setColor(C_BOX_FILL);
        cv.drawRect(bx0, yTopBox, bx1, yBotBox, fill);
        stroke.setColor(C_BOX_STROKE);
        stroke.setStrokeWidth(1.2f * u);
        stroke.setPathEffect(new DashPathEffect(new float[]{5f * u, 4f * u}, 0f));
        cv.drawRect(bx0, yTopBox, bx1, yBotBox, stroke);
        float ym = y(n.boxM, lo, hi, plotT, plotB);
        stroke.setColor(C_BOX_MID_DIM);
        stroke.setStrokeWidth(1.0f * u);
        stroke.setPathEffect(new DashPathEffect(new float[]{2f * u, 4f * u}, 0f));
        cv.drawLine(bx0, ym, bx1, ym, stroke);
        stroke.setColor(C_BOX_MID);
        stroke.setStrokeWidth(2f * u);
        stroke.setPathEffect(new DashPathEffect(new float[]{5f * u, 4f * u}, 0f));
        cv.drawLine(bx0, ym, bx1, ym, stroke);
        stroke.setPathEffect(null);
        txt.setTypeface(monoBold);
        txt.setTextSize(6.7f * u);
        txt.setColor(C_BOX_TEXT);
        txt.setTextAlign(Paint.Align.LEFT);
        float boxLabelY = Math.max(plotT + 9.5f * u, ym - 8f * u);
        cv.drawText("PROJECTED BOX", bx0 + 4f * u, boxLabelY, txt);

        // Bear and bull cycle paths (dashed with dots and an arrow head).
        drawPath(cv, stroke, fill, MmPlaybook.bearPoints(n), lo, hi, plotL, plotR, plotT, plotB, C_BEAR, u, true);
        drawPath(cv, stroke, fill, MmPlaybook.bullPoints(n), lo, hi, plotL, plotR, plotT, plotB, C_BULL, u, true);

        // Subtle divider between the plot and the right callout column.
        stroke.setColor(C_DIVIDER);
        stroke.setStrokeWidth(1f);
        stroke.setPathEffect(null);
        cv.drawLine(plotR + 1.5f * u, plotT, plotR + 1.5f * u, plotB, stroke);

        // Right callout column: every level label, collision-stacked, never over the plot.
        List<Item> items = new ArrayList<Item>();
        if (!Double.isNaN(n.boxH)) items.add(new Item(n.boxH, y(n.boxH, lo, hi, plotT, plotB), "BOX H " + MmPlaybook.fmtPx(n.boxH, dec), C_BOX_AXIS));
        if (!Double.isNaN(n.boxL)) items.add(new Item(n.boxL, y(n.boxL, lo, hi, plotT, plotB), "BOX L " + MmPlaybook.fmtPx(n.boxL, dec), C_BOX_AXIS));
        if (!Double.isNaN(n.pdh)) items.add(new Item(n.pdh, y(n.pdh, lo, hi, plotT, plotB), "PDH " + MmPlaybook.fmtPx(n.pdh, dec), C_PD_AXIS));
        if (!Double.isNaN(n.pdl)) items.add(new Item(n.pdl, y(n.pdl, lo, hi, plotT, plotB), "PDL " + MmPlaybook.fmtPx(n.pdl, dec), C_PD_AXIS));
        if (!Double.isNaN(n.adrUp)) items.add(new Item(n.adrUp, y(n.adrUp, lo, hi, plotT, plotB), "ADR +1\u00d7 " + MmPlaybook.fmtPx(n.adrUp, dec), C_ADR_AXIS));
        if (!Double.isNaN(n.adrDn)) items.add(new Item(n.adrDn, y(n.adrDn, lo, hi, plotT, plotB), "ADR \u22121\u00d7 " + MmPlaybook.fmtPx(n.adrDn, dec), C_ADR_AXIS));
        if (!Double.isNaN(n.bull.t1)) items.add(new Item(n.bull.t1, y(n.bull.t1, lo, hi, plotT, plotB), "BULL T1 " + MmPlaybook.fmtPx(n.bull.t1, dec), C_BULL_PILL_TEXT, C_BULL_PILL_BG, C_BULL_PILL_BORDER));
        if (!Double.isNaN(n.bear.t1)) items.add(new Item(n.bear.t1, y(n.bear.t1, lo, hi, plotT, plotB), "BEAR T1 " + MmPlaybook.fmtPx(n.bear.t1, dec), C_BEAR_PILL_TEXT, C_BEAR_PILL_BG, C_BEAR_PILL_BORDER));

        Collections.sort(items, new Comparator<Item>() {
            @Override
            public int compare(Item a, Item b) {
                return Float.compare(a.yy, b.yy);
            }
        });
        // 6.6u fits the longest label (e.g. "ADR +1x 26,854.61") in the callout column;
        // a longer label shrinks a little more so it never leaves the card.
        float lvFont = 6.6f * u;
        float lvH = 13f * u;
        float lvPad = 3.4f * u;
        float gap = 14.5f * u;
        txt.setTypeface(monoBold);
        txt.setTextSize(lvFont);
        float prev = -1e9f;
        for (Item it : items) {
            it.ya = Math.max(it.yy, prev + gap);
            it.ya = Math.max(it.ya, plotT + lvH * 0.5f);
            prev = it.ya;
        }
        float lim = plotB - lvH * 0.5f;
        for (int i = items.size() - 1; i >= 0; i--) {
            Item it = items.get(i);
            if (it.ya > lim) it.ya = lim;
            lim = it.ya - gap;
        }
        float colRight = bw - 2f * u;
        float colLeft = plotR + 4f * u;
        float avail = Math.max(20f * u, colRight - colLeft);
        for (Item it : items) {
            txt.setTextSize(lvFont);
            float tw = txt.measureText(it.label);
            float fs = lvFont;
            if (tw + 2f * lvPad > avail) {
                fs = Math.max(5.2f * u, lvFont * (avail - 2f * lvPad) / Math.max(1f, tw));
                txt.setTextSize(fs);
                tw = txt.measureText(it.label);
            }
            float w = Math.min(avail, tw + 2f * lvPad);
            float left = colRight - w;
            pill(cv, txt, it.label, left, it.ya - lvH * 0.5f, w, lvH, fs, lvPad, it.bg, it.border, it.color, u);
        }
        return bmp;
    }

    /** Compact schematic for the small (mini) widget card: bands, box and both paths, no text. */
    static Bitmap renderMini(MmPlaybook.Symbol s, int wPx, int hPx) {
        return renderMini(s, wPx, hPx, false);
    }

    /** v3.69: mini schematic with the theme switch (white = white theme). */
    static Bitmap renderMini(MmPlaybook.Symbol s, int wPx, int hPx, boolean white) {
        useTheme(white);
        int bw = Math.max(24, wPx);
        int bh = Math.max(20, hPx);
        Bitmap bmp = Bitmap.createBitmap(bw, bh, Bitmap.Config.RGB_565);
        Canvas cv = new Canvas(bmp);
        cv.drawColor(C_BG);
        if (s == null || !s.next.valid()) {
            drawEmpty(cv, "No data", bw, bh, Math.max(0.8f, bw / 90f));
            return bmp;
        }
        MmPlaybook.Next n = s.next;
        float padX = Math.max(1.5f, bw * 0.025f);
        float padY = Math.max(1.5f, bh * 0.04f);
        float plotL = padX, plotR = bw - padX, plotT = padY, plotB = bh - padY;
        double[] rng = MmPlaybook.range(s);
        double lo = rng[0], hi = rng[1];
        float u = Math.max(0.6f, bw / 60f); // one design dp at the 1x1 mini card width
        Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
        fill.setStyle(Paint.Style.FILL);
        Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);
        stroke.setStyle(Paint.Style.STROKE);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);

        // Time bands.
        fillBand(cv, fill, x(0, plotL, plotR), plotT, x(MmPlaybook.T7, plotL, plotR), plotB, 0x2EF6C453);
        fillBand(cv, fill, x(MmPlaybook.T7, plotL, plotR), plotT, x(MmPlaybook.T1230, plotL, plotR), plotB, 0x22FF8C5A);
        fillBand(cv, fill, x(MmPlaybook.T13, plotL, plotR), plotT, x(MmPlaybook.T16, plotL, plotR), plotB, 0x262FD08B);
        // Rails: ADR and PDH / PDL.
        stroke.setStrokeWidth(Math.max(1f, 0.8f * u));
        stroke.setPathEffect(new DashPathEffect(new float[]{1.6f * u, 2.6f * u}, 0f));
        stroke.setColor(0x8C5FD3FF);
        drawRailMini(cv, stroke, n.adrUp, lo, hi, plotL, plotR, plotT, plotB);
        drawRailMini(cv, stroke, n.adrDn, lo, hi, plotL, plotR, plotT, plotB);
        stroke.setPathEffect(new DashPathEffect(new float[]{4f * u, 3f * u}, 0f));
        stroke.setColor(0x80BECDE1);
        drawRailMini(cv, stroke, n.pdh, lo, hi, plotL, plotR, plotT, plotB);
        drawRailMini(cv, stroke, n.pdl, lo, hi, plotL, plotR, plotT, plotB);
        stroke.setPathEffect(null);

        // Projected box.
        float bx0 = x(0, plotL, plotR), bx1 = x(MmPlaybook.T7, plotL, plotR);
        float yh = y(n.boxH, lo, hi, plotT, plotB), yl = y(n.boxL, lo, hi, plotT, plotB);
        fill.setColor(0x50F6C453);
        cv.drawRect(bx0, Math.min(yh, yl), bx1, Math.max(yh, yl), fill);
        stroke.setStrokeWidth(Math.max(1f, 1.0f * u));
        stroke.setColor(0xD9F6C453);
        stroke.setPathEffect(new DashPathEffect(new float[]{3f * u, 2.4f * u}, 0f));
        cv.drawRect(bx0, Math.min(yh, yl), bx1, Math.max(yh, yl), stroke);
        stroke.setPathEffect(null);

        drawPath(cv, stroke, fill, MmPlaybook.bearPoints(n), lo, hi, plotL, plotR, plotT, plotB, C_BEAR, u, false);
        drawPath(cv, stroke, fill, MmPlaybook.bullPoints(n), lo, hi, plotL, plotR, plotT, plotB, C_BULL, u, false);
        return bmp;
    }

    private static float x(double relSec, float plotL, float plotR) {
        return (float) MmPlaybook.chartX(relSec, plotL, plotR);
    }

    private static float y(double price, double lo, double hi, float plotT, float plotB) {
        return (float) MmPlaybook.chartY(price, lo, hi, plotT, plotB);
    }

    private static void fillBand(Canvas cv, Paint fill, float x0, float y0, float x1, float y1, int color) {
        fill.setColor(color);
        cv.drawRect(x0, y0, x1, y1, fill);
    }

    private static void rail(Canvas cv, Paint stroke, double price, double lo, double hi,
                             float plotL, float plotR, float plotT, float plotB,
                             int color, PathEffect dash, float width) {
        if (Double.isNaN(price) || price < lo || price > hi) return;
        float yy = y(price, lo, hi, plotT, plotB);
        stroke.setColor(color);
        stroke.setStrokeWidth(width);
        stroke.setPathEffect(dash);
        cv.drawLine(plotL, yy, plotR, yy, stroke);
        stroke.setPathEffect(null);
    }

    private static void drawRailMini(Canvas cv, Paint stroke, double price, double lo, double hi,
                                     float plotL, float plotR, float plotT, float plotB) {
        if (Double.isNaN(price) || price < lo || price > hi) return;
        float yy = y(price, lo, hi, plotT, plotB);
        cv.drawLine(plotL, yy, plotR, yy, stroke);
    }

    /** Dashed scenario path with dot markers and an arrow head on the last leg. */
    private static void drawPath(Canvas cv, Paint stroke, Paint fill, List<double[]> pts,
                                 double lo, double hi, float plotL, float plotR, float plotT, float plotB,
                                 int color, float u, boolean labels) {
        int count = pts.size();
        if (count < 2) return;
        stroke.setColor(color);
        stroke.setStrokeWidth((labels ? 2.2f : 1.7f) * u);
        stroke.setStrokeCap(Paint.Cap.ROUND);
        stroke.setStrokeJoin(Paint.Join.ROUND);
        stroke.setPathEffect(new DashPathEffect(new float[]{(labels ? 6f : 3.2f) * u, (labels ? 5f : 2.8f) * u}, 0f));
        android.graphics.Path path = new android.graphics.Path();
        float[] xs = new float[count], ys = new float[count];
        for (int i = 0; i < count; i++) {
            xs[i] = x(pts.get(i)[0], plotL, plotR);
            ys[i] = y(pts.get(i)[1], lo, hi, plotT, plotB);
            if (i == 0) path.moveTo(xs[i], ys[i]);
            else path.lineTo(xs[i], ys[i]);
        }
        cv.drawPath(path, stroke);
        stroke.setPathEffect(null);
        float dotR = (labels ? 2.7f : 1.9f) * u;
        for (int i = 0; i < count; i++) {
            fill.setColor(C_DOT_BG);
            cv.drawCircle(xs[i], ys[i], dotR, fill);
            stroke.setColor(color);
            stroke.setStrokeWidth((labels ? 1.5f : 1.2f) * u);
            cv.drawCircle(xs[i], ys[i], dotR, stroke);
        }
        // Arrow head at the T2 end point.
        float ax = xs[count - 1], ay = ys[count - 1];
        float px = xs[count - 2], py = ys[count - 2];
        float dx = ax - px, dy = ay - py;
        float len = (float) Math.sqrt(dx * dx + dy * dy);
        if (len > 0.001f) {
            dx /= len;
            dy /= len;
            float ah = (labels ? 6f : 4.2f) * u;
            float ang = (float) Math.toRadians(26.0);
            float cs = (float) Math.cos(ang), sn = (float) Math.sin(ang);
            stroke.setColor(color);
            stroke.setStrokeWidth((labels ? 1.9f : 1.5f) * u);
            cv.drawLine(ax, ay, ax - (dx * cs - dy * sn) * ah, ay - (dx * sn + dy * cs) * ah, stroke);
            cv.drawLine(ax, ay, ax - (dx * cs + dy * sn) * ah, ay - (-dx * sn + dy * cs) * ah, stroke);
        }
    }

    /** One rounded label pill with text. */
    private static void pill(Canvas cv, Paint txt, String label, float left, float top, float w, float h,
                             float fontSize, float padX, int bg, int border, int fg, float u) {
        RectF r = new RectF(left, top, left + w, top + h);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setStyle(Paint.Style.FILL);
        p.setColor(bg);
        cv.drawRoundRect(r, 3f * u, 3f * u, p);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(Math.max(1f, 0.9f * u));
        p.setColor(border);
        cv.drawRoundRect(r, 3f * u, 3f * u, p);
        txt.setTypeface(Typeface.create(Typeface.MONOSPACE, Typeface.BOLD));
        txt.setTextSize(fontSize);
        txt.setColor(fg);
        txt.setTextAlign(Paint.Align.LEFT);
        float base = top + h * 0.5f + fontSize * 0.36f;
        cv.drawText(label, left + padX, base, txt);
    }

    private static void drawEmpty(Canvas cv, String msg, int w, int h, float u) {
        Paint txt = new Paint(Paint.ANTI_ALIAS_FLAG);
        txt.setColor(C_AXIS);
        txt.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        txt.setTextSize(Math.max(9f, 9f * u));
        txt.setTextAlign(Paint.Align.CENTER);
        cv.drawText(msg, w / 2f, h / 2f + txt.getTextSize() * 0.35f, txt);
    }
}
