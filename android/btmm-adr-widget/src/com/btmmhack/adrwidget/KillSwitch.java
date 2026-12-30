package com.btmmhack.adrwidget;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/**
 * OFF / ON kill switch card (v3.44, TODO item 14): pure helpers shared by
 * KillSwitchWidgetProvider and KillSwitchJvmTest. No Android imports.
 *
 * The phone server holds one shared state (GET /api/kill-switch):
 *   { ok, v, now, off, at, onAt, alerts{week,month,asia,on},
 *     pattern{pairs,aiMode,localAuto,auto,paused}, local{busy} }
 * The widget keeps a compact copy: { off, at, alertsOn, patternAuto,
 * localBusy }. OFF needs two taps inside ARM_MS (the first tap arms the
 * prompt); ON is one tap. Research only: OFF cannot close or open trades.
 */
final class KillSwitch {
    /** Time window of the second OFF tap (ms). */
    static final long ARM_MS = 5000L;
    /** How long a failed tap message stays on the card (ms). */
    static final long TAP_ERR_MS = 15000L;

    /** Prefs keys (Api.prefs): armed prompt deadline and last failed tap. */
    static final String K_ARMED_UNTIL = "kill_armed_until";
    static final String K_TAP_ERR = "kill_tap_err";
    static final String K_TAP_ERR_AT = "kill_tap_err_at";

    /** Base card size (dp) and scale limits. */
    static final float BASE_W_DP = 250f;
    static final float BASE_H_DP = 132f;
    static final float SC_MIN = 0.78f;
    static final float SC_MAX = 1.6f;

    // Card colours (Option B, white status card).
    // v3.66 webcard theme: mint / rose / soft violet-grey on the dark violet card.
    static final int C_GREEN = 0xFF34D399;
    static final int C_GREEN_TXT = 0xFF34D399;
    static final int C_RED = 0xFFF43F5E;
    static final int C_RED_TXT = 0xFFFF8FA3;
    static final int C_GREY = 0xFFA79FC8;

    static final String SUB_ARMED = "Tap OFF again to stop";
    static final String SUB_TAP_ERR = "Could not switch: tap again";
    static final String SUB_LOADING = "Connecting to the phone server\u2026";
    static final String SUB_ON = "Alerts + AI work running";

    private KillSwitch() {}

    /** Compact copy of the /api/kill-switch reply (or of the POST reply), kept in prefs. */
    static JSONObject compact(JSONObject o) {
        JSONObject c = new JSONObject();
        if (o == null) return c;
        try {
            c.put("v", 1);
            c.put("off", o.optBoolean("off", false));
            c.put("at", o.optLong("at", 0L));
            c.put("onAt", o.optLong("onAt", 0L));
            JSONObject al = o.optJSONObject("alerts");
            c.put("alertsOn", al != null ? al.optInt("on", 0) : 0);
            JSONObject pt = o.optJSONObject("pattern");
            c.put("patternAuto", pt != null && pt.optBoolean("auto", false));
            JSONObject lo = o.optJSONObject("local");
            c.put("localBusy", lo != null && lo.optBoolean("busy", false));
            c.put("now", o.optLong("now", 0L));
        } catch (Exception ignored) {
        }
        return c;
    }

    /** Compact payload parsed back; null when missing or bad (card shows the loading state). */
    static Model fromPayload(String raw) {
        if (raw == null || raw.length() == 0) return null;
        try {
            JSONObject o = new JSONObject(raw);
            Model m = new Model();
            m.off = o.optBoolean("off", false);
            m.at = o.optLong("at", 0L);
            m.alertsOn = Math.max(0, Math.min(3, o.optInt("alertsOn", 0)));
            m.patternAuto = o.optBoolean("patternAuto", false);
            m.localBusy = o.optBoolean("localBusy", false);
            return m;
        } catch (Exception e) {
            return null;
        }
    }

    /** Saved model of the card. */
    static final class Model {
        boolean off;
        long at;
        int alertsOn;
        boolean patternAuto;
        boolean localBusy;
    }

    /** Every text, colour flag and button state of the card. */
    static final class Texts {
        String pill;
        boolean pillOff;
        String title;
        boolean titleRed;
        String sub;
        boolean subRed;
        String alertsText;
        int alertsColor;
        String patternText;
        int patternColor;
        String localText;
        int localColor;
        boolean offActive;
        boolean onActive;
        boolean armed;
    }

