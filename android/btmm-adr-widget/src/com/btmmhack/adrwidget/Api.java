package com.btmmhack.adrwidget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Network fetch and local cache for the public read-only APIs: tracker
 * (/api/tracker), Pair Chart alerts (/api/status),
 * the pair charts (/api/charts v8: H1 last-week box + M15 Asia range card + H8 last-month box + M1 card, plus live bid/ask
 * and the High/Low Break 5-minute chart hl5 / hlFrom),
 * the E8 pair catalog (/api/catalog),
 * the economic release calendar (/api/news: high-priority releases),
 * the Trade Plan widget data (/api/trade-plan: PROP FUNDING TRADE PLAN mirror ladder + E8 trade log) and
 * the Pattern Agent bot signals (/api/pattern/signals: latest result per pair + time frame).
 * Each reply is saved as a small compact payload in the app's shared prefs.
 */
final class Api {
    // BTMMHACK phone server on this phone (Termux service btmmhack-server, HTTP on
    // 127.0.0.1:8787, allowed for localhost only in res/xml/network_security_config.xml).
    // It replaced the Cloudflare Worker on 2026-12-23.
    static final String BASE = "http://127.0.0.1:8787";
    static final String STATUS_URL = BASE + "/api/tracker";
    static final String ALERTS_URL = BASE + "/api/status";
    static final String CHARTS_URL = BASE + "/api/charts";
    static final String CHIP_SETTINGS_URL = BASE + "/api/chip-settings";
    static final String NEWS_URL = BASE + "/api/news";
    static final String CATALOG_URL = BASE + "/api/catalog";
    static final String WIDGET_PAIRS_URL = BASE + "/api/widget-pairs";
    static final String TRADE_PLAN_URL = BASE + "/api/trade-plan";
    static final String PATTERN_URL = BASE + "/api/pattern/analyze";
    static final String PATTERN_SIGNALS_URL = BASE + "/api/pattern/signals";
    static final String PATTERN_PAIRS_URL = BASE + "/api/pattern/pairs";
    static final String ALERT_SWITCHES_URL = BASE + "/api/alert-switches";
    static final String PAGE_URL = BASE + "/tracker";
    static final String PREFS = "adrwidget";
    static final String USER_AGENT = "btmm-adr-widget/3.31";
    static final String K_PAYLOAD = "payload";
    static final String K_LAST_OK = "last_ok_ms";
    static final String K_LAST_TRY = "last_try_ms";
    static final String K_LAST_ERR = "last_err";
    static final String K_AL_PAYLOAD = "alerts_payload";
    static final String K_AL_OK = "alerts_ok_ms";
    static final String K_AL_TRY = "alerts_try_ms";
    static final String K_AL_ERR = "alerts_err";
    static final String K_CH_PAYLOAD = "charts_payload";
    static final String K_CH_OK = "charts_ok_ms";
    static final String K_CH_TRY = "charts_try_ms";
    static final String K_CH_ERR = "charts_err";
    static final String K_NEWS_PAYLOAD = "news_payload";
    static final String K_NEWS_OK = "news_ok_ms";
    static final String K_NEWS_TRY = "news_try_ms";
    static final String K_NEWS_ERR = "news_err";
    static final String K_CAT_PAYLOAD = "catalog_payload";
    static final String K_CAT_OK = "catalog_ok_ms";
    static final String K_CAT_TRY = "catalog_try_ms";
    static final String K_CAT_ERR = "catalog_err";
    static final String K_TP_PAYLOAD = "tp_payload";
    static final String K_TP_OK = "tp_ok_ms";
    static final String K_TP_TRY = "tp_try_ms";
    static final String K_TP_ERR = "tp_err";
    static final String K_PS_PAYLOAD = "pat_signals_payload";
    static final String K_PS_OK = "pat_signals_ok_ms";
    static final String K_PS_TRY = "pat_signals_try_ms";
    static final String K_PS_ERR = "pat_signals_err";
    static final String K_CHIP_PAYLOAD = "chip_payload";
    static final String K_CHIP_OK = "chip_ok_ms";
    static final String K_CHIP_TRY = "chip_try_ms";
    static final String K_CHIP_ERR = "chip_err";
    static final String K_WANT_LIVE = "want_live";
    static final long POLL_MS = 30000L;
    private static final int MAX_BYTES = 524288;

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

