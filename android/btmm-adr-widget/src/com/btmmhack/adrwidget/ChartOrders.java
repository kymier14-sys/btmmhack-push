package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * v3.81: E8 SIM order dots on the Pair Chart widget cards. Data: GET
 * /api/chart-orders (read only: open position entries, working orders and
 * today's filled orders of the active E8 account). Each dot is a price on
 * the right edge of the plot: k = "o" order, "s" stop loss, "t" take profit.
 *
 * No Android imports here, so ChartOrdersJvmTest can check parsing, pair
 * matching and the signature beside json.jar.
 */
final class ChartOrders {
    private ChartOrders() {}

    /** One price dot of one E8 symbol. */
    static final class Dot {
        char kind = 'o'; // 'o' order / fill, 's' stop loss, 't' take profit
        double price = 0;

        Dot() {}

        Dot(char kind, double price) {
            this.kind = kind;
            this.price = price;
        }

        /** Short signature for the widget render cache / redraw check. */
        String key() {
            return kind + ":" + price;
        }
    }

    /** Saved model of the last GET /api/chart-orders reply. */
    static final class Model {
        long at = 0;
        long dayStart = 0;
        String error = "";
        final List<String> symbols = new ArrayList<String>();
        final List<List<Dot>> dots = new ArrayList<List<Dot>>();

        /** Dots of one widget pair (E8 code or alias), empty when the pair has none. */
        List<Dot> forPair(String e8) {
            if (e8 == null) return Collections.emptyList();
            String want = OpenPositions.canonical(e8);
            if (want.length() == 0) return Collections.emptyList();
            for (int i = 0; i < symbols.size(); i++) {
                if (!OpenPositions.canonical(symbols.get(i)).equals(want)) continue;
                List<Dot> d = dots.get(i);
                return d == null ? Collections.<Dot>emptyList() : d;
            }
            return Collections.emptyList();
        }
    }

    /** Parse a saved GET /api/chart-orders reply (empty model on bad or missing text). */
    static Model fromPayload(String raw) {
        Model m = new Model();
        if (raw == null || raw.length() == 0) return m;
        try {
            JSONObject o = new JSONObject(raw);
            m.at = o.optLong("at", 0L);
            m.dayStart = o.optLong("dayStart", 0L);
            m.error = o.optString("error", "");
            JSONObject pairs = o.optJSONObject("pairs");
            if (pairs == null) return m;
            JSONArray names = pairs.names();
            if (names == null) return m;
            for (int i = 0; i < names.length(); i++) {
                String sym = names.optString(i, "").toUpperCase(Locale.US);
                JSONArray arr = pairs.optJSONArray(names.optString(i, ""));
                if (sym.length() == 0 || arr == null) continue;
                List<Dot> list = new ArrayList<Dot>();
                for (int j = 0; j < arr.length(); j++) {
                    JSONObject d = arr.optJSONObject(j);
                    if (d == null) continue;
                    double p = d.optDouble("p", Double.NaN);
                    if (Double.isNaN(p) || Double.isInfinite(p) || !(p > 0)) continue;
                    String k = d.optString("k", "o").toLowerCase(Locale.US);
                    char kind = k.equals("s") ? 's' : (k.equals("t") ? 't' : 'o');
                    list.add(new Dot(kind, p));
                }
                if (list.isEmpty()) continue;
                sortByPrice(list);
                m.symbols.add(sym);
                m.dots.add(list);
            }
        } catch (Exception ignored) {
        }
        return m;
    }

    /** Insertion sort by price, then kind (the list is tiny: a few dots per pair). */
    private static void sortByPrice(List<Dot> list) {
        for (int i = 1; i < list.size(); i++) {
            Dot d = list.get(i);
            int j = i;
            while (j > 0 && before(d, list.get(j - 1))) {
                list.set(j, list.get(j - 1));
                j--;
            }
            list.set(j, d);
        }
    }

    private static boolean before(Dot a, Dot b) {
        if (a.price != b.price) return a.price < b.price;
        return a.kind < b.kind;
    }

    /** Stable text signature of one pair's dots (part of the widget render signature). */
    static String key(List<Dot> list) {
        if (list == null || list.isEmpty()) return "";
        StringBuilder b = new StringBuilder();
        for (Dot d : list) {
            if (d == null) continue;
            if (b.length() > 0) b.append(',');
            b.append(d.kind).append(':').append(d.price);
        }
        return b.toString();
    }
}
