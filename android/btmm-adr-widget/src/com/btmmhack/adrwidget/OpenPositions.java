package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * v3.73: open E8 SIM positions for the P/L line of the Pair Chart and MM Cycle
 * Guide widgets. Data: GET /api/open-positions (read only, one
 * e8_positions_list call on the phone server, cached 15 s). Each row carries
 * the E8 live profit or loss (pnl) of the open trade.
 *
 * No Android imports here, so OpenPositionsJvmTest can check parsing, symbol
 * matching and the P/L text beside json.jar.
 */
final class OpenPositions {
    private OpenPositions() {}

    /** One open position row of the active E8 account. */
    static final class Pos {
        String symbol = "";
        String side = "";
        double lots = 0;
        Double pnl = null;
        Double entryPrice = null;
        Double markPrice = null;

        /** Short signature for the widget render cache / redraw check. */
        String key() {
            return canonical(symbol) + ":" + side + ":" + lots + ":" + pnl + ":" + markPrice;
        }
    }

    /** Saved model of the last GET /api/open-positions reply. */
    static final class Model {
        List<Pos> list = new ArrayList<>();
        long at = 0;
        String error = "";

        /** Open position of one widget pair (null when the pair has no open trade). */
        Pos find(String e8) {
            if (e8 == null) return null;
            String want = canonical(e8);
            if (want.length() == 0) return null;
            Pos hit = null;
            for (Pos p : list) {
                if (!canonical(p.symbol).equals(want)) continue;
                if (hit == null) {
                    hit = new Pos();
                    hit.symbol = p.symbol;
                    hit.side = p.side;
                    hit.entryPrice = p.entryPrice;
                    hit.markPrice = p.markPrice;
                    hit.pnl = p.pnl;
                    hit.lots = p.lots;
                    continue;
                }
                // Hedged rows on one symbol: show the net live P/L and the total lots.
                hit.lots = Math.round((hit.lots + p.lots) * 10000.0) / 10000.0;
                if (hit.pnl != null || p.pnl != null) hit.pnl = (hit.pnl != null ? hit.pnl : 0) + (p.pnl != null ? p.pnl : 0);
            }
            return hit;
        }
    }

    /** Parse a saved GET /api/open-positions reply (empty model on bad or missing text). */
    static Model fromPayload(String raw) {
        Model m = new Model();
        if (raw == null || raw.length() == 0) return m;
        try {
            JSONObject o = new JSONObject(raw);
            m.at = o.optLong("at", 0L);
            m.error = o.optString("error", "");
            JSONArray arr = o.optJSONArray("positions");
            if (arr == null) return m;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject r = arr.optJSONObject(i);
                if (r == null) continue;
                Pos p = new Pos();
                p.symbol = r.optString("symbol", "");
                p.side = r.optString("side", "").toUpperCase(Locale.US);
                p.lots = r.optDouble("lots", 0);
                p.pnl = optDouble(r, "pnl");
                p.entryPrice = optDouble(r, "entryPrice");
                p.markPrice = optDouble(r, "markPrice");
                if (p.symbol.length() > 0) m.list.add(p);
            }
        } catch (Exception ignored) {
        }
        return m;
    }

    private static Double optDouble(JSONObject o, String key) {
        if (!o.has(key) || o.isNull(key)) return null;
        double v = o.optDouble(key, Double.NaN);
        return Double.isNaN(v) || Double.isInfinite(v) ? null : v;
    }

    /** Normalized pair key: uppercase letters and digits only (US 30 -> US30, GBP/USD -> GBPUSD). */
    static String norm(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder();
        String u = s.toUpperCase(Locale.US);
        for (int i = 0; i < u.length(); i++) {
            char ch = u.charAt(i);
            if ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9')) b.append(ch);
        }
        return b.toString();
    }

    /** E8 code of a pair name or alias, so a position symbol matches its widget pair (US 30 -> DOW). */
    static String canonical(String s) {
        String n = norm(s);
        if (n.equals("US30") || n.equals("DOWJONES") || n.equals("DOW30")) return "DOW";
        if (n.equals("NAS100") || n.equals("USTECH100") || n.equals("USTEC") || n.equals("NASDAQ100")) return "NSDQ";
        if (n.equals("US500") || n.equals("SPX500")) return "SP";
        if (n.equals("JP225") || n.equals("JPN225")) return "NIKKEI";
        if (n.equals("GER30") || n.equals("GER40") || n.equals("DE30") || n.equals("DE40") || n.equals("DAX40")) return "DAX";
        if (n.equals("AUS200")) return "ASX";
        if (n.equals("USOIL") || n.equals("CRUDE") || n.equals("XTIUSD")) return "WTI";
        if (n.equals("UKOIL") || n.equals("XBRUSD")) return "BRENT";
        return n;
    }

    /** "+$12.40", "-$710.30", "$0.00"; an em dash when E8 gave no P/L. */
    static String money(Double pnl) {
        if (pnl == null || Double.isNaN(pnl) || Double.isInfinite(pnl)) return "\u2014";
        double v = pnl;
        String abs = String.format(Locale.US, "%,.2f", Math.abs(v));
        if (Math.abs(v) < 0.005) return "$0.00";
        return (v > 0 ? "+$" : "-$") + abs;
    }

    /** 2 -> "2", 0.5 -> "0.5", 0.25 -> "0.25". */
    static String lots(double v) {
        if (Math.abs(v - Math.rint(v)) < 0.005) return String.valueOf((long) Math.rint(v));
        String s = String.format(Locale.US, "%.2f", v);
        if (s.endsWith("0")) s = s.substring(0, s.length() - 1);
        return s;
    }

    /** Full card line: "TRADE SELL 2 \u00b7 P/L -$710.30". */
    static String fullText(Pos p) {
        if (p == null) return "";
        String side = p.side == null ? "" : p.side.toUpperCase(Locale.US);
        String s = side.length() > 0 ? "TRADE " + side + " " + lots(p.lots) : "TRADE";
        return s + " \u00b7 P/L " + money(p.pnl);
    }

    /** Mini card line: "P/L -$710.30". */
    static String miniText(Pos p) {
        return p == null ? "" : "P/L " + money(p.pnl);
    }

    /** Floating screen tab line (v3.74): "-$660.30" / "+$125.40" / "$0.00". */
    static String tabText(Pos p) {
        return p == null ? "" : money(p.pnl);
    }

    /** 1 = profit (green), -1 = loss (red), 0 = flat or no value. */
    static int tone(Pos p) {
        if (p == null || p.pnl == null || Double.isNaN(p.pnl)) return 0;
        if (p.pnl > 0.004) return 1;
        if (p.pnl < -0.004) return -1;
        return 0;
    }

    /** Text color of the P/L line for the dark violet theme (white = false) or the white theme. */
    static int color(int tone, boolean white) {
        if (tone > 0) return white ? WidgetTheme.GREEN : 0xFF34D399;
        if (tone < 0) return white ? WidgetTheme.RED : 0xFFF43F5E;
        return white ? WidgetTheme.DIM : 0xFFA79FC8;
    }
}
