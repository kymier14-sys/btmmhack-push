package com.btmmhack.adrwidget;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * AI Desk overlay button (v3.34): builds the Option B overlay views in code.
 * The gradient sparkle pill (32 x 56 dp), the Option 2 category menu (4 rows
 * since v3.83: AI DESK, DASHBOARDS, TRADE, HIDE TABS / SHOW TABS), the light Option B AI Desk panel
 * (ASK, tiles, chips, live strip), the DASHBOARDS panel (v3.48: grouped tiles
 * — TRADING, BRIEFING, RECORDS & TOOLS) and the TRADE panel views (v3.52,
 * TradePanelOverlay: compact market-order ticket on the E8 SIM account). Taps call back into
 * AiDeskService (taps go to the phone server tap log, pages open in the
 * browser). Research UI only: not financial advice.
 */
final class AiDeskOverlay {
    // Palette (same as the preview drawing: shots/preview_ai_desk_overlay_options.png).
    static final int[] GRAD = { 0xFF4285F4, 0xFF9B5DE5, 0xFFD96570 }; // blue -> purple -> pink
    static final int INK = 0xFF14213A;
    static final int GREY = 0xFF6B7A94;
    static final int WHITE = 0xFFFFFFFF;
    static final int NAVY = 0xFF111E34;
    static final int NAVY_2 = 0xFF1B2C4A;
    static final int NAVY_LINE = 0xFF243A60;
    static final int NAVY_TX = 0xFFD6E0EE;
    static final int NAVY_DIM = 0xFF8C9CB4;
    static final int LAV = 0xFFF7F5FF;
    static final int LAV_EDGE = 0xFFDBD5F6;
    static final int PURPLE = 0xFF6252E8;
    static final int PURPLE_DK = 0xFF4638BE;
    static final int BLUE = 0xFF2E7BD6;
    static final int GREEN_IC = 0xFF1E9658;
    static final int BLUE_BG = 0xFFE8F0FE;
    static final int GREEN_BG = 0xFFE6F6EE;
    static final int PURPLE_BG = 0xFFF3E8FD;
    static final int PURPLE_IC = 0xFF5E4ED2;
    static final int AMBER_BG = 0xFFFEF3DC;
    static final int AMBER_IC = 0xFFBE8210;
    static final int ROSE_BG = 0xFFFDE8F1;
    static final int ROSE_IC = 0xFFC84682;
    static final int GREEN_DOT = 0xFF58D696;

    private AiDeskOverlay() {}

    /** Two live strip text lines inside a card; the service fills them from GET /api/desk/state. */
    static final class Strip {
        TextView l1;
        TextView l2;

        void set(String a, String b) {
            if (l1 != null) l1.setText(a);
            if (l2 != null) l2.setText(b);
        }
    }

    // ---------- small helpers ----------

    static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    static GradientDrawable box(int fill, float radiusDp, float strokeDp, int strokeCol, Context c) {
        GradientDrawable g = new GradientDrawable();
        g.setShape(GradientDrawable.RECTANGLE);
        g.setColor(fill);
        g.setCornerRadius(dp(c, radiusDp));
        if (strokeDp > 0) g.setStroke(Math.max(1, dp(c, strokeDp)), strokeCol);
        return g;
    }

