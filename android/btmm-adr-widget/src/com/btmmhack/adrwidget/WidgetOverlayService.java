package com.btmmhack.adrwidget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Floating widget overlay (v3.36, edge panel style; v3.37: one tab per slot;
 * v3.38: up to 24 slots, managed in OverlayDashboardActivity; v3.39: the card
 * is free-floating with a saved spot per tab, the edge tabs fit the screen and
 * each tab has a Mini / 1x / 2x / 3x card size). Each active tab
 * sits flush on the left or right screen edge as a
 * small white tab; tap = the widget card of that tab opens over the current
 * app (tap outside, Back, or drag the card onto its tab closes it; a card that
 * is let go anywhere else stays at that spot); swipe the tab toward the middle
 * of the screen = the same as a tap (v3.57); press and drag the tab up / down
 * at once = move it along its edge (Edit > Edge moves it to the other edge; it
 * docks flush, see-through after 3 s, and dropped on the trash bin it is
 * removed). The card is the
 * real widget RemoteViews: the providers render the virtual ids
 * WidgetOverlay.ID + slot and hand the RemoteViews here through
 * applyRemoteViews; all chips work as on the home screen. If no RemoteViews
 * has arrived yet (or it fails to draw) the card shows a built-in white card
 * with a message instead of an empty dim screen. Needs the "Display over
 * other apps" permission, like the AI Desk button. Research UI only: no
 * orders, not financial advice.
 */
public class WidgetOverlayService extends Service {
    static final String ACTION_SHOW = "com.btmmhack.adrwidget.action.OV_SHOW";
    static final String ACTION_HIDE = "com.btmmhack.adrwidget.action.OV_HIDE";
    static final String ACTION_HIDE_TABS = "com.btmmhack.adrwidget.action.OV_HIDE_TABS";
    static final String ACTION_RV = "com.btmmhack.adrwidget.action.OV_RV";
    static final String EXTRA_RV = "ov_rv";
    static final String EXTRA_SLOT = "ov_slot";
    private static final String CHANNEL_ID = "widget_overlay";
    private static final int NOTIF_ID = 44;
    private static final long DIM_MS = 3000L;
    private static final int SCRIM = 0x40000000;
    private static volatile boolean running = false;
    // v3.42: the running service instance; providers hand their RemoteViews straight to it (same process).
    private static volatile WidgetOverlayService inst;

    private WindowManager wm;
    private Handler main;
    private int screenW = 1080;
    private int screenH = 1920;
    private int bottomInsetPx;
    private int tabW;
    private int tabH;

    /** One edge tab per active slot. */
    private static final class TabEntry {
        TabView view;
        WindowManager.LayoutParams lp;
        boolean added;
    }
    private final Map<Integer, TabEntry> tabs = new HashMap<Integer, TabEntry>();
    /** Newest RemoteViews of each slot (kept while the tab is on; never reset on app resume). */
    private final Map<Integer, RemoteViews> rvs = new HashMap<Integer, RemoteViews>();

    private CardRoot cardRoot;
    private FrameLayout cardHolder;
    private WindowManager.LayoutParams cardLp;
    private boolean cardAdded = false;
    private int cardSlot = -1;
    private String cardSide = "R";
    private int cardTabY;
    private View cardContent;

    // Tab touch (edge panel style, same handling as the AI Desk button v3.35).
    private int touchSlot = -1;
    private float downRawX;
    private float downRawY;
    private int downX;
    private int downY;
    private boolean dragging = false;
    private boolean movedFar = false;
    // v3.57: the touch on the tab is a swipe toward the screen center (opens the card on release):
    // the tab does not move, no drag, no trash bin. swipeSide = the docked edge of that tab.
    private boolean swipeMode = false;
    private String swipeSide = "R";

    // v3.46 drag-to-trash: the red trash bin at the bottom of the screen shown while a tab is dragged.
    private TrashView trashView;
    private WindowManager.LayoutParams trashLp;
    private boolean trashAdded = false;
    private boolean trashHot = false;
    private int[] trashRect;

    // Card drag back toward its edge.
    private float cardDownRawX;
    private float cardDownRawY;
    private int cardDownL;
    private int cardDownT;
    private int cardW;
    private int cardH;
    private boolean cardDragging = false;
    private boolean cardStrip = false;
    // v3.62: vertical slide on a floating Pair Chart card = one time frame step per slide.
    private boolean tfScrollMode = false;
    private boolean tfScrolled = false;
    // v3.65: drag on the black chart scroller (right edge of a floating Pair Chart card) = time frame step.
    private int scrollerTouchSlot = -1;
    private float scrollerDownRawY;
    private boolean scrollerMoved = false;
    // v3.41: a RemoteViews update arrived during a drag; apply it when the drag ends (do not cancel the drag).
    private boolean rvPending = false;

    // ---------- static control + helpers (used by the providers and the app) ----------

    static boolean isRunning() {
        return running;
    }

