package com.btmmhack.adrwidget;

import android.content.Context;
import android.widget.RemoteViews;

/**
 * v3.69: one global theme switch for ALL widgets (home screen + floating
 * overlay cards): the dark violet webcard theme (default) or the white theme.
 * The theme chip in the Pair Chart header (next to the blue time frame chip)
 * toggles the saved pref and redraws every widget provider.
 *
 * {@link #apply(RemoteViews, int, boolean)} sets the theme colours right after
 * a layout is inflated (or a row), for BOTH themes: the launcher re-applies a
 * new RemoteViews to the same view tree when the layout id is the same, so the
 * XML defaults do not come back on a white -> dark switch. Providers then set
 * their dynamic text and cell colours. Dynamic cell colours pass through
 * {@link #cellBg(int, boolean)} and {@link #cellFg(int, int, boolean)} so
 * neutral dark cells become light cells. Chart and playbook bitmaps get the
 * white palette from their draw classes.
 */
final class WidgetTheme {
    /** Prefs key: true = white theme, false / missing = dark violet theme. */
    static final String K_WHITE = "widget_theme_white";

    // v3.69 white theme palette.
    static final int INK = 0xFF1B1630;
    static final int DIM = 0xFF5B5475;
    static final int FAINT = 0xFF8A82A6;
    static final int ACCENT = 0xFF6D28D9;
    static final int AMBER = 0xFFB45309;
    static final int GREEN = 0xFF059669;
    static final int RED = 0xFFDC2626;
    static final int CELL_BG = 0xFFF1EEFA;
    static final int LINE = 0xFFDDD6F0;

    // Dark violet theme palette (same values as the widget layout XML defaults).
    private static final int DARK_INK = 0xFFF1EEFF;
    private static final int DARK_DIM = 0xFFA79FC8;
    private static final int DARK_FAINT = 0xFF8E86AC;
    private static final int DARK_ACCENT = 0xFFA78BFA;
    private static final int DARK_AMBER = 0xFFFBBF24;
    private static final int DARK_ON = 0xFFFFFFFF;
    private static final int DARK_LINE = 0xFF2C2547;
    private static final int DARK_NEXT_BG = 0xFF15112A;
    private static final int DARK_TIME_BG = 0xFF2A2440;

    private WidgetTheme() {}

    static boolean isWhite(Context context) {
        return context != null && Api.prefs(context).getBoolean(K_WHITE, false);
    }

    static void setWhite(Context context, boolean white) {
        Api.prefs(context).edit().putBoolean(K_WHITE, white).apply();
    }

    /** Flips the global theme and returns the new state (true = white). */
    static boolean toggle(Context context) {
        boolean w = !isWhite(context);
        setWhite(context, w);
        return w;
    }

    static int widgetBg(boolean white) {
        return white ? R.drawable.widget_bg_light : R.drawable.widget_bg;
    }

    static int offChip(boolean white) {
        return white ? R.drawable.chip_off_bg_light : R.drawable.chip_off_bg;
    }

    /** White theme: neutral dark row / cell backgrounds turn into a light violet cell. */
    static int cellBg(int bg, boolean white) {
        if (!white) return bg;
        if (bg == 0xFF2A2440 || bg == 0xFF2C2547 || bg == 0xFF3D4B5C) return CELL_BG;
        return bg;
    }

    /** White theme: light text on a neutral dark cell turns into dark ink; coloured cells keep their text. */
    static int cellFg(int bg, int fg, boolean white) {
        if (!white) return fg;
        if (bg == 0xFF2A2440 || bg == 0xFF2C2547 || bg == 0xFF3D4B5C) {
            if (fg == 0xFF9FB0C4 || fg == 0xFFF2F6FB || fg == 0xFFF1EEFF || fg == 0xFFA79FC8) return DIM;
        }
        if (fg == 0xFF55677C) return DIM;
        return fg;
    }

