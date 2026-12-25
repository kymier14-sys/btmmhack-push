package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Desktop JVM check of the Pattern Agent model (PatternData.java): reply
 * parse, guards, JSON round trip, probability label / bar segments, pips
 * text, button text, error strip text, note line and pickCandles.
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d out test/PatternJvmTest.java
 *   java -cp out:build/classes:json.jar:android.jar com.btmmhack.adrwidget.PatternJvmTest
 */
public class PatternJvmTest {
    static int fails = 0;

    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static JSONObject reply(String bias, Double prob) throws Exception {
        JSONObject o = new JSONObject();
        o.put("ok", true);
        o.put("v", 1);
        o.put("e8", "GBPUSD");
        o.put("name", "GBPUSD");
        o.put("tf", "H1");
        o.put("prec", 5);
        o.put("pip", 0.0001);
        o.put("live", 1.27675);
        o.put("at", 1798113600L);
        o.put("et", "12:00");
        o.put("ms", 1200);
        o.put("model", "gemini-3.5-flash-lite");
        o.put("bias", bias);
        // The live server sends an empty setup name for NONE.
        o.put("setup", "LONG".equals(bias) || "SHORT".equals(bias) ? "W \u00b7 second leg" : "");
        o.put("prob", prob != null ? prob : JSONObject.NULL);
        o.put("probAi", prob != null ? 72 : JSONObject.NULL);
        o.put("record", prob != null ? "6/9" : "");
        o.put("tp", "LONG".equals(bias) ? 1.28130 : 1.27250);
        o.put("sl", "LONG".equals(bias) ? 1.27420 : 1.27950);
        o.put("from", 1.27296);
        o.put("tpPips", 45.5);
        o.put("slPips", -25.5);
        o.put("note", "LONG".equals(bias) || "SHORT".equals(bias)
                ? "W \u00b7 second leg off 1.27296 \u00b7 TP 1.28130 (+45.5) \u00b7 SL 1.27420 (\u221225.5) \u00b7 12:00 ET"
                : "no clean setup \u00b7 12:00 ET");
        JSONArray cs = new JSONArray();
        for (int i = 0; i < 72; i++) {
            double p = 1.2700 + i * 0.0001;
            cs.put(new JSONArray().put(1798113600L - (71 - i) * 3600L).put(p).put(p + 0.0008).put(p - 0.0008).put(p + 0.0003));
        }
        o.put("candles", cs);
        JSONArray fs = new JSONArray();
        if (prob != null) {
            for (int k = 0; k < 5; k++) {
                double c = 1.27675 + (k + 1) * 0.0009;
                fs.put(new JSONArray().put(c - 0.0004).put(c + 0.0006).put(c - 0.0006).put(c));
            }
        }
        o.put("forecast", fs);
        return o;
    }

