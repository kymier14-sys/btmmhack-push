package com.btmmhack.adrwidget;

import java.util.List;

/**
 * JVM checks for ChartOrders (v3.81: E8 SIM order dots on the Pair Chart cards).
 * Run beside json.jar, no Android needed.
 */
public class ChartOrdersJvmTest {
    static int failed = 0;
    static int n = 0;

    static void eq(String name, Object got, Object want) {
        n++;
        boolean c = want == null ? got == null : want.equals(got);
        if (!c) {
            failed++;
            System.out.println("FAIL " + name + " got=" + got + " want=" + want);
        }
    }

    public static void main(String[] args) {
        String payload = "{\"ok\":true,\"at\":1798590000,\"dayStart\":1798501200,\"account\":\"2c8a\",\"error\":\"\",\"pairs\":{"
                + "\"DOW\":[{\"k\":\"o\",\"p\":50462.76},{\"k\":\"o\",\"p\":50353.11},{\"k\":\"t\",\"p\":50393.08},{\"k\":\"o\",\"p\":50447.28}],"
                + "\"BTCUSD\":[{\"k\":\"o\",\"p\":47880.97}],"
                + "\"XAUUSD\":[{\"k\":\"s\",\"p\":50500},{\"k\":\"z\",\"p\":123},{\"k\":\"t\",\"p\":0},{\"k\":\"t\",\"p\":\"bad\"}]}}";
        ChartOrders.Model m = ChartOrders.fromPayload(payload);
        eq("at, dayStart, error", m.at + "|" + m.dayStart + "|" + m.error, "1798590000|1798501200|");
        List<ChartOrders.Dot> dow = m.forPair("DOW");
        eq("DOW: 4 dots", dow.size(), 4);
        eq("DOW dot 0", dow.get(0).key(), "o:50353.11");
        eq("DOW dot 1", dow.get(1).key(), "t:50393.08");
        eq("DOW dot 2", dow.get(2).key(), "o:50447.28");
        eq("DOW dot 3", dow.get(3).key(), "o:50462.76");
        eq("alias US30 -> DOW dots", m.forPair("US30").size(), 4);
        eq("alias US 30 -> DOW dots", m.forPair("US 30").size(), 4);
        eq("BTCUSD: 1 order dot", ChartOrders.key(m.forPair("BTCUSD")), "o:47880.97");
        eq("XAUUSD: unknown kind -> o, zero / bad price skipped, sorted", ChartOrders.key(m.forPair("XAUUSD")), "o:123.0,s:50500.0");
        eq("unknown pair -> empty", m.forPair("EURUSD").size(), 0);
        eq("null pair -> empty", m.forPair(null).size(), 0);
        eq("key of DOW dots", ChartOrders.key(dow), "o:50353.11,t:50393.08,o:50447.28,o:50462.76");
        eq("key of empty lists", ChartOrders.key(null) + "|" + ChartOrders.key(new java.util.ArrayList<ChartOrders.Dot>()), "|");
        eq("null payload -> empty model", ChartOrders.fromPayload(null).forPair("DOW").size(), 0);
        eq("bad json -> empty model", ChartOrders.fromPayload("{not json").forPair("DOW").size(), 0);
        eq("no pairs -> empty model", ChartOrders.fromPayload("{\"ok\":true}").forPair("DOW").size(), 0);
        eq("error reply -> empty model + error", ChartOrders.fromPayload("{\"ok\":true,\"pairs\":{},\"error\":\"E8 is not ready\"}").error, "E8 is not ready");
        eq("pair with only bad dots is skipped", ChartOrders.fromPayload("{\"pairs\":{\"DOW\":[{\"k\":\"o\",\"p\":-1}]}}").forPair("DOW").size(), 0);
        eq("repeat forPair key is stable", ChartOrders.key(m.forPair("DOW")), ChartOrders.key(dow));
        System.out.println(failed == 0 ? "ChartOrdersJvmTest: " + n + " checks PASS" : "ChartOrdersJvmTest: " + failed + "/" + n + " FAILED");
        if (failed != 0) System.exit(1);
    }
}
