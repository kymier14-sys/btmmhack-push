package com.btmmhack.adrwidget;

/**
 * AI Desk + app settings (v3.55, build 2). Pure helpers only (no Android imports), so
 * DeskSettingsJvmTest can check the defaults, option names and default questions.
 *
 * Every option pair has the first choice (A) as the default:
 *   answers:  card   (A, default)  = the answer opens in a card over the app
 *             page   (B)          = the answer opens on the /desk page
 *   question: change (A, default)  = default question + a Change button
 *             fixed  (B)          = default question only
 *   live:     phone  (A, default)  = phone speech + Google TTS (free)
 *             gemini (B)          = Gemini Live API voice (raw audio, paid key)
 *   haptic:   on     (default)     = short vibration on taps
 *             off                  = no vibration
 */
final class DeskSettings {
    static final String K_ANSWERS = "desk_set_answers";
    static final String ANS_CARD = "card";
    static final String ANS_PAGE = "page";

    static final String K_QUESTION = "desk_set_question";
    static final String Q_CHANGE = "change";
    static final String Q_FIXED = "fixed";

    static final String K_LIVE = "desk_set_live";
    static final String LIVE_PHONE = "phone";
    static final String LIVE_GEMINI = "gemini";

    static final String K_HAPTIC = "app_set_haptic";

    static final String QUESTION_SCREEN = "Read this screen. What stands out and what would you watch next?";
    static final String QUESTION_PICTURE = "Read this picture. What stands out and what would you watch next?";
    static final String QUESTION_FILE = "Read this file. What stands out and what would you watch next?";

    static final String[] TITLES_ANSWERS = { "Card over the app", "/desk page" };
    static final String[] SUBS_ANSWERS = {
            "The answer opens in a card over the app. DONE closes it.",
            "The answer opens in the AI Desk page. The card shows the question first."
    };
    static final String[] TITLES_QUESTION = { "Default question + Change", "Default question only" };
    static final String[] SUBS_QUESTION = {
            "The default question is filled in. Tap CHANGE to type your own.",
            "Screen, pictures and files use the default question only. VOICE keeps CHANGE to fix the words."
    };
    static final String[] TITLES_LIVE = { "Phone speech + Google TTS", "Gemini Live API voice" };
    static final String[] SUBS_LIVE = {
            "Free. Google speech hears you; the phone reads the answer aloud.",
            "Raw voice goes to Gemini Live and voice comes back. Needs a paid Gemini key and can cost more."
    };
    static final String[] TITLES_HAPTIC = { "On", "Off" };
    static final String[] SUBS_HAPTIC = {
            "A short vibration on taps in the app and overlays.",
            "No vibration on taps."
    };

    private DeskSettings() {}

    static String pick(String raw, String def, String a, String b) {
        String s = raw == null ? "" : raw.trim().toLowerCase();
        if (a.equals(s)) return a;
        if (b.equals(s)) return b;
        return def;
    }

    static String answers(String raw) {
        return pick(raw, ANS_CARD, ANS_CARD, ANS_PAGE);
    }

    static String question(String raw) {
        return pick(raw, Q_CHANGE, Q_CHANGE, Q_FIXED);
    }

    static String live(String raw) {
        return pick(raw, LIVE_PHONE, LIVE_PHONE, LIVE_GEMINI);
    }

    static boolean haptic(String raw) {
        return !"off".equalsIgnoreCase(raw == null ? "" : raw.trim());
    }

    /** Safe file name for prompts and logs: base name only, no control chars, max 80 chars. */
    static String cleanName(String raw) {
        String s = raw == null ? "" : raw.replace('\\', '/');
        int i = s.lastIndexOf('/');
        if (i >= 0) s = s.substring(i + 1);
        s = s.replaceAll("[\\x00-\\x1f\\x7f]+", " ").replaceAll("\\s+", " ").trim();
        if (s.length() > 80) s = s.substring(0, 77) + "...";
        return s.length() == 0 ? "file" : s;
    }

    /** Default question for a picture or file; the Change button lets the user type their own. */
    static String defaultQuestion(String src, String name) {
        String k = src == null ? "" : src.trim().toLowerCase();
        if ("screen".equals(k)) return QUESTION_SCREEN;
        if ("camera".equals(k) || "gallery".equals(k)) return QUESTION_PICTURE;
        // Same rule as the server: any other source (file, empty, unknown) names the file when it has one.
        String n = cleanName(name);
        if ("file".equals(n)) return QUESTION_FILE;
        return "Read this file: " + n + ". What stands out and what would you watch next?";
    }

    /** Header word for an input source (SCREEN, CAMERA, GALLERY, FILE, VOICE, LIVE). */
    static String srcTitle(String src) {
        String k = src == null ? "" : src.trim().toLowerCase();
        if (k.length() == 0) return "ASK";
        return k.toUpperCase(java.util.Locale.US);
    }

    /** Readable file size: 512 B, 12 KB, 1.4 MB. */
    static String sizeText(long bytes) {
        if (bytes < 1024) return bytes + " B";
        if (bytes < 1024L * 1024L) return Math.round(bytes / 1024.0) + " KB";
        return String.format(java.util.Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0));
    }

    /** MIME type with parameters dropped, lower case. */
    static String mime(String raw) {
        String s = raw == null ? "" : raw;
        int i = s.indexOf(';');
        if (i >= 0) s = s.substring(0, i);
        return s.trim().toLowerCase(java.util.Locale.US);
    }

    /** Infer a supported MIME type from a file name when the picker gives none. */
    static String mimeFromName(String name) {
        String s = name == null ? "" : name.trim().toLowerCase(java.util.Locale.US);
        if (s.endsWith(".jpg") || s.endsWith(".jpeg")) return "image/jpeg";
        if (s.endsWith(".png")) return "image/png";
        if (s.endsWith(".webp")) return "image/webp";
        if (s.endsWith(".pdf")) return "application/pdf";
        if (s.endsWith(".csv")) return "text/csv";
        if (s.endsWith(".txt")) return "text/plain";
        return "";
    }

    /** True for the MIME types the desk accepts (server rule, 6 MB max). */
    static boolean mimeOk(String mime) {
        String m = mime(mime);
        return "image/jpeg".equals(m) || "image/png".equals(m) || "image/webp".equals(m)
                || "application/pdf".equals(m) || "text/plain".equals(m) || "text/csv".equals(m);
    }

    static boolean isImage(String mime) {
        return mime(mime).startsWith("image/");
    }
}