    public static void main(String[] a) throws Exception {
        // --- parse a LONG reply
        PatternData.Result r = PatternData.fromJson(reply("LONG", 69.0).toString(), "GBPUSD");
        eq("long parsed", r != null, true);
        eq("long bias", r.bias, "LONG");
        eq("long isSignal", r.isSignal(), true);
        eq("long directional", r.directional(), true);
        eq("long hasForecast", r.hasForecast(), true);
        eq("long prob", r.prob.intValue(), 69);
        eq("long probAi", r.probAi.intValue(), 72);
        eq("long tp", r.tp, 1.28130);
        eq("long sl", r.sl, 1.27420);
        eq("long from", r.from, 1.27296);
        eq("long tpPips", r.tpPips, 45.5);
        eq("long record", r.record, "6/9");
        eq("long prec", r.prec, 5);
        eq("long candles", r.candles.size(), 72);
        eq("long forecast", r.forecast.size(), 5);
        eq("long forecast t is 0", r.forecast.get(0).t, 0L);
        eq("long first candle t", r.candles.get(0).t, 1798113600L - 71 * 3600L);
        eq("long setup", r.setup, "W \u00b7 second leg");

        // --- parse a SHORT reply
        PatternData.Result sh = PatternData.fromJson(reply("SHORT", 64.0).toString(), "GBPUSD");
        eq("short parsed signal", sh != null && sh.isSignal() && "SHORT".equals(sh.bias), true);

        // --- NONE reply: no signal, no forecast, prob null
        PatternData.Result nn = PatternData.fromJson(reply("NONE", null).toString(), "GBPUSD");
        eq("none parsed", nn != null, true);
        eq("none bias", nn.bias, "NONE");
        eq("none not signal", nn.isSignal(), false);
        eq("none no forecast", nn.hasForecast(), false);
        eq("none prob null", nn.prob, null);
        eq("none setup line", PatternData.setupLine(nn), "no clean setup");

        // --- local backup reply (Qwen3.5-0.8B, when Gemini quota is out): same shape, model tag, ~200 s
        JSONObject loc = reply("NONE", null);
        loc.put("model", "local:qwen3.5-0.8b");
        loc.put("ms", 200739);
        loc.put("tf", "M15");
        PatternData.Result lr = PatternData.fromJson(loc.toString(), "GBPUSD", "M15");
        eq("local backup NONE reply parsed", lr != null && "NONE".equals(lr.bias) && !lr.isSignal() && "M15".equals(lr.tf), true);

        // --- guards
        eq("reject other pair", PatternData.fromJson(reply("LONG", 69.0).toString(), "EURUSD"), null);
        JSONObject bad = reply("LONG", 69.0);
        bad.put("ok", false);
        eq("reject ok false", PatternData.fromJson(bad.toString(), "GBPUSD"), null);
        JSONObject noTp = reply("LONG", 69.0);
        noTp.put("tp", 0);
        eq("reject LONG without tp", PatternData.fromJson(noTp.toString(), "GBPUSD"), null);
        JSONObject wrongSide = reply("LONG", 69.0);
        wrongSide.put("tp", 1.2700);
        wrongSide.put("sl", 1.2800);
        eq("reject LONG with tp below sl", PatternData.fromJson(wrongSide.toString(), "GBPUSD"), null);
        JSONObject noProb = reply("SHORT", 69.0);
        noProb.put("prob", JSONObject.NULL);
        eq("reject SHORT without prob", PatternData.fromJson(noProb.toString(), "GBPUSD"), null);
        eq("reject null body", PatternData.fromJson(null, "GBPUSD"), null);
        eq("reject junk", PatternData.fromJson("not json", "GBPUSD"), null);
        // short 4-candle forecast: still a signal, but no ghost candles drawn
        JSONObject shortFc = reply("LONG", 69.0);
        JSONArray fc4 = shortFc.getJSONArray("forecast");
        JSONArray cut = new JSONArray();
        for (int i = 0; i < 4; i++) cut.put(fc4.get(i));
        shortFc.put("forecast", cut);
        PatternData.Result r4 = PatternData.fromJson(shortFc.toString(), "GBPUSD");
        eq("4 forecast candles: signal but hasForecast false", r4 != null && r4.isSignal() && !r4.hasForecast(), true);

        // --- JSON round trip
        String saved = PatternData.toJson(r);
        PatternData.Result back = PatternData.fromJson(saved, null);
        eq("round trip bias/prob/tp/sl", back != null ? back.bias + ":" + back.prob + ":" + back.tp + ":" + back.sl : null,
                "LONG:69:" + 1.28130 + ":" + 1.27420);
        eq("round trip candles + forecast", back != null ? back.candles.size() + "/" + back.forecast.size() : null, "72/5");
        eq("round trip forecast values", back != null ? back.forecast.get(4).c == r.forecast.get(4).c && back.forecast.get(4).h == r.forecast.get(4).h : false, true);
        eq("round trip note + record + setup", back != null ? back.note.equals(r.note) && back.record.equals(r.record) && back.setup.equals(r.setup) : false, true);
        eq("round trip at/ms", back != null ? back.at == r.at && back.ms == r.ms : false, true);
        String ns = PatternData.toJson(nn);
        PatternData.Result nb = PatternData.fromJson(ns, null);
        eq("round trip NONE", nb != null && "NONE".equals(nb.bias) && nb.prob == null && !nb.isSignal(), true);
        eq("toJson(null)", PatternData.toJson(null), null);

        // --- texts
        eq("prob label no record", PatternData.probLabel(""), "probability");
        eq("prob label with record", PatternData.probLabel("6/9"), "probability \u00b7 record 6/9");
        eq("prob label null", PatternData.probLabel(null), "probability");
        eq("segments 72", PatternData.probSegments(72), 7);
        eq("segments 64", PatternData.probSegments(64), 6);
        eq("segments 69", PatternData.probSegments(69), 7);
        eq("segments 95", PatternData.probSegments(95), 10);
        eq("segments 50", PatternData.probSegments(50), 5);
        eq("segments 0", PatternData.probSegments(0), 0);
        eq("segments 150 clamps", PatternData.probSegments(150), 10);
        eq("pips +45.5", PatternData.pipsSigned(45.5), "+45.5");
        eq("pips -25.5 (minus sign)", PatternData.pipsSigned(-25.5), "\u221225.5");
        eq("pips +45.0 keeps one decimal", PatternData.pipsSigned(45.0), "+45.0");
        eq("pips near zero", PatternData.pipsSigned(-0.02), "+0.0");
        eq("button ready", PatternData.buttonText(null, false), "\u2726 ANALYZE CHART");
        eq("button busy", PatternData.buttonText(null, true), "\u2726 ANALYZING\u2026");
        eq("button again", PatternData.buttonText(r, false), "\u2726 ANALYZE AGAIN");
        eq("hint always the disclaimer", PatternData.HINT, "not financial advice");
        eq("px 5", PatternData.px(1.27675, 5), "1.27675");
        eq("px 3", PatternData.px(206.7412, 3), "206.741");
        eq("setup line signal", PatternData.setupLine(r), "W \u00b7 second leg");
        eq("setup line null", PatternData.setupLine(null), "");

        // --- error strip text
        eq("err busy wait", PatternData.errorLine("busy: try again in 5 s"), "Agent busy \u00b7 try again in 5 s");
        eq("err busy running", PatternData.errorLine("busy: scan already running"), "Agent busy \u00b7 scan already running");
        eq("err busy hourly", PatternData.errorLine("busy: hourly scan limit reached"), "Agent busy \u00b7 hourly scan limit reached");
        eq("err no key", PatternData.errorLine("AI key is not set"), "Agent not ready \u00b7 AI key is not set");
        eq("err no chart", PatternData.errorLine("no H1 chart for GBPUSD yet"), "Agent not ready \u00b7 no chart yet");
        eq("err ai call", PatternData.errorLine("AI call failed: 429 Too Many Requests"), "Agent not ready \u00b7 AI call failed");
        eq("err checks", PatternData.errorLine("AI reply failed checks: forecast must have 5 candles"), "Agent not ready \u00b7 reply not usable");
        eq("err not json", PatternData.errorLine("AI reply was not JSON"), "Agent not ready \u00b7 reply not usable");
        eq("err forbidden", PatternData.errorLine("forbidden"), "Agent not ready \u00b7 not allowed");
        eq("err timeout", PatternData.errorLine("SocketTimeoutException: Read timed out"), "Agent not ready \u00b7 AI timeout");
        eq("err bad pair", PatternData.errorLine("bad pair"), "Agent not ready \u00b7 bad pair");
        eq("err empty", PatternData.errorLine("  "), "");
        eq("err long cut", PatternData.errorLine("x".repeat(80)).length() <= 56, true);
        String unk = PatternData.errorLine("weird server failure here");
        eq("err unknown prefixed", unk.startsWith("Agent not ready \u00b7 weird"), true);

        // --- note line
        eq("note busy", PatternData.noteLine(r, "footer", "1.27675", true, ""), "H1 \u00b7 last 72 candles \u00b7 live price 1.27675");
        eq("note err keeps old result note", PatternData.noteLine(r, "footer", "1.27675", false, "AI call failed"), r.note);
        eq("note err no result", PatternData.noteLine(null, "footer", "1.27675", false, "AI call failed"), "tap ANALYZE to try again");
        eq("note result", PatternData.noteLine(r, "footer", "1.27675", false, ""), r.note);
        eq("note ready uses footer", PatternData.noteLine(null, "Last week \u00b7 H 1.29", "1.27675", false, ""), "Last week \u00b7 H 1.29");
        eq("note busy wins over err", PatternData.noteLine(r, "footer", "1.27675", true, "AI call failed"), "H1 \u00b7 last 72 candles \u00b7 live price 1.27675");

        // --- pickCandles: result snapshot, live H1 while busy or ready, last 72 only
        List<ChartData.Candle> h1 = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < 90; i++) {
            ChartData.Candle c = new ChartData.Candle();
            c.t = 1000L + i * 3600L;
            c.o = c.h = c.l = c.c = 1.2 + i * 0.0001;
            h1.add(c);
        }
        List<ChartData.Candle> live = PatternChartDraw.pickCandles(null, h1, false);
        eq("pick ready: last 72 live candles", live.size(), 72);
        eq("pick ready: newest candle last", live.get(71).t, 1000L + 89 * 3600L);
        eq("pick ready: oldest of the 72", live.get(0).t, 1000L + 18 * 3600L);
        List<ChartData.Candle> whileBusy = PatternChartDraw.pickCandles(r, h1, true);
        eq("pick busy: live H1 not the old snapshot", whileBusy.size() == 72 && whileBusy.get(71).t == 1000L + 89 * 3600L, true);
        List<ChartData.Candle> snap = PatternChartDraw.pickCandles(r, h1, false);
        eq("pick result: scan snapshot candles", snap.size(), 72);
        eq("pick result: snapshot last t", snap.get(71).t, r.candles.get(71).t);
        eq("pick no data: empty", PatternChartDraw.pickCandles(null, new ArrayList<ChartData.Candle>(), false).size(), 0);
        eq("pick busy no h1 falls back to snapshot", PatternChartDraw.pickCandles(r, null, true).size(), 72);