    /** Fetch /api/tracker once and save a compact copy. Returns null on success, or an error text. */
    static String fetchOnce(Context ctx) {
        return fetch(ctx, STATUS_URL, K_PAYLOAD, K_LAST_OK, K_LAST_TRY, K_LAST_ERR, 0);
    }

    /** Fetch /api/status (Pair Chart alerts) once and save a compact copy. */
    static String fetchAlerts(Context ctx) {
        return fetch(ctx, ALERTS_URL, K_AL_PAYLOAD, K_AL_OK, K_AL_TRY, K_AL_ERR, 1);
    }

    /** Fetch /api/charts (H1 + M15 + H8 + M1 Pair Chart cards and the High/Low Break 5m chart) once and save a compact copy. */
    static String fetchCharts(Context ctx) {
        return fetch(ctx, CHARTS_URL, K_CH_PAYLOAD, K_CH_OK, K_CH_TRY, K_CH_ERR, 2);
    }

    /** Fetch /api/news (high-priority economic releases) once and save a compact copy. */
    static String fetchNews(Context ctx) {
        return fetch(ctx, NEWS_URL, K_NEWS_PAYLOAD, K_NEWS_OK, K_NEWS_TRY, K_NEWS_ERR, 3);
    }

    /** Fetch /api/catalog (all E8 pairs, grouped) once and save a compact copy for the pair picker. */
    static String fetchCatalog(Context ctx) {
        return fetch(ctx, CATALOG_URL, K_CAT_PAYLOAD, K_CAT_OK, K_CAT_TRY, K_CAT_ERR, 4);
    }

    /** Fetch /api/trade-plan (PROP FUNDING $500k trade plan + E8 trade log) once and save a compact copy. */
    static String fetchTradePlan(Context ctx) {
        return fetch(ctx, TRADE_PLAN_URL, K_TP_PAYLOAD, K_TP_OK, K_TP_TRY, K_TP_ERR, 5);
    }

    /** Fetch /api/pattern/signals (latest Pattern Agent bot result per pair + time frame) once and save it as is. */
    static String fetchPatternSignals(Context ctx) {
        return fetch(ctx, PATTERN_SIGNALS_URL, K_PS_PAYLOAD, K_PS_OK, K_PS_TRY, K_PS_ERR, 6);
    }

    /** Fetch /api/chip-settings (widget chip text sizes set on the web page, percent per chip) and save it as is. */
    static String fetchChipSettings(Context ctx) {
        return fetch(ctx, CHIP_SETTINGS_URL, K_CHIP_PAYLOAD, K_CHIP_OK, K_CHIP_TRY, K_CHIP_ERR, 7);
    }

    /** Chip text size in percent from GET /api/chip-settings (70..140; 100 when nothing is saved). */
    static int chipPct(Context ctx, String name) {
        String raw = prefs(ctx).getString(K_CHIP_PAYLOAD, null);
        if (raw == null) return 100;
        try {
            JSONObject sizes = new JSONObject(raw).optJSONObject("sizes");
            if (sizes == null) return 100;
            int v = sizes.optInt(name, 100);
            if (v < 70) v = 70;
            if (v > 140) v = 140;
            return v;
        } catch (Exception e) {
            return 100;
        }
    }

    /** Multiplier for one chip text size (1.0 = 100 %, the Option A default size). */
    static float chipMul(Context ctx, String name) {
        return chipPct(ctx, name) / 100f;
    }

    /** Saved catalog payload (all E8 pairs, grouped); null when none is saved yet. */
    static String savedCatalog(Context ctx) {
        return prefs(ctx).getString(K_CAT_PAYLOAD, null);
    }

    /** Saved trade plan payload (compact copy of /api/trade-plan); null when none is saved yet. */
    static String savedTradePlan(Context ctx) {
        return prefs(ctx).getString(K_TP_PAYLOAD, null);
    }

    /** Saved /api/pattern/signals payload (latest Pattern Agent bot signals); null when none is saved yet. */
    static String savedPatternSignals(Context ctx) {
        return prefs(ctx).getString(K_PS_PAYLOAD, null);
    }

