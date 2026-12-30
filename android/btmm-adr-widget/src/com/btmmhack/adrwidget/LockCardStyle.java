package com.btmmhack.adrwidget;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * v3.76: look and position of the lock screen card. Default: a transparent
 * card in the top left corner of the lock screen. Overlay widgets > Lock screen
 * card > Customize opens LockCardSettingsActivity to change it. Settings live
 * in the app prefs under lc_* keys and save at once. Read only look: no
 * orders, not financial advice.
 */
final class LockCardStyle {
    static final String K_POS = "lc_pos";
    static final String K_DX = "lc_dx";
    static final String K_DY = "lc_dy";
    static final String K_WIDTH = "lc_width";
    static final String K_TEXT = "lc_text";
    static final String K_BG_ALPHA = "lc_bg_alpha";
    static final String K_BG_TONE = "lc_bg_tone";
    static final String K_RADIUS = "lc_radius";
    static final String K_BORDER = "lc_border";
    static final String K_INK = "lc_ink";
    static final String K_SHADOW = "lc_shadow";
    static final String K_DOT = "lc_dot";
    static final String K_SHOW_DOT = "lc_show_dot";
    static final String K_SHOW_PL = "lc_show_pl";
    static final String K_SHOW_HINT = "lc_show_hint";
    static final String K_DIM = "lc_dim";

    /** Position anchors row by row (top, middle, bottom), left to right. */
    static final String[] POS_KEYS = {"TL", "TC", "TR", "ML", "MC", "MR", "BL", "BC", "BR"};
    static final String[] POS_NAMES = {"Top left", "Top center", "Top right",
            "Middle left", "Center", "Middle right", "Bottom left", "Bottom center", "Bottom right"};
    static final String[] DOT_KEYS = {"green", "blue", "gold", "pink"};
    static final String[] DOT_NAMES = {"Green", "Blue", "Gold", "Pink"};

    static final int DEF_WIDTH = 232, MIN_WIDTH = 140, MAX_WIDTH = 340, STEP_WIDTH = 20;
    static final int DEF_TEXT = 100, MIN_TEXT = 80, MAX_TEXT = 140, STEP_TEXT = 10;
    static final int DEF_RADIUS = 16, MIN_RADIUS = 0, MAX_RADIUS = 32, STEP_RADIUS = 4;
    static final int DEF_ALPHA = 0, STEP_ALPHA = 10;
    static final int DEF_OFFSET = 0, STEP_OFFSET = 8, MAX_OFFSET = 320;

    private static final String[] ALL_KEYS = {K_POS, K_DX, K_DY, K_WIDTH, K_TEXT, K_BG_ALPHA,
            K_BG_TONE, K_RADIUS, K_BORDER, K_INK, K_SHADOW, K_DOT, K_SHOW_DOT, K_SHOW_PL, K_SHOW_HINT, K_DIM};

    private LockCardStyle() {
    }

    // ---------- saved choices ----------

    static String pos(Context c) {
        String p = Api.prefs(c).getString(K_POS, "TL");
        return validPos(p) ? p : "TL";
    }

    private static boolean validPos(String p) {
        if (p == null) return false;
        for (String k : POS_KEYS) if (k.equals(p)) return true;
        return false;
    }

    static String posName(String p) {
        for (int i = 0; i < POS_KEYS.length; i++) if (POS_KEYS[i].equals(p)) return POS_NAMES[i];
        return POS_NAMES[0];
    }

    static int dx(Context c) {
        return clamp(Api.prefs(c).getInt(K_DX, DEF_OFFSET), -MAX_OFFSET, MAX_OFFSET);
    }

    static int dy(Context c) {
        return clamp(Api.prefs(c).getInt(K_DY, DEF_OFFSET), -MAX_OFFSET, MAX_OFFSET);
    }

    static int width(Context c) {
        return clamp(Api.prefs(c).getInt(K_WIDTH, DEF_WIDTH), MIN_WIDTH, MAX_WIDTH);
    }

    static int text(Context c) {
        return clamp(Api.prefs(c).getInt(K_TEXT, DEF_TEXT), MIN_TEXT, MAX_TEXT);
    }

    static int bgAlpha(Context c) {
        return clamp(Api.prefs(c).getInt(K_BG_ALPHA, DEF_ALPHA), 0, 100);
    }

    static String bgTone(Context c) {
        return "light".equals(Api.prefs(c).getString(K_BG_TONE, "dark")) ? "light" : "dark";
    }

    static String bgToneName(Context c) {
        return "light".equals(bgTone(c)) ? "Light" : "Dark";
    }

    static int radius(Context c) {
        return clamp(Api.prefs(c).getInt(K_RADIUS, DEF_RADIUS), MIN_RADIUS, MAX_RADIUS);
    }

    static boolean border(Context c) {
        return Api.prefs(c).getBoolean(K_BORDER, false);
    }

