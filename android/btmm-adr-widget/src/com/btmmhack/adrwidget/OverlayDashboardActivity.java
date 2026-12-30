package com.btmmhack.adrwidget;

import android.Manifest;
import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.List;

/**
 * Overlay widget dashboard (v3.38; v3.39: card size 1x / 2x / 3x, reset card position):
 * manages the floating widget tabs (WidgetOverlayService)
 * in one list: Add widget (pick the type; v3.43: pair kinds open the bulk add list — tap
 * pairs, tap Done; news / trade plan add at once), Edit (widget type, pair, left / right edge, card size, reset card position) and
 * Delete (one tap removes the tab
 * and all its settings). Up to WidgetOverlay.MAX_SLOTS (24) tabs. Opened from MainActivity
 * ("Open overlay widget dashboard") and from the AI Desk DASHBOARDS panel ("Overlay
 * widgets"). A tab lives on the screen edge, not in this screen. Research overlay: no
 * orders, not financial advice.
 */
public class OverlayDashboardActivity extends Activity {
    private static final int COL_BG = 0xFF0B1220;
    private static final int COL_CARD = 0xFF101A2D;
    private static final int COL_TEXT = 0xFFE6EDF6;
    private static final int COL_DIM = 0xFF8AA0BD;
    private static final int COL_LINE = 0xFF1D2B44;
    private static final int COL_ACCENT = 0xFF4DA3FF;
    private static final int COL_BLUE_BTN = 0xFF17325A;
    private static final int COL_BTN_LINE = 0xFF2B4E82;
    private static final int COL_DEL_BG = 0xFF4A1D24;
    private static final int COL_DEL_LINE = 0xFF8A3A44;
    private static final int COL_WARN = 0xFFE5A50A;

    private static final int MODE_LIST = 0;
    private static final int MODE_ADD = 1;
    private static final int MODE_EDIT = 2;
    private static final int MODE_BULK = 3;
    private static final int REQ_PICK = 61;

