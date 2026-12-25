package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.TimeZone;

/**
 * Data for the News Releases widget: high-priority economic releases
 * (release times in Eastern Time: EST in winter, EDT in summer; currency,
 * impact, forecast and previous value) from GET /api/news,
 * the Worker's cached copy of the ShowMyTrades public calendar. Each widget
 * has two filters: impact (HIGH or HIGH+MED) and window (TODAY, 24H, WEEK).
 * The widget lists only upcoming releases (release time not yet passed).
 * Pure Java + org.json, so the logic can be checked on a desktop JVM against
 * live data. Read only research calendar; no orders. Not financial advice.
 */
final class NewsData {
    static final int V = 1;
    static final String SOURCE = "ShowMyTrades";
    static final String RULES = "Read only research calendar. High-priority economic releases from the ShowMyTrades public calendar, cached by the Worker every 10 minutes. Times are Eastern Time (EST in winter, EDT in summer). Toggling the blue filter cells changes what the widget shows; it never places an order. Not financial advice.";

    static final int IMP_HIGH = 0;
    static final int IMP_BOTH = 1;
    static final String[] IMP_LABELS = {"HIGH", "HIGH+MED"};

    static final int WIN_TODAY = 0;
    static final int WIN_24H = 1;
    static final int WIN_WEEK = 2;
    static final String[] WIN_LABELS = {"TODAY", "24H", "WEEK"};

    static final long STALE_AFTER_SEC = 1800L; // same as the Worker: 3 missed 10-minute refreshes
    static final long DAY = 86400L;
    static final long NEAR_SEC = 3600L; // next line turns red within 60 minutes

    private NewsData() {}

    /** One economic release. */
    static final class Event {
        long t; // release time, epoch seconds UTC
        String ccy = ""; // currency code, e.g. USD
        String imp = ""; // "high" or "medium"
        String title = "";
        String f = ""; // forecast, as the source prints it ("0.2%")
        String p = ""; // previous
        String a = ""; // actual (filled after the release)
        String s = "scheduled"; // scheduled | moved | tentative

        boolean high() {
            return "high".equals(imp);
        }
    }

    static final class News {
        String state = "NO DATA";
        int stateBg = Tracker.BG_GRAY;
        int stateColor = Tracker.FG_GRAY;
        String message = "No news calendar yet\nTap SYNC to refresh";
        String footer = "Economic calendar \u00b7 ShowMyTrades \u00b7 tap = /news";
        boolean live = false;
        long fetchedAt = 0;
        long lastOk = 0;
        final List<Event> events = new ArrayList<Event>();
        String summaryLong = "";
    }

    /** Keeps only what the widget shows from the /api/news reply. */
    static JSONObject compact(JSONObject d) throws Exception {
        JSONObject c = new JSONObject();
        c.put("v", d.optInt("v", 0));
        c.put("ok", d.optBoolean("ok", false));
        c.put("fetchedAt", d.optLong("fetchedAt", 0));
        c.put("stale", d.optBoolean("stale", true));
        JSONArray out = new JSONArray();
        JSONArray evs = d.optJSONArray("events");
        if (evs != null) {
            for (int i = 0; i < evs.length(); i++) {
                JSONObject e = evs.optJSONObject(i);
                if (e == null) continue;
                JSONArray r = new JSONArray();
                r.put(e.optLong("t", 0));
                r.put(e.optString("ccy", ""));
                r.put(e.optString("imp", ""));
                r.put(e.optString("title", ""));
                r.put(e.optString("f", ""));
                r.put(e.optString("p", ""));
                r.put(e.optString("a", ""));
                r.put(e.optString("s", "scheduled"));
                out.put(r);
            }
        }
        c.put("events", out);
        return c;
    }

