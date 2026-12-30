package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * AI Desk TRADE panel (v3.52, build 1; build 2 v3.57): pure helpers, no
 * Android view or Context use here, so desktop JVM tests (TradePanelJvmTest)
 * can check them beside json.jar. Holds the view model from GET
 * /api/trade-panel (watch rows, attempts, working orders, open positions,
 * actions), client request ids, lots and price validation, order types
 * (market / limit / stop), pips / R:R math, order / cancel / close / close all
 * JSON, confirm / result sheet text and the late-reply guard. Manual orders
 * and position actions on the E8 SIM account only. Not financial advice.
 */
final class TradePanel {
    static final double MIN_LOTS = 0.01;
    static final double MAX_LOTS = 5.00;
    static final double LOT_STEP = 0.01;
    static final double MIN_DAILY_ROOM_PCT = 2.0;
    static final int LOTS_MAX_CHARS = 4;
    static final int PRICE_MAX_CHARS = 10;
    static final int NOTE_MAX = 240;

    // Screens inside MODE_TRADE.
    static final String SCREEN_LOADING = "loading";
    static final String SCREEN_TICKET = "ticket";
    static final String SCREEN_PAIR = "pair";
    static final String SCREEN_ARM = "arm";
    static final String SCREEN_CONFIRM = "confirm";
    static final String SCREEN_SENDING = "sending";
    static final String SCREEN_RESULT = "result";
    // Build 2 screens.
    static final String SCREEN_ORDERS = "orders";
    static final String SCREEN_POSITIONS = "positions";
    static final String SCREEN_ACTION_CONFIRM = "action_confirm";
    static final String SCREEN_ACTION_SENDING = "action_sending";
    static final String SCREEN_ACTION_RESULT = "action_result";

    // Attempt status values from the server.
    static final String ST_PLACING = "placing";
    static final String ST_FILLED = "filled";
    static final String ST_ACCEPTED = "accepted";
    static final String ST_REJECTED = "rejected";
    static final String ST_UNKNOWN = "unknown";

    // Order types (ticket switch, server orderType).
    static final String ORDER_TYPE_MARKET = "MARKET";
    static final String ORDER_TYPE_LIMIT = "LIMIT";
    static final String ORDER_TYPE_STOP = "STOP";

    // Action kinds and statuses (server actions[]).
    static final String ACT_CANCEL = "cancel";
    static final String ACT_CLOSE = "close";
    static final String ACT_CLOSE_ALL = "close_all";
    static final String AST_SENDING = "sending";
    static final String AST_DONE = "done";

    static final String KILL_MSG = "Kill switch is OFF: turn it ON on the home screen widget.";
    static final String OFF_MSG = "Trading is OFF. Tap OFF to turn it on.";
    static final String SIM_ONLY_MSG = "SIM only in this build.";
    static final String NO_ACCOUNT_MSG = "No active account in Trade Plan.";
    static final String NO_QUOTE_MSG = "No live quote";
    static final String LOTS_ERR = "Lots must be 0.01 to 5.00";
    static final String UNKNOWN_TEXT = "E8 did not answer in time, or the status is not known. Check E8 before you try again.";

    // App prefs keys (Api.prefs).
    static final String PREF_PAIR = "trade_pair";
    static final String PREF_LOTS = "trade_lots";
    static final String PREF_TYPE = "trade_type";

    private TradePanel() {}

    // ---------- view model ----------

    static final class View {
        boolean ok;
        long now;
        boolean enabled;
        boolean killOff;
        boolean simOnly = true;
        String reason = "";
        Account account;
        Limits limits;
        final List<WatchRow> watch = new ArrayList<>();
        final List<Attempt> attempts = new ArrayList<>();
        final List<WorkingOrder> orders = new ArrayList<>();
        final List<PositionRow> positions = new ArrayList<>();
        final List<TradeAction> actions = new ArrayList<>();
        String workingErr = "";
        String positionsErr = "";
    }

    static final class Account {
        String name = "";
        String kind = "";
        String status = "";
        Double balance;
        Double equity;
        String currency = "";
    }

    static final class Limits {
        Double dailyRoomPct;
        Double totalRoomPct;
        Double maxDailyLossPct;
        Double maxTotalLossPct;
        boolean breached;
        int positionsCount;
        double minLots = MIN_LOTS;
        double maxLots = MAX_LOTS;
        double minDailyRoomPct = MIN_DAILY_ROOM_PCT;
    }

    static final class WatchRow {
        String e8 = "";
        String name = "";
        double pip = 1.0;
        int prec = 2;
        Double bid;
        Double ask;
        boolean live;
        Boolean marketOpen;
        String nextOpenLabel = "";
    }

    static final class Attempt {
        String clientOrderId = "";
        String accountName = "";
        String symbol = "";
        String side = "";
        double lots;
        Double sl;
        Double tp;
        String status = ST_UNKNOWN;
        String orderId = "";
        Double fillPrice;
        String e8Status = "";
        String msg = "";
        long at;
        long updatedAt;
        // Build 2: market (default) | limit | stop, and the limit / stop price.
        String orderType = "market";
        Double price;
    }

    /** One working order (PENDING or VALIDATED) from the view's working list. */
    static final class WorkingOrder {
        String id = "";
        String symbol = "";
        String side = "";
        String orderType = "";
        double amount;
        Double price;
        String status = "";
        String kind = "ORDER";
        String clientOrderId = "";
        long createdAt;
    }

    /** One open position from the view's positions list. */
    static final class PositionRow {
        String symbol = "";
        String side = "";
        double lots;
        Double entryPrice;
        Double markPrice;
        Double pnl;
        Double margin;
        Double leverage;
    }

    /** One cancel / close / close_all action from the server (actions[] or a reply). */
    static final class TradeAction {
        String clientOrderId = "";
        String kind = "";
        String accountName = "";
        String orderId = "";
        String symbol = "";
        String side = "";
        double lots;
        String orderType = "";
        Double price;
        String status = ST_UNKNOWN;
        String msg = "";
        long at;
        long updatedAt;
        // Local only (not from the server): number of positions for close_all headlines.
        int count;
    }

    static final class Confirm {
        String clientOrderId = "";
        String side = "";
        String symbol = "";
        String lotsText = "";
        double lots;
        String accountName = "";
        double bid;
        double ask;
        boolean slSet;
        double sl;
        boolean tpSet;
        double tp;
        double pip = 1.0;
        int prec = 2;
        long nowSec;
        String refName = "";
        // Build 2: MARKET | LIMIT | STOP and the limit / stop price.
        String orderType = ORDER_TYPE_MARKET;
        boolean priceSet;
        double priceValue;
    }

    /** Confirm sheet data for one cancel, close or close_all action. */
    static final class ActionConfirm {
        String kind = "";
        String clientOrderId = "";
        String accountName = "";
        String symbol = "";
        String side = "";
        double lots;
        String orderType = "";
        Double price;
        String orderId = "";
        int protectiveCount;
        int positionCount;
        int prec = 2;
    }

    private static String str(JSONObject o, String k, String def) {
        if (o == null || !o.has(k) || o.isNull(k)) return def;
        return o.optString(k, def);
    }

    private static Double num(JSONObject o, String k) {
        if (o == null || !o.has(k) || o.isNull(k)) return null;
        double v = o.optDouble(k, Double.NaN);
        return Double.isNaN(v) || Double.isInfinite(v) ? null : v;
    }

