package com.btmmhack.adrwidget;

import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;

/**
 * Desktop JVM check of the MM Playbook widget model (MmPlaybook.java):
 * formatting, subtitle / footer text, compact payload round trip, both-symbol
 * validation, schematic ranges and path points, chart projection helpers and
 * card size helpers. Optional first argument: a JSON file with the generated
 * MM_PLAYBOOK payload (alerts/mm_playbook_data.mjs) to check the live shape.
 * Run: javac -cp android.jar:json.jar ... ; java -cp out:json.jar MmPlaybookJvmTest [payload.json]
 */
public class MmPlaybookJvmTest {
    static int checks = 0, fails = 0;
    static void eq(String name, Object got, Object want) {
        checks++;
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }
    static void ok(String name, boolean cond) {
        checks++;
        if (!cond) {
            fails++;
            System.out.println("FAIL " + name);
        }
    }
    static boolean near(double a, double b) {
        return Math.abs(a - b) < 0.0001;
    }

    static final String SAMPLE = "{"
            + "\"v\":1,\"ok\":true,\"generatedAt\":1798502400,\"generatedAtIso\":\"2026-12-29T00:00:00.000Z\","
            + "\"timeframe\":\"15m\",\"barSec\":900,"
            + "\"source\":\"MM Cycle Guide - next session playbook\",\"order\":[\"BTCUSD\",\"NSDQ\"],"
            + "\"symbols\":{"
            + "\"BTCUSD\":{\"e8\":\"BTCUSD\",\"name\":\"Bitcoin\",\"decimals\":1,\"next\":{"
            + "\"date\":\"2026-12-29\",\"label\":\"Tue 29 Dec\",\"lastClose\":48673.1,\"adr\":2377.9,\"boxR\":1067.1,"
            + "\"boxH\":49208.2,\"boxL\":48138.1,\"boxM\":48673.1,\"adrUp\":51051.0,\"adrDn\":46295.2,"
            + "\"pdh\":49387.9,\"pdl\":47620.6,"
            + "\"bear\":{\"raid\":49529.2,\"stop\":49636.2,\"shift\":48138.1,\"rto\":48138.1,\"t1\":47068.0,\"t2\":46295.2,\"t2Src\":\"adr\"},"
            + "\"bull\":{\"raid\":47817.1,\"stop\":47710.1,\"shift\":49208.2,\"rto\":49208.2,\"t1\":50278.3,\"t2\":51051.0,\"t2Src\":\"adr\"}}},"
            + "\"NSDQ\":{\"e8\":\"NSDQ\",\"name\":\"Nasdaq 100\",\"decimals\":1,\"next\":{"
            + "\"date\":\"2026-12-29\",\"label\":\"Tue 29 Dec\",\"lastClose\":27936.0,\"adr\":729.3,\"boxR\":328.2,"
            + "\"boxH\":28100.1,\"boxL\":27771.9,\"boxM\":27936.0,\"adrUp\":28665.2,\"adrDn\":27206.7,"
            + "\"pdh\":27951.3,\"pdl\":27596.1,"
            + "\"bear\":{\"raid\":28198.6,\"stop\":28231.4,\"shift\":27771.9,\"rto\":27771.9,\"t1\":27443.7,\"t2\":27206.7,\"t2Src\":\"adr\"},"
            + "\"bull\":{\"raid\":27673.4,\"stop\":27640.6,\"shift\":28100.1,\"rto\":28100.1,\"t1\":28428.3,\"t2\":28665.2,\"t2Src\":\"adr\"}}}}"
            + "}";

