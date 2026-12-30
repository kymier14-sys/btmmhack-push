package com.btmmhack.adrwidget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

/**
 * MM Cycle Guide widget (v3.60; v3.63 takes the place of the removed Pattern
 * Agent widget and floating card): the next-session schematic projection
 * from the MM Cycle Guide (15-minute bars). One widget shows one symbol
 * (any E8 pair, picked when the widget is added in MmPlaybookConfigActivity
 * or in the overlay dashboard). Data comes from the phone server at
 * GET /api/mm-playbook (compact copy saved in prefs by Api.fetchMmPlaybook;
 * the 30 s live service updates it, and the widget fetches once when added).
 *
 * Full card (widget_mm_playbook.xml, from about 3x3 up): header NEXT SESSION
 * PLAYBOOK in gold + blue symbol chip, subtitle (next session, last close,
 * ADR 14), the schematic bitmap drawn by MmPlaybookDraw and a footer line.
 * Mini card (widget_mm_playbook_mini.xml, 1x1 up to just under 3x3): PLAYBOOK
 * + symbol header and a compact schematic bitmap. A tap on the card opens the
 * full guide (/mm-guide) in the app's private tabs folder.
 *
 * Read only research schematic: no orders, no bot, no trading change. Guide
 * only. Not financial advice.
 */