    static WatchRow parseRow(JSONObject r) {
        WatchRow w = new WatchRow();
        if (r == null) return w;
        w.e8 = str(r, "e8", "");
        w.name = str(r, "name", w.e8);
        if (w.name.length() == 0) w.name = w.e8;
        double pip = r.optDouble("pip", 1.0);
        w.pip = pip > 0 ? pip : 1.0;
        w.prec = Math.max(0, Math.min(8, r.optInt("prec", 2)));
        w.bid = num(r, "bid");
        w.ask = num(r, "ask");
        w.live = r.optBoolean("live", false);
        if (r.has("marketOpen") && !r.isNull("marketOpen")) w.marketOpen = Boolean.valueOf(r.optBoolean("marketOpen", false));
        w.nextOpenLabel = str(r, "nextOpenLabel", "");
        return w;
    }

    static Attempt parseAttempt(JSONObject a) {
        Attempt t = new Attempt();
        if (a == null) return t;
        t.clientOrderId = str(a, "clientOrderId", "");
        t.accountName = str(a, "accountName", "");
        t.symbol = str(a, "symbol", "");
        t.side = str(a, "side", "");
        double lots = a.optDouble("lots", 0.0);
        t.lots = Double.isNaN(lots) ? 0.0 : lots;
        t.sl = num(a, "sl");
        t.tp = num(a, "tp");
        String st = str(a, "status", ST_UNKNOWN);
        t.status = st.length() == 0 ? ST_UNKNOWN : st;
        t.orderId = str(a, "orderId", "");
        t.fillPrice = num(a, "fillPrice");
        t.e8Status = str(a, "e8Status", "");
        t.msg = str(a, "msg", "");
        t.at = a.optLong("at", 0L);
        t.updatedAt = a.optLong("updatedAt", t.at);
        t.orderType = typeLower(str(a, "orderType", "market"));
        t.price = num(a, "price");
        return t;
    }

    static WorkingOrder parseWorkingOrder(JSONObject o) {
        WorkingOrder w = new WorkingOrder();
        if (o == null) return w;
        w.id = str(o, "id", "");
        w.symbol = str(o, "symbol", "");
        w.side = str(o, "side", "");
        w.orderType = str(o, "orderType", "");
        double amt = o.optDouble("amount", 0.0);
        w.amount = Double.isNaN(amt) ? 0.0 : amt;
        w.price = num(o, "price");
        w.status = str(o, "status", "");
        String k = str(o, "kind", "ORDER");
        w.kind = k.length() == 0 ? "ORDER" : k.toUpperCase(Locale.US);
        w.clientOrderId = str(o, "clientOrderId", "");
        w.createdAt = o.optLong("createdAt", 0L);
        return w;
    }

    static PositionRow parsePositionRow(JSONObject o) {
        PositionRow p = new PositionRow();
        if (o == null) return p;
        p.symbol = str(o, "symbol", "");
        String sd = str(o, "side", "");
        p.side = sd.toUpperCase(Locale.US);
        double l = o.optDouble("lots", 0.0);
        p.lots = Double.isNaN(l) ? 0.0 : l;
        p.entryPrice = num(o, "entryPrice");
        p.markPrice = num(o, "markPrice");
        p.pnl = num(o, "pnl");
        p.margin = num(o, "margin");
        p.leverage = num(o, "leverage");
        return p;
    }

    static TradeAction parseTradeAction(JSONObject o) {
        TradeAction a = new TradeAction();
        if (o == null) return a;
        a.clientOrderId = str(o, "clientOrderId", "");
        a.kind = str(o, "kind", "");
        a.accountName = str(o, "accountName", "");
        a.orderId = str(o, "orderId", "");
        a.symbol = str(o, "symbol", "");
        a.side = str(o, "side", "");
        double l = o.optDouble("lots", 0.0);
        a.lots = Double.isNaN(l) ? 0.0 : l;
        a.orderType = str(o, "orderType", "");
        a.price = num(o, "price");
        String st = str(o, "status", ST_UNKNOWN);
        a.status = st.length() == 0 ? ST_UNKNOWN : st;
        a.msg = str(o, "msg", "");
        a.at = o.optLong("at", 0L);
        a.updatedAt = o.optLong("updatedAt", a.at);
        return a;
    }

    /** Parse GET /api/trade-panel or an order / action reply (view fields at top level). Null when not ok. */
    static View parseView(String json) {
        if (json == null || json.length() == 0) return null;
        try {
            JSONObject o = new JSONObject(json);
            if (!o.optBoolean("ok", false)) return null;
            View v = new View();
            v.ok = true;
            v.now = o.optLong("now", 0L);
            v.enabled = o.optBoolean("enabled", false);
            v.killOff = o.optBoolean("killOff", false);
            v.simOnly = o.optBoolean("simOnly", true);
            v.reason = str(o, "reason", "");
            JSONObject ac = o.optJSONObject("account");
            if (ac != null) {
                Account a = new Account();
                a.name = str(ac, "name", "");
                a.kind = str(ac, "kind", "");
                a.status = str(ac, "status", "");
                a.balance = num(ac, "balance");
                a.equity = num(ac, "equity");
                a.currency = str(ac, "currency", "");
                v.account = a;
            }
            JSONObject lj = o.optJSONObject("limits");
            if (lj != null) {
                Limits l = new Limits();
                l.dailyRoomPct = num(lj, "dailyRoomPct");
                l.totalRoomPct = num(lj, "totalRoomPct");
                l.maxDailyLossPct = num(lj, "maxDailyLossPct");
                l.maxTotalLossPct = num(lj, "maxTotalLossPct");
                l.breached = lj.optBoolean("breached", false);
                l.positionsCount = lj.optInt("positionsCount", 0);
                double mn = lj.optDouble("minLots", MIN_LOTS);
                double mx = lj.optDouble("maxLots", MAX_LOTS);
                double mr = lj.optDouble("minDailyRoomPct", MIN_DAILY_ROOM_PCT);
                l.minLots = !Double.isNaN(mn) && mn > 0 ? mn : MIN_LOTS;
                l.maxLots = !Double.isNaN(mx) && mx > 0 ? mx : MAX_LOTS;
                l.minDailyRoomPct = !Double.isNaN(mr) && mr > 0 ? mr : MIN_DAILY_ROOM_PCT;
                v.limits = l;
            }
            JSONArray wa = o.optJSONArray("watch");
            if (wa != null) {
                for (int i = 0; i < wa.length(); i++) {
                    JSONObject r = wa.optJSONObject(i);
                    if (r != null) v.watch.add(parseRow(r));
                }
            }
            JSONArray aa = o.optJSONArray("attempts");
            if (aa != null) {
                for (int i = 0; i < aa.length(); i++) {
                    JSONObject r = aa.optJSONObject(i);
                    if (r != null) v.attempts.add(parseAttempt(r));
                }
            }
            JSONArray wk = o.optJSONArray("working");
            if (wk != null) {
                for (int i = 0; i < wk.length(); i++) {
                    JSONObject r = wk.optJSONObject(i);
                    if (r != null) v.orders.add(parseWorkingOrder(r));
                }
            }
            JSONArray po = o.optJSONArray("positions");
            if (po != null) {
                for (int i = 0; i < po.length(); i++) {
                    JSONObject r = po.optJSONObject(i);
                    if (r != null) v.positions.add(parsePositionRow(r));
                }
            }
            JSONArray ax = o.optJSONArray("actions");
            if (ax != null) {
                for (int i = 0; i < ax.length(); i++) {
                    JSONObject r = ax.optJSONObject(i);
                    if (r != null) v.actions.add(parseTradeAction(r));
                }
            }
            v.workingErr = str(o, "workingErr", "");
            v.positionsErr = str(o, "positionsErr", "");
            return v;
        } catch (Exception e) {
            return null;
        }
    }

    /** Parse the attempt object of an order / reconcile reply; null when absent. */
    static Attempt parseReplyAttempt(String json) {
        if (json == null || json.length() == 0) return null;
        try {
            JSONObject o = new JSONObject(json);
            JSONObject a = o.optJSONObject("attempt");
            return a == null ? null : parseAttempt(a);
        } catch (Exception e) {
            return null;
        }
    }

