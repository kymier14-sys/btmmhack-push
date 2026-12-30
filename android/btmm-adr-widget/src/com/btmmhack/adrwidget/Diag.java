package com.btmmhack.adrwidget;

import android.content.Context;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

/**
 * Debug report of the widget app to the phone server (v3.19): POST
 * /api/client-log (loopback only; the server writes one "client ..." line
 * into its log). Used to see widget update errors that the widgets cannot
 * show. Each different line is sent once per app process (max MAX lines),
 * from a background thread; it never throws and never blocks a widget update.
 */
final class Diag {
    private static final Set<String> SEEN = new HashSet<String>();
    private static int count = 0;
    private static final int MAX = 300; // v3.40: 300 unique lines per app process (was 60: the v3.38 process hit the cap and went blind)

    private Diag() {}

    /** One-line text of a throwable: class, message, 4 stack frames and the cause. */
    static String stack(Throwable t) {
        if (t == null) return "?";
        StringBuilder b = new StringBuilder(t.getClass().getSimpleName());
        if (t.getMessage() != null) b.append(": ").append(t.getMessage());
        StackTraceElement[] st = t.getStackTrace();
        for (int i = 0; st != null && i < st.length && i < 4; i++) b.append(" @ ").append(st[i].toString());
        Throwable c = t.getCause();
        if (c != null && c != t) {
            b.append(" <- ").append(c.getClass().getSimpleName());
            if (c.getMessage() != null) b.append(": ").append(c.getMessage());
        }
        return b.toString();
    }

    static void log(final Context context, final String tag, final String msg) {
        try {
            if (context == null || msg == null) return;
            final String line = tag + ": " + msg;
            synchronized (SEEN) {
                if (count >= MAX) return;
                if (!SEEN.add(line)) return;
                count++;
            }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    HttpURLConnection c = null;
                    try {
                        c = (HttpURLConnection) new URL(Api.BASE + "/api/client-log").openConnection();
                        c.setConnectTimeout(4000);
                        c.setReadTimeout(4000);
                        c.setUseCaches(false);
                        c.setRequestMethod("POST");
                        c.setDoOutput(true);
                        c.setRequestProperty("Content-Type", "text/plain; charset=utf-8");
                        c.setRequestProperty("User-Agent", Api.USER_AGENT);
                        byte[] out = line.getBytes(StandardCharsets.UTF_8);
                        c.setFixedLengthStreamingMode(out.length);
                        OutputStream os = c.getOutputStream();
                        os.write(out);
                        os.close();
                        c.getResponseCode();
                    } catch (Throwable ignored) {
                        // Debug only: drop when the phone server is not reachable.
                    } finally {
                        if (c != null) c.disconnect();
                    }
                }
            }, "diag").start();
        } catch (Throwable ignored) {
            // Never let a debug report break a widget update.
        }
    }
}