    /** One text cell with a dynamic background colour (Tracker / Dash tables). */
    static void setCell(RemoteViews row, int viewId, String text, int bg, int fg, boolean white) {
        row.setTextViewText(viewId, text);
        row.setInt(viewId, "setBackgroundColor", cellBg(bg, white));
        row.setTextColor(viewId, cellFg(bg, fg, white));
    }

    /** White theme: Kill Switch status text colours become readable on white. */
    static int killText(int color) {
        if (color == KillSwitch.C_GREEN || color == KillSwitch.C_GREEN_TXT) return GREEN;
        if (color == KillSwitch.C_RED || color == KillSwitch.C_RED_TXT) return RED;
        if (color == KillSwitch.C_GREY) return DIM;
        return color;
    }

    /** Redraws every widget provider (home screen widgets and floating overlay cards). */
    static void refreshAll(Context context) {
        try {
            AdrWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
        try {
            DashWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
        try {
            ChartWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
        try {
            NewsWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
        try {
            TradePlanWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
        try {
            KillSwitchWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
        try {
            MmPlaybookWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
        try {
            ReversalsWidgetProvider.renderAll(context);
        } catch (Throwable ignored) {
        }
    }

    private static void bg(RemoteViews rv, int id, boolean white, int light, int dark) {
        rv.setInt(id, "setBackgroundResource", white ? light : dark);
    }

    private static void bgc(RemoteViews rv, int id, int color) {
        rv.setInt(id, "setBackgroundColor", color);
    }

    private static void fg(RemoteViews rv, int id, int color) {
        rv.setTextColor(id, color);
    }

    /**
     * Applies the theme colours of one inflated widget layout or row, for both
     * the white theme and the dark violet theme. Call this right after
     * new RemoteViews(...), before setting dynamic text sizes, colours or cells.
     */
    static void apply(RemoteViews rv, int layout, boolean white) {
        if (rv == null) return;

        int ink = white ? INK : DARK_INK;
        int dim = white ? DIM : DARK_DIM;
        int accent = white ? ACCENT : DARK_ACCENT;
        int amber = white ? AMBER : DARK_AMBER;
        int line = white ? LINE : DARK_LINE;

        if (layout == R.layout.widget_chart) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_frame_bg_light, R.drawable.widget_frame_bg);
            bg(rv, R.id.w_card, white, R.drawable.chart_card_bg_light, R.drawable.chart_card_bg);
            fg(rv, R.id.w_title, ink);
            fg(rv, R.id.w_date, accent);
            fg(rv, R.id.w_msg, dim);
            fg(rv, R.id.w_footer, dim);
            bg(rv, R.id.w_scroll, white, R.drawable.chart_scroller_bg_light, R.drawable.chart_scroller_bg);
            bg(rv, R.id.w_panel, white, R.drawable.panel_bg_light, R.drawable.panel_bg);
            bg(rv, R.id.w_zoom, white, R.drawable.zoom_pill_bg_light, R.drawable.zoom_pill_bg);
            fg(rv, R.id.w_zoom_in, white ? INK : DARK_ON);
            fg(rv, R.id.w_zoom_out, white ? INK : DARK_ON);
            bg(rv, R.id.w_minus, white, R.drawable.step_bg_light, R.drawable.step_bg);
            bg(rv, R.id.w_plus, white, R.drawable.step_bg_light, R.drawable.step_bg);
            fg(rv, R.id.w_minus, ink);
            fg(rv, R.id.w_size, ink);
            fg(rv, R.id.w_plus, ink);
            fg(rv, R.id.w_unit, dim);

        } else if (layout == R.layout.widget_chart_mini) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_frame_bg_light, R.drawable.widget_frame_bg);
            bg(rv, R.id.m_card, white, R.drawable.chart_card_bg_light, R.drawable.chart_card_bg);
            fg(rv, R.id.m_title, ink);

        } else if (layout == R.layout.widget_adr) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.w_msg, dim);
            fg(rv, R.id.w_footer, white ? DIM : DARK_FAINT);

        } else if (layout == R.layout.widget_adr_mini) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.w_msg, dim);
            fg(rv, R.id.w_footer, dim);

        } else if (layout == R.layout.widget_dash) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.a_msg, dim);
            fg(rv, R.id.t_msg, dim);

        } else if (layout == R.layout.widget_dash_mini) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.a_msg, dim);
            fg(rv, R.id.t_msg, dim);

        } else if (layout == R.layout.widget_news) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_frame_bg_light, R.drawable.widget_frame_bg);
            bg(rv, R.id.w_card, white, R.drawable.chart_card_bg_light, R.drawable.chart_card_bg);
            fg(rv, R.id.w_title, ink);
            fg(rv, R.id.w_msg, dim);
            fg(rv, R.id.w_footer, dim);
            bgc(rv, R.id.w_next, white ? CELL_BG : DARK_NEXT_BG);
            fg(rv, R.id.w_next, ink);

        } else if (layout == R.layout.widget_news_mini) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_frame_bg_light, R.drawable.widget_frame_bg);
            bg(rv, R.id.m_card, white, R.drawable.chart_card_bg_light, R.drawable.chart_card_bg);
            fg(rv, R.id.m_title, ink);
            fg(rv, R.id.m_ev, ink);

        } else if (layout == R.layout.widget_news_row) {
            bgc(rv, R.id.n_time, white ? CELL_BG : DARK_TIME_BG);
            fg(rv, R.id.n_time, ink);
            fg(rv, R.id.n_title, ink);
            fg(rv, R.id.n_vals, dim);

        } else if (layout == R.layout.widget_trade_plan) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.w_tp_title, amber);
            fg(rv, R.id.w_tp_dep, ink);
            fg(rv, R.id.w_tp_live, ink);
            fg(rv, R.id.w_tp_change, amber);
            bgc(rv, R.id.w_tp_hsep, line);

        } else if (layout == R.layout.widget_trade_plan_mini) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.w_tp_title, amber);
            fg(rv, R.id.w_tp_dep, ink);

        } else if (layout == R.layout.widget_kill_switch) {
            bg(rv, R.id.kill_root, white, R.drawable.kill_card_bg_light, R.drawable.kill_card_bg);
            fg(rv, R.id.k_head, ink);
            bg(rv, R.id.k_panel, white, R.drawable.kill_panel_bg_light, R.drawable.kill_panel_bg);
            fg(rv, R.id.k_l_alerts, dim);
            fg(rv, R.id.k_l_pattern, dim);
            fg(rv, R.id.k_l_local, dim);
            bgc(rv, R.id.k_sep1, line);
            bgc(rv, R.id.k_sep2, line);

        } else if (layout == R.layout.widget_kill_switch_mini) {
            bg(rv, R.id.kill_root, white, R.drawable.kill_card_bg_light, R.drawable.kill_card_bg);
            fg(rv, R.id.k_head, ink);

        } else if (layout == R.layout.widget_mm_playbook) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_frame_bg_light, R.drawable.widget_frame_bg);
            bg(rv, R.id.mm_card, white, R.drawable.mm_playbook_bg_light, R.drawable.mm_playbook_bg);
            fg(rv, R.id.w_kicker, ink);
            fg(rv, R.id.w_play, amber);
            fg(rv, R.id.w_sub, dim);
            fg(rv, R.id.w_msg, dim);
            fg(rv, R.id.w_foot, white ? FAINT : DARK_FAINT);

        } else if (layout == R.layout.widget_mm_playbook_mini) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_frame_bg_light, R.drawable.widget_frame_bg);
            bg(rv, R.id.m_card, white, R.drawable.mm_playbook_bg_light, R.drawable.mm_playbook_bg);
            fg(rv, R.id.m_title, amber);
            fg(rv, R.id.m_msg, dim);

        } else if (layout == R.layout.widget_reversals) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.w_msg, dim);
            fg(rv, R.id.w_footer, white ? DIM : DARK_FAINT);

        } else if (layout == R.layout.widget_reversals_mini) {
            bg(rv, R.id.widget_root, white, R.drawable.widget_bg_light, R.drawable.widget_bg);
            fg(rv, R.id.w_msg, dim);
            fg(rv, R.id.w_footer, dim);
        }
    }
}
