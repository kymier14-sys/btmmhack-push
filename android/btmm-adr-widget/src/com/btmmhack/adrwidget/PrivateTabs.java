package com.btmmhack.adrwidget;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Pure model of the private tabs folder (v3.47): the list of pages that the app opens in
 * PrivateTabsActivity instead of Chrome. No Android imports, so the JVM test can drive it.
 * The folder keeps one tab per URL (the same page opened again focuses its tab), has a
 * hard cap of MAX_TABS (the oldest tab goes when the cap is reached), and is empty again
 * after clear() or remove() of the last tab. The activity saves the folder as a small JSON
 * array in the app prefs; an empty folder removes the key, so the next page tap starts
 * (creates) the same folder again.
 */
final class PrivateTabs {
    static final int MAX_TABS = 50;
    static final int TITLE_MAX = 48;
    static final String TITLE_EMPTY = "Private tab";

    static final class Tab {
        String url;
        String title;

        Tab(String url, String title) {
            this.url = url;
            this.title = title;
        }
    }

    private final ArrayList<Tab> tabs = new ArrayList<Tab>();

    int size() { return tabs.size(); }

    boolean isEmpty() { return tabs.isEmpty(); }

    Tab get(int i) {
        return i >= 0 && i < tabs.size() ? tabs.get(i) : null;
    }

    List<Tab> tabs() { return new ArrayList<Tab>(tabs); }

    /** True for a web URL the private folder can open: http or https only. */
    static boolean accept(String url) {
        if (url == null) return false;
        String u = url.trim().toLowerCase(Locale.ROOT);
        return u.startsWith("http://") || u.startsWith("https://");
    }

    private static boolean isLocalHost(String host) {
        String h = host.toLowerCase(Locale.ROOT);
        int at = h.lastIndexOf('@');
        if (at >= 0) h = h.substring(at + 1);
        int colon = h.indexOf(':');
        if (colon >= 0) h = h.substring(0, colon);
        return h.equals("127.0.0.1") || h.equals("localhost");
    }

    /** Path of a local page URL ("/tracker", "/desk"); other sites give their host name. Query is left out. */
    static String path(String url) {
        if (url == null) return null;
        String u = url.trim();
        int scheme = u.indexOf("://");
        if (scheme < 0) return null;
        String rest = u.substring(scheme + 3);
        int hash = rest.indexOf('#');
        if (hash >= 0) rest = rest.substring(0, hash);
        int q = rest.indexOf('?');
        if (q >= 0) rest = rest.substring(0, q);
        int slash = rest.indexOf('/');
        String host = slash >= 0 ? rest.substring(0, slash) : rest;
        String p = slash >= 0 ? rest.substring(slash) : "/";
        if (isLocalHost(host)) return p;
        String h = host.toLowerCase(Locale.ROOT);
        int at = h.lastIndexOf('@');
        if (at >= 0) h = h.substring(at + 1);
        return h;
    }

    /** Short label for a folder row: the phone server path ("/tracker", "/desk?mode=chart"), or the site URL. */
    static String pathLabel(String url) {
        if (url == null) return "";
        String u = url.trim();
        int scheme = u.indexOf("://");
        if (scheme < 0) return u;
        String rest = u.substring(scheme + 3);
        int hash = rest.indexOf('#');
        if (hash >= 0) rest = rest.substring(0, hash);
        int slash = rest.indexOf('/');
        String host = slash >= 0 ? rest.substring(0, slash) : rest;
        String p = slash >= 0 ? rest.substring(slash) : "/";
        if (isLocalHost(host)) return p;
        return u.length() <= 64 ? u : u.substring(0, 63) + "\u2026";
    }

    /** Friendly page name used before the page sends its own title. */
    static String defaultTitle(String url) {
        String p = path(url);
        if (p == null || p.length() == 0) return TITLE_EMPTY;
        if (p.equals("/")) return "High Low Alerts";
        if (p.equals("/tracker")) return "Peak Formations";
        if (p.equals("/pattern")) return "MM Cycle Guide"; // v3.63: old link, the server redirects to /mm-guide
        if (p.equals("/trade-plan")) return "Trade Plan";
        if (p.equals("/news")) return "News Releases";
        if (p.equals("/asia")) return "Asia Report";
        if (p.equals("/box")) return "Box Record";
        if (p.equals("/desk")) return "AI Desk";
        if (p.equals("/portfolio")) return "Portfolio";
        if (p.equals("/trade-manager")) return "Trade Manager";
        if (p.equals("/mm-guide")) return "MM Cycle Guide";
        if (p.startsWith("/api/")) return "Server reply";
        return p;
    }