        // --- signature changes with the scan and the flags
        eq("sig equal for same result", PatternData.sig(r).equals(PatternData.sig(PatternData.fromJson(reply("LONG", 69.0).toString(), "GBPUSD"))), true);
        eq("sig changes for another scan", PatternData.sig(r).equals(PatternData.sig(sh)), false);
        eq("sig null", PatternData.sig(null), "-");

        // --- v3.22: time frame on the card, bot signals, chip cycle
        eq("tf parsed H1", r.tf, "H1");
        JSONObject m15 = reply("LONG", 69.0);
        m15.put("tf", "M15");
        PatternData.Result rm = PatternData.fromJson(m15.toString(), "GBPUSD");
        eq("tf parsed M15", rm != null && "M15".equals(rm.tf), true);
        eq("tf guard rejects another time frame", PatternData.fromJson(m15.toString(), "GBPUSD", "H1"), null);
        eq("tf guard accepts the same time frame", PatternData.fromJson(m15.toString(), "GBPUSD", "M15") != null, true);
        JSONObject noTf = reply("LONG", 69.0);
        noTf.remove("tf");
        PatternData.Result rOld = PatternData.fromJson(noTf.toString(), "GBPUSD");
        eq("old result without tf counts as H1", rOld != null && "H1".equals(rOld.tf), true);
        eq("tf guard H1 accepts an old result without tf", PatternData.fromJson(noTf.toString(), "GBPUSD", "H1") != null, true);
        eq("next tf cycle M15 -> H1 -> H8 -> M15", PatternData.nextTf("M15") + "," + PatternData.nextTf("H1") + "," + PatternData.nextTf("H8"), "H1,H8,M15");
        eq("isTf", PatternData.isTf("M15") + "," + PatternData.isTf("H1") + "," + PatternData.isTf("H8") + "," + PatternData.isTf("M5") + "," + PatternData.isTf(null), "true,true,true,false,false");
        eq("chartTf map", PatternData.chartTf("M15") + "," + PatternData.chartTf("H1") + "," + PatternData.chartTf("H8"), ChartData.TF_M15 + "," + ChartData.TF_H1 + "," + ChartData.TF_H8);
        eq("toJson keeps tf M15", PatternData.fromJson(PatternData.toJson(rm), null).tf, "M15");
        JSONObject h8 = reply("SHORT", 64.0);
        h8.put("tf", "H8");
        eq("toJson keeps tf H8", PatternData.fromJson(PatternData.toJson(PatternData.fromJson(h8.toString(), null)), null).tf, "H8");
        // signals payload: last["E8|TF"]
        JSONObject sigDoc = new JSONObject();
        sigDoc.put("ok", true);
        JSONObject last = new JSONObject();
        last.put("GBPUSD|M15", new JSONObject(m15.toString()));
        last.put("GBPUSD|H1", reply("SHORT", 64.0));
        sigDoc.put("last", last);
        PatternData.Result fs = PatternData.fromSignals(sigDoc.toString(), "GBPUSD", "M15");
        eq("fromSignals M15", fs != null && "M15".equals(fs.tf) && "LONG".equals(fs.bias) && fs.prob.intValue() == 69 && fs.candles.size() == 72, true);
        eq("fromSignals other tf H8 missing -> null", PatternData.fromSignals(sigDoc.toString(), "GBPUSD", "H8"), null);
        eq("fromSignals other pair -> null", PatternData.fromSignals(sigDoc.toString(), "EURUSD", "M15"), null);
        eq("fromSignals bad json -> null", PatternData.fromSignals("not json", "GBPUSD", "M15"), null);
        eq("fromSignals null json -> null", PatternData.fromSignals(null, "GBPUSD", "M15"), null);
        // note line + error line + signature with the time frame
        eq("note busy M15", PatternData.noteLine(null, "footer", "1.27675", true, "", "M15"), "M15 \u00b7 last 72 candles \u00b7 live price 1.27675");
        eq("note busy H8", PatternData.noteLine(null, "footer", "1.27675", true, "", "H8"), "H8 \u00b7 last 72 candles \u00b7 live price 1.27675");
        eq("err no M15 chart", PatternData.errorLine("no M15 chart for GBPUSD yet"), "Agent not ready \u00b7 no chart yet");
        eq("err no H8 chart", PatternData.errorLine("no H8 chart for GBPUSD yet"), "Agent not ready \u00b7 no chart yet");
        eq("err bad time frame", PatternData.errorLine("bad time frame"), "Agent not ready \u00b7 bad time frame");
        eq("err tf must be", PatternData.errorLine("Bad request: tf must be M15, H1 or H8."), "Agent not ready \u00b7 bad time frame");
        eq("sig changes with the time frame", PatternData.sig(r).equals(PatternData.sig(rm)), false);

