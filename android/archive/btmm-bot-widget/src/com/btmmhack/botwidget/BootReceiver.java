package com.btmmhack.botwidget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Restarts the live updates after a phone restart, but only if the user turned them on. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        BotStatusService.ensureRunning(context);
        BotWidgetProvider.renderAll(context);
    }
}