    /** One-line page title: spaces collapsed, at most TITLE_MAX characters (the tail is cut with an ellipsis). */
    static String cleanTitle(String raw) {
        if (raw == null) return "";
        String s = raw.replace('\n', ' ').replace('\r', ' ').replace('\t', ' ').trim();
        StringBuilder b = new StringBuilder();
        boolean space = false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (Character.isWhitespace(c)) {
                space = b.length() > 0;
                continue;
            }
            if (space) {
                b.append(' ');
                space = false;
            }
            b.append(c);
        }
        s = b.toString();
        if (s.length() > TITLE_MAX) s = s.substring(0, TITLE_MAX - 1).trim() + "\u2026";
        return s;
    }

    int indexOf(String url) {
        if (url == null) return -1;
        String u = url.trim();
        for (int i = 0; i < tabs.size(); i++) if (tabs.get(i).url.equals(u)) return i;
        return -1;
    }

    /**
     * Opens a page from a widget, overlay card, AI Desk row or notification: focus the tab
     * with the same URL, or add a new tab at the end of the folder. Returns the tab index,
     * or -1 for a URL that is not http / https.
     */
    int addOrFocus(String url) {
        if (!accept(url)) return -1;
        String u = url.trim();
        int i = indexOf(u);
        if (i >= 0) return i;
        if (tabs.size() >= MAX_TABS) tabs.remove(0);
        tabs.add(new Tab(u, defaultTitle(u)));
        return tabs.size() - 1;
    }

    /**
     * A tab navigated to another URL (a link inside the page, or a redirect). The tab takes
     * the new URL and its default title; when another tab already has that URL, that other
     * tab is merged into this one. Returns the (new) index of the tab.
     */
    int retarget(int index, String url) {
        if (index < 0 || index >= tabs.size() || !accept(url)) return index;
        String u = url.trim();
        int other = indexOf(u);
        if (other >= 0 && other != index) {
            tabs.remove(other);
            if (other < index) index--;
        }
        Tab t = tabs.get(index);
        if (!t.url.equals(u)) {
            t.url = u;
            t.title = defaultTitle(u);
        }
        return index;
    }

    /** Closes one tab and returns its URL (null when the index is out of range). */
    String remove(int index) {
        if (index < 0 || index >= tabs.size()) return null;
        return tabs.remove(index).url;
    }

    /** Deletes the whole folder (all tabs). */
    void clear() { tabs.clear(); }

    /** Saves a page title from the WebView; an empty title keeps the old one. */
    void setTitle(int index, String raw) {
        if (index < 0 || index >= tabs.size()) return;
        String t = cleanTitle(raw);
        if (t.length() > 0) tabs.get(index).title = t;
    }

    String toJson() {
        JSONArray a = new JSONArray();
        for (int i = 0; i < tabs.size(); i++) {
            Tab t = tabs.get(i);
            try {
                JSONObject o = new JSONObject();
                o.put("url", t.url);
                o.put("title", t.title);
                a.put(o);
            } catch (Exception ignored) {
            }
        }
        return a.toString();
    }

    static PrivateTabs fromJson(String json) {
        PrivateTabs f = new PrivateTabs();
        if (json == null || json.length() == 0) return f;
        try {
            JSONArray a = new JSONArray(json);
            for (int i = 0; i < a.length() && f.tabs.size() < MAX_TABS; i++) {
                JSONObject o = a.optJSONObject(i);
                if (o == null) continue;
                String url = o.optString("url", "");
                if (!accept(url)) continue;
                String u = url.trim();
                if (f.indexOf(u) >= 0) continue;
                String title = cleanTitle(o.optString("title", ""));
                f.tabs.add(new Tab(u, title.length() > 0 ? title : defaultTitle(u)));
            }
        } catch (Exception ignored) {
        }
        return f;
    }
}
