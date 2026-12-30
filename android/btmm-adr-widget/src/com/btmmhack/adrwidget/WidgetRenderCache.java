package com.btmmhack.adrwidget;

import java.util.HashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * v3.70: in-memory render signatures for widgets that did not cache them
 * before (3x ADR, 2 Page Dashboard, News Releases, Trade Plan, MM Cycle
 * Guide). The 30 s service tick skips a widget when its data, prefs, size and
 * theme did not change, so the launcher is not asked to inflate the same card
 * again and again (fewer CPU wake-ups and less battery use).
 *
 * The server "now" field changes on every reply even when nothing else did;
 * norm() drops it so equal data gives the same signature. Chart and Kill
 * Switch keep their own signature caches.
 */
final class WidgetRenderCache {
    private static final Pattern NOW = Pattern.compile("\"now\":-?\\d+,?");
    private static final Map<String, String> LAST = new HashMap<String, String>();

    private WidgetRenderCache() {}

    /** Payload text without the changing server clock field. */
    static String norm(String payload) {
        return payload == null ? "" : NOW.matcher(payload).replaceAll("");
    }

    /** Error text plus the try time to the minute (shown only while an error lasts). */
    static String err(String err, long tryMs) {
        return err == null || err.length() == 0 ? "" : err + "@" + (tryMs / 60000L);
    }

    static synchronized boolean isSame(String provider, int id, String sig) {
        return sig != null && sig.equals(LAST.get(provider + ":" + id));
    }

    static synchronized void remember(String provider, int id, String sig) {
        if (sig != null) LAST.put(provider + ":" + id, sig);
    }

    static synchronized void forget(String provider, int id) {
        LAST.remove(provider + ":" + id);
    }
}