    /** v3.75 TEST: newest RemoteViews of one slot (the lock screen card shows it), or null when none yet. */
    static RemoteViews latestRv(int slot) {
        WidgetOverlayService s = inst;
        if (s == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return null;
        return s.rvs.get(slot);
    }

    /** True when any slot is on. */
    static boolean isOn(Context c) {
        if (c == null) return false;
        SharedPreferences p = Api.prefs(c);
        for (int i = 0; i < WidgetOverlay.MAX_SLOTS; i++) {
            if (p.getBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, i), false)) return true;
        }
        return false;
    }

    static boolean isSlotOn(Context c, int slot) {
        return c != null && slot >= 0 && slot < WidgetOverlay.MAX_SLOTS
                && Api.prefs(c).getBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, slot), false);
    }

    /** v3.83: true when all floating tabs are hidden at once (the slots stay on; showTabs brings them back). */
    static boolean isHidden(Context c) {
        return c != null && Api.prefs(c).getBoolean(WidgetOverlay.K_HIDDEN, false);
    }

    /**
     * v3.83: hide every floating tab at once without turning any slot off: the pairs, edges, heights,
     * card places and sizes stay saved. The running service removes the tabs and the open card; the
     * service stays on (its notification says the tabs are hidden) so the data and the lock screen
     * card stay fresh. Onwards the app clears the hidden flag when it opens again, like the AI Desk
     * button.
     */
    static void hideTabs(Context ctx) {
        if (ctx == null) return;
        Api.prefs(ctx).edit().putBoolean(WidgetOverlay.K_HIDDEN, true).apply();
        Diag.log(ctx, "ov.hide", "all");
        if (running) {
            try {
                Intent i = new Intent(ctx, WidgetOverlayService.class);
                i.setAction(ACTION_HIDE_TABS);
                ctx.startService(i);
            } catch (Exception ignored) {
            }
        }
    }

    /** v3.83: show every floating tab again after hideTabs (same places, same cards); needs the overlay permission. */
    static void showTabs(Context ctx) {
        if (ctx == null) return;
        Api.prefs(ctx).edit().putBoolean(WidgetOverlay.K_HIDDEN, false).apply();
        if (!isOn(ctx) || activeSlots(ctx).isEmpty()) return;
        if (!Settings.canDrawOverlays(ctx)) return;
        try {
            Intent i = new Intent(ctx, WidgetOverlayService.class);
            i.setAction(ACTION_SHOW);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
        }
    }

    static String kindOf(Context c, int slot) {
        if (c == null) return WidgetOverlay.KIND_CHART;
        return WidgetOverlay.normalizeKind(Api.prefs(c).getString(WidgetOverlay.slotKey(WidgetOverlay.K_KIND, slot), WidgetOverlay.KIND_CHART));
    }

    static String sideOf(Context c, int slot) {
        if (c == null) return "R";
        return "L".equals(Api.prefs(c).getString(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot), "R")) ? "L" : "R";
    }

    /** Saved MM Cycle Guide symbol of one slot id; a removed Pattern Agent tab keeps its old pair. */
    static String mmSymbol(Context c, int id) {
        if (c == null) return null;
        try {
            String s = MmPlaybookWidgetProvider.savedSymbol(c, id);
            if (s != null) return s;
            // v3.63: old Pattern Agent floating tabs stored their pair under pat_pair_<id>.
            String old = Api.prefs(c).getString("pat_pair_" + id, null);
            if (old != null && old.trim().length() > 0) {
                old = old.trim();
                MmPlaybookWidgetProvider.setSymbol(c, id, old);
                return old;
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    /** Saved pair (E8 code) of one slot, or null when it has none. */
    static String overlayPair(Context c, int slot) {
        if (c == null) return null;
        String k = kindOf(c, slot);
        int id = WidgetOverlay.slotId(slot);
        try {
            if (WidgetOverlay.KIND_MM.equals(k)) return mmSymbol(c, id);
            if (WidgetOverlay.KIND_CHART.equals(k)) return ChartWidgetProvider.pairOf(c, id);
        } catch (Exception ignored) {
        }
        return null;
    }

    /** Time frame text of one slot for the tab and the state line ("H1", "M15", "4H", ...). */
    static String overlayTf(Context c, int slot) {
        if (c == null) return "";
        String k = kindOf(c, slot);
        int id = WidgetOverlay.slotId(slot);
        try {
            if (WidgetOverlay.KIND_MM.equals(k)) return "";
            if (WidgetOverlay.KIND_CHART.equals(k)) return ChartData.tfLabel(ChartWidgetProvider.tfOf(c, id));
        } catch (Exception ignored) {
        }
        return "";
    }

    /** True when the slot has what it needs to show (the pair kinds need a pair first). */
    static boolean overlayReady(Context c, int slot) {
        if (c == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return false;
        String k = kindOf(c, slot);
        return !WidgetOverlay.isPairKind(k) || overlayPair(c, slot) != null;
    }

    /** Slots that are on AND ready (these have a tab and get rendered). */
    static List<Integer> activeSlots(Context c) {
        List<Integer> out = new ArrayList<Integer>();
        if (c == null) return out;
        for (int i = 0; i < WidgetOverlay.MAX_SLOTS; i++) {
            if (isSlotOn(c, i) && overlayReady(c, i)) out.add(i);
        }
        return out;
    }

    static int activeCount(Context c) {
        return activeSlots(c).size();
    }

    /** Selected slot in the MainActivity card (ov_sel), clamped 0..MAX_SLOTS-1. */
    static int selectedSlot(Context c) {
        if (c == null) return 0;
        int i = Api.prefs(c).getInt(WidgetOverlay.K_SEL, 0);
        return Math.max(0, Math.min(i, WidgetOverlay.MAX_SLOTS - 1));
    }

    static void setSelectedSlot(Context c, int slot) {
        if (c == null) return;
        int s = Math.max(0, Math.min(slot, WidgetOverlay.MAX_SLOTS - 1));
        Api.prefs(c).edit().putInt(WidgetOverlay.K_SEL, s).apply();
    }

    /** Next free slot (lowest slot that is off), or -1 when all 24 are on. */
    static int nextFreeSlot(Context c) {
        if (c == null) return -1;
        for (int i = 0; i < WidgetOverlay.MAX_SLOTS; i++) {
            if (!isSlotOn(c, i)) return i;
        }
        return -1;
    }

    /** Size scale of one slot: Mini (0), 1x small, 2x medium (default), 3x large (v3.57). */
    static int slotScale(Context c, int slot) {
        if (c == null) return WidgetOverlay.SCALE_DEFAULT;
        return WidgetOverlay.normalizeScale(Api.prefs(c).getInt(WidgetOverlay.slotKey(WidgetOverlay.K_SCALE, slot), WidgetOverlay.SCALE_DEFAULT));
    }

    /** Card size in dp of the floating widget at the default size 2x (the widget builders lay out in dp). */
    static int[] cardSizeDp(Context c, String kind) {
        return cardSizeDp(c, kind, WidgetOverlay.SCALE_DEFAULT);
    }

    /** Card size in dp of the floating widget at a size scale (v3.39). */
    static int[] cardSizeDp(Context c, String kind, int scale) {
        DisplayMetrics dm = c.getResources().getDisplayMetrics();
        return WidgetOverlay.cardSizeDp(kind, dm.widthPixels, dm.heightPixels, dm.density, scale);
    }

    /** Card size in dp of one slot (its widget kind and its Mini / 1x / 2x / 3x size scale). */
    static int[] slotCardSizeDp(Context c, int slot) {
        return cardSizeDp(c, kindOf(c, slot), slotScale(c, slot));
    }

    /** v3.39: forget the saved card spot of one slot; the card opens next to its tab again. */
    static void resetCardSpot(Context ctx, int slot) {
        if (ctx == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return;
        Api.prefs(ctx).edit()
                .remove(WidgetOverlay.slotKey(WidgetOverlay.K_CX, slot))
                .remove(WidgetOverlay.slotKey(WidgetOverlay.K_CY, slot)).apply();
    }

    /** True when the tab of this slot was dragged and has its own saved y (px). */
    static boolean hasSavedY(Context c, int slot) {
        return c != null && Api.prefs(c).getInt(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot), -1) >= 0;
    }

    /** v3.39: how many active auto tabs (no saved y) sit on this side with a lower slot index than slot. */
    static int autoBefore(Context c, int slot, String side) {
        int n = 0;
        if (c == null) return 0;
        for (int s = 0; s < slot && s < WidgetOverlay.MAX_SLOTS; s++) {
            if (isSlotOn(c, s) && overlayReady(c, s) && side != null && side.equals(sideOf(c, s)) && !hasSavedY(c, s)) n++;
        }
        return n;
    }

    /** v3.39: how many active auto tabs (no saved y) are on this side. */
    static int autoCount(Context c, String side) {
        int n = 0;
        if (c == null) return 0;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
            if (isSlotOn(c, s) && overlayReady(c, s) && side != null && side.equals(sideOf(c, s)) && !hasSavedY(c, s)) n++;
        }
        return n;
    }

    /** Launcher widget ids plus every active slot id of this widget kind (v3.37: one id per tab). */
    static int[] withOverlay(Context c, String kind, int[] ids) {
        if (c == null) return ids;
        List<Integer> slots = new ArrayList<Integer>();
        for (int i = 0; i < WidgetOverlay.MAX_SLOTS; i++) {
            if (isSlotOn(c, i) && overlayReady(c, i) && kind != null && kind.equals(kindOf(c, i))) slots.add(i);
        }
        if (slots.isEmpty()) return ids;
        int n = ids == null ? 0 : ids.length;
        int[] out = new int[n + slots.size()];
        if (n > 0) System.arraycopy(ids, 0, out, 0, n);
        for (int j = 0; j < slots.size(); j++) out[n + j] = WidgetOverlay.slotId(slots.get(j));
        return out;
    }

    /** Update one launcher widget, or hand the RemoteViews to the floating tab of that slot. */
    static void applyRemoteViews(Context c, AppWidgetManager mgr, int id, RemoteViews rv) {
        if (rv == null) return;
        int slot = WidgetOverlay.slotOf(id);
        if (slot < 0) {
            if (mgr != null) mgr.updateAppWidget(id, rv);
            return;
        }
        deliver(c, slot, rv);
    }

    /** Send one rebuilt widget RemoteViews to the running overlay service (dropped when that tab is off). */
    static void deliver(Context c, int slot, RemoteViews rv) {
        if (c == null || rv == null) return;
        if (!running || !isSlotOn(c, slot)) {
            // v3.42: report the drop (it used to be silent: the card stayed on the built placeholder).
            Diag.log(c, "ov.rv", "skip slot=" + slot + " run=" + (running ? 1 : 0) + " on=" + (isSlotOn(c, slot) ? 1 : 0));
            return;
        }
        // v3.42: hand the RemoteViews straight to the running service (same process, main-thread post):
        // no Intent extra to parcel, no silent null / unparcelled RV on the way back.
        final WidgetOverlayService s = inst;
        if (s != null && s.main != null) {
            s.main.post(new Runnable() {
                @Override
                public void run() {
                    s.onRv(slot, rv);
                }
            });
            return;
        }
        try {
            Intent i = new Intent(c, WidgetOverlayService.class);
            i.setAction(ACTION_RV);
            i.putExtra(EXTRA_SLOT, slot);
            i.putExtra(EXTRA_RV, rv);
            c.startService(i);
        } catch (Exception e) {
            // Report it instead of swallowing it: the next 30 s refresh tries again.
            Diag.log(c, "ov.fail", "deliver slot=" + slot + " " + Diag.stack(e));
        }
    }

    /** v3.42: one RemoteViews update for a slot (called on the main thread, from deliver or ACTION_RV). */
    private void onRv(int slot, RemoteViews rv) {
        if (rv == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) {
            Diag.log(this, "ov.rv", "null slot=" + slot);
            return;
        }
        rvs.put(slot, rv);
        Diag.log(this, "ov.rv", "slot=" + slot);
        if (cardAdded && cardSlot == slot) {
            // v3.41: never swap the card view under a finger that drags it (that cancels the drag);
            // keep the newest RV and apply it when the drag ends.
            if (cardDragging) {
                rvPending = true;
                Diag.log(this, "ov.rv", "pending slot=" + slot);
            } else {
                applyCard();
            }
        }
        syncTabs();
    }

    /**
     * v3.41: rebuild one slot's widget card now and hand it to the overlay. The boot render can
     * arrive before this service runs (deliver drops it) and a plain renderAll skips a card whose
     * render signature did not change, so the open card would stay on the built "Loading ..." card.
     */
    static void requestSlotRender(Context c, int slot) {
        if (c == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return;
        int id = WidgetOverlay.slotId(slot);
        try {
            // v3.70: always drop the cached signature first, so a running service gets a fresh card even after a boot render was dropped.
            forgetSlot(c, slot);
            String kind = kindOf(c, slot);
            if (WidgetOverlay.KIND_CHART.equals(kind)) ChartWidgetProvider.renderOne(c, id);
            else if (WidgetOverlay.KIND_MM.equals(kind)) MmPlaybookWidgetProvider.renderOne(c, id);
            else if (WidgetOverlay.KIND_NEWS.equals(kind)) NewsWidgetProvider.renderAll(c);
            else TradePlanWidgetProvider.renderAll(c);
        } catch (Exception e) {
            Diag.log(c, "ov.rv", "req FAIL slot=" + slot + " " + Diag.stack(e));
        }
    }

    /** Start the overlay service when any slot is on, ready and allowed. */
    static void ensureRunning(Context ctx) {
        if (running) return;
        if (ctx == null) return;
        if (!isOn(ctx)) return;
        if (isHidden(ctx)) return;
        if (activeSlots(ctx).isEmpty()) return;
        if (!Settings.canDrawOverlays(ctx)) return;
        try {
            Intent i = new Intent(ctx, WidgetOverlayService.class);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
            // Background start limits: the app button always works.
        }
    }

    /** Show (turn on) one tab slot. Needs the overlay permission and, for pair kinds, a pair. */
    static void show(Context ctx, int slot) {
        if (ctx == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return;
        Api.prefs(ctx).edit()
                .putBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, slot), true)
                .putBoolean(WidgetOverlay.K_HIDDEN, false).apply(); // v3.83: adding or editing a tab shows the tabs again
        // v3.38: drop the cached render signature, so a hidden -> shown tab with unchanged data renders again.
        forgetSlot(ctx, slot);
        if (!Settings.canDrawOverlays(ctx)) return;
        if (!overlayReady(ctx, slot)) return;
        try {
            Intent i = new Intent(ctx, WidgetOverlayService.class);
            i.setAction(ACTION_SHOW);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
        }
    }

    /**
     * v3.74: redraw only the tab labels (pair, time frame, open trade P/L) of the
     * running overlay, after the 30 s widget tick fetched new open positions.
     * No tab sync, no extra refresh request.
     */
    static void refreshTabLabels(Context ctx) {
        if (!running || ctx == null) return;
        final WidgetOverlayService s = inst;
        if (s == null || s.main == null) return;
        s.main.post(new Runnable() {
            @Override
            public void run() {
                try {
                    for (Integer slot : new ArrayList<Integer>(s.tabs.keySet())) s.refreshTab(slot);
                } catch (Exception ignored) {
                }
            }
        });
    }

    /** Refresh the tab labels / tab windows of the running overlay after a kind, pair or slot change. */
    static void refreshTabsNow(Context ctx) {
        if (!running || ctx == null || isHidden(ctx)) return;
        try {
            Intent i = new Intent(ctx, WidgetOverlayService.class);
            i.setAction(ACTION_SHOW);
            ctx.startService(i);
        } catch (Exception ignored) {
        }
    }

    /** Hide one tab: its slot off, the tab and card removed, the pair list updated. */
    static void hide(Context ctx, int slot) {
        if (ctx == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return;
        boolean was = isSlotOn(ctx, slot);
        Api.prefs(ctx).edit().putBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, slot), false).apply();
        if (running) {
            try {
                Intent i = new Intent(ctx, WidgetOverlayService.class);
                i.setAction(ACTION_HIDE);
                i.putExtra(EXTRA_SLOT, slot);
                ctx.startService(i);
            } catch (Exception ignored) {
            }
        }
        if (was) {
            try {
                ChartWidgetProvider.syncPairs(ctx);
            } catch (Exception ignored) {
            }
        }
    }

    /** Hide every tab (all slots off). */
    static void hideAll(Context ctx) {
        if (ctx == null) return;
        boolean was = isOn(ctx);
        SharedPreferences.Editor ed = Api.prefs(ctx).edit();
        for (int i = 0; i < WidgetOverlay.MAX_SLOTS; i++) ed.putBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, i), false);
        ed.apply();
        if (running) {
            try {
                Intent i = new Intent(ctx, WidgetOverlayService.class);
                i.setAction(ACTION_HIDE);
                i.putExtra(EXTRA_SLOT, -1);
                ctx.startService(i);
            } catch (Exception ignored) {
            }
        }
        if (was) {
            try {
                ChartWidgetProvider.syncPairs(ctx);
            } catch (Exception ignored) {
            }
        }
    }

    /**
     * v3.38: drop the cached render signature of one slot in all 5 providers, so the next
     * refresh renders it again. Fixes hide -> show with unchanged data (the card stayed on
     * "Loading ..."); also used on add / edit / delete.
     */
    static void forgetSlot(Context ctx, int slot) {
        if (slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return;
        int id = WidgetOverlay.slotId(slot);
        try {
            ChartWidgetProvider.forgetSlot(id);
        } catch (Exception ignored) {
        }
        try {
            NewsWidgetProvider.forgetSlot(id);
        } catch (Exception ignored) {
        }
        try {
            TradePlanWidgetProvider.forgetSlot(id);
        } catch (Exception ignored) {
        }
        try {
            MmPlaybookWidgetProvider.forgetSlot(id);
        } catch (Exception ignored) {
        }
    }

    /**
     * v3.38: delete one tab: its slot keys (on / kind / side / y) and every per-widget pref
     * key of its virtual widget id (chart_pair_<id>, hl_tf_<id>, pat_result_<id>, ...) are
     * removed, its tab and card go away, and the watch lists are synced. The service stops
     * when it was the last tab.
     */
    static void deleteSlot(Context ctx, int slot) {
        if (ctx == null || slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return;
        boolean was = isSlotOn(ctx, slot);
        int id = WidgetOverlay.slotId(slot);
        SharedPreferences p = Api.prefs(ctx);
        SharedPreferences.Editor ed = p.edit();
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_ON, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_KIND, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_CX, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_CY, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_SCALE, slot));
        // Every per-widget setting is keyed <name>_<id>: chart_pair_990002, ctype_990002, pat_busy_990002, ...
        for (String key : new ArrayList<String>(p.getAll().keySet())) {
            if (key != null && key.endsWith("_" + id)) ed.remove(key);
        }
        ed.apply();
        forgetSlot(ctx, slot);
        if (running) {
            try {
                Intent i = new Intent(ctx, WidgetOverlayService.class);
                i.setAction(ACTION_HIDE);
                i.putExtra(EXTRA_SLOT, slot);
                ctx.startService(i);
            } catch (Exception ignored) {
            }
        }
        if (was) {
            try {
                ChartWidgetProvider.syncPairs(ctx);
            } catch (Exception ignored) {
            }
        }
    }

    /**
     * v3.37 / v3.38 / v3.63: switching the widget kind of a tab between the pair kinds
     * (Pair Chart <-> MM Cycle Guide) keeps the pair (and the time frame for Pair Chart)
     * when the new kind has no pair for this tab yet.
     */
    static void copyPairAcrossKinds(Context c, int slot, String fromKind, String toKind) {
        try {
            String from = WidgetOverlay.normalizeKind(fromKind);
            String to = WidgetOverlay.normalizeKind(toKind);
            if (c == null || !WidgetOverlay.isPairKind(from) || !WidgetOverlay.isPairKind(to) || from.equals(to)) return;
            if (overlayPair(c, slot) != null) return; // the new kind already has its own pair
            int id = WidgetOverlay.slotId(slot);
            String e8;
            int chartTf = ChartData.TF_H1;
            if (WidgetOverlay.KIND_CHART.equals(from)) {
                e8 = ChartWidgetProvider.pairOf(c, id);
                chartTf = ChartWidgetProvider.tfOf(c, id);
            } else {
                e8 = mmSymbol(c, id);
            }
            if (e8 == null) return;
            if (WidgetOverlay.KIND_CHART.equals(to)) {
                ChartWidgetProvider.setPair(c, id, e8);
                ChartWidgetProvider.setTf(c, id, chartTf);
            } else {
                MmPlaybookWidgetProvider.setSymbol(c, id, e8);
            }
        } catch (Exception ignored) {
        }
    }

    /** v3.38: side of the last (highest slot index) active tab on the screen, not counting excludeSlot; "R" when none. */
    static String lastTabSide(Context c, int excludeSlot) {
        String side = "R";
        if (c == null) return side;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
            if (s == excludeSlot) continue;
            if (isSlotOn(c, s) && overlayReady(c, s)) side = sideOf(c, s);
        }
        return side;
    }

    // ---------- lifecycle ----------

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        main = new Handler(Looper.getMainLooper());
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        createChannel();
        startForegroundCompat();
        readScreen();
        bottomInsetPx = dp(24);
        tabW = dp(28);
        tabH = dp(56);
        inst = this;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForegroundCompat();
        String act = intent != null ? intent.getAction() : null;
        if (ACTION_HIDE.equals(act)) {
            int slot = intent.getIntExtra(EXTRA_SLOT, -1);
            if (slot < 0) {
                SharedPreferences.Editor ed = Api.prefs(this).edit();
                for (int i = 0; i < WidgetOverlay.MAX_SLOTS; i++) ed.putBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, i), false);
                ed.apply();
                rvs.clear();
                removeAllTabs();
                closeCard();
                stopSelf();
                return START_NOT_STICKY;
            }
            Api.prefs(this).edit().putBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, slot), false).apply();
            rvs.remove(slot);
            removeTab(slot);
            if (cardAdded && cardSlot == slot) closeCard();
            stopIfIdle();
            return START_NOT_STICKY;
        }
        if (ACTION_HIDE_TABS.equals(act)) {
            // v3.83: hide every tab at once; the slots stay on and the service stays on (no stopSelf).
            hideTrash();
            closeCard();
            removeAllTabs();
            startForegroundCompat();
            Diag.log(this, "ov.hide", "tabs removed n=" + tabs.size());
            return START_STICKY;
        }
        if (ACTION_SHOW.equals(act)) {
            if (isHidden(this)) {
                // v3.83: a show request while the tabs are hidden leaves them hidden (the app clears the flag first).
                hideTrash();
                closeCard();
                removeAllTabs();
                startForegroundCompat();
                return START_STICKY;
            }
            syncTabs();
            // v3.39: a reset card spot / size change made in the dashboard reaches the open card.
            if (cardAdded && cardSlot >= 0 && !cardDragging) positionCard();
            Diag.log(this, "ov.show", "n=" + tabs.size());
            AdrStatusService.ensureRunning(this);
            AdrStatusService.requestRefresh(this);
            return START_STICKY;
        }
        if (ACTION_RV.equals(act)) {
            // v3.42: the fallback path (deliver hands the RV straight to the running instance when it can).
            try {
                int slot = intent.getIntExtra(EXTRA_SLOT, -1);
                RemoteViews rv = (RemoteViews) intent.getParcelableExtra(EXTRA_RV);
                onRv(slot, rv);
            } catch (Throwable t) {
                Diag.log(this, "ov.rv", "FAIL slot=" + intent.getIntExtra(EXTRA_SLOT, -1) + " " + Diag.stack(t));
            }
            return START_STICKY;
        }
        syncTabs();
        Diag.log(this, "ov.show", "n=" + tabs.size());
        AdrStatusService.ensureRunning(this);
        AdrStatusService.requestRefresh(this);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        if (inst == this) inst = null;
        try {
            main.removeCallbacksAndMessages(null);
            hideTrash();
            closeCard();
            removeAllTabs();
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    // ---------- notification ----------

    private void createChannel() {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null || Build.VERSION.SDK_INT < 26) return;
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Floating widget", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Shown while the floating widget tabs are on (over other apps).");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        } catch (Exception ignored) {
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(isHidden(this) ? "Floating widget tabs are hidden" : "Floating widget is on")
                .setContentText(isHidden(this)
                        ? "Open the app and tap Show overlay tabs to bring them back \u00b7 tap to open the app"
                        : "Tap a tab on the screen edge to open its widget card \u00b7 tap to open the app")
                .setContentIntent(pi)
                .setOngoing(true)
                .setShowWhen(false);
        return b.build();
    }

    private void startForegroundCompat() {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIF_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIF_ID, buildNotification());
            }
        } catch (Exception e) {
            try {
                startForeground(NOTIF_ID, buildNotification());
            } catch (Exception ignored) {
            }
        }
    }

    // ---------- screen metrics ----------

    private int dp(float v) {
        return AiDeskOverlay.dp(this, v);
    }

    private void readScreen() {
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                Rect b = wm.getCurrentWindowMetrics().getBounds();
                screenW = b.width();
                screenH = b.height();
            } else {
                screenW = getResources().getDisplayMetrics().widthPixels;
                screenH = getResources().getDisplayMetrics().heightPixels;
            }
        } catch (Exception e) {
            screenW = getResources().getDisplayMetrics().widthPixels;
            screenH = getResources().getDisplayMetrics().heightPixels;
        }
        if (screenW < 100 || screenH < 100) {
            screenW = 1080;
            screenH = 1920;
        }
    }

    private int statusBarHeight() {
        int h = 0;
        try {
            int id = getResources().getIdentifier("status_bar_height", "dimen", "android");
            if (id > 0) h = getResources().getDimensionPixelSize(id);
        } catch (Exception ignored) {
        }
        return h > 0 ? h : dp(24);
    }

    /** Top limit for the tabs and the card: below the status bar plus 8 dp. */
    private int topLimit() {
        return statusBarHeight() + dp(8);
    }

    /** Bottom limit: the lowest allowed bottom edge of a tab (above the gesture area). */
    private int bottomLimit() {
        return screenH - bottomInsetPx - dp(8);
    }

    // ---------- the edge tabs (one per active slot) ----------

    private final Runnable dimRun = new Runnable() {
        @Override
        public void run() {
            if (cardAdded || dragging) return;
            for (TabEntry t : tabs.values()) {
                try {
                    if (t.view != null) t.view.setAlpha(0.55f);
                } catch (Exception ignored) {
                }
            }
        }
    };

    private void scheduleDim() {
        if (main == null) return;
        main.removeCallbacks(dimRun);
        if (!tabs.isEmpty()) main.postDelayed(dimRun, DIM_MS);
    }

    /** Add the tabs of every active (on + ready) slot, refresh the labels, remove the tabs that are off. */
    private void syncTabs() {
        if (wm == null || main == null) return;
        try {
            boolean hidden = isHidden(this);
            if (hidden) {
                // v3.83: hidden = no tabs and no card; the service stays on (slots stay on, nothing is lost).
                closeCard();
                removeAllTabs();
                return;
            }
            for (Integer slot : new ArrayList<Integer>(tabs.keySet())) {
                boolean want = WidgetOverlay.tabShown(isSlotOn(this, slot), overlayReady(this, slot), hidden);
                if (!want) {
                    rvs.remove(slot);
                    removeTab(slot);
                    if (cardAdded && cardSlot == slot) closeCard();
                }
            }
            for (int i = 0; i < WidgetOverlay.MAX_SLOTS; i++) {
                if (!WidgetOverlay.tabShown(isSlotOn(this, i), overlayReady(this, i), hidden)) continue;
                if (tabs.containsKey(i)) refreshTab(i);
                else addTab(i);
            }
            // v3.39: the auto tabs (no saved y) on each edge fit the screen again.
            layoutTabs();
        } catch (Exception e) {
            Diag.log(this, "ov.tabs", Diag.stack(e));
        }
    }

    private void refreshTab(int slot) {
        TabEntry t = tabs.get(slot);
        if (t == null || t.view == null) return;
        try {
            String k = kindOf(this, slot);
            String pair = overlayPair(this, slot);
            t.view.setLabels(WidgetOverlay.tabLine1(k, pair), WidgetOverlay.tabLine2(k, overlayTf(this, slot)));
            // v3.74: live P/L line on the tab of that pair only (Pair Chart / MM Cycle Guide tabs with an open trade).
            OpenPositions.Pos pos = WidgetOverlay.isPairKind(k) && pair != null ? Api.currentOpenPositions(this).find(pair) : null;
            if (pos != null) t.view.setPnl(OpenPositions.tabText(pos), OpenPositions.color(OpenPositions.tone(pos), true));
            else t.view.setPnl("", 0);
            // v3.38 / v3.39: act on a saved side / y change made outside the drag (dashboard: edge switch, kind / pair edit).
            // A saved y is a dragged tab (it keeps its y); an auto tab (no saved y) is placed by layoutTabs.
            if (t.lp != null && !(dragging && touchSlot == slot)) {
                String side = sideOf(this, slot);
                int wantX = AiDesk.dockX(side, tabW, screenW, 0);
                boolean move = false;
                if (t.lp.x != wantX) {
                    t.lp.x = wantX;
                    t.view.setDockSide(side);
                    move = true;
                }
                int y = Api.prefs(this).getInt(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot), -1);
                if (y >= 0) {
                    int cy = AiDesk.clampY(y, tabH, topLimit(), bottomLimit());
                    if (t.lp.y != cy) {
                        t.lp.y = cy;
                        move = true;
                    }
                }
                if (move) wm.updateViewLayout(t.view, t.lp);
            }
        } catch (Exception ignored) {
        }
    }

    /**
     * v3.39: place the auto tabs (no saved y) of each edge so they fit the screen: fitY gives
     * 72 dp steps while they fit, then touching, then an even spread over the edge.
     * A dragged tab (saved y) keeps its y; the tab under the finger is not moved.
     */
    private void layoutTabs() {
        if (wm == null || tabs.isEmpty()) return;
        float d = getResources().getDisplayMetrics().density;
        for (int si = 0; si < 2; si++) {
            String side = si == 0 ? "L" : "R";
            int n = 0;
            for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
                if (tabs.containsKey(s) && side.equals(sideOf(this, s)) && !hasSavedY(this, s)) n++;
            }
            if (n == 0) continue;
            int k = 0;
            for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
                TabEntry t = tabs.get(s);
                if (t == null || t.lp == null || t.view == null) continue;
                if (!side.equals(sideOf(this, s)) || hasSavedY(this, s)) continue;
                int idx = k++;
                if (dragging && touchSlot == s) continue;
                try {
                    int wantY = WidgetOverlay.fitY(idx, n, screenH, tabH, topLimit(), bottomLimit(), d);
                    int wantX = AiDesk.dockX(side, tabW, screenW, 0);
                    boolean move = false;
                    if (t.lp.y != wantY) {
                        t.lp.y = wantY;
                        move = true;
                    }
                    if (t.lp.x != wantX) {
                        t.lp.x = wantX;
                        t.view.setDockSide(side);
                        move = true;
                    }
                    if (move) wm.updateViewLayout(t.view, t.lp);
                } catch (Exception ignored) {
                }
            }
        }
    }

    private void addTab(final int slot) {
        if (tabs.containsKey(slot)) {
            refreshTab(slot);
            return;
        }
        try {
            String side = sideOf(this, slot);
            SharedPreferences p = Api.prefs(this);
            int y = p.getInt(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot), -1);
            // v3.39: no saved y = auto tab: fitY places it among the auto tabs on its edge (a dragged tab keeps its y).
            if (y < 0) {
                y = WidgetOverlay.fitY(autoBefore(this, slot, side), autoCount(this, side), screenH, tabH, topLimit(), bottomLimit(), getResources().getDisplayMetrics().density);
            }
            final TabEntry t = new TabEntry();
            t.view = new TabView(this);
            t.view.setDockSide(side);
            t.lp = new WindowManager.LayoutParams(
                    tabW, tabH,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT);
            t.lp.gravity = Gravity.TOP | Gravity.START;
            t.lp.x = AiDesk.dockX(side, tabW, screenW, 0);
            t.lp.y = AiDesk.clampY(y, tabH, topLimit(), bottomLimit());
            t.view.setOnTouchListener(new View.OnTouchListener() {
                @Override
                public boolean onTouch(View v, MotionEvent e) {
                    return onTabTouch(slot, e);
                }
            });
            wm.addView(t.view, t.lp);
            t.added = true;
            t.view.setAlpha(1f);
            tabs.put(slot, t);
            refreshTab(slot);
            // Keep the edge back-gesture from taking touches on the tab (Android 10+).
            t.view.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= 29 && t.view != null) {
                            t.view.setSystemGestureExclusionRects(java.util.Collections.singletonList(new Rect(0, 0, tabW, tabH)));
                        }
                    } catch (Exception ignored) {
                    }
                }
            });
            scheduleDim();
        } catch (Exception e) {
            Diag.log(this, "ov.tab", "slot=" + slot + " " + Diag.stack(e));
        }
    }

    private void removeTab(int slot) {
        TabEntry t = tabs.remove(slot);
        if (t == null) return;
        try {
            wm.removeView(t.view);
        } catch (Exception ignored) {
        }
        t.added = false;
        if (touchSlot == slot) {
            touchSlot = -1;
            dragging = false;
            movedFar = false;
            swipeMode = false;
            hideTrash();
        }
        scheduleDim();
    }

    private void removeAllTabs() {
        for (Integer s : new ArrayList<Integer>(tabs.keySet())) removeTab(s);
        tabs.clear();
    }

    private boolean onTabTouch(int slot, MotionEvent e) {
        TabEntry t = tabs.get(slot);
        if (t == null || t.lp == null) return false;
        int action = e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            touchSlot = slot;
            downRawX = e.getRawX();
            downRawY = e.getRawY();
            downX = t.lp.x;
            downY = t.lp.y;
            dragging = false;
            movedFar = false;
            swipeMode = false;
            try {
                t.view.setAlpha(1f);
            } catch (Exception ignored) {
            }
            main.removeCallbacks(dimRun);
            return true;
        }
        if (touchSlot != slot) return false;
        if (action == MotionEvent.ACTION_MOVE) {
            float dx = e.getRawX() - downRawX;
            float dy = e.getRawY() - downRawY;
            int slop = ViewConfiguration.get(this).getScaledTouchSlop();
            if (!dragging && !movedFar && !swipeMode && (dx * dx + dy * dy) > (float) slop * slop) {
                // v3.57: a mostly horizontal move toward the screen center is a swipe to open the
                // card: swipe mode, the tab stays docked (no drag, no trash bin) until the release.
                swipeSide = AiDesk.sideForX(t.lp.x, tabW, screenW);
                if (WidgetOverlay.swipeAim(swipeSide, dx, dy)) {
                    swipeMode = true;
                    return true;
                }
                // Press and drag at once, like an edge panel handle: no long-press wait.
                movedFar = true;
                dragging = true;
                Haptic.tick(this);
                // v3.46: a small trash bin shows at the bottom of the screen while a tab is dragged.
                showTrash();
            }
            if (swipeMode) return true;
            if (dragging) {
                t.lp.x = AiDesk.clampX(downX + Math.round(dx), tabW, screenW);
                t.lp.y = AiDesk.clampY(downY + Math.round(dy), tabH, topLimit(), bottomLimit());
                try {
                    wm.updateViewLayout(t.view, t.lp);
                } catch (Exception ignored) {
                }
                updateTrashHot(t);
            }
            return true;
        }
        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
            if (swipeMode) {
                // v3.57: release of a swipe. Inward swipe of at least 24 dp = open the card like a tap
                // (openCard ticks the haptic once); a shorter swipe or a cancel leaves the tab as it is.
                boolean open = action == MotionEvent.ACTION_UP && WidgetOverlay.swipeOpen(swipeSide,
                        e.getRawX() - downRawX, e.getRawY() - downRawY,
                        WidgetOverlay.SWIPE_MIN_DP * getResources().getDisplayMetrics().density);
                swipeMode = false;
                dragging = false;
                movedFar = false;
                touchSlot = -1;
                if (open) {
                    Diag.log(this, "ov.swipe", "slot=" + slot + " side=" + swipeSide + " dx=" + Math.round(e.getRawX() - downRawX));
                    openCard(slot);
                } else if (!cardAdded) {
                    scheduleDim();
                }
                return true;
            }
            boolean wasTap = action == MotionEvent.ACTION_UP && !dragging && !movedFar;
            // v3.46: let go over the trash bin = remove this tab now (same as Delete in the overlay dashboard).
            boolean overTrash = dragging && action == MotionEvent.ACTION_UP && trashAdded && trashRect != null
                    && WidgetOverlay.trashHit(t.lp.x, t.lp.y, tabW, tabH, trashRect);
            hideTrash();
            if (overTrash) {
                dragging = false;
                movedFar = false;
                touchSlot = -1;
                Haptic.tick(this);
                Diag.log(this, "ov.trash", "drop slot=" + slot + " kind=" + kindOf(this, slot));
                deleteSlot(this, slot);
                return true;
            }
            if (dragging && action == MotionEvent.ACTION_UP) {
                // Let go: dock flush on the nearest edge and keep the height of this tab.
                String side = AiDesk.sideForX(t.lp.x, tabW, screenW);
                t.lp.x = AiDesk.dockX(side, tabW, screenW, 0);
                t.lp.y = AiDesk.clampY(t.lp.y, tabH, topLimit(), bottomLimit());
                try {
                    wm.updateViewLayout(t.view, t.lp);
                } catch (Exception ignored) {
                }
                try {
                    if (t.view != null) t.view.setDockSide(side);
                } catch (Exception ignored) {
                }
                Api.prefs(this).edit()
                        .putString(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot), side)
                        .putInt(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot), t.lp.y).apply();
                Haptic.tick(this);
                // v3.39: the other auto tabs on both edges fit the screen again (this tab now has its own y).
                layoutTabs();
            }
            dragging = false;
            movedFar = false;
            touchSlot = -1;
            if (wasTap) openCard(slot);
            else if (!cardAdded) scheduleDim();
            return true;
        }
        return false;
    }

    // ---------- v3.46 drag-to-trash (delete a tab without opening the app) ----------

    /** Show the red trash bin at the bottom center of the screen (not touchable: the drag keeps its touch stream). */
    private void showTrash() {
        try {
            if (trashView == null) trashView = new TrashView(this);
            trashRect = WidgetOverlay.trashBox(screenW, screenH, bottomInsetPx, getResources().getDisplayMetrics().density);
            int size = trashRect[2];
            if (trashLp == null) {
                trashLp = new WindowManager.LayoutParams(size, size,
                        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                                | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                                | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                        PixelFormat.TRANSLUCENT);
                trashLp.gravity = Gravity.TOP | Gravity.START;
            }
            trashLp.width = size;
            trashLp.height = size;
            trashLp.x = trashRect[0];
            trashLp.y = trashRect[1];
            trashHot = false;
            trashView.setAlpha(1f);
            ((TrashView) trashView).setHot(false);
            if (!trashAdded) {
                wm.addView(trashView, trashLp);
                trashAdded = true;
                Diag.log(this, "ov.trash", "show x=" + trashRect[0] + " y=" + trashRect[1] + " size=" + size);
            } else {
                wm.updateViewLayout(trashView, trashLp);
            }
            // Keep the bottom home gesture from taking touches near the bin.
            if (Build.VERSION.SDK_INT >= 29) {
                try {
                    trashView.setSystemGestureExclusionRects(java.util.Collections.singletonList(
                            new Rect(trashLp.x, trashLp.y, trashLp.x + size, trashLp.y + size)));
                } catch (Exception ignored) {
                }
            }
        } catch (Exception e) {
            Diag.log(this, "ov.trash", "show FAIL " + Diag.stack(e));
        }
    }

    /** Hide the trash bin (drag end, cancel, or tab removed). */
    private void hideTrash() {
        boolean wasHot = trashHot;
        trashHot = false;
        if (!trashAdded) return;
        try {
            wm.removeView(trashView);
        } catch (Exception ignored) {
        }
        trashAdded = false;
        if (wasHot) {
            try {
                Haptic.tick(this);
            } catch (Exception ignored) {
            }
        }
    }

    /** Light the bin up (haptic tick once) while the dragged tab center is over it. */
    private void updateTrashHot(TabEntry t) {
        if (!trashAdded || trashRect == null || t == null || t.lp == null) return;
        boolean hit = WidgetOverlay.trashHit(t.lp.x, t.lp.y, tabW, tabH, trashRect);
        if (hit == trashHot) return;
        trashHot = hit;
        try {
            if (trashView != null) trashView.setHot(hit);
        } catch (Exception ignored) {
        }
        if (hit) Haptic.tick(this);
    }

    /**
     * v3.46: red round trash bin with a white trash-can glyph, drawn on canvas (no
     * layout resource, not touchable). Hot while a dragged tab hovers over it:
     * brighter red, thicker white ring.
     */
    static final class TrashView extends View {
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Path path = new Path();
        private final float d;
        private boolean hot = false;

        TrashView(Context c) {
            super(c);
            d = c.getResources().getDisplayMetrics().density;
            setContentDescription("Remove tab");
        }

        void setHot(boolean h) {
            if (hot == h) return;
            hot = h;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas cv) {
            float w = getWidth();
            float h = getHeight();
            float cx = w / 2f;
            float cy = h / 2f;
            float r = Math.min(w, h) / 2f - 2f * d;
            if (r <= 0f) return;
            int red = hot ? 0xFFE53935 : 0xFFC62828;
            // red disc; brighter and a little bigger while a tab hovers over it
            p.setStyle(Paint.Style.FILL);
            p.setColor(red);
            cv.drawCircle(cx, cy, hot ? r : r - 1.5f * d, p);
            // white ring
            p.setStyle(Paint.Style.STROKE);
            p.setStrokeWidth((hot ? 2.6f : 1.6f) * d);
            p.setColor(0xFFFFFFFF);
            cv.drawCircle(cx, cy, r, p);
            // white trash-can glyph: lid bar, handle, body, two red slots
            p.setStyle(Paint.Style.FILL);
            p.setColor(0xFFFFFFFF);
            float lidY = cy - 0.30f * r;
            cv.drawRoundRect(cx - 0.44f * r, lidY, cx + 0.44f * r, lidY + 0.14f * r, 0.07f * r, 0.07f * r, p);
            cv.drawRoundRect(cx - 0.17f * r, cy - 0.45f * r, cx + 0.17f * r, lidY + 0.02f * r, 0.07f * r, 0.07f * r, p);
            path.reset();
            path.moveTo(cx - 0.34f * r, lidY + 0.22f * r);
            path.lineTo(cx + 0.34f * r, lidY + 0.22f * r);
            path.lineTo(cx + 0.26f * r, cy + 0.48f * r);
            path.lineTo(cx - 0.26f * r, cy + 0.48f * r);
            path.close();
            cv.drawPath(path, p);
            p.setColor(red);
            p.setStrokeWidth(0.09f * r);
            p.setStrokeCap(Paint.Cap.ROUND);
            cv.drawLine(cx - 0.12f * r, lidY + 0.36f * r, cx - 0.12f * r, cy + 0.36f * r, p);
            cv.drawLine(cx + 0.12f * r, lidY + 0.36f * r, cx + 0.12f * r, cy + 0.36f * r, p);
            p.setStrokeCap(Paint.Cap.BUTT);
        }
    }

    /** White edge tab drawn on canvas: green live dot, short pair name (or NEWS / PLAN), time frame line, and the open trade P/L line when there is one (v3.74). */
    static final class TabView extends View {
        private final GradientDrawable bg;
        private final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final float d;
        private String line1 = "...";
        private String line2 = "";
        private String pnlText = "";
        private int pnlColor = 0xFFDC2626;

        TabView(Context c) {
            super(c);
            d = c.getResources().getDisplayMetrics().density;
            bg = new GradientDrawable();
            bg.setShape(GradientDrawable.RECTANGLE);
            bg.setColor(0xFFFDFDFF);
            bg.setStroke(Math.max(1, Math.round(d)), 0xFFD5DBE6);
            bg.setCornerRadii(AiDesk.pillRadii("R", 12f * d));
            setContentDescription("Floating widget tab");
        }

        /** Square corners at the screen edge, round inner corners (edge panel handle look). */
        void setDockSide(String side) {
            bg.setCornerRadii(AiDesk.pillRadii(side, 12f * d));
            invalidate();
        }

        void setLabels(String l1, String l2) {
            line1 = l1 == null ? "" : l1;
            line2 = l2 == null ? "" : l2;
            invalidate();
        }

        /** v3.74: open trade P/L line (empty text = no open trade on this pair, the tab looks as before). */
        void setPnl(String text, int color) {
            pnlText = text == null ? "" : text;
            pnlColor = color;
            invalidate();
        }

        @Override
        protected void onDraw(Canvas cv) {
            int w = getWidth();
            int h = getHeight();
            bg.setBounds(0, 0, w, h);
            bg.draw(cv);
            float cx = w / 2f;
            p.setShader(null);
            p.setStyle(Paint.Style.FILL);
            // green live dot
            p.setColor(0xFF1EA35A);
            cv.drawCircle(cx, 12f * d, 2.1f * d, p);
            p.setTextAlign(Paint.Align.CENTER);
            if (pnlText != null && pnlText.length() > 0) {
                // v3.74: open trade P/L of this pair: pair, time frame, colored P/L (shrunk to fit the 28 dp tab).
                p.setColor(0xFF0F1B2D);
                p.setTypeface(Typeface.DEFAULT_BOLD);
                p.setTextSize(7.2f * d);
                cv.drawText(line1, cx, 23.5f * d, p);
                if (line2 != null && line2.length() > 0) {
                    p.setColor(0xFF5B6B80);
                    p.setTypeface(Typeface.DEFAULT);
                    p.setTextSize(5.6f * d);
                    cv.drawText(line2, cx, 33.5f * d, p);
                }
                p.setColor(pnlColor);
                p.setTypeface(Typeface.DEFAULT_BOLD);
                float size = 6.4f * d;
                float min = 3.8f * d;
                float maxW = w - 4f * d;
                p.setTextSize(size);
                while (size > min && p.measureText(pnlText) > maxW) {
                    size -= 0.25f * d;
                    p.setTextSize(size);
                }
                cv.drawText(pnlText, cx, 45.5f * d, p);
                return;
            }
            // line 1: short pair name / NEWS / PLAN
            p.setColor(0xFF0F1B2D);
            p.setTypeface(Typeface.DEFAULT_BOLD);
            p.setTextSize(7.4f * d);
            cv.drawText(line1, cx, 27f * d, p);
            // line 2: time frame
            if (line2 != null && line2.length() > 0) {
                p.setColor(0xFF5B6B80);
                p.setTypeface(Typeface.DEFAULT);
                p.setTextSize(6.2f * d);
                cv.drawText(line2, cx, 38f * d, p);
            }
        }
    }

    // ---------- the card window (tab tap = open; outside tap / Back / drag back = close) ----------

    /** Full-screen dim layer behind the card; Back closes it. */
    private final class CardRoot extends FrameLayout {
        CardRoot(Context c) {
            super(c);
        }

        // v3.42: a tap on the dim. It lands on an edge tab = switch the card to that tab's slot;
        // anywhere else = close the card (the old OnClickListener could only close).
        private float rootDownX;
        private float rootDownY;

        @Override
        public boolean dispatchKeyEvent(KeyEvent e) {
            if (e != null && e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
                if (e.getAction() == KeyEvent.ACTION_UP) {
                    Haptic.tick(WidgetOverlayService.this);
                    closeCard();
                }
                return true;
            }
            return super.dispatchKeyEvent(e);
        }

        @Override
        public boolean onTouchEvent(MotionEvent e) {
            if (e == null) return false;
            int action = e.getActionMasked();
            if (action == MotionEvent.ACTION_DOWN) {
                rootDownX = e.getRawX();
                rootDownY = e.getRawY();
                return true;
            }
            if (action == MotionEvent.ACTION_UP) {
                int hit = tabAt(e.getRawX(), e.getRawY());
                Haptic.tick(WidgetOverlayService.this);
                if (hit >= 0) openCard(hit);
                else closeCard();
                return true;
            }
            return true;
        }
    }

    /** v3.42: slot of the edge tab under a screen point (px, grown by 8 dp), or -1 when none. */
    private int tabAt(float rawX, float rawY) {
        int ex = dp(8);
        try {
            for (Map.Entry<Integer, TabEntry> en : tabs.entrySet()) {
                TabEntry t = en.getValue();
                if (t == null || t.lp == null) continue;
                if (rawX >= t.lp.x - ex && rawX <= t.lp.x + tabW + ex
                        && rawY >= t.lp.y - ex && rawY <= t.lp.y + tabH + ex) return en.getKey();
            }
        } catch (Exception ignored) {
        }
        return -1;
    }

    /** Open the card of one slot (or switch the open card to that slot). */
    private void openCard(int slot) {
        TabEntry t = tabs.get(slot);
        if (t == null || t.lp == null || !t.added) return;
        Haptic.tick(this);
        main.removeCallbacks(dimRun);
        try {
            if (t.view != null) t.view.setAlpha(1f);
        } catch (Exception ignored) {
        }
        Diag.log(this, "ov.open", "slot=" + slot + " rv=" + (rvs.get(slot) != null ? "yes" : "no"));
        cardSlot = slot;
        cardSide = AiDesk.sideForX(t.lp.x, tabW, screenW);
        cardTabY = t.lp.y;
        if (cardAdded) {
            // The card is already open: switch it to this tab.
            applyCard();
            AdrStatusService.requestRefresh(this);
            if (rvs.get(slot) == null) {
                Diag.log(this, "ov.rv", "req slot=" + slot);
                requestSlotRender(this, slot);
            }
            return;
        }
        try {
            if (cardRoot == null) {
                cardRoot = new CardRoot(this);
                cardRoot.setBackgroundColor(SCRIM);
                cardRoot.setFocusable(true);
                cardRoot.setFocusableInTouchMode(true);
                // v3.42: CardRoot.onTouchEvent handles dim taps (tab = switch card, else = close card);
                // cardHolder stays clickable, so touches on the card itself still go to the card / its widgets.
                cardHolder = new FrameLayout(this);
                cardHolder.setClickable(true);
                cardHolder.setLayoutParams(new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT));
                cardRoot.addView(cardHolder);
            }
            cardLp = new WindowManager.LayoutParams(
                    WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT);
            cardLp.gravity = Gravity.TOP | Gravity.START;
            cardLp.x = 0;
            cardLp.y = 0;
            wm.addView(cardRoot, cardLp);
            cardAdded = true;
            applyCard();
            cardRoot.requestFocus();
            AdrStatusService.requestRefresh(this);
            if (rvs.get(slot) == null) {
                // v3.41: no RV for this tab yet (e.g. the boot render came before the service ran): rebuild it now.
                Diag.log(this, "ov.rv", "req slot=" + slot);
                requestSlotRender(this, slot);
            }
        } catch (Exception e) {
            cardAdded = false;
            cardSlot = -1;
            Diag.log(this, "ov.card", Diag.stack(e));
        }
    }

    /** Close the card window (the tabs stay); the 3 s see-through runs again. */
    private void closeCard() {
        if (cardHolder != null) {
            cardHolder.removeAllViews();
            cardHolder.setOnClickListener(null);
        }
        cardContent = null;
        if (!cardAdded) {
            cardSlot = -1;
            return;
        }
        try {
            if (cardRoot != null) wm.removeView(cardRoot);
        } catch (Exception ignored) {
        }
        cardAdded = false;
        cardSlot = -1;
        cardDragging = false;
        cardStrip = false;
        tfScrollMode = false;
        tfScrolled = false;
        scrollerTouchSlot = -1;
        scrollerMoved = false;
        rvPending = false;
        if (!tabs.isEmpty()) scheduleDim();
    }

    /** Built-in card shown while the widget RemoteViews is not here yet, or when it fails to draw. */
    private void showBuiltCard(String text, boolean tapRefresh) {
        if (cardHolder == null) return;
        try {
            TextView tv = new TextView(this);
            tv.setText(text);
            tv.setTextColor(0xFF334155);
            tv.setTextSize(14f);
            tv.setGravity(Gravity.CENTER);
            tv.setPadding(dp(16), dp(16), dp(16), dp(16));
            GradientDrawable g = new GradientDrawable();
            g.setShape(GradientDrawable.RECTANGLE);
            g.setColor(0xFFFFFFFF);
            g.setCornerRadius(dp(10));
            g.setStroke(Math.max(1, dp(1)), 0xFFC9D2DE);
            tv.setBackground(g);
            tv.setClickable(true);
            tv.setLayoutParams(new FrameLayout.LayoutParams(cardW, cardH));
            // v3.41: the built card drags like the real card (onCardTouch returns false for touches it does not use).
            tv.setOnTouchListener(new View.OnTouchListener() {
                @Override
                public boolean onTouch(View bv, MotionEvent e) {
                    return onCardTouch(bv, e);
                }
            });
            if (tapRefresh) {
                View.OnClickListener l = new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        AdrStatusService.requestRefresh(WidgetOverlayService.this);
                        // v3.41: a plain refresh skips a card whose data did not change; force this tab's render.
                        if (cardSlot >= 0 && rvs.get(cardSlot) == null) {
                            Diag.log(WidgetOverlayService.this, "ov.rv", "req slot=" + cardSlot);
                            requestSlotRender(WidgetOverlayService.this, cardSlot);
                        }
                    }
                };
                tv.setOnClickListener(l);
                cardHolder.setOnClickListener(l);
            }
            cardHolder.addView(tv);
            cardContent = tv;
        } catch (Exception ignored) {
        }
    }

    /** Size and place the card next to the tab edge, apply the newest RemoteViews, hook the drag-back touch. */
    private void applyCard() {
        if (!cardAdded || cardHolder == null || cardSlot < 0) return;
        String kind = kindOf(this, cardSlot);
        float density = getResources().getDisplayMetrics().density;
        int[] px = WidgetOverlay.cardSizePx(kind, screenW, screenH, density, slotScale(this, cardSlot));
        cardW = px[0];
        cardH = px[1];
        cardHolder.removeAllViews();
        cardHolder.setOnClickListener(null);
        cardContent = null;
        if (!overlayReady(this, cardSlot)) {
            showBuiltCard("Pick a pair for this tab in the app\n(BTMM 3x ADR > Overlay widgets > Edit > Pair)", true);
        } else {
            RemoteViews rv = rvs.get(cardSlot);
            if (rv == null) {
                showBuiltCard("Loading " + WidgetOverlay.kindName(kind) + " ...\nTap to refresh", true);
            } else {
                try {
                    View v = rv.apply(this, cardHolder);
                    int kids = v instanceof ViewGroup ? ((ViewGroup) v).getChildCount() : -1;
                    if (v == null || kids == 0) {
                        Diag.log(this, "ov.apply", "slot=" + cardSlot + " FAIL " + (v == null ? "null view" : "no children"));
                        showBuiltCard("Widget card failed to draw\nNo views in the card\nTap to retry", true);
                    } else {
                        cardHolder.addView(v, new FrameLayout.LayoutParams(cardW, cardH));
                        // The card body (widget_root, clickable for the page open) is where the drag-back touch starts:
                        // chips are inner buttons and consume their own taps, so they keep working.
                        View body = v.findViewById(R.id.widget_root);
                        if (body == null) body = v;
                        body.setOnTouchListener(new View.OnTouchListener() {
                            @Override
                            public boolean onTouch(View bv, MotionEvent e) {
                                return onCardTouch(bv, e);
                            }
                        });
                        cardContent = v;
                        // v3.65: the black scroller on the right edge of a Pair Chart card changes the time frame.
                        if (WidgetOverlay.KIND_CHART.equals(kind)) {
                            final int slotSc = cardSlot;
                            View.OnTouchListener scL = new View.OnTouchListener() {
                                @Override
                                public boolean onTouch(View sv, MotionEvent e) {
                                    return onScrollerTouch(slotSc, sv, e);
                                }
                            };
                            View sc0 = v.findViewById(R.id.w_scroll);
                            if (sc0 != null) sc0.setOnTouchListener(scL);
                            View sc1 = v.findViewById(R.id.w_scroll_up);
                            if (sc1 != null) sc1.setOnTouchListener(scL);
                            View sc2 = v.findViewById(R.id.w_scroll_down);
                            if (sc2 != null) sc2.setOnTouchListener(scL);
                        }
                        Diag.log(this, "ov.apply", "slot=" + cardSlot + " ok kids=" + kids + " " + cardW + "x" + cardH);
                    }
                } catch (Throwable t) {
                    Diag.log(this, "ov.apply", "slot=" + cardSlot + " FAIL " + Diag.stack(t));
                    showBuiltCard("Widget card failed to draw\n" + t.getClass().getSimpleName()
                            + (t.getMessage() != null ? ": " + t.getMessage() : "") + "\nTap to retry", true);
                }
            }
        }
        positionCard();
    }

    /**
     * v3.39: place the card at its saved spot (ov_cx / ov_cy, dp, clamped to 8 dp side
     * margins, topLimit() and the bottom inset), or next to its tab (cardSide / cardTabY)
     * when the tab has no saved spot yet. While the finger drags the card, the drag owns
     * the position.
     */
    private void positionCard() {
        if (cardHolder == null) return;
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) cardHolder.getLayoutParams();
        lp.width = cardW;
        lp.height = cardH;
        lp.gravity = Gravity.TOP | Gravity.START;
        if (cardDragging) return;
        float d = getResources().getDisplayMetrics().density;
        if (d <= 0f) d = 1f;
        int m = dp(8);
        int xLo = m;
        int xHi = Math.max(m, screenW - m - cardW);
        int yLo = topLimit();
        int yHi = Math.max(yLo, screenH - bottomInsetPx - m - cardH);
        int x = "L".equals(cardSide) ? m : screenW - m - cardW;
        int y = cardTabY;
        int cxDp = -1;
        int cyDp = -1;
        if (cardSlot >= 0) {
            try {
                SharedPreferences p = Api.prefs(this);
                cxDp = p.getInt(WidgetOverlay.slotKey(WidgetOverlay.K_CX, cardSlot), -1);
                cyDp = p.getInt(WidgetOverlay.slotKey(WidgetOverlay.K_CY, cardSlot), -1);
            } catch (Exception ignored) {
            }
        }
        if (cxDp >= 0 && cyDp >= 0) {
            x = Math.round(cxDp * d);
            y = Math.round(cyDp * d);
        }
        x = Math.max(xLo, Math.min(x, xHi));
        y = Math.max(yLo, Math.min(y, yHi));
        lp.leftMargin = x;
        lp.topMargin = y;
        cardHolder.setLayoutParams(lp);
    }

    /** v3.39: save the card's left / top (dp) for one tab, so its next open returns to the same spot. */
    private void saveCardSpot(int slot, int xPx, int yPx) {
        if (slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return;
        float d = getResources().getDisplayMetrics().density;
        if (d <= 0f) d = 1f;
        try {
            Api.prefs(this).edit()
                    .putInt(WidgetOverlay.slotKey(WidgetOverlay.K_CX, slot), Math.round(xPx / d))
                    .putInt(WidgetOverlay.slotKey(WidgetOverlay.K_CY, slot), Math.round(yPx / d))
                    .apply();
        } catch (Exception ignored) {
        }
    }

    /** True when a screen point (px) is inside the open slot's tab rectangle grown by 20 dp (let go there = close). */
    private boolean cardOnTab(float rawX, float rawY) {
        TabEntry t = tabs.get(cardSlot);
        if (t == null || t.lp == null) return false;
        int ex = dp(20);
        try {
            return rawX >= t.lp.x - ex && rawX <= t.lp.x + tabW + ex
                    && rawY >= t.lp.y - ex && rawY <= t.lp.y + tabH + ex;
        } catch (Exception ignored) {
            return false;
        }
    }

    /**
     * v3.65: touch on the black chart scroller of a floating Pair Chart card.
     * Slide up = next time frame (H1 -> M15 -> H8 -> M1 -> H1), slide down =
     * previous one; a plain tap = next (same order as the vertical slide on the chart).
     */
    private boolean onScrollerTouch(int slot, View sv, MotionEvent e) {
        if (slot < 0 || slot >= WidgetOverlay.MAX_SLOTS) return false;
        int id = WidgetOverlay.slotId(slot);
        int action = e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            scrollerTouchSlot = slot;
            scrollerDownRawY = e.getRawY();
            scrollerMoved = false;
            try {
                sv.setPressed(false);
                sv.cancelLongPress();
            } catch (Exception ignored) {
            }
            return true;
        }
        if (scrollerTouchSlot != slot) return false;
        float dy = e.getRawY() - scrollerDownRawY; // up = negative
        if (action == MotionEvent.ACTION_MOVE) {
            int slop = ViewConfiguration.get(this).getScaledTouchSlop();
            if (!scrollerMoved && Math.abs(dy) < slop) return true;
            scrollerMoved = true;
            try {
                float maxShift = dp(12);
                View box = scrollerBoxView(sv);
                float ty = Math.max(-maxShift, Math.min(maxShift, dy * 0.4f));
                box.setTranslationY(ty);
            } catch (Exception ignored) {
            }
            return true;
        }
        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
            scrollerTouchSlot = -1;
            try {
                scrollerBoxView(sv).setTranslationY(0f);
            } catch (Exception ignored) {
            }
            boolean moved = scrollerMoved;
            scrollerMoved = false;
            if (action == MotionEvent.ACTION_UP) {
                int dir = moved && dy > 0 ? -1 : 1; // slide down = previous; slide up or tap = next
                Haptic.tick(this);
                ChartWidgetProvider.stepTf(this, id, dir);
                Diag.log(this, "ov.tf", "scroller slot=" + slot + (moved ? (dir > 0 ? " up" : " down") : " tap")
                        + " tf=" + ChartData.tfLabel(ChartWidgetProvider.tfOf(this, id)));
            }
            return true;
        }
        return false;
    }

    /** v3.65: the black scroller box of the open card (the touch target is one of its two halves). */
    private View scrollerBoxView(View fallback) {
        View box = cardContent != null ? cardContent.findViewById(R.id.w_scroll) : null;
        return box != null ? box : fallback;
    }

    /**
     * Card touch (v3.39: the card floats): a press on the top 24 dp title strip drags at
     * once; elsewhere a move past the touch slop drags (a plain tap keeps its normal widget
     * tap, e.g. open the page). The card follows the finger, clamped to the screen. On
     * release it STAYS where it is dropped and the spot is saved for that tab; when the
     * finger is let go on its tab (tab rect + 20 dp) the card closes instead and the saved
     * spot stays as it was.
     * v3.62: on a Pair Chart card, a vertical slide below the top strip changes the time
     * frame instead of moving the card: slide up = next (H1 -> M15 -> H8 -> M1 -> H1),
     * slide down = previous. One step per slide. A horizontal move still drags the card.
     */
    private boolean onCardTouch(View v, MotionEvent e) {
        if (cardHolder == null || cardW <= 0) return false;
        int action = e.getActionMasked();
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) cardHolder.getLayoutParams();
        if (action == MotionEvent.ACTION_DOWN) {
            cardDownRawX = e.getRawX();
            cardDownRawY = e.getRawY();
            cardDownL = lp.leftMargin;
            cardDownT = lp.topMargin;
            cardDragging = false;
            tfScrollMode = false;
            tfScrolled = false;
            cardStrip = e.getY() <= dp(24);
            return cardStrip;
        }
        if (action == MotionEvent.ACTION_MOVE) {
            float dx = e.getRawX() - cardDownRawX;
            float dy = e.getRawY() - cardDownRawY;
            if (!cardStrip && !cardDragging && WidgetOverlay.KIND_CHART.equals(kindOf(this, cardSlot))) {
                int slop = ViewConfiguration.get(this).getScaledTouchSlop();
                if (!tfScrollMode && WidgetOverlay.tfSwipeStart(dx, dy, slop)) tfScrollMode = true;
                if (tfScrollMode) {
                    if (!tfScrolled) {
                        int dir = WidgetOverlay.tfSwipeDir(dy, dp(WidgetOverlay.TF_SWIPE_DP));
                        if (dir != 0) {
                            tfScrolled = true;
                            try {
                                v.setPressed(false);
                                v.cancelLongPress();
                            } catch (Exception ignored) {
                            }
                            Haptic.tick(this);
                            ChartWidgetProvider.stepTf(this, WidgetOverlay.slotId(cardSlot), dir);
                            Diag.log(this, "ov.tf", "slot=" + cardSlot + " dir=" + dir);
                        }
                    }
                    return true;
                }
            }
            if (!cardDragging) {
                int slop = ViewConfiguration.get(this).getScaledTouchSlop();
                if (dx * dx + dy * dy <= (float) slop * slop) return cardStrip;
                cardDragging = true;
                try {
                    v.setPressed(false);
                    v.cancelLongPress();
                } catch (Exception ignored) {
                }
            }
            int m = dp(8);
            int maxX = Math.max(m, screenW - m - cardW);
            int nx = Math.max(m, Math.min(cardDownL + Math.round(dx), maxX));
            int lo = topLimit();
            int hi = screenH - bottomInsetPx - m - cardH;
            if (hi < lo) hi = lo;
            int ny = Math.max(lo, Math.min(cardDownT + Math.round(dy), hi));
            lp.leftMargin = nx;
            lp.topMargin = ny;
            cardHolder.setLayoutParams(lp);
            return true;
        }
        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
            boolean wasStrip = cardStrip;
            cardStrip = false;
            if (tfScrollMode) {
                tfScrollMode = false;
                tfScrolled = false;
                return true;
            }
            if (cardDragging) {
                cardDragging = false;
                if (action == MotionEvent.ACTION_CANCEL) {
                    // v3.41: a cancelled drag (lost touch stream) still keeps the card where it is now.
                    saveCardSpot(cardSlot, lp.leftMargin, lp.topMargin);
                    Diag.log(this, "ov.drop", "cancel slot=" + cardSlot + " " + lp.leftMargin + "," + lp.topMargin);
                } else {
                    if (cardOnTab(e.getRawX(), e.getRawY())) {
                        // Let go on its tab: the card goes back behind the edge (the saved spot stays as it was).
                        Haptic.tick(this);
                        closeCard();
                        return true;
                    }
                    // Let go anywhere else: the card stays here; remember the spot for this tab.
                    saveCardSpot(cardSlot, lp.leftMargin, lp.topMargin);
                    float d = getResources().getDisplayMetrics().density;
                    if (d <= 0f) d = 1f;
                    Diag.log(this, "ov.drop", "slot=" + cardSlot + " " + lp.leftMargin + "," + lp.topMargin
                            + " dp=" + Math.round(lp.leftMargin / d) + "," + Math.round(lp.topMargin / d));
                    Haptic.tick(this);
                }
                // v3.41: a RemoteViews update that came during the drag is applied now, at the saved spot.
                if (rvPending) {
                    rvPending = false;
                    if (cardAdded) applyCard();
                }
                return true;
            }
            return wasStrip;
        }
        return false;
    }

    /** Stop the service when no slot is on and ready any more. */
    private void stopIfIdle() {
        if (!tabs.isEmpty()) return;
        if (!activeSlots(this).isEmpty()) return;
        closeCard();
        removeAllTabs();
        stopSelf();
    }
}
