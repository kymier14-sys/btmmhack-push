package com.btmmhack.adrwidget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONObject;

import java.util.Iterator;
import java.util.List;
import java.util.Locale;

/**
 * Phone alerts for new Pattern Agent LONG / SHORT signals (v3.25): after each
 * 30 s poll of /api/pattern/signals, every new directional result of a pair
 * that has a Pattern Agent widget gets one notification. Dedupe key is the
 * pair|time frame pair: the scan time (at) is saved in the prefs and each scan
 * alerts only once. A signal older than 15 minutes is marked seen without a
 * notification (first poll after install). Tap opens the /pattern dashboard.
 * Research only, no orders. Not financial advice.
 */
final class PatternAlerts {
    private static final String CHANNEL_ID = "pattern_signals";
    private static final String K_LAST = "pat_alerted_";
    private static final long MAX_AGE_SEC = 900L;

    private PatternAlerts() {}

    static void check(Context ctx) {
        try {
            String json = Api.savedPatternSignals(ctx);
            if (json == null) return;
            List<String> pairs = ChartWidgetProvider.patternWidgetPairs(ctx);
            if (pairs == null || pairs.isEmpty()) return;
            JSONObject o = new JSONObject(json);
            JSONObject last = o.optJSONObject("last");
            if (last == null) return;
            SharedPreferences p = Api.prefs(ctx);
            long now = System.currentTimeMillis() / 1000L;
            Iterator<String> it = last.keys();
            while (it.hasNext()) {
                String key = it.next();
                int bar = key.indexOf('|');
                if (bar <= 0) continue;
                String e8 = key.substring(0, bar);
                String tf = key.substring(bar + 1);
                if (!pairs.contains(e8)) continue;
                JSONObject r = last.optJSONObject(key);
                if (r == null || !r.optBoolean("ok", false)) continue;
                String bias = r.optString("bias", "").toUpperCase(Locale.US);
                if (!"LONG".equals(bias) && !"SHORT".equals(bias)) continue;
                long at = r.optLong("at", 0L);
                if (at <= 0 || at <= p.getLong(K_LAST + key, 0L)) continue;
                p.edit().putLong(K_LAST + key, at).apply();
                if (at < now - MAX_AGE_SEC) continue;
                notify(ctx, e8, tf, bias, r.optString("setup", ""), r.optInt("prob", 0), at, key);
            }
        } catch (Throwable t) {
            Diag.log(ctx, "pat.alert", Diag.stack(t));
        }
    }

    private static void notify(Context ctx, String e8, String tf, String bias, String setup, int prob, long at, String key) {
        try {
            if (Build.VERSION.SDK_INT >= 33
                    && ctx.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return;
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Pattern Agent signals", NotificationManager.IMPORTANCE_HIGH);
                ch.setDescription("New LONG / SHORT signals from the Pattern Agent bot for the pairs of your widgets.");
                nm.createNotificationChannel(ch);
            }
            PendingIntent pi = OpenActivity.pending(ctx, 9100 + Math.abs(key.hashCode() % 400), Dash.BASE_URL + "/pattern");
            String title = "Pattern Agent: " + e8 + " " + tf + " " + bias;
            String text = (prob > 0 ? prob + "%" : "signal") + (setup != null && setup.length() > 0 ? " \u00b7 " + setup : "")
                    + " \u00b7 " + PatternData.etTime(at) + " ET \u00b7 not financial advice";
            Notification.Builder b = Build.VERSION.SDK_INT >= 26
                    ? new Notification.Builder(ctx, CHANNEL_ID) : new Notification.Builder(ctx);
            b.setSmallIcon(R.drawable.ic_stat)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setStyle(new Notification.BigTextStyle().bigText(text))
                    .setContentIntent(pi)
                    .setAutoCancel(true)
                    .setCategory(Notification.CATEGORY_RECOMMENDATION)
                    .setShowWhen(true)
                    .setWhen(at * 1000L);
            int id = 7000 + (Math.abs(key.hashCode()) % 2000);
            nm.notify(id, b.build());
            Diag.log(ctx, "pat.alert.sent", e8 + " " + tf + " " + bias + (prob > 0 ? " " + prob + "%" : ""));
        } catch (Throwable t) {
            Diag.log(ctx, "pat.alert", Diag.stack(t));
        }
    }
}