    static String ink(Context c) {
        return "dark".equals(Api.prefs(c).getString(K_INK, "white")) ? "dark" : "white";
    }

    static boolean shadow(Context c) {
        return Api.prefs(c).getBoolean(K_SHADOW, true);
    }

    static String dotKey(Context c) {
        String d = Api.prefs(c).getString(K_DOT, "green");
        for (String k : DOT_KEYS) if (k.equals(d)) return k;
        return "green";
    }

    static String dotName(String key) {
        for (int i = 0; i < DOT_KEYS.length; i++) if (DOT_KEYS[i].equals(key)) return DOT_NAMES[i];
        return DOT_NAMES[0];
    }

    /** Next accent dot color: green -> blue -> gold -> pink -> green. */
    static String nextDot(String key) {
        for (int i = 0; i < DOT_KEYS.length; i++) {
            if (DOT_KEYS[i].equals(key)) return DOT_KEYS[(i + 1) % DOT_KEYS.length];
        }
        return DOT_KEYS[0];
    }

    static boolean showDot(Context c) {
        return Api.prefs(c).getBoolean(K_SHOW_DOT, true);
    }

    static boolean showPl(Context c) {
        return Api.prefs(c).getBoolean(K_SHOW_PL, true);
    }

    static boolean showHint(Context c) {
        return Api.prefs(c).getBoolean(K_SHOW_HINT, true);
    }

    static boolean dim(Context c) {
        return Api.prefs(c).getBoolean(K_DIM, false);
    }

    static void putString(Context c, String key, String v) {
        Api.prefs(c).edit().putString(key, v).apply();
    }

    static void putInt(Context c, String key, int v) {
        Api.prefs(c).edit().putInt(key, v).apply();
    }

    static void putBool(Context c, String key, boolean v) {
        Api.prefs(c).edit().putBoolean(key, v).apply();
    }

    /** Put the whole look back to the defaults (top left, transparent, ...); the on / off switch stays. */
    static void reset(Context c) {
        SharedPreferences.Editor e = Api.prefs(c).edit();
        for (String k : ALL_KEYS) e.remove(k);
        e.apply();
    }

    /** One line for the Overlay widgets card, for example "Top left \u00b7 transparent \u00b7 232 dp \u00b7 white text". */
    static String summary(Context c) {
        int a = bgAlpha(c);
        String bg = a == 0 ? "transparent" : a + " % " + bgTone(c);
        return posName(pos(c)) + " \u00b7 " + bg + " \u00b7 " + width(c) + " dp \u00b7 "
                + ("white".equals(ink(c)) ? "white" : "dark") + " text";
    }

    /** Root color behind the card: transparent, or a dim layer when the dim setting is on. */
    static int scrim(Context c) {
        return dim(c) ? 0x99000000 : 0;
    }

    static int dotColor(Context c) {
        String k = dotKey(c);
        if ("blue".equals(k)) return 0xFF4DA3FF;
        if ("gold".equals(k)) return 0xFFE5A50A;
        if ("pink".equals(k)) return 0xFFF472B6;
        return 0xFF1EA35A;
    }

    static int clamp(int v, int min, int max) {
        return Math.max(min, Math.min(max, v));
    }

    static int dp(Context c, float v) {
        return Math.round(v * c.getResources().getDisplayMetrics().density);
    }

    private static int statusBarPx(Context c) {
        try {
            int id = c.getResources().getIdentifier("status_bar_height", "dimen", "android");
            if (id > 0) {
                int px = c.getResources().getDimensionPixelSize(id);
                if (px > 0) return px;
            }
        } catch (Exception ignored) {
        }
        return dp(c, 28);
    }

    // ---------- layout ----------