    /** Saved trade plan data turned into the model of the Trade Plan widget. */
    static TradePlan.Model currentTradePlan(Context ctx) {
        SharedPreferences p = prefs(ctx);
        return TradePlan.fromPayload(p.getString(K_TP_PAYLOAD, null), p.getLong(K_TP_OK, 0L),
                p.getLong(K_TP_TRY, 0L), p.getString(K_TP_ERR, null), System.currentTimeMillis());
    }

    /**
     * POST the Pair Chart widget pairs to the phone server (same phone, loopback
     * only: the phone server marks loopback calls with x-btmm-local). Returns
     * null on success, or an error text. The server may run one check (a few
     * seconds) when the pair list changes, so the read timeout is long.
     */
    static String postWidgetPairs(Context ctx, String json) {
        return postJson(ctx, WIDGET_PAIRS_URL, json);
    }

    /**
     * POST the Pattern Agent widget pairs to the bot (POST /api/pattern/pairs:
     * the pairs the Pattern Agent bot scans). Same loopback server; an empty
     * list stops the bot. Returns null on success, or an error text.
     */
    static String postPatternPairs(Context ctx, String json) {
        return postJson(ctx, PATTERN_PAIRS_URL, json);
    }

    /**
     * POST one alert switch of the High Low widget to the phone server (POST
     * /api/alert-switches {"week":false} or month / asia; the 3 switches mute
     * the phone notifications of that level group, the states keep updating).
     * Loopback only, like the other widget POSTs. Returns null on success, or
     * an error text.
     */
    static String postAlertSwitches(Context ctx, String json) {
        return postJson(ctx, ALERT_SWITCHES_URL, json);
    }

    /**
     * POST to a trade plan route (path like "/api/trade-plan/sync", "/api/trade-plan/settings",
     * "/api/trade-plan/reset"). Same loopback server; a sync with E8 can take a few seconds,
     * so the read timeout is long. Returns null on success, or an error text.
     */
    static String postTradePlan(Context ctx, String path, String json) {
        return postJson(ctx, BASE + path, json);
    }

    /**
     * POST /api/pattern/analyze {e8, tf} for the Pattern Agent widget: one AI
     * scan of one pair + time frame (loopback server, no key on the phone).
     * A Gemini scan takes a few seconds (with one retry). When the Gemini quota
     * is out the phone server runs the local 0.8B backup model instead: ~200 s
     * on the phone (measured 2026-12-25, allow up to 3 min), so the read timeout
     * is 300 s (v3.31). Returns the reply body on HTTP 200, or the error text of
     * the server ("busy: ...", "AI key is not set", "AI call failed: ...", ...).
     */
    static PostResult postPatternAnalyze(Context ctx, String e8, String tf) {
        PostResult out = new PostResult();
        HttpURLConnection c = null;
        try {
            JSONObject req = new JSONObject();
            req.put("e8", e8);
            req.put("tf", tf);
            byte[] body = req.toString().getBytes(StandardCharsets.UTF_8);
            URL u = new URL(PATTERN_URL);
            c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(300000);
            c.setUseCaches(false);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("User-Agent", USER_AGENT);
            c.setFixedLengthStreamingMode(body.length);
            java.io.OutputStream os = c.getOutputStream();
            os.write(body);
            os.close();
            int code = c.getResponseCode();
            String text = readAll(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream());
            if (code == 200) {
                out.body = text;
            } else {
                String err = "HTTP " + code;
                try {
                    JSONObject e = new JSONObject(text);
                    if (e.has("error") && e.optString("error", "").length() > 0) err = e.optString("error", err);
                } catch (Exception ignored) {
                }
                out.err = err;
            }
        } catch (Exception e) {
            out.err = e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
        } finally {
            if (c != null) c.disconnect();
        }
        return out;
    }

    /** Reply of the Pattern Agent scan: the JSON body (HTTP 200) or an error text. */
    static final class PostResult {
        String body = null;
        String err = null;
    }