    /** Parse the action object of a cancel / close / close_all / reconcile reply; null when absent. */
    static TradeAction parseReplyAction(String json) {
        if (json == null || json.length() == 0) return null;
        try {
            JSONObject o = new JSONObject(json);
            JSONObject a = o.optJSONObject("action");
            return a == null ? null : parseTradeAction(a);
        } catch (Exception e) {
            return null;
        }
    }

    /** Parse the server error message from a 400/409/502 JSON reply, or null when the body is not that shape. */
    static String parseServerError(String json) {
        if (json == null || json.length() == 0) return null;
        try {
            JSONObject o = new JSONObject(json);
            if (o.optBoolean("ok", true)) return null;
            String e = str(o, "error", "");
            return e.length() == 0 ? "Request failed." : e;
        } catch (Exception e) {
            return null;
        }
    }

    // ---------- order ids ----------

    /** Client order id: btmm-&lt;base36 ms&gt;-&lt;4 hex&gt;, e.g. btmm-m4z1ab-7f3c. */
    static String clientOrderId(long nowMs, int rand) {
        return "btmm-" + Long.toString(Math.max(0L, nowMs), 36) + "-" + String.format(Locale.US, "%04x", rand & 0xffff);
    }

    // ---------- order types ----------

    /** "MARKET" (default), "LIMIT" or "STOP" from any case; anything else is MARKET. */
    static String normOrderType(String s) {
        if (s == null) return ORDER_TYPE_MARKET;
        String t = s.trim().toUpperCase(Locale.US);
        if (ORDER_TYPE_LIMIT.equals(t)) return ORDER_TYPE_LIMIT;
        if (ORDER_TYPE_STOP.equals(t)) return ORDER_TYPE_STOP;
        return ORDER_TYPE_MARKET;
    }

    /** Saved prefs value for the ticket type switch. */
    static String prefType(String s) {
        return normOrderType(s);
    }

    /** Server / attempt value: market | limit | stop (lower case). */
    static String typeLower(String s) {
        return normOrderType(s).toLowerCase(Locale.US);
    }

    static boolean isPendingType(String s) {
        String t = normOrderType(s);
        return ORDER_TYPE_LIMIT.equals(t) || ORDER_TYPE_STOP.equals(t);
    }

    // ---------- numbers, lots, prices ----------

    static boolean isNum(String s) {
        if (s == null) return false;
        String t = s.trim();
        if (t.length() == 0) return false;
        try {
            double v = Double.parseDouble(t);
            return !Double.isNaN(v) && !Double.isInfinite(v);
        } catch (Exception e) {
            return false;
        }
    }

    /** Valid lots 0.01..5.00 in steps of 0.01 (at most 2 decimals); NaN when invalid. */
    static double parseLots(String s) {
        if (s == null) return Double.NaN;
        String t = s.trim();
        if (!t.matches("^\\d+(\\.\\d{1,2})?$")) return Double.NaN;
        try {
            double v = Double.parseDouble(t);
            if (Double.isNaN(v) || Double.isInfinite(v)) return Double.NaN;
            if (v < MIN_LOTS - 1e-9 || v > MAX_LOTS + 1e-9) return Double.NaN;
            return v;
        } catch (Exception e) {
            return Double.NaN;
        }
    }

    /** Error text for the lots field, or null when valid. */
    static String lotsError(String lots) {
        return Double.isNaN(parseLots(lots)) ? LOTS_ERR : null;
    }

    static String fmtLots(double v) {
        return String.format(Locale.US, "%.2f", v);
    }

    /** 0.01 step on the lots text, clamped to 0.01..5.00 (no wrap). */
    static String stepLots(String text, int dir) {
        double v = parseLots(text);
        if (Double.isNaN(v)) v = MIN_LOTS;
        long cents = Math.round(v * 100.0) + (dir >= 0 ? 1L : -1L);
        long lo = Math.round(MIN_LOTS * 100.0);
        long hi = Math.round(MAX_LOTS * 100.0);
        if (cents < lo) cents = lo;
        if (cents > hi) cents = hi;
        return fmtLots(cents / 100.0);
    }

    /** Price > 0 (digits plus one dot); NaN when empty or invalid. */
    static double parsePrice(String s) {
        if (s == null) return Double.NaN;
        String t = s.trim();
        if (!t.matches("^\\d+(\\.\\d+)?$")) return Double.NaN;
        try {
            double v = Double.parseDouble(t);
            if (Double.isNaN(v) || Double.isInfinite(v) || v <= 0) return Double.NaN;
            return v;
        } catch (Exception e) {
            return Double.NaN;
        }
    }

    /**
     * Keypad input: digits 0-9, one dot, DEL; max length. A dot on an empty
     * field starts "0.". Lots use max 4 chars, prices max 10 chars.
     */
    static String keyTap(String cur, String key, int maxChars) {
        if (cur == null) cur = "";
        if (key == null || key.length() == 0) return cur;
        if ("DEL".equals(key)) return cur.length() > 0 ? cur.substring(0, cur.length() - 1) : "";
        if (".".equals(key)) {
            if (cur.indexOf('.') >= 0 || cur.length() >= maxChars) return cur;
            return cur.length() == 0 ? "0." : cur + ".";
        }
        if (key.length() == 1 && key.charAt(0) >= '0' && key.charAt(0) <= '9') {
            if (cur.length() >= maxChars) return cur;
            if ("0".equals(cur)) return key;
            return cur + key;
        }
        return cur;
    }

    static int maxCharsFor(String field) {
        return "lots".equals(field) ? LOTS_MAX_CHARS : PRICE_MAX_CHARS;
    }

    /** Last saved lots text when valid, else the 0.01 start value. */
    static String prefLots(String s) {
        return Double.isNaN(parseLots(s)) ? "0.01" : s.trim();
    }

    /** Short price text for the narrow chips: as typed unless longer than maxChars, then trailing zeros / decimals drop. */
    static String shortPrice(String text, int maxChars) {
        if (text == null) return "";
        String t = text.trim();
        if (t.length() <= maxChars) return t;
        if (t.indexOf('.') >= 0) {
            t = t.replaceAll("0+$", "");
            if (t.endsWith(".")) t = t.substring(0, t.length() - 1);
            if (t.length() <= maxChars) return t;
            int dot = t.indexOf('.');
            while (t.length() > maxChars && dot >= 0 && t.length() - dot > 1) t = t.substring(0, t.length() - 1);
            if (t.endsWith(".")) t = t.substring(0, t.length() - 1);
        }
        return t.length() <= maxChars ? t : t.substring(0, maxChars);
    }

    /** Price with thousands separators and the pair precision, e.g. 49,951.20. */
    static String fmtPrice(double v, int prec) {
        if (Double.isNaN(v) || Double.isInfinite(v)) return "\u2014";
        int p = Math.max(0, Math.min(8, prec));
        StringBuilder pat = new StringBuilder("#,##0");
        if (p > 0) {
            pat.append('.');
            for (int i = 0; i < p; i++) pat.append('0');
        }
        DecimalFormat f = new DecimalFormat(pat.toString(), new DecimalFormatSymbols(Locale.US));
        return f.format(v);
    }

    static String fmtPct(Double pct) {
        if (pct == null || Double.isNaN(pct)) return "\u2014";
        return String.format(Locale.US, "%.2f%%", pct);
    }

    // ---------- quote, spread, SL / TP direction, pips, R:R ----------

    /** Ask - bid in pips, 1 decimal; null when the quote or pip is missing. */
    static Double spreadPips(Double bid, Double ask, double pip) {
        if (bid == null || ask == null || pip <= 0 || Double.isNaN(bid) || Double.isNaN(ask)) return null;
        double sp = (ask - bid) / pip;
        if (sp < 0) return null;
        return Math.round(sp * 10.0) / 10.0;
    }