public class MmPlaybookWidgetProvider extends AppWidgetProvider {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.MM_PLAYBOOK_REFRESH";
    static final String GUIDE_URL = Dash.BASE_URL + "/mm-guide";
    /** Per-widget picked symbol: mmw_sym_<appWidgetId>. */
    static final String K_SYM = "mmw_sym_";
    /** v3.70: drop the cached render signature of one overlay slot (show / edit / delete). */
    static void forgetSlot(int id) {
        WidgetRenderCache.forget("mm", id);
    }
    static final String DEF_SYM = "BTCUSD";
    /** Bitmap pixel cap: RGB_565 = 2 bytes per pixel, 320,000 px = 640 KB (under the 1 MB Binder limit). */
    private static final int MAX_BITMAP_PIXELS = 320000;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        try {
            Diag.log(context, "mmplaybook.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
            AdrStatusService.ensureRunning(context);
            renderIds(context, appWidgetManager, appWidgetIds, null);
            refreshOnce(context);
            ChartWidgetProvider.syncPairs(context);
        } catch (Throwable t) {
            Diag.log(context, "mmplaybook.onUpdate", Diag.stack(t));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        try {
            renderIds(context, appWidgetManager, new int[]{appWidgetId}, newOptions);
        } catch (Throwable t) {
            Diag.log(context, "mmplaybook.options", Diag.stack(t));
        }
    }

    @Override
    public void onEnabled(Context context) {
        try {
            AdrStatusService.ensureRunning(context);
            refreshOnce(context);
            ChartWidgetProvider.syncPairs(context);
        } catch (Throwable t) {
            Diag.log(context, "mmplaybook.enabled", Diag.stack(t));
        }
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        try {
            SharedPreferences.Editor e = Api.prefs(context).edit();
            for (int id : appWidgetIds) e.remove(K_SYM + id);
            e.apply();
            ChartWidgetProvider.syncPairs(context);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_REFRESH.equals(action)) {
            Haptic.tick(context);
            AdrStatusService.requestRefresh(context);
            return;
        }
        super.onReceive(context, intent);
    }

    /** Saved symbol of one home-screen widget (BTCUSD when none was saved yet). */
    static String symbolOf(Context context, int appWidgetId) {
        String s = savedSymbol(context, appWidgetId);
        return s == null ? DEF_SYM : s;
    }

    /** Saved symbol of one widget or overlay slot id, or null when none was picked yet. */
    static String savedSymbol(Context context, int appWidgetId) {
        if (context == null) return null;
        String s = Api.prefs(context).getString(K_SYM + appWidgetId, null);
        if (s == null) return null;
        s = s.trim();
        return s.length() == 0 ? null : s;
    }

    static void setSymbol(Context context, int appWidgetId, String e8) {
        Api.prefs(context).edit().putString(K_SYM + appWidgetId, e8).apply();
    }

    /** One background fetch when the live service is not wanted; the live service does it every 30 s. */
    static void refreshOnce(Context context) {
        try {
            final Context app = context.getApplicationContext();
            if (Api.prefs(app).getBoolean(Api.K_WANT_LIVE, false)) {
                AdrStatusService.requestRefresh(app);
                return;
            }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    try {
                        Api.fetchMmPlaybook(app);
                        renderAll(app);
                    } catch (Exception ignored) {
                    }
                }
            }, "mm-playbook-fetch").start();
        } catch (Exception ignored) {
        }
    }

    /** Redraw all MM Cycle Guide widgets on the home screen and the floating MM Cycle Guide cards. */
    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(context, MmPlaybookWidgetProvider.class));
            renderIds(context, mgr, WidgetOverlayService.withOverlay(context, WidgetOverlay.KIND_MM, ids), null);
        } catch (Exception ignored) {
        }
    }

    /** Redraw one MM Playbook widget id. */
    static void renderOne(Context context, int appWidgetId) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            renderIds(context, mgr, new int[]{appWidgetId}, null);
        } catch (Exception ignored) {
        }
    }

    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options) {
        if (ids == null || ids.length == 0) return;
        MmPlaybook.Model model = Api.currentMmPlaybook(context);
        SharedPreferences p = Api.prefs(context);
        boolean white = WidgetTheme.isWhite(context);
        String errSig = WidgetRenderCache.err(p.getString(Api.K_MB_ERR, null), p.getLong(Api.K_MB_TRY, 0L));
        String dataSig = WidgetRenderCache.norm(p.getString(Api.K_MB_PAYLOAD, null));
        for (int id : ids) {
            try {
                int[] sz = sizeDp(context, mgr, id, ids.length == 1 ? options : null);
                String sym = symbolOf(context, id);
                // v3.70: skip the rebuild (and the bitmap draw) when nothing changed.
                String sig = "mm|" + sz[0] + "x" + sz[1] + "|" + (white ? "w" : "d") + "|" + sym + "|" + errSig + "|" + dataSig;
                if (WidgetRenderCache.isSame("mm", id, sig)) continue;
                RemoteViews rv = buildViews(context, id, model, sz[0], sz[1]);
                WidgetOverlayService.applyRemoteViews(context, mgr, id, rv);
                WidgetRenderCache.remember("mm", id, sig);
            } catch (Throwable t) {
                Diag.log(context, "mmplaybook.render" + id, Diag.stack(t));
            }
        }
    }

    /** Widget size in dp (portrait: MIN_WIDTH x MAX_HEIGHT; landscape: MAX_WIDTH x MIN_HEIGHT; floating card: slot size). */
    static int[] sizeDp(Context context, AppWidgetManager mgr, int appWidgetId, Bundle options) {
        int ovSlot = WidgetOverlay.slotOf(appWidgetId);
        if (ovSlot >= 0) return WidgetOverlayService.slotCardSizeDp(context, ovSlot);
        int wDp = 0;
        int hDp = 0;
        try {
            Bundle o = options != null ? options : (mgr != null ? mgr.getAppWidgetOptions(appWidgetId) : null);
            if (o != null) {
                int minW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0);
                int maxW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0);
                int minH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0);
                int maxH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
                boolean land = context.getResources().getConfiguration().orientation == Configuration.ORIENTATION_LANDSCAPE;
                wDp = land ? maxW : minW;
                hDp = land ? minH : maxH;
                if (wDp <= 0) wDp = land ? minW : maxW;
                if (hDp <= 0) hDp = land ? maxH : minH;
            }
        } catch (Exception ignored) {
            // Use the base size below.
        }
        if (wDp <= 0) wDp = 270;
        if (hDp <= 0) hDp = 290;
        return new int[]{wDp, hDp};
    }

    private static RemoteViews buildViews(Context context, int appWidgetId, MmPlaybook.Model model, int wDp, int hDp) {
        String e8 = symbolOf(context, appWidgetId);
        MmPlaybook.Symbol sym = model != null ? model.symbol(e8) : null;
        boolean has = model != null && model.ok && sym != null && sym.next.valid();
        if (MmPlaybook.isMini(wDp, hDp)) return buildMini(context, appWidgetId, model, sym, e8, has, wDp, hDp);

        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_mm_playbook);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_mm_playbook, white);
        float sc = MmPlaybook.scaleFor(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        rv.setTextViewText(R.id.w_kicker, "NEXT SESSION");
        rv.setTextViewText(R.id.w_play, "PLAYBOOK");
        rv.setTextViewText(R.id.w_sym, e8);
        rv.setTextViewTextSize(R.id.w_kicker, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
        rv.setTextViewTextSize(R.id.w_play, TypedValue.COMPLEX_UNIT_SP, 9.2f * sc);
        rv.setTextViewTextSize(R.id.w_sym, TypedValue.COMPLEX_UNIT_SP, 7.4f * sc);
        rv.setTextViewTextSize(R.id.w_sub, TypedValue.COMPLEX_UNIT_SP, 7.6f * sc);
        rv.setTextViewTextSize(R.id.w_foot, TypedValue.COMPLEX_UNIT_SP, 6.6f * sc);

        if (has) {
            rv.setTextViewText(R.id.w_sub, MmPlaybook.subtitle(sym));
            rv.setTextViewText(R.id.w_foot, MmPlaybook.footer(model.generatedAt));
            // Chart slot in dp: outer + card padding (20 dp) and header rows, footer, margins.
            float chartDpW = Math.max(60f, wDp - 20f);
            float chartDpH = Math.max(40f, hDp - 20f - (14f + 20f + 8f + 6f) * sc);
            float natW = chartDpW * density;
            float natH = chartDpH * density;
            float k = 1f;
            double px = (double) natW * (double) natH;
            if (px > MAX_BITMAP_PIXELS) k = (float) Math.sqrt(MAX_BITMAP_PIXELS / px);
            int bmpW = Math.max(120, Math.round(natW * k));
            int bmpH = Math.max(80, Math.round(natH * k));
            try {
                Bitmap bmp = MmPlaybookDraw.render(sym, bmpW, bmpH, white);
                rv.setImageViewBitmap(R.id.w_chart, bmp);
                rv.setViewVisibility(R.id.w_chart, View.VISIBLE);
                rv.setViewVisibility(R.id.w_msg, View.GONE);
            } catch (Throwable t) {
                Diag.log(context, "mmplaybook.draw" + appWidgetId, Diag.stack(t));
                rv.setViewVisibility(R.id.w_chart, View.GONE);
                rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
                rv.setTextViewText(R.id.w_msg, "Schematic draw error\nTap to open the MM guide");
                rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
            }
        } else {
            rv.setTextViewText(R.id.w_sub, symbolSubtitle(sym, e8));
            rv.setTextViewText(R.id.w_foot, "Tap to open the full guide");
            rv.setViewVisibility(R.id.w_chart, View.GONE);
            rv.setViewVisibility(R.id.w_msg, View.VISIBLE);
            rv.setTextViewText(R.id.w_msg, emptyMessage(model, sym, e8));
            rv.setTextViewTextSize(R.id.w_msg, TypedValue.COMPLEX_UNIT_SP, 9f * sc);
        }
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 100 + 6100, GUIDE_URL));
        return rv;
    }

    private static RemoteViews buildMini(Context context, int appWidgetId, MmPlaybook.Model model,
                                         MmPlaybook.Symbol sym, String e8, boolean has, int wDp, int hDp) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_mm_playbook_mini);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_mm_playbook_mini, white);
        float sc = MmPlaybook.miniScaleFor(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;
        // 1x1 cell cards have no room for the full word next to the symbol chip.
        rv.setTextViewText(R.id.m_title, wDp < 100 ? "MM" : "PLAYBOOK");
        rv.setTextViewText(R.id.m_sym, e8);
        rv.setTextViewTextSize(R.id.m_title, TypedValue.COMPLEX_UNIT_SP, 7.4f * sc);
        rv.setTextViewTextSize(R.id.m_sym, TypedValue.COMPLEX_UNIT_SP, 6.2f * sc);
        if (has) {
            // Mini chart slot in dp: outer + card padding (14 dp), header line and margin.
            float chartDpW = Math.max(20f, wDp - 14f);
            float chartDpH = Math.max(12f, hDp - 14f - 10f * sc - 2f);
            float natW = chartDpW * density;
            float natH = chartDpH * density;
            float k = 1f;
            double px = (double) natW * (double) natH;
            if (px > MAX_BITMAP_PIXELS) k = (float) Math.sqrt(MAX_BITMAP_PIXELS / px);
            int bmpW = Math.max(40, Math.round(natW * k));
            int bmpH = Math.max(24, Math.round(natH * k));
            try {
                Bitmap bmp = MmPlaybookDraw.renderMini(sym, bmpW, bmpH, white);
                rv.setImageViewBitmap(R.id.m_chart, bmp);
                rv.setViewVisibility(R.id.m_chart, View.VISIBLE);
                rv.setViewVisibility(R.id.m_msg, View.GONE);
            } catch (Throwable t) {
                Diag.log(context, "mmplaybook.minidraw" + appWidgetId, Diag.stack(t));
                rv.setViewVisibility(R.id.m_chart, View.GONE);
                rv.setViewVisibility(R.id.m_msg, View.VISIBLE);
                rv.setTextViewText(R.id.m_msg, "No chart");
                rv.setTextViewTextSize(R.id.m_msg, TypedValue.COMPLEX_UNIT_SP, 6.6f * sc);
            }
        } else {
            rv.setViewVisibility(R.id.m_chart, View.GONE);
            rv.setViewVisibility(R.id.m_msg, View.VISIBLE);
            rv.setTextViewText(R.id.m_msg, "No data");
            rv.setTextViewTextSize(R.id.m_msg, TypedValue.COMPLEX_UNIT_SP, 6.6f * sc);
        }
        rv.setOnClickPendingIntent(R.id.widget_root, OpenActivity.pending(context, appWidgetId * 100 + 6100, GUIDE_URL));
        return rv;
    }

    private static String symbolSubtitle(MmPlaybook.Symbol sym, String e8) {
        String nm = sym != null && sym.name != null && sym.name.length() > 0 ? sym.name : e8;
        return nm + " \u00b7 " + e8 + " \u00b7 next-session playbook";
    }

    private static String emptyMessage(MmPlaybook.Model model, MmPlaybook.Symbol sym, String e8) {
        if (model != null && !model.ok && model.message != null && model.message.length() > 0) return model.message;
        if (sym == null) return "No " + e8 + " playbook data yet\nTap to open the MM guide";
        return "No playbook projection data yet\nTap to open the MM guide";
    }
}
