package com.btmmhack.botwidget;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;

/** Turns the saved /api/bot reply into the texts and cell colours shown on the widget and in the app. */
final class Display {
    static final int COL_TEXT = 0xFFE6EDF6;
    static final int COL_DIM = 0xFF8AA0BD;
    static final int COL_GREEN = 0xFF7EE2A8;
    static final int COL_AMBER = 0xFFFFD84D;
    static final int COL_RED = 0xFFFFB1BF;
    static final int COL_GRAY = 0xFF8AA0BD;
    static final int COL_ACCENT = 0xFF4DA3FF;

    // Cell colours for the widget table, close to the Market Maker Dashboard screenshots (MQL5 58535).
    static final int BG_SLATE = 0xFF3D4B5C;
    static final int BG_SYMBOL = 0xFF2E7BD6;
    static final int BG_DEEP_BLUE = 0xFF1F5AA8;
    static final int BG_HOT_BLUE = 0xFF1E86E0;
    static final int BG_GREEN = 0xFF2E9E44;
    static final int BG_RED = 0xFFC0392B;
    static final int BG_AMBER = 0xFFC9941A;
    static final int BG_GRAY = 0xFF55677C;

    String state = "NO DATA";
    int stateColor = COL_GRAY;
    int stateBg = BG_GRAY;
    String main = "Waiting for first update";
    String line = "Open the app and tap Start live updates";
    String event = "No status from the phone yet";
    String footer = "Tap to open the bot page";
    String summaryLong = "";

    // Cells for the dashboard-style widget table.
    String modeText = "-";
    int modeBg = BG_GRAY;
    String tradesText = "-";
    int tradesBg = BG_SLATE;
    String pnlText = "-";
    int pnlBg = BG_SLATE;
    String streakText = "-";
    int streakBg = BG_SLATE;
    String openText = "-";
    int openBg = BG_SLATE;
    String sessionText = "-";
    int sessionBg = BG_GRAY;
    String nextText = "-";
    int nextBg = BG_SLATE;
    String eventShort = "NO EVENTS YET";
    int eventBg = BG_SLATE;
    // For the flatten dialog: a status was read, and the bot reports an open trade.
    boolean hasData = false;
    boolean hasOpenTrade = false;