    private static String postJson(Context ctx, String url, String json) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(url);
            c = (HttpURLConnection) u.openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(30000);
            c.setUseCaches(false);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            c.setRequestProperty("Accept", "application/json");
            c.setRequestProperty("User-Agent", USER_AGENT);
            byte[] out = json.getBytes(StandardCharsets.UTF_8);
            c.setFixedLengthStreamingMode(out.length);
            java.io.OutputStream os = c.getOutputStream();
            os.write(out);
            os.close();
            int code = c.getResponseCode();
            String body = readAll(code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream());
            if (code != 200) {
                String err = "HTTP " + code;
                try {
                    JSONObject e = new JSONObject(body);
                    if (e.has("error")) err = e.optString("error", err);
                } catch (Exception ignored) {
                }
                return err;
            }
            JSONObject o = new JSONObject(body);
            if (!o.optBoolean("ok", false)) return "server: " + o.optString("error", "not ok");
            return null;
        } catch (Exception e) {
            return e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String fetch(Context ctx, String url, String kPayload, String kOk, String kTry, String kErr, int kind) {
        SharedPreferences p = prefs(ctx);
        p.edit().putLong(kTry, System.currentTimeMillis()).apply();
        HttpURLConnection c = null;
        try {
            URL u = new URL(url);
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
            JSONObject compact;
            if (kind == 1) compact = Dash.compactStatus(o);
            else if (kind == 2) compact = ChartData.compact(o);
            else if (kind == 3) compact = NewsData.compact(o);
            else if (kind == 4) compact = ChartData.catalogCompact(o);
            else if (kind == 5) compact = TradePlan.compact(o);
            else if (kind == 6) compact = o; // pattern signals: kept as is
            else if (kind == 7) compact = o; // chip text sizes: kept as is
            else compact = Tracker.compact(o);
            p.edit().putString(kPayload, compact.toString())
                    .putLong(kOk, System.currentTimeMillis())
                    .remove(kErr).apply();
            return null;
        } catch (Exception e) {
            String msg = e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
            p.edit().putString(kErr, msg).apply();
            Diag.log(ctx, "api.fetch" + kind, msg);
            return msg;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Saved tracker data turned into the all-pairs table. */
    static Tracker current(Context ctx) {
        SharedPreferences p = prefs(ctx);
        return Tracker.fromPayload(p.getString(K_PAYLOAD, null), p.getLong(K_LAST_OK, 0L),
                p.getLong(K_LAST_TRY, 0L), p.getString(K_LAST_ERR, null), System.currentTimeMillis());
    }

    /** Saved alerts data turned into page 1 (HIGH LOW) of the dashboard widget; the CLEAR pref picks the look. */
    static Dash.Alerts currentAlerts(Context ctx) {
        SharedPreferences p = prefs(ctx);
        return Dash.alertsFrom(p.getString(K_AL_PAYLOAD, null), p.getLong(K_AL_OK, 0L),
                p.getLong(K_AL_TRY, 0L), p.getString(K_AL_ERR, null), System.currentTimeMillis(),
                p.getBoolean(Dash.PREF_CLEAR, false));
    }

    /** Saved news calendar data turned into the model of the News Releases widget. */
    static NewsData.News currentNews(Context ctx) {
        SharedPreferences p = prefs(ctx);
        return NewsData.fromPayload(p.getString(K_NEWS_PAYLOAD, null), p.getLong(K_NEWS_OK, 0L),
                p.getLong(K_NEWS_TRY, 0L), p.getString(K_NEWS_ERR, null), System.currentTimeMillis());
    }

    /** Saved chart data turned into the chart model of the Pair Chart widget. */
    static ChartData.Charts currentCharts(Context ctx) {
        SharedPreferences p = prefs(ctx);
        return ChartData.fromPayload(p.getString(K_CH_PAYLOAD, null), p.getLong(K_CH_OK, 0L),
                p.getLong(K_CH_TRY, 0L), p.getString(K_CH_ERR, null), System.currentTimeMillis());
    }

    /** Saved chart data turned into the chart model of the High/Low Break widget (same /api/charts payload). */
    static HlData.Charts currentHl(Context ctx) {
        SharedPreferences p = prefs(ctx);
        return HlData.fromPayload(p.getString(K_CH_PAYLOAD, null), p.getLong(K_CH_OK, 0L),
                p.getLong(K_CH_TRY, 0L), p.getString(K_CH_ERR, null), System.currentTimeMillis());
    }
}
