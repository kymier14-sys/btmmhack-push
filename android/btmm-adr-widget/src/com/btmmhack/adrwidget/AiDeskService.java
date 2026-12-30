package com.btmmhack.adrwidget;

import android.os.PowerManager;
import android.content.IntentFilter;
import android.content.BroadcastReceiver;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.File;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * AI Desk overlay button (v3.34, build 1; v3.35: edge panel drag). A small foreground service that
 * floats the Option B gradient sparkle pill over other apps (needs the
 * "Display over other apps" permission) and, on a tap, shows the Option 2
 * category menu (AI DESK, DASHBOARDS, TRADE) with the AI Desk panel (ASK,
 * CHART, live strip), the DASHBOARDS panel (the 7 pages) and, since v3.52,
 * the TRADE panel (manual market orders on the E8 SIM account: compact ticket,
 * pair picker, order details pod, keypad, confirm and result sheets; no dim in
 * trade mode; v3.53: the trade window wraps only the card, so taps outside pass
 * to the app below and the ticket stays open). Taps go to the phone server tap log (POST /api/desk/tap); pages
 * open in the browser; the live strip reads GET /api/desk/state. The trade
 * panel uses GET/POST /api/trade-panel (loopback only) and its own 10 s poll.
 * Not financial advice.
 */
public class AiDeskService extends Service {
    static final String ACTION_SHOW = "com.btmmhack.adrwidget.action.DESK_SHOW";
    static final String ACTION_HIDE = "com.btmmhack.adrwidget.action.DESK_HIDE";
    // v3.55: screen capture after the Android screen prompt (AI Desk SCREEN tile)
    static final String ACTION_SCREEN_CAPTURE = "com.btmmhack.adrwidget.action.DESK_SCREEN_CAPTURE";
    private static final String EXTRA_SCREEN_CODE = "screen_code";
    private static final String EXTRA_SCREEN_DATA = "screen_data";
    private static final String CHANNEL_ID = "ai_desk";
    private static final int NOTIF_ID = 43;
    private static final int MODE_NONE = 0;
    private static final int MODE_CAT = 1;
    private static final int MODE_AI = 2;
    private static final int MODE_DASH = 3;
    private static final int MODE_TRADE = 4;
    private static final long DIM_MS = 3000L;
    private static final long POLL_MS = 15000L;
    private static final long TRADE_POLL_MS = 10000L;
    private static final int TRADE_ARM_READ_MS = 15000;
    private static final int TRADE_ORDER_READ_MS = 75000;
    private static final int TRADE_RECONCILE_READ_MS = 30000;
    private static final int SCRIM = 0x66000000;
    private static volatile boolean running = false;

    private WindowManager wm;
    private Handler main;
    private ExecutorService exec;

    private int screenW = 1080;
    private int screenH = 1920;
    private int bottomInsetPx = 24;
    private int pillW;
    private int pillH;
    private View pillView;
    private WindowManager.LayoutParams pillLp;
    private boolean pillAdded = false;

    private MenuRoot menuRoot;
    private FrameLayout cardHolder;
    private WindowManager.LayoutParams menuLp;
    private boolean menuAdded = false;
    private int mode = MODE_NONE;
    // v3.40: last card measure / place of the open menu (for the desk.open Diag line).
    private int cardCx;
    private int cardCy;
    private int cardCw;
    private int cardCh;
    private View cardView;
    private AiDeskOverlay.Strip strip;
    private String strip1 = AiDesk.STRIP_NONE;
    private String strip2 = AiDesk.STRIP_NO_LINE;