    private static String fmt(String pattern, long ms) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("UTC"));
        return f.format(new Date(ms));
    }

    private static String timeSec(long sec) {
        return sec > 0 ? fmt("HH:mm:ss", sec * 1000L) + " UTC" : "-";
    }

    private static String timeHM(long sec) {
        return sec > 0 ? fmt("HH:mm", sec * 1000L) : "-";
    }

    private static String fullSec(long sec) {
        return sec > 0 ? fmt("yyyy-MM-dd HH:mm:ss", sec * 1000L) + " UTC" : "-";
    }

    private static String rel(long ms) {
        if (ms == Long.MAX_VALUE || ms < 0) return "never";
        long s = ms / 1000L;
        if (s < 60) return s + " s";
        long m = s / 60L;
        if (m < 60) return m + " min";
        return (m / 60L) + " h " + (m % 60L) + " min";
    }

    private static String cut(String v, int n) {
        if (v == null) return "-";
        return v.length() <= n ? v : v.substring(0, Math.max(0, n - 3)) + "...";
    }

    private static String s(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return "-";
        String v = o.optString(k, "");
        return v.length() == 0 ? "-" : v;
    }

    private static String num(JSONObject o, String k) {
        if (o == null || o.isNull(k)) return "-";
        return String.valueOf(o.opt(k));
    }

    private static String usd(Object v) {
        if (v == null || v == JSONObject.NULL) return "-";
        try {
            double n = Double.parseDouble(String.valueOf(v));
            return (n < 0 ? "-$" : "$") + String.format(Locale.US, "%.2f", Math.abs(n));
        } catch (Exception e) {
            return "-";
        }
    }

    private static String px(Object v) {
        if (v == null || v == JSONObject.NULL) return "-";
        try {
            return String.format(Locale.US, "%,.2f", Double.parseDouble(String.valueOf(v)));
        } catch (Exception e) {
            return String.valueOf(v);
        }
    }

    /** "Next interval 11:30 NY" -> "11:30 NY"; other session labels are shortened the same way. */
    private static String shortNext(String nc) {
        if (nc == null || nc.length() == 0 || nc.equals("-")) return "-";
        String t = nc;
        if (t.startsWith("Next interval ")) t = t.substring("Next interval ".length());
        else if (t.startsWith("Window closes ")) t = "CLOSE " + t.substring("Window closes ".length());
        else if (t.startsWith("Box opens ")) t = "BOX " + t.substring("Box opens ".length());
        else if (t.startsWith("Entries start ")) t = "ENTRY " + t.substring("Entries start ".length());
        else if (t.startsWith("Opens next weekday ")) t = t.substring("Opens next weekday ".length());
        else if (t.startsWith("Opens ")) t = t.substring("Opens ".length());
        return t.toUpperCase(Locale.US);
    }

    /** "11:33 UTC · BOT START · ARMED DEMO · ..." -> "11:33 BOT START". */
    private static String shortEvent(String ev) {
        if (ev == null || ev.length() == 0 || ev.startsWith("No bot events") || ev.startsWith("No status")) {
            return "NO EVENTS YET";
        }
        String t = ev.replace(" UTC \u00b7 ", " ");
        int cutAt = t.indexOf(" \u00b7 ");
        if (cutAt > 0) t = t.substring(0, cutAt);
        return cut(t.toUpperCase(Locale.US), 22);
    }

    /** Short session label for the small SESSION cell. */
    private static String phaseText(String phase, String label, boolean inWindow) {
        String p = phase == null ? "" : phase;
        if (p.equals("trading") || p.equals("trading_window")) return "WINDOW OPEN";
        if (p.equals("box")) return "BOX FORMING";
        if (p.equals("before")) return "PRE-WINDOW";
        if (p.equals("after")) return "FINISHED";
        if (p.equals("weekend")) return "WEEKEND";
        if (label != null && label.length() > 0 && !label.equals("-")) return cut(label.toUpperCase(Locale.US), 16);
        return inWindow ? "WINDOW OPEN" : "CLOSED";
    }

    static Display build(Context ctx) {
        Display d = new Display();
        SharedPreferences p = Api.prefs(ctx);
        String payload = p.getString(Api.K_PAYLOAD, null);
        long lastOk = p.getLong(Api.K_LAST_OK, 0L);
        long lastTry = p.getLong(Api.K_LAST_TRY, 0L);
        String err = p.getString(Api.K_LAST_ERR, null);
        long now = System.currentTimeMillis();

        if (payload == null) {
            d.state = "NO DATA";
            d.stateColor = COL_GRAY;
            d.main = "Waiting for first update";
            d.line = "Open the app and tap Start live updates";
            d.event = "No status from the phone yet";
            d.footer = "Tap to open the bot page";
            d.eventShort = "NO STATUS YET";
            d.summaryLong = "No status yet.\n"
                    + (err != null ? "Last fetch error: " + err + "\n" : "Last fetch: " + (lastTry > 0 ? timeSec(lastTry / 1000L) : "not yet") + "\n")
                    + "Tap Start live updates and keep internet on.";
            return d;
        }

        JSONObject outer = null;
        JSONObject data = null;
        JSONObject bot = null;
        JSONObject ses = null;
        try {
            outer = new JSONObject(payload);
            data = outer.optJSONObject("data");
            if (data != null) {
                bot = data.optJSONObject("bot");
                ses = data.optJSONObject("session");
            }
        } catch (Exception e) {
            outer = null;
        }
        if (outer == null || !outer.optBoolean("ok", false)) {
            d.state = "ERROR";
            d.stateColor = COL_RED;
            d.stateBg = BG_RED;
            d.main = "Bad status reply";
            d.line = cut(err != null ? err : s(outer, "error"), 60);
            d.event = "Tap to open the bot page";
            d.footer = "Last try " + timeSec(lastTry / 1000L);
            d.eventShort = "BAD REPLY";
            d.summaryLong = "Bad status reply" + (err != null ? "\n" + err : "");
            return d;
        }
        if (data == null || bot == null) {
            d.state = "NO DATA";
            d.stateColor = COL_GRAY;
            d.main = "No status received yet";
            d.line = "Phone publisher not posting yet";
            d.event = "Tap to open the bot page";
            d.footer = "Checked " + timeSec(lastOk / 1000L);
            d.eventShort = "NO PUBLISH YET";
            d.summaryLong = "The status API has no data yet.\n"
                    + "Check the phone service btmmhack-botstatus and the key file.\n"
                    + "Last fetch: " + (err == null ? "ok " + timeSec(lastOk / 1000L) : "error: " + err);
            return d;
        }

        d.hasData = true;
        long ownAge = lastOk > 0 ? now - lastOk : Long.MAX_VALUE;
        boolean fresh = ownAge <= Api.STALE_MS && !outer.optBoolean("stale", true);
        boolean running = bot.optBoolean("running", false);
        boolean disabled = bot.optBoolean("disabled", false);
        String mode = s(bot, "mode");
        String service = s(bot, "service");
        int trades = bot.optInt("tradesToday", 0);
        int maxTrades = bot.optInt("maxTrades", 12);
        String strategyShort = s(bot, "strategyShort");
        JSONObject le = data.optJSONObject("lastEvent");
        long updatedAt = outer.optLong("updatedAt", 0L);
        String ny = s(ses, "nyNow");

        if (!fresh) {
            d.state = "STALE";
            d.stateColor = COL_AMBER;
            d.stateBg = BG_AMBER;
        } else if (disabled) {
            d.state = "DISABLED";
            d.stateColor = COL_RED;
            d.stateBg = BG_RED;
        } else if (!running) {
            d.state = "BOT OFF";
            d.stateColor = COL_RED;
            d.stateBg = BG_RED;
        } else {
            d.state = "LIVE";
            d.stateColor = COL_GREEN;
            d.stateBg = BG_GREEN;
        }

        // MODE cell
        if (disabled) {
            d.modeText = "DISABLED";
            d.modeBg = BG_RED;
        } else if (!running) {
            d.modeText = "BOT OFF";
            d.modeBg = BG_GRAY;
        } else {
            d.modeText = mode;
            d.modeBg = BG_DEEP_BLUE;
        }

        // TRADES cell
        d.tradesText = trades + "/" + maxTrades;
        d.tradesBg = (maxTrades > 0 && trades >= maxTrades) ? BG_HOT_BLUE : BG_SLATE;

        // P&L cell
        d.pnlText = usd(bot.opt("pnlTodayUsd"));
        double pv = 0;
        try {
            pv = Double.parseDouble(String.valueOf(bot.opt("pnlTodayUsd")));
        } catch (Exception ignored) {
            pv = 0;
        }
        d.pnlBg = pv > 0 ? BG_GREEN : (pv < 0 ? BG_RED : BG_SLATE);

        // STREAK cell
        int cl = bot.optInt("consecutiveLosses", 0);
        d.streakText = cl + "/" + bot.optInt("maxLossStreak", 3);
        d.streakBg = cl > 0 ? BG_AMBER : BG_SLATE;

        if (disabled) {
            d.main = "DISABLED \u00b7 " + cut(s(bot, "disableReason"), 40);
        } else if (!running) {
            d.main = "BOT OFF \u00b7 service " + service;
        } else {
            d.main = mode + " \u00b7 " + trades + "/" + maxTrades + " trades";
        }

        // OPEN cell and the long line
        JSONObject ot = bot.optJSONObject("openTrade");
        if (ot != null) {
            Object entry = ot.isNull("entryFill") ? ot.opt("entryRef") : ot.opt("entryFill");
            d.line = s(ot, "side") + " " + num(ot, "lots") + " @ " + px(entry)
                    + " \u00b7 SL " + px(ot.opt("sl")) + " TP " + px(ot.opt("tp"));
            d.openText = s(ot, "side") + " " + num(ot, "lots");
            d.openBg = BG_HOT_BLUE;
            d.hasOpenTrade = true;
        } else {
            d.line = "Flat \u00b7 P&L today " + usd(bot.opt("pnlTodayUsd"))
                    + " \u00b7 streak " + cl + "/" + bot.optInt("maxLossStreak", 3);
            d.openText = "FLAT";
            d.openBg = BG_SLATE;
        }

        // SESSION and NEXT cells
        String phase = ses != null ? ses.optString("phase", "") : "";
        String phaseLabel = ses != null ? s(ses, "phaseLabel") : "-";
        boolean inWindow = ses != null && ses.optBoolean("inWindow", false);
        d.sessionText = phaseText(phase, phaseLabel, inWindow);
        d.sessionBg = inWindow ? BG_DEEP_BLUE : BG_GRAY;
        d.nextText = ses != null ? shortNext(s(ses, "nextChange")) : "-";
        d.nextBg = BG_SLATE;

        // LAST EVENT cell
        if (le != null) {
            d.event = s(le, "t") + " \u00b7 " + s(le, "text");
        } else {
            d.event = "No bot events yet today";
        }
        d.eventShort = shortEvent(d.event);
        d.footer = timeHM(updatedAt) + " UTC \u00b7 FLATTEN = close \u00b7 rest = /bot";

        String ageText = lastOk > 0 ? rel(ownAge) : "never";
        StringBuilder b = new StringBuilder();
        b.append("State: ").append(d.state);
        if (fresh) {
            b.append(" (checked ").append(ageText).append(" ago)");
        } else {
            b.append(" (no fresh status for ").append(ageText).append("; limit 45 s)");
        }
        b.append("\nBot: ").append(mode).append(" \u00b7 ").append(strategyShort).append(" \u00b7 ").append(s(bot, "account"));
        b.append("\nTrades today: ").append(trades).append("/").append(maxTrades)
                .append(" \u00b7 P&L today: ").append(usd(bot.opt("pnlTodayUsd")))
                .append(" \u00b7 streak: ").append(cl).append("/").append(bot.optInt("maxLossStreak", 3));
        b.append("\n").append(d.line);
        b.append("\nSession: ").append(s(ses, "phaseLabel")).append(" \u00b7 ").append(ny)
                .append(" \u00b7 next: ").append(s(ses, "nextChange"));
        if (ses != null) b.append("\nWindow: ").append(s(ses, "windowLabel"));
        b.append("\nLast event: ").append(d.event);
        b.append("\nService: ").append(service).append(" \u00b7 pid ").append(num(bot, "pid"));
        b.append("\nStrategy: ").append(s(bot, "strategyDesc"));
        b.append("\nStatus time: ").append(fullSec(updatedAt)).append(" \u00b7 phone clock ").append(ny);
        b.append("\nLast fetch: ").append(err == null ? "ok" : "error: " + err);
        d.summaryLong = b.toString();
        return d;
    }
}