    private LinearLayout root;
    private int mode = MODE_LIST;
    private int editSlot = -1;
    /** Slot made by the add view that waits for the pair picker (pair kinds); -1 when none. */
    private int pendingAddSlot = -1;
    /** v3.43 bulk add: the pair type, the picked pairs (e8, in list order), the catalog groups and the fetch flag. */
    private String bulkKind = WidgetOverlay.KIND_CHART;
    private final ArrayList<String> bulkSel = new ArrayList<String>();
    private boolean bulkCatalogAsked = false;
    private List<ChartData.Group> bulkGroups = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(COL_BG);
        scroll.setFillViewport(true);
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        int p = dp(18);
        root.setPadding(p, p, p, dp(28));
        scroll.addView(root);
        setContentView(scroll);
        mode = MODE_LIST;
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        // Start (or re-sync) the tabs when one is on and the overlay permission is given: after the
        // pair picker, the permission screen or a delete. Same calls as MainActivity.onResume.
        if (WidgetOverlayService.isOn(this) && Settings.canDrawOverlays(this) && WidgetOverlayService.activeCount(this) > 0) {
            AdrStatusService.ensureRunning(this);
            AdrStatusService.requestRefresh(this);
            WidgetOverlayService.ensureRunning(this);
            WidgetOverlayService.refreshTabsNow(this);
            ChartWidgetProvider.syncPairs(this);
        }
        if (mode == MODE_EDIT && (editSlot < 0 || !WidgetOverlayService.isSlotOn(this, editSlot))) {
            mode = MODE_LIST;
            editSlot = -1;
        }
        render();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_PICK) return;
        if (pendingAddSlot >= 0) {
            int slot = pendingAddSlot;
            pendingAddSlot = -1;
            if (resultCode == RESULT_OK && WidgetOverlayService.overlayReady(this, slot)) {
                finishAdd(slot);
            } else {
                // Back in the pair picker: drop the half-made tab and stay in the add view.
                WidgetOverlayService.deleteSlot(this, slot);
                Diag.log(this, "ov.dash", "add-cancel slot=" + slot);
                render();
            }
            return;
        }
        // Pair change of a tab in the edit view: the picker saved the pair and redrew the card.
        if (mode == MODE_EDIT && editSlot >= 0) {
            if (WidgetOverlayService.isSlotOn(this, editSlot) && WidgetOverlayService.overlayReady(this, editSlot)) {
                afterEdit(editSlot);
            }
            render();
        }
    }

    @Override
    public void onBackPressed() {
        if (mode == MODE_EDIT || mode == MODE_ADD || mode == MODE_BULK) {
            mode = MODE_LIST;
            editSlot = -1;
            bulkSel.clear();
            Haptic.tick(this);
            render();
            return;
        }
        super.onBackPressed();
    }

    // ---------- actions ----------

    /** Add view: one type button tapped. v3.43: a pair kind opens the bulk add view (pick the pairs, tap Done); news and trade plan add at once. */
    private void pickKindForAdd(final String kind) {
        if (WidgetOverlay.isPairKind(kind)) {
            if (WidgetOverlayService.nextFreeSlot(this) < 0) {
                Haptic.tick(this);
                toast(WidgetOverlay.MAX_SLOTS + " tabs max \u2014 delete one tab first");
                return;
            }
            Haptic.tick(this);
            mode = MODE_BULK;
            bulkKind = kind;
            bulkSel.clear();
            render();
            return;
        }
        final int slot = WidgetOverlayService.nextFreeSlot(this);
        if (slot < 0) {
            Haptic.tick(this);
            toast(WidgetOverlay.MAX_SLOTS + " tabs max \u2014 delete one tab first");
            return;
        }
        Haptic.tick(this);
        prepareNewSlot(slot, kind);
        finishAdd(slot);
    }

    /** Reset a free slot to a new tab of this kind (old per-widget settings of that slot removed, tab on). */
    private void prepareNewSlot(int slot, String kind) {
        int id = WidgetOverlay.slotId(slot);
        SharedPreferences p = Api.prefs(this);
        SharedPreferences.Editor ed = p.edit();
        for (String key : new ArrayList<String>(p.getAll().keySet())) {
            if (key != null && key.endsWith("_" + id)) ed.remove(key);
        }
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot));
        // v3.39: a new tab starts at the default card spot (next to its tab) and size 2x medium.
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_CX, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_CY, slot));
        ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_SCALE, slot));
        ed.putString(WidgetOverlay.slotKey(WidgetOverlay.K_KIND, slot), kind);
        ed.putBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, slot), true);
        ed.apply();
        WidgetOverlayService.forgetSlot(this, slot);
    }

    /** Add done: the tab is on with its kind (and pair); it lands on the last used edge, below the tabs there. */
    private void finishAdd(int slot) {
        pendingAddSlot = -1;
        String kind = WidgetOverlayService.kindOf(this, slot);
        boolean ready = WidgetOverlayService.overlayReady(this, slot);
        if (ready) {
            String side = WidgetOverlayService.lastTabSide(this, slot);
            Api.prefs(this).edit()
                    .putString(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot), side)
                    .remove(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot)).apply();
        }
        WidgetOverlayService.forgetSlot(this, slot);
        ChartWidgetProvider.syncPairs(this);
        Diag.log(this, "ov.dash", "add slot=" + slot + " kind=" + kind);
        mode = MODE_LIST;
        if (!ready) {
            render();
            toast("Pair missing: tap Edit and pick a pair");
            return;
        }
        if (!Settings.canDrawOverlays(this)) {
            toast("Tab added: " + WidgetOverlay.kindName(kind) + " \u2014 allow \u201cDisplay over other apps\u201d to show it");
            askOverlayPermission();
            render();
            return;
        }
        askNotifications();
        AdrStatusService.ensureRunning(this);
        WidgetOverlayService.show(this, slot);
        AdrStatusService.requestRefresh(this);
        render();
        toast("Tab added: " + WidgetOverlay.kindName(kind));
    }

    /** Delete one tab: its slot and all its settings go, the tab and card go, the watch list is synced. */
    private void deleteTab(final int slot) {
        Haptic.tick(this);
        String kind = WidgetOverlayService.kindOf(this, slot);
        WidgetOverlayService.deleteSlot(this, slot);
        Diag.log(this, "ov.dash", "del slot=" + slot + " kind=" + kind);
        if (editSlot == slot) {
            editSlot = -1;
            mode = MODE_LIST;
        }
        render();
        toast("Tab " + (slot + 1) + " deleted");
    }

    /** Edit view: a widget type button tapped (a pair tab keeps its pair when it moves to another pair kind). */
    private void setKind(final int slot, final String newKind) {
        String cur = WidgetOverlayService.kindOf(this, slot);
        if (newKind.equals(cur)) {
            Haptic.tick(this);
            return;
        }
        Haptic.tick(this);
        Api.prefs(this).edit().putString(WidgetOverlay.slotKey(WidgetOverlay.K_KIND, slot), newKind).apply();
        WidgetOverlayService.copyPairAcrossKinds(this, slot, cur, newKind);
        Diag.log(this, "ov.dash", "kind slot=" + slot + " " + cur + "->" + newKind);
        afterEdit(slot);
        render();
    }

    /** Edit view: switch the tab to the other screen edge (it stacks there at a fresh y). */
    private void switchEdge(final int slot) {
        String side = WidgetOverlayService.sideOf(this, slot);
        String next = "L".equals(side) ? "R" : "L";
        Haptic.tick(this);
        Api.prefs(this).edit()
                .putString(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot), next)
                .remove(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot)).apply();
        afterEdit(slot);
        render();
    }

    /** Edit view (v3.39; v3.57 adds Mini): cycle the card size Mini -> 1x small -> 2x medium -> 3x large; the card keeps its spot. */
    private void cycleScale(final int slot) {
        int cur = WidgetOverlayService.slotScale(this, slot);
        final int next = WidgetOverlay.nextScale(cur);
        Haptic.tick(this);
        Api.prefs(this).edit().putInt(WidgetOverlay.slotKey(WidgetOverlay.K_SCALE, slot), next).apply();
        Diag.log(this, "ov.dash", "scale slot=" + slot + " " + cur + "->" + next);
        afterEdit(slot);
        render();
    }

    /** Edit view (v3.39): drop the saved card spot; the card opens next to its tab again. */
    private void resetCardPosition(final int slot) {
        Haptic.tick(this);
        WidgetOverlayService.resetCardSpot(this, slot);
        WidgetOverlayService.refreshTabsNow(this);
        Diag.log(this, "ov.dash", "reset-pos slot=" + slot);
        render();
        toast("Card position reset: it opens next to its tab");
    }

    /** After an edit (kind / pair / edge / size): redraw the tab of this slot and keep the service in step. */
    private void afterEdit(int slot) {
        WidgetOverlayService.forgetSlot(this, slot);
        ChartWidgetProvider.syncPairs(this);
        boolean perm = Settings.canDrawOverlays(this);
        boolean ready = WidgetOverlayService.overlayReady(this, slot);
        if (perm && ready) {
            askNotifications();
            AdrStatusService.ensureRunning(this);
            WidgetOverlayService.show(this, slot);
            WidgetOverlayService.refreshTabsNow(this);
            AdrStatusService.requestRefresh(this);
        } else {
            // Not ready (a pair kind without a pair): syncTabs removes its tab; the row marks it "no pair yet".
            WidgetOverlayService.refreshTabsNow(this);
            if (!perm) askOverlayPermission();
        }
    }

    private boolean openPicker(int slot) {
        try {
            Intent i = new Intent(this, ChartConfigActivity.class);
            i.putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, WidgetOverlay.slotId(slot));
            startActivityForResult(i, REQ_PICK);
            return true;
        } catch (Exception e) {
            Diag.log(this, "ov.dash", "picker " + Diag.stack(e));
            return false;
        }
    }

    private void openEdit(final int slot) {
        Haptic.tick(this);
        editSlot = slot;
        mode = MODE_EDIT;
        render();
    }

    private void askOverlayPermission() {
        try {
            startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())));
        } catch (Exception ignored) {
        }
    }

    private void askNotifications() {
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            try {
                requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7);
            } catch (Exception ignored) {
            }
        }
    }

    private void toast(String s) {
        try {
            Toast.makeText(getApplicationContext(), s, Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
    }

    // ---------- views ----------

    private void render() {
        if (root == null) return;
        root.removeAllViews();
        if (mode == MODE_ADD) {
            renderAdd();
        } else if (mode == MODE_BULK) {
            renderBulk();
        } else if (mode == MODE_EDIT) {
            renderEdit();
        } else {
            renderList();
        }
    }

    private void header(String title, String sub) {
        root.addView(text(title, 22, COL_TEXT, true));
        TextView s = text(sub, 12, COL_DIM, false);
        LinearLayout.LayoutParams slp = wrap();
        slp.topMargin = dp(4);
        s.setLayoutParams(slp);
        root.addView(s);
    }

    private void addButton(Button b) {
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(10);
        b.setLayoutParams(lp);
        root.addView(b);
    }

    private void addHint(String s) {
        TextView t = text(s, 12, COL_DIM, false);
        LinearLayout.LayoutParams lp = wrap();
        lp.topMargin = dp(4);
        lp.leftMargin = dp(2);
        t.setLayoutParams(lp);
        root.addView(t);
    }

    private void renderList() {
        header("Overlay widgets", "Tabs on the screen edge \u00b7 add, edit or delete them here");
        boolean perm = Settings.canDrawOverlays(this);
        int active = WidgetOverlayService.activeCount(this);
        int on = 0;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) if (WidgetOverlayService.isSlotOn(this, s)) on++;
        String state = WidgetOverlay.dashboardState(active, perm) + WidgetOverlay.hiddenNote(WidgetOverlayService.isHidden(this));
        if (on > active) state += " \u00b7 " + (on - active) + " waiting for a pair";
        TextView st = text(state + "\nUp to " + WidgetOverlay.MAX_SLOTS + " tabs. Pair Chart: max 12 different pairs (server watch list). MM Cycle Guide: any E8 pair, picked symbols sync to the phone server. About 12 tabs fit on one edge.", 13, COL_DIM, false);
        st.setLineSpacing(0f, 1.3f);
        st.setBackground(card());
        int cp = dp(12);
        st.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams slp = wrap();
        slp.topMargin = dp(12);
        st.setLayoutParams(slp);
        root.addView(st);
        // v3.75 TEST: lock screen Pair Chart card (full-screen intent + showWhenLocked activity).
        root.addView(lockCard());

        addButton(button("\uff0b Add widget", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(OverlayDashboardActivity.this);
                mode = MODE_ADD;
                render();
            }
        }));

        int rows = 0;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
            if (!WidgetOverlayService.isSlotOn(this, s)) continue;
            rows++;
            root.addView(tabRow(s));
        }
        if (rows == 0) {
            TextView empty = text("No overlay widgets yet. Tap Add widget.", 13, COL_DIM, false);
            LinearLayout.LayoutParams elp = wrap();
            elp.topMargin = dp(14);
            empty.setLayoutParams(elp);
            root.addView(empty);
        }
        addButton(button("\u2039 Back to the app", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        }));
    }

    /** v3.75/v3.76 card in the Overlay widgets list: lock screen card status, on / off, customize and full-screen notifications. */
    private View lockCard() {
        boolean on = LockCardTest.isOn(this);
        boolean fsi = LockCardTest.fsiAllowed(this);
        boolean notif = LockCardTest.notifEnabled(this);
        int slot = LockCardTest.chartSlot(this);
        String pair = slot >= 0 ? WidgetOverlayService.overlayPair(this, slot) : null;
        String tf = slot >= 0 ? WidgetOverlayService.overlayTf(this, slot) : "";
        String uses = slot >= 0
                ? "Uses your first Pair Chart tab: " + WidgetOverlay.shortName(pair) + (tf != null && tf.length() > 0 ? " " + tf : "") + "."
                : "No Pair Chart floating tab is on. Turn on a Pair Chart tab first; the lock card uses it.";
        String s = "Shows a small Pair Chart card over the lock screen when you turn the screen on while locked. Tap the small card to open the full chart card.\n"
                + uses + "\n"
                + "Look: " + LockCardStyle.summary(this) + "\n"
                + "Full-screen notifications: " + (fsi ? "allowed" : "NOT allowed") + " \u00b7 App notifications: " + (notif ? "on" : "OFF") + "\n"
                + "Last: " + LockCardTest.status(this);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(card());
        int cp = dp(12);
        card.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams clp = wrap();
        clp.topMargin = dp(12);
        card.setLayoutParams(clp);
        card.addView(text("Lock screen card (v3.76)", 14, COL_TEXT, true));
        TextView stv = text(s, 12, on ? COL_DIM : COL_WARN, false);
        stv.setLineSpacing(0f, 1.3f);
        LinearLayout.LayoutParams slp = wrap();
        slp.topMargin = dp(6);
        stv.setLayoutParams(slp);
        card.addView(stv);
        Button tgl = button(on ? "Turn off lock card test" : "Turn on lock card test", !on, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(OverlayDashboardActivity.this);
                boolean now = !LockCardTest.isOn(OverlayDashboardActivity.this);
                LockCardTest.setOn(OverlayDashboardActivity.this, now);
                if (now) {
                    askNotifications();
                    AdrStatusService.ensureRunning(OverlayDashboardActivity.this);
                    if (!LockCardTest.fsiAllowed(OverlayDashboardActivity.this)) openFullScreenSettings();
                }
                render();
            }
        });
        LinearLayout.LayoutParams tlp = wrap();
        tlp.topMargin = dp(8);
        tgl.setLayoutParams(tlp);
        card.addView(tgl);
        Button cust = smallButton("Customize lock card \u25b8", COL_BLUE_BTN, COL_BTN_LINE, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(OverlayDashboardActivity.this);
                try {
                    startActivity(new Intent(OverlayDashboardActivity.this, LockCardSettingsActivity.class));
                } catch (Exception ignored) {
                }
            }
        });
        LinearLayout.LayoutParams clp2 = wrap();
        clp2.topMargin = dp(6);
        cust.setLayoutParams(clp2);
        card.addView(cust);
        Button perm = smallButton(fsi ? "Full-screen notifications: allowed" : "Allow full-screen notifications",
                COL_BLUE_BTN, COL_BTN_LINE, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(OverlayDashboardActivity.this);
                openFullScreenSettings();
            }
        });
        LinearLayout.LayoutParams plp = wrap();
        plp.topMargin = dp(6);
        perm.setLayoutParams(plp);
        card.addView(perm);
        return card;
    }

    /** Open the app's "Full-screen notifications" special access page; fall back to the app notification settings. */
    private void openFullScreenSettings() {
        try {
            startActivity(LockCardTest.fullScreenSettings(this));
        } catch (Exception e) {
            try {
                Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                i.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                startActivity(i);
            } catch (Exception ignored) {
            }
        }
    }

    private View tabRow(final int slot) {
        String kind = WidgetOverlayService.kindOf(this, slot);
        String pair = WidgetOverlayService.overlayPair(this, slot);
        String tf = WidgetOverlayService.overlayTf(this, slot);
        String side = WidgetOverlayService.sideOf(this, slot);
        boolean ready = WidgetOverlayService.overlayReady(this, slot);
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(card());
        int cp = dp(12);
        card.setPadding(cp, cp, cp, cp);
        LinearLayout.LayoutParams clp = wrap();
        clp.topMargin = dp(12);
        card.setLayoutParams(clp);
        card.addView(text(WidgetOverlay.rowTitle(slot, kind), 14, COL_TEXT, true));
        TextView sub = text(WidgetOverlay.rowSub(kind, pair, tf, side) + (ready ? "" : " \u00b7 no pair yet (not on screen)"), 12, ready ? COL_DIM : COL_WARN, false);
        LinearLayout.LayoutParams blp = wrap();
        blp.topMargin = dp(3);
        sub.setLayoutParams(blp);
        card.addView(sub);
        LinearLayout btns = new LinearLayout(this);
        btns.setOrientation(LinearLayout.HORIZONTAL);
        Button edit = smallButton("Edit", COL_BLUE_BTN, COL_BTN_LINE, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openEdit(slot);
            }
        });
        LinearLayout.LayoutParams elp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        elp.topMargin = dp(8);
        edit.setLayoutParams(elp);
        Button del = smallButton("Delete", COL_DEL_BG, COL_DEL_LINE, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                deleteTab(slot);
            }
        });
        LinearLayout.LayoutParams dlp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        dlp.topMargin = dp(8);
        dlp.leftMargin = dp(8);
        del.setLayoutParams(dlp);
        btns.addView(edit);
        btns.addView(del);
        card.addView(btns);
        return card;
    }

    private void renderAdd() {
        header("Add widget", "Pick the widget type \u00b7 pair widgets open the bulk pair list");
        for (int i = 0; i < WidgetOverlay.KINDS.length; i++) {
            final String kind = WidgetOverlay.KINDS[i];
            Button b = button(WidgetOverlay.KIND_NAMES[i], false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    pickKindForAdd(kind);
                }
            });
            LinearLayout.LayoutParams lp = wrap();
            lp.topMargin = dp(12);
            b.setLayoutParams(lp);
            root.addView(b);
            addHint(WidgetOverlay.kindHint(kind));
        }
        Button back = button("\u2039 Back to the list", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(OverlayDashboardActivity.this);
                mode = MODE_LIST;
                render();
            }
        });
        LinearLayout.LayoutParams blp = wrap();
        blp.topMargin = dp(18);
        back.setLayoutParams(blp);
        root.addView(back);
    }

    private void renderEdit() {
        final int slot = editSlot;
        if (slot < 0 || !WidgetOverlayService.isSlotOn(this, slot)) {
            mode = MODE_LIST;
            editSlot = -1;
            renderList();
            return;
        }
        final String curKind = WidgetOverlayService.kindOf(this, slot);
        header("Edit tab " + (slot + 1), "Tap a widget type, the pair, the edge or the card size \u00b7 the tab changes at once \u00b7 swipe the tab toward the screen center to open its card");
        for (int i = 0; i < WidgetOverlay.KINDS.length; i++) {
            final String k = WidgetOverlay.KINDS[i];
            boolean cur = k.equals(curKind);
            Button b = button((cur ? "\u2713 " : "") + WidgetOverlay.KIND_NAMES[i], cur, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    setKind(slot, k);
                }
            });
            LinearLayout.LayoutParams lp = wrap();
            lp.topMargin = i == 0 ? dp(12) : dp(8);
            b.setLayoutParams(lp);
            root.addView(b);
        }
        if (WidgetOverlay.isPairKind(curKind)) {
            final String pair = WidgetOverlayService.overlayPair(this, slot);
            final String tf = WidgetOverlayService.overlayTf(this, slot);
            String what = WidgetOverlay.KIND_MM.equals(curKind) ? "Symbol: " : "Pair: ";
            String label = pair != null
                    ? what + pair + " \u00b7 " + WidgetOverlay.tabLine2(curKind, tf) + " \u25b8 tap to change"
                    : what + "not set \u25b8 tap to pick one";
            Button pb = button(label, false, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Haptic.tick(OverlayDashboardActivity.this);
                    if (!openPicker(slot)) toast("Pair picker did not open");
                }
            });
            LinearLayout.LayoutParams lp = wrap();
            lp.topMargin = dp(14);
            pb.setLayoutParams(lp);
            root.addView(pb);
        } else {
            addHint("This widget shows no pair. Pair Chart and MM Cycle Guide use a pair.");
        }
        final String side = WidgetOverlayService.sideOf(this, slot);
        Button eb = button("Edge: " + WidgetOverlay.sideName(side) + " edge \u25b8 tap to switch to the " + ("L".equals(side) ? "right" : "left") + " edge", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                switchEdge(slot);
            }
        });
        LinearLayout.LayoutParams elp = wrap();
        elp.topMargin = dp(10);
        eb.setLayoutParams(elp);
        root.addView(eb);
        // v3.39: card size 1x small / 2x medium / 3x large; v3.57 adds Mini (the mini card, 150 x 160 dp). The card keeps its spot.
        final int scale = WidgetOverlayService.slotScale(this, slot);
        Button sb = button("Size: " + WidgetOverlay.scaleName(scale) + " \u25b8 tap to switch to " + WidgetOverlay.scaleName(WidgetOverlay.nextScale(scale)), false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                cycleScale(slot);
            }
        });
        LinearLayout.LayoutParams spl = wrap();
        spl.topMargin = dp(10);
        sb.setLayoutParams(spl);
        root.addView(sb);
        addHint("Mini (mini card) \u00b7 1x small \u00b7 2x medium (default) \u00b7 3x large (about the full screen width)");
        addButton(button("Reset card position", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                resetCardPosition(slot);
            }
        }));
        addHint("Reset card position: the card opens next to its tab again (drag the card anywhere to set a new spot).");
        boolean ready = WidgetOverlayService.overlayReady(this, slot);
        boolean perm = Settings.canDrawOverlays(this);
        String st = WidgetOverlay.slotStateText(slot, true, curKind, WidgetOverlayService.overlayPair(this, slot), WidgetOverlayService.overlayTf(this, slot), side)
                + (perm && ready ? " \u00b7 on screen" : !perm ? " \u00b7 overlay permission: NO" : " \u00b7 no pair yet (not on screen)");
        TextView sv = text(st, 12, perm && ready ? COL_DIM : COL_WARN, false);
        sv.setLineSpacing(0f, 1.25f);
        LinearLayout.LayoutParams slp = wrap();
        slp.topMargin = dp(14);
        sv.setLayoutParams(slp);
        root.addView(sv);
        addButton(button("Done \u2039 Back to the list", true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(OverlayDashboardActivity.this);
                mode = MODE_LIST;
                editSlot = -1;
                render();
            }
        }));
    }

    // ---------- v3.43: bulk add ----------

    /** Bulk add view: pick the pair type, tap the pairs (✓), tap Done to add one tab per pair on the last used edge. */
    private void renderBulk() {
        header("Bulk add tabs", "Pick the type, tap the pairs, tap Done");
        int free = 0;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) if (!WidgetOverlayService.isSlotOn(this, s)) free++;
        boolean chartKind = WidgetOverlay.KIND_CHART.equals(bulkKind);
        List<String> wl = chartKind ? ChartWidgetProvider.widgetPairs(this) : ChartWidgetProvider.mmWidgetPairs(this);
        int n = 0;
        for (int i = 0; i < WidgetOverlay.KINDS.length; i++) {
            final String k = WidgetOverlay.KINDS[i];
            if (!WidgetOverlay.isPairKind(k)) continue;
            boolean cur = k.equals(bulkKind);
            Button b = button((cur ? "\u2713 " : "") + WidgetOverlay.KIND_NAMES[i], cur, new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    Haptic.tick(OverlayDashboardActivity.this);
                    bulkKind = k;
                    render();
                }
            });
            LinearLayout.LayoutParams lp = wrap();
            lp.topMargin = n == 0 ? dp(12) : dp(8);
            n++;
            b.setLayoutParams(lp);
            root.addView(b);
        }
        String countText = chartKind
                ? wl.size() + " of " + ChartData.MAX_WIDGET_PAIRS + " pairs in the watch list"
                : wl.size() + " symbols in the MM Cycle Guide list";
        TextView st = text(bulkSel.size() + " selected \u00b7 " + free + " tabs free \u00b7 " + countText, 12, COL_DIM, false);
        LinearLayout.LayoutParams stlp = wrap();
        stlp.topMargin = dp(10);
        st.setLayoutParams(stlp);
        root.addView(st);
        List<ChartData.Group> groups = bulkGroups != null ? bulkGroups : ChartData.watchlistGroups();
        if (!bulkCatalogAsked) {
            bulkCatalogAsked = true;
            final Context app = getApplicationContext();
            new Thread(new Runnable() {
                @Override
                public void run() {
                    Api.fetchCatalog(app);
                    final List<ChartData.Group> gs = ChartData.catalogFromPayload(Api.savedCatalog(app));
                    runOnUiThread(new Runnable() {
                        @Override
                        public void run() {
                            if (mode == MODE_BULK && !isFinishing() && gs != null && !gs.isEmpty()) {
                                bulkGroups = gs;
                                render();
                            }
                        }
                    });
                }
            }).start();
        }
        for (final ChartData.Group g : groups) {
            if (g.items.isEmpty()) continue;
            if (g.label != null && g.label.length() > 0) {
                TextView head = text(g.label.toUpperCase(), 11, COL_DIM, true);
                int hp = dp(6);
                head.setPadding(dp(2), hp, dp(2), hp);
                LinearLayout.LayoutParams hlp = wrap();
                hlp.topMargin = dp(6);
                head.setLayoutParams(hlp);
                root.addView(head);
            }
            for (final ChartData.Choice ch : g.items) {
                boolean sel = bulkSel.contains(ch.e8);
                View row = getLayoutInflater().inflate(R.layout.chart_config_row, root, false);
                TextView sym = row.findViewById(R.id.cr_sym);
                TextView name = row.findViewById(R.id.cr_name);
                sym.setText(ch.name);
                name.setText((sel ? "\u2713 " : "") + ch.display);
                if (sel) {
                    name.setBackgroundColor(COL_BLUE_BTN);
                    name.setTextColor(COL_ACCENT);
                }
                row.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        bulkTap(ch.e8);
                    }
                });
                root.addView(row);
            }
        }
        addHint("New tabs go to the right edge (or the edge of your last tab), size 2x. Default time frame: Pair Chart H1. MM Cycle Guide: 15-minute schematic.");
        Button done = button(bulkSel.isEmpty() ? "Select at least one pair"
                : "Done \u2014 add " + bulkSel.size() + (bulkSel.size() == 1 ? " tab" : " tabs"), true, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                bulkDone();
            }
        });
        LinearLayout.LayoutParams dlp = wrap();
        dlp.topMargin = dp(14);
        done.setLayoutParams(dlp);
        root.addView(done);
        Button back = button("\u2039 Back", false, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(OverlayDashboardActivity.this);
                mode = MODE_LIST;
                bulkSel.clear();
                render();
            }
        });
        LinearLayout.LayoutParams blp = wrap();
        blp.topMargin = dp(8);
        back.setLayoutParams(blp);
        root.addView(back);
    }

    /** Bulk add: a pair row tapped — select / deselect it; Pair Chart blocks a new pair over the 12-pair watch-list limit. */
    private void bulkTap(String e8) {
        Haptic.tick(this);
        if (bulkSel.contains(e8)) {
            bulkSel.remove(e8);
            render();
            return;
        }
        if (WidgetOverlay.KIND_CHART.equals(bulkKind)) {
            List<String> wl = ChartWidgetProvider.widgetPairs(this);
            if (!wl.contains(e8)) {
                int fresh = 0;
                for (String s : bulkSel) if (!wl.contains(s)) fresh++;
                if (wl.size() + fresh >= ChartData.MAX_WIDGET_PAIRS) {
                    toast("12 pairs max (E8 call limit)");
                    return;
                }
            }
        }
        bulkSel.add(e8);
        render();
    }

    /** Bulk add: Done — one tab per selected pair, in list order, on the last used edge (right edge when no tab is on). */
    private void bulkDone() {
        Haptic.tick(this);
        if (bulkSel.isEmpty()) {
            toast("Select at least one pair");
            return;
        }
        int free = 0;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) if (!WidgetOverlayService.isSlotOn(this, s)) free++;
        boolean chartKind = WidgetOverlay.KIND_CHART.equals(bulkKind);
        List<String> wl = chartKind ? ChartWidgetProvider.widgetPairs(this) : ChartWidgetProvider.mmWidgetPairs(this);
        WidgetOverlay.BulkPlan plan = WidgetOverlay.bulkPlan(bulkSel, free, wl, chartKind ? ChartData.MAX_WIDGET_PAIRS : 1000);
        int skipped = plan.skippedSlots + plan.skippedPairs;
        if (plan.add.isEmpty()) {
            toast(chartKind ? "No tab added: no free slot or 12 pairs max" : "No tab added: no free slot");
            return;
        }
        StringBuilder slots = new StringBuilder();
        String side = "R";
        for (String e8 : plan.add) {
            int slot = WidgetOverlayService.nextFreeSlot(this);
            if (slot < 0) break;
            int id = WidgetOverlay.slotId(slot);
            SharedPreferences p = Api.prefs(this);
            SharedPreferences.Editor ed = p.edit();
            for (String key : new ArrayList<String>(p.getAll().keySet())) {
                if (key != null && key.endsWith("_" + id)) ed.remove(key);
            }
            ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot));
            ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_Y, slot));
            ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_CX, slot));
            ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_CY, slot));
            ed.remove(WidgetOverlay.slotKey(WidgetOverlay.K_SCALE, slot));
            ed.apply();
            String s2 = WidgetOverlayService.lastTabSide(this, slot);
            side = s2;
            if (WidgetOverlay.KIND_CHART.equals(bulkKind)) {
                ChartWidgetProvider.setPair(this, id, e8);
                ChartWidgetProvider.setTf(this, id, ChartData.TF_H1);
            } else {
                MmPlaybookWidgetProvider.setSymbol(this, id, e8);
            }
            Api.prefs(this).edit()
                    .putString(WidgetOverlay.slotKey(WidgetOverlay.K_KIND, slot), bulkKind)
                    .putString(WidgetOverlay.slotKey(WidgetOverlay.K_SIDE, slot), s2)
                    .putBoolean(WidgetOverlay.slotKey(WidgetOverlay.K_ON, slot), true).apply();
            WidgetOverlayService.forgetSlot(this, slot);
            Diag.log(this, "ov.dash", "add slot=" + slot + " kind=" + bulkKind);
            slots.append(slots.length() == 0 ? "" : ",").append(slot);
        }
        int added = plan.add.size();
        Diag.log(this, "ov.dash", "bulk kind=" + bulkKind + " added=" + added + " skipped=" + skipped + " slots=" + slots);
        ChartWidgetProvider.syncPairs(this);
        String msg = added + (added == 1 ? " tab added on the " : " tabs added on the ") + WidgetOverlay.sideName(side) + " edge"
                + (skipped > 0 ? " \u00b7 " + skipped + " skipped" : "");
        mode = MODE_LIST;
        bulkSel.clear();
        bulkGroups = null;
        bulkCatalogAsked = false;
        if (!Settings.canDrawOverlays(this)) {
            toast("Tabs saved \u2014 allow \u201cDisplay over other apps\u201d to show them");
            askOverlayPermission();
            render();
            return;
        }
        askNotifications();
        AdrStatusService.ensureRunning(this);
        String[] parts = slots.toString().split(",");
        for (String part : parts) {
            if (part.length() > 0) WidgetOverlayService.show(this, Integer.parseInt(part));
        }
        AdrStatusService.requestRefresh(this);
        render();
        toast(msg);
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private LinearLayout.LayoutParams wrap() {
        return new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
    }

    private GradientDrawable card() {
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(12));
        g.setColor(COL_CARD);
        g.setStroke(dp(1), COL_LINE);
        return g;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        return makeButton(label, primary ? COL_ACCENT : COL_BLUE_BTN, primary ? 0 : COL_BTN_LINE, primary ? COL_BG : COL_TEXT, 15, l);
    }

    private Button smallButton(String label, int bg, int line, View.OnClickListener l) {
        return makeButton(label, bg, line, COL_TEXT, 13, l);
    }

    private Button makeButton(String label, int bg, int stroke, int textColor, int sp, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextSize(sp);
        b.setTextColor(textColor);
        GradientDrawable g = new GradientDrawable();
        g.setCornerRadius(dp(10));
        g.setColor(bg);
        if (stroke != 0) g.setStroke(dp(1), stroke);
        b.setBackground(g);
        b.setOnClickListener(l);
        return b;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
