package com.btmmhack.adrwidget;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

/**
 * Tiny invisible activity behind the table tap of the widgets. Widget clicks
 * can't run our code directly when the click opens a web page (a PendingIntent
 * starts the browser without telling the app), so the tap starts this
 * translucent activity instead: it gives the short click vibration, opens the
 * page in the app's private tabs folder (v3.47: PrivateTabsActivity, not
 * Chrome, so no Chrome tab is added), and closes itself at once. Back returns
 * to the home screen as before.
 */
public class OpenActivity extends Activity {
    static final String EXTRA_URL = "com.btmmhack.adrwidget.URL";

    /** PendingIntent for a widget table tap: vibrate, then open url in the private folder. */
    static PendingIntent pending(Context context, int requestCode, String url) {
        Intent i = new Intent(context, OpenActivity.class);
        i.putExtra(EXTRA_URL, url);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(context, requestCode, i, flags);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        try {
            Haptic.tick(this);
            String url = getIntent() != null ? getIntent().getStringExtra(EXTRA_URL) : null;
            if (url != null && url.length() > 0) {
                try {
                    PrivateTabsActivity.open(this, url);
                } catch (Exception e) {
                    // Private tabs screen failed: fall back to the browser.
                    Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(open);
                }
            }
        } catch (ActivityNotFoundException ignored) {
            // No browser on the phone: close quietly.
        } catch (Exception ignored) {
            // Never crash from a widget tap.
        }
        finish();
    }
}
