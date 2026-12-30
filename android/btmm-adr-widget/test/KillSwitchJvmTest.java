package com.btmmhack.adrwidget;

import org.json.JSONObject;

/**
 * Desktop JVM check of the Kill Switch widget helpers (KillSwitch.java, v3.44):
 * compact payload round trip and bad JSON, card texts for ON / OFF / armed /
 * tap error / loading, row texts and colours, the two-tap OFF rule, the
 * failed-tap freshness window, Eastern Time text and the size scale.
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/KillSwitchJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.KillSwitchJvmTest
 */
public class KillSwitchJvmTest {
    static int fails = 0;
    static int checks = 0;

    static void eq(String name, Object got, Object want) {
        checks++;
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static void feq(String name, float got, float want) {
        checks++;
        if (Math.abs(got - want) > 0.001f) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static JSONObject reply(boolean off, long at, int alertsOn, boolean patternAuto, boolean localBusy) throws Exception {
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("v", 1);
        o.put("now", 1798296060L);
        o.put("off", off);
        o.put("at", at);
        o.put("onAt", 0);
        JSONObject al = new JSONObject();
        al.put("week", alertsOn > 0);
        al.put("month", alertsOn > 1);
        al.put("asia", alertsOn > 2);
        al.put("on", alertsOn);
        o.put("alerts", al);
        JSONObject pt = new JSONObject();
        pt.put("pairs", 2);
        pt.put("aiMode", "auto");
        pt.put("localAuto", false);
        pt.put("auto", patternAuto);
        pt.put("paused", off);
        o.put("pattern", pt);
        JSONObject lo = new JSONObject();
        lo.put("busy", localBusy);
        o.put("local", lo);
        return o;
    }

    public static void main(String[] args) throws Exception {
        // 1. compact -> fromPayload round trip
        JSONObject cOn = KillSwitch.compact(reply(false, 0, 2, true, false));
        KillSwitch.Model mOn = KillSwitch.fromPayload(cOn.toString());
        eq("round trip: model parsed", mOn != null, true);
        eq("round trip ON: off", mOn.off, false);
        eq("round trip ON: at", mOn.at, 0L);
        eq("round trip ON: alertsOn", mOn.alertsOn, 2);
        eq("round trip ON: patternAuto", mOn.patternAuto, true);
        eq("round trip ON: localBusy", mOn.localBusy, false);
        eq("compact keeps v/now", cOn.optInt("v", 0) + ":" + cOn.optLong("now", 0L), "1:1798296060");
        eq("compact drops the raw groups", cOn.has("alerts") || cOn.has("pattern") || cOn.has("local"), false);

        JSONObject cOff = KillSwitch.compact(reply(true, 1798296060L, 0, true, true));
        KillSwitch.Model mOff = KillSwitch.fromPayload(cOff.toString());
        eq("round trip OFF: off", mOff.off, true);
        eq("round trip OFF: at", mOff.at, 1798296060L);
        eq("round trip OFF: alertsOn 0", mOff.alertsOn, 0);
        eq("round trip OFF: localBusy true", mOff.localBusy, true);

        // 2. bad / missing payloads
        eq("fromPayload null", KillSwitch.fromPayload(null), null);
        eq("fromPayload empty", KillSwitch.fromPayload(""), null);
        eq("fromPayload garbage", KillSwitch.fromPayload("not json"), null);
        eq("fromPayload array", KillSwitch.fromPayload("[1,2,3]"), null);
        eq("fromPayload {}", KillSwitch.fromPayload("{}").off, false);
        eq("fromPayload {} defaults", KillSwitch.fromPayload("{}").alertsOn + ":" + KillSwitch.fromPayload("{}").patternAuto + ":" + KillSwitch.fromPayload("{}").localBusy, "0:false:false");
        eq("compact(null) is an object", KillSwitch.compact(null).optBoolean("off", false), false);

        // 3. compact clamps alertsOn 0..3 and handles missing groups
        JSONObject big = reply(false, 0, 7, false, false);
        big.getJSONObject("alerts").put("on", 7);
        eq("compact clamps alertsOn high", KillSwitch.fromPayload(KillSwitch.compact(big).toString()).alertsOn, 3);
        big.getJSONObject("alerts").put("on", -2);
        eq("compact clamps alertsOn low", KillSwitch.fromPayload(KillSwitch.compact(big).toString()).alertsOn, 0);
        JSONObject bare = new JSONObject();
        bare.put("ok", true);
        bare.put("off", false);
        KillSwitch.Model mBare = KillSwitch.fromPayload(KillSwitch.compact(bare).toString());
        eq("compact without groups: defaults", mBare.alertsOn + ":" + mBare.patternAuto + ":" + mBare.localBusy, "0:false:false");

        // 4. texts: loading (no data yet)
        long now = 1000000L;
        KillSwitch.Texts t0 = KillSwitch.texts(null, 0L, now, null);
        eq("loading: pill", t0.pill, "\u2026");
        eq("loading: title", t0.title, "Loading\u2026");
        eq("loading: sub", t0.sub, "Connecting to the phone server\u2026");
        eq("loading: rows", t0.alertsText + "|" + t0.patternText + "|" + t0.localText, "\u2014|\u2014|\u2014");
        eq("loading: buttons inactive", t0.offActive + ":" + t0.onActive, "false:false");
        eq("loading: not armed", t0.armed, false);

        // 5. texts: ON state, 2/3 alerts, pattern auto on, local idle
        KillSwitch.Texts t1 = KillSwitch.texts(mOn, 0L, now, null);
        eq("ON: pill", t1.pill, "ON");
        eq("ON: pillOff", t1.pillOff, false);
        eq("ON: title", t1.title, "Everything ON");
        eq("ON: titleRed", t1.titleRed, false);
        eq("ON: sub", t1.sub, "Alerts + AI work running");
        eq("ON: subRed", t1.subRed, false);
        eq("ON: alerts 2/3", t1.alertsText, "2/3 ON");
        eq("ON: alerts green", t1.alertsColor, KillSwitch.C_GREEN_TXT);
        eq("ON: pattern ON", t1.patternText, "ON");
        eq("ON: pattern green", t1.patternColor, KillSwitch.C_GREEN_TXT);
        eq("ON: local idle", t1.localText, "idle");
        eq("ON: local grey", t1.localColor, KillSwitch.C_GREY);
        eq("ON: ON button active", t1.onActive + ":" + t1.offActive, "true:false");
        eq("ON: not armed", t1.armed, false);

        // 6. ON variants
        KillSwitch.Model m3 = KillSwitch.fromPayload(KillSwitch.compact(reply(false, 0, 3, false, true)).toString());
        KillSwitch.Texts t3 = KillSwitch.texts(m3, 0L, now, null);
        eq("ON 3/3: alerts text", t3.alertsText, "3/3 ON");
        eq("ON 3/3: pattern off text/colour", t3.patternText + ":" + (t3.patternColor == KillSwitch.C_GREY), "OFF:true");
        eq("ON 3/3: local running text/colour", t3.localText + ":" + (t3.localColor == KillSwitch.C_GREEN_TXT), "running:true");
        KillSwitch.Model m0 = KillSwitch.fromPayload(KillSwitch.compact(reply(false, 0, 0, true, false)).toString());
        KillSwitch.Texts tZero = KillSwitch.texts(m0, 0L, now, null);
        eq("ON 0/3: alerts OFF red", tZero.alertsText + ":" + (tZero.alertsColor == KillSwitch.C_RED_TXT), "OFF:true");
        KillSwitch.Model m1 = KillSwitch.fromPayload(KillSwitch.compact(reply(false, 0, 1, true, false)).toString());
        eq("ON 1/3: alerts text", KillSwitch.texts(m1, 0L, now, null).alertsText, "1/3 ON");

        // 7. texts: OFF state overrides stale row values (09:41 ET = 14:41 UTC on 2026-12-26)
        KillSwitch.Model mOffStale = KillSwitch.fromPayload(KillSwitch.compact(reply(true, 1798296060L, 3, true, true)).toString());
        KillSwitch.Texts tOff = KillSwitch.texts(mOffStale, 0L, now, null);
        eq("OFF: pill", tOff.pill, "OFF");
        eq("OFF: pillOff", tOff.pillOff, true);
        eq("OFF: title", tOff.title, "Everything OFF");
        eq("OFF: titleRed", tOff.titleRed, true);
        eq("OFF: sub since ET", tOff.sub, "OFF since 09:41 ET \u00b7 tap ON");
        eq("OFF: sub not red", tOff.subRed, false);
        eq("OFF: alerts row", tOff.alertsText + ":" + (tOff.alertsColor == KillSwitch.C_RED_TXT), "OFF:true");
        eq("OFF: pattern row", tOff.patternText + ":" + (tOff.patternColor == KillSwitch.C_RED_TXT), "PAUSED:true");
        eq("OFF: local row", tOff.localText + ":" + (tOff.localColor == KillSwitch.C_RED_TXT), "stopped:true");
        eq("OFF: OFF button active", tOff.offActive + ":" + tOff.onActive, "true:false");

        // 8. armed prompt (first OFF tap) and its 5 s window
        KillSwitch.Texts tArm = KillSwitch.texts(mOn, now + 5000L, now, null);
        eq("armed: sub", tArm.sub, "Tap OFF again to stop");
        eq("armed: sub red", tArm.subRed, true);
        eq("armed: flag", tArm.armed, true);
        eq("armed: title unchanged", tArm.title + ":" + tArm.pill + ":" + tArm.onActive, "Everything ON:ON:true");
        KillSwitch.Texts tArm2 = KillSwitch.texts(mOn, now + 1L, now, "HTTP 500");
        eq("armed wins over tap error", tArm2.sub, "Tap OFF again to stop");
        KillSwitch.Texts tExp = KillSwitch.texts(mOn, now, now, null);
        eq("armed expired (deadline == now): normal sub", tExp.sub + ":" + tExp.armed, "Alerts + AI work running:false");
        KillSwitch.Texts tExp2 = KillSwitch.texts(mOn, now - 10L, now, null);
        eq("armed expired (past): normal sub", tExp2.sub, "Alerts + AI work running");

        // 9. failed tap message (fresh) beats the normal sub, ON and OFF
        KillSwitch.Texts tErrOn = KillSwitch.texts(mOn, 0L, now, "HTTP 500");
        eq("tap error ON: sub", tErrOn.sub + ":" + tErrOn.subRed, "Could not switch: tap again:true");
        KillSwitch.Texts tErrOff = KillSwitch.texts(mOffStale, 0L, now, "HTTP 500");
        eq("tap error OFF: sub", tErrOff.sub + ":" + tErrOff.subRed, "Could not switch: tap again:true");
        KillSwitch.Texts tErrEmpty = KillSwitch.texts(mOn, 0L, now, "");
        eq("empty tap error ignored", tErrEmpty.sub, "Alerts + AI work running");

        // 10. failed-tap freshness window (15 s)
        eq("tapErrFresh: 1 s old", KillSwitch.tapErrFresh(now - 1000L, now), true);
        eq("tapErrFresh: 15 s old", KillSwitch.tapErrFresh(now - 15000L, now), true);
        eq("tapErrFresh: 15.001 s old", KillSwitch.tapErrFresh(now - 15001L, now), false);
        eq("tapErrFresh: never", KillSwitch.tapErrFresh(0L, now), false);
        eq("tapErrFresh: future stamp", KillSwitch.tapErrFresh(now + 1000L, now), false);

        // 11. two-tap OFF rule
        eq("tapOff: no prompt -> arm", KillSwitch.tapOff(now, 0L), "arm");
        eq("tapOff: inside 5 s -> fire", KillSwitch.tapOff(now, now + 5000L), "fire");
        eq("tapOff: 1 ms left -> fire", KillSwitch.tapOff(now, now + 1L), "fire");
        eq("tapOff: deadline reached -> arm", KillSwitch.tapOff(now, now), "arm");
        eq("tapOff: expired prompt -> arm", KillSwitch.tapOff(now, now - 50L), "arm");
        eq("tapOff: too far future -> arm", KillSwitch.tapOff(now, now + 5001L), "arm");
        // arm -> fire -> (prompt cleared) -> arm
        long deadline = now + KillSwitch.ARM_MS;
        eq("tapOff flow: first tap arms", KillSwitch.tapOff(now, 0L), "arm");
        eq("tapOff flow: second tap fires", KillSwitch.tapOff(now + 1200L, deadline), "fire");
        eq("tapOff flow: third tap arms again", KillSwitch.tapOff(now + 1500L, 0L), "arm");
        eq("tapOff flow: late second tap arms again", KillSwitch.tapOff(now + 5001L, deadline), "arm");

        // 12. Eastern Time text (EST in winter, EDT in summer)
        eq("etHm: 2026-12-26 14:41 UTC = 09:41 EST", KillSwitch.etHm(1798296060L), "09:41");
        eq("etHm: 2026-07-01 14:30 UTC = 10:30 EDT", KillSwitch.etHm(1782916200L), "10:30");
        eq("etHm: 0 -> placeholder", KillSwitch.etHm(0L), "--:--");
        eq("etHm: negative -> placeholder", KillSwitch.etHm(-5L), "--:--");

        // 13. scale and scaled text size
        feq("scale base 250x132", KillSwitch.scale(250, 132), 1.0f);
        feq("scale small 200x110 -> 0.8", KillSwitch.scale(200, 110), 0.8f);
        feq("scale 150x80 -> clamped 0.78", KillSwitch.scale(150, 80), 0.78f);
        feq("scale big 500x264 -> clamped 1.6", KillSwitch.scale(500, 264), 1.6f);
        feq("scale zero size -> base 1.0", KillSwitch.scale(0, 0), 1.0f);
        feq("scale wide short uses height", KillSwitch.scale(500, 132), 1.0f);
        feq("sp base at 1.0", KillSwitch.sp(11.6f, 1.0f), 11.6f);
        feq("sp clamps low sc", KillSwitch.sp(10f, 0.5f), 7.8f);
        feq("sp clamps high sc", KillSwitch.sp(10f, 3f), 16f);

        // 14. constants of the layout
        eq("ARM_MS is 5 s", KillSwitch.ARM_MS, 5000L);
        eq("card colors", Integer.toHexString(KillSwitch.C_GREEN) + ":" + Integer.toHexString(KillSwitch.C_RED) + ":" + Integer.toHexString(KillSwitch.C_GREY), "ff34d399:fff43f5e:ffa79fc8");
        eq("green text color", KillSwitch.C_GREEN_TXT, 0xFF34D399);

        // 15. mini card (2x2 square and other small sizes, v3.46)
        eq("mini 2x2", KillSwitch.isMini(110, 110), true);
        eq("mini 3x2", KillSwitch.isMini(180, 110), true);
        eq("mini 2x3", KillSwitch.isMini(110, 180), true);
        eq("mini wide short", KillSwitch.isMini(250, 100), true);
        eq("full 250x132", KillSwitch.isMini(250, 132), false);
        eq("full 200x110", KillSwitch.isMini(200, 110), false);
        eq("zero size uses base (not mini)", KillSwitch.isMini(0, 0), false);
        feq("mini scale 2x2 = 1.0", KillSwitch.miniScale(110, 110), 1.0f);
        feq("mini scale 3x3 clamps 1.4", KillSwitch.miniScale(180, 180), 1.4f);
        feq("mini scale 1x1 clamps 0.75", KillSwitch.miniScale(57, 57), 0.75f);
        feq("mini scale zero uses 2x2 = 1.0", KillSwitch.miniScale(0, 0), 1.0f);

        System.out.println((fails == 0 ? "OK " : "FAILED ") + (checks - fails) + " passed, " + fails + " failed, " + checks + " checks");
        if (fails != 0) System.exit(1);
    }
}
