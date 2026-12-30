package com.btmmhack.adrwidget;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;

/**
 * Pair Chart card over the lock screen (v3.75; v3.76: transparent card in the
 * top left corner by default, look and position from LockCardStyle, set in
 * LockCardSettingsActivity). Starts from the full-screen intent notification
 * (LockCardTest) and shows on top of the lock screen (showWhenLocked). First
 * the small card: dot, pair and time frame, the open trade P/L when there is
 * one, and "tap to open". Tap the small card for the full Pair Chart card of
 * the first Pair Chart floating tab (the same widget RemoteViews, chips work).
 * Tap the chart body or press Back to go back to the small card; tap outside,
 * press Back on the small card, unlock the phone, or turn the screen off to
 * close it. The activity finishes at once when the phone is not locked.
 * Read only research look: no orders, not financial advice.
 */
public class LockCardActivity extends Activity {
    private final Handler main = new Handler(Looper.getMainLooper());
    private FrameLayout root;
    private FrameLayout holder;
    private RemoteViews shownRv;
    private int slot = -1;
    private boolean full = false;
    private boolean rendering = false;

    private final BroadcastReceiver finishRx = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            String a = i == null ? null : i.getAction();
            if (Intent.ACTION_USER_PRESENT.equals(a) || Intent.ACTION_SCREEN_OFF.equals(a)) finish();
        }
    };

    /** Refresh the full card when the overlay service gets a newer RemoteViews (30 s tick, chip tap). */
    private final Runnable pollRun = new Runnable() {
        @Override
        public void run() {
            if (isFinishing() || isDestroyed()) return;
            if (full && slot >= 0) {
                RemoteViews rv = WidgetOverlayService.latestRv(slot);
                if (rv != null && rv != shownRv) render();
            }
            main.postDelayed(this, 700);
        }
    };

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true);
        LockCardTest.cancel(this);
        slot = LockCardTest.chartSlot(this);
        root = new FrameLayout(this);
        root.setBackgroundColor(LockCardStyle.scrim(this));
        root.setClickable(true);
        root.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                finish();
            }
        });
        holder = new FrameLayout(this);
        holder.setLayoutParams(new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        root.addView(holder);
        setContentView(root);
        LockCardTest.mark(this, "lock screen card shown");
        render();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        LockCardTest.cancel(this);
        full = false;
        slot = LockCardTest.chartSlot(this);
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            if (km != null && !km.isKeyguardLocked()) {
                finish();
                return;
            }
        } catch (Exception ignored) {
        }
        try {
            IntentFilter f = new IntentFilter();
            f.addAction(Intent.ACTION_USER_PRESENT);
            f.addAction(Intent.ACTION_SCREEN_OFF);
            if (Build.VERSION.SDK_INT >= 33) registerReceiver(finishRx, f, Context.RECEIVER_EXPORTED);
            else registerReceiver(finishRx, f);
        } catch (Exception ignored) {
        }
        main.removeCallbacks(pollRun);
        main.postDelayed(pollRun, 300);
    }

    @Override
    protected void onPause() {
        main.removeCallbacks(pollRun);
        try {
            unregisterReceiver(finishRx);
        } catch (Exception ignored) {
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (full) {
            full = false;
            render();
            return;
        }
        super.onBackPressed();
    }

    private void render() {
        if (holder == null) return;
        holder.removeAllViews();
        shownRv = null;
        if (full) {
            showFullCard();
            return;
        }
        View card = LockCardStyle.compactView(this, slot, new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardActivity.this);
                full = true;
                render();
                kickRender();
            }
        });
        holder.addView(card, LockCardStyle.params(this, false));
    }

    /** Full Pair Chart card of the first Pair Chart floating tab (same RemoteViews as the overlay card). */
    private void showFullCard() {
        RemoteViews rv = slot >= 0 ? WidgetOverlayService.latestRv(slot) : null;
        if (rv == null) {
            TextView tv = new TextView(this);
            tv.setText(slot < 0 ? "No Pair Chart floating tab is on.\nTurn on a Pair Chart tab in the app first."
                    : "Loading Pair Chart \u2026");
            tv.setTextColor(0xFFFFFFFF);
            tv.setTextSize(14f);
            tv.setGravity(Gravity.CENTER);
            holder.addView(tv, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
            kickRender();
            return;
        }
        shownRv = rv;
        int[] sz = WidgetOverlayService.slotCardSizeDp(this, slot);
        int w = Math.round(sz[0] * getResources().getDisplayMetrics().density);
        int h = Math.round(sz[1] * getResources().getDisplayMetrics().density);
        FrameLayout box = new FrameLayout(this);
        box.setLayoutParams(new FrameLayout.LayoutParams(w, h, Gravity.CENTER));
        try {
            View v = rv.apply(this, box);
            box.addView(v, new FrameLayout.LayoutParams(w, h));
        } catch (Throwable t) {
            Diag.log(this, "lockcard", "apply FAIL " + Diag.stack(t));
            holder.removeAllViews();
            TextView tv = new TextView(this);
            tv.setText("Pair Chart card failed to draw");
            tv.setTextColor(0xFFFFFFFF);
            tv.setTextSize(14f);
            tv.setGravity(Gravity.CENTER);
            holder.addView(tv, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER));
            return;
        }
        // Tap the chart body (not a chip) = back to the small card; the chips keep their own taps.
        View body = box.findViewById(R.id.widget_root);
        if (body == null) body = box;
        body.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                Haptic.tick(LockCardActivity.this);
                full = false;
                render();
            }
        });
        holder.addView(box);
    }

    /** Rebuild the first Pair Chart tab's widget card now (the overlay service drops it into its slot cache). */
    private void kickRender() {
        if (slot < 0 || rendering) return;
        rendering = true;
        final Context app = getApplicationContext();
        final int s = slot;
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    WidgetOverlayService.requestSlotRender(app, s);
                } catch (Throwable ignored) {
                }
                main.post(new Runnable() {
                    @Override
                    public void run() {
                        rendering = false;
                    }
                });
            }
        }).start();
    }
}