    static String spreadText(Double bid, Double ask, double pip) {
        Double sp = spreadPips(bid, ask, pip);
        return sp == null ? "\u2014" : String.format(Locale.US, "%.1f", sp);
    }

    static String stopError(String side, String slText, Double bid, Double ask) {
        if (slText == null || slText.trim().length() == 0) return null;
        double v = parsePrice(slText);
        if (Double.isNaN(v)) return "Stop must be a number";
        if (bid == null || ask == null) return NO_QUOTE_MSG;
        if ("SELL".equals(side)) {
            if (v <= bid) return "Stop must be above the bid";
        } else {
            if (v >= ask) return "Stop must be below the ask";
        }
        return null;
    }

    static String targetError(String side, String tpText, Double bid, Double ask) {
        if (tpText == null || tpText.trim().length() == 0) return null;
        double v = parsePrice(tpText);
        if (Double.isNaN(v)) return "Target must be a number";
        if (bid == null || ask == null) return NO_QUOTE_MSG;
        if ("SELL".equals(side)) {
            if (v >= bid) return "Target must be below the bid";
        } else {
            if (v <= ask) return "Target must be above the ask";
        }
        return null;
    }

    /**
     * Limit / stop price error, or null when valid. MARKET → null. LIMIT: BUY
     * below the ask, SELL above the bid. STOP: BUY above the ask, SELL below
     * the bid.
     */
    static String priceError(String orderType, String side, String priceText, Double bid, Double ask) {
        String t = normOrderType(orderType);
        if (ORDER_TYPE_MARKET.equals(t)) return null;
        double v = parsePrice(priceText);
        if (Double.isNaN(v)) return "Price must be a number";
        if (bid == null || ask == null) return NO_QUOTE_MSG;
        boolean sell = "SELL".equals(side);
        if (ORDER_TYPE_LIMIT.equals(t)) {
            if (sell) {
                if (v <= bid) return "Limit sell must be above the bid";
            } else {
                if (v >= ask) return "Limit buy must be below the ask";
            }
            return null;
        }
        if (sell) {
            if (v >= bid) return "Stop sell must be below the bid";
        } else {
            if (v <= ask) return "Stop buy must be above the ask";
        }
        return null;
    }

    /**
     * Stop loss error with the order type: for LIMIT / STOP the stop is checked
     * against the order price (the entry), for MARKET against the bid / ask.
     */
    static String stopErrorT(String side, String slText, String orderType, String priceText, Double bid, Double ask) {
        if (slText == null || slText.trim().length() == 0) return null;
        if (!isPendingType(orderType)) return stopError(side, slText, bid, ask);
        double v = parsePrice(slText);
        if (Double.isNaN(v)) return "Stop must be a number";
        double p = parsePrice(priceText);
        if (Double.isNaN(p)) return "Enter the order price first";
        if ("SELL".equals(side)) {
            if (v <= p) return "Stop must be above the order price";
        } else {
            if (v >= p) return "Stop must be below the order price";
        }
        return null;
    }

    /**
     * Target error with the order type: for LIMIT / STOP the target is checked
     * against the order price (the entry), for MARKET against the bid / ask.
     */
    static String targetErrorT(String side, String tpText, String orderType, String priceText, Double bid, Double ask) {
        if (tpText == null || tpText.trim().length() == 0) return null;
        if (!isPendingType(orderType)) return targetError(side, tpText, bid, ask);
        double v = parsePrice(tpText);
        if (Double.isNaN(v)) return "Target must be a number";
        double p = parsePrice(priceText);
        if (Double.isNaN(p)) return "Enter the order price first";
        if ("SELL".equals(side)) {
            if (v >= p) return "Target must be below the order price";
        } else {
            if (v <= p) return "Target must be above the order price";
        }
        return null;
    }

    /** First error in lots, stop, target order (market); null when all valid. */
    static String fieldError(String side, String lots, String sl, String tp, Double bid, Double ask) {
        return fieldError(side, lots, ORDER_TYPE_MARKET, "", sl, tp, bid, ask);
    }

    /** First error in lots, price, stop, target order; null when all valid. */
    static String fieldError(String side, String lots, String orderType, String priceText, String sl, String tp, Double bid, Double ask) {
        String le = lotsError(lots);
        if (le != null) return le;
        String pe = priceError(orderType, side, priceText, bid, ask);
        if (pe != null) return pe;
        String se = stopErrorT(side, sl, orderType, priceText, bid, ask);
        if (se != null) return se;
        return targetErrorT(side, tp, orderType, priceText, bid, ask);
    }

    static double pipsBetween(double a, double b, double pip) {
        if (pip <= 0) return Double.NaN;
        return Math.abs(a - b) / pip;
    }

    static String fmtRatio(double targetPips, double stopPips) {
        if (stopPips <= 0 || targetPips <= 0) return "";
        double r = targetPips / stopPips;
        if (Math.abs(r - Math.rint(r)) < 0.005) return String.valueOf(Math.round(r));
        String s = String.format(Locale.US, "%.2f", r);
        if (s.indexOf('.') >= 0) {
            s = s.replaceAll("0+$", "");
            if (s.endsWith(".")) s = s.substring(0, s.length() - 1);
        }
        return s;
    }

    /**
     * Math line: "Stop N pips · Target M pips · R:R 1:x". With one field set
     * only its pips; with none "Stop OFF · Target OFF"; empty when no quote.
     * Stop and target pips are measured from the entry: the order price for
     * LIMIT / STOP, the ask (BUY) / bid (SELL) for MARKET; the ratio is target
     * pips / stop pips.
     */
    static String mathLine(String side, String sl, String tp, Double bid, Double ask, double pip) {
        return mathLine(side, ORDER_TYPE_MARKET, "", sl, tp, bid, ask, pip);
    }

    static String mathLine(String side, String orderType, String priceText, String sl, String tp, Double bid, Double ask, double pip) {
        boolean slSet = sl != null && sl.trim().length() > 0;
        boolean tpSet = tp != null && tp.trim().length() > 0;
        if (!slSet && !tpSet) return "Stop OFF \u00b7 Target OFF";
        Double ref;
        if (isPendingType(orderType)) {
            double p = parsePrice(priceText);
            ref = Double.isNaN(p) ? null : Double.valueOf(p);
        } else {
            ref = "SELL".equals(side) ? bid : ask;
        }
        if (ref == null || pip <= 0) return "";
        double slV = slSet ? parsePrice(sl) : Double.NaN;
        double tpV = tpSet ? parsePrice(tp) : Double.NaN;
        boolean slOk = slSet && !Double.isNaN(slV);
        boolean tpOk = tpSet && !Double.isNaN(tpV);
        if (!slOk && !tpOk) return "";
        double stopPips = slOk ? pipsBetween(ref, slV, pip) : Double.NaN;
        double targetPips = tpOk ? pipsBetween(ref, tpV, pip) : Double.NaN;
        StringBuilder b = new StringBuilder();
        if (slOk) b.append("Stop ").append(Math.round(stopPips)).append(" pips");
        if (tpOk) {
            if (b.length() > 0) b.append(" \u00b7 ");
            b.append("Target ").append(Math.round(targetPips)).append(" pips");
        }
        if (slOk && tpOk) {
            String r = fmtRatio(targetPips, stopPips);
            if (r.length() > 0) b.append(" \u00b7 R:R 1:").append(r);
        }
        return b.toString();
    }

    // ---------- view state helpers ----------