    static GradientDrawable grad(Context c, float radiusDp) {
        GradientDrawable g = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, GRAD);
        g.setShape(GradientDrawable.RECTANGLE);
        g.setCornerRadius(dp(c, radiusDp));
        return g;
    }

    static TextView tv(Context c, String s, float sp, int col, boolean bold) {
        TextView t = new TextView(c);
        t.setText(s);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        t.setTextColor(col);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setIncludeFontPadding(false);
        return t;
    }

    private static LinearLayout.LayoutParams llp(Context c, float wDp, float hDp, float lDp, float tDp, float rDp, float bDp) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(
                wDp < 0 ? (int) wDp : dp(c, wDp), hDp < 0 ? (int) hDp : dp(c, hDp));
        p.setMargins(dp(c, lDp), dp(c, tDp), dp(c, rDp), dp(c, bDp));
        return p;
    }

    private static LinearLayout.LayoutParams weightLp(Context c, float wWeight, float hDp, float lDp, float tDp) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(0, hDp < 0 ? (int) hDp : dp(c, hDp), wWeight);
        p.setMargins(dp(c, lDp), dp(c, tDp), 0, 0);
        return p;
    }

    private static FrameLayout.LayoutParams flp(int w, int h, int gravity) {
        return new FrameLayout.LayoutParams(w, h, gravity);
    }

    // ---------- pill view (Option B gradient pill; v3.43: BTMM logo in white, "BTMM" / "Desk", breathing dot) ----------

    /**
     * The floating overlay button: 32 x 56 dp, gradient blue -> purple -> pink, the BTMM logo in
     * white, "BTMM" / "Desk", and a very small white dot with a slow radar / breathing ring
     * (one cycle 6 s, redrawn every 40 ms while attached).
     */
    static final class PillView extends View {
        private final GradientDrawable bg;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float d;
        private final Drawable logo;
        private boolean animOn = true;

        PillView(Context c) {
            super(c);
            d = c.getResources().getDisplayMetrics().density;
            bg = new GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, GRAD);
            bg.setShape(GradientDrawable.RECTANGLE);
            bg.setCornerRadii(AiDesk.pillRadii("R", 16f * d));
            Drawable lg = null;
            try {
                lg = c.getResources().getDrawable(R.drawable.ic_desk_logo_white);
            } catch (Exception ignored) {
            }
            logo = lg;
            setContentDescription("AI Desk button");
        }

        /** Docked edge: square corners at the screen edge, round inner corners (edge panel handle look). */
        void setDockSide(String side) {
            bg.setCornerRadii(AiDesk.pillRadii(side, 16f * d));
            invalidate();
        }

        @Override
        protected void onAttachedToWindow() {
            super.onAttachedToWindow();
            animOn = true;
            postInvalidateDelayed(40L);
        }

        @Override
        protected void onDetachedFromWindow() {
            animOn = false;
            super.onDetachedFromWindow();
        }

        @Override
        protected void onDraw(Canvas cv) {
            int w = getWidth();
            int h = getHeight();
            bg.setBounds(0, 0, w, h);
            bg.draw(cv);
            float s = h / (56f * d);
            p.setShader(null);
            // v3.43: the BTMM logo in white (no badge) in place of the sparkle.
            int iw = Math.round(21f * d * s);
            int ih = Math.round(iw * 68f / 78f);
            int il = (w - iw) / 2;
            int it = Math.round(7f * d * s);
            if (logo != null) {
                logo.setBounds(il, it, il + iw, it + ih);
                logo.draw(cv);
            }
            // v3.43: very small white dot + faint radar ring, slow breathing (one cycle 6 s).
            long t = SystemClock.uptimeMillis();
            float phase = (t % 6000L) / 6000f;
            float cx = 8.5f * d * s;
            float cy = 9.5f * d * s;
            float rDot = 1.6f * d * s;
            float ringR = rDot + (5.5f * d * s - rDot) * phase;
            int ringA = Math.round(90f * (1f - phase));
            int dotA = Math.round(255f * (0.62f + 0.38f * (0.5f + 0.5f * (float) Math.cos(2 * Math.PI * phase))));
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth(Math.max(1f, 0.8f * d * s));
            p.setColor(Color.argb(ringA, 255, 255, 255));
            cv.drawCircle(cx, cy, ringR, p);
            p.setStyle(Paint.Style.FILL);
            p.setColor(Color.argb(dotA, 255, 255, 255));
            cv.drawCircle(cx, cy, rDot, p);
            p.setStrokeWidth(0f);
            p.setTextAlign(Paint.Align.CENTER);
            p.setTypeface(Typeface.DEFAULT_BOLD);
            p.setTextSize(8.4f * d * s);
            p.setColor(Color.WHITE);
            cv.drawText("BTMM", w / 2f, 36.5f * d * s, p);
            p.setTypeface(Typeface.DEFAULT);
            p.setTextSize(6.2f * d * s);
            p.setColor(0xFFEEF0FF);
            cv.drawText("Desk", w / 2f, 45.5f * d * s, p);
            if (animOn && isAttachedToWindow()) postInvalidateDelayed(40L);
        }
    }

    static View buildPill(Context c) {
        PillView v = new PillView(c);
        v.setLayoutParams(new FrameLayout.LayoutParams(dp(c, 32), dp(c, 56)));
        return v;
    }

    // ---------- drawn parts: sparkle, chevron, icons ----------

    static void spark(Canvas cv, float cx, float cy, float r, Paint p) {
        Path path = new Path();
        float k = r * 0.16f;
        path.moveTo(cx, cy - r);
        path.quadTo(cx + k, cy - k, cx + r, cy);
        path.quadTo(cx + k, cy + k, cx, cy + r);
        path.quadTo(cx - k, cy + k, cx - r, cy);
        path.quadTo(cx - k, cy - k, cx, cy - r);
        path.close();
        cv.drawPath(path, p);
    }

    static final class SparkView extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int color;
        private final boolean gradient;

        SparkView(Context c, int color, boolean gradient) {
            super(c);
            this.color = color;
            this.gradient = gradient;
        }

        @Override
        protected void onDraw(Canvas cv) {
            float w = getWidth();
            float h = getHeight();
            float r = Math.min(w, h) * 0.48f;
            p.setShader(null);
            if (gradient) p.setShader(new LinearGradient(0, 0, w, h, GRAD, null, Shader.TileMode.CLAMP));
            else p.setColor(color);
            spark(cv, w / 2f, h / 2f, r, p);
        }
    }

    /** Chevron drawn with two lines (Roboto has no arrow glyphs we can trust). dir: 1 = right, -1 = left. */
    static final class ChevronView extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int dir;

        ChevronView(Context c, int dir, int color) {
            super(c);
            this.dir = dir;
            float d = c.getResources().getDisplayMetrics().density;
            p.setColor(color);
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            p.setStrokeWidth(Math.max(2f, 1.6f * d));
        }

        @Override
        protected void onDraw(Canvas cv) {
            float w = getWidth();
            float h = getHeight();
            float x0 = dir > 0 ? w * 0.28f : w * 0.72f;
            float x1 = dir > 0 ? w * 0.74f : w * 0.26f;
            Path path = new Path();
            path.moveTo(x0, h * 0.14f);
            path.lineTo(x1, h * 0.5f);
            path.lineTo(x0, h * 0.86f);
            cv.drawPath(path, p);
        }
    }

    /** Small line icons (screen, candles, mic, live bars, camera, gallery, file, grid). */
    static final class IconView extends View {
        static final int K_SCREEN = 1;
        static final int K_CHART = 2;
        static final int K_MIC = 3;
        static final int K_LIVE = 4;
        static final int K_CAMERA = 5;
        static final int K_GALLERY = 6;
        static final int K_FILE = 7;
        static final int K_GRID = 8;
        static final int K_TRADE = 9;

        private final Paint st = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint fl = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int kind;

        IconView(Context c, int kind, int color) {
            super(c);
            this.kind = kind;
            float d = c.getResources().getDisplayMetrics().density;
            st.setColor(color);
            st.setStyle(Paint.Style.STROKE);
            st.setStrokeWidth(1.5f * d);
            st.setStrokeCap(Paint.Cap.ROUND);
            st.setStrokeJoin(Paint.Join.ROUND);
            fl.setColor(color);
            fl.setStyle(Paint.Style.FILL);
        }

        @Override
        protected void onDraw(Canvas cv) {
            float w = getWidth();
            float h = getHeight();
            float s = Math.min(w, h);
            cv.save();
            cv.translate((w - s) / 2f, (h - s) / 2f);
            switch (kind) {
                case K_SCREEN:
                    cv.drawRoundRect(new RectF(0.10f * s, 0.20f * s, 0.90f * s, 0.80f * s), 0.12f * s, 0.12f * s, st);
                    cv.drawLine(0.28f * s, 0.44f * s, 0.72f * s, 0.44f * s, st);
                    cv.drawLine(0.28f * s, 0.60f * s, 0.56f * s, 0.60f * s, st);
                    break;
                case K_CHART:
                    cv.drawLine(0.35f * s, 0.10f * s, 0.35f * s, 0.68f * s, st);
                    cv.drawRoundRect(new RectF(0.25f * s, 0.24f * s, 0.45f * s, 0.54f * s), 0.04f * s, 0.04f * s, fl);
                    cv.drawLine(0.65f * s, 0.28f * s, 0.65f * s, 0.90f * s, st);
                    cv.drawRoundRect(new RectF(0.55f * s, 0.42f * s, 0.75f * s, 0.74f * s), 0.04f * s, 0.04f * s, fl);
                    break;
                case K_MIC:
                    cv.drawRoundRect(new RectF(0.36f * s, 0.06f * s, 0.64f * s, 0.52f * s), 0.14f * s, 0.14f * s, fl);
                    cv.drawArc(new RectF(0.22f * s, 0.24f * s, 0.78f * s, 0.70f * s), 0f, 180f, false, st);
                    cv.drawLine(0.50f * s, 0.70f * s, 0.50f * s, 0.88f * s, st);
                    cv.drawLine(0.34f * s, 0.90f * s, 0.66f * s, 0.90f * s, st);
                    break;
                case K_LIVE: {
                    Paint bars = new Paint(st);
                    bars.setStrokeWidth(2f * getResources().getDisplayMetrics().density);
                    cv.drawLine(0.20f * s, 0.38f * s, 0.20f * s, 0.62f * s, bars);
                    cv.drawLine(0.40f * s, 0.20f * s, 0.40f * s, 0.80f * s, bars);
                    cv.drawLine(0.60f * s, 0.32f * s, 0.60f * s, 0.68f * s, bars);
                    cv.drawLine(0.80f * s, 0.14f * s, 0.80f * s, 0.86f * s, bars);
                    break;
                }
                case K_CAMERA:
                    cv.drawRoundRect(new RectF(0.08f * s, 0.28f * s, 0.92f * s, 0.84f * s), 0.12f * s, 0.12f * s, st);
                    cv.drawCircle(0.50f * s, 0.56f * s, 0.17f * s, st);
                    cv.drawRoundRect(new RectF(0.34f * s, 0.14f * s, 0.56f * s, 0.29f * s), 0.04f * s, 0.04f * s, fl);
                    break;
                case K_GALLERY: {
                    cv.drawRoundRect(new RectF(0.08f * s, 0.16f * s, 0.92f * s, 0.84f * s), 0.12f * s, 0.12f * s, st);
                    Path mp = new Path();
                    mp.moveTo(0.16f * s, 0.74f * s);
                    mp.lineTo(0.40f * s, 0.46f * s);
                    mp.lineTo(0.56f * s, 0.62f * s);
                    mp.lineTo(0.66f * s, 0.52f * s);
                    mp.lineTo(0.84f * s, 0.74f * s);
                    cv.drawPath(mp, st);
                    cv.drawCircle(0.66f * s, 0.36f * s, 0.07f * s, fl);
                    break;
                }
                case K_FILE: {
                    Path fp = new Path();
                    fp.moveTo(0.22f * s, 0.08f * s);
                    fp.lineTo(0.62f * s, 0.08f * s);
                    fp.lineTo(0.80f * s, 0.26f * s);
                    fp.lineTo(0.80f * s, 0.92f * s);
                    fp.lineTo(0.22f * s, 0.92f * s);
                    fp.close();
                    cv.drawPath(fp, st);
                    Path fold = new Path();
                    fold.moveTo(0.62f * s, 0.08f * s);
                    fold.lineTo(0.62f * s, 0.26f * s);
                    fold.lineTo(0.80f * s, 0.26f * s);
                    cv.drawPath(fold, st);
                    break;
                }
                case K_GRID: {
                    float g = 0.39f * s;
                    float gap = 0.14f * s;
                    float x0 = 0.09f * s;
                    float y0 = 0.09f * s;
                    for (int i = 0; i < 2; i++) {
                        for (int j = 0; j < 2; j++) {
                            float l = x0 + j * (g + gap);
                            float t = y0 + i * (g + gap);
                            cv.drawRoundRect(new RectF(l, t, l + g, t + g), 0.06f * s, 0.06f * s, fl);
                        }
                    }
                    break;
                }
                case K_TRADE: {
                    // TRADE row (v3.52): one up arrow and one down arrow.
                    Paint bars = new Paint(st);
                    bars.setStrokeWidth(1.7f * getResources().getDisplayMetrics().density);
                    Path up = new Path();
                    up.moveTo(0.30f * s, 0.86f * s);
                    up.lineTo(0.30f * s, 0.14f * s);
                    up.moveTo(0.14f * s, 0.34f * s);
                    up.lineTo(0.30f * s, 0.14f * s);
                    up.lineTo(0.46f * s, 0.34f * s);
                    cv.drawPath(up, bars);
                    Path dn = new Path();
                    dn.moveTo(0.70f * s, 0.14f * s);
                    dn.lineTo(0.70f * s, 0.86f * s);
                    dn.moveTo(0.54f * s, 0.66f * s);
                    dn.lineTo(0.70f * s, 0.86f * s);
                    dn.lineTo(0.86f * s, 0.66f * s);
                    cv.drawPath(dn, bars);
                    break;
                }
                default:
                    break;
            }
            cv.restore();
        }
    }

    // ---------- category menu (Option 2: four rows, AI DESK, DASHBOARDS, TRADE and HIDE / SHOW TABS) ----------

    /**
     * Category card (200 dp wide, dark) with the small round X above its top
     * corner (hide until the app opens). Four rows since v3.83: AI DESK,
     * DASHBOARDS, TRADE (market order \u00b7 SIM) and HIDE TABS / SHOW TABS
     * (hide or show all floating screen tabs at once; the slots stay on).
     */
    static View buildCategory(AiDeskService svc, View.OnClickListener onHide) {
        Context c = svc;
        LinearLayout wrap = new LinearLayout(c);
        wrap.setOrientation(LinearLayout.VERTICAL);
        wrap.setLayoutParams(new FrameLayout.LayoutParams(dp(c, 200), LinearLayout.LayoutParams.WRAP_CONTENT));

        FrameLayout xrow = new FrameLayout(c);
        TextView x = new TextView(c);
        x.setText("\u00d7");
        x.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17f);
        x.setTextColor(WHITE);
        x.setTypeface(Typeface.DEFAULT_BOLD);
        x.setGravity(Gravity.CENTER);
        x.setIncludeFontPadding(false);
        x.setBackground(box(0xFF2A3F66, 12f, 1f, 0xFF3C5684, c));
        x.setContentDescription("Hide AI Desk button");
        x.setOnClickListener(onHide);
        FrameLayout.LayoutParams xlp = new FrameLayout.LayoutParams(dp(c, 26), dp(c, 26), Gravity.END | Gravity.CENTER_VERTICAL);
        xlp.rightMargin = dp(c, 2);
        xrow.addView(x, xlp);
        wrap.addView(xrow, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(c, 30)));

        LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(box(NAVY, 16f, 1f, NAVY_LINE, c));
        card.setPadding(dp(c, 6), dp(c, 6), dp(c, 6), dp(c, 6));

        card.addView(catRow(c, "AI DESK", "ask \u00b7 tiles", IconView.K_GRID, 0, 0, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onCategory("ai");
            }
        }));
        card.addView(catRow(c, "DASHBOARDS", "7 pages", IconView.K_GRID, 1, 4, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onCategory("dash");
            }
        }));
        card.addView(catRow(c, "TRADE", "market order \u00b7 SIM", IconView.K_TRADE, 2, 4, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onCategory("trade");
            }
        }));
        // v3.83: hide / show every floating screen tab at once, like the X hides the AI Desk button.
        card.addView(catRow(c, WidgetOverlay.tabsToggleLabel(WidgetOverlayService.isHidden(svc)), "screen-edge tabs", IconView.K_SCREEN, 0, 4, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onToggleOverlayTabs();
            }
        }));
        wrap.addView(card, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        return wrap;
    }

    private static View catRow(Context c, String title, String sub, int iconKind, int tileKind, int topDp, View.OnClickListener l) {
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(box(NAVY_2, 12f, 1f, NAVY_LINE, c));
        row.setPadding(dp(c, 6), 0, dp(c, 8), 0);
        row.setClickable(true);
        row.setOnClickListener(l);

        FrameLayout tile = new FrameLayout(c);
        if (tileKind == 0) tile.setBackground(grad(c, 10f));
        else if (tileKind == 1) tile.setBackground(box(PURPLE, 10f, 0, 0, c));
        else tile.setBackground(box(GREEN_IC, 10f, 0, 0, c));
        View icon = tileKind == 0 ? new SparkView(c, WHITE, false) : new IconView(c, iconKind, WHITE);
        tile.addView(icon, flp(dp(c, 19), dp(c, 18), Gravity.CENTER));
        row.addView(tile, new LinearLayout.LayoutParams(dp(c, 38), dp(c, 38)));

        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(c, 10), 0, 0, 0);
        col.addView(tv(c, title, 13f, 0xFFE6EDF6, true));
        col.addView(tv(c, sub, 10.5f, 0xFF8AA0BD, false), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 2, 0, 0));
        row.addView(col, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f));

        row.addView(new ChevronView(c, 1, 0xFFE6EDF6), new LinearLayout.LayoutParams(dp(c, 8), dp(c, 14)));
        row.setLayoutParams(llp(c, LinearLayout.LayoutParams.MATCH_PARENT, 56, 0, topDp, 0, 0));
        return row;
    }

    // ---------- AI Desk panel (Option B light card) ----------

    /** AI Desk panel: lavender 250 dp card, ASK pill, 2 x 2 tiles, chips, live strip. Fills strip.l1 / strip.l2. */
    static View buildAiPanel(AiDeskService svc, Strip strip) {
        Context c = svc;
        LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(box(LAV, 18f, 1f, LAV_EDGE, c));
        card.setPadding(dp(c, 10), dp(c, 8), dp(c, 10), dp(c, 8));
        card.setLayoutParams(new FrameLayout.LayoutParams(dp(c, 250), LinearLayout.LayoutParams.WRAP_CONTENT));

        // top row: BACK pill, purple sparkle, AI DESK
        LinearLayout top = new LinearLayout(c);
        top.setOrientation(LinearLayout.HORIZONTAL);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.addView(backPill(c, svc));
        FrameLayout sp = new FrameLayout(c);
        sp.addView(new SparkView(c, PURPLE, false), flp(dp(c, 12), dp(c, 12), Gravity.CENTER));
        top.addView(sp, llp(c, 14, 14, 8, 0, 0, 0));
        top.addView(tv(c, "AI DESK", 11.5f, INK, true), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 4, 0, 0, 0));
        // v3.55: SETTINGS pill on the top row opens the app Settings screen.
        View topSpacer = new View(c);
        top.addView(topSpacer, new LinearLayout.LayoutParams(0, 1, 1f));
        TextView setPill = tv(c, "SETTINGS", 7.4f, PURPLE_DK, true);
        setPill.setLetterSpacing(0.03f);
        setPill.setPadding(dp(c, 7), dp(c, 4), dp(c, 7), dp(c, 4));
        setPill.setBackground(box(0xFFFFFFFF, 9f, 1f, LAV_EDGE, c));
        setPill.setClickable(true);
        setPill.setContentDescription("AI Desk settings");
        setPill.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onSettings();
            }
        });
        top.addView(setPill);
        card.addView(top, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, 22, 0, 0, 0, 0));

        // body: ASK pill on the left, tiles + chips on the right
        LinearLayout body = new LinearLayout(c);
        body.setOrientation(LinearLayout.HORIZONTAL);

        FrameLayout ask = new FrameLayout(c);
        ask.setBackground(grad(c, 23.5f));
        ask.setClickable(true);
        ask.setContentDescription("ASK: open the AI Desk chat page");
        ask.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onDesk(false);
            }
        });
        LinearLayout ac = new LinearLayout(c);
        ac.setOrientation(LinearLayout.VERTICAL);
        ac.setGravity(Gravity.CENTER_HORIZONTAL);
        ac.addView(new SparkView(c, WHITE, false), new LinearLayout.LayoutParams(dp(c, 18), dp(c, 18)));
        ac.addView(tv(c, "ASK", 11f, WHITE, true), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 2, 0, 0));
        ac.addView(tv(c, "type or talk", 7f, 0xFFEEF0FF, false), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 1, 0, 0));
        FrameLayout mic = new FrameLayout(c);
        mic.setBackground(box(WHITE, 11f, 0, 0, c));
        mic.addView(new IconView(c, IconView.K_MIC, PURPLE), flp(dp(c, 12), dp(c, 14), Gravity.CENTER));
        ac.addView(mic, llp(c, 22, 22, 0, 6, 0, 0));
        ask.addView(ac, new FrameLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        body.addView(ask, new LinearLayout.LayoutParams(dp(c, 47), dp(c, 108)));

        LinearLayout right = new LinearLayout(c);
        right.setOrientation(LinearLayout.VERTICAL);

        LinearLayout r1 = new LinearLayout(c);
        r1.setOrientation(LinearLayout.HORIZONTAL);
        // v3.55 (build 2): all six input tiles are live and call svc.onInput(key).
        View.OnClickListener inScreen = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onInput("screen");
            }
        };
        View.OnClickListener inVoice = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onInput("voice");
            }
        };
        View.OnClickListener inLive = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onInput("live");
            }
        };
        View.OnClickListener chart = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onDesk(true);
            }
        };
        r1.addView(tile(c, "SCREEN", "send this screen", IconView.K_SCREEN, BLUE_BG, BLUE, false, inScreen), weightLp(c, 1f, 37, 0, 0));
        r1.addView(tile(c, "CHART", "send pair chart", IconView.K_CHART, GREEN_BG, GREEN_IC, false, chart), weightLp(c, 1f, 37, 4, 0));
        right.addView(r1, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, 0, 0));

        LinearLayout r2 = new LinearLayout(c);
        r2.setOrientation(LinearLayout.HORIZONTAL);
        r2.addView(tile(c, "VOICE", "press to talk", IconView.K_MIC, PURPLE_BG, PURPLE_IC, false, inVoice), weightLp(c, 1f, 37, 0, 0));
        r2.addView(tile(c, "LIVE", "voice talk", IconView.K_LIVE, 0, WHITE, true, inLive), weightLp(c, 1f, 37, 4, 0));
        right.addView(r2, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 4, 0, 0));

        LinearLayout r3 = new LinearLayout(c);
        r3.setOrientation(LinearLayout.HORIZONTAL);
        View.OnClickListener inCamera = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onInput("camera");
            }
        };
        View.OnClickListener inGallery = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onInput("gallery");
            }
        };
        View.OnClickListener inFile = new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onInput("file");
            }
        };
        r3.addView(chip(c, "CAMERA", IconView.K_CAMERA, PURPLE_BG, PURPLE_IC, inCamera), weightLp(c, 1f, 20, 0, 0));
        r3.addView(chip(c, "GALLERY", IconView.K_GALLERY, AMBER_BG, AMBER_IC, inGallery), weightLp(c, 1f, 20, 3, 0));
        r3.addView(chip(c, "FILE", IconView.K_FILE, ROSE_BG, ROSE_IC, inFile), weightLp(c, 1f, 20, 3, 0));
        right.addView(r3, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 6, 0, 0));

        LinearLayout.LayoutParams rlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        rlp.leftMargin = dp(c, 5);
        body.addView(right, rlp);
        card.addView(body, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 8, 0, 0));

        card.addView(stripBox(c, strip), llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 8, 0, 0));
        card.addView(tv(c, "not financial advice", 7f, 0xFF8A8AA8, false), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 2, 4, 0, 0));
        return card;
    }

    private static View tile(Context c, String name, String sub, int iconKind, int bg, int iconCol, boolean gradient, View.OnClickListener l) {
        FrameLayout wrap = new FrameLayout(c);
        wrap.setClickable(true);
        wrap.setOnClickListener(l);
        LinearLayout t = new LinearLayout(c);
        t.setOrientation(LinearLayout.HORIZONTAL);
        t.setGravity(Gravity.CENTER_VERTICAL);
        if (gradient) t.setBackground(grad(c, 8f));
        else t.setBackground(box(bg, 8f, 0, 0, c));
        t.setPadding(dp(c, 5), 0, dp(c, 2), 0);
        t.addView(new IconView(c, iconKind, iconCol), new LinearLayout.LayoutParams(dp(c, 14), dp(c, 14)));
        LinearLayout col = new LinearLayout(c);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setPadding(dp(c, 3), 0, 0, 0);
        col.addView(tv(c, name, 9.3f, gradient ? WHITE : INK, true));
        col.addView(tv(c, sub, 6.6f, gradient ? 0xFFE8ECFF : GREY, false), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 1, 0, 0));
        t.addView(col, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        wrap.addView(t, new FrameLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        return wrap;
    }

    private static View chip(Context c, String name, int iconKind, int bg, int iconCol, View.OnClickListener l) {
        FrameLayout wrap = new FrameLayout(c);
        wrap.setClickable(true);
        wrap.setOnClickListener(l);
        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackground(box(bg, 6f, 0, 0, c));
        row.setPadding(dp(c, 4), 0, 0, 0);
        row.addView(new IconView(c, iconKind, iconCol), new LinearLayout.LayoutParams(dp(c, 10), dp(c, 10)));
        row.addView(tv(c, name, 6.8f, INK, true), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 3, 0, 0, 0));
        // v3.55: chips are live (no dim, no "soon" badge).
        wrap.addView(row, new FrameLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        return wrap;
    }

    // ---------- DASHBOARDS panel (v3.48 Option B: grouped tiles; 7 pages + the Overlay widgets app) ----------

    static final int DASH_TILE_H = 54;     // tile height, dp
    static final int DASH_TILE_GAP = 6;    // gap between the 2 tile columns and between tile rows, dp
    static final int DASH_BADGE = 24;      // colored badge size, dp
    static final int DASH_GROUP_LABEL_H = 14; // group label height, dp
    static final int DASH_GROUP_GAP = 8;   // gap between groups, dp
    static final int DASH_SEC = 0xFF748AAA; // group label text (small caps)

    /**
     * DASHBOARDS panel (v3.48, Option B): dark 250 dp card, BACK + DASHBOARDS + "8 tools", then 3 groups
     * of tiles with small labels: TRADING (4 tiles: High Low Alerts, Peak Formations, MM Cycle Guide, Trade
     * Plan), BRIEFING (2: News Releases, Asia Report) and RECORDS & TOOLS (2: Box Record, Overlay
     * widgets). 2 columns of 54 dp tiles; each tile has a colored 24 dp badge (2-letter code; a 4-square
     * icon for Overlay widgets) and the page name at 10 sp. No paths. Live strip, disclaimer. About
     * 250 x 393 dp (was 499 dp in v3.47). Tap a tile = open (svc.onPage: private tabs page or app screen).
     */
    static View buildDashPanel(AiDeskService svc, Strip strip) {
        Context c = svc;
        LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(box(NAVY, 16f, 1f, NAVY_LINE, c));
        card.setPadding(dp(c, 8), dp(c, 8), dp(c, 8), dp(c, 8));
        card.setLayoutParams(new FrameLayout.LayoutParams(dp(c, 250), LinearLayout.LayoutParams.WRAP_CONTENT));

        LinearLayout head = new LinearLayout(c);
        head.setOrientation(LinearLayout.HORIZONTAL);
        head.setGravity(Gravity.CENTER_VERTICAL);
        head.addView(backPill(c, svc));
        head.addView(tv(c, "DASHBOARDS", 13.5f, 0xFFE6EDF6, true), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 8, 0, 0, 0));
        View spacer = new View(c);
        head.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));
        head.addView(tv(c, "8 tools", 9.5f, NAVY_DIM, false));
        card.addView(head, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, 28, 0, 0, 0, 0));

        for (int g = 0; g < AiDesk.dashGroupCount(); g++) {
            int[] idx = AiDesk.dashGroupTiles(g);
            if (idx == null) continue;
            TextView label = tv(c, AiDesk.dashGroupName(g), 8.2f, DASH_SEC, true);
            label.setLetterSpacing(0.06f);
            card.addView(label, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, DASH_GROUP_LABEL_H, 1, g == 0 ? 2 : DASH_GROUP_GAP, 0, 0));
            for (int k = 0; k < idx.length; k += 2) {
                int top = k == 0 ? 4 : DASH_TILE_GAP;
                LinearLayout row = new LinearLayout(c);
                row.setOrientation(LinearLayout.HORIZONTAL);
                row.addView(dashTile(svc, idx[k]), weightLp(c, 1f, DASH_TILE_H, 0, top));
                if (k + 1 < idx.length) {
                    row.addView(dashTile(svc, idx[k + 1]), weightLp(c, 1f, DASH_TILE_H, DASH_TILE_GAP, top));
                } else {
                    View pad = new View(c);
                    row.addView(pad, weightLp(c, 1f, DASH_TILE_H, DASH_TILE_GAP, top));
                }
                card.addView(row, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            }
        }

        card.addView(stripBox(c, strip), llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, DASH_GROUP_GAP, 0, 0));
        card.addView(tv(c, "not financial advice", 7f, NAVY_DIM, false), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 2, 4, 0, 0));
        return card;
    }

    /** One DASHBOARDS tile (Option B): 54 dp dark card, colored 24 dp badge on top, the name at 10 sp below. */
    private static View dashTile(final AiDeskService svc, int index) {
        Context c = svc;
        final String id = AiDesk.dashId(index);
        String name = AiDesk.dashName(index);
        String code = AiDesk.dashCode(index);
        LinearLayout t = new LinearLayout(c);
        t.setOrientation(LinearLayout.VERTICAL);
        t.setGravity(Gravity.CENTER_HORIZONTAL);
        t.setBackground(box(NAVY_2, 10f, 1f, NAVY_LINE, c));
        t.setPadding(dp(c, 4), dp(c, 7), dp(c, 4), 0);
        t.setClickable(true);
        t.setContentDescription(name);
        t.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onPage(id);
            }
        });

        FrameLayout badge = new FrameLayout(c);
        badge.setBackground(box(AiDesk.dashCol(index), 7f, 0, 0, c));
        if (code == null || code.length() == 0) {
            // Overlay widgets: white 4-square app icon on the teal badge.
            badge.addView(new IconView(c, IconView.K_GRID, WHITE), flp(dp(c, 13), dp(c, 13), Gravity.CENTER));
        } else {
            TextView b = tv(c, code, 8.2f, WHITE, true);
            b.setGravity(Gravity.CENTER);
            badge.addView(b, new FrameLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
        }
        t.addView(badge, new LinearLayout.LayoutParams(dp(c, DASH_BADGE), dp(c, DASH_BADGE)));

        TextView nm = tv(c, name, 10f, 0xFFE6EDF6, true);
        nm.setSingleLine(true);
        nm.setEllipsize(android.text.TextUtils.TruncateAt.END);
        nm.setGravity(Gravity.CENTER);
        t.addView(nm, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 4, 0, 0));
        return t;
    }

    // ---------- shared parts ----------

    private static View backPill(Context c, AiDeskService svc) {
        LinearLayout b = new LinearLayout(c);
        b.setOrientation(LinearLayout.HORIZONTAL);
        b.setGravity(Gravity.CENTER_VERTICAL);
        b.setBackground(box(PURPLE, 8f, 0, 0, c));
        b.setPadding(dp(c, 6), dp(c, 4), dp(c, 8), dp(c, 4));
        b.addView(new ChevronView(c, -1, WHITE), new LinearLayout.LayoutParams(dp(c, 6), dp(c, 10)));
        b.addView(tv(c, "BACK", 8.5f, WHITE, true), llp(c, LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT, 2, 0, 0, 0));
        b.setClickable(true);
        b.setContentDescription("Back");
        b.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                svc.onBack();
            }
        });
        return b;
    }

    private static LinearLayout stripBox(Context c, Strip strip) {
        LinearLayout sb = new LinearLayout(c);
        sb.setOrientation(LinearLayout.VERTICAL);
        sb.setBackground(box(NAVY, 10f, 0, 0, c));
        sb.setPadding(dp(c, 8), dp(c, 5), dp(c, 8), dp(c, 5));
        LinearLayout r1 = new LinearLayout(c);
        r1.setOrientation(LinearLayout.HORIZONTAL);
        r1.setGravity(Gravity.CENTER_VERTICAL);
        View dot = new View(c);
        dot.setBackground(box(GREEN_DOT, 2.5f, 0, 0, c));
        r1.addView(dot, new LinearLayout.LayoutParams(dp(c, 5), dp(c, 5)));
        TextView l1 = tv(c, AiDesk.STRIP_NONE, 8.8f, NAVY_TX, true);
        l1.setSingleLine(true);
        l1.setEllipsize(android.text.TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams l1p = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        l1p.leftMargin = dp(c, 5);
        r1.addView(l1, l1p);
        sb.addView(r1, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 0, 0, 0, 0));
        TextView l2 = tv(c, AiDesk.STRIP_NO_LINE, 8f, NAVY_DIM, false);
        l2.setSingleLine(true);
        l2.setEllipsize(android.text.TextUtils.TruncateAt.END);
        sb.addView(l2, llp(c, LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT, 10, 2, 0, 0));
        if (strip != null) {
            strip.l1 = l1;
            strip.l2 = l2;
        }
        return sb;
    }
}
