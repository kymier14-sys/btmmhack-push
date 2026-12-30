package com.btmmhack.adrwidget;

/**
 * Pure JVM test of the v3.73 open position P/L model: parsing, symbol
 * matching (US 30 -> DOW and other aliases), P/L and lots text.
 * Run: javac -cp build/classes:android.jar:json.jar -d outtest test/OpenPositionsJvmTest.java
 *      java -cp outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.OpenPositionsJvmTest
 */
public class OpenPositionsJvmTest {
    private static int fails = 0;
    private static int checks = 0;

    private static void eq(String name, Object got, Object want) {
        checks++;
        boolean ok = got == null ? want == null : got.equals(want);
        if (!ok) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    public static void main(String[] args) {
        String payload = "{\"ok\":true,\"at\":1798571900,\"account\":\"2c8a\",\"error\":\"\",\"positions\":["
                + "{\"symbol\":\"DOW\",\"side\":\"SELL\",\"lots\":2,\"entryPrice\":50353.11,\"markPrice\":50424.14,\"pnl\":-710.3,\"margin\":33568.74,\"leverage\":15},"
                + "{\"symbol\":\"BTCUSD\",\"side\":\"BUY\",\"lots\":0.5,\"entryPrice\":90000,\"markPrice\":90100,\"pnl\":12.4,\"margin\":null,\"leverage\":null},"
                + "{\"symbol\":\"XAUUSD\",\"side\":\"BUY\",\"lots\":0.25,\"pnl\":0},"
                + "{\"symbol\":\"GBPUSD\",\"side\":\"SELL\",\"lots\":1,\"pnl\":null}"
                + "]}";
        OpenPositions.Model m = OpenPositions.fromPayload(payload);
        eq("rows parsed", m.list.size(), 4);
        eq("at", m.at, 1798571900L);
        eq("error empty", m.error, "");

        OpenPositions.Pos d = m.find("DOW");
        eq("DOW found", d != null, true);
        eq("DOW side", d.side, "SELL");
        eq("DOW lots", d.lots, 2.0);
        eq("DOW pnl", d.pnl, -710.3);
        eq("US 30 alias finds DOW", m.find("US 30") != null, true);
        eq("US30 alias finds DOW", m.find("US30") != null, true);
        eq("unrelated pair has no position", m.find("USDJPY"), null);
        eq("null pair has no position", m.find(null), null);

        OpenPositions.Pos b = m.find("BTCUSD");
        eq("BTC full text", OpenPositions.fullText(b), "TRADE BUY 0.5 \u00b7 P/L +$12.40");
        eq("BTC mini text", OpenPositions.miniText(b), "P/L +$12.40");
        eq("DOW full text", OpenPositions.fullText(d), "TRADE SELL 2 \u00b7 P/L -$710.30");
        eq("DOW mini text", OpenPositions.miniText(d), "P/L -$710.30");
        eq("DOW tab text", OpenPositions.tabText(d), "-$710.30");
        eq("BTC tab text", OpenPositions.tabText(b), "+$12.40");
        eq("null tab text", OpenPositions.tabText(null), "");
        eq("DOW tone loss", OpenPositions.tone(d), -1);
        eq("BTC tone profit", OpenPositions.tone(b), 1);

        OpenPositions.Pos g = m.find("XAUUSD");
        eq("XAU flat money", OpenPositions.money(g.pnl), "$0.00");
        eq("XAU flat tone", OpenPositions.tone(g), 0);
        eq("XAU lot text", OpenPositions.fullText(g), "TRADE BUY 0.25 \u00b7 P/L $0.00");
        OpenPositions.Pos u = m.find("GBPUSD");
        eq("null pnl money", OpenPositions.money(u.pnl), "\u2014");
        eq("null pnl tone", OpenPositions.tone(u), 0);
        eq("null pnl mini", OpenPositions.miniText(u), "P/L \u2014");

        eq("money big profit", OpenPositions.money(1234.5), "+$1,234.50");
        eq("money big loss", OpenPositions.money(-1234.56), "-$1,234.56");
        eq("money tiny plus is flat", OpenPositions.money(0.001), "$0.00");
        eq("money null", OpenPositions.money(null), "\u2014");
        eq("lots 2", OpenPositions.lots(2), "2");
        eq("lots 0.5", OpenPositions.lots(0.5), "0.5");
        eq("lots 0.25", OpenPositions.lots(0.25), "0.25");
        eq("lots 0.10", OpenPositions.lots(0.1), "0.1");

        // Aliases.
        eq("US 30", OpenPositions.canonical("US 30"), "DOW");
        eq("US30", OpenPositions.canonical("us30"), "DOW");
        eq("NAS100", OpenPositions.canonical("NAS100"), "NSDQ");
        eq("US500", OpenPositions.canonical("US 500"), "SP");
        eq("GER40", OpenPositions.canonical("GER40"), "DAX");
        eq("JP225", OpenPositions.canonical("JP225"), "NIKKEI");
        eq("GBP/USD", OpenPositions.canonical("GBP/USD"), "GBPUSD");
        eq("XAUUSD", OpenPositions.canonical("XAUUSD"), "XAUUSD");

        // Hedged rows on one symbol: net P/L and total lots.
        String hedge = "{\"ok\":true,\"positions\":[{\"symbol\":\"EURUSD\",\"side\":\"BUY\",\"lots\":0.4,\"pnl\":5.5},{\"symbol\":\"EURUSD\",\"side\":\"SELL\",\"lots\":0.2,\"pnl\":-1.25}]}";
        OpenPositions.Pos h = OpenPositions.fromPayload(hedge).find("EURUSD");
        eq("hedge lots", h.lots, 0.6);
        eq("hedge net pnl", h.pnl, 4.25);

        // Render cache signature changes when the P/L changes.
        OpenPositions.Pos d2 = OpenPositions.fromPayload(payload.replace("-710.3", "-700.1")).find("DOW");
        eq("key changes with pnl", d.key().equals(d2.key()), false);

        // Empty and bad payloads.
        eq("empty payload", OpenPositions.fromPayload(null).list.size(), 0);
        eq("bad payload", OpenPositions.fromPayload("not json").list.size(), 0);
        eq("no positions array", OpenPositions.fromPayload("{\"ok\":true}").list.size(), 0);

        System.out.println(fails == 0 ? "OpenPositionsJvmTest PASS (" + checks + " checks)" : "OpenPositionsJvmTest FAIL " + fails + "/" + checks);
        System.exit(fails == 0 ? 0 : 1);
    }
}
