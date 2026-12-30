package com.btmmhack.adrwidget;

import org.json.JSONObject;

import java.util.List;

/**
 * Desktop JVM check of the AI Desk TRADE panel pure helpers (TradePanel.java,
 * v3.52): client order id, lots and price validation, keypad input, pips / R:R,
 * spread, SL/TP direction, view JSON parse, confirm / result sheet text,
 * state chip, arm rules, late-reply guard, order JSON with accountName, chip
 * helpers. Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d outtest test/TradePanelJvmTest.java
 *   java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.TradePanelJvmTest
 */
public class TradePanelJvmTest {
    static int fails = 0;
    static int checks = 0;

    static void eq(String name, Object got, Object want) {
        checks++;
        String g = String.valueOf(got);
        String w = String.valueOf(want);
        if (got == null ? want != null : !g.equals(w)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static void ok(String name, boolean v) {
        eq(name, v, true);
    }

    static final long NOW_SEC = 1798230720L; // 2026-12-25 20:32 UTC = 15:32 EST

    static TradePanel.View goodView() {
        String json = "{"
                + "\"ok\":true,\"v\":1,\"now\":1798230720,\"simOnly\":true,\"enabled\":true,\"killOff\":false,"
                + "\"account\":{\"name\":\"SIM-MXVC10Y1F1FC\",\"kind\":\"SIM\",\"status\":\"ACTIVE\",\"balance\":199124.78,\"equity\":199124.78,\"currency\":\"\"},"
                + "\"limits\":{\"dailyRoomPct\":4.0,\"totalRoomPct\":5.56,\"maxDailyLossPct\":4,\"maxTotalLossPct\":6,\"breached\":false,\"positionsCount\":0,\"minLots\":0.01,\"maxLots\":5.0,\"minDailyRoomPct\":2.0},"
                + "\"watch\":["
                + "{\"e8\":\"BTCUSD\",\"name\":\"BTCUSD\",\"pip\":1,\"prec\":2,\"bid\":49946.82,\"ask\":49951.2,\"live\":true,\"marketOpen\":true,\"nextOpenLabel\":null},"
                + "{\"e8\":\"GBPUSD\",\"name\":\"GBPUSD\",\"pip\":0.0001,\"prec\":5,\"bid\":1.26702,\"ask\":1.26734,\"live\":true,\"marketOpen\":false,\"nextOpenLabel\":\"Opens Mon 00:05 EET\"},"
                + "{\"e8\":\"NSDQ\",\"name\":\"NSDQ\",\"pip\":1,\"prec\":2,\"bid\":null,\"ask\":null,\"live\":false,\"marketOpen\":null,\"nextOpenLabel\":null}"
                + "],"
                + "\"reason\":null,\"attempts\":[{\"clientOrderId\":\"btmm-m4z1ab-7f3c\",\"at\":1798230700,\"accountName\":\"SIM-MXVC10Y1F1FC\",\"symbol\":\"BTCUSD\",\"side\":\"BUY\",\"lots\":0.1,\"sl\":null,\"tp\":null,\"status\":\"filled\",\"orderId\":\"864b9223-aaaa\",\"fillPrice\":49951.2,\"e8Status\":\"FILLED\",\"msg\":\"\",\"updatedAt\":1798230701}]"
                + "}";
        return TradePanel.parseView(json);
    }

    /** Build 2 view: working orders (SL stop, LIMIT entry, ORDER without price), 1 position, 1 action. */
    static TradePanel.View fullView() {
        String json = "{"
                + "\"ok\":true,\"v\":1,\"now\":1798230720,\"simOnly\":true,\"enabled\":true,\"killOff\":false,"
                + "\"account\":{\"name\":\"SIM-MXVC10Y1F1FC\",\"kind\":\"SIM\",\"status\":\"ACTIVE\",\"balance\":199093.93,\"equity\":199093.93,\"currency\":\"\"},"
                + "\"limits\":{\"dailyRoomPct\":4.0,\"totalRoomPct\":5.56,\"maxDailyLossPct\":4,\"maxTotalLossPct\":6,\"breached\":false,\"positionsCount\":1,\"minLots\":0.01,\"maxLots\":5.0,\"minDailyRoomPct\":2.0},"
                + "\"watch\":["
                + "{\"e8\":\"BTCUSD\",\"name\":\"BTCUSD\",\"pip\":1,\"prec\":2,\"bid\":49946.82,\"ask\":49951.2,\"live\":true,\"marketOpen\":true,\"nextOpenLabel\":null},"
                + "{\"e8\":\"GBPUSD\",\"name\":\"GBPUSD\",\"pip\":0.0001,\"prec\":5,\"bid\":1.26702,\"ask\":1.26734,\"live\":true,\"marketOpen\":true,\"nextOpenLabel\":null}"
                + "],"
                + "\"attempts\":[],"
                + "\"working\":["
                + "{\"id\":\"295db8ad-1111-2222-3333-444455556666\",\"symbol\":\"BTCUSD\",\"side\":\"BUY\",\"orderType\":\"STOP\",\"amount\":0.2,\"price\":50400,\"status\":\"VALIDATED\",\"kind\":\"SL\",\"clientOrderId\":\"sl-2c8a3632-0d75-4c71-a952-797a3054561d-BTCUSD:c45a831b\",\"createdAt\":1798230600},"
                + "{\"id\":\"864b9223-2222-3333-4444-555566667777\",\"symbol\":\"BTCUSD\",\"side\":\"BUY\",\"orderType\":\"LIMIT\",\"amount\":0.1,\"price\":49500,\"status\":\"PENDING\",\"kind\":\"ENTRY\",\"clientOrderId\":\"btmm-m4z1ab-7f3c\",\"createdAt\":1798230700},"
                + "{\"id\":\"77777777-0000\",\"symbol\":\"GBPUSD\",\"side\":\"SELL\",\"orderType\":\"LIMIT\",\"amount\":0.05,\"price\":null,\"status\":\"VALIDATED\",\"kind\":\"ORDER\",\"clientOrderId\":\"x-1\",\"createdAt\":1798230500}"
                + "],"
                + "\"positions\":[{\"symbol\":\"BTCUSD\",\"side\":\"SELL\",\"lots\":0.2,\"entryPrice\":50128.71,\"markPrice\":48394.95,\"pnl\":346.75,\"margin\":501.29,\"leverage\":100}],"
                + "\"actions\":[{\"clientOrderId\":\"btmm-m4z1ab-7f3c\",\"at\":1798230700,\"accountName\":\"SIM-MXVC10Y1F1FC\",\"kind\":\"close\",\"orderId\":\"\",\"symbol\":\"BTCUSD\",\"side\":\"SELL\",\"lots\":0.2,\"orderType\":\"\",\"price\":null,\"status\":\"done\",\"msg\":\"Position closed.\",\"updatedAt\":1798230701}],"
                + "\"workingErr\":\"\",\"positionsErr\":\"\""
                + "}";
        return TradePanel.parseView(json);
    }

    static TradePanel.TradeAction parseActionCancel() {
        return TradePanel.parseReplyAction("{\"ok\":true,\"action\":{\"clientOrderId\":\"btmm-a-1234\",\"kind\":\"cancel\",\"status\":\"done\",\"orderId\":\"295db8ad-1111\",\"symbol\":\"BTCUSD\",\"side\":\"BUY\",\"lots\":0.2,\"orderType\":\"STOP\",\"price\":50400,\"msg\":\"Order cancelled.\"}}");
    }

    public static void main(String[] args) {
        // ---- client order id ----
        String cid = TradePanel.clientOrderId(1798390000000L, 0x7f3c);
        ok("clientOrderId format", cid.matches("^btmm-[a-z0-9]+-[0-9a-f]{4}$"));
        ok("clientOrderId rand hex suffix", cid.endsWith("-7f3c"));
        ok("clientOrderId matches server pattern", cid.matches("^btmm-[a-z0-9-]{8,40}$"));
        eq("clientOrderId negative rand masked", TradePanel.clientOrderId(1798390000000L, -1).endsWith("-ffff"), true);

        // ---- lots ----
        double[] goodLots = { 0.01, 0.1, 0.15, 1, 4.99, 5.0 };
        String[] goodLotsTxt = { "0.01", "0.1", "0.15", "1", "4.99", "5.00" };
        for (int i = 0; i < goodLotsTxt.length; i++) {
            ok("lots valid " + goodLotsTxt[i], !Double.isNaN(TradePanel.parseLots(goodLotsTxt[i])) && Math.abs(TradePanel.parseLots(goodLotsTxt[i]) - goodLots[i]) < 1e-9);
            eq("lotsError null " + goodLotsTxt[i], TradePanel.lotsError(goodLotsTxt[i]), null);
        }
        String[] badLotsTxt = { "0", "5.01", "0.015", "0.0150", "-1", "", "abc", null, "5.001", ".5" };
        for (int i = 0; i < badLotsTxt.length; i++) {
            ok("lots invalid " + badLotsTxt[i], Double.isNaN(TradePanel.parseLots(badLotsTxt[i])));
            eq("lotsError " + badLotsTxt[i], TradePanel.lotsError(badLotsTxt[i]), "Lots must be 0.01 to 5.00");
        }
        eq("fmtLots 0.1", TradePanel.fmtLots(0.1), "0.10");
        eq("fmtLots 5", TradePanel.fmtLots(5.0), "5.00");
        eq("prefLots keeps valid", TradePanel.prefLots("0.5"), "0.5");
        eq("prefLots fallback", TradePanel.prefLots("xx") + "|" + TradePanel.prefLots(null), "0.01|0.01");

        // ---- lots step clamp ----
        eq("stepLots up", TradePanel.stepLots("0.10", 1), "0.11");
        eq("stepLots down", TradePanel.stepLots("0.10", -1), "0.09");
        eq("stepLots clamp low", TradePanel.stepLots("0.01", -1), "0.01");
        eq("stepLots clamp high", TradePanel.stepLots("5.00", 1), "5.00");
        eq("stepLots 0.09 -> 0.10", TradePanel.stepLots("0.09", 1), "0.10");
        eq("stepLots 4.99 -> 5.00", TradePanel.stepLots("4.99", 1), "5.00");
        eq("stepLots invalid starts at 0.01", TradePanel.stepLots("zz", -1), "0.01");
        eq("stepLots 0.1 -> 0.11", TradePanel.stepLots("0.1", 1), "0.11");

        // ---- keypad input ----
        eq("keyTap dot on empty -> 0.", TradePanel.keyTap("", ".", 10), "0.");
        eq("keyTap digit after 0.", TradePanel.keyTap("0.", "5", 10), "0.5");
        eq("keyTap leading zero replaced", TradePanel.keyTap("0", "7", 10), "7");
        eq("keyTap only one dot", TradePanel.keyTap("0.5", ".", 10), "0.5");
        eq("keyTap lots max 4", TradePanel.keyTap("0.12", "3", 4), "0.12");
        eq("keyTap lots fits 4", TradePanel.keyTap("0.1", "2", 4), "0.12");
        eq("keyTap price max 10", TradePanel.keyTap("1234567890", "1", 10), "1234567890");
        eq("keyTap price", TradePanel.keyTap("49451.", "2", 10), "49451.2");
        eq("keyTap DEL", TradePanel.keyTap("49451.2", "DEL", 10), "49451.");
        eq("keyTap DEL empty", TradePanel.keyTap("", "DEL", 10), "");
        eq("keyTap letter ignored", TradePanel.keyTap("12", "x", 10), "12");
        eq("maxCharsFor", TradePanel.maxCharsFor("lots") + "|" + TradePanel.maxCharsFor("sl") + "|" + TradePanel.maxCharsFor("tp"), "4|10|10");

        // ---- prices, shortPrice, fmtPrice ----
        eq("parsePrice valid", TradePanel.parsePrice("49451.20"), 49451.2);
        ok("parsePrice rejects zero/empty/text", Double.isNaN(TradePanel.parsePrice("0")) && Double.isNaN(TradePanel.parsePrice("")) && Double.isNaN(TradePanel.parsePrice("abc")) && Double.isNaN(TradePanel.parsePrice("49000.")) && Double.isNaN(TradePanel.parsePrice(".5")) && Double.isNaN(TradePanel.parsePrice(null)));
        eq("shortPrice fits as typed", TradePanel.shortPrice("49451.20", 8), "49451.20");
        eq("shortPrice drops trailing zero", TradePanel.shortPrice("123456.70", 8), "123456.7");
        eq("shortPrice trims decimals", TradePanel.shortPrice("123456.789", 8), "123456.7");
        eq("shortPrice off empty", TradePanel.shortPrice("", 8), "");
        eq("fmtPrice usd", TradePanel.fmtPrice(49951.2, 2), "49,951.20");
        eq("fmtPrice gbp 5dp", TradePanel.fmtPrice(1.26702, 5), "1.26702");
        eq("fmtPrice integer", TradePanel.fmtPrice(25000, 2), "25,000.00");
        eq("fmtPct", TradePanel.fmtPct(4.0) + "|" + TradePanel.fmtPct(null), "4.00%|\u2014");

        // ---- spread ----
        eq("spreadPips btcusd", TradePanel.spreadPips(49946.82, 49951.2, 1.0), 4.4);
        eq("spreadPips gbpusd", TradePanel.spreadPips(1.26702, 1.26734, 0.0001), 3.2);
        eq("spreadPips missing quote null", TradePanel.spreadPips(null, 1.0, 1.0), null);
        eq("spreadPips zero pip null", TradePanel.spreadPips(1.0, 2.0, 0.0), null);
        eq("spreadText", TradePanel.spreadText(49946.82, 49951.2, 1.0) + "|" + TradePanel.spreadText(null, null, 1.0), "4.4|\u2014");

        // ---- SL / TP direction + fieldError ----
        Double bid = 49946.82, ask = 49951.2;
        eq("BUY stop below ask ok", TradePanel.stopError("BUY", "49000", bid, ask), null);
        eq("BUY stop at ask", TradePanel.stopError("BUY", "49951.2", bid, ask), "Stop must be below the ask");
        eq("BUY stop above ask", TradePanel.stopError("BUY", "50000", bid, ask), "Stop must be below the ask");
        eq("BUY stop text", TradePanel.stopError("BUY", "abc", bid, ask), "Stop must be a number");
        eq("SELL stop above bid ok", TradePanel.stopError("SELL", "50000", bid, ask), null);
        eq("SELL stop at bid", TradePanel.stopError("SELL", "49946.82", bid, ask), "Stop must be above the bid");
        eq("SELL stop below bid", TradePanel.stopError("SELL", "49000", bid, ask), "Stop must be above the bid");
        eq("BUY target above ask ok", TradePanel.targetError("BUY", "51000", bid, ask), null);
        eq("BUY target at ask", TradePanel.targetError("BUY", "49951.2", bid, ask), "Target must be above the ask");
        eq("BUY target below ask", TradePanel.targetError("BUY", "49000", bid, ask), "Target must be above the ask");
        eq("SELL target below bid ok", TradePanel.targetError("SELL", "49000", bid, ask), null);
        eq("SELL target at bid", TradePanel.targetError("SELL", "49946.82", bid, ask), "Target must be below the bid");
        eq("SELL target above bid", TradePanel.targetError("SELL", "51000", bid, ask), "Target must be below the bid");
        eq("target text", TradePanel.targetError("SELL", "x", bid, ask), "Target must be a number");
        eq("SL OFF ok", TradePanel.stopError("BUY", "", bid, ask), null);
        eq("TP OFF ok", TradePanel.targetError("BUY", "  ", bid, ask), null);
        eq("fieldError clean", TradePanel.fieldError("BUY", "0.1", "49000", "51000", bid, ask), null);
        eq("fieldError lots first", TradePanel.fieldError("BUY", "0", "49000", "51000", bid, ask), "Lots must be 0.01 to 5.00");
        eq("fieldError stop", TradePanel.fieldError("BUY", "0.1", "50000", "51000", bid, ask), "Stop must be below the ask");
        eq("fieldError target", TradePanel.fieldError("BUY", "0.1", "", "49000", bid, ask), "Target must be above the ask");
        eq("stopError no quote", TradePanel.stopError("BUY", "49000", null, null), "No live quote");

        // ---- pips, math line, R:R ----
        eq("pipsBetween", TradePanel.pipsBetween(49951.2, 49451.2, 1.0), 500.0);
        eq("fmtRatio int", TradePanel.fmtRatio(1000, 500), "2");
        eq("fmtRatio decimal", TradePanel.fmtRatio(300, 200), "1.5");
        eq("mathLine full", TradePanel.mathLine("BUY", "49451.2", "50951.2", bid, ask, 1.0), "Stop 500 pips \u00b7 Target 1000 pips \u00b7 R:R 1:2");
        eq("mathLine stop only", TradePanel.mathLine("BUY", "49451.2", "", bid, ask, 1.0), "Stop 500 pips");
        eq("mathLine target only", TradePanel.mathLine("BUY", "", "50951.2", bid, ask, 1.0), "Target 1000 pips");
        eq("mathLine none", TradePanel.mathLine("BUY", "", "", bid, ask, 1.0), "Stop OFF \u00b7 Target OFF");
        eq("mathLine SELL uses bid", TradePanel.mathLine("SELL", "50000", "49000", bid, ask, 1.0), "Stop 53 pips \u00b7 Target 947 pips \u00b7 R:R 1:17.8");
        eq("mathLine GBP pip", TradePanel.mathLine("BUY", "1.26234", "1.27734", 1.26702, 1.26734, 0.0001), "Stop 50 pips \u00b7 Target 100 pips \u00b7 R:R 1:2");
        eq("mathLine no quote", TradePanel.mathLine("BUY", "49000", "", null, null, 1.0), "");

        // ---- parseView ----
        TradePanel.View v = goodView();
        ok("parseView ok", v != null && v.ok);
        eq("parseView flags", v.enabled + "|" + v.killOff + "|" + v.simOnly + "|" + v.reason + "|" + v.now, "true|false|true||1798230720");
        eq("parseView account", v.account.name + "|" + v.account.kind + "|" + v.account.status + "|" + v.account.balance, "SIM-MXVC10Y1F1FC|SIM|ACTIVE|199124.78");
        eq("parseView limits", v.limits.dailyRoomPct + "|" + v.limits.totalRoomPct + "|" + v.limits.breached + "|" + v.limits.positionsCount + "|" + v.limits.maxLots + "|" + v.limits.minDailyRoomPct, "4.0|5.56|false|0|5.0|2.0");
        eq("parseView watch size", v.watch.size(), 3);
        TradePanel.WatchRow btc = v.watch.get(0);
        TradePanel.WatchRow gbp = v.watch.get(1);
        TradePanel.WatchRow nsdq = v.watch.get(2);
        eq("parseView BTC row", btc.e8 + "|" + btc.pip + "|" + btc.prec + "|" + btc.bid + "|" + btc.ask + "|" + btc.live + "|" + btc.marketOpen, "BTCUSD|1.0|2|49946.82|49951.2|true|true");
        eq("parseView GBP row closed label", gbp.marketOpen + "|" + gbp.nextOpenLabel + "|" + gbp.prec, "false|Opens Mon 00:05 EET|5");
        eq("parseView NSDQ row null market", nsdq.marketOpen + "|" + nsdq.live + "|" + nsdq.bid, "null|false|null");
        eq("parseView attempts", v.attempts.size(), 1);
        TradePanel.Attempt at = v.attempts.get(0);
        eq("parseView attempt", at.clientOrderId + "|" + at.status + "|" + at.orderId + "|" + at.fillPrice + "|" + at.lots + "|" + at.side + "|" + at.symbol + "|" + at.updatedAt, "btmm-m4z1ab-7f3c|filled|864b9223-aaaa|49951.2|0.1|BUY|BTCUSD|1798230701");
        ok("parseView null/empty/bad/ok false -> null", TradePanel.parseView(null) == null && TradePanel.parseView("") == null && TradePanel.parseView("nope") == null && TradePanel.parseView("{\"ok\":false,\"error\":\"x\"}") == null);
        TradePanel.Attempt pa = TradePanel.parseReplyAttempt("{\"ok\":true,\"attempt\":{\"clientOrderId\":\"btmm-a-1234\",\"status\":\"unknown\",\"lots\":0.05,\"side\":\"SELL\",\"symbol\":\"GBPUSD\"}}");
        ok("parseReplyAttempt", pa != null && "unknown".equals(pa.status) && Math.abs(pa.lots - 0.05) < 1e-9 && "SELL".equals(pa.side));
        ok("parseReplyAttempt absent", TradePanel.parseReplyAttempt("{\"ok\":true}") == null && TradePanel.parseReplyAttempt(null) == null);
        eq("parseServerError", TradePanel.parseServerError("{\"ok\":false,\"error\":\"Trading is OFF. Tap OFF to turn it on.\"}"), "Trading is OFF. Tap OFF to turn it on.");
        ok("parseServerError non-error", TradePanel.parseServerError("{\"ok\":true}") == null && TradePanel.parseServerError("<html>") == null && TradePanel.parseServerError(null) == null);

        // ---- active pair ----
        eq("activePair saved in list", TradePanel.activePair(v, "GBPUSD").e8, "GBPUSD");
        eq("activePair missing -> first", TradePanel.activePair(v, "XAUUSD").e8, "BTCUSD");
        eq("activePair empty -> first", TradePanel.activePair(v, "").e8, "BTCUSD");
        eq("activePair null view -> null", TradePanel.activePair(null, "BTCUSD"), null);

        // ---- state chip, arm rules, base reason ----
        eq("stateChip ON", TradePanel.stateChip(v), "ON");
        TradePanel.View off = goodView();
        off.enabled = false;
        eq("stateChip OFF", TradePanel.stateChip(off), "OFF");
        TradePanel.View killed = goodView();
        killed.killOff = true;
        eq("stateChip KILL", TradePanel.stateChip(killed), "KILL");
        eq("stateChip null", TradePanel.stateChip(null), "OFF");
        eq("canArm valid view", TradePanel.canArm(v), true);
        eq("arm refuse kill", TradePanel.armRefuseReason(killed), TradePanel.KILL_MSG);
        TradePanel.View live = goodView();
        live.account.kind = "LIVE";
        eq("arm refuse live", TradePanel.armRefuseReason(live), "SIM only in this build.");
        TradePanel.View noAcc = goodView();
        noAcc.account = null;
        eq("arm refuse no account", TradePanel.armRefuseReason(noAcc), "No active account in Trade Plan.");
        TradePanel.View lowRoom = goodView();
        lowRoom.limits.dailyRoomPct = 1.2;
        eq("arm refuse low room", TradePanel.armRefuseReason(lowRoom), "Daily loss room is low: 1.20% left (need 2.00%).");
        TradePanel.View noRoom = goodView();
        noRoom.limits.dailyRoomPct = null;
        eq("arm refuse room missing", TradePanel.armRefuseReason(noRoom), "Daily loss room is not available from E8.");
        TradePanel.View breached = goodView();
        breached.limits.breached = true;
        eq("arm refuse breached", TradePanel.armRefuseReason(breached), "Account limits breached.");
        TradePanel.View notActive = goodView();
        notActive.account.status = "BREACHED";
        eq("arm refuse not active", TradePanel.armRefuseReason(notActive), "Account is not ACTIVE.");

        eq("baseReason tradable null", TradePanel.baseReason(v, btc, null), null);
        eq("baseReason server reason", TradePanel.baseReason(off, btc, null), TradePanel.OFF_MSG);
        eq("baseReason kill", TradePanel.baseReason(killed, btc, null), TradePanel.KILL_MSG);
        eq("baseReason closed pair", TradePanel.baseReason(v, gbp, null), "Market closed: Opens Mon 00:05 EET");
        eq("baseReason market unknown", TradePanel.baseReason(v, nsdq, null), "Market state not available.");
        TradePanel.View live2 = goodView();
        live2.account.kind = "LIVE";
        eq("baseReason live account", TradePanel.baseReason(live2, btc, null), "SIM only in this build.");
        eq("baseReason server unreachable", TradePanel.baseReason(v, btc, "ConnectException: refused"), "Server not reachable \u00b7 ConnectException: refused");
        eq("baseReason netErr already prefixed", TradePanel.baseReason(v, btc, "Server not reachable \u00b7 x"), "Server not reachable \u00b7 x");
        TradePanel.View low = goodView();
        low.reason = "Daily loss room is low: 1.20% left (need 2.00%).";
        eq("baseReason server low room text", TradePanel.baseReason(low, btc, null), "Daily loss room is low: 1.20% left (need 2.00%).");
        TradePanel.WatchRow noQuote = new TradePanel.WatchRow();
        noQuote.e8 = "BTCUSD";
        noQuote.marketOpen = Boolean.TRUE;
        noQuote.live = false;
        eq("baseReason no quote", TradePanel.baseReason(v, noQuote, null), "No live quote");
        eq("stripReason local first", TradePanel.stripReason(off, btc, "net", "Active account changed."), "Active account changed.");
        eq("stripReason base", TradePanel.stripReason(off, btc, null, null), TradePanel.OFF_MSG);
        ok("canOpenConfirm clean", TradePanel.canOpenConfirm(v, btc, null, "0.1", "49000", "51000"));
        ok("canOpenConfirm bad stop", !TradePanel.canOpenConfirm(v, btc, null, "0.1", "50000", "51000"));
        eq("firstConfirmError stop", TradePanel.firstConfirmError(v, btc, null, "0.1", "50000", "51000"), "Stop must be below the ask");
        eq("firstConfirmError base", TradePanel.firstConfirmError(off, btc, null, "0.1", "", ""), TradePanel.OFF_MSG);

        // ---- footer + chips ----
        eq("footer open", TradePanel.footerLine(v, btc, NOW_SEC), "SIM-MXVC10Y1F1FC \u00b7 OPEN \u00b7 15:32 ET");
        eq("footer closed", TradePanel.footerLine(v, gbp, NOW_SEC), "SIM-MXVC10Y1F1FC \u00b7 CLOSED \u00b7 15:32 ET");
        eq("roomLine", TradePanel.roomLine(v), "Room 4.00% \u00b7 Not financial advice.");
        TradePanel.View noLim = goodView();
        noLim.limits = null;
        eq("roomLine unknown", TradePanel.roomLine(noLim), "Room \u2014 \u00b7 Not financial advice.");
        eq("lotsChip", TradePanel.lotsChip("0.1") + "|" + TradePanel.lotsChip("0."), "LOTS 0.10|LOTS 0.01");
        eq("slChip off/set", TradePanel.slChip("") + "|" + TradePanel.slChip("49451.20"), "SL OFF|SL 49451.20");
        eq("tpChip off/set", TradePanel.tpChip(null) + "|" + TradePanel.tpChip("50951.2"), "TP OFF|TP 50951.2");

        // ---- pod tap mapping ----
        eq("podTap lots", TradePanel.podTapTarget("lots", false), "focus:lots");
        eq("podTap sl", TradePanel.podTapTarget("sl", true), "focus:sl");
        eq("podTap tp", TradePanel.podTapTarget("tp", false), "focus:tp");
        eq("podTap chevron closed", TradePanel.podTapTarget("chevron", false), "open");
        eq("podTap chevron open", TradePanel.podTapTarget("chevron", true), "close");
        eq("podTap other", TradePanel.podTapTarget("x", false), "none");

        // ---- confirm sheet ----
        TradePanel.Confirm cf = TradePanel.buildConfirm("BUY", btc, "0.1", "SIM-MXVC10Y1F1FC", "49451.2", "50951.2", NOW_SEC, "btmm-m4z1ab-7f3c");
        eq("confirm label BUY", TradePanel.confirmLabel(cf), "CONFIRM BUY");
        List<String> cl = TradePanel.confirmLines(cf);
        eq("confirm lines count", cl.size(), 8);
        eq("confirm headline", cl.get(0), "BUY 0.10 BTCUSD");
        eq("confirm account", cl.get(1), "Account  SIM-MXVC10Y1F1FC (demo)");
        eq("confirm type", cl.get(2), "Type     Market \u00b7 price at fill can change");
        eq("confirm quote", cl.get(3), "Quote    49,946.82 / 49,951.20 \u00b7 15:32 ET");
        eq("confirm stop", cl.get(4), "Stop     49,451.20  (-500 pips)");
        eq("confirm target", cl.get(5), "Target   50,951.20  (+1000 pips)");
        eq("confirm rr", cl.get(6), "R:R      1:2");
        eq("confirm warning", cl.get(7), "This sends a real order to your E8 SIM account.");
        TradePanel.Confirm cf2 = TradePanel.buildConfirm("SELL", gbp, "0.05", "SIM-MXVC10Y1F1FC", "", "", NOW_SEC, "btmm-m4z1ab-7f3c");
        List<String> cl2 = TradePanel.confirmLines(cf2);
        eq("confirm SELL no SL/TP: no R:R line", cl2.size(), 7);
        eq("confirm SELL label", TradePanel.confirmLabel(cf2), "CONFIRM SELL");
        eq("confirm SELL stop/target OFF", cl2.get(4) + "|" + cl2.get(5), "Stop     OFF|Target   OFF");
        eq("confirm SELL quote 5dp", cl2.get(3), "Quote    1.26702 / 1.26734 \u00b7 15:32 ET");

        // order JSON: accountName from the sheet, SL/TP null as JSON null, no extra fields
        try {
            JSONObject oj = new JSONObject(TradePanel.orderJson(cf));
            eq("orderJson action/side/symbol/lots", oj.optString("action") + "|" + oj.optString("side") + "|" + oj.optString("symbol") + "|" + oj.optDouble("lots"), "order|BUY|BTCUSD|0.1");
            eq("orderJson clientOrderId + accountName", oj.optString("clientOrderId") + "|" + oj.optString("accountName"), "btmm-m4z1ab-7f3c|SIM-MXVC10Y1F1FC");
            eq("orderJson SL/TP numbers", oj.optDouble("sl") + "|" + oj.optDouble("tp"), "49451.2|50951.2");
            ok("orderJson no leverage/slippage/limitPrice", !oj.has("leverage") && !oj.has("slippage") && !oj.has("limitPrice") && !oj.has("slAmount") && !oj.has("tpAmount"));
            JSONObject oj2 = new JSONObject(TradePanel.orderJson(cf2));
            ok("orderJson SL/TP null when OFF", oj2.isNull("sl") && oj2.isNull("tp") && oj2.optString("side").equals("SELL"));
            JSONObject aj = new JSONObject(TradePanel.armJson(true));
            eq("armJson on", aj.optString("action") + "|" + aj.optBoolean("on"), "arm|true");
            eq("armJson off", new JSONObject(TradePanel.armJson(false)).optBoolean("on"), false);
            JSONObject rj = new JSONObject(TradePanel.reconcileJson("btmm-a-1234"));
            eq("reconcileJson", rj.optString("action") + "|" + rj.optString("clientOrderId"), "reconcile|btmm-a-1234");
        } catch (Exception e) {
            eq("orderJson parses", "exception " + e, "no exception");
        }

        // ---- result sheet ----
        TradePanel.Attempt filled = new TradePanel.Attempt();
        filled.side = "BUY"; filled.lots = 0.1; filled.symbol = "BTCUSD"; filled.status = "filled";
        filled.orderId = "864b9223-aaaa-bbbb-cccc-1234567890ab"; filled.fillPrice = 49951.2;
        filled.updatedAt = NOW_SEC; filled.sl = 49451.2; filled.tp = 50951.2;
        eq("result filled title", TradePanel.resultTitle("filled"), "ORDER FILLED");
        eq("result filled tone", TradePanel.resultTone("filled"), "green");
        List<String> fl = TradePanel.resultLines(filled, 2, null);
        eq("result filled lines", fl.size(), 3);
        eq("result filled headline", fl.get(0), "BUY 0.10 BTCUSD \u00b7 #864b9223");
        eq("result filled price/time", fl.get(1), "Filled at 49,951.20 \u00b7 15:32 ET");
        eq("result filled SL/TP", fl.get(2), "Stop 49,451.20 \u00b7 Target 50,951.20");
        TradePanel.Attempt filled2 = new TradePanel.Attempt();
        filled2.side = "SELL"; filled2.lots = 0.15; filled2.symbol = "GBPUSD"; filled2.status = "filled";
        filled2.orderId = "abcdef12-0000"; filled2.fillPrice = null; filled2.at = NOW_SEC;
        List<String> fl2 = TradePanel.resultLines(filled2, 5, null);
        eq("result filled no fill price: 2 lines", fl2.size(), 2);
        eq("result filled OFF SL/TP", fl2.get(1), "Stop OFF \u00b7 Target OFF");
        eq("result accepted title/tone", TradePanel.resultTitle("accepted") + "|" + TradePanel.resultTone("accepted"), "ORDER ACCEPTED|blue");
        TradePanel.Attempt acc = new TradePanel.Attempt();
        acc.side = "BUY"; acc.lots = 0.1; acc.symbol = "BTCUSD"; acc.status = "accepted"; acc.orderId = "acc12345-0000"; acc.e8Status = "MATCHING";
        List<String> al = TradePanel.resultLines(acc, 2, null);
        eq("result accepted lines", al.size() + "|" + al.get(0) + "|" + al.get(1) + "|" + al.get(2), "3|BUY 0.10 BTCUSD \u00b7 #acc12345|MATCHING|Check open positions in E8.");
        eq("result rejected title/tone", TradePanel.resultTitle("rejected") + "|" + TradePanel.resultTone("rejected"), "ORDER NOT PLACED|red");
        TradePanel.Attempt rej = new TradePanel.Attempt();
        rej.status = "rejected"; rej.msg = "Market closed";
        List<String> rl = TradePanel.resultLines(rej, 2, null);
        eq("result rejected lines", rl.size() + "|" + rl.get(0) + "|" + rl.get(1), "2|Market closed|No order was placed.");
        rej.msg = "x".repeat(300);
        eq("result rejected message clipped to 240", TradePanel.resultLines(rej, 2, null).get(0).length(), 240);
        eq("result unknown title/tone", TradePanel.resultTitle("unknown") + "|" + TradePanel.resultTone("unknown") + "|" + TradePanel.resultTitle("weird"), "ORDER STATUS UNKNOWN|amber|ORDER STATUS UNKNOWN");
        TradePanel.Attempt unk = new TradePanel.Attempt();
        unk.status = "unknown";
        String uline = "E8 did not answer in time, or the status is not known. Check E8 before you try again.";
        List<String> ul = TradePanel.resultLines(unk, 2, null);
        eq("result unknown one line when no msg", ul.size() + "|" + ul.get(0), "1|" + uline);
        List<String> ul2 = TradePanel.resultLines(unk, 2, "E8 has no order with that id yet. Check E8 again.");
        eq("result unknown extra message", ul2.size() + "|" + ul2.get(1), "2|E8 has no order with that id yet. Check E8 again.");
        List<String> ul3 = TradePanel.resultLines(unk, 2, uline);
        eq("result unknown duplicate message dropped", ul3.size(), 1);
        eq("isFinal", TradePanel.isFinal("filled") + "|" + TradePanel.isFinal("accepted") + "|" + TradePanel.isFinal("rejected") + "|" + TradePanel.isFinal("unknown") + "|" + TradePanel.isFinal("placing"), "true|true|true|false|false");

        // ---- late reply guard ----
        eq("apply guard ticket same gen", TradePanel.shouldApplyView(true, "ticket", 3, 3), true);
        eq("apply guard pair same gen", TradePanel.shouldApplyView(true, "pair", 3, 3), true);
        eq("apply guard loading same gen", TradePanel.shouldApplyView(true, "loading", 3, 3), true);
        eq("apply guard ticket old gen", TradePanel.shouldApplyView(true, "ticket", 2, 3), false);
        eq("apply guard mode off", TradePanel.shouldApplyView(false, "ticket", 3, 3), false);
        String[] blocked = { "confirm", "sending", "result", "arm" };
        for (int i = 0; i < blocked.length; i++) eq("apply guard blocked " + blocked[i], TradePanel.shouldApplyView(true, blocked[i], 3, 3), false);

        // ===== Build 2 (v3.57): limit / stop orders, ORDERS / POSITIONS, cancel / close / close all =====

        // ---- build-1 view has empty build-2 lists ----
        eq("goodView empty orders/positions/actions", v.orders.size() + "|" + v.positions.size() + "|" + v.actions.size() + "|" + v.workingErr + "|" + v.positionsErr, "0|0|0||");

        // ---- full view parse (working, positions, actions) ----
        TradePanel.View fv = fullView();
        ok("fullView ok", fv != null && fv.ok);
        eq("fullView working size", fv.orders.size(), 3);
        TradePanel.WorkingOrder wSl = fv.orders.get(0);
        eq("working SL fields", wSl.id + "|" + wSl.symbol + "|" + wSl.side + "|" + wSl.orderType + "|" + wSl.amount + "|" + wSl.price + "|" + wSl.status + "|" + wSl.kind + "|" + wSl.createdAt, "295db8ad-1111-2222-3333-444455556666|BTCUSD|BUY|STOP|0.2|50400.0|VALIDATED|SL|1798230600");
        ok("working SL clientOrderId kept", wSl.clientOrderId.startsWith("sl-2c8a3632") && wSl.clientOrderId.endsWith(":c45a831b"));
        TradePanel.WorkingOrder wEntry = fv.orders.get(1);
        eq("working ENTRY fields", wEntry.orderType + "|" + wEntry.amount + "|" + wEntry.price + "|" + wEntry.status + "|" + wEntry.kind + "|" + wEntry.clientOrderId, "LIMIT|0.1|49500.0|PENDING|ENTRY|btmm-m4z1ab-7f3c");
        TradePanel.WorkingOrder wOrder = fv.orders.get(2);
        eq("working null price + ORDER kind", wOrder.price + "|" + wOrder.kind, "null|ORDER");
        eq("fullView positions size", fv.positions.size(), 1);
        TradePanel.PositionRow pOne = fv.positions.get(0);
        eq("position fields", pOne.symbol + "|" + pOne.side + "|" + pOne.lots + "|" + pOne.entryPrice + "|" + pOne.markPrice + "|" + pOne.pnl + "|" + pOne.margin + "|" + pOne.leverage, "BTCUSD|SELL|0.2|50128.71|48394.95|346.75|501.29|100.0");
        eq("fullView actions size", fv.actions.size(), 1);
        TradePanel.TradeAction act = fv.actions.get(0);
        eq("action fields", act.clientOrderId + "|" + act.kind + "|" + act.symbol + "|" + act.side + "|" + act.lots + "|" + act.status + "|" + act.msg + "|" + act.at + "|" + act.updatedAt + "|" + act.price + "|" + act.orderId, "btmm-m4z1ab-7f3c|close|BTCUSD|SELL|0.2|done|Position closed.|1798230700|1798230701|null|");
        ok("missing lists leave empty build-2 lists", v.orders.isEmpty() && v.positions.isEmpty() && v.actions.isEmpty());
        ok("parseReplyAction", parseActionCancel() != null && "cancel".equals(parseActionCancel().kind) && "done".equals(parseActionCancel().status) && "295db8ad-1111".equals(parseActionCancel().orderId) && Math.abs(parseActionCancel().lots - 0.2) < 1e-9 && parseActionCancel().price != null && Math.abs(parseActionCancel().price - 50400) < 1e-9 && "Order cancelled.".equals(parseActionCancel().msg));
        ok("parseReplyAction absent", TradePanel.parseReplyAction("{\"ok\":true}") == null && TradePanel.parseReplyAction(null) == null && TradePanel.parseReplyAction("") == null && TradePanel.parseReplyAction("{\"ok\":true,\"attempt\":{}}") == null && TradePanel.parseReplyAction("nope") == null);

        // ---- order types ----
        eq("normOrderType", TradePanel.normOrderType(null) + "|" + TradePanel.normOrderType("") + "|" + TradePanel.normOrderType("limit") + "|" + TradePanel.normOrderType("Stop") + "|" + TradePanel.normOrderType("weird"), "MARKET|MARKET|LIMIT|STOP|MARKET");
        eq("prefType + typeLower", TradePanel.prefType("stop") + "|" + TradePanel.typeLower("LIMIT") + "|" + TradePanel.typeLower(null), "STOP|limit|market");
        ok("isPendingType", TradePanel.isPendingType("LIMIT") && TradePanel.isPendingType("stop") && !TradePanel.isPendingType("MARKET") && !TradePanel.isPendingType(null));
        TradePanel.Attempt pa2 = TradePanel.parseReplyAttempt("{\"ok\":true,\"attempt\":{\"clientOrderId\":\"btmm-a-1234\",\"status\":\"accepted\",\"lots\":0.1,\"side\":\"BUY\",\"symbol\":\"BTCUSD\",\"orderType\":\"LIMIT\",\"price\":49500,\"e8Status\":\"VALIDATED\",\"orderId\":\"864b9223-2222\"}}");
        eq("parseAttempt build 2", pa2.orderType + "|" + pa2.price + "|" + pa2.e8Status, "limit|49500.0|VALIDATED");
        TradePanel.Attempt pa3 = TradePanel.parseReplyAttempt("{\"ok\":true,\"attempt\":{\"clientOrderId\":\"btmm-a-1234\"}}");
        eq("parseAttempt old defaults", pa3.orderType + "|" + pa3.price, "market|null");

        // ---- priceError ----
        Double b2 = 49946.82, a2 = 49951.2;
        eq("priceError MARKET always null", TradePanel.priceError("MARKET", "BUY", "", b2, a2) + "|" + TradePanel.priceError(null, "SELL", "abc", null, null), "null|null");
        eq("priceError LIMIT BUY below ask", TradePanel.priceError("LIMIT", "BUY", "49500", b2, a2), null);
        eq("priceError LIMIT BUY inside spread ok", TradePanel.priceError("LIMIT", "BUY", "49946.82", b2, a2), null);
        eq("priceError LIMIT BUY at ask", TradePanel.priceError("LIMIT", "BUY", "49951.2", b2, a2), "Limit buy must be below the ask");
        eq("priceError LIMIT BUY above ask", TradePanel.priceError("limit", "BUY", "50000", b2, a2), "Limit buy must be below the ask");
        eq("priceError LIMIT SELL above bid ok", TradePanel.priceError("LIMIT", "SELL", "50000", b2, a2), null);
        eq("priceError LIMIT SELL at bid", TradePanel.priceError("LIMIT", "SELL", "49946.82", b2, a2), "Limit sell must be above the bid");
        eq("priceError LIMIT SELL below bid", TradePanel.priceError("LIMIT", "SELL", "49000", b2, a2), "Limit sell must be above the bid");
        eq("priceError STOP BUY above ask ok", TradePanel.priceError("STOP", "BUY", "50000", b2, a2), null);
        eq("priceError STOP BUY at ask", TradePanel.priceError("STOP", "BUY", "49951.2", b2, a2), "Stop buy must be above the ask");
        eq("priceError STOP BUY below ask", TradePanel.priceError("STOP", "BUY", "49000", b2, a2), "Stop buy must be above the ask");
        eq("priceError STOP SELL below bid ok", TradePanel.priceError("STOP", "SELL", "49000", b2, a2), null);
        eq("priceError STOP SELL at bid", TradePanel.priceError("STOP", "SELL", "49946.82", b2, a2), "Stop sell must be below the bid");
        eq("priceError STOP SELL above bid", TradePanel.priceError("STOP", "SELL", "50000", b2, a2), "Stop sell must be below the bid");
        eq("priceError empty/bad", TradePanel.priceError("LIMIT", "BUY", "", b2, a2) + "|" + TradePanel.priceError("STOP", "SELL", "abc", b2, a2) + "|" + TradePanel.priceError("LIMIT", "BUY", "0", b2, a2), "Price must be a number|Price must be a number|Price must be a number");
        eq("priceError no quote", TradePanel.priceError("LIMIT", "BUY", "49500", null, null), "No live quote");

        // ---- SL / TP at the order price for LIMIT / STOP ----
        eq("stopErrorT LIMIT BUY below order price ok", TradePanel.stopErrorT("BUY", "49400", "LIMIT", "49500", b2, a2), null);
        eq("stopErrorT LIMIT BUY above order price", TradePanel.stopErrorT("BUY", "49600", "LIMIT", "49500", b2, a2), "Stop must be below the order price");
        eq("stopErrorT LIMIT SELL above order price ok", TradePanel.stopErrorT("SELL", "49600", "LIMIT", "49500", b2, a2), null);
        eq("stopErrorT LIMIT SELL below order price", TradePanel.stopErrorT("SELL", "49400", "LIMIT", "49500", b2, a2), "Stop must be above the order price");
        eq("targetErrorT STOP BUY above order price ok", TradePanel.targetErrorT("BUY", "50000", "STOP", "49960", b2, a2), null);
        eq("targetErrorT STOP BUY below order price", TradePanel.targetErrorT("BUY", "49900", "STOP", "49960", b2, a2), "Target must be above the order price");
        eq("targetErrorT LIMIT SELL below order price ok", TradePanel.targetErrorT("SELL", "49000", "LIMIT", "49700", b2, a2), null);
        eq("targetErrorT LIMIT SELL above order price", TradePanel.targetErrorT("SELL", "49800", "LIMIT", "49700", b2, a2), "Target must be below the order price");
        eq("stopErrorT MARKET uses ask", TradePanel.stopErrorT("BUY", "50000", "MARKET", "", b2, a2), "Stop must be below the ask");
        eq("targetErrorT MARKET uses ask", TradePanel.targetErrorT("BUY", "49000", "MARKET", "", b2, a2), "Target must be above the ask");
        eq("stopErrorT no order price", TradePanel.stopErrorT("BUY", "49400", "LIMIT", "", b2, a2), "Enter the order price first");
        eq("fieldError LIMIT price missing first", TradePanel.fieldError("BUY", "0.1", "LIMIT", "", "49400", "", b2, a2), "Price must be a number");
        eq("fieldError LIMIT valid at order price", TradePanel.fieldError("BUY", "0.1", "LIMIT", "49500", "49400", "49900", b2, a2), null);
        eq("fieldError LIMIT stop vs order price", TradePanel.fieldError("BUY", "0.1", "LIMIT", "49500", "49600", "", b2, a2), "Stop must be below the order price");
        eq("fieldError LIMIT lots first", TradePanel.fieldError("BUY", "0", "LIMIT", "49500", "", "", b2, a2), "Lots must be 0.01 to 5.00");
        eq("firstConfirmError build 2", TradePanel.firstConfirmError(v, btc, null, "LIMIT", "", "0.1", "", ""), "Price must be a number");
        ok("canOpenConfirm build 2", TradePanel.canOpenConfirm(v, btc, null, "LIMIT", "49500", "0.1", "49400", "49900"));
        ok("canOpenConfirm build 2 rejected", !TradePanel.canOpenConfirm(v, btc, null, "LIMIT", "50000", "0.1", "", ""));

        // ---- math line at the order price ----
        eq("mathLine LIMIT uses order price", TradePanel.mathLine("BUY", "LIMIT", "49500", "49400", "49900", b2, a2, 1.0), "Stop 100 pips \u00b7 Target 400 pips \u00b7 R:R 1:4");
        eq("mathLine STOP SELL uses order price", TradePanel.mathLine("SELL", "STOP", "49000", "49500", "48000", b2, a2, 1.0), "Stop 500 pips \u00b7 Target 1000 pips \u00b7 R:R 1:2");
        eq("mathLine LIMIT no price empty", TradePanel.mathLine("BUY", "LIMIT", "", "49400", "", b2, a2, 1.0), "");
        eq("mathLine LIMIT none", TradePanel.mathLine("BUY", "LIMIT", "49500", "", "", b2, a2, 1.0), "Stop OFF \u00b7 Target OFF");

        // ---- order confirm sheet: Limit / Stop ----
        TradePanel.Confirm cfLim = TradePanel.buildConfirm("BUY", btc, "LIMIT", "49500", "0.1", "SIM-MXVC10Y1F1FC", "49400", "49900", NOW_SEC, "btmm-m4z1ab-7f3c");
        eq("confirm LIMIT type/price", cfLim.orderType + "|" + cfLim.priceSet + "|" + cfLim.priceValue, "LIMIT|true|49500.0");
        eq("confirm LIMIT type line", TradePanel.confirmTypeLine(cfLim), "Limit at 49,500.00");
        List<String> limLines = TradePanel.confirmLines(cfLim);
        eq("confirm LIMIT lines count", limLines.size(), 8);
        eq("confirm LIMIT headline", limLines.get(0), "BUY 0.10 BTCUSD");
        eq("confirm LIMIT type row", limLines.get(2), "Type     Limit at 49,500.00");
        eq("confirm LIMIT quote row", limLines.get(3), "Quote    49,946.82 / 49,951.20 \u00b7 15:32 ET");
        eq("confirm LIMIT stop pips from order price", limLines.get(4), "Stop     49,400.00  (-100 pips)");
        eq("confirm LIMIT target pips from order price", limLines.get(5), "Target   49,900.00  (+400 pips)");
        eq("confirm LIMIT rr", limLines.get(6), "R:R      1:4");
        eq("confirm LIMIT warning", limLines.get(7), "This sends a real order to your E8 SIM account.");
        eq("confirm LIMIT label", TradePanel.confirmLabel(cfLim), "CONFIRM BUY");
        TradePanel.Confirm cfStop = TradePanel.buildConfirm("SELL", btc, "STOP", "49000", "0.10", "SIM-MXVC10Y1F1FC", "49500", "48000", NOW_SEC, "btmm-m4z1ab-7f3d");
        eq("confirm STOP SELL type line", TradePanel.confirmTypeLine(cfStop), "Stop at 49,000.00");
        eq("confirm STOP SELL stop/target/rr", TradePanel.stopLine(cfStop) + "|" + TradePanel.targetLine(cfStop) + "|" + TradePanel.rrLine(cfStop), "49,500.00  (-500 pips)|48,000.00  (+1000 pips)|1:2");
        eq("confirm STOP SELL label", TradePanel.confirmLabel(cfStop), "CONFIRM SELL");
        eq("confirm market price not set", cf.orderType + "|" + cf.priceSet + "|" + TradePanel.confirmTypeLine(cf), "MARKET|false|Market \u00b7 price at fill can change");

        // ---- order JSON with orderType + price ----
        try {
            JSONObject ojLim = new JSONObject(TradePanel.orderJson(cfLim));
            eq("orderJson LIMIT type/price", ojLim.optString("orderType") + "|" + ojLim.optDouble("price") + "|" + ojLim.isNull("price"), "limit|49500.0|false");
            JSONObject ojStop = new JSONObject(TradePanel.orderJson(cfStop));
            eq("orderJson STOP type/price", ojStop.optString("orderType") + "|" + ojStop.optDouble("price") + "|" + ojStop.optString("side"), "stop|49000.0|SELL");
            JSONObject ojMkt = new JSONObject(TradePanel.orderJson(cf));
            eq("orderJson MARKET orderType/price null", ojMkt.optString("orderType") + "|" + ojMkt.isNull("price") + "|" + ojMkt.optString("action"), "market|true|order");

            // ---- action confirm builders + JSON ----
            TradePanel.ActionConfirm acCancel = TradePanel.buildCancelConfirm(wSl, "SIM-MXVC10Y1F1FC", 2, "btmm-a-1234");
            eq("cancel confirm title/button/kind", TradePanel.actionConfirmTitle(acCancel.kind) + "|" + TradePanel.actionConfirmButton(acCancel.kind) + "|" + acCancel.kind, "CANCEL ORDER|CANCEL ORDER|cancel");
            eq("cancel confirm fields", acCancel.orderId + "|" + acCancel.symbol + "|" + acCancel.side + "|" + acCancel.lots + "|" + acCancel.orderType + "|" + acCancel.price, wSl.id + "|BTCUSD|BUY|0.2|STOP|50400.0");
            List<String> acccl = TradePanel.actionConfirmLines(acCancel);
            eq("cancel confirm lines", acccl.size() + "|" + acccl.get(0) + "|" + acccl.get(1) + "|" + acccl.get(2), "3|Cancel BUY STOP 0.20 BTCUSD at 50,400.00?|Account  SIM-MXVC10Y1F1FC (demo)|This cancels the order in E8.");
            JSONObject ojCancel = new JSONObject(TradePanel.cancelJson(acCancel));
            eq("cancelJson", ojCancel.optString("action") + "|" + ojCancel.optString("clientOrderId") + "|" + ojCancel.optString("accountName") + "|" + ojCancel.optString("orderId") + "|" + ojCancel.has("symbol"), "cancel|btmm-a-1234|SIM-MXVC10Y1F1FC|" + wSl.id + "|false");
            eq("actionJson cancel", new JSONObject(TradePanel.actionJson(acCancel)).optString("action") + "|" + new JSONObject(TradePanel.actionJson(acCancel)).optString("orderId"), "cancel|" + wSl.id);

            TradePanel.ActionConfirm acClose = TradePanel.buildCloseConfirm(pOne, fv, "SIM-MXVC10Y1F1FC", 2, "btmm-a-1235");
            eq("close confirm title/button/kind", TradePanel.actionConfirmTitle(acClose.kind) + "|" + TradePanel.actionConfirmButton(acClose.kind) + "|" + acClose.kind, "CLOSE POSITION|CLOSE POSITION|close");
            eq("close confirm fields", acClose.symbol + "|" + acClose.side + "|" + acClose.lots + "|" + acClose.protectiveCount + "|" + acClose.positionCount, "BTCUSD|SELL|0.2|1|1");
            List<String> acccl2 = TradePanel.actionConfirmLines(acClose);
            eq("close confirm lines", acccl2.size() + "|" + acccl2.get(0) + "|" + acccl2.get(1) + "|" + acccl2.get(2) + "|" + acccl2.get(3) + "|" + acccl2.get(4), "5|Close BTCUSD SELL 0.20 at market?|Closes the full position.|Also cancels 1 stop/target order.|Account  SIM-MXVC10Y1F1FC (demo)|This sends a real close order to your E8 SIM account.");
            JSONObject ojClose = new JSONObject(TradePanel.closeJson(acClose));
            eq("closeJson", ojClose.optString("action") + "|" + ojClose.optString("clientOrderId") + "|" + ojClose.optString("accountName") + "|" + ojClose.optString("symbol") + "|" + ojClose.has("orderId"), "close|btmm-a-1235|SIM-MXVC10Y1F1FC|BTCUSD|false");
            eq("actionJson close", new JSONObject(TradePanel.actionJson(acClose)).optString("action") + "|" + new JSONObject(TradePanel.actionJson(acClose)).optString("symbol"), "close|BTCUSD");

            TradePanel.View noProt = fullView();
            noProt.orders.remove(0);
            TradePanel.ActionConfirm acClose2 = TradePanel.buildCloseConfirm(pOne, noProt, "SIM-MXVC10Y1F1FC", 2, "btmm-a-1236");
            List<String> acccl3 = TradePanel.actionConfirmLines(acClose2);
            eq("close confirm no protective orders", acClose2.protectiveCount + "|" + acccl3.size() + "|" + acccl3.get(2), "0|4|Account  SIM-MXVC10Y1F1FC (demo)");

            TradePanel.View tpOnly = fullView();
            tpOnly.orders.get(0).kind = "TP";
            tpOnly.orders.get(1).kind = "TP";
            eq("protectiveCount counts SL and TP only", TradePanel.protectiveCount(tpOnly, "BTCUSD") + "|" + TradePanel.protectiveCount(tpOnly, null) + "|" + TradePanel.protectiveCount(tpOnly, "GBPUSD") + "|" + TradePanel.protectiveCount(null, null), "2|2|0|0");

            TradePanel.ActionConfirm acAll = TradePanel.buildCloseAllConfirm(fv, "SIM-MXVC10Y1F1FC", "btmm-a-1237");
            eq("close all confirm fields", acAll.kind + "|" + acAll.positionCount + "|" + acAll.protectiveCount + "|" + TradePanel.actionConfirmTitle(acAll.kind) + "|" + TradePanel.actionConfirmButton(acAll.kind), "close_all|1|1|CLOSE ALL|CLOSE ALL");
            List<String> accall1 = TradePanel.actionConfirmLines(acAll);
            eq("close all confirm lines (1 position)", accall1.size() + "|" + accall1.get(0) + "|" + accall1.get(1), "4|Close all 1 open position at market?|Also cancels 1 stop/target order.");
            JSONObject ojAll = new JSONObject(TradePanel.closeAllJson(acAll));
            eq("closeAllJson", ojAll.optString("action") + "|" + ojAll.optString("clientOrderId") + "|" + ojAll.optString("accountName") + "|" + ojAll.has("symbol") + "|" + ojAll.has("orderId"), "close_all|btmm-a-1237|SIM-MXVC10Y1F1FC|false|false");
            eq("actionJson close_all", new JSONObject(TradePanel.actionJson(acAll)).optString("action"), "close_all");

            TradePanel.View two = fullView();
            TradePanel.PositionRow pGbp = new TradePanel.PositionRow();
            pGbp.symbol = "GBPUSD";
            pGbp.side = "BUY";
            pGbp.lots = 0.05;
            two.positions.add(pGbp);
            TradePanel.WorkingOrder wTp = new TradePanel.WorkingOrder();
            wTp.symbol = "GBPUSD";
            wTp.kind = "TP";
            two.orders.add(wTp);
            TradePanel.WorkingOrder wSl2 = new TradePanel.WorkingOrder();
            wSl2.symbol = "GBPUSD";
            wSl2.kind = "SL";
            two.orders.add(wSl2);
            TradePanel.ActionConfirm acAll2 = TradePanel.buildCloseAllConfirm(two, "SIM-MXVC10Y1F1FC", "btmm-a-1238");
            List<String> accall2 = TradePanel.actionConfirmLines(acAll2);
            eq("close all confirm lines (2 positions)", acAll2.positionCount + "|" + acAll2.protectiveCount + "|" + accall2.get(0) + "|" + accall2.get(1), "2|3|Close all 2 open positions at market?|Also cancels 3 stop/target orders.");
            TradePanel.ActionConfirm acNone = TradePanel.buildCloseAllConfirm(fullView(), "SIM-MXVC10Y1F1FC", "btmm-a-1239");
            TradePanel.View emptyView = fullView();
            emptyView.orders.clear();
            emptyView.positions.clear();
            List<String> accnone = TradePanel.actionConfirmLines(TradePanel.buildCloseAllConfirm(emptyView, "SIM-MXVC10Y1F1FC", "btmm-a-1239"));
            eq("close all no protective line", acNone.protectiveCount + "|" + accnone.size() + "|" + accnone.get(1), "1|3|Account  SIM-MXVC10Y1F1FC (demo)");
        } catch (Exception e) {
            eq("build-2 JSON parses", "exception " + e, "no exception");
        }

        // ---- action result sheet ----
        String[][] at9 = {
                { "cancel", "done", "ORDER CANCELLED", "blue" },
                { "cancel", "rejected", "ORDER NOT CANCELLED", "red" },
                { "cancel", "unknown", "CANCEL STATUS UNKNOWN", "amber" },
                { "close", "done", "POSITION CLOSED", "green" },
                { "close", "rejected", "POSITION NOT CLOSED", "red" },
                { "close", "unknown", "CLOSE STATUS UNKNOWN", "amber" },
                { "close_all", "done", "ALL POSITIONS CLOSED", "green" },
                { "close_all", "rejected", "POSITIONS NOT CLOSED", "red" },
                { "close_all", "unknown", "CLOSE ALL STATUS UNKNOWN", "amber" }
        };
        for (int i = 0; i < at9.length; i++) eq("action title/tone " + at9[i][0] + " " + at9[i][1], TradePanel.actionTitle(at9[i][0], at9[i][1]) + "|" + TradePanel.actionTone(at9[i][0], at9[i][1]), at9[i][2] + "|" + at9[i][3]);
        eq("isActionFinal", TradePanel.isActionFinal("done") + "|" + TradePanel.isActionFinal("rejected") + "|" + TradePanel.isActionFinal("unknown") + "|" + TradePanel.isActionFinal("sending"), "true|true|false|false");
        TradePanel.TradeAction aDone = new TradePanel.TradeAction();
        aDone.kind = "cancel"; aDone.status = "done"; aDone.side = "BUY"; aDone.orderType = "STOP"; aDone.lots = 0.2; aDone.symbol = "BTCUSD"; aDone.orderId = "295db8ad-1111-2222"; aDone.msg = "Order cancelled.";
        List<String> adl = TradePanel.actionLines(aDone, null);
        eq("action done cancel lines", adl.size() + "|" + adl.get(0) + "|" + adl.get(1), "2|BUY STOP 0.20 BTCUSD \u00b7 #295db8ad|Order cancelled.");
        aDone.msg = "";
        eq("action done cancel default msg", TradePanel.actionLines(aDone, null).get(1), "Order cancelled.");
        aDone.kind = "close"; aDone.side = "SELL"; aDone.orderType = ""; aDone.orderId = "";
        eq("action done close headline + default", TradePanel.actionLines(aDone, null).get(0) + "|" + TradePanel.actionLines(aDone, null).get(1), "BTCUSD SELL 0.20|Position closed.");
        TradePanel.TradeAction aRej = new TradePanel.TradeAction();
        aRej.kind = "close"; aRej.status = "rejected"; aRej.symbol = "BTCUSD"; aRej.side = "SELL"; aRej.lots = 0.2; aRej.msg = "No open position for BTCUSD.";
        List<String> arl = TradePanel.actionLines(aRej, null);
        eq("action rejected close with msg", arl.size() + "|" + arl.get(0) + "|" + arl.get(1), "2|BTCUSD SELL 0.20|No open position for BTCUSD.");
        aRej.msg = "";
        eq("action rejected close default msg", TradePanel.actionLines(aRej, null).get(1), "The position was not closed.");
        aRej.kind = "cancel"; aRej.orderType = "LIMIT"; aRej.side = "BUY"; aRej.orderId = "864b9223-2222-3333";
        eq("action rejected cancel default + headline", TradePanel.actionLines(aRej, null).get(0) + "|" + TradePanel.actionLines(aRej, null).get(1), "BUY LIMIT 0.20 BTCUSD \u00b7 #864b9223|The order was not cancelled.");
        aRej.kind = "close_all";
        eq("action rejected close_all default", TradePanel.actionLines(aRej, null).get(1), "The positions were not closed.");
        TradePanel.TradeAction aAll = new TradePanel.TradeAction();
        aAll.kind = "close_all"; aAll.status = "done"; aAll.count = 2; aAll.msg = "Closed 2 positions. Cancelled 1 stop/target order.";
        List<String> aal = TradePanel.actionLines(aAll, null);
        eq("action done close_all lines", aal.size() + "|" + aal.get(0) + "|" + aal.get(1), "2|2 positions|Closed 2 positions. Cancelled 1 stop/target order.");
        aAll.msg = "";
        eq("action done close_all default msg", TradePanel.actionLines(aAll, null).get(1), "Positions closed.");
        TradePanel.TradeAction aOne = new TradePanel.TradeAction();
        aOne.kind = "close_all"; aOne.status = "done"; aOne.count = 1;
        eq("action headline 1 position", TradePanel.actionHeadline(aOne), "1 position");
        aOne.count = 0;
        eq("action headline all positions fallback", TradePanel.actionHeadline(aOne), "All positions");
        TradePanel.TradeAction aUnk = new TradePanel.TradeAction();
        aUnk.kind = "cancel"; aUnk.status = "unknown";
        List<String> aul = TradePanel.actionLines(aUnk, null);
        eq("action unknown no msg one line", aul.size() + "|" + aul.get(0), "1|" + TradePanel.UNKNOWN_TEXT);
        List<String> aul2 = TradePanel.actionLines(aUnk, "The order is still working. Cancel it again if you want.");
        eq("action unknown extra message", aul2.size() + "|" + aul2.get(1), "2|The order is still working. Cancel it again if you want.");
        eq("action unknown extra duplicate dropped", TradePanel.actionLines(aUnk, TradePanel.UNKNOWN_TEXT).size(), 1);
        aUnk.msg = "E8 did not answer in time. Check the order before you try again.";
        List<String> aul3 = TradePanel.actionLines(aUnk, null);
        eq("action unknown own msg", aul3.size() + "|" + aul3.get(1), "2|E8 did not answer in time. Check the order before you try again.");
        eq("actionLines null action unknown", TradePanel.actionLines(null, null).size() + "|" + TradePanel.actionLines(null, null).get(0), "1|" + TradePanel.UNKNOWN_TEXT);

        // ---- ORDERS / POSITIONS row text, P/L, chips ----
        eq("orderLine1", TradePanel.orderLine1(wSl) + "|" + TradePanel.orderLine1(wEntry) + "|" + TradePanel.orderLine1(null), "BUY STOP 0.20 BTCUSD|BUY LIMIT 0.10 BTCUSD|");
        eq("orderLine2", TradePanel.orderLine2(wSl, 2) + "|" + TradePanel.orderLine2(wEntry, 2) + "|" + TradePanel.orderLine2(wOrder, 2), "at 50,400.00 \u00b7 SL|at 49,500.00 \u00b7 ENTRY|at \u2014 \u00b7 ORDER");
        TradePanel.WorkingOrder wGbp = new TradePanel.WorkingOrder();
        wGbp.symbol = "GBPUSD"; wGbp.side = "SELL"; wGbp.orderType = "LIMIT"; wGbp.amount = 0.05; wGbp.price = 1.26702; wGbp.kind = "ORDER";
        eq("orderLine GBP 5dp", TradePanel.orderLine1(wGbp) + "|" + TradePanel.orderLine2(wGbp, 5), "SELL LIMIT 0.05 GBPUSD|at 1.26702 \u00b7 ORDER");
        eq("positionLine1", TradePanel.positionLine1(pOne), "BTCUSD SELL 0.20");
        eq("positionLine2", TradePanel.positionLine2(pOne, 2), "Entry 50,128.71 \u00b7 Mark 48,394.95");
        TradePanel.PositionRow pNull = new TradePanel.PositionRow();
        pNull.symbol = "GBPUSD"; pNull.side = "BUY"; pNull.lots = 0.05;
        eq("positionLine2 null prices", TradePanel.positionLine2(pNull, 5), "Entry \u2014 \u00b7 Mark \u2014");
        eq("pnlText", TradePanel.pnlText(346.75) + "|" + TradePanel.pnlText(-14.398) + "|" + TradePanel.pnlText(0.0) + "|" + TradePanel.pnlText(null), "+346.75|-14.40|+0.00|\u2014");
        eq("pnlTone", TradePanel.pnlTone(1.0) + "|" + TradePanel.pnlTone(-1.0) + "|" + TradePanel.pnlTone(0.0) + "|" + TradePanel.pnlTone(null), "green|red|dim|dim");
        eq("list chips full", TradePanel.ordersChip(fv) + "|" + TradePanel.positionsChip(fv), "ORDERS 3|POSITIONS 1");
        eq("list chips null view", TradePanel.ordersChip(null) + "|" + TradePanel.positionsChip(null), "ORDERS 0|POSITIONS 0");
        eq("priceChip", TradePanel.priceChip("LIMIT", "49500") + "|" + TradePanel.priceChip("STOP", "") + "|" + TradePanel.priceChip("STOP", "50400.25") + "|" + TradePanel.priceChip("MARKET", "1"), "PRICE 49500|PRICE \u2014|PRICE 50400.25|PRICE");

        // ---- pending order result sheet ----
        TradePanel.Attempt accLim = new TradePanel.Attempt();
        accLim.side = "BUY"; accLim.lots = 0.1; accLim.symbol = "BTCUSD"; accLim.status = "accepted"; accLim.orderId = "864b9223-2222"; accLim.e8Status = "VALIDATED"; accLim.orderType = "limit"; accLim.price = 49500.0;
        List<String> accLimL = TradePanel.resultLines(accLim, 2, null);
        eq("pending accepted lines", accLimL.size() + "|" + accLimL.get(0) + "|" + accLimL.get(1) + "|" + accLimL.get(2), "3|BUY LIMIT 0.10 BTCUSD \u00b7 #864b9223|Working at 49,500.00 \u00b7 VALIDATED|See ORDERS to cancel it.");
        accLim.e8Status = "PENDING";
        eq("pending accepted PENDING", TradePanel.resultLines(accLim, 2, null).get(1), "Working at 49,500.00 \u00b7 PENDING");
        accLim.e8Status = "";
        accLim.price = null;
        eq("pending accepted no e8Status / no price", TradePanel.resultLines(accLim, 2, null).get(1), "Working at \u2014 \u00b7 ACCEPTED");
        TradePanel.Attempt filStop = new TradePanel.Attempt();
        filStop.side = "SELL"; filStop.lots = 0.2; filStop.symbol = "BTCUSD"; filStop.status = "filled"; filStop.orderId = "864b9223-3333"; filStop.fillPrice = 49000.0; filStop.updatedAt = NOW_SEC; filStop.orderType = "stop"; filStop.price = 49000.0;
        List<String> filStopL = TradePanel.resultLines(filStop, 2, null);
        eq("stop filled lines", filStopL.size() + "|" + filStopL.get(0) + "|" + filStopL.get(1) + "|" + filStopL.get(2), "3|SELL STOP 0.20 BTCUSD \u00b7 #864b9223|Filled at 49,000.00 \u00b7 15:32 ET|Stop OFF \u00b7 Target OFF");
        TradePanel.Attempt rejLim = new TradePanel.Attempt();
        rejLim.status = "rejected"; rejLim.msg = "Limit orders are not enabled."; rejLim.orderType = "limit";
        List<String> rejLimL = TradePanel.resultLines(rejLim, 2, null);
        eq("limit rejected lines unchanged shape", rejLimL.size() + "|" + rejLimL.get(0) + "|" + rejLimL.get(1), "2|Limit orders are not enabled.|No order was placed.");
        eq("resultHeadline market default", TradePanel.resultHeadline(filled), "BUY 0.10 BTCUSD \u00b7 #864b9223");

        // ---- build-2 late reply guard + pod / keypad helpers ----
        eq("apply guard orders same gen", TradePanel.shouldApplyView(true, "orders", 3, 3), true);
        eq("apply guard positions same gen", TradePanel.shouldApplyView(true, "positions", 3, 3), true);
        eq("apply guard orders old gen", TradePanel.shouldApplyView(true, "orders", 2, 3), false);
        String[] blocked2 = { "action_confirm", "action_sending", "action_result" };
        for (int i = 0; i < blocked2.length; i++) eq("apply guard blocked " + blocked2[i], TradePanel.shouldApplyView(true, blocked2[i], 3, 3), false);
        eq("isViewScreen", TradePanel.isViewScreen("orders") + "|" + TradePanel.isViewScreen("positions") + "|" + TradePanel.isViewScreen("ticket") + "|" + TradePanel.isViewScreen("pair") + "|" + TradePanel.isViewScreen("loading") + "|" + TradePanel.isViewScreen("action_result") + "|" + TradePanel.isViewScreen("result") + "|" + TradePanel.isViewScreen(null), "true|true|true|true|true|false|false|false");
        eq("podTap price", TradePanel.podTapTarget("price", false), "focus:price");
        eq("maxCharsFor price", TradePanel.maxCharsFor("price"), 10);

        System.out.println(fails == 0 ? "TradePanelJvmTest PASS (" + checks + " checks)" : "TradePanelJvmTest FAIL " + fails + "/" + checks);
        if (fails > 0) System.exit(1);
    }
}
