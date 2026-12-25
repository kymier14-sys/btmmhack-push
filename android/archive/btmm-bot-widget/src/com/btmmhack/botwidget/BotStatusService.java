package com.btmmhack.botwidget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Foreground service that fetches GET /api/bot every 15 s and updates the widget.
 * Started by the app (Start live updates), the widget update, or boot when the
 * user already turned live updates on. It only reads a public JSON endpoint.
 */
public class BotStatusService extends Service {
    static final String ACTION_REFRESH = "com.btmmhack.botwidget.action.REFRESH";
    private static final String CHANNEL_ID = "bot_live";
    private static final int NOTIF_ID = 41;
    private static volatile boolean running = false;
    private ScheduledExecutorService exec;
    private volatile boolean busy = false;

    static boolean isRunning() {
        return running;
    }

    static void ensureRunning(Context ctx) {
        if (running) return;
        SharedPreferences p = Api.prefs(ctx);
        if (!p.getBoolean(Api.K_WANT_LIVE, false)) return;
        try {
            Intent i = new Intent(ctx, BotStatusService.class);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
            // Background start limits: the app button always works.
        }
    }

    static void requestRefresh(Context ctx) {
        try {
            Intent i = new Intent(ctx, BotStatusService.class);
            i.setAction(ACTION_REFRESH);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
            // Background start limits: the app button always works.
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        createChannel();
        startForegroundCompat();
        exec = Executors.newSingleThreadScheduledExecutor();
        exec.scheduleWithFixedDelay(new Runnable() {
            @Override
            public void run() {
                tick();
            }
        }, 0L, Api.POLL_MS, TimeUnit.MILLISECONDS);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForegroundCompat();
        if (intent != null && ACTION_REFRESH.equals(intent.getAction()) && exec != null && !exec.isShutdown()) {
            try {
                exec.execute(new Runnable() {
                    @Override
                    public void run() {
                        tick();
                    }
                });
            } catch (Exception ignored) {
            }
        }
        return START_STICKY;
    }

    private void tick() {
        if (busy) return;
        busy = true;
        try {
            Api.fetchOnce(this);
            BotWidgetProvider.renderAll(this);
        } catch (Exception ignored) {
            // Keep the last good data on screen.
        } finally {
            busy = false;
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Bot live status", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Keeps the home screen bot status widget up to date.");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent pi = PendingIntent.getActivity(this, 3, open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle("BTMM bot status is live")
                .setContentText("Updates the home screen widget every 15 seconds")
                .setContentIntent(pi)
                .setOngoing(true)
                .setCategory(Notification.CATEGORY_SERVICE)
                .setShowWhen(false);
        return b.build();
    }

    private void startForegroundCompat() {
        Notification n = buildNotification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
        } else {
            startForeground(NOTIF_ID, n);
        }
    }

    @Override
    public void onDestroy() {
        running = false;
        if (exec != null) {
            exec.shutdownNow();
            exec = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
