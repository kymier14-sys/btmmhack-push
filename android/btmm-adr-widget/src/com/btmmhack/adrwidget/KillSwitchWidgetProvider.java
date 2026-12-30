package com.btmmhack.adrwidget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

/**
 * OFF / ON kill-switch home screen widget (v3.44, TODO item 14, look B: white
 * status card, 4x2 = 250 x 132 dp). Home screen widget only: the two buttons
 * are the only way to change the kill switch.
 *
 * ON: one tap, POST /api/kill-switch {"off":false}. OFF: two taps inside 5 s
 * (first tap shows "Tap OFF again to stop" and an alarm clears it; second tap
 * POSTs {"off":true}); ON puts back the alert switches that were on before OFF.
 * Both POSTs are loopback only (the phone server marks them x-btmm-local: 1).
 * The server reply is saved as a compact payload in prefs; the 30 s service
 * updates it with GET /api/kill-switch (Api.fetchKillSwitch). A failed tap
 * shows "Could not switch: tap again" on the sub line for 15 s.
 *
 * Read only research tool: OFF stops this app's alerts and AI work; it cannot
 * close or open trades. Not financial advice.
 */
public class KillSwitchWidgetProvider extends AppWidgetProvider {
    static final String ACTION_ON = "com.btmmhack.adrwidget.KILL_ON";
    static final String ACTION_OFF = "com.btmmhack.adrwidget.KILL_OFF";
    static final String ACTION_ARM_EXPIRED = "com.btmmhack.adrwidget.KILL_ARM_EXPIRED";

    /** Last rendered signature per widget id: skips updates when nothing changed. */
    private static final Map<Integer, String> LAST_SIG = new HashMap<Integer, String>();

    static void forgetSlot(int id) {
        LAST_SIG.remove(id);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        try {
            Diag.log(context, "kill.onUpdate", "n=" + (appWidgetIds == null ? -1 : appWidgetIds.length));
            AdrStatusService.ensureRunning(context);
            renderIds(context, appWidgetManager, appWidgetIds, null, true);
            refreshAsync(context);
        } catch (Throwable t) {
            Diag.log(context, "kill.onUpdate", Diag.stack(t));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager, int appWidgetId, Bundle newOptions) {
        try {
            renderIds(context, appWidgetManager, new int[]{appWidgetId}, newOptions, true);
        } catch (Throwable t) {
            Diag.log(context, "kill.options", Diag.stack(t));
        }
    }

    @Override
    public void onEnabled(Context context) {
        try {
            AdrStatusService.ensureRunning(context);
            refreshAsync(context);
        } catch (Throwable t) {
            Diag.log(context, "kill.enabled", Diag.stack(t));
        }
    }

    @Override
    public void onDeleted(Context context, int[] appWidgetIds) {
        if (appWidgetIds == null) return;
        for (int id : appWidgetIds) LAST_SIG.remove(id);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_ON.equals(action)) {
            Haptic.tick(context);
            onTap(context, true);
            return;
        }
        if (ACTION_OFF.equals(action)) {
            Haptic.tick(context);
            onTap(context, false);
            return;
        }
        if (ACTION_ARM_EXPIRED.equals(action)) {
            onArmExpired(context);
            return;
        }
        super.onReceive(context, intent);
    }

    /** Button tap: ON = one tap POST off:false; OFF = arm then fire inside ARM_MS. */
    static void onTap(Context context, boolean on) {
        try {
            Context app = context.getApplicationContext();
            SharedPreferences p = Api.prefs(app);
            long now = System.currentTimeMillis();
            if (on) {
                p.edit().remove(KillSwitch.K_ARMED_UNTIL).apply();
                sendPost(app, false);
                return;
            }
            KillSwitch.Model m = KillSwitch.fromPayload(p.getString(Api.K_KS_PAYLOAD, null));
            if (m != null && m.off) {
                // Already OFF: nothing to do (one tap ON brings it back).
                renderAll(app);
                return;
            }
            long armed = p.getLong(KillSwitch.K_ARMED_UNTIL, 0L);
            if ("fire".equals(KillSwitch.tapOff(now, armed))) {
                p.edit().remove(KillSwitch.K_ARMED_UNTIL).apply();
                LAST_SIG.clear();
                renderAll(app);
                sendPost(app, true);
            } else {
                long until = now + KillSwitch.ARM_MS;
                p.edit().putLong(KillSwitch.K_ARMED_UNTIL, until).apply();
                LAST_SIG.clear();
                renderAll(app);
                scheduleArmExpired(app, until);
            }
        } catch (Throwable t) {
            Diag.log(context, "kill.tap", Diag.stack(t));
        }
    }