    private static String dayFmt(String pattern, long ms) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.US);
        f.setTimeZone(TimeZone.getTimeZone("America/New_York"));
        return f.format(new Date(ms));
    }

    private static final TimeZone ET_ZONE = TimeZone.getTimeZone("America/New_York");

    /** Eastern Time zone label at epoch seconds: "EST" in winter, "EDT" in summer. */
    static String zoneLabel(long sec) {
        return ET_ZONE.inDaylightTime(new Date(sec * 1000L)) ? "EDT" : "EST";
    }

    static String timeHM(long sec) {
        return sec > 0 ? dayFmt("HH:mm", sec * 1000L) + " " + zoneLabel(sec) : "-";
    }

    /**
     * Epoch seconds of 00:00 Eastern Time (America/New_York) of the day that holds sec.
     * The ET day is taken from the ET wall clock of sec (sec + ET offset), not from the
     * UTC date: 19:00-24:00 ET is already the next UTC day.
     */
    static long dayStart(long sec) {
        long off = ET_ZONE.getOffset(sec * 1000L) / 1000L; // ET offset at sec (negative, or -5 h / -4 h)
        long local = sec + off; // ET wall-clock seconds of sec
        long day = local - (((local % DAY) + DAY) % DAY); // 00:00 ET of that ET day, in ET wall-clock seconds
        long start = day - off; // back to UTC seconds
        long off2 = ET_ZONE.getOffset(start * 1000L) / 1000L; // DST change between midnight and sec: correct once
        return off2 == off ? start : day - off2;
    }

    /** Epoch seconds of the next ET midnight after sec (the end of the ET day that holds sec). */
    static long dayEnd(long sec) {
        return dayStart(dayStart(sec) + DAY + 3600L);
    }

    /** Epoch seconds of the end of the window: rest of today (ET) / next 24 h / next 7 days. */
    static long windowEnd(int win, long nowSec) {
        if (win == WIN_TODAY) return dayEnd(nowSec);
        if (win == WIN_24H) return nowSec + DAY;
        return nowSec + 7L * DAY;
    }

    /** Release time label in Eastern Time, no zone: "08:30" for today, "Thu 08:30" for another day. */
    static String whenLabel(long t, long nowSec) {
        if (dayStart(t) == dayStart(nowSec)) return dayFmt("HH:mm", t * 1000L);
        return dayFmt("EEE HH:mm", t * 1000L);
    }

    /** Release time label with the Eastern Time zone: "08:30 EST" for today, "Thu 08:30 EST" for another day. */
    static String whenLabelZ(long t, long nowSec) {
        return whenLabel(t, nowSec) + " " + zoneLabel(t);
    }

    /** Time left until a release: "42s", "5m 12s", "10h 15m", "2d 3h". */
    static String countdown(long sec) {
        if (sec < 0) sec = 0;
        if (sec < 60) return sec + "s";
        if (sec < 3600) return (sec / 60) + "m " + two(sec % 60) + "s";
        if (sec < 86400) return (sec / 3600) + "h " + two((sec % 3600) / 60) + "m";
        return (sec / 86400) + "d " + ((sec % 86400) / 3600) + "h";
    }

    private static String two(long v) {
        return v < 10 ? "0" + v : String.valueOf(v);
    }

    /** Forecast / previous / actual line of one event, e.g. "F 0.2% · P 0.3%"; "-" when empty. */
    static String vals(Event e) {
        if (e == null) return "-";
        StringBuilder b = new StringBuilder();
        if (e.f != null && e.f.length() > 0) b.append("F ").append(e.f);
        if (e.p != null && e.p.length() > 0) {
            if (b.length() > 0) b.append(" \u00b7 ");
            b.append("P ").append(e.p);
        }
        if (e.a != null && e.a.length() > 0) {
            if (b.length() > 0) b.append(" \u00b7 ");
            b.append("A ").append(e.a);
        }
        if ("moved".equals(e.s) || "tentative".equals(e.s)) {
            if (b.length() > 0) b.append(" \u00b7 ");
            b.append(e.s);
        }
        return b.length() > 0 ? b.toString() : "-";
    }

    /** Upcoming events of the chosen impact and window, in time order. */
    static List<Event> visible(News n, int imp, int win, long nowSec) {
        List<Event> out = new ArrayList<Event>();
        if (n == null) return out;
        long end = windowEnd(win, nowSec);
        for (int i = 0; i < n.events.size(); i++) {
            Event e = n.events.get(i);
            if (e == null || e.t < nowSec || e.t > end) continue;
            if (imp == IMP_HIGH && !e.high()) continue;
            if (!e.high() && !"medium".equals(e.imp)) continue;
            out.add(e);
        }
        return out;
    }

    /** Countdown line under the header: "NEXT 08:30 EST · 10h 15m · USD". */
    static String nextLine(List<Event> vis, int imp, int win, long nowSec) {
        if (vis == null || vis.isEmpty()) return "No " + IMP_LABELS[imp] + " release in " + WIN_LABELS[win];
        Event e = vis.get(0);
        return "NEXT " + whenLabelZ(e.t, nowSec) + " \u00b7 " + countdown(e.t - nowSec) + " \u00b7 " + e.ccy;
    }

    /** True when the next release of the list is within 60 minutes (line turns red). */
    static boolean near(List<Event> vis, long nowSec) {
        if (vis == null || vis.isEmpty()) return false;
        long d = vis.get(0).t - nowSec;
        return d >= 0 && d <= NEAR_SEC;
    }

    /** Footer: "Updated 03:30 EST · ShowMyTrades · tap = /news". */
    static String footer(long fetchedAt) {
        if (fetchedAt <= 0) return "Economic calendar \u00b7 ShowMyTrades \u00b7 tap = /news";
        return "Updated " + timeHM(fetchedAt) + " \u00b7 ShowMyTrades \u00b7 tap = /news";
    }

    /**
     * Builds the news model from the saved compact /api/news payload.
     * lastOk / lastTry are phone clock milliseconds, lastErr is the last fetch error.
     */
    static News fromPayload(String payload, long lastOk, long lastTry, String lastErr, long nowMs) {
        News n = new News();
        n.lastOk = lastOk;
        long nowSec = nowMs / 1000L;
        if (payload == null) {
            n.summaryLong = "No news calendar yet.\n"
                    + (lastErr != null ? "Last fetch error: " + lastErr + "\n"
                    : "Last fetch: " + (lastTry > 0 ? timeHM(lastTry / 1000L) : "not yet") + "\n")
                    + "Tap Start live updates and keep internet on.";
            return n;
        }
        JSONObject d;
        try {
            d = new JSONObject(payload);
        } catch (Exception e) {
            d = null;
        }
        if (d == null || !d.optBoolean("ok", false)) {
            n.state = "ERROR";
            n.stateBg = Tracker.BG_RED;
            n.stateColor = Tracker.FG_RED;
            n.message = "Bad news reply" + (lastErr != null ? "\n" + lastErr : "");
            n.footer = "Economic calendar \u00b7 last try " + timeHM(lastTry / 1000L);
            n.summaryLong = n.message;
            return n;
        }
        if (d.optInt("v", 0) != V) {
            n.state = "STALE";
            n.stateBg = Tracker.BG_AMBER;
            n.stateColor = Tracker.FG_AMBER;
            n.message = "News data needs an update\nTap SYNC to refresh";
            n.footer = "Economic calendar \u00b7 tap SYNC to refresh";
            n.summaryLong = "Tap SYNC to load fresh news calendar data.";
            return n;
        }
        n.fetchedAt = d.optLong("fetchedAt", 0);
        JSONArray evs = d.optJSONArray("events");
        if (evs != null) {
            for (int i = 0; i < evs.length(); i++) {
                JSONArray row = evs.optJSONArray(i);
                if (row == null || row.length() < 8) continue;
                Event e = new Event();
                e.t = row.optLong(0, 0);
                e.ccy = row.optString(1, "");
                e.imp = row.optString(2, "");
                e.title = row.optString(3, "");
                e.f = row.optString(4, "");
                e.p = row.optString(5, "");
                e.a = row.optString(6, "");
                e.s = row.optString(7, "scheduled");
                if (e.t <= 0 || e.ccy.length() == 0 || e.title.length() == 0) continue;
                if (!"high".equals(e.imp) && !"medium".equals(e.imp)) continue;
                if (e.s.length() == 0) e.s = "scheduled";
                n.events.add(e);
            }
        }
        // Time order (the Worker already sorts; do not rely on it).
        Collections.sort(n.events, new Comparator<Event>() {
            @Override
            public int compare(Event a, Event b) {
                return a.t < b.t ? -1 : a.t > b.t ? 1 : 0;
            }
        });
        if (n.fetchedAt <= 0) {
            n.state = "NO DATA";
            n.stateBg = Tracker.BG_GRAY;
            n.stateColor = Tracker.FG_GRAY;
            n.message = "No news calendar yet\nTap SYNC to refresh";
            n.footer = footer(0);
            n.summaryLong = "The Worker has not fetched the calendar yet.";
            return n;
        }
        long age = nowSec - n.fetchedAt;
        boolean apiFresh = lastOk > 0 && (nowMs - lastOk) <= Tracker.STALE_MS;
        boolean dataFresh = age <= STALE_AFTER_SEC && age >= -120 && !d.optBoolean("stale", false);
        n.live = apiFresh && dataFresh;
        if (n.live) {
            n.state = "LIVE";
            n.stateBg = Tracker.BG_GREEN;
            n.stateColor = Tracker.FG_GREEN;
        } else {
            n.state = "STALE";
            n.stateBg = Tracker.BG_AMBER;
            n.stateColor = Tracker.FG_AMBER;
        }
        n.footer = footer(n.fetchedAt);
        if (n.events.isEmpty()) {
            n.message = "No calendar events yet\nTap SYNC to refresh";
        }
        int high = 0;
        for (int i = 0; i < n.events.size(); i++) if (n.events.get(i).high()) high++;
        StringBuilder b = new StringBuilder();
        b.append("News: ").append(n.state).append(n.live ? " (fresh)" : " (stale)");
        b.append("\nCalendar: ").append(n.events.size()).append(" releases, ").append(high).append(" high impact");
        b.append("\nFetched: ").append(timeHM(n.fetchedAt));
        b.append("\nLast fetch: ").append(lastErr == null ? "ok " + timeHM(lastOk / 1000L) : "error: " + lastErr);
        b.append("\n").append(RULES);
        n.summaryLong = b.toString();
        return n;
    }
}