    /** Selected watch row: the saved pair when it is in the watch list, else the first watch pair. */
    static WatchRow activePair(View v, String pref) {
        if (v == null || v.watch.isEmpty()) return null;
        if (pref != null) {
            for (int i = 0; i < v.watch.size(); i++) {
                if (pref.equals(v.watch.get(i).e8)) return v.watch.get(i);
            }
        }
        return v.watch.get(0);
    }

    static boolean accountValid(View v) {
        if (v == null || v.account == null || v.limits == null) return false;
        if (!"SIM".equals(v.account.kind) || !"ACTIVE".equals(v.account.status)) return false;
        if (v.limits.breached) return false;
        if (v.limits.dailyRoomPct == null) return false;
        return v.limits.dailyRoomPct >= v.limits.minDailyRoomPct - 1e-9;
    }

    /** Trading chip text: "KILL" (kill switch OFF), "ON" or "OFF". */
    static String stateChip(View v) {
        if (v == null) return "OFF";
        if (v.killOff) return "KILL";
        return v.enabled ? "ON" : "OFF";
    }

    /** Reason the arm ON must be refused, or null when the account can be armed. */
    static String armRefuseReason(View v) {
        if (v == null) return "Server not reachable";
        if (v.killOff) return KILL_MSG;
        if (v.account == null) return v.reason != null && v.reason.length() > 0 ? v.reason : NO_ACCOUNT_MSG;
        if (!"SIM".equals(v.account.kind)) return SIM_ONLY_MSG;
        if (!"ACTIVE".equals(v.account.status)) return "Account is not ACTIVE.";
        if (v.limits == null) return v.reason != null && v.reason.length() > 0 ? v.reason : "E8 limits are not available.";
        if (v.limits.breached) return "Account limits breached.";
        if (v.limits.dailyRoomPct == null) return "Daily loss room is not available from E8.";
        if (v.limits.dailyRoomPct < v.limits.minDailyRoomPct - 1e-9) {
            return "Daily loss room is low: " + fmtPct(v.limits.dailyRoomPct) + " left (need " + fmtPct(v.limits.minDailyRoomPct) + ").";
        }
        return null;
    }

    static boolean canArm(View v) {
        return armRefuseReason(v) == null;
    }

    /**
     * Why BUY / SELL is not usable right now, or null when the base state is
     * fine: server reachable, view loaded, trading ON, kill switch ON, valid
     * SIM account, pair in the watch list, market open, live quote.
     */
    static String baseReason(View v, WatchRow row, String netErr) {
        if (netErr != null && netErr.length() > 0) {
            return netErr.startsWith("Server not reachable") ? netErr : "Server not reachable \u00b7 " + netErr;
        }
        if (v == null) return "Server not reachable";
        if (v.reason != null && v.reason.length() > 0) return v.reason;
        if (v.killOff) return KILL_MSG;
        if (!v.enabled) return OFF_MSG;
        if (!accountValid(v)) {
            String ar = armRefuseReason(v);
            return ar != null ? ar : NO_ACCOUNT_MSG;
        }
        if (row == null) return "Pair is not in the watch list.";
        if (row.marketOpen == null) return "Market state not available.";
        if (!row.marketOpen.booleanValue()) {
            String lbl = row.nextOpenLabel != null && row.nextOpenLabel.length() > 0 ? row.nextOpenLabel : "market is closed";
            return "Market closed: " + lbl;
        }
        if (!row.live || row.bid == null || row.ask == null) return NO_QUOTE_MSG;
        return null;
    }

    /** Amber strip text: a local action message first, then the base reason. Null = no strip. */
    static String stripReason(View v, WatchRow row, String netErr, String localErr) {
        if (localErr != null && localErr.length() > 0) return localErr;
        return baseReason(v, row, netErr);
    }

    /** True when a BUY/SELL tap can open the confirm sheet with these typed values (market). */
    static boolean canOpenConfirm(View v, WatchRow row, String netErr, String lots, String sl, String tp) {
        return firstConfirmError(v, row, netErr, lots, sl, tp) == null;
    }

    /** True when a BUY/SELL tap can open the confirm sheet with these typed values and order type. */
    static boolean canOpenConfirm(View v, WatchRow row, String netErr, String orderType, String price, String lots, String sl, String tp) {
        return firstConfirmError(v, row, netErr, orderType, price, lots, sl, tp) == null;
    }

    /** First blocking message for a BUY/SELL tap (base reason, lots, stop, target), or null (market). */
    static String firstConfirmError(View v, WatchRow row, String netErr, String lots, String sl, String tp) {
        return firstConfirmError(v, row, netErr, ORDER_TYPE_MARKET, "", lots, sl, tp);
    }

    /** First blocking message for a BUY/SELL tap (base reason, lots, price, stop, target), or null. */
    static String firstConfirmError(View v, WatchRow row, String netErr, String orderType, String price, String lots, String sl, String tp) {
        String base = baseReason(v, row, netErr);
        if (base != null) return base;
        return fieldError("BUY", lots, orderType, price, sl, tp, row == null ? null : row.bid, row == null ? null : row.ask);
    }

    // ---------- footer text ----------

    static String marketState(WatchRow row) {
        if (row == null || row.marketOpen == null) return "\u2014";
        return row.marketOpen.booleanValue() ? "OPEN" : "CLOSED";
    }

    /** "SIM-MXVC10Y1F1FC · OPEN · 17:12 ET" (always includes the SIM account number when known). */
    static String footerLine(View v, WatchRow row, long nowSec) {
        String name = v != null && v.account != null && v.account.name != null && v.account.name.length() > 0 ? v.account.name : "\u2014";
        return name + " \u00b7 " + marketState(row) + " \u00b7 " + AiDesk.etHHMM(nowSec) + " ET";
    }

    /** "Room 4.00% · Not financial advice." (Room — when unknown). */
    static String roomLine(View v) {
        String room = v != null && v.limits != null ? fmtPct(v.limits.dailyRoomPct) : "\u2014";
        return "Room " + room + " \u00b7 Not financial advice.";
    }

    static String lotsChip(String lots) {
        double v = parseLots(lots);
        return "LOTS " + (Double.isNaN(v) ? "0.01" : fmtLots(v));
    }

    static String slChip(String sl) {
        return "SL " + (sl == null || sl.trim().length() == 0 ? "OFF" : shortPrice(sl, 8));
    }

    static String tpChip(String tp) {
        return "TP " + (tp == null || tp.trim().length() == 0 ? "OFF" : shortPrice(tp, 8));
    }

    /** Field chip text for the limit / stop price: "PRICE 49500" or "PRICE —". */
    static String priceChip(String orderType, String priceText) {
        if (!isPendingType(orderType)) return "PRICE";
        return "PRICE " + (priceText == null || priceText.trim().length() == 0 ? "\u2014" : shortPrice(priceText, 8));
    }

    /** Bottom chip: "ORDERS 2" (0 when no view). */
    static String ordersChip(View v) {
        return "ORDERS " + (v == null ? 0 : v.orders.size());
    }

    /** Bottom chip: "POSITIONS 1" (0 when no view). */
    static String positionsChip(View v) {
        return "POSITIONS " + (v == null ? 0 : v.positions.size());
    }

    /**
     * Field chip / chevron tap result: "focus:lots" / "focus:price" / "focus:sl"
     * / "focus:tp" opens the order details pod with that field focused and the
     * keypad; "chevron" opens the pod with no focus, or closes it when already open.
     */
    static String podTapTarget(String chip, boolean formOpen) {
        if ("lots".equals(chip) || "price".equals(chip) || "sl".equals(chip) || "tp".equals(chip)) return "focus:" + chip;
        if ("chevron".equals(chip)) return formOpen ? "close" : "open";
        return "none";
    }

    // ---------- working orders and positions text ----------