    /** Alarm after the 5 s prompt: clear the prompt and redraw. */
    private static void scheduleArmExpired(Context app, long untilMs) {
        try {
            AlarmManager am = (AlarmManager) app.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent i = new Intent(app, KillSwitchWidgetProvider.class).setAction(ACTION_ARM_EXPIRED)
                    .setData(Uri.parse("btmmkill://arm/1"));
            PendingIntent pi = PendingIntent.getBroadcast(app, 9, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.set(AlarmManager.RTC, untilMs + 100L, pi);
        } catch (Exception ignored) {
            // The card also clears the prompt on its next render.
        }
    }

    private static void onArmExpired(Context context) {
        try {
            Context app = context.getApplicationContext();
            SharedPreferences p = Api.prefs(app);
            long armed = p.getLong(KillSwitch.K_ARMED_UNTIL, 0L);
            if (armed > 0 && System.currentTimeMillis() >= armed) {
                p.edit().remove(KillSwitch.K_ARMED_UNTIL).apply();
                LAST_SIG.clear();
                renderAll(app);
            }
        } catch (Throwable t) {
            Diag.log(context, "kill.arm", Diag.stack(t));
        }
    }

    /** POST {off} on a worker thread; on 200 save the compact reply, else show the tap error. */
    private static void sendPost(final Context app, final boolean off) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Api.PostResult pr = Api.postKillSwitch(app, off);
                    SharedPreferences.Editor e = Api.prefs(app).edit();
                    if (pr != null && pr.body != null) {
                        try {
                            JSONObject o = new JSONObject(pr.body);
                            if (o.optBoolean("ok", false)) {
                                e.putString(Api.K_KS_PAYLOAD, KillSwitch.compact(o).toString())
                                        .putLong(Api.K_KS_OK, System.currentTimeMillis())
                                        .remove(KillSwitch.K_TAP_ERR).remove(KillSwitch.K_TAP_ERR_AT).apply();
                                LAST_SIG.clear();
                                Diag.log(app, "kill.post", (off ? "OFF" : "ON") + " ok");
                                renderAll(app);
                                return;
                            }
                        } catch (Exception ignored) {
                        }
                    }
                    String err = pr != null && pr.err != null && pr.err.length() > 0 ? pr.err : "no reply";
                    e.putString(KillSwitch.K_TAP_ERR, err).putLong(KillSwitch.K_TAP_ERR_AT, System.currentTimeMillis()).apply();
                    LAST_SIG.clear();
                    Diag.log(app, "kill.post", (off ? "OFF" : "ON") + " FAIL " + err);
                    renderAll(app);
                } catch (Throwable t) {
                    Diag.log(app, "kill.post", Diag.stack(t));
                }
            }
        }, off ? "kill-off" : "kill-on").start();
    }

    /** One-shot GET /api/kill-switch, then redraw (fresh state when the widget is added). */
    private static void refreshAsync(final Context context) {
        final Context app = context.getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    Api.fetchKillSwitch(app);
                    LAST_SIG.clear();
                    renderAll(app);
                } catch (Throwable t) {
                    Diag.log(app, "kill.refresh", Diag.stack(t));
                }
            }
        }, "kill-refresh").start();
    }

    /** Redraw every Kill Switch widget from the saved payload (30 s service, taps, alarm). */
    static void renderAll(Context context) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(context);
            int[] ids = mgr != null ? mgr.getAppWidgetIds(new ComponentName(context, KillSwitchWidgetProvider.class)) : null;
            renderIds(context, mgr, ids, null, false);
        } catch (Exception ignored) {
            // Never crash from a widget refresh.
        }
    }

    private static int[] sizeDp(Context context, AppWidgetManager mgr, int id, Bundle options) {
        int wDp = 0;
        int hDp = 0;
        try {
            Bundle o = options != null ? options : (mgr != null ? mgr.getAppWidgetOptions(id) : null);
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
        if (wDp <= 0) wDp = 250;
        if (hDp <= 0) hDp = 132;
        return new int[]{wDp, hDp};
    }

    private static void renderIds(Context context, AppWidgetManager mgr, int[] ids, Bundle options, boolean force) {
        if (mgr == null || ids == null || ids.length == 0) return;
        boolean one = ids.length == 1;
        SharedPreferences p = Api.prefs(context);
        long now = System.currentTimeMillis();
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        for (int id : ids) {
            try {
                int[] sz = sizeDp(context, mgr, id, one ? options : null);
                KillSwitch.Model m = KillSwitch.fromPayload(p.getString(Api.K_KS_PAYLOAD, null));
                long armed = p.getLong(KillSwitch.K_ARMED_UNTIL, 0L);
                if (armed > 0 && now >= armed) armed = 0; // stale prompt: not shown
                String tapErr = null;
                if (KillSwitch.tapErrFresh(p.getLong(KillSwitch.K_TAP_ERR_AT, 0L), now)) tapErr = p.getString(KillSwitch.K_TAP_ERR, null);
                KillSwitch.Texts t = KillSwitch.texts(m, armed, now, tapErr);
                String sig = signature(sz, m, t, armed > now, white);
                if (!force && sig.equals(LAST_SIG.get(id))) continue;
                RemoteViews rv = buildViews(context, id, t, sz[0], sz[1]);
                mgr.updateAppWidget(id, rv);
                LAST_SIG.put(id, sig);
                Diag.log(context, "kill.ok" + id, (m == null ? "nodata" : (m.off ? "OFF" : "ON")) + " " + sz[0] + "x" + sz[1] + (armed > now ? " armed" : ""));
            } catch (Throwable t) {
                // Never crash from a widget refresh.
                Diag.log(context, "kill.id" + id, Diag.stack(t));
            }
        }
    }

    private static String signature(int[] sz, KillSwitch.Model m, KillSwitch.Texts t, boolean armed, boolean white) {
        float sc = KillSwitch.scale(sz[0], sz[1]);
        StringBuilder b = new StringBuilder();
        b.append(white ? 'w' : 'd').append('|');
        b.append(sz[0]).append('x').append(sz[1]).append('|').append(sc);
        b.append('|').append(m == null ? "nodata" : (m.off ? "off" : "on") + ":" + m.at + ":" + m.alertsOn + ":" + (m.patternAuto ? 1 : 0) + ":" + (m.localBusy ? 1 : 0));
        b.append('|').append(t.pill).append('|').append(t.title).append('|').append(t.sub).append('|').append(t.subRed ? 1 : 0);
        b.append('|').append(t.alertsText).append('|').append(t.patternText).append('|').append(t.localText);
        b.append('|').append(t.offActive ? 1 : 0).append(t.onActive ? 1 : 0).append(armed ? 1 : 0);
        return b.toString();
    }

    /**
     * Mini card (v3.46): 2x2 square and other small sizes (KillSwitch.isMini).
     * Header (logo, KILL SWITCH, state pill), round badge + Everything ON / OFF
     * line and the red OFF | green ON buttons (active one = white ring + check).
     */
    private static RemoteViews buildMiniViews(Context context, int appWidgetId, KillSwitch.Texts t, int wDp, int hDp) {
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_kill_switch_mini);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_kill_switch_mini, white);
        float msc = KillSwitch.miniScale(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        rv.setTextViewText(R.id.k_state, t.pill);
        rv.setInt(R.id.k_state, "setBackgroundResource", white
                ? (t.pillOff ? R.drawable.kill_pill_off_light : R.drawable.kill_pill_on_light)
                : (t.pillOff ? R.drawable.kill_pill_off : R.drawable.kill_pill_on));
        rv.setTextColor(R.id.k_state, white
                ? (t.pillOff ? WidgetTheme.RED : WidgetTheme.GREEN)
                : (t.pillOff ? KillSwitch.C_RED_TXT : KillSwitch.C_GREEN_TXT));

        rv.setInt(R.id.k_badge, "setBackgroundResource", white
                ? (t.pillOff ? R.drawable.kill_badge_off_light : R.drawable.kill_badge_on_light)
                : (t.pillOff ? R.drawable.kill_badge_off : R.drawable.kill_badge_on));
        rv.setInt(R.id.k_badge, "setImageResource", white
                ? (t.pillOff ? R.drawable.ic_power_red_dark : R.drawable.ic_power_green_dark)
                : (t.pillOff ? R.drawable.ic_power_red : R.drawable.ic_power_green));
        rv.setTextViewText(R.id.k_big, t.title);
        rv.setTextColor(R.id.k_big, white
                ? (t.titleRed ? WidgetTheme.RED : WidgetTheme.GREEN)
                : (t.titleRed ? KillSwitch.C_RED : KillSwitch.C_GREEN));

        rv.setInt(R.id.k_off, "setBackgroundResource", t.offActive ? R.drawable.kill_btn_red_ring : R.drawable.kill_btn_red);
        rv.setInt(R.id.k_on, "setBackgroundResource", t.onActive ? R.drawable.kill_btn_green_ring : R.drawable.kill_btn_green);
        rv.setViewVisibility(R.id.k_off_chk, t.offActive ? View.VISIBLE : View.GONE);
        rv.setViewVisibility(R.id.k_on_chk, t.onActive ? View.VISIBLE : View.GONE);

        rv.setTextViewTextSize(R.id.k_head, TypedValue.COMPLEX_UNIT_SP, 7.2f * msc);
        rv.setTextViewTextSize(R.id.k_state, TypedValue.COMPLEX_UNIT_SP, 6.6f * msc);
        rv.setTextViewTextSize(R.id.k_big, TypedValue.COMPLEX_UNIT_SP, 10f * msc);
        rv.setTextViewTextSize(R.id.k_off_tx, TypedValue.COMPLEX_UNIT_SP, 10f * msc);
        rv.setTextViewTextSize(R.id.k_on_tx, TypedValue.COMPLEX_UNIT_SP, 10f * msc);

        int pad = Math.max(2, Math.round(4f * msc * density));
        int by = Math.max(1, Math.round(4f * msc * density));
        rv.setViewPadding(R.id.kill_root, pad, pad, pad, pad);
        rv.setViewPadding(R.id.k_off, 0, by, 0, by);
        rv.setViewPadding(R.id.k_on, 0, by, 0, by);

        // Taps: OFF (arm / fire) and ON (one tap) broadcast to this provider.
        Intent off = new Intent(context, KillSwitchWidgetProvider.class).setAction(ACTION_OFF)
                .setData(Uri.parse("btmmkill://off/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.k_off, PendingIntent.getBroadcast(context, appWidgetId * 10 + 2, off,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent on = new Intent(context, KillSwitchWidgetProvider.class).setAction(ACTION_ON)
                .setData(Uri.parse("btmmkill://on/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.k_on, PendingIntent.getBroadcast(context, appWidgetId * 10 + 1, on,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return rv;
    }

    private static RemoteViews buildViews(Context context, int appWidgetId, KillSwitch.Texts t, int wDp, int hDp) {
        if (KillSwitch.isMini(wDp, hDp)) return buildMiniViews(context, appWidgetId, t, wDp, hDp);
        RemoteViews rv = new RemoteViews(context.getPackageName(), R.layout.widget_kill_switch);
        boolean white = WidgetTheme.isWhite(context); // v3.69 global theme
        WidgetTheme.apply(rv, R.layout.widget_kill_switch, white);
        float sc = KillSwitch.scale(wDp, hDp);
        float density = context.getResources().getDisplayMetrics().density;

        // Header: KILL SWITCH + ON / OFF pill.
        rv.setTextViewText(R.id.k_state, t.pill);
        rv.setInt(R.id.k_state, "setBackgroundResource", white
                ? (t.pillOff ? R.drawable.kill_pill_off_light : R.drawable.kill_pill_on_light)
                : (t.pillOff ? R.drawable.kill_pill_off : R.drawable.kill_pill_on));
        rv.setTextColor(R.id.k_state, white
                ? (t.pillOff ? WidgetTheme.RED : WidgetTheme.GREEN)
                : (t.pillOff ? KillSwitch.C_RED_TXT : KillSwitch.C_GREEN_TXT));

        // Status block: round power badge + "Everything ON / OFF" + sub line.
        rv.setInt(R.id.k_badge, "setBackgroundResource", white
                ? (t.pillOff ? R.drawable.kill_badge_off_light : R.drawable.kill_badge_on_light)
                : (t.pillOff ? R.drawable.kill_badge_off : R.drawable.kill_badge_on));
        rv.setInt(R.id.k_badge, "setImageResource", white
                ? (t.pillOff ? R.drawable.ic_power_red_dark : R.drawable.ic_power_green_dark)
                : (t.pillOff ? R.drawable.ic_power_red : R.drawable.ic_power_green));
        rv.setTextViewText(R.id.k_big, t.title);
        rv.setTextColor(R.id.k_big, white
                ? (t.titleRed ? WidgetTheme.RED : WidgetTheme.GREEN)
                : (t.titleRed ? KillSwitch.C_RED : KillSwitch.C_GREEN));
        rv.setTextViewText(R.id.k_sub, t.sub);
        rv.setTextColor(R.id.k_sub, white
                ? (t.subRed ? WidgetTheme.RED : WidgetTheme.DIM)
                : (t.subRed ? KillSwitch.C_RED : KillSwitch.C_GREY));

        // Status rows: ALERTS / PATTERN AUTOS / LOCAL AI.
        rv.setTextViewText(R.id.k_v_alerts, t.alertsText);
        rv.setTextColor(R.id.k_v_alerts, white ? WidgetTheme.killText(t.alertsColor) : t.alertsColor);
        rv.setTextViewText(R.id.k_v_pattern, t.patternText);
        rv.setTextColor(R.id.k_v_pattern, white ? WidgetTheme.killText(t.patternColor) : t.patternColor);
        rv.setTextViewText(R.id.k_v_local, t.localText);
        rv.setTextColor(R.id.k_v_local, white ? WidgetTheme.killText(t.localColor) : t.localColor);

        // Buttons: the state now has the white ring + check mark.
        rv.setInt(R.id.k_off, "setBackgroundResource", t.offActive ? R.drawable.kill_btn_red_ring : R.drawable.kill_btn_red);
        rv.setInt(R.id.k_on, "setBackgroundResource", t.onActive ? R.drawable.kill_btn_green_ring : R.drawable.kill_btn_green);
        rv.setViewVisibility(R.id.k_off_chk, t.offActive ? View.VISIBLE : View.GONE);
        rv.setViewVisibility(R.id.k_on_chk, t.onActive ? View.VISIBLE : View.GONE);

        // Text sizes scale with the widget size.
        rv.setTextViewTextSize(R.id.k_head, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(8.2f, sc));
        rv.setTextViewTextSize(R.id.k_state, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(7.4f, sc));
        rv.setTextViewTextSize(R.id.k_big, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(11f, sc));
        rv.setTextViewTextSize(R.id.k_sub, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(6.7f, sc));
        rv.setTextViewTextSize(R.id.k_l_alerts, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(5.7f, sc));
        rv.setTextViewTextSize(R.id.k_l_pattern, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(5.7f, sc));
        rv.setTextViewTextSize(R.id.k_l_local, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(5.7f, sc));
        rv.setTextViewTextSize(R.id.k_v_alerts, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(7.4f, sc));
        rv.setTextViewTextSize(R.id.k_v_pattern, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(7.4f, sc));
        rv.setTextViewTextSize(R.id.k_v_local, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(7.4f, sc));
        rv.setTextViewTextSize(R.id.k_off_tx, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(11.6f, sc));
        rv.setTextViewTextSize(R.id.k_on_tx, TypedValue.COMPLEX_UNIT_SP, KillSwitch.sp(11.6f, sc));

        // Padding scales a little, with safe minimums.
        int pad = Math.max(3, Math.round(8f * sc * density));
        int by = Math.max(2, Math.round(6f * sc * density));
        int bx = Math.max(2, Math.round(4f * sc * density));
        rv.setViewPadding(R.id.kill_root, pad, pad, pad, pad);
        rv.setViewPadding(R.id.k_off, bx, by, bx, by);
        rv.setViewPadding(R.id.k_on, bx, by, bx, by);

        // Taps: OFF (arm / fire) and ON (one tap) broadcast to this provider.
        Intent off = new Intent(context, KillSwitchWidgetProvider.class).setAction(ACTION_OFF)
                .setData(Uri.parse("btmmkill://off/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.k_off, PendingIntent.getBroadcast(context, appWidgetId * 10 + 2, off,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent on = new Intent(context, KillSwitchWidgetProvider.class).setAction(ACTION_ON)
                .setData(Uri.parse("btmmkill://on/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.k_on, PendingIntent.getBroadcast(context, appWidgetId * 10 + 1, on,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return rv;
    }
}
