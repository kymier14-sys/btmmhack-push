package com.btmmhack.adrwidget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restarts the live updates after a phone restart (only if the user turned
 * them on) and redraws every widget right after an app update (v3.19), so the
 * home screen does not stay on its loading placeholder.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent != null ? intent.getAction() : null;
        boolean boot = Intent.ACTION_BOOT_COMPLETED.equals(action);
        boolean replaced = Intent.ACTION_MY_PACKAGE_REPLACED.equals(action);
        if (!boot && !replaced) return;
        Diag.log(context, "boot", String.valueOf(action));
        AdrStatusService.ensureRunning(context);
        AiDeskService.ensureRunning(context);
        WidgetOverlayService.ensureRunning(context);
        AdrWidgetProvider.renderAll(context);
        if (replaced) {
            // App updated: redraw all widgets now.
            DashWidgetProvider.renderAll(context);
            ChartWidgetProvider.renderAll(context);
            NewsWidgetProvider.renderAll(context);
            TradePlanWidgetProvider.renderAll(context);
            KillSwitchWidgetProvider.renderAll(context);
            MmPlaybookWidgetProvider.renderAll(context);
            ReversalsWidgetProvider.renderAll(context);
        }
    }
}