    static String orderLine1(WorkingOrder o) {
        if (o == null) return "";
        String t = o.orderType == null || o.orderType.trim().length() == 0 ? "ORDER" : o.orderType.trim().toUpperCase(Locale.US);
        return o.side + " " + t + " " + fmtLots(o.amount) + " " + o.symbol;
    }

    /** "at 50,400.00 · SL" (price — when missing, ORDER when no kind). */
    static String orderLine2(WorkingOrder o, int prec) {
        if (o == null) return "";
        String price = o.price == null ? "\u2014" : fmtPrice(o.price, prec);
        String kind = o.kind == null || o.kind.length() == 0 ? "ORDER" : o.kind;
        return "at " + price + " \u00b7 " + kind;
    }

    static String positionLine1(PositionRow p) {
        if (p == null) return "";
        return p.symbol + " " + p.side + " " + fmtLots(p.lots);
    }

    /** "Entry 50,128.71 · Mark 48,394.95". */
    static String positionLine2(PositionRow p, int prec) {
        if (p == null) return "";
        String e = p.entryPrice == null ? "\u2014" : fmtPrice(p.entryPrice, prec);
        String m = p.markPrice == null ? "\u2014" : fmtPrice(p.markPrice, prec);
        return "Entry " + e + " \u00b7 Mark " + m;
    }

    /** "+346.75" / "-14.40" / "—". */
    static String pnlText(Double pnl) {
        if (pnl == null || Double.isNaN(pnl) || Double.isInfinite(pnl)) return "\u2014";
        return String.format(Locale.US, "%+.2f", pnl);
    }

    /** "green" (profit), "red" (loss) or "dim". */
    static String pnlTone(Double pnl) {
        if (pnl == null || Double.isNaN(pnl)) return "dim";
        if (pnl > 0) return "green";
        if (pnl < 0) return "red";
        return "dim";
    }

    // ---------- confirm sheet ----------

    /** Build 1 signature (market order). */
    static Confirm buildConfirm(String side, WatchRow row, String lotsText, String accountName, String slText, String tpText, long nowSec, String clientOrderId) {
        return buildConfirm(side, row, ORDER_TYPE_MARKET, "", lotsText, accountName, slText, tpText, nowSec, clientOrderId);
    }

    static Confirm buildConfirm(String side, WatchRow row, String orderType, String priceText, String lotsText, String accountName, String slText, String tpText, long nowSec, String clientOrderId) {
        Confirm c = new Confirm();
        c.clientOrderId = clientOrderId;
        c.side = side;
        c.symbol = row == null ? "" : row.e8;
        c.refName = row == null ? "" : row.name;
        c.pip = row == null ? 1.0 : row.pip;
        c.prec = row == null ? 2 : row.prec;
        c.bid = row != null && row.bid != null ? row.bid : Double.NaN;
        c.ask = row != null && row.ask != null ? row.ask : Double.NaN;
        c.accountName = accountName == null ? "" : accountName;
        double lv = parseLots(lotsText);
        c.lots = Double.isNaN(lv) ? 0.0 : lv;
        c.lotsText = Double.isNaN(lv) ? (lotsText == null ? "" : lotsText.trim()) : fmtLots(lv);
        double sv = parsePrice(slText);
        c.slSet = !Double.isNaN(sv);
        c.sl = c.slSet ? sv : 0.0;
        double tv = parsePrice(tpText);
        c.tpSet = !Double.isNaN(tv);
        c.tp = c.tpSet ? tv : 0.0;
        c.nowSec = nowSec;
        c.orderType = normOrderType(orderType);
        if (isPendingType(c.orderType)) {
            double pv = parsePrice(priceText);
            c.priceSet = !Double.isNaN(pv);
            c.priceValue = c.priceSet ? pv : 0.0;
        } else {
            c.priceSet = false;
            c.priceValue = 0.0;
        }
        return c;
    }

    static String confirmLabel(Confirm c) {
        return c == null ? "CONFIRM" : "CONFIRM " + c.side;
    }

    /** "Market · price at fill can change" / "Limit at 49,500.00" / "Stop at 51,000.00". */
    static String confirmTypeLine(Confirm c) {
        if (c == null) return "Market \u00b7 price at fill can change";
        String t = normOrderType(c.orderType);
        if (ORDER_TYPE_LIMIT.equals(t)) return "Limit at " + (c.priceSet ? fmtPrice(c.priceValue, c.prec) : "\u2014");
        if (ORDER_TYPE_STOP.equals(t)) return "Stop at " + (c.priceSet ? fmtPrice(c.priceValue, c.prec) : "\u2014");
        return "Market \u00b7 price at fill can change";
    }

    /** Entry reference for pips / R:R: the order price for LIMIT / STOP, else ask (BUY) / bid (SELL). */
    static Double confirmRef(Confirm c) {
        if (isPendingType(c.orderType) && c.priceSet) return Double.valueOf(c.priceValue);
        return "SELL".equals(c.side) ? (Double.isNaN(c.bid) ? null : c.bid) : (Double.isNaN(c.ask) ? null : c.ask);
    }

    static String quoteLine(Confirm c) {
        Double bid = Double.isNaN(c.bid) ? null : c.bid;
        Double ask = Double.isNaN(c.ask) ? null : c.ask;
        String q = (bid == null ? "\u2014" : fmtPrice(bid, c.prec)) + " / " + (ask == null ? "\u2014" : fmtPrice(ask, c.prec));
        return q + " \u00b7 " + AiDesk.etHHMM(c.nowSec) + " ET";
    }

    static String stopLine(Confirm c) {
        if (!c.slSet) return "OFF";
        Double ref = confirmRef(c);
        long p = ref == null ? 0 : Math.round(pipsBetween(ref, c.sl, c.pip));
        return fmtPrice(c.sl, c.prec) + "  (-" + p + " pips)";
    }

    static String targetLine(Confirm c) {
        if (!c.tpSet) return "OFF";
        Double ref = confirmRef(c);
        long p = ref == null ? 0 : Math.round(pipsBetween(ref, c.tp, c.pip));
        return fmtPrice(c.tp, c.prec) + "  (+" + p + " pips)";
    }

    static String rrLine(Confirm c) {
        if (!c.slSet || !c.tpSet) return "";
        Double ref = confirmRef(c);
        if (ref == null) return "";
        double sp = pipsBetween(ref, c.sl, c.pip);
        double tp = pipsBetween(ref, c.tp, c.pip);
        String r = fmtRatio(tp, sp);
        return r.length() == 0 ? "" : "1:" + r;
    }

    /** All body lines of the confirm sheet, in order (first line = side + lots + pair). */
    static List<String> confirmLines(Confirm c) {
        List<String> out = new ArrayList<>();
        out.add(c.side + " " + c.lotsText + " " + c.symbol);
        out.add("Account  " + c.accountName + " (demo)");
        out.add("Type     " + confirmTypeLine(c));
        out.add("Quote    " + quoteLine(c));
        out.add("Stop     " + stopLine(c));
        out.add("Target   " + targetLine(c));
        String rr = rrLine(c);
        if (rr.length() > 0) out.add("R:R      " + rr);
        out.add("This sends a real order to your E8 SIM account.");
        return out;
    }