    public static void main(String[] a) throws Exception {
        // Formatting.
        eq("fmt 48673.1", MmPlaybook.fmtPx(48673.1, 1), "48,673.1");
        eq("fmt 51051.0", MmPlaybook.fmtPx(51051.0, 1), "51,051.0");
        eq("fmt 0 decimals", MmPlaybook.fmtPx(1234.6, 0), "1,235");
        eq("fmt EURUSD 5 dec", MmPlaybook.fmtPx(1.06703, 5), "1.06703");
        eq("fmt USDJPY 3 dec", MmPlaybook.fmtPx(162.584, 3), "162.584");
        eq("fmt DAX 2 dec", MmPlaybook.fmtPx(26471.88, 2), "26,471.88");
        eq("fmt DOGE 6 dec", MmPlaybook.fmtPx(0.04747, 6), "0.047470");
        eq("fmt clamp 9 dec", MmPlaybook.fmtPx(0.1234567, 9), "0.123457");
        eq("fmt clamp -1 dec", MmPlaybook.fmtPx(12.6, -1), "13");
        eq("fmt NaN", MmPlaybook.fmtPx(Double.NaN, 1), "\u2014");
        eq("fmt infinity", MmPlaybook.fmtPx(Double.POSITIVE_INFINITY, 1), "\u2014");
        eq("generated label", MmPlaybook.generatedLabel(1798502400L), "29 Dec 00:00 UTC");
        eq("generated label empty", MmPlaybook.generatedLabel(0L), "\u2014");
        ok("footer 15m + time + tap", MmPlaybook.footer(1798502400L).contains("15m guide") && MmPlaybook.footer(1798502400L).contains("29 Dec 00:00 UTC") && MmPlaybook.footer(1798502400L).contains("tap = full guide"));

        // Parse the sample payload.
        MmPlaybook.Model m = MmPlaybook.fromPayload(SAMPLE, 1000L, 1000L, null, 2000L);
        eq("sample ok", m.ok, true);
        eq("sample state", m.state, "READY");
        eq("sample generatedAt", m.generatedAt, 1798502400L);
        eq("sample timeframe", m.timeframe, "15m");
        ok("sample has both symbols", MmPlaybook.hasBoth(m));
        eq("sample symbol count", m.symbols.size(), 2);
        MmPlaybook.Symbol btc = m.symbol("BTCUSD");
        MmPlaybook.Symbol nsq = m.symbol("NSDQ");
        eq("BTC name", btc.name, "Bitcoin");
        eq("NSDQ name", nsq.name, "Nasdaq 100");
        eq("BTC decimals", btc.decimals, 1);
        ok("BTC next valid", btc.next.valid());
        ok("NSDQ next valid", nsq.next.valid());
        eq("BTC boxH", btc.next.boxH, 49208.2);
        eq("BTC boxL", btc.next.boxL, 48138.1);
        eq("BTC boxM", btc.next.boxM, 48673.1);
        eq("BTC bear t1", btc.next.bear.t1, 47068.0);
        eq("BTC bear t2", btc.next.bear.t2, 46295.2);
        eq("BTC bull t1", btc.next.bull.t1, 50278.3);
        eq("BTC bull t2", btc.next.bull.t2, 51051.0);
        eq("BTC bear t2Src", btc.next.bear.t2Src, "adr");
        eq("NSDQ boxH", nsq.next.boxH, 28100.1);
        eq("NSDQ bear t1", nsq.next.bear.t1, 27443.7);
        eq("NSDQ bull t2", nsq.next.bull.t2, 28665.2);
        eq("BTC subtitle", MmPlaybook.subtitle(btc),
                "Schematic projection for Tue 29 Dec (2026-12-29) \u00b7 based on last close 48,673.1 and ADR(14) 2,377.9");
        eq("NSDQ subtitle", MmPlaybook.subtitle(nsq),
                "Schematic projection for Tue 29 Dec (2026-12-29) \u00b7 based on last close 27,936.0 and ADR(14) 729.3");

        // Range includes every rail / target plus 7 % padding on both sides.
        double[] r = MmPlaybook.range(btc);
        double rawLo = 46295.2, rawHi = 51051.0;
        double pad = (rawHi - rawLo) * 0.07;
        ok("BTC range lo padded", near(r[0], rawLo - pad));
        ok("BTC range hi padded", near(r[1], rawHi + pad));
        double[] rn = MmPlaybook.range(nsq);
        ok("NSDQ range contains ADR rails", rn[0] < 27206.7 && rn[1] > 28665.2);

        // Scenario path points: 6 points from the box mid at 07:00 to T2 at 15:30.
        List<double[]> bear = MmPlaybook.bearPoints(btc.next);
        List<double[]> bull = MmPlaybook.bullPoints(btc.next);
        eq("bear points", bear.size(), 6);
        eq("bull points", bull.size(), 6);
        eq("bear start time 07:00", bear.get(0)[0], 7 * 3600.0);
        eq("bear start price boxM", bear.get(0)[1], 48673.1);
        eq("bear raid time 08:00", bear.get(1)[0], 8 * 3600.0);
        eq("bear raid price", bear.get(1)[1], 49529.2);
        eq("bear shift time 09:30", bear.get(2)[0], 9.5 * 3600.0);
        eq("bear shift price boxL", bear.get(2)[1], 48138.1);
        eq("bear rto time 10:30", bear.get(3)[0], 10.5 * 3600.0);
        eq("bear T1 time 14:00", bear.get(4)[0], 14 * 3600.0);
        eq("bear T2 time 15:30", bear.get(5)[0], 15.5 * 3600.0);
        eq("bear T2 price", bear.get(5)[1], 46295.2);
        eq("bull raid price", bull.get(1)[1], 47817.1);
        eq("bull T1 price", bull.get(4)[1], 50278.3);
        eq("bull T2 price", bull.get(5)[1], 51051.0);

        // Chart projection: 0..16 h maps across plot width, clamped outside; price axis hi on top.
        ok("chartX left", near(MmPlaybook.chartX(0, 10, 210), 10));
        ok("chartX 7h", near(MmPlaybook.chartX(MmPlaybook.T7, 10, 210), 10 + 7.0 / 16.0 * 200));
        ok("chartX clamp left", near(MmPlaybook.chartX(-500, 10, 210), 10));
        ok("chartX clamp right", near(MmPlaybook.chartX(99 * 3600.0, 10, 210), 210));
        ok("chartY hi top", near(MmPlaybook.chartY(r[1], r[0], r[1], 20, 220), 20));
        ok("chartY lo bottom", near(MmPlaybook.chartY(r[0], r[0], r[1], 20, 220), 220));
        eq("chartY flat range", MmPlaybook.chartY(5, 5, 5, 20, 220), 220.0);

        // Compact payload drops extra fields and round trips through fromPayload.
        JSONObject compact = MmPlaybook.compact(new JSONObject(SAMPLE));
        ok("compact has no notes/order/source", !compact.has("notes") && !compact.has("order") && !compact.has("source"));
        eq("compact keeps v", compact.optInt("v", 0), 1);
        eq("compact keeps timeframe", compact.optString("timeframe", ""), "15m");
        eq("compact keeps barSec", compact.optInt("barSec", 0), 900);
        ok("compact keeps symbols", compact.has("symbols"));
        MmPlaybook.Model m2 = MmPlaybook.fromPayload(compact.toString(), 1000L, 1000L, null, 2000L);
        ok("roundtrip ok", m2.ok && MmPlaybook.hasBoth(m2));
        eq("roundtrip boxH", m2.symbol("NSDQ").next.boxH, 28100.1);
        eq("roundtrip bear t2", m2.symbol("NSDQ").next.bear.t2, 27206.7);

        // FX and crypto symbols: 5 and 6 decimals survive parse, format and subtitle.
        JSONObject fxObj = new JSONObject(SAMPLE);
        JSONObject fxSyms = fxObj.getJSONObject("symbols");
        JSONObject eu = new JSONObject(fxSyms.getJSONObject("NSDQ").toString());
        eu.put("e8", "EURUSD");
        eu.put("name", "Euro vs US Dollar");
        eu.put("decimals", 5);
        eu.getJSONObject("next").put("lastClose", 1.06724);
        eu.getJSONObject("next").put("adr", 0.00676);
        fxSyms.remove("BTCUSD");
        fxSyms.remove("NSDQ");
        fxSyms.put("EURUSD", eu);
        MmPlaybook.Model em = MmPlaybook.fromPayload(fxObj.toString(), 1000L, 1000L, null, 2000L);
        eq("FX-only payload ok", em.ok, true);
        eq("FX-only state", em.state, "READY");
        eq("FX decimals parsed", em.symbol("EURUSD").decimals, 5);
        ok("FX subtitle 5 decimals", MmPlaybook.subtitle(em.symbol("EURUSD")).contains("last close 1.06724 and ADR(14) 0.00676"));
        ok("FX payload has no BTC/NSDQ", !MmPlaybook.hasBoth(em));
        JSONObject dgObj = new JSONObject(fxObj.toString());
        JSONObject dgSyms = dgObj.getJSONObject("symbols");
        JSONObject dg = new JSONObject(dgSyms.getJSONObject("EURUSD").toString());
        dg.put("e8", "DOGEUSD");
        dg.put("name", "Dogecoin vs USD");
        dg.put("decimals", 9);
        dg.getJSONObject("next").put("lastClose", 0.04747);
        dg.getJSONObject("next").put("adr", 0.002851);
        dgSyms.remove("EURUSD");
        dgSyms.put("DOGEUSD", dg);
        MmPlaybook.Model dm = MmPlaybook.fromPayload(dgObj.toString(), 1000L, 1000L, null, 2000L);
        eq("crypto payload ok", dm.ok, true);
        eq("crypto decimals clamped to 6", dm.symbol("DOGEUSD").decimals, 6);
        ok("crypto subtitle 6 decimals", MmPlaybook.subtitle(dm.symbol("DOGEUSD")).contains("last close 0.047470 and ADR(14) 0.002851"));
        eq("crypto boxH formatted 6 dec", MmPlaybook.fmtPx(dm.symbol("DOGEUSD").next.boxH, dm.symbol("DOGEUSD").decimals), "28,100.100000");

        // Empty, bad JSON and missing symbols.
        MmPlaybook.Model empty = MmPlaybook.fromPayload(null, 0L, 0L, null, 1000L);
        eq("empty state", empty.state, "NO DATA");
        eq("empty ok", empty.ok, false);
        ok("empty message", empty.message.contains("No playbook data yet"));
        MmPlaybook.Model emptyErr = MmPlaybook.fromPayload("", 0L, 1000L, "connect refused", 2000L);
        ok("empty with error shows error", emptyErr.message.contains("connect refused"));
        MmPlaybook.Model bad = MmPlaybook.fromPayload("{oops", 0L, 1000L, null, 2000L);
        eq("bad JSON state", bad.state, "ERROR");
        eq("bad JSON ok", bad.ok, false);
        MmPlaybook.Model noSyms = MmPlaybook.fromPayload("{\"generatedAt\":1,\"timeframe\":\"15m\"}", 0L, 1000L, null, 2000L);
        eq("no symbols state", noSyms.state, "NO DATA");
        eq("no symbols ok", noSyms.ok, false);
        MmPlaybook.Model badPath = MmPlaybook.fromPayload(SAMPLE.replace("\"t1\":47068.0", "\"t1\":null"), 0L, 1000L, null, 2000L);
        eq("invalid BTC path makes model not ok", badPath.ok, false);
        eq("subtitle of missing symbol", MmPlaybook.subtitle(null), "Schematic projection: no data yet");

        // Widget sizing rules: full card 4x4 = 1.0, mini under 162 x 174 dp.
        eq("scale 270x290", MmPlaybook.scaleFor(270, 290), 1.0f);
        eq("scale clamp low", MmPlaybook.scaleFor(100, 100), 0.6f);
        eq("scale clamp high", MmPlaybook.scaleFor(1000, 1000), 2.4f);
        eq("isMini 60x60", MmPlaybook.isMini(60, 60), true);
        eq("isMini 150x170", MmPlaybook.isMini(150, 170), true);
        eq("isMini 162x174 full", MmPlaybook.isMini(162, 174), false);
        eq("isMini 270x290 full", MmPlaybook.isMini(270, 290), false);
        eq("miniScale 60x66", MmPlaybook.miniScaleFor(60, 66), 1.0f);
        eq("miniScale clamp low", MmPlaybook.miniScaleFor(30, 30), 0.8f);
        eq("miniScale clamp high", MmPlaybook.miniScaleFor(400, 400), 1.9f);

        // Optional check against the generated server payload file.
        if (a != null && a.length > 0) {
            String real = new String(Files.readAllBytes(Paths.get(a[0])), StandardCharsets.UTF_8);
            MmPlaybook.Model rm = MmPlaybook.fromPayload(real, 1000L, 1000L, null, 2000L);
            eq("live payload ok", rm.ok, true);
            ok("live payload has both symbols", MmPlaybook.hasBoth(rm));
            eq("live timeframe", rm.timeframe, "15m");
            ok("live BTC subtitle", MmPlaybook.subtitle(rm.symbol("BTCUSD")).startsWith("Schematic projection for "));
            JSONObject ro = new JSONObject(real);
            ok("live payload came from generator", ro.optString("timeframe", "").equals("15m") && ro.optJSONObject("symbols") != null);
            ok("live payload has full catalog", rm.symbols.size() >= 70);
            eq("live order matches symbols", ro.optJSONArray("order").length(), ro.optJSONObject("symbols").length());
            ok("live EURUSD parses with 5 decimals", rm.symbol("EURUSD") != null && rm.symbol("EURUSD").decimals == 5 && rm.symbol("EURUSD").next.valid());
            ok("live USDJPY parses with 3 decimals", rm.symbol("USDJPY") != null && rm.symbol("USDJPY").decimals == 3 && rm.symbol("USDJPY").next.valid());
            ok("live XAUUSD parses with 2 decimals", rm.symbol("XAUUSD") != null && rm.symbol("XAUUSD").decimals == 2 && rm.symbol("XAUUSD").next.valid());
            ok("live DOGEUSD parses with 6 decimals", rm.symbol("DOGEUSD") != null && rm.symbol("DOGEUSD").decimals == 6 && rm.symbol("DOGEUSD").next.valid());
            ok("live compact keeps all symbols", MmPlaybook.compact(ro).getJSONObject("symbols").length() == rm.symbols.size());
        }

        System.out.println(fails == 0 ? ("ALL MM PLAYBOOK JVM CHECKS PASSED (" + checks + " checks)") : ("FAILED: " + fails + " of " + checks));
        if (fails > 0) System.exit(1);
    }
}
