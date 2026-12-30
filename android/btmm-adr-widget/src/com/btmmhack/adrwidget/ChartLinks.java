package com.btmmhack.adrwidget;

/**
 * Pure parsing of Pair Chart tap links (v3.65): btmmchart://<host>/<widgetId>[/<dir>].
 * Fixed the v3.64 bug where the last path segment was read as the widget id, so
 * btmmchart://zoom/<id>/1 and btmmchart://size/<id>/1 acted on widget 1 (or bad id).
 */
final class ChartLinks {
    private ChartLinks() {}

    /** Widget id = first path segment; -1 when bad. */
    static int id(String uri) {
        try {
            String seg = segment(uri, 0);
            return seg != null ? Integer.parseInt(seg) : -1;
        } catch (Exception e) {
            return -1;
        }
    }

    /** Step direction of the second path segment (-1 / +1); 0 when there is none or it is bad. */
    static int dir(String uri) {
        try {
            String seg = segment(uri, 1);
            if (seg == null) return 0;
            int d = Integer.parseInt(seg);
            return d < 0 ? -1 : (d > 0 ? 1 : 0);
        } catch (Exception e) {
            return 0;
        }
    }

    private static String segment(String uri, int index) {
        if (uri == null) return null;
        int p = uri.indexOf("://");
        if (p < 0) return null;
        String rest = uri.substring(p + 3);
        int slash = rest.indexOf('/');
        if (slash < 0) return null;
        String path = rest.substring(slash + 1);
        int q = path.indexOf('?');
        if (q >= 0) path = path.substring(0, q);
        int h = path.indexOf('#');
        if (h >= 0) path = path.substring(0, h);
        String[] parts = path.split("/");
        if (index < 0 || index >= parts.length || parts[index].length() == 0) return null;
        return parts[index];
    }
}
