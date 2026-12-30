package com.btmmhack.adrwidget;

/** Pure JVM test of the v3.64 Pair Chart price zoom and scroller math (ChartView). */
public class ChartViewJvmTest {
    private static int fails = 0;

    private static void eq(String name, double got, double want) {
        if (Math.abs(got - want) > 1e-6) {
            System.out.println("FAIL " + name + ": got " + got + " want " + want);
            fails++;
        }
    }

    private static void eq(String name, int got, int want) {
        if (got != want) {
            System.out.println("FAIL " + name + ": got " + got + " want " + want);
            fails++;
        }
    }

    public static void main(String[] args) {
        // Zoom steps: 0 = auto fit, 1..4 = 1.4x .. 4x, clamped to 0..4.
        eq("zoomFactor 0", ChartView.zoomFactor(0), 1.0);
        eq("zoomFactor 1", ChartView.zoomFactor(1), 1.4);
        eq("zoomFactor 4", ChartView.zoomFactor(4), 4.0);
        eq("zoomFactor clamp high", ChartView.zoomFactor(99), 4.0);
        eq("zoomFactor clamp low", ChartView.zoomFactor(-3), 1.0);
        eq("clampZoom low", ChartView.clampZoom(-1), 0);
        eq("clampZoom high", ChartView.clampZoom(9), 4);
        eq("stepZoom up", ChartView.stepZoom(0, 1), 1);
        eq("stepZoom max", ChartView.stepZoom(4, 1), 4);
        eq("stepZoom down", ChartView.stepZoom(3, -1), 2);
        eq("stepZoom min", ChartView.stepZoom(0, -1), 0);

        // Scroll range: -100..100, step 25, clamped.
        eq("clampScroll low", ChartView.clampScroll(-500), -100);
        eq("clampScroll high", ChartView.clampScroll(500), 100);
        eq("stepScroll up", ChartView.stepScroll(0, 1), 25);
        eq("stepScroll down", ChartView.stepScroll(0, -1), -25);
        eq("stepScroll top", ChartView.stepScroll(100, 1), 100);
        eq("stepScroll bottom", ChartView.stepScroll(-100, -1), -100);

        // v3.68: true zoom also cuts the number of visible candles.
        eq("visibleCount auto", ChartView.visibleCount(192, 0, 8), 192);
        eq("visibleCount 1.4x", ChartView.visibleCount(192, 1, 8), 138);
        eq("visibleCount 2x", ChartView.visibleCount(192, 2, 8), 96);
        eq("visibleCount 4x", ChartView.visibleCount(192, 4, 8), 48);
        eq("visibleCount min", ChartView.visibleCount(20, 4, 8), 8);
        eq("visibleCount small total", ChartView.visibleCount(4, 4, 8), 4);
        eq("visibleCount zero", ChartView.visibleCount(0, 2, 8), 0);

        // Auto fit (zoom 0) is the old full range with 7% padding on each side, scroll ignored.
        double[] fit = ChartView.priceWindow(110.0, 100.0, 0, 60);
        eq("fit hi", fit[0], 110.7);
        eq("fit lo", fit[1], 99.3);

        // Zoom 1 at the middle: span shrinks by 1.4, same center.
        double[] z1 = ChartView.priceWindow(110.0, 100.0, 1, 0);
        double fullSpan = 110.7 - 99.3;
        eq("zoom1 span", z1[0] - z1[1], fullSpan / 1.4);
        eq("zoom1 center", (z1[0] + z1[1]) / 2.0, 105.0);

        // Scroll +100 shows the top of the full window; scroll -100 shows the bottom.
        double[] top = ChartView.priceWindow(110.0, 100.0, 1, 100);
        eq("top hi", top[0], 110.7);
        eq("top lo", top[1], 110.7 - fullSpan / 1.4);
        double[] bottom = ChartView.priceWindow(110.0, 100.0, 1, -100);
        eq("bottom hi", bottom[0], 99.3 + fullSpan / 1.4);
        eq("bottom lo", bottom[1], 99.3);

        // Zoom 4 shrinks the span 4x and stays inside the full window.
        double[] z4 = ChartView.priceWindow(110.0, 100.0, 4, 50);
        eq("zoom4 span", z4[0] - z4[1], fullSpan / 4.0);
        if (z4[0] > 110.7 + 1e-9 || z4[1] < 99.3 - 1e-9) {
            System.out.println("FAIL zoom4 outside full range: " + z4[0] + " " + z4[1]);
            fails++;
        }

        // Flat / empty range never gives NaN or a negative span.
        double[] flat = ChartView.priceWindow(0.0, 0.0, 2, 0);
        if (Double.isNaN(flat[0]) || Double.isNaN(flat[1]) || !(flat[0] > flat[1])) {
            System.out.println("FAIL flat range: " + flat[0] + " " + flat[1]);
            fails++;
        }

        if (fails > 0) {
            System.out.println("ChartViewJvmTest: " + fails + " FAIL");
            System.exit(1);
        }
        System.out.println("ChartViewJvmTest: all passed");
    }
}
