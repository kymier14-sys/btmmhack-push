package com.btmmhack.adrwidget;

/**
 * Desktop JVM check of DeskSettings.java (v3.55, build 2): first choice (A) is the
 * default for every option pair, saved values normalize, default questions, MIME and
 * size helpers. Run after build.sh:
 *   javac -cp build/classes:android.jar:json.jar -d /tmp/outtest test/DeskSettingsJvmTest.java
 *   java -cp /tmp/outtest:build/classes:json.jar:android.jar com.btmmhack.adrwidget.DeskSettingsJvmTest
 */
public class DeskSettingsJvmTest {
    static int fails = 0;

    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    static void ok(String name, boolean v) {
        eq(name, v, true);
    }

    public static void main(String[] args) {
        // ---- defaults: first choice A wins for empty / junk ----
        eq("answers default (null)", DeskSettings.answers(null), "card");
        eq("answers default (empty)", DeskSettings.answers(""), "card");
        eq("answers default (junk)", DeskSettings.answers("weird"), "card");
        eq("answers card stays card", DeskSettings.answers("card"), "card");
        eq("answers page accepted", DeskSettings.answers("page"), "page");
        eq("answers trim + case", DeskSettings.answers("  PAGE "), "page");

        eq("question default (null)", DeskSettings.question(null), "change");
        eq("question default (junk)", DeskSettings.question("nope"), "change");
        eq("question fixed accepted", DeskSettings.question("fixed"), "fixed");
        eq("question change accepted", DeskSettings.question("change"), "change");

        eq("live default (null)", DeskSettings.live(null), "phone");
        eq("live default (junk)", DeskSettings.live("x"), "phone");
        eq("live gemini accepted", DeskSettings.live("gemini"), "gemini");
        eq("live phone accepted", DeskSettings.live(" PHONE "), "phone");

        ok("haptic default on (null)", DeskSettings.haptic(null));
        ok("haptic default on (junk)", DeskSettings.haptic("maybe"));
        ok("haptic on", DeskSettings.haptic("on"));
        ok("haptic off", !DeskSettings.haptic("off"));
        ok("haptic off trim/case", !DeskSettings.haptic(" OFF "));

        // ---- option titles: two choices each, A first ----
        eq("answers titles", DeskSettings.TITLES_ANSWERS.length + "|" + DeskSettings.TITLES_ANSWERS[0] + "|" + DeskSettings.TITLES_ANSWERS[1], "2|Card over the app|/desk page");
        eq("question titles", DeskSettings.TITLES_QUESTION.length + "|" + DeskSettings.TITLES_QUESTION[0] + "|" + DeskSettings.TITLES_QUESTION[1], "2|Default question + Change|Default question only");
        eq("live titles", DeskSettings.TITLES_LIVE.length + "|" + DeskSettings.TITLES_LIVE[0] + "|" + DeskSettings.TITLES_LIVE[1], "2|Phone speech + Google TTS|Gemini Live API voice");
        eq("haptic titles", DeskSettings.TITLES_HAPTIC.length + "|" + DeskSettings.TITLES_HAPTIC[0] + "|" + DeskSettings.TITLES_HAPTIC[1], "2|On|Off");

        // ---- cleanName (must match the server rule) ----
        eq("cleanName path -> base", DeskSettings.cleanName("/storage/emulated/0/Download/Trade Plan.pdf"), "Trade Plan.pdf");
        eq("cleanName windows path -> base", DeskSettings.cleanName("C:\\temp\\a\\b.txt"), "b.txt");
        eq("cleanName control chars -> spaces", DeskSettings.cleanName("a\u0001b\tc\nd.pdf"), "a b c d.pdf");
        eq("cleanName empty -> file", DeskSettings.cleanName(null) + "|" + DeskSettings.cleanName("") + "|" + DeskSettings.cleanName("   "), "file|file|file");
        String longName = DeskSettings.cleanName("x".repeat(100) + ".pdf");
        ok("cleanName max 80 chars, ends ...", longName.length() == 80 && longName.endsWith("..."));

        // ---- default question (same words as the server) ----
        eq("defaultQuestion screen", DeskSettings.defaultQuestion("screen", ""), "Read this screen. What stands out and what would you watch next?");
        eq("defaultQuestion camera", DeskSettings.defaultQuestion("camera", "photo.jpg"), "Read this picture. What stands out and what would you watch next?");
        eq("defaultQuestion gallery", DeskSettings.defaultQuestion("gallery", "x.png"), "Read this picture. What stands out and what would you watch next?");
        eq("defaultQuestion file with name", DeskSettings.defaultQuestion("file", "Trade Plan.pdf"), "Read this file: Trade Plan.pdf. What stands out and what would you watch next?");
        eq("defaultQuestion file without name", DeskSettings.defaultQuestion("file", ""), "Read this file. What stands out and what would you watch next?");
        eq("defaultQuestion file named file", DeskSettings.defaultQuestion("file", "file"), "Read this file. What stands out and what would you watch next?");
        eq("defaultQuestion unknown src -> file", DeskSettings.defaultQuestion(null, "notes.txt"), "Read this file: notes.txt. What stands out and what would you watch next?");

        // ---- srcTitle / sizeText ----
        eq("srcTitle", DeskSettings.srcTitle("screen") + "|" + DeskSettings.srcTitle("voice") + "|" + DeskSettings.srcTitle("live") + "|" + DeskSettings.srcTitle(null), "SCREEN|VOICE|LIVE|ASK");
        eq("sizeText small", DeskSettings.sizeText(512), "512 B");
        eq("sizeText KB", DeskSettings.sizeText(1024), "1 KB");
        eq("sizeText KB round", DeskSettings.sizeText(1536), "2 KB");
        eq("sizeText MB", DeskSettings.sizeText(1468006), "1.4 MB");

        // ---- MIME helpers ----
        eq("mime normalize", DeskSettings.mime(" Image/JPEG ; charset=x"), "image/jpeg");
        eq("mime null", DeskSettings.mime(null), "");
        eq("mimeFromName jpg", DeskSettings.mimeFromName("Photo.JPG"), "image/jpeg");
        eq("mimeFromName jpeg", DeskSettings.mimeFromName("a.jpeg"), "image/jpeg");
        eq("mimeFromName png", DeskSettings.mimeFromName("a.png"), "image/png");
        eq("mimeFromName webp", DeskSettings.mimeFromName("a.webp"), "image/webp");
        eq("mimeFromName pdf", DeskSettings.mimeFromName("Trade Plan.pdf"), "application/pdf");
        eq("mimeFromName csv", DeskSettings.mimeFromName("data.CSV"), "text/csv");
        eq("mimeFromName txt", DeskSettings.mimeFromName("notes.txt"), "text/plain");
        eq("mimeFromName unknown", DeskSettings.mimeFromName("archive.zip") + "|" + DeskSettings.mimeFromName(null), "|");
        ok("mimeOk allowed", DeskSettings.mimeOk("image/jpeg") && DeskSettings.mimeOk("image/png") && DeskSettings.mimeOk("image/webp")
                && DeskSettings.mimeOk("application/pdf") && DeskSettings.mimeOk("text/plain") && DeskSettings.mimeOk("text/csv"));
        ok("mimeOk rejects zip/html/exe/empty", !DeskSettings.mimeOk("application/zip") && !DeskSettings.mimeOk("text/html") && !DeskSettings.mimeOk("") && !DeskSettings.mimeOk(null));
        ok("isImage", DeskSettings.isImage("image/jpeg") && !DeskSettings.isImage("application/pdf"));

        System.out.println(fails == 0 ? "DeskSettingsJvmTest PASS" : "DeskSettingsJvmTest FAIL " + fails);
        if (fails > 0) System.exit(1);
    }
}
