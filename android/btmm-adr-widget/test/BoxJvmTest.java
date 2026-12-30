package com.btmmhack.adrwidget;

/**
 * Desktop JVM check of the Pair Chart BOX chip rule (BoxRule.java, v3.33):
 * 1 tap = boxes for this card only; 2 quick taps on the same BOX chip = boxes
 * on / off for all cards (off when every card already shows boxes, else on);
 * mini cards follow the all-cards choice; a new card starts with boxes on.
 * Run after build.sh (build/classes holds the app classes):
 *   javac -cp build/classes:android.jar:json.jar -d out test/BoxJvmTest.java
 *   java -cp out:build/classes:android.jar:json.jar com.btmmhack.adrwidget.BoxJvmTest
 */
public class BoxJvmTest {
    static int fails = 0;

    static void eq(String name, Object got, Object want) {
        if (got == null ? want != null : !got.equals(want)) {
            fails++;
            System.out.println("FAIL " + name + ": got [" + got + "] want [" + want + "]");
        }
    }

    /** Every card shows boxes: full cards A and B by their own setting or the all-cards choice, plus a mini card that follows the all-cards choice. */
    static boolean every(boolean all, Boolean a, Boolean b) {
        return BoxRule.cardOn(all, a) && BoxRule.cardOn(all, b) && all;
    }

    /** Printed state of the home screen: A, B, mini (M). */
    static String s(boolean all, Boolean a, Boolean b) {
        return (BoxRule.cardOn(all, a) ? "on" : "off") + "," + (BoxRule.cardOn(all, b) ? "on" : "off") + "," + (all ? "on" : "off");
    }

    public static void main(String[] args) {
        // ---- double-tap window ----
        eq("double tap window is 350 ms", BoxRule.DOUBLE_TAP_MS, 350L);
        eq("same ms = double tap", BoxRule.isDoubleTap(1000L, 7, 1000L, 7), true);
        eq("100 ms = double tap", BoxRule.isDoubleTap(1000L, 7, 1100L, 7), true);
        eq("350 ms edge = double tap", BoxRule.isDoubleTap(1000L, 7, 1350L, 7), true);
        eq("351 ms = slow second tap (two single taps)", BoxRule.isDoubleTap(1000L, 7, 1351L, 7), false);
        eq("clock back = not a double tap", BoxRule.isDoubleTap(1000L, 7, 999L, 7), false);
        eq("another card = not a double tap", BoxRule.isDoubleTap(1000L, 7, 1050L, 8), false);

        // ---- one tap flips that card only ----
        eq("1 tap on an on card -> off", BoxRule.afterSingleTap(true), false);
        eq("1 tap on an off card -> on", BoxRule.afterSingleTap(false), true);

        // ---- double tap target ----
        eq("2 taps when every card is on -> all off", BoxRule.allAfterDoubleTap(true), false);
        eq("2 taps when not every card is on -> all on", BoxRule.allAfterDoubleTap(false), true);

        // ---- effective card state ----
        eq("card with no own setting follows all-cards on", BoxRule.cardOn(true, null), true);
        eq("card with no own setting follows all-cards off", BoxRule.cardOn(false, null), false);
        eq("card own on wins over all-cards off", BoxRule.cardOn(false, Boolean.TRUE), true);
        eq("card own off wins over all-cards on", BoxRule.cardOn(true, Boolean.FALSE), false);

        // ---- walk through a home screen: full cards A and B + a mini card M ----
        boolean all = true; // all-cards choice (chart_boxes_on), default on
        Boolean a = null;   // no own setting yet
        Boolean b = null;
        eq("start: all on", s(all, a, b), "on,on,on");

        // 1 tap on A: A goes off only. B and M stay on.
        a = Boolean.valueOf(BoxRule.afterSingleTap(BoxRule.cardOn(all, a)));
        eq("1 tap A: A off, B on, mini on", s(all, a, b), "off,on,on");

        // 2 quick taps on B (A is off, so not every card shows boxes): all on; A's own setting is dropped.
        all = BoxRule.allAfterDoubleTap(every(all, a, b));
        a = null;
        b = null;
        eq("2 taps on B with A off: all on", s(all, a, b), "on,on,on");

        // 2 quick taps on A (every card shows boxes): all off; own settings dropped, mini follows.
        all = BoxRule.allAfterDoubleTap(every(all, a, b));
        a = null;
        b = null;
        eq("2 taps on A with every card on: all off", s(all, a, b), "off,off,off");

        // 1 tap on A: A on only. B and the mini card follow the all-cards choice (off).
        a = Boolean.valueOf(BoxRule.afterSingleTap(BoxRule.cardOn(all, a)));
        eq("1 tap A with all off: A on, B off, mini off", s(all, a, b), "on,off,off");

        // 2 quick taps on B (only A is on): all on; A's own setting is dropped.
        all = BoxRule.allAfterDoubleTap(every(all, a, b));
        a = null;
        b = null;
        eq("2 taps on B with only A on: all on", s(all, a, b), "on,on,on");

        // ---- a new card starts with boxes on (setPair saves own = true); existing cards keep the all-cards look ----
        eq("new card with all-cards off still starts on", BoxRule.cardOn(false, Boolean.TRUE), true);
        eq("existing card (no own setting) keeps the all-cards look off", BoxRule.cardOn(false, null), false);

        System.out.println(fails == 0 ? "BoxJvmTest: all checks passed" : "BoxJvmTest: " + fails + " check(s) FAILED");
        if (fails > 0) System.exit(1);
    }
}
