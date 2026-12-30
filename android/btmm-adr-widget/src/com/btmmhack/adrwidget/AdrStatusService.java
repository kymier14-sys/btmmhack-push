package com.btmmhack.adrwidget;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Foreground service that fetches GET /api/tracker, /api/status,
 * /api/charts, /api/news, /api/trade-plan, /api/chip-settings,
 * /api/kill-switch, /api/reversals (v3.77) and /api/mm-playbook and updates
 * the 3x ADR widget, the 2 Page Dashboard widget, the Pair Chart widgets, the
 * News Releases widgets, the Trade Plan widget, the Kill Switch widget
 * (v3.44), the MM Cycle Guide widget (v3.60; v3.63 replaces the removed
 * Pattern Agent) and the Market Reversals widget (v3.77).
 * Started by the app (Start live updates), the widget update, or boot when the
 * user already turned live updates on. It only reads public JSON endpoints.
 *
 * v3.70 battery fixes: the timer is stopped while the phone screen is off and
 * starts again at once on screen on (home widgets are not visible then); the
 * slow endpoints (news, chip sizes) are fetched every 90 seconds and the MM
 * Playbook every 5 minutes, unless a widget refresh asks for all.
 * v3.82: the trade plan is fetched on every 30-second tick, so the page and
 * the widget get live equity (the server calls E8 account info at most once
 * every 30 s on that GET).
 */
public class AdrStatusService extends Service {
    static final String ACTION_REFRESH = "com.btmmhack.adrwidget.action.REFRESH";
    private static final String CHANNEL_ID = "adr_live";
    private static final int NOTIF_ID = 42;
    private static final long SLOW_FETCH_MS = 90000L;
    private static final long PLAYBOOK_FETCH_MS = 300000L;
    private static volatile boolean running = false;
    private ScheduledExecutorService exec;
    private ScheduledFuture<?> future;
    private long lastSlowMs = 0L;
    private long lastPlaybookMs = 0L;
    private volatile boolean busy = false;

    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String a = intent == null ? null : intent.getAction();
            if (Intent.ACTION_SCREEN_ON.equals(a)) {
                scheduleTicks(true);
                LockCardTest.onScreenOn(context); // v3.75 TEST: lock screen Pair Chart card
            } else if (Intent.ACTION_SCREEN_OFF.equals(a)) {
                stopTicks();
                LockCardTest.onScreenOff(context);
            }
        }
    };

    static boolean isRunning() {
        return running;
    }

    static void ensureRunning(Context ctx) {
        if (running) return;
        SharedPreferences p = Api.prefs(ctx);
        // Also runs while a floating widget tab is on and ready (v3.36 / v3.37: the 30 s refresh feeds the overlay cards too).
        if (!p.getBoolean(Api.K_WANT_LIVE, false) && WidgetOverlayService.activeCount(ctx) == 0) return;
        try {
            Intent i = new Intent(ctx, AdrStatusService.class);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
            // Background start limits: the app button always works.
        }
    }

    static void requestRefresh(Context ctx) {
        try {
            Intent i = new Intent(ctx, AdrStatusService.class);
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
        try {
            IntentFilter f = new IntentFilter();
            f.addAction(Intent.ACTION_SCREEN_ON);
            f.addAction(Intent.ACTION_SCREEN_OFF);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenReceiver, f, Context.RECEIVER_EXPORTED);
            else registerReceiver(screenReceiver, f);
        } catch (Exception ignored) {
            // If the receiver fails, the periodic tick still runs.
        }
        scheduleTicks(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForegroundCompat();
        if (intent != null && ACTION_REFRESH.equals(intent.getAction()) && exec != null && !exec.isShutdown()) {
            try {
                exec.execute(new Runnable() {
                    @Override
                    public void run() {
                        tick(true);
                    }
                });
            } catch (Exception ignored) {
            }
        }
        return START_STICKY;
    }

    /** True while the phone screen is on. Home widgets are not visible while it is off. */
    private boolean screenOn() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            return pm == null || pm.isInteractive();
        } catch (Exception e) {
            return true;
        }
    }

    /** Start (or restart) the 30 s timer when the screen is on; cancel it when the screen is off. */
    private synchronized void scheduleTicks(boolean immediate) {
        if (exec == null || exec.isShutdown()) return;
        if (future != null) {
            future.cancel(false);
            future = null;
        }
        if (!screenOn()) return;
        future = exec.scheduleWithFixedDelay(new Runnable() {
            @Override
            public void run() {
                tick(false);
            }
        }, immediate ? 0L : Api.POLL_MS, Api.POLL_MS, TimeUnit.MILLISECONDS);
    }

    private synchronized void stopTicks() {
        if (future != null) {
            future.cancel(false);
            future = null;
        }
    }

    private void tick(boolean forceAll) {
        if (busy) return;
        if (!screenOn()) return;
        busy = true;
        try {
            long now = SystemClock.elapsedRealtime();
            boolean slowDue = forceAll || lastSlowMs == 0L || now - lastSlowMs >= SLOW_FETCH_MS;
            boolean playbookDue = forceAll || lastPlaybookMs == 0L || now - lastPlaybookMs >= PLAYBOOK_FETCH_MS;
            Api.fetchOnce(this);
            Api.fetchAlerts(this);
            Api.fetchCharts(this);
            Api.fetchKillSwitch(this);
            Api.fetchOpenPositions(this);
            Api.fetchChartOrders(this); // v3.81: E8 SIM order dots on the Pair Chart cards
            Api.fetchReversals(this); // v3.77: Market Reversals dashboard widget
            Api.fetchTradePlan(this); // v3.82: every 30 s tick; the server does one live equity call at most every 30 s
            WidgetOverlayService.refreshTabLabels(this); // v3.74: open trade P/L on the floating screen tabs
            if (slowDue) {
                Api.fetchNews(this);
                Api.fetchChipSettings(this);
                lastSlowMs = now;
            }
            if (playbookDue) {
                Api.fetchMmPlaybook(this);
                lastPlaybookMs = now;
            }
            AdrWidgetProvider.renderAll(this);
            DashWidgetProvider.renderAll(this);
            ChartWidgetProvider.renderAll(this);
            NewsWidgetProvider.renderAll(this);
            TradePlanWidgetProvider.renderAll(this);
            KillSwitchWidgetProvider.renderAll(this);
            MmPlaybookWidgetProvider.renderAll(this);
            ReversalsWidgetProvider.renderAll(this); // v3.77: Market Reversals dashboard widget
            Diag.log(this, "svc.tick", "ok");
        } catch (Throwable t) {
            // Keep the last good data on screen.
            Diag.log(this, "svc.tick", Diag.stack(t));
        } finally {
            busy = false;
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "BTMM widget live status", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Keeps the home screen BTMM widgets up to date.");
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
                .setContentTitle("BTMM widgets are live")
                .setContentText("Updates the 3x ADR, 2 Page, Pair Chart, News, Trade Plan, Kill Switch, MM Cycle Guide and Market Reversals widgets every 30 seconds")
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
        try {
            unregisterReceiver(screenReceiver);
        } catch (Exception ignored) {
        }
        stopTicks();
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