    /** v3.70: stop the live strip / trade polls while the screen is off; start them again on screen on. */
    private final BroadcastReceiver screenReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String a = intent == null ? null : intent.getAction();
            if (Intent.ACTION_SCREEN_OFF.equals(a)) stopPoll();
            else if (Intent.ACTION_SCREEN_ON.equals(a) && menuAdded) startPoll();
        }
    };

    // ---------- TRADE panel state (v3.52, MODE_TRADE) ----------
    private final Random tradeRng = new Random();
    private TradePanel.View tradeView;
    private String tradeScreen = TradePanel.SCREEN_TICKET;
    private String tradePair = "";
    private String tradeLots = "0.01";
    private String tradeSl = "";
    private String tradeTp = "";
    private String tradeField;          // "lots" | "sl" | "tp" | null
    private boolean tradeFormOpen;
    private boolean tradeKeypadOpen;
    private long tradeGen;
    private boolean tradeArmBusy;
    private boolean tradeChecking;
    private boolean tradeSending;
    private String tradeLocalErr;
    private String tradeNetErr;
    private int tradeScrollY;
    private TradePanel.Confirm tradeConfirm;
    private TradePanel.Attempt tradeResult;
    private String tradeResultExtra;
    // Build 2 (v3.57): order type + price, ORDERS / POSITIONS lists, cancel / close / close all.
    private String tradeType = TradePanel.ORDER_TYPE_MARKET;
    private String tradePrice = "";
    private TradePanel.ActionConfirm tradeActionConfirm;
    private TradePanel.TradeAction tradeActionResult;
    private String tradeActionFrom = TradePanel.SCREEN_ORDERS;

    // Pill touch (edge panel style, v3.35): tap = menu; press and drag at once = move; let go =
    // dock flush on the nearest screen edge (square corners at the edge, see-through after 3 s at rest).
    private float downRawX;
    private float downRawY;
    private int downX;
    private int downY;
    private boolean dragging = false;
    private boolean movedFar = false;

    // ---------- static control (MainActivity, BootReceiver) ----------

    static boolean isRunning() {
        return running;
    }

    /** Start the button service when it is wanted and the overlay permission is granted. */
    static void ensureRunning(Context ctx) {
        if (running) return;
        if (ctx == null) return;
        if (!Api.prefs(ctx).getBoolean(AiDesk.K_WANT, false)) return;
        if (!Settings.canDrawOverlays(ctx)) return;
        try {
            Intent i = new Intent(ctx, AiDeskService.class);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
            // Background start limits: the app button always works.
        }
    }

    /** Show the pill again (clears desk_hidden). Needs the overlay permission. */
    static void show(Context ctx) {
        if (ctx == null) return;
        if (!Settings.canDrawOverlays(ctx)) return;
        try {
            Intent i = new Intent(ctx, AiDeskService.class);
            i.setAction(ACTION_SHOW);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ignored) {
        }
    }

    /**
     * One screen capture (v3.55): DeskCaptureActivity got the Android screen prompt result and
     * sends it here. The service raises its foreground type to mediaProjection, grabs one frame
     * on a worker thread (DeskMedia.captureScreen, max 1280 px JPEG), drops the type back to
     * specialUse, then opens DeskPreviewActivity. The picture stays in cache/desk until SEND.
     */
    static void captureScreen(Context ctx, int resultCode, Intent data) {
        if (ctx == null || data == null) return;
        try {
            Intent i = new Intent(ctx, AiDeskService.class);
            i.setAction(ACTION_SCREEN_CAPTURE);
            i.putExtra(EXTRA_SCREEN_CODE, resultCode);
            i.putExtra(EXTRA_SCREEN_DATA, data);
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception e) {
            try {
                Toast.makeText(ctx.getApplicationContext(), "Screen capture did not start.", Toast.LENGTH_LONG).show();
            } catch (Exception ignored) {
            }
        }
    }

    /** Hide the pill until the app opens again (the service and its notification stay on). */
    static void hide(Context ctx) {
        if (ctx == null || !running) return;
        try {
            Intent i = new Intent(ctx, AiDeskService.class);
            i.setAction(ACTION_HIDE);
            ctx.startService(i);
        } catch (Exception ignored) {
        }
    }

    // ---------- lifecycle ----------

    @Override
    public void onCreate() {
        super.onCreate();
        running = true;
        main = new Handler(Looper.getMainLooper());
        exec = Executors.newSingleThreadExecutor();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        createChannel();
        startForegroundCompat();
        try {
            IntentFilter f = new IntentFilter();
            f.addAction(Intent.ACTION_SCREEN_ON);
            f.addAction(Intent.ACTION_SCREEN_OFF);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenReceiver, f, Context.RECEIVER_EXPORTED);
            else registerReceiver(screenReceiver, f);
        } catch (Exception ignored) {
        }
        readScreen();
        bottomInsetPx = dp(24);
        pillW = dp(32);
        pillH = dp(56);
        SharedPreferences p = Api.prefs(this);
        strip1 = p.getString(AiDesk.K_STRIP1, AiDesk.STRIP_NONE);
        strip2 = p.getString(AiDesk.K_STRIP2, AiDesk.STRIP_NO_LINE);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String act = intent != null ? intent.getAction() : null;
        boolean screenCap = ACTION_SCREEN_CAPTURE.equals(act);
        // Android 14+: the mediaProjection foreground type must be active before getMediaProjection.
        startForegroundCompat(screenCap);
        SharedPreferences p = Api.prefs(this);
        if (screenCap) {
            int code = intent.getIntExtra(EXTRA_SCREEN_CODE, 0);
            Intent data = null;
            try {
                data = intent.getParcelableExtra(EXTRA_SCREEN_DATA);
            } catch (Exception ignored) {
            }
            if (data != null && code != 0) handleScreenCapture(code, data);
            else startForegroundCompat(false);
            return START_STICKY;
        }
        if (ACTION_HIDE.equals(act)) {
            p.edit().putBoolean(AiDesk.K_HIDDEN, true).apply();
            doHide();
        } else if (ACTION_SHOW.equals(act)) {
            p.edit().putBoolean(AiDesk.K_WANT, true).putBoolean(AiDesk.K_HIDDEN, false).apply();
            doShow();
        } else if (p.getBoolean(AiDesk.K_WANT, false) && !p.getBoolean(AiDesk.K_HIDDEN, false)) {
            addPill();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        running = false;
        try {
            unregisterReceiver(screenReceiver);
        } catch (Exception ignored) {
        }
        try {
            main.removeCallbacksAndMessages(null);
            closeMenu(false);
            removePill();
        } catch (Exception ignored) {
        }
        if (exec != null) exec.shutdownNow();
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
            NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "AI Desk button", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("Shown while the AI Desk floating button is on (over other apps).");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        } catch (Exception ignored) {
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL_ID) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(getString(R.string.ai_desk_label))
                .setContentText("AI Desk button is on \u00b7 tap to open the app")
                .setContentIntent(pi)
                .setOngoing(true)
                .setShowWhen(false);
        return b.build();
    }

    private void startForegroundCompat() {
        startForegroundCompat(false);
    }

    private void startForegroundCompat(boolean withProjection) {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                int types = ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE;
                if (withProjection) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
                startForeground(NOTIF_ID, buildNotification(), types);
            } else {
                startForeground(NOTIF_ID, buildNotification());
            }
        } catch (Exception e) {
            // If the mediaProjection type is refused, fall back to specialUse only; the capture then fails cleanly.
            if (withProjection) {
                try {
                    if (Build.VERSION.SDK_INT >= 34) {
                        startForeground(NOTIF_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
                    } else {
                        startForeground(NOTIF_ID, buildNotification());
                    }
                } catch (Exception ignored) {
                }
            } else {
                try {
                    startForeground(NOTIF_ID, buildNotification());
                } catch (Exception ignored) {
                }
            }
        }
    }

    /** Grab one screen picture on the worker thread, then open the preview card on the main thread. */
    private void handleScreenCapture(final int resultCode, final Intent data) {
        try {
            Toast.makeText(getApplicationContext(), "Capturing the screen\u2026", Toast.LENGTH_SHORT).show();
        } catch (Exception ignored) {
        }
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    File out = null;
                    try {
                        out = DeskMedia.captureScreen(AiDeskService.this, resultCode, data);
                    } catch (Throwable ignored) {
                    }
                    final File f = out;
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            // Drop the mediaProjection type now that the MediaProjection is stopped.
                            startForegroundCompat(false);
                            if (f == null) {
                                try {
                                    Toast.makeText(getApplicationContext(), "Screen capture failed. Tap SCREEN and try again.", Toast.LENGTH_LONG).show();
                                } catch (Exception ignored) {
                                }
                                return;
                            }
                            try {
                                DeskPreviewActivity.show(AiDeskService.this, "screen", f.getAbsolutePath(), "screen.jpg", "image/jpeg", null);
                            } catch (Exception e) {
                                DeskMedia.deleteTemp(AiDeskService.this, f.getAbsolutePath());
                                try {
                                    Toast.makeText(getApplicationContext(), "Could not open the preview.", Toast.LENGTH_LONG).show();
                                } catch (Exception ignored) {
                                }
                            }
                        }
                    });
                }
            });
        } catch (Exception e) {
            startForegroundCompat(false);
            try {
                Toast.makeText(getApplicationContext(), "Screen capture did not start.", Toast.LENGTH_LONG).show();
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

    /** Top limit for the pill and the cards: below the status bar plus 8 dp. */
    private int topLimit() {
        return statusBarHeight() + dp(8);
    }

    /** Bottom limit: the lowest allowed bottom edge of the pill (above the gesture area). */
    private int bottomLimit() {
        return screenH - bottomInsetPx - dp(8);
    }

    // ---------- the floating pill ----------

    private final Runnable dimRun = new Runnable() {
        @Override
        public void run() {
            if (!menuAdded && !dragging && pillView != null) pillView.setAlpha(0.55f);
        }
    };

    private void scheduleDim() {
        if (main == null) return;
        main.removeCallbacks(dimRun);
        if (pillAdded) main.postDelayed(dimRun, DIM_MS);
    }

    private void addPill() {
        if (pillAdded) {
            try {
                pillView.setAlpha(1f);
                scheduleDim();
            } catch (Exception ignored) {
            }
            return;
        }
        try {
            pillView = AiDeskOverlay.buildPill(this);
            SharedPreferences p = Api.prefs(this);
            String side = p.getString(AiDesk.K_SIDE, "R");
            int y = p.getInt(AiDesk.K_Y, -1);
            if (y < 0) y = AiDesk.defaultY(screenH, pillH);
            pillLp = new WindowManager.LayoutParams(
                    pillW, pillH,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT);
            pillLp.gravity = Gravity.TOP | Gravity.START;
            pillLp.x = AiDesk.dockX(side, pillW, screenW, 0);
            pillLp.y = AiDesk.clampY(y, pillH, topLimit(), bottomLimit());
            applyPillDock(side);
            pillView.setOnTouchListener(new View.OnTouchListener() {
                @Override
                public boolean onTouch(View v, MotionEvent e) {
                    return onPillTouch(e);
                }
            });
            wm.addView(pillView, pillLp);
            pillAdded = true;
            pillView.setAlpha(1f);
            // Keep the edge back-gesture from taking touches on the handle (Android 10+).
            pillView.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= 29 && pillView != null) {
                            pillView.setSystemGestureExclusionRects(java.util.Collections.singletonList(new Rect(0, 0, pillW, pillH)));
                        }
                    } catch (Exception ignored) {
                    }
                }
            });
            scheduleDim();
        } catch (Exception e) {
            pillAdded = false;
            pillView = null;
            Diag.log(this, "desk.pill", Diag.stack(e));
        }
    }

    private void removePill() {
        if (!pillAdded) return;
        try {
            wm.removeView(pillView);
        } catch (Exception ignored) {
        }
        pillAdded = false;
        pillView = null;
    }

    /** Corner shape of the docked pill: square on the screen edge, round inside. */
    private void applyPillDock(String side) {
        try {
            if (pillView instanceof AiDeskOverlay.PillView) ((AiDeskOverlay.PillView) pillView).setDockSide(side);
        } catch (Exception ignored) {
        }
    }

    private boolean onPillTouch(MotionEvent e) {
        if (pillLp == null) return false;
        int action = e.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            downRawX = e.getRawX();
            downRawY = e.getRawY();
            downX = pillLp.x;
            downY = pillLp.y;
            dragging = false;
            movedFar = false;
            try {
                pillView.setAlpha(1f);
            } catch (Exception ignored) {
            }
            main.removeCallbacks(dimRun);
            return true;
        }
        if (action == MotionEvent.ACTION_MOVE) {
            float dx = e.getRawX() - downRawX;
            float dy = e.getRawY() - downRawY;
            int slop = ViewConfiguration.get(this).getScaledTouchSlop();
            if (!dragging && !movedFar && (dx * dx + dy * dy) > (float) slop * slop) {
                // Press and drag at once, like an edge panel handle: no long-press wait.
                movedFar = true;
                dragging = true;
                Haptic.tick(this);
            }
            if (dragging) {
                pillLp.x = AiDesk.clampX(downX + Math.round(dx), pillW, screenW);
                pillLp.y = AiDesk.clampY(downY + Math.round(dy), pillH, topLimit(), bottomLimit());
                try {
                    wm.updateViewLayout(pillView, pillLp);
                } catch (Exception ignored) {
                }
            }
            return true;
        }
        if (action == MotionEvent.ACTION_UP || action == MotionEvent.ACTION_CANCEL) {
            boolean wasTap = action == MotionEvent.ACTION_UP && !dragging && !movedFar;
            if (dragging && action == MotionEvent.ACTION_UP) {
                // Let go: dock flush on the nearest edge (left or right) like an edge panel handle and keep the height.
                String side = AiDesk.sideForX(pillLp.x, pillW, screenW);
                pillLp.x = AiDesk.dockX(side, pillW, screenW, 0);
                pillLp.y = AiDesk.clampY(pillLp.y, pillH, topLimit(), bottomLimit());
                try {
                    wm.updateViewLayout(pillView, pillLp);
                } catch (Exception ignored) {
                }
                applyPillDock(side);
                Api.prefs(this).edit().putString(AiDesk.K_SIDE, side).putInt(AiDesk.K_Y, pillLp.y).apply();
                Haptic.tick(this);
            }
            dragging = false;
            movedFar = false;
            if (wasTap) toggleMenu();
            else if (!menuAdded) scheduleDim();
            return true;
        }
        return false;
    }

    // ---------- the menu window (category menu, AI Desk panel, DASHBOARDS panel) ----------

    /** Full-screen dim layer behind the card; Back works one level at a time. */
    private final class MenuRoot extends FrameLayout {
        MenuRoot(Context c) {
            super(c);
        }

        @Override
        public boolean dispatchKeyEvent(KeyEvent e) {
            if (e != null && e.getKeyCode() == KeyEvent.KEYCODE_BACK) {
                if (e.getAction() == KeyEvent.ACTION_UP) {
                    Haptic.tick(AiDeskService.this);
                    onBackKey();
                }
                return true;
            }
            return super.dispatchKeyEvent(e);
        }
    }

    private void toggleMenu() {
        Haptic.tick(this);
        if (menuAdded) {
            closeMenu(true);
            return;
        }
        logTap(AiDesk.TAP_BUTTON, null, null);
        openMenu(MODE_CAT);
    }

    private void openMenu(int m) {
        if (wm == null || !pillAdded) return;
        main.removeCallbacks(dimRun);
        try {
            pillView.setAlpha(1f);
        } catch (Exception ignored) {
        }
        mode = m;
        if (mode == MODE_TRADE) initTrade();
        // v3.40: a fresh menu window on every open. A view that was removed from the WindowManager is
        // never added again (v3.38 report: dim only, no category card, after an earlier open had closed).
        if (menuAdded) {
            stopPoll();
            try {
                if (menuRoot != null) wm.removeView(menuRoot);
            } catch (Exception ignored) {
            }
            menuAdded = false;
        }
        menuRoot = new MenuRoot(this);
        // v3.52: no dim behind the trade ticket; the chart or app below stays visible.
        menuRoot.setBackgroundColor(mode == MODE_TRADE ? Color.TRANSPARENT : SCRIM);
        menuRoot.setFocusable(true);
        menuRoot.setFocusableInTouchMode(true);
        menuRoot.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                // Tap outside the card on the full-screen menu window: close the menu.
                // In trade mode the window wraps the card (v3.53), so this does not fire.
                onMenuOutsideTap();
            }
        });
        cardHolder = new FrameLayout(this);
        cardHolder.setClickable(true);
        FrameLayout.LayoutParams clp = new FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        cardHolder.setLayoutParams(clp);
        menuRoot.addView(cardHolder);
        buildCard();
        try {
            // v3.53: in trade mode the window wraps only the panel. FLAG_NOT_TOUCH_MODAL lets
            // touches outside the panel go to the chart or app below, like a click-through view.
            boolean pass = mode == MODE_TRADE;
            menuLp = new WindowManager.LayoutParams(
                    pass ? WindowManager.LayoutParams.WRAP_CONTENT : WindowManager.LayoutParams.MATCH_PARENT,
                    pass ? WindowManager.LayoutParams.WRAP_CONTENT : WindowManager.LayoutParams.MATCH_PARENT,
                    WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                    pass ? (WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL)
                            : WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT);
            menuLp.gravity = Gravity.TOP | Gravity.START;
            menuLp.x = pass ? Math.max(0, cardCx) : 0;
            menuLp.y = pass ? Math.max(0, cardCy) : 0;
            wm.addView(menuRoot, menuLp);
            menuAdded = true;
            startPoll();
        } catch (Exception e) {
            menuAdded = false;
            menuRoot = null;
            cardHolder = null;
            Diag.log(this, "desk.menu", "FAIL " + Diag.stack(e));
            if (mode != MODE_TRADE) refreshStrip();
            return;
        }
        try {
            menuRoot.requestFocus();
        } catch (Exception ignored) {
        }
        positionCard();
        logOpen();
        final FrameLayout holder = cardHolder;
        holder.post(new Runnable() {
            @Override
            public void run() {
                positionCard();
                checkLaid();
            }
        });
        if (mode == MODE_AI || mode == MODE_DASH) refreshStrip();
    }

    /** v3.40: one Diag line per open: menu mode, card size / place, pill and screen geometry. */
    private void logOpen() {
        try {
            String mn = mode == MODE_CAT ? "cat" : (mode == MODE_AI ? "ai" : (mode == MODE_DASH ? "dash" : (mode == MODE_TRADE ? "trade" : "none")));
            Diag.log(this, "desk.open", mn + " kids=" + (cardHolder != null ? cardHolder.getChildCount() : -1)
                    + " " + cardCw + "x" + cardCh + "@" + cardCx + "," + cardCy
                    + " pill=" + (pillLp != null ? pillLp.x + "," + pillLp.y : "?")
                    + " screen=" + screenW + "x" + screenH);
        } catch (Exception ignored) {
        }
    }

    private void buildCard() {
        if (cardHolder == null) return;
        cardHolder.removeAllViews();
        strip = new AiDeskOverlay.Strip();
        try {
            if (mode == MODE_CAT) {
                cardView = AiDeskOverlay.buildCategory(this, new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        onHideFromMenu();
                    }
                });
            } else if (mode == MODE_AI) {
                cardView = AiDeskOverlay.buildAiPanel(this, strip);
            } else if (mode == MODE_DASH) {
                cardView = AiDeskOverlay.buildDashPanel(this, strip);
            } else {
                cardView = TradePanelOverlay.build(this, tradeUi());
            }
            if (cardView != null) cardHolder.addView(cardView);
            if (mode == MODE_AI || mode == MODE_DASH) strip.set(strip1, strip2);
        } catch (Throwable t) {
            cardView = null;
            Diag.log(this, "desk.card", "FAIL " + Diag.stack(t));
            showFallbackCard("AI Desk menu failed\n" + shortMsg(t) + "\nTap to close");
        }
        if (cardHolder.getChildCount() == 0) {
            Diag.log(this, "desk.card", "EMPTY mode=" + mode);
            showFallbackCard("AI Desk menu is empty\nTap to close");
        }
        positionCard();
    }

    /** One short line of a throwable for the fallback card text. */
    private static String shortMsg(Throwable t) {
        if (t == null) return "?";
        String m = t.getMessage();
        if (m != null && m.length() > 60) m = m.substring(0, 60) + "...";
        return t.getClass().getSimpleName() + (m != null ? ": " + m : "");
    }

    /** v3.40: built-in card shown when the real menu card fails to build (never leave the dim alone). */
    private void showFallbackCard(String text) {
        if (cardHolder == null) return;
        try {
            cardHolder.removeAllViews();
            TextView tv = new TextView(this);
            tv.setText(text);
            tv.setTextColor(0xFF334155);
            tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f);
            tv.setGravity(Gravity.CENTER);
            tv.setPadding(dp(16), dp(16), dp(16), dp(16));
            GradientDrawable g = new GradientDrawable();
            g.setShape(GradientDrawable.RECTANGLE);
            g.setColor(0xFFFFFFFF);
            g.setCornerRadius(dp(10));
            g.setStroke(Math.max(1, dp(1)), 0xFFC9D2DE);
            tv.setBackground(g);
            tv.setClickable(true);
            tv.setLayoutParams(new FrameLayout.LayoutParams(dp(200), FrameLayout.LayoutParams.WRAP_CONTENT));
            tv.setOnClickListener(new View.OnClickListener() {
                @Override
                public void onClick(View v) {
                    closeMenu(true);
                }
            });
            cardHolder.addView(tv);
            cardView = tv;
        } catch (Exception ignored) {
        }
    }

    /** v3.40: after the first layout, report a card that is not on screen; put a fallback up when it is empty. */
    private void checkLaid() {
        if (cardHolder == null) return;
        try {
            int kids = cardHolder.getChildCount();
            int w = cardHolder.getWidth();
            int h = cardHolder.getHeight();
            int vis = cardHolder.getVisibility();
            boolean att = cardHolder.isAttachedToWindow();
            if (kids == 0) {
                Diag.log(this, "desk.laid", "BAD w=" + w + " h=" + h + " vis=" + vis + " att=" + att + " kids=0");
                showFallbackCard("AI Desk menu is empty\nTap to close");
                positionCard();
                return;
            }
            if (w <= 0 || h <= 0 || vis != View.VISIBLE || !att) {
                Diag.log(this, "desk.laid", "BAD w=" + w + " h=" + h + " vis=" + vis + " att=" + att + " kids=" + kids);
                View cv = cardView;
                if (cv != null) {
                    Diag.log(this, "desk.laid", "card w=" + cv.getWidth() + " h=" + cv.getHeight()
                            + " vis=" + cv.getVisibility() + " att=" + cv.isAttachedToWindow());
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void positionCard() {
        if (cardHolder == null || pillLp == null) return;
        try {
            cardHolder.measure(View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
            int cw = cardHolder.getMeasuredWidth();
            int ch = cardHolder.getMeasuredHeight();
            int m = dp(8);
            int gap = dp(8);
            boolean right = AiDesk.sideIsRight(AiDesk.sideForX(pillLp.x, pillW, screenW));
            int cx = right ? pillLp.x - gap - cw : pillLp.x + pillW + gap;
            if (cx + cw > screenW - m) cx = screenW - m - cw;
            if (cx < m) cx = m;
            if (cx < 0) cx = 0;
            int lo = topLimit();
            int hi = screenH - bottomInsetPx - m - ch;
            if (hi < lo) hi = lo;
            int cy = Math.max(lo, Math.min(pillLp.y, hi));
            boolean moved = cardCx != cx || cardCy != cy || cardCw != cw || cardCh != ch;
            cardCx = cx;
            cardCy = cy;
            cardCw = cw;
            cardCh = ch;
            FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) cardHolder.getLayoutParams();
            lp.gravity = Gravity.TOP | Gravity.START;
            if (mode == MODE_TRADE) {
                // v3.53: the trade window wraps the card. Margin 0; the card x / y go on the window.
                lp.leftMargin = 0;
                lp.topMargin = 0;
                cardHolder.setLayoutParams(lp);
                if (menuAdded && menuRoot != null && menuLp != null && moved) {
                    menuLp.x = cx;
                    menuLp.y = cy;
                    try {
                        wm.updateViewLayout(menuRoot, menuLp);
                    } catch (Exception ignored) {
                    }
                }
            } else {
                lp.leftMargin = cx;
                lp.topMargin = cy;
                cardHolder.setLayoutParams(lp);
            }
        } catch (Exception e) {
            Diag.log(this, "desk.pos", "FAIL " + Diag.stack(e));
        }
    }

    private void closeMenu(boolean logClose) {
        if (!menuAdded) return;
        if (logClose) logTap(AiDesk.TAP_CLOSE, null, null);
        stopPoll();
        tradeGen++;
        tradeView = null;
        tradeScreen = TradePanel.SCREEN_TICKET;
        tradeConfirm = null;
        tradeResult = null;
        tradeResultExtra = null;
        tradeActionConfirm = null;
        tradeActionResult = null;
        tradeActionFrom = TradePanel.SCREEN_ORDERS;
        tradePrice = "";
        tradeLocalErr = null;
        tradeNetErr = null;
        tradeArmBusy = false;
        tradeChecking = false;
        tradeSending = false;
        tradeField = null;
        tradeFormOpen = false;
        tradeKeypadOpen = false;
        try {
            if (menuRoot != null) wm.removeView(menuRoot);
        } catch (Exception ignored) {
        }
        menuAdded = false;
        mode = MODE_NONE;
        strip = null;
        if (cardHolder != null) cardHolder.removeAllViews();
        cardView = null;
        // v3.40: the window is rebuilt fresh on the next open (no view reuse across opens).
        menuRoot = null;
        cardHolder = null;
        if (pillAdded) scheduleDim();
    }

    private void onBackKey() {
        if (!menuAdded) return;
        if (mode == MODE_CAT) {
            closeMenu(true);
        } else if (mode == MODE_TRADE) {
            onTradeBack();
        } else {
            logTap(AiDesk.TAP_BACK, null, null);
            openMenu(MODE_CAT);
        }
    }

    /** Outside tap on the dim window (AI Desk / DASHBOARDS). Trade mode stays open (v3.53). */
    private void onMenuOutsideTap() {
        if (mode == MODE_TRADE) return;
        Haptic.tick(this);
        closeMenu(true);
    }

    // ---------- taps from the cards (AiDeskOverlay calls these) ----------

    void onCategory(String which) {
        if (!menuAdded) return;
        Haptic.tick(this);
        logTap(AiDesk.TAP_CAT, "which", which);
        if ("trade".equals(which)) openMenu(MODE_TRADE);
        else openMenu("ai".equals(which) ? MODE_AI : MODE_DASH);
    }

    /**
     * v3.83: the HIDE TABS / SHOW TABS row of the category menu. Hides every floating screen tab
     * at once (slots, pairs, places and cards stay) or shows them again; the menu stays open
     * and the row flips its label.
     */
    void onToggleOverlayTabs() {
        if (!menuAdded) return;
        Haptic.tick(this);
        boolean hide = !WidgetOverlayService.isHidden(this);
        if (hide) WidgetOverlayService.hideTabs(this);
        else WidgetOverlayService.showTabs(this);
        Diag.log(this, "desk.tabs", hide ? "hide" : "show");
        buildCard();
    }

    void onPage(String id) {
        if (AiDesk.isAppPage(id)) {
            // v3.38: the "Overlay widgets" row opens the app's overlay widget dashboard (not a web page; no tap log).
            Haptic.tick(this);
            closeMenu(false);
            try {
                Intent i = new Intent(this, OverlayDashboardActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) {
            }
            return;
        }
        String url = AiDesk.pageUrl(Api.BASE, id);
        if (url == null) return;
        Haptic.tick(this);
        logTap(AiDesk.TAP_PAGE, "page", id);
        closeMenu(false);
        openUrl(url);
    }

    void onDesk(boolean chart) {
        Haptic.tick(this);
        logTap(chart ? AiDesk.TAP_CHART : AiDesk.TAP_ASK, null, null);
        closeMenu(false);
        openUrl(chart ? AiDesk.deskChartUrl(Api.BASE) : AiDesk.deskUrl(Api.BASE));
    }

    void onSoon(String tile) {
        // Kept for safety: the v3.55 overlay never calls this; all six inputs go through onInput.
        onInput(tile);
    }

    /**
     * Build 2 input tiles (v3.55): log the tile key, close the menu, then open the right screen.
     * SCREEN, CAMERA, GALLERY, FILE and VOICE go through DeskCaptureActivity (picker / speech);
     * LIVE opens DeskLiveActivity. Nothing is sent until the user taps SEND (preview) or speaks.
     */
    void onInput(String tile) {
        if (!AiDesk.isInputTile(tile)) return;
        Haptic.tick(this);
        logTap(tile, null, null);
        closeMenu(false);
        try {
            if (AiDesk.TAP_LIVE.equals(tile)) {
                Intent i = new Intent(this, DeskLiveActivity.class);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } else {
                DeskCaptureActivity.launch(this, tile);
            }
        } catch (Exception e) {
            try {
                Toast.makeText(getApplicationContext(), "Could not open " + tile + ".", Toast.LENGTH_SHORT).show();
            } catch (Exception ignored) {
            }
        }
    }

    /** SETTINGS pill on the AI Desk panel: close the menu and open the app Settings screen. */
    void onSettings() {
        Haptic.tick(this);
        closeMenu(false);
        try {
            Intent i = new Intent(this, SettingsActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Exception ignored) {
        }
    }

    void onBack() {
        Haptic.tick(this);
        onBackKey();
    }

    private void onHideFromMenu() {
        Haptic.tick(this);
        logTap(AiDesk.TAP_HIDE, null, null);
        Api.prefs(this).edit().putBoolean(AiDesk.K_HIDDEN, true).apply();
        doHide();
    }

    private void doHide() {
        main.removeCallbacks(dimRun);
        closeMenu(false);
        removePill();
        main.removeCallbacks(dimRun);
    }

    private void doShow() {
        addPill();
    }

    private void openUrl(String url) {
        // v3.47: AI Desk pages open in the app's private tabs folder instead of Chrome.
        try {
            PrivateTabsActivity.open(this, url);
        } catch (Exception e) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Exception ignored) {
                // No browser: stay quiet.
            }
        }
    }

    // ---------- network: tap log and live strip ----------

    private void logTap(final String k, final String field, final String value) {
        final String json = field == null ? AiDesk.tapJson(k) : AiDesk.tapJson(k, field, value);
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    try {
                        Api.postDeskTap(AiDeskService.this, json);
                    } catch (Exception ignored) {
                    }
                }
            });
        } catch (Exception ignored) {
        }
    }

    private boolean screenOn() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            return pm == null || pm.isInteractive();
        } catch (Exception e) {
            return true;
        }
    }

    private final Runnable pollTick = new Runnable() {
        @Override
        public void run() {
            if (!menuAdded || !screenOn()) return;
            if (mode == MODE_AI || mode == MODE_DASH) refreshStrip();
            main.postDelayed(this, POLL_MS);
        }
    };

    private final Runnable tradePollTick = new Runnable() {
        @Override
        public void run() {
            if (!menuAdded || mode != MODE_TRADE || !screenOn()) return;
            if (TradePanel.isViewScreen(tradeScreen)) refreshTradeView();
            main.postDelayed(this, TRADE_POLL_MS);
        }
    };

    private void startPoll() {
        main.removeCallbacks(pollTick);
        main.removeCallbacks(tradePollTick);
        if (!menuAdded || !screenOn()) return;
        if (mode == MODE_TRADE) {
            // First view fetch right away (loading chip), then every 10 s while ticket or picker is open.
            refreshTradeView();
            main.postDelayed(tradePollTick, TRADE_POLL_MS);
        } else {
            main.postDelayed(pollTick, POLL_MS);
        }
    }

    private void stopPoll() {
        main.removeCallbacks(pollTick);
        main.removeCallbacks(tradePollTick);
    }

    // ---------- TRADE panel (v3.52) ----------

    /** Fresh trade state on opening TRADE: saved pair and lots, closed pod / keypad, loading. */
    private void initTrade() {
        SharedPreferences p = Api.prefs(this);
        tradeView = null;
        tradeScreen = TradePanel.SCREEN_TICKET;
        tradePair = p.getString(TradePanel.PREF_PAIR, "");
        tradeLots = TradePanel.prefLots(p.getString(TradePanel.PREF_LOTS, "0.01"));
        tradeType = TradePanel.prefType(p.getString(TradePanel.PREF_TYPE, TradePanel.ORDER_TYPE_MARKET));
        tradePrice = "";
        tradeSl = "";
        tradeTp = "";
        tradeField = null;
        tradeFormOpen = false;
        tradeKeypadOpen = false;
        tradeArmBusy = false;
        tradeChecking = false;
        tradeSending = false;
        tradeLocalErr = null;
        tradeNetErr = null;
        tradeScrollY = 0;
        tradeConfirm = null;
        tradeResult = null;
        tradeResultExtra = null;
        tradeActionConfirm = null;
        tradeActionResult = null;
        tradeActionFrom = TradePanel.SCREEN_ORDERS;
        tradeGen++;
    }

    private void rebuildTrade() {
        if (!menuAdded || mode != MODE_TRADE || cardHolder == null) return;
        buildCard();
    }

    /** Snapshot for TradePanelOverlay.build (pure display values; typed fields / pod / keypad kept). */
    private TradePanelOverlay.Ui tradeUi() {
        TradePanelOverlay.Ui ui = new TradePanelOverlay.Ui();
        ui.screen = tradeScreen;
        if (TradePanel.SCREEN_TICKET.equals(tradeScreen) && tradeView == null) ui.screen = TradePanel.SCREEN_LOADING;
        ui.view = tradeView;
        ui.row = TradePanel.activePair(tradeView, tradePair);
        ui.lots = tradeLots;
        ui.sl = tradeSl;
        ui.tp = tradeTp;
        ui.type = tradeType;
        ui.price = tradePrice;
        ui.activeField = tradeField;
        ui.formOpen = tradeFormOpen;
        ui.keypadOpen = tradeKeypadOpen;
        boolean listScreen = TradePanel.SCREEN_ORDERS.equals(tradeScreen) || TradePanel.SCREEN_POSITIONS.equals(tradeScreen);
        if (listScreen) ui.reason = tradeLocalErr;
        else if (tradeView == null && tradeNetErr == null) ui.reason = tradeLocalErr;
        else ui.reason = TradePanel.stripReason(tradeView, ui.row, tradeNetErr, tradeLocalErr);
        ui.pairPref = tradePair;
        ui.scrollY = tradeScrollY;
        ui.armBusy = tradeArmBusy;
        ui.checking = tradeChecking;
        ui.confirm = tradeConfirm;
        ui.result = tradeResult;
        ui.resultExtra = tradeResultExtra;
        ui.actionConfirm = tradeActionConfirm;
        ui.action = tradeActionResult;
        ui.nowSec = System.currentTimeMillis() / 1000L;
        return ui;
    }

    /** GET /api/trade-panel; a reply applies only when the generation and screen are still current. */
    private void refreshTradeView() {
        if (!menuAdded || mode != MODE_TRADE) return;
        if (!TradePanel.isViewScreen(tradeScreen)) return;
        final long gen = tradeGen;
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    final Api.GetResult r = Api.getTradePanel(AiDeskService.this);
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            if (!TradePanel.shouldApplyView(menuAdded && mode == MODE_TRADE, tradeScreen, gen, tradeGen)) return;
                            applyTradeGet(r);
                        }
                    });
                }
            });
        } catch (Exception ignored) {
        }
    }

    private void applyTradeGet(Api.GetResult r) {
        if (r == null) {
            tradeNetErr = "no reply";
        } else if (r.err != null && r.err.length() > 0) {
            tradeNetErr = r.err;
        } else {
            TradePanel.View v = TradePanel.parseView(r.body);
            if (v == null) {
                tradeNetErr = "bad reply";
            } else {
                tradeNetErr = null;
                applyTradeView(v);
            }
        }
        rebuildTrade();
    }

    /** Store a fresh view; keep typed values, the open pod and the keypad. Pair falls back to the first watch pair. */
    private void applyTradeView(TradePanel.View v) {
        tradeView = v;
        TradePanel.WatchRow row = TradePanel.activePair(v, tradePair);
        String eff = row == null ? "" : row.e8;
        if (eff.length() > 0 && !eff.equals(tradePair)) {
            tradePair = eff;
            try {
                Api.prefs(this).edit().putString(TradePanel.PREF_PAIR, tradePair).apply();
            } catch (Exception ignored) {
            }
        }
    }

    private TradePanel.Attempt findAttempt(TradePanel.View v, String cid) {
        if (v == null || cid == null) return null;
        for (int i = v.attempts.size() - 1; i >= 0; i--) {
            TradePanel.Attempt a = v.attempts.get(i);
            if (cid.equals(a.clientOrderId)) return a;
        }
        return null;
    }

    private TradePanel.Attempt syntheticUnknown(TradePanel.Confirm cf) {
        TradePanel.Attempt a = new TradePanel.Attempt();
        long now = System.currentTimeMillis() / 1000L;
        a.clientOrderId = cf.clientOrderId;
        a.side = cf.side;
        a.symbol = cf.symbol;
        a.lots = cf.lots;
        a.sl = cf.slSet ? Double.valueOf(cf.sl) : null;
        a.tp = cf.tpSet ? Double.valueOf(cf.tp) : null;
        a.accountName = cf.accountName;
        a.status = TradePanel.ST_UNKNOWN;
        a.at = now;
        a.updatedAt = now;
        a.orderType = TradePanel.typeLower(cf.orderType);
        a.price = (TradePanel.isPendingType(cf.orderType) && cf.priceSet) ? Double.valueOf(cf.priceValue) : null;
        return a;
    }

    private void showTradeResult() {
        tradeSending = false;
        tradeConfirm = null;
        tradeScreen = TradePanel.SCREEN_RESULT;
        tradeKeypadOpen = false;
        tradeField = null;
        tradeGen++;
        rebuildTrade();
    }

    private void saveLotsPref(TradePanel.Attempt a) {
        if (a == null) return;
        if (!TradePanel.ST_FILLED.equals(a.status) && !TradePanel.ST_ACCEPTED.equals(a.status)) return;
        try {
            Api.prefs(this).edit().putString(TradePanel.PREF_LOTS, TradePanel.fmtLots(a.lots)).apply();
        } catch (Exception ignored) {
        }
    }

    /** Trading chip tap: KILL shows the message, ON turns trading OFF at once, OFF opens the arm confirm. */
    void onTradeTrading() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen) || tradeArmBusy) return;
        Haptic.tick(this);
        TradePanel.View v = tradeView;
        if (v == null) return;
        String state = TradePanel.stateChip(v);
        if ("KILL".equals(state)) {
            tradeLocalErr = TradePanel.KILL_MSG;
            rebuildTrade();
            return;
        }
        if ("ON".equals(state)) {
            postTradeArm(false, false);
            return;
        }
        String refuse = TradePanel.armRefuseReason(v);
        if (refuse != null) {
            tradeLocalErr = refuse;
            rebuildTrade();
            return;
        }
        tradeGen++;
        tradeLocalErr = null;
        tradeScreen = TradePanel.SCREEN_ARM;
        rebuildTrade();
    }

    void onTradeArm(final boolean on) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_ARM.equals(tradeScreen) || tradeArmBusy) return;
        Haptic.tick(this);
        if (!on) {
            tradeGen++;
            tradeScreen = TradePanel.SCREEN_TICKET;
            tradeLocalErr = null;
            rebuildTrade();
            refreshTradeView();
            return;
        }
        String refuse = TradePanel.armRefuseReason(tradeView);
        if (refuse != null) {
            tradeLocalErr = refuse;
            tradeScreen = TradePanel.SCREEN_TICKET;
            tradeGen++;
            rebuildTrade();
            return;
        }
        postTradeArm(true, true);
    }

    private void postTradeArm(final boolean on, final boolean fromArm) {
        if (tradeArmBusy) return;
        tradeArmBusy = true;
        tradeGen++;
        final long gen = tradeGen;
        rebuildTrade();
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    final Api.PostResult r = Api.postTradePanel(AiDeskService.this, TradePanel.armJson(on), TRADE_ARM_READ_MS);
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            if (!menuAdded || mode != MODE_TRADE) return;
                            tradeArmBusy = false;
                            if (gen != tradeGen) {
                                rebuildTrade();
                                return;
                            }
                            if (r != null && r.code == 200 && r.body != null) {
                                TradePanel.View v = TradePanel.parseView(r.body);
                                if (v != null) {
                                    applyTradeView(v);
                                    tradeScreen = TradePanel.SCREEN_TICKET;
                                    tradeLocalErr = null;
                                    tradeNetErr = null;
                                    tradeGen++;
                                    rebuildTrade();
                                    return;
                                }
                            }
                            String msg = r != null && r.err != null && r.err.length() > 0 ? r.err : "Arm request failed.";
                            tradeScreen = TradePanel.SCREEN_TICKET;
                            tradeLocalErr = msg;
                            rebuildTrade();
                        }
                    });
                }
            });
        } catch (Exception e) {
            tradeArmBusy = false;
            tradeLocalErr = "Server not reachable \u00b7 " + e.getClass().getSimpleName();
            rebuildTrade();
        }
    }

    void onTradePairOpen() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen) || tradeView == null) return;
        Haptic.tick(this);
        tradeGen++;
        tradeScreen = TradePanel.SCREEN_PAIR;
        tradeScrollY = 0;
        tradeLocalErr = null;
        rebuildTrade();
    }

    void onTradePair(String e8) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_PAIR.equals(tradeScreen)) return;
        Haptic.tick(this);
        tradePair = e8 == null ? "" : e8;
        try {
            Api.prefs(this).edit().putString(TradePanel.PREF_PAIR, tradePair).apply();
        } catch (Exception ignored) {
        }
        tradeScrollY = 0;
        tradeScreen = TradePanel.SCREEN_TICKET;
        tradeLocalErr = null;
        tradeGen++;
        rebuildTrade();
        refreshTradeView();
    }

    void onTradePairClose() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_PAIR.equals(tradeScreen)) return;
        tradeScrollY = 0;
        tradeScreen = TradePanel.SCREEN_TICKET;
        tradeGen++;
        rebuildTrade();
        refreshTradeView();
    }

    void onTradePairScroll(int y) {
        tradeScrollY = Math.max(0, y);
    }

    void onTradeField(String field) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen) || tradeView == null) return;
        if (!("lots".equals(field) || "price".equals(field) || "sl".equals(field) || "tp".equals(field))) return;
        if ("price".equals(field) && !TradePanel.isPendingType(tradeType)) return;
        Haptic.tick(this);
        tradeFormOpen = true;
        tradeKeypadOpen = true;
        tradeField = field;
        tradeLocalErr = null;
        rebuildTrade();
    }

    void onTradeKey(String key) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen) || !tradeKeypadOpen || tradeField == null) return;
        if ("lots".equals(tradeField)) tradeLots = TradePanel.keyTap(tradeLots, key, TradePanel.LOTS_MAX_CHARS);
        else if ("price".equals(tradeField)) tradePrice = TradePanel.keyTap(tradePrice, key, TradePanel.PRICE_MAX_CHARS);
        else if ("sl".equals(tradeField)) tradeSl = TradePanel.keyTap(tradeSl, key, TradePanel.PRICE_MAX_CHARS);
        else if ("tp".equals(tradeField)) tradeTp = TradePanel.keyTap(tradeTp, key, TradePanel.PRICE_MAX_CHARS);
        tradeLocalErr = null;
        rebuildTrade();
    }

    void onTradeDone() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen)) return;
        Haptic.tick(this);
        tradeKeypadOpen = false;
        tradeField = null;
        rebuildTrade();
    }

    void onTradeToggleForm() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen)) return;
        Haptic.tick(this);
        String target = TradePanel.podTapTarget("chevron", tradeFormOpen);
        tradeFormOpen = "open".equals(target);
        tradeKeypadOpen = false;
        tradeField = null;
        rebuildTrade();
    }

    void onTradeHideForm() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen)) return;
        Haptic.tick(this);
        tradeFormOpen = false;
        tradeKeypadOpen = false;
        tradeField = null;
        rebuildTrade();
    }

    void onTradeStepLots(int dir) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen)) return;
        Haptic.tick(this);
        tradeLots = TradePanel.stepLots(tradeLots, dir);
        tradeLocalErr = null;
        rebuildTrade();
    }

    void onTradeClearField(String field) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen)) return;
        Haptic.tick(this);
        if ("sl".equals(field)) tradeSl = "";
        else if ("tp".equals(field)) tradeTp = "";
        else if ("price".equals(field)) tradePrice = "";
        tradeLocalErr = null;
        rebuildTrade();
    }

    /** BUY / SELL after local validation: make a new clientOrderId and open the confirm sheet. */
    void onTradeSide(String side) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen)) return;
        Haptic.tick(this);
        TradePanel.View v = tradeView;
        TradePanel.WatchRow row = TradePanel.activePair(v, tradePair);
        String err = TradePanel.baseReason(v, row, tradeNetErr);
        if (err == null) err = TradePanel.fieldError(side, tradeLots, tradeType, tradePrice, tradeSl, tradeTp, row.bid, row.ask);
        if (err != null) {
            tradeLocalErr = err;
            rebuildTrade();
            return;
        }
        long nowMs = System.currentTimeMillis();
        long nowSec = nowMs / 1000L;
        String cid = TradePanel.clientOrderId(nowMs, tradeRng.nextInt(0x10000));
        tradeConfirm = TradePanel.buildConfirm(side, row, tradeType, tradePrice, tradeLots, v.account.name, tradeSl, tradeTp, nowSec, cid);
        tradeScreen = TradePanel.SCREEN_CONFIRM;
        tradeKeypadOpen = false;
        tradeField = null;
        tradeLocalErr = null;
        tradeGen++;
        rebuildTrade();
    }

    /** Confirm sheet CANCEL / x: back to the ticket, no request sent. */
    void onTradeCancel() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_CONFIRM.equals(tradeScreen) || tradeSending) return;
        Haptic.tick(this);
        tradeConfirm = null;
        tradeScreen = TradePanel.SCREEN_TICKET;
        tradeKeypadOpen = false;
        tradeField = null;
        tradeGen++;
        rebuildTrade();
        refreshTradeView();
    }

    /** CONFIRM BUY / CONFIRM SELL: send the one order POST (75 s read timeout); never retried here. */
    void onTradeConfirm() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_CONFIRM.equals(tradeScreen) || tradeConfirm == null || tradeSending) return;
        Haptic.tick(this);
        final TradePanel.Confirm cf = tradeConfirm;
        final String json = TradePanel.orderJson(cf);
        tradeSending = true;
        tradeScreen = TradePanel.SCREEN_SENDING;
        tradeGen++;
        final long gen = tradeGen;
        rebuildTrade();
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    final Api.PostResult r = Api.postTradePanel(AiDeskService.this, json, TRADE_ORDER_READ_MS);
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            if (!menuAdded || mode != MODE_TRADE) return;
                            tradeSending = false;
                            if (gen != tradeGen) return;
                            if (r != null && r.code == 200 && r.body != null) {
                                TradePanel.View nv = TradePanel.parseView(r.body);
                                if (nv != null) tradeView = nv;
                                TradePanel.Attempt att = TradePanel.parseReplyAttempt(r.body);
                                tradeResultExtra = null;
                                if (att != null) {
                                    tradeResult = att;
                                } else {
                                    TradePanel.Attempt unk = syntheticUnknown(cf);
                                    unk.msg = "E8 accepted the call but returned no order id. Check E8.";
                                    tradeResult = unk;
                                }
                                saveLotsPref(tradeResult);
                                showTradeResult();
                                return;
                            }
                            // 400 / 409 / 502 with a server error message: the order was not sent; back to the ticket.
                            // Api.postTradePanel puts the server "error" text in r.err (r.body is null on non-200).
                            if (r != null && (r.code == 400 || r.code == 409 || r.code == 502) && r.err != null && r.err.length() > 0) {
                                String serverErr = r.body != null ? TradePanel.parseServerError(r.body) : null;
                                if (serverErr == null) serverErr = r.err;
                                tradeConfirm = null;
                                tradeScreen = TradePanel.SCREEN_TICKET;
                                tradeLocalErr = serverErr;
                                tradeGen++;
                                rebuildTrade();
                                refreshTradeView();
                                return;
                            }
                            // No reply (read timeout / network) or an unexpected reply: status unknown, never auto-retry.
                            tradeResult = syntheticUnknown(cf);
                            tradeResultExtra = null;
                            showTradeResult();
                        }
                    });
                }
            });
        } catch (Exception e) {
            tradeSending = false;
            tradeResult = syntheticUnknown(cf);
            tradeResultExtra = null;
            showTradeResult();
        }
    }

    /** Result sheet DONE: fresh ticket view (pod and keypad closed, typed values kept). */
    void onTradeResultDone() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_RESULT.equals(tradeScreen)) return;
        Haptic.tick(this);
        tradeResult = null;
        tradeResultExtra = null;
        tradeChecking = false;
        tradeScreen = TradePanel.SCREEN_TICKET;
        tradeFormOpen = false;
        tradeKeypadOpen = false;
        tradeField = null;
        tradeLocalErr = null;
        tradeGen++;
        rebuildTrade();
        refreshTradeView();
    }

    /** UNKNOWN result sheet CHECK ORDER: one reconcile POST, no order call. */
    void onTradeReconcile() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_RESULT.equals(tradeScreen) || tradeResult == null || tradeChecking) return;
        if (TradePanel.isFinal(tradeResult.status)) return;
        Haptic.tick(this);
        tradeChecking = true;
        final String cid = tradeResult.clientOrderId;
        rebuildTrade();
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    final Api.PostResult r = Api.postTradePanel(AiDeskService.this, TradePanel.reconcileJson(cid), TRADE_RECONCILE_READ_MS);
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            if (!menuAdded || mode != MODE_TRADE) return;
                            tradeChecking = false;
                            if (tradeResult == null || !TradePanel.SCREEN_RESULT.equals(tradeScreen) || !cid.equals(tradeResult.clientOrderId)) {
                                rebuildTrade();
                                return;
                            }
                            if (r != null && r.code == 200 && r.body != null) {
                                TradePanel.View nv = TradePanel.parseView(r.body);
                                if (nv != null) tradeView = nv;
                                TradePanel.Attempt att = TradePanel.parseReplyAttempt(r.body);
                                if (att == null) att = findAttempt(tradeView, cid);
                                if (att != null) {
                                    tradeResult = att;
                                    tradeResultExtra = null;
                                    saveLotsPref(att);
                                } else {
                                    tradeResultExtra = "Server reply had no order status.";
                                }
                            } else {
                                String msg = r != null && r.err != null && r.err.length() > 0 ? r.err : "try again";
                                tradeResultExtra = r != null && r.code > 0 ? msg : "Server not reachable \u00b7 " + msg;
                            }
                            rebuildTrade();
                        }
                    });
                }
            });
        } catch (Exception e) {
            tradeChecking = false;
            tradeResultExtra = "Server not reachable \u00b7 " + e.getClass().getSimpleName();
            rebuildTrade();
        }
    }

    // ---------- TRADE panel build 2 (v3.57): types, ORDERS / POSITIONS lists, cancel / close / close all ----------

    /** Ticket type chip: MARKET / LIMIT / STOP; saved in prefs. */
    void onTradeType(String type) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen) || tradeView == null) return;
        String t = TradePanel.normOrderType(type);
        if (t.equals(tradeType)) return;
        Haptic.tick(this);
        tradeType = t;
        if (!TradePanel.isPendingType(t) && "price".equals(tradeField)) {
            tradeField = null;
            tradeKeypadOpen = false;
        }
        try {
            Api.prefs(this).edit().putString(TradePanel.PREF_TYPE, tradeType).apply();
        } catch (Exception ignored) {
        }
        tradeLocalErr = null;
        rebuildTrade();
    }

    /** ORDERS n chip on the ticket: open the working orders pod with a fresh view. */
    void onTradeOrdersOpen() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen) || tradeView == null) return;
        Haptic.tick(this);
        tradeGen++;
        tradeScreen = TradePanel.SCREEN_ORDERS;
        tradeFormOpen = false;
        tradeKeypadOpen = false;
        tradeField = null;
        tradeLocalErr = null;
        rebuildTrade();
        refreshTradeView();
    }

    /** POSITIONS n chip on the ticket: open the open positions pod with a fresh view. */
    void onTradePositionsOpen() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_TICKET.equals(tradeScreen) || tradeView == null) return;
        Haptic.tick(this);
        tradeGen++;
        tradeScreen = TradePanel.SCREEN_POSITIONS;
        tradeFormOpen = false;
        tradeKeypadOpen = false;
        tradeField = null;
        tradeLocalErr = null;
        rebuildTrade();
        refreshTradeView();
    }

    /** ORDERS / POSITIONS x chip: back to the ticket with a fresh view. */
    void onTradeListBack() {
        if (!menuAdded || mode != MODE_TRADE) return;
        if (!(TradePanel.SCREEN_ORDERS.equals(tradeScreen) || TradePanel.SCREEN_POSITIONS.equals(tradeScreen))) return;
        Haptic.tick(this);
        tradeGen++;
        tradeScreen = TradePanel.SCREEN_TICKET;
        tradeLocalErr = null;
        rebuildTrade();
        refreshTradeView();
    }

    /** Pair precision for a symbol in the current view (2 when unknown). */
    private int precFor(String symbol) {
        TradePanel.View v = tradeView;
        if (v != null && symbol != null) {
            for (int i = 0; i < v.watch.size(); i++) {
                if (symbol.equals(v.watch.get(i).e8)) return v.watch.get(i).prec;
            }
        }
        return 2;
    }

    private String tradeAccountName() {
        TradePanel.View v = tradeView;
        return v != null && v.account != null && v.account.name != null ? v.account.name : "";
    }

    private TradePanel.WorkingOrder findWorking(String orderId) {
        TradePanel.View v = tradeView;
        if (v == null || orderId == null) return null;
        for (int i = 0; i < v.orders.size(); i++) {
            TradePanel.WorkingOrder o = v.orders.get(i);
            if (orderId.equals(o.id)) return o;
        }
        return null;
    }

    private TradePanel.PositionRow findPosition(String symbol) {
        TradePanel.View v = tradeView;
        if (v == null || symbol == null) return null;
        for (int i = 0; i < v.positions.size(); i++) {
            TradePanel.PositionRow p = v.positions.get(i);
            if (symbol.equals(p.symbol)) return p;
        }
        return null;
    }

    /** CANCEL chip on an ORDERS row: new request id and the cancel confirm sheet. */
    void onTradeCancelOrder(String orderId) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_ORDERS.equals(tradeScreen)) return;
        TradePanel.WorkingOrder o = findWorking(orderId);
        if (o == null || tradeView == null) return;
        Haptic.tick(this);
        long nowMs = System.currentTimeMillis();
        String cid = TradePanel.clientOrderId(nowMs, tradeRng.nextInt(0x10000));
        tradeActionConfirm = TradePanel.buildCancelConfirm(o, tradeAccountName(), precFor(o.symbol), cid);
        tradeActionFrom = TradePanel.SCREEN_ORDERS;
        tradeScreen = TradePanel.SCREEN_ACTION_CONFIRM;
        tradeLocalErr = null;
        tradeGen++;
        rebuildTrade();
    }

    /** CLOSE chip on a POSITIONS row: new request id and the close confirm sheet. */
    void onTradeClosePosition(String symbol) {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_POSITIONS.equals(tradeScreen)) return;
        TradePanel.PositionRow p = findPosition(symbol);
        if (p == null || tradeView == null) return;
        Haptic.tick(this);
        long nowMs = System.currentTimeMillis();
        String cid = TradePanel.clientOrderId(nowMs, tradeRng.nextInt(0x10000));
        tradeActionConfirm = TradePanel.buildCloseConfirm(p, tradeView, tradeAccountName(), precFor(p.symbol), cid);
        tradeActionFrom = TradePanel.SCREEN_POSITIONS;
        tradeScreen = TradePanel.SCREEN_ACTION_CONFIRM;
        tradeLocalErr = null;
        tradeGen++;
        rebuildTrade();
    }

    /** CLOSE ALL chip on the POSITIONS pod: new request id and the close all confirm sheet. */
    void onTradeCloseAll() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_POSITIONS.equals(tradeScreen)) return;
        if (tradeView == null || tradeView.positions.isEmpty()) return;
        Haptic.tick(this);
        long nowMs = System.currentTimeMillis();
        String cid = TradePanel.clientOrderId(nowMs, tradeRng.nextInt(0x10000));
        tradeActionConfirm = TradePanel.buildCloseAllConfirm(tradeView, tradeAccountName(), cid);
        tradeActionFrom = TradePanel.SCREEN_POSITIONS;
        tradeScreen = TradePanel.SCREEN_ACTION_CONFIRM;
        tradeLocalErr = null;
        tradeGen++;
        rebuildTrade();
    }

    /** Action confirm KEEP / x: back to its list, nothing sent. */
    void onTradeActionAbort() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_ACTION_CONFIRM.equals(tradeScreen) || tradeSending) return;
        Haptic.tick(this);
        tradeActionConfirm = null;
        tradeLocalErr = null;
        tradeScreen = TradePanel.SCREEN_ORDERS.equals(tradeActionFrom) ? TradePanel.SCREEN_ORDERS : TradePanel.SCREEN_POSITIONS;
        tradeGen++;
        rebuildTrade();
    }

    private TradePanel.TradeAction syntheticUnknownAction(TradePanel.ActionConfirm ac) {
        TradePanel.TradeAction a = new TradePanel.TradeAction();
        long now = System.currentTimeMillis() / 1000L;
        a.clientOrderId = ac.clientOrderId;
        a.kind = ac.kind;
        a.accountName = ac.accountName;
        a.orderId = ac.orderId;
        a.symbol = ac.symbol;
        a.side = ac.side;
        a.lots = ac.lots;
        a.orderType = ac.orderType;
        a.price = ac.price;
        a.status = TradePanel.ST_UNKNOWN;
        a.at = now;
        a.updatedAt = now;
        a.count = ac.positionCount;
        return a;
    }

    private void showTradeActionResult() {
        tradeSending = false;
        tradeActionConfirm = null;
        tradeScreen = TradePanel.SCREEN_ACTION_RESULT;
        tradeGen++;
        rebuildTrade();
    }

    /** CONFIRM on an action sheet: one POST (75 s read timeout); never retried here. */
    void onTradeActionConfirm() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_ACTION_CONFIRM.equals(tradeScreen) || tradeActionConfirm == null || tradeSending) return;
        Haptic.tick(this);
        final TradePanel.ActionConfirm ac = tradeActionConfirm;
        final String json = TradePanel.actionJson(ac);
        tradeSending = true;
        tradeScreen = TradePanel.SCREEN_ACTION_SENDING;
        tradeGen++;
        final long gen = tradeGen;
        rebuildTrade();
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    final Api.PostResult r = Api.postTradePanel(AiDeskService.this, json, TRADE_ORDER_READ_MS);
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            if (!menuAdded || mode != MODE_TRADE) return;
                            tradeSending = false;
                            if (gen != tradeGen) return;
                            if (r != null && r.code == 200 && r.body != null) {
                                TradePanel.View nv = TradePanel.parseView(r.body);
                                if (nv != null) tradeView = nv;
                                TradePanel.TradeAction act = TradePanel.parseReplyAction(r.body);
                                tradeResultExtra = null;
                                if (act != null) {
                                    if (TradePanel.ACT_CLOSE_ALL.equals(act.kind) && act.count == 0) act.count = ac.positionCount;
                                    tradeActionResult = act;
                                } else {
                                    TradePanel.TradeAction unk = syntheticUnknownAction(ac);
                                    unk.msg = "E8 accepted the call but returned no order status. Check E8.";
                                    tradeActionResult = unk;
                                }
                                showTradeActionResult();
                                return;
                            }
                            // 400 / 409 / 502 with a server error message: the action was not sent; back to the list.
                            // Api.postTradePanel puts the server "error" text in r.err (r.body is null on non-200).
                            if (r != null && (r.code == 400 || r.code == 409 || r.code == 502) && r.err != null && r.err.length() > 0) {
                                String serverErr = r.body != null ? TradePanel.parseServerError(r.body) : null;
                                if (serverErr == null) serverErr = r.err;
                                tradeActionConfirm = null;
                                tradeScreen = TradePanel.SCREEN_ORDERS.equals(tradeActionFrom) ? TradePanel.SCREEN_ORDERS : TradePanel.SCREEN_POSITIONS;
                                tradeLocalErr = serverErr;
                                tradeGen++;
                                rebuildTrade();
                                refreshTradeView();
                                return;
                            }
                            // No reply (read timeout / network) or an unexpected reply: status unknown, never auto-retry.
                            tradeActionResult = syntheticUnknownAction(ac);
                            tradeResultExtra = null;
                            showTradeActionResult();
                        }
                    });
                }
            });
        } catch (Exception e) {
            tradeSending = false;
            tradeActionResult = syntheticUnknownAction(ac);
            tradeResultExtra = null;
            showTradeActionResult();
        }
    }

    /** Action result DONE: back to the list the action started from with a fresh view. */
    void onTradeActionDone() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_ACTION_RESULT.equals(tradeScreen)) return;
        Haptic.tick(this);
        tradeActionResult = null;
        tradeResultExtra = null;
        tradeChecking = false;
        tradeLocalErr = null;
        tradeScreen = TradePanel.SCREEN_ORDERS.equals(tradeActionFrom) ? TradePanel.SCREEN_ORDERS : TradePanel.SCREEN_POSITIONS;
        tradeGen++;
        rebuildTrade();
        refreshTradeView();
    }

    /** Action result CHECK ORDER: one reconcile POST (reads E8 only), never a new action. */
    void onTradeActionReconcile() {
        if (!menuAdded || mode != MODE_TRADE || !TradePanel.SCREEN_ACTION_RESULT.equals(tradeScreen) || tradeActionResult == null || tradeChecking) return;
        if (TradePanel.isActionFinal(tradeActionResult.status)) return;
        Haptic.tick(this);
        tradeChecking = true;
        final String cid = tradeActionResult.clientOrderId;
        final int count = tradeActionResult.count;
        rebuildTrade();
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    final Api.PostResult r = Api.postTradePanel(AiDeskService.this, TradePanel.reconcileJson(cid), TRADE_RECONCILE_READ_MS);
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            if (!menuAdded || mode != MODE_TRADE) return;
                            tradeChecking = false;
                            if (tradeActionResult == null || !TradePanel.SCREEN_ACTION_RESULT.equals(tradeScreen) || !cid.equals(tradeActionResult.clientOrderId)) {
                                rebuildTrade();
                                return;
                            }
                            if (r != null && r.code == 200 && r.body != null) {
                                TradePanel.View nv = TradePanel.parseView(r.body);
                                if (nv != null) tradeView = nv;
                                TradePanel.TradeAction act = TradePanel.parseReplyAction(r.body);
                                if (act != null) {
                                    if (TradePanel.ACT_CLOSE_ALL.equals(act.kind) && act.count == 0) act.count = count;
                                    tradeActionResult = act;
                                    tradeResultExtra = null;
                                } else {
                                    tradeResultExtra = "Server reply had no order status.";
                                }
                            } else {
                                String msg = r != null && r.err != null && r.err.length() > 0 ? r.err : "try again";
                                tradeResultExtra = r != null && r.code > 0 ? msg : "Server not reachable \u00b7 " + msg;
                            }
                            rebuildTrade();
                        }
                    });
                }
            });
        } catch (Exception e) {
            tradeChecking = false;
            tradeResultExtra = "Server not reachable \u00b7 " + e.getClass().getSimpleName();
            rebuildTrade();
        }
    }

    /** First-load error chip tap: retry the GET once. */
    void onTradeRefresh() {
        if (!menuAdded || mode != MODE_TRADE) return;
        Haptic.tick(this);
        if (!TradePanel.isViewScreen(tradeScreen)) return;
        tradeNetErr = null;
        rebuildTrade();
        refreshTradeView();
    }

    /** Ticket x chip: close the panel like closing the AI Desk menu (ignored while sending). */
    void onTradeClose() {
        if (!menuAdded || mode != MODE_TRADE) return;
        if (TradePanel.SCREEN_SENDING.equals(tradeScreen) || TradePanel.SCREEN_ACTION_SENDING.equals(tradeScreen) || tradeSending) return;
        Haptic.tick(this);
        closeMenu(true);
    }

    /** Back key, one level at a time: keypad -> pod -> trade sub-screen -> ticket -> category menu. */
    private void onTradeBack() {
        if (TradePanel.SCREEN_SENDING.equals(tradeScreen) || TradePanel.SCREEN_ACTION_SENDING.equals(tradeScreen) || tradeSending) return;
        if (TradePanel.SCREEN_TICKET.equals(tradeScreen)) {
            if (tradeKeypadOpen) {
                tradeKeypadOpen = false;
                tradeField = null;
                tradeGen++;
                rebuildTrade();
                return;
            }
            if (tradeFormOpen) {
                tradeFormOpen = false;
                tradeKeypadOpen = false;
                tradeField = null;
                tradeGen++;
                rebuildTrade();
                return;
            }
            logTap(AiDesk.TAP_BACK, null, null);
            openMenu(MODE_CAT);
            return;
        }
        if (TradePanel.SCREEN_PAIR.equals(tradeScreen)) {
            onTradePairClose();
            return;
        }
        if (TradePanel.SCREEN_ORDERS.equals(tradeScreen) || TradePanel.SCREEN_POSITIONS.equals(tradeScreen)) {
            onTradeListBack();
            return;
        }
        if (TradePanel.SCREEN_ARM.equals(tradeScreen)) {
            if (tradeArmBusy) return;
            onTradeArm(false);
            return;
        }
        if (TradePanel.SCREEN_CONFIRM.equals(tradeScreen)) {
            onTradeCancel();
            return;
        }
        if (TradePanel.SCREEN_RESULT.equals(tradeScreen)) {
            if (tradeChecking) return;
            onTradeResultDone();
            return;
        }
        if (TradePanel.SCREEN_ACTION_CONFIRM.equals(tradeScreen)) {
            onTradeActionAbort();
            return;
        }
        if (TradePanel.SCREEN_ACTION_RESULT.equals(tradeScreen)) {
            if (tradeChecking) return;
            onTradeActionDone();
        }
    }

    private void refreshStrip() {
        final AiDeskOverlay.Strip s = strip;
        if (s == null) return;
        try {
            exec.execute(new Runnable() {
                @Override
                public void run() {
                    String body = null;
                    try {
                        body = Api.getDeskState(AiDeskService.this);
                    } catch (Exception ignored) {
                    }
                    AiDesk.State st = AiDesk.parseState(body);
                    final String l1 = AiDesk.strip1(st);
                    final String l2 = AiDesk.strip2(st);
                    main.post(new Runnable() {
                        @Override
                        public void run() {
                            strip1 = l1;
                            strip2 = l2;
                            Api.prefs(AiDeskService.this).edit().putString(AiDesk.K_STRIP1, l1).putString(AiDesk.K_STRIP2, l2).apply();
                            if (strip != null && strip == s) strip.set(l1, l2);
                        }
                    });
                }
            });
        } catch (Exception ignored) {
        }
    }
}