    /** Order POST body: action, clientOrderId, accountName, symbol, side, lots, orderType, price, sl, tp. */
    static String orderJson(Confirm c) {
        try {
            JSONObject o = new JSONObject();
            o.put("action", "order");
            o.put("clientOrderId", c.clientOrderId);
            o.put("accountName", c.accountName);
            o.put("symbol", c.symbol);
            o.put("side", c.side);
            o.put("lots", c.lots);
            o.put("orderType", typeLower(c.orderType));
            boolean pending = isPendingType(c.orderType) && c.priceSet;
            o.put("price", pending ? (Object) Double.valueOf(c.priceValue) : JSONObject.NULL);
            o.put("sl", c.slSet ? (Object) Double.valueOf(c.sl) : JSONObject.NULL);
            o.put("tp", c.tpSet ? (Object) Double.valueOf(c.tp) : JSONObject.NULL);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    static String armJson(boolean on) {
        try {
            JSONObject o = new JSONObject();
            o.put("action", "arm");
            o.put("on", on);
            return o.toString();
        } catch (Exception e) {
            return on ? "{\"action\":\"arm\",\"on\":true}" : "{\"action\":\"arm\",\"on\":false}";
        }
    }

    static String reconcileJson(String clientOrderId) {
        try {
            JSONObject o = new JSONObject();
            o.put("action", "reconcile");
            o.put("clientOrderId", clientOrderId == null ? "" : clientOrderId);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    // ---------- action confirm sheets (cancel / close / close all) ----------

    static boolean isProtective(WorkingOrder o) {
        if (o == null || o.kind == null) return false;
        return "SL".equalsIgnoreCase(o.kind) || "TP".equalsIgnoreCase(o.kind);
    }

    /** Stop-loss / take-profit orders in the view, for one symbol or (symbol null) for all. */
    static int protectiveCount(View v, String symbol) {
        if (v == null) return 0;
        int n = 0;
        for (int i = 0; i < v.orders.size(); i++) {
            WorkingOrder o = v.orders.get(i);
            if (!isProtective(o)) continue;
            if (symbol != null && !symbol.equals(o.symbol)) continue;
            n++;
        }
        return n;
    }

    static ActionConfirm buildCancelConfirm(WorkingOrder o, String accountName, int prec, String clientOrderId) {
        ActionConfirm a = new ActionConfirm();
        a.kind = ACT_CANCEL;
        a.clientOrderId = clientOrderId;
        a.accountName = accountName == null ? "" : accountName;
        a.prec = prec;
        if (o != null) {
            a.orderId = o.id;
            a.symbol = o.symbol;
            a.side = o.side;
            a.lots = o.amount;
            a.orderType = o.orderType == null ? "" : o.orderType.toUpperCase(Locale.US);
            a.price = o.price;
        }
        return a;
    }

    static ActionConfirm buildCloseConfirm(PositionRow p, View v, String accountName, int prec, String clientOrderId) {
        ActionConfirm a = new ActionConfirm();
        a.kind = ACT_CLOSE;
        a.clientOrderId = clientOrderId;
        a.accountName = accountName == null ? "" : accountName;
        a.prec = prec;
        if (p != null) {
            a.symbol = p.symbol;
            a.side = p.side;
            a.lots = p.lots;
            a.protectiveCount = protectiveCount(v, p.symbol);
        }
        a.positionCount = 1;
        return a;
    }

    static ActionConfirm buildCloseAllConfirm(View v, String accountName, String clientOrderId) {
        ActionConfirm a = new ActionConfirm();
        a.kind = ACT_CLOSE_ALL;
        a.clientOrderId = clientOrderId;
        a.accountName = accountName == null ? "" : accountName;
        a.prec = 2;
        a.positionCount = v == null ? 0 : v.positions.size();
        a.protectiveCount = protectiveCount(v, null);
        return a;
    }

    static String actionConfirmTitle(String kind) {
        if (ACT_CANCEL.equals(kind)) return "CANCEL ORDER";
        if (ACT_CLOSE.equals(kind)) return "CLOSE POSITION";
        if (ACT_CLOSE_ALL.equals(kind)) return "CLOSE ALL";
        return "CONFIRM";
    }

    static String actionConfirmButton(String kind) {
        return actionConfirmTitle(kind);
    }

    private static String protectiveLine(int n) {
        return "Also cancels " + n + " stop/target order" + (n == 1 ? "" : "s") + ".";
    }

    /** Body lines of one action confirm sheet, in order (first line = the question). */
    static List<String> actionConfirmLines(ActionConfirm a) {
        List<String> out = new ArrayList<>();
        if (a == null) return out;
        if (ACT_CANCEL.equals(a.kind)) {
            String t = a.orderType == null || a.orderType.trim().length() == 0 ? "ORDER" : a.orderType.trim().toUpperCase(Locale.US);
            String at = a.price == null ? "" : " at " + fmtPrice(a.price, a.prec);
            out.add("Cancel " + a.side + " " + t + " " + fmtLots(a.lots) + " " + a.symbol + at + "?");
            out.add("Account  " + a.accountName + " (demo)");
            out.add("This cancels the order in E8.");
        } else if (ACT_CLOSE.equals(a.kind)) {
            out.add("Close " + a.symbol + " " + a.side + " " + fmtLots(a.lots) + " at market?");
            out.add("Closes the full position.");
            if (a.protectiveCount > 0) out.add(protectiveLine(a.protectiveCount));
            out.add("Account  " + a.accountName + " (demo)");
            out.add("This sends a real close order to your E8 SIM account.");
        } else if (ACT_CLOSE_ALL.equals(a.kind)) {
            out.add("Close all " + a.positionCount + " open position" + (a.positionCount == 1 ? "" : "s") + " at market?");
            if (a.protectiveCount > 0) out.add(protectiveLine(a.protectiveCount));
            out.add("Account  " + a.accountName + " (demo)");
            out.add("This sends a real close order to your E8 SIM account.");
        }
        return out;
    }

    static String cancelJson(ActionConfirm a) {
        try {
            JSONObject o = new JSONObject();
            o.put("action", ACT_CANCEL);
            o.put("clientOrderId", a.clientOrderId);
            o.put("accountName", a.accountName);
            o.put("orderId", a.orderId == null ? "" : a.orderId);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    static String closeJson(ActionConfirm a) {
        try {
            JSONObject o = new JSONObject();
            o.put("action", ACT_CLOSE);
            o.put("clientOrderId", a.clientOrderId);
            o.put("accountName", a.accountName);
            o.put("symbol", a.symbol == null ? "" : a.symbol);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    static String closeAllJson(ActionConfirm a) {
        try {
            JSONObject o = new JSONObject();
            o.put("action", ACT_CLOSE_ALL);
            o.put("clientOrderId", a.clientOrderId);
            o.put("accountName", a.accountName);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    /** POST body for the confirm sheet's kind: cancel / close / close_all. */
    static String actionJson(ActionConfirm a) {
        if (a == null) return "{}";
        if (ACT_CANCEL.equals(a.kind)) return cancelJson(a);
        if (ACT_CLOSE.equals(a.kind)) return closeJson(a);
        if (ACT_CLOSE_ALL.equals(a.kind)) return closeAllJson(a);
        return "{}";
    }

    // ---------- result sheet (order attempts) ----------

    static boolean isFinal(String status) {
        return ST_FILLED.equals(status) || ST_ACCEPTED.equals(status) || ST_REJECTED.equals(status);
    }

    static String resultTitle(String status) {
        if (ST_FILLED.equals(status)) return "ORDER FILLED";
        if (ST_ACCEPTED.equals(status)) return "ORDER ACCEPTED";
        if (ST_REJECTED.equals(status)) return "ORDER NOT PLACED";
        return "ORDER STATUS UNKNOWN";
    }

    /** Colour key for the result header: green / blue / red / amber. */
    static String resultTone(String status) {
        if (ST_FILLED.equals(status)) return "green";
        if (ST_ACCEPTED.equals(status)) return "blue";
        if (ST_REJECTED.equals(status)) return "red";
        return "amber";
    }

    static String clip(String s, int max) {
        if (s == null) return "";
        String t = s.replaceAll("\\s+", " ").trim();
        return t.length() <= max ? t : t.substring(0, max - 3) + "...";
    }

    static String shortId(String orderId) {
        if (orderId == null) return "";
        String t = orderId.trim();
        return t.length() <= 8 ? t : t.substring(0, 8);
    }

    /** "BUY 0.10 BTCUSD · #864b9223" (market) or "BUY LIMIT 0.10 BTCUSD · #864b9223" (limit / stop). */
    static String resultHeadline(Attempt a) {
        String t = normOrderType(a.orderType);
        String mid = isPendingType(t) ? " " + t : "";
        return a.side + mid + " " + fmtLots(a.lots) + " " + a.symbol + " \u00b7 #" + shortId(a.orderId);
    }

    /**
     * Result sheet body lines. extra is an optional progress / check message
     * (for example the reconcile reply message); it replaces the attempt
     * message on the UNKNOWN sheet when present.
     */
    static List<String> resultLines(Attempt a, int prec, String extra) {
        List<String> out = new ArrayList<>();
        String st = a == null ? ST_UNKNOWN : a.status;
        if (ST_FILLED.equals(st)) {
            out.add(resultHeadline(a));
            if (a.fillPrice != null) {
                long t = a.updatedAt > 0 ? a.updatedAt : a.at;
                out.add("Filled at " + fmtPrice(a.fillPrice, prec) + " \u00b7 " + AiDesk.etHHMM(t) + " ET");
            }
            String sl = a.sl != null && a.sl > 0 ? fmtPrice(a.sl, prec) : "OFF";
            String tp = a.tp != null && a.tp > 0 ? fmtPrice(a.tp, prec) : "OFF";
            out.add("Stop " + sl + " \u00b7 Target " + tp);
        } else if (ST_ACCEPTED.equals(st)) {
            out.add(resultHeadline(a));
            if (isPendingType(a.orderType)) {
                String es = a.e8Status != null && a.e8Status.length() > 0 ? a.e8Status : "ACCEPTED";
                String pr = a.price != null ? fmtPrice(a.price, prec) : "\u2014";
                out.add("Working at " + pr + " \u00b7 " + es);
                out.add("See ORDERS to cancel it.");
            } else {
                out.add(a.e8Status != null && a.e8Status.length() > 0 ? a.e8Status : "ACCEPTED");
                out.add("Check open positions in E8.");
            }
        } else if (ST_REJECTED.equals(st)) {
            String m = clip(a.msg, NOTE_MAX);
            out.add(m.length() > 0 ? m : "Order rejected by E8.");
            out.add("No order was placed.");
        } else {
            out.add(UNKNOWN_TEXT);
            String m = extra != null && extra.length() > 0 ? clip(extra, NOTE_MAX) : clip(a == null ? "" : a.msg, NOTE_MAX);
            if (m.length() > 0 && !m.equals(out.get(0))) out.add(m);
        }
        return out;
    }

    // ---------- result sheet (cancel / close / close all actions) ----------

    static boolean isActionFinal(String status) {
        return AST_DONE.equals(status) || ST_REJECTED.equals(status);
    }

    /** Header title for an action result sheet. */
    static String actionTitle(String kind, String status) {
        boolean done = AST_DONE.equals(status);
        boolean rej = ST_REJECTED.equals(status);
        if (ACT_CANCEL.equals(kind)) {
            if (done) return "ORDER CANCELLED";
            if (rej) return "ORDER NOT CANCELLED";
            return "CANCEL STATUS UNKNOWN";
        }
        if (ACT_CLOSE.equals(kind)) {
            if (done) return "POSITION CLOSED";
            if (rej) return "POSITION NOT CLOSED";
            return "CLOSE STATUS UNKNOWN";
        }
        if (ACT_CLOSE_ALL.equals(kind)) {
            if (done) return "ALL POSITIONS CLOSED";
            if (rej) return "POSITIONS NOT CLOSED";
            return "CLOSE ALL STATUS UNKNOWN";
        }
        return "STATUS UNKNOWN";
    }

    /** Colour key for the action result header: green / blue / red / amber. */
    static String actionTone(String kind, String status) {
        if (AST_DONE.equals(status)) return ACT_CANCEL.equals(kind) ? "blue" : "green";
        if (ST_REJECTED.equals(status)) return "red";
        return "amber";
    }

    static String actionDefaultDone(String kind) {
        if (ACT_CANCEL.equals(kind)) return "Order cancelled.";
        if (ACT_CLOSE.equals(kind)) return "Position closed.";
        if (ACT_CLOSE_ALL.equals(kind)) return "Positions closed.";
        return "Done.";
    }

    static String actionDefaultRejected(String kind) {
        if (ACT_CANCEL.equals(kind)) return "The order was not cancelled.";
        if (ACT_CLOSE.equals(kind)) return "The position was not closed.";
        if (ACT_CLOSE_ALL.equals(kind)) return "The positions were not closed.";
        return "Nothing was changed.";
    }

    /** "BUY STOP 0.20 BTCUSD · #295db8ad" (cancel), "BTCUSD SELL 0.20" (close), "2 positions" (close all). */
    static String actionHeadline(TradeAction a) {
        if (a == null) return "";
        if (ACT_CANCEL.equals(a.kind)) {
            String t = a.orderType == null || a.orderType.trim().length() == 0 ? "ORDER" : a.orderType.trim().toUpperCase(Locale.US);
            String core = (a.side == null || a.side.length() == 0)
                    ? t + " " + fmtLots(a.lots) + " " + a.symbol
                    : a.side + " " + t + " " + fmtLots(a.lots) + " " + a.symbol;
            return core + " \u00b7 #" + shortId(a.orderId);
        }
        if (ACT_CLOSE.equals(a.kind)) return a.symbol + " " + a.side + " " + fmtLots(a.lots);
        if (a.count > 0) return a.count + (a.count == 1 ? " position" : " positions");
        return "All positions";
    }

    /**
     * Action result body lines: done / rejected → headline + message (or the
     * default line); unknown → the UNKNOWN text + message (extra replaces the
     * message when present).
     */
    static List<String> actionLines(TradeAction a, String extra) {
        List<String> out = new ArrayList<>();
        String st = a == null ? ST_UNKNOWN : a.status;
        String kind = a == null ? "" : a.kind;
        if (AST_DONE.equals(st)) {
            out.add(actionHeadline(a));
            String m = clip(a.msg, NOTE_MAX);
            if (m.length() == 0) m = actionDefaultDone(kind);
            if (m.length() > 0) out.add(m);
        } else if (ST_REJECTED.equals(st)) {
            out.add(actionHeadline(a));
            String m = clip(a.msg, NOTE_MAX);
            if (m.length() == 0) m = actionDefaultRejected(kind);
            out.add(m);
        } else {
            out.add(UNKNOWN_TEXT);
            String m = extra != null && extra.length() > 0 ? clip(extra, NOTE_MAX) : clip(a == null ? "" : a.msg, NOTE_MAX);
            if (m.length() > 0 && !m.equals(out.get(0))) out.add(m);
        }
        return out;
    }

    // ---------- polling guard ----------

    /** Screens that can take a GET view reply and run the 10 s poll: ticket, pair, lists (and loading). */
    static boolean isViewScreen(String screen) {
        return SCREEN_TICKET.equals(screen) || SCREEN_PAIR.equals(screen) || SCREEN_LOADING.equals(screen)
                || SCREEN_ORDERS.equals(screen) || SCREEN_POSITIONS.equals(screen);
    }

    /**
     * Late view reply guard: apply a GET reply only when the trade panel is
     * still open, the reply generation is still the latest, and the screen is
     * still the ticket / pair picker / ORDERS / POSITIONS / loading. Confirm,
     * sending, arm, action and result screens never take a late poll reply.
     */
    static boolean shouldApplyView(boolean modeTrade, String screen, long replyGen, long curGen) {
        if (!modeTrade || replyGen != curGen) return false;
        return isViewScreen(screen);
    }
}
