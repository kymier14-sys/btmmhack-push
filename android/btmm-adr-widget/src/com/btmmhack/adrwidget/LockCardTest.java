package com.btmmhack.adrwidget;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * v3.75: Pair Chart card over the lock screen (v3.76: transparent card in the
 * top left corner by default, look set in LockCardSettingsActivity).
 * Normal floating tabs are "Display over other apps" windows, and Android
 * hides those on the lock screen. This uses a full-screen intent notification
 * instead: when the screen turns on while the phone is locked, it asks the
 * system to open LockCardActivity over the lock screen. It needs the
 * "Full-screen notifications" special access (Android 14+; the button in
 * Overlay widgets opens that settings page). Uses the first Pair Chart
 * floating tab; no data is sent and no order is placed. Read only research
 * card, not financial advice.
 */
final class LockCardTest {
    static final String K_ON = "lock_card_on";
    static final String K_STATUS = "lock_card_status";
    private static final String CHANNEL_ID = "lock_card";
    private static final int NOTIF_ID = 45;

    private LockCardTest() {
    }

    static boolean isOn(Context c) {
        return c != null && Api.prefs(c).getBoolean(K_ON, false);
    }

    static void setOn(Context c, boolean on) {
        if (c == null) return;
        Api.prefs(c).edit().putBoolean(K_ON, on).apply();
    }

    /** First active Pair Chart floating tab slot, or -1 when none. */
    static int chartSlot(Context c) {
        if (c == null) return -1;
        for (int s = 0; s < WidgetOverlay.MAX_SLOTS; s++) {
            if (WidgetOverlayService.isSlotOn(c, s) && WidgetOverlayService.overlayReady(c, s)
                    && WidgetOverlay.KIND_CHART.equals(WidgetOverlayService.kindOf(c, s))) return s;
        }
        return -1;
    }

    /** True when the app may post a full-screen intent (Android 14+: user grant in special access). */
    static boolean fsiAllowed(Context c) {
        if (c == null) return false;
        if (Build.VERSION.SDK_INT >= 34) {
            try {
                NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
                return nm != null && nm.canUseFullScreenIntent();
            } catch (Exception e) {
                return false;
            }
        }
        return true;
    }

    static boolean notifEnabled(Context c) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            return nm != null && nm.areNotificationsEnabled();
        } catch (Exception e) {
            return false;
        }
    }

    static String status(Context c) {
        if (c == null) return "";
        return Api.prefs(c).getString(K_STATUS, "No lock screen trigger yet");
    }

    /** Save a short status line for the test card (shown in Overlay widgets) and the Diag log. */
    static void mark(Context c, String s) {
        if (c == null || s == null) return;
        String t = new SimpleDateFormat("HH:mm:ss", Locale.US).format(new Date());
        Api.prefs(c).edit().putString(K_STATUS, t + " " + s).apply();
        Diag.log(c, "lockcard", s);
    }

    private static void createChannel(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Lock screen card", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("Pair Chart card over the lock screen.");
            ch.setSound(null, null);
            ch.enableVibration(false);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        } catch (Exception ignored) {
        }
    }

    /** Called from the AdrStatusService screen-on receiver. Waits 350 ms so the lock screen is in place. */
    static void onScreenOn(Context c) {
        if (c == null || !isOn(c)) return;
        final Context app = c.getApplicationContext();
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override
            public void run() {
                trigger(app);
            }
        }, 350);
    }

    private static void trigger(Context c) {
        if (!isOn(c)) return;
        try {
            KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
            if (km == null || !km.isKeyguardLocked()) return; // unlocked phone: no card
        } catch (Exception e) {
            return;
        }
        int slot = chartSlot(c);
        if (slot < 0) {
            mark(c, "skipped: no Pair Chart tab is on");
            return;
        }
        if (!notifEnabled(c)) {
            mark(c, "blocked: app notifications are off");
            return;
        }
        if (!fsiAllowed(c)) {
            mark(c, "blocked: allow Full-screen notifications");
            return;
        }
        createChannel(c);
        try {
            Intent open = new Intent(c, LockCardActivity.class);
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(c, 7600450, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            String pair = WidgetOverlayService.overlayPair(c, slot);
            String tf = WidgetOverlayService.overlayTf(c, slot);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL_ID) : new Notification.Builder(c);
            b.setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle("Pair Chart \u00b7 " + WidgetOverlay.shortName(pair) + (tf != null && tf.length() > 0 ? " " + tf : ""))
                    .setContentText("Lock screen card \u00b7 tap to open")
                    .setContentIntent(pi)
                    .setFullScreenIntent(pi, true)
                    .setCategory(Notification.CATEGORY_REMINDER)
                    .setPriority(Notification.PRIORITY_HIGH)
                    .setAutoCancel(true)
                    .setOnlyAlertOnce(true)
                    .setShowWhen(false);
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            nm.notify(NOTIF_ID, b.build());
            mark(c, "screen on while locked \u2192 asked the system for the lock card");
        } catch (Exception e) {
            mark(c, "error: " + e.getClass().getSimpleName() + ": " + e.getMessage());
        }
    }

    /** Screen off: drop the pending test notification (the full-screen intent did not open, or the card is gone). */
    static void onScreenOff(Context c) {
        cancel(c);
    }

    static void cancel(Context c) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_ID);
        } catch (Exception ignored) {
        }
    }

    /** Settings page for the "Full-screen notifications" special access (Android 14+); API 34 intent. */
    static Intent fullScreenSettings(Context c) {
        Intent i;
        if (Build.VERSION.SDK_INT >= 34) {
            i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + c.getPackageName()));
        } else {
            i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            i.putExtra(Settings.EXTRA_APP_PACKAGE, c.getPackageName());
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return i;
    }
}