    /** Layout params: card width from settings, anchor gravity and margins from the anchor + offsets. */
    static FrameLayout.LayoutParams params(Context c, boolean preview) {
        float density = c.getResources().getDisplayMetrics().density;
        int maxDp = Math.round(c.getResources().getDisplayMetrics().widthPixels / density) - (preview ? 60 : 24);
        maxDp = Math.max(MIN_WIDTH, maxDp);
        int w = dp(c, Math.min(width(c), maxDp));
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, FrameLayout.LayoutParams.WRAP_CONTENT);
        String p = pos(c);
        if (p == null || p.length() != 2) p = "TL";
        char v = p.charAt(0);
        char h = p.charAt(1);
        int dx = dp(c, dx(c));
        int dy = dp(c, dy(c));
        int side = dp(c, 12);
        int top = preview ? dp(c, 12) : statusBarPx(c) + dp(c, 8);
        int bottom = dp(c, preview ? 12 : 72);
        int grav = 0;
        if (h == 'L') {
            grav |= Gravity.LEFT;
            lp.leftMargin = Math.max(0, side + dx);
        } else if (h == 'R') {
            grav |= Gravity.RIGHT;
            lp.rightMargin = Math.max(0, side - dx);
        } else {
            grav |= Gravity.CENTER_HORIZONTAL;
            if (dx >= 0) lp.leftMargin = dx;
            else lp.rightMargin = -dx;
        }
        if (v == 'T') {
            grav |= Gravity.TOP;
            lp.topMargin = Math.max(0, top + dy);
        } else if (v == 'B') {
            grav |= Gravity.BOTTOM;
            lp.bottomMargin = Math.max(0, bottom - dy);
        } else {
            grav |= Gravity.CENTER_VERTICAL;
            if (dy >= 0) lp.topMargin = dy;
            else lp.bottomMargin = -dy;
        }
        lp.gravity = grav;
        return lp;
    }

    // ---------- the card ----------

    /**
     * Small lock screen card with the saved style: dot, pair and time frame, the
     * open trade P/L when there is one, and "tap to open". The click listener
     * opens the full card (null = not clickable, for the settings preview).
     */
    static View compactView(Context c, int slot, View.OnClickListener click) {
        boolean whiteInk = "white".equals(ink(c));
        int ink = whiteInk ? 0xFFFFFFFF : 0xFF0F1B2D;
        int hintCol = whiteInk ? 0xCCFFFFFF : 0xFF44546A;
        int alpha = bgAlpha(c) * 255 / 100;
        int base = "light".equals(bgTone(c)) ? 0xFFFFFFFF : 0xFF0B1220;
        int bg = (alpha << 24) | (base & 0x00FFFFFF);
        float sc = text(c) / 100f;
        boolean sh = shadow(c);
        int shCol = whiteInk ? 0xB3000000 : 0x66000000;

        String pair = slot >= 0 ? WidgetOverlayService.overlayPair(c, slot) : null;
        String tf = slot >= 0 ? WidgetOverlayService.overlayTf(c, slot) : null;
        String name = pair == null ? "No Pair Chart tab"
                : WidgetOverlay.tabLine1(WidgetOverlay.KIND_CHART, pair) + " \u00b7 " + WidgetOverlay.tabLine2(WidgetOverlay.KIND_CHART, tf);

        LinearLayout card = new LinearLayout(c);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(c, radius(c)));
        g.setColor(bg);
        if (border(c)) g.setStroke(Math.max(1, dp(c, 1)), whiteInk ? 0x66FFFFFF : 0x660F1B2D);
        card.setBackground(g);
        int px = dp(c, 14);
        int py = dp(c, 11);
        card.setPadding(px, py, px, py);

        LinearLayout row = new LinearLayout(c);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        if (showDot(c)) {
            View dot = new View(c);
            GradientDrawable dg = new GradientDrawable();
            dg.setShape(GradientDrawable.OVAL);
            dg.setColor(dotColor(c));
            dot.setBackground(dg);
            int ds = dp(c, 8 * sc);
            LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(ds, ds);
            dlp.rightMargin = dp(c, 7);
            row.addView(dot, dlp);
        }
        TextView title = new TextView(c);
        title.setText(name);
        title.setTextColor(ink);
        title.setTextSize(15f * sc);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        if (sh) title.setShadowLayer(5f, 0f, 1f, shCol);
        row.addView(title);
        card.addView(row);

        if (showPl(c) && pair != null) {
            try {
                OpenPositions.Pos pos = Api.currentOpenPositions(c).find(pair);
                if (pos != null) {
                    TextView pl = new TextView(c);
                    pl.setText(OpenPositions.tabText(pos));
                    int tone = OpenPositions.tone(pos);
                    pl.setTextColor(tone > 0 ? (whiteInk ? 0xFF4ADE80 : WidgetTheme.GREEN)
                            : tone < 0 ? (whiteInk ? 0xFFF87171 : WidgetTheme.RED) : hintCol);
                    pl.setTextSize(13f * sc);
                    pl.setTypeface(Typeface.DEFAULT_BOLD);
                    if (sh) pl.setShadowLayer(5f, 0f, 1f, shCol);
                    LinearLayout.LayoutParams plp = new LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
                    plp.topMargin = dp(c, 3);
                    card.addView(pl, plp);
                }
            } catch (Exception ignored) {
            }
        }

        if (showHint(c)) {
            TextView hint = new TextView(c);
            hint.setText("Pair Chart \u00b7 tap to open");
            hint.setTextColor(hintCol);
            hint.setTextSize(10.5f * sc);
            if (sh) hint.setShadowLayer(5f, 0f, 1f, shCol);
            LinearLayout.LayoutParams hlp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            hlp.topMargin = dp(c, 4);
            card.addView(hint, hlp);
        }

        if (click != null) {
            card.setClickable(true);
            card.setOnClickListener(click);
        }
        return card;
    }
}