    /**
     * Card texts from the saved model. freshTapErr: error text of a failed
     * tap inside TAP_ERR_MS (null or empty when none). armedUntilMs: deadline
     * of the OFF prompt in ms (0 when not armed).
     */
    static Texts texts(Model m, long armedUntilMs, long nowMs, String freshTapErr) {
        Texts t = new Texts();
        boolean armed = armedUntilMs > nowMs;
        t.armed = armed;
        if (m == null) {
            t.pill = "\u2026";
            t.pillOff = false;
            t.title = "Loading\u2026";
            t.titleRed = false;
            t.sub = SUB_LOADING;
            t.subRed = false;
            t.alertsText = "\u2014";
            t.alertsColor = C_GREY;
            t.patternText = "\u2014";
            t.patternColor = C_GREY;
            t.localText = "\u2014";
            t.localColor = C_GREY;
            t.offActive = false;
            t.onActive = false;
            return t;
        }
        boolean off = m.off;
        t.pill = off ? "OFF" : "ON";
        t.pillOff = off;
        t.title = off ? "Everything OFF" : "Everything ON";
        t.titleRed = off;
        t.offActive = off;
        t.onActive = !off;
        if (off || m.alertsOn <= 0) {
            t.alertsText = "OFF";
            t.alertsColor = C_RED_TXT;
        } else {
            t.alertsText = (m.alertsOn >= 3 ? "3/3" : m.alertsOn + "/3") + " ON";
            t.alertsColor = C_GREEN_TXT;
        }
        if (off) {
            t.patternText = "PAUSED";
            t.patternColor = C_RED_TXT;
            t.localText = "stopped";
            t.localColor = C_RED_TXT;
        } else {
            t.patternText = m.patternAuto ? "ON" : "OFF";
            t.patternColor = m.patternAuto ? C_GREEN_TXT : C_GREY;
            t.localText = m.localBusy ? "running" : "idle";
            t.localColor = m.localBusy ? C_GREEN_TXT : C_GREY;
        }
        if (armed) {
            t.sub = SUB_ARMED;
            t.subRed = true;
        } else if (freshTapErr != null && freshTapErr.length() > 0) {
            t.sub = SUB_TAP_ERR;
            t.subRed = true;
        } else if (off) {
            t.sub = "OFF since " + etHm(m.at) + " ET \u00b7 tap ON";
            t.subRed = false;
        } else {
            t.sub = SUB_ON;
            t.subRed = false;
        }
        return t;
    }

    /** OFF tap rule: "fire" inside the 5 s prompt window, else "arm" (start the prompt). */
    static String tapOff(long nowMs, long armedUntilMs) {
        if (armedUntilMs > nowMs && armedUntilMs - nowMs <= ARM_MS) return "fire";
        return "arm";
    }

    /** True when a failed-tap message saved at errAtMs is still fresh. */
    static boolean tapErrFresh(long errAtMs, long nowMs) {
        return errAtMs > 0 && nowMs >= errAtMs && nowMs - errAtMs <= TAP_ERR_MS;
    }

    /** HH:mm in Eastern Time (America/New_York: EST in winter, EDT in summer). */
    static String etHm(long atSec) {
        if (atSec <= 0) return "--:--";
        try {
            SimpleDateFormat f = new SimpleDateFormat("HH:mm", Locale.US);
            f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
            return f.format(new Date(atSec * 1000L));
        } catch (Exception e) {
            return "--:--";
        }
    }

    // ---------- mini card (v3.46: 2x2 square and other small sizes) ----------

    /** Mini card: below the full 4x2 minimum (200 x 110 dp). */
    static final float MINI_UNDER_W_DP = 200f;
    static final float MINI_UNDER_H_DP = 110f;
    /** 2x2 reference size (dp) and scale limits of the mini card. */
    static final float MINI_BASE_DP = 110f;
    static final float MINI_SC_MIN = 0.75f;
    static final float MINI_SC_MAX = 1.4f;

    static boolean isMini(int wDp, int hDp) {
        int w = wDp > 0 ? wDp : 250;
        int h = hDp > 0 ? hDp : 132;
        return w < MINI_UNDER_W_DP || h < MINI_UNDER_H_DP;
    }

    /** Scale of the mini card: 1.0 at 2x2 (110 x 110 dp), clamp 0.75 - 1.4. */
    static float miniScale(int wDp, int hDp) {
        int w = wDp > 0 ? wDp : 110;
        int h = hDp > 0 ? hDp : 110;
        float sc = Math.min(w / MINI_BASE_DP, h / MINI_BASE_DP);
        if (sc < MINI_SC_MIN) sc = MINI_SC_MIN;
        if (sc > MINI_SC_MAX) sc = MINI_SC_MAX;
        return sc;
    }

    /** Scale factor: 1.0 at the base 250 x 132 dp card, clamp 0.78 - 1.6. */
    static float scale(int wDp, int hDp) {
        int w = wDp > 0 ? wDp : 250;
        int h = hDp > 0 ? hDp : 132;
        float sc = Math.min(w / BASE_W_DP, h / BASE_H_DP);
        if (sc < SC_MIN) sc = SC_MIN;
        if (sc > SC_MAX) sc = SC_MAX;
        return sc;
    }

    /** Scaled text size (sp) for a base size at scale sc (sc clamped to 0.78 - 1.6). */
    static float sp(float base, float sc) {
        if (sc < SC_MIN) sc = SC_MIN;
        if (sc > SC_MAX) sc = SC_MAX;
        return base * sc;
    }
}
