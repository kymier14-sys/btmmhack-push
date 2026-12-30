package com.btmmhack.adrwidget;

/**
 * Pure rules of the Pair Chart BOX chip (v3.33): 1 tap = the gold range boxes
 * of that card only; 2 quick taps on the same BOX chip = the boxes of all
 * Pair Chart cards. Mini cards have no chip and follow the all-cards choice.
 * No Android imports, so a desktop JVM test can check the rule.
 */
final class BoxRule {
    /** Two taps on the same BOX chip within this time (ms) count as one double tap. */
    static final long DOUBLE_TAP_MS = 350L;

    private BoxRule() {
    }

    /** True when a tap on card secondId at nowMs is the second tap of a double tap (first tap: firstId at firstMs). */
    static boolean isDoubleTap(long firstMs, int firstId, long nowMs, int secondId) {
        return firstId == secondId && nowMs >= firstMs && nowMs - firstMs <= DOUBLE_TAP_MS;
    }

    /** State of one full card after one tap: flip that card only. */
    static boolean afterSingleTap(boolean cardOn) {
        return !cardOn;
    }

    /** Target of a double tap: hide all when every card already shows boxes, else show all. */
    static boolean allAfterDoubleTap(boolean everyCardOn) {
        return !everyCardOn;
    }

    /** Effective state of one full card: its own setting when set, else the all-cards choice. */
    static boolean cardOn(boolean allCardsOn, Boolean own) {
        return own != null ? own.booleanValue() : allCardsOn;
    }
}