        // --- v3.25 helpers: stuck ANALYZING timeout, bot time frame off, next scan label
        eq("busy expired after 330 s", PatternData.busyExpired(1000L, 1331L), true);
        eq("busy not expired at 330 s", PatternData.busyExpired(1000L, 1330L), false);
        eq("busy not expired during a local backup scan (200 s)", PatternData.busyExpired(1000L, 1200L), false);
        eq("busy not expired at the app read timeout (300 s)", PatternData.busyExpired(1000L, 1300L), false);
        eq("busy not expired with no mark", PatternData.busyExpired(0L, 5000L), false);
        JSONObject sj = new JSONObject();
        JSONObject ss = new JSONObject();
        JSONObject stf = new JSONObject();
        stf.put("M15", true);
        stf.put("H1", false);
        stf.put("H8", true);
        ss.put("tfs", stf);
        sj.put("settings", ss);
        sj.put("nextRunAt", 1798129860L);
        sj.put("nextRunTf", "M15");
        String sjs = sj.toString();
        eq("bot tf on M15", PatternData.botTfOn(sjs, "M15"), true);
        eq("bot tf off H1", PatternData.botTfOn(sjs, "H1"), false);
        eq("bot tf missing key default on", PatternData.botTfOn("{}", "H8"), true);
        eq("bot tf bad json default on", PatternData.botTfOn("not json", "H1"), true);
        String nl = PatternData.nextScanLabel(sjs, 0L);
        eq("next scan label", nl.startsWith("next bot scan M15 ~") && nl.endsWith(" ET"), true);
        eq("next scan label no run", PatternData.nextScanLabel("{}", 0L), "");
        eq("next scan label null json", PatternData.nextScanLabel(null, 0L), "");

        if (fails == 0) System.out.println("PatternJvmTest: all checks passed");
        else {
            System.out.println("PatternJvmTest: " + fails + " check(s) FAILED");
            System.exit(1);
        }
    }
}
