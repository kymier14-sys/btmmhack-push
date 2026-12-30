package com.btmmhack.adrwidget;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * Tactile feedback for widget buttons: one short vibration when the user taps
 * an arrow cell, SYNC or the table. Widget views can't call
 * performHapticFeedback (the launcher owns them), so the vibration runs in our
 * own code: in the click broadcast for the arrow and SYNC cells, and in the
 * small OpenActivity that handles the table tap before it opens the browser.
 * Needs the VIBRATE permission. A missing or disabled vibrator is ignored.
 */
final class Haptic {
    /** Length of the click tick in milliseconds. */
    private static final long TICK_MS = 25L;
    /** Vibration strength, 1..255 (about 70% of the motor range). */
    private static final int TICK_AMP = 180;

    private Haptic() {}

    static void tick(Context context) {
        if (context == null) return;
        // Settings > Tap vibration (v3.55): Off = no vibration anywhere in the app.
        try {
            String hap = Api.prefs(context).getString(DeskSettings.K_HAPTIC, "on");
            if (!DeskSettings.haptic(hap)) return;
        } catch (Exception ignored) {
        }
        try {
            Vibrator v = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Object svc = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (svc instanceof VibratorManager) v = ((VibratorManager) svc).getDefaultVibrator();
            }
            if (v == null) {
                Object svc = context.getSystemService(Context.VIBRATOR_SERVICE);
                if (svc instanceof Vibrator) v = (Vibrator) svc;
            }
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createOneShot(TICK_MS, TICK_AMP));
            } else {
                v.vibrate(TICK_MS);
            }
        } catch (Exception ignored) {
            // No vibration is never a reason to fail a tap.
        }
    }
}
