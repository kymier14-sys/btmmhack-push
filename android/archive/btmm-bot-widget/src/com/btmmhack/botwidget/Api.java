package com.btmmhack.botwidget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Network fetch and local cache for the bot status API (read-only public GET),
 * plus the flatten command (POST with the flatten-only key from FlattenKey).
 * The flatten command only asks the Worker to queue a close; the phone demo bot
 * does the close. Nothing here can open a trade.
 */
final class Api {
    static final String STATUS_URL = "https://btmmhack-alerts.btmmhack.workers.dev/api/bot";
    static final String PAGE_URL = "https://btmmhack-alerts.btmmhack.workers.dev/bot";
    static final String FLATTEN_URL = "https://btmmhack-alerts.btmmhack.workers.dev/api/bot/flatten";
    static final String USER_AGENT = "btmm-bot-widget/1.4";
    static final String PREFS = "botwidget";
    static final String K_PAYLOAD = "payload";
    static final String K_LAST_OK = "last_ok_ms";
    static final String K_LAST_TRY = "last_try_ms";
    static final String K_LAST_ERR = "last_err";
    static final String K_WANT_LIVE = "want_live";
    static final long POLL_MS = 15000L;
    static final long STALE_MS = 60000L;
    private static final int MAX_BYTES = 65536;

    private Api() {}

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static String readAll(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            if (out.size() > MAX_BYTES) throw new Exception("reply too large");
        }
        in.close();
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    /** Fetch /api/bot once and save the reply. Returns null on success, or an error text. */
    static String fetchOnce(Context ctx) {
        SharedPreferences p = prefs(ctx);
        p.edit().putLong(K_LAST_TRY, System.currentTimeMillis()).apply();
        HttpURLConnection c = null;
        try {
            URL u = new URL(STATUS_URL);
            c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setUseCaches(false);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("User-Agent", USER_AGENT);
            int code = c.getResponseCode();
            String body = readAll(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream());
            if (code != 200) return "HTTP " + code;
            JSONObject o = new JSONObject(body);
            if (!o.optBoolean("ok", false)) return "server: " + o.optString("error", "not ok");
            p.edit().putString(K_PAYLOAD, body).putLong(K_LAST_OK, System.currentTimeMillis()).remove(K_LAST_ERR).apply();
            return null;
        } catch (Exception e) {
            String msg = e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
            p.edit().putString(K_LAST_ERR, msg).apply();
            return msg;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /**
     * Ask the Worker to queue one flatten command for the phone bot.
     * Returns null on success, or an error text to show in the dialog.
     */
    static String sendFlatten(Context ctx) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(FLATTEN_URL);
            c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(10000);
            c.setReadTimeout(12000);
            c.setUseCaches(false);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("User-Agent", USER_AGENT);
            c.setRequestProperty("x-flatten-key", FlattenKey.VALUE);
            byte[] body = "{\"source\":\"widget\"}".getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(body.length);
            OutputStream out = c.getOutputStream();
            out.write(body);
            out.close();
            int code = c.getResponseCode();
            String text = readAll(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream());
            JSONObject o = null;
            try {
                o = new JSONObject(text);
            } catch (Exception ignored) {
            }
            if (code == 200 && o != null && o.optBoolean("ok", false)) return null;
            String err = o != null ? o.optString("error", "") : "";
            if (err == null || err.length() == 0) err = "HTTP " + code;
            return err;
        } catch (Exception e) {
            return e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Read-only GET /api/bot for the flatten dialog. Returns null on any error. */
    static JSONObject fetchBotOnce(Context ctx) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(STATUS_URL);
            c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(8000);
            c.setUseCaches(false);
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("User-Agent", USER_AGENT);
            int code = c.getResponseCode();
            String body = readAll(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream());
            if (code != 200) return null;
            JSONObject o = new JSONObject(body);
            return o.optBoolean("ok", false) ? o : null;
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }
}
