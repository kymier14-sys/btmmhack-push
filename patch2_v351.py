import io, sys

def rep(path, pairs):
    s = io.open(path, encoding="utf-8").read()
    for old, new, n in pairs:
        c = s.count(old)
        if c != n:
            print("FAIL", path, "count", c, "want", n, "for:", old[:90].replace("\n", "\\n"))
            sys.exit(1)
        s = s.replace(old, new)
    io.open(path, "w", encoding="utf-8", newline="\n").write(s)
    print("ok", path)

A = "android/btmm-adr-widget/src/com/btmmhack/adrwidget/"
W = A + "ChartWidgetProvider.java"

# ---------------- ChartWidgetProvider.java ----------------
rep(W, [
 ("""    static final String ACTION_MP = "com.btmmhack.adrwidget.CHART_MP";
""",
  """    static final String ACTION_MP = "com.btmmhack.adrwidget.CHART_MP";
    /** Bottom panel MP box-count chip tap (v3.51): btmmchart://mpn/<id>, 1 -> 2 -> ... -> 6 boxes -> 1 (oldest boxes first), ONE global count for all Pair Chart cards. */
    static final String ACTION_MPN = "com.btmmhack.adrwidget.CHART_MPN";
""", 1),
 ("""    /** Prefs key (v3.49): ONE global Master Pattern switch for all Pair Chart cards (full + mini, default off). */
    private static final String K_MP = "chart_mp_on";
""",
  """    /** Prefs key (v3.49): ONE global Master Pattern switch for all Pair Chart cards (full + mini, default off). */
    private static final String K_MP = "chart_mp_on";
    /** Prefs key (v3.51): ONE global Master Pattern box count for all Pair Chart cards (1..6, default 1 = the oldest box only). */
    private static final String K_MP_COUNT = "chart_mp_count";
""", 1),
 ("""        if (ACTION_BOX.equals(action)) {
            // Bottom panel BOX chip (v3.33): 1 tap = the range boxes of this card only; 2 quick taps = the range boxes of all cards.
""",
  """        if (ACTION_MPN.equals(action)) {
            // Bottom panel MP box-count chip (v3.51): ONE global box count for all Pair Chart cards (1 -> 2 -> ... -> 6 -> 1), then redraw them now.
            Haptic.tick(context);
            setMpBoxes(context, MasterPattern.nextBoxCount(mpBoxesOf(context)));
            renderAll(context);
            return;
        }
        if (ACTION_BOX.equals(action)) {
            // Bottom panel BOX chip (v3.33): 1 tap = the range boxes of this card only; 2 quick taps = the range boxes of all cards.
""", 1),
 ("""    /** Save the global Master Pattern switch and drop the render signatures so every Pair Chart card redraws. */
    static void setMp(Context context, boolean on) {
        Api.prefs(context).edit().putBoolean(K_MP, on).apply();
        LAST_SIG.clear();
    }
""",
  """    /** Save the global Master Pattern switch and drop the render signatures so every Pair Chart card redraws. */
    static void setMp(Context context, boolean on) {
        Api.prefs(context).edit().putBoolean(K_MP, on).apply();
        LAST_SIG.clear();
    }

    /** Master Pattern box count (v3.51): ONE global count for all Pair Chart cards (full + mini), 1..6, default 1 (the oldest box only). */
    static int mpBoxesOf(Context context) {
        return MasterPattern.boxCount(Api.prefs(context).getInt(K_MP_COUNT, 1));
    }

    /** Save the global Master Pattern box count and drop the render signatures so every Pair Chart card redraws. */
    static void setMpBoxes(Context context, int n) {
        Api.prefs(context).edit().putInt(K_MP_COUNT, MasterPattern.boxCount(n)).apply();
        LAST_SIG.clear();
    }
""", 1),
 ("""        boolean mp = mpOf(context); // v3.49: one global Master Pattern switch for all Pair Chart cards
""",
  """        boolean mp = mpOf(context); // v3.49: one global Master Pattern switch for all Pair Chart cards
        int mpBoxes = mpBoxesOf(context); // v3.51: one global Master Pattern box count (1..6, oldest boxes first) for all Pair Chart cards
""", 1),
 ("                String sig = signature(e8, tf, type, pips, sz, charts, p, lp, boxes, mp);\n",
  "                String sig = signature(e8, tf, type, pips, sz, charts, p, lp, boxes, mp, mpBoxes);\n", 1),
 ("                RemoteViews rv = buildViews(context, id, p, e8, tf, type, pips, charts, lp != null ? lp : Double.NaN, sz[0], sz[1], glow, boxes, mp);\n",
  "                RemoteViews rv = buildViews(context, id, p, e8, tf, type, pips, charts, lp != null ? lp : Double.NaN, sz[0], sz[1], glow, boxes, mp, mpBoxes);\n", 1),
 ("""    private static String signature(String e8, int tf, int type, int pips, int[] sz, ChartData.Charts ch, ChartData.Pair p, Double lp, boolean boxes, boolean mp) {
        StringBuilder b = new StringBuilder();
        b.append(boxes ? 'b' : 'B').append(mp ? 'm' : 'M').append('|');
""",
  """    private static String signature(String e8, int tf, int type, int pips, int[] sz, ChartData.Charts ch, ChartData.Pair p, Double lp, boolean boxes, boolean mp, int mpBoxes) {
        StringBuilder b = new StringBuilder();
        b.append(boxes ? 'b' : 'B').append(mp ? 'm' : 'M').append(mpBoxes).append('|'); // v3.51: box count is part of the signature
""", 1),
 # buildMini signature (specific: the two-line block)
 ("""    private static RemoteViews buildMini(Context context, int appWidgetId, ChartData.Pair p, String e8, int tf,
                                         ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes, boolean mp) {
""",
  """    private static RemoteViews buildMini(Context context, int appWidgetId, ChartData.Pair p, String e8, int tf,
                                         ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes, boolean mp, int mpBoxes) {
""", 1),
 ("                Bitmap bmp = ChartDraw.renderMini(p, tf, livePrice, bmpW, bmpH, chartDpW, boxes, mp);\n",
  "                Bitmap bmp = ChartDraw.renderMini(p, tf, livePrice, bmpW, bmpH, chartDpW, boxes, mp, mpBoxes);\n", 1),
 # buildViews signature + mini call (two-line block)
 ("""                                          ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes, boolean mp) {
        if (isMini(wDp, hDp)) return buildMini(context, appWidgetId, p, e8, tf, charts, livePrice, wDp, hDp, glow, boxes, mp);
""",
  """                                          ChartData.Charts charts, double livePrice, int wDp, int hDp, boolean glow, boolean boxes, boolean mp, int mpBoxes) {
        if (isMini(wDp, hDp)) return buildMini(context, appWidgetId, p, e8, tf, charts, livePrice, wDp, hDp, glow, boxes, mp, mpBoxes);
""", 1),
 ("                Bitmap bmp = ChartDraw.render(p, tf, livePrice, sc, bmpW, bmpH, chartDpW, chartDpH, type, pips, patLv, boxes, mp);\n",
  "                Bitmap bmp = ChartDraw.render(p, tf, livePrice, sc, bmpW, bmpH, chartDpW, chartDpH, type, pips, patLv, boxes, mp, mpBoxes);\n", 1),
 ("""        rv.setInt(R.id.w_mp, "setBackgroundColor", mp ? 0xFF2F7FE0 : 0xFF55677C);
        rv.setInt(R.id.w_box, "setBackgroundColor", boxes ? 0xFF2F7FE0 : 0xFF55677C);
""",
  """        rv.setInt(R.id.w_mp, "setBackgroundColor", mp ? 0xFF2F7FE0 : 0xFF55677C);
        // v3.51: MP box-count chip right of MP: tap = 1 -> 2 -> ... -> 6 boxes -> 1 (the oldest boxes first), all Pair Chart cards.
        rv.setTextViewText(R.id.w_mpn, "MP " + mpBoxes);
        rv.setInt(R.id.w_mpn, "setBackgroundColor", mp ? 0xFF2F7FE0 : 0xFF55677C);
        rv.setInt(R.id.w_box, "setBackgroundColor", boxes ? 0xFF2F7FE0 : 0xFF55677C);
""", 1),
 ("""        rv.setOnClickPendingIntent(R.id.w_mp, PendingIntent.getBroadcast(context, appWidgetId * 10 + 8, mpi, flags));
""",
  """        rv.setOnClickPendingIntent(R.id.w_mp, PendingIntent.getBroadcast(context, appWidgetId * 10 + 8, mpi, flags));
        Intent mni = new Intent(context, ChartWidgetProvider.class);
        mni.setAction(ACTION_MPN);
        mni.setData(Uri.parse("btmmchart://mpn/" + appWidgetId));
        rv.setOnClickPendingIntent(R.id.w_mpn, PendingIntent.getBroadcast(context, appWidgetId * 10 + 10, mni, flags));
""", 1),
 ("        rv.setTextViewTextSize(R.id.w_mp, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc);\n",
  "        rv.setTextViewTextSize(R.id.w_mp, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc);\n        rv.setTextViewTextSize(R.id.w_mpn, TypedValue.COMPLEX_UNIT_SP, 8.2f * sc); // v3.51 MP box-count chip\n", 1),
 ("        rv.setViewPadding(R.id.w_box, cpx, cpy, cpx, cpy);\n",
  "        rv.setViewPadding(R.id.w_box, cpx, cpy, cpx, cpy);\n        rv.setViewPadding(R.id.w_mpn, cpx, cpy, cpx, cpy);\n", 1),
])

# ---------------- widget_chart.xml ----------------
rep("android/btmm-adr-widget/res/layout/widget_chart.xml", [
 ("""              <!-- Right end of the panel (v3.29, option 3): MP = Master Pattern on / off for this widget; BOX = range boxes on / off for ALL Pair Chart widgets and time frames (global). Grey = off, blue = on. -->
""",
  """              <!-- Right end of the panel (v3.29, option 3): MP = Master Pattern on / off for ALL Pair Chart widgets (global, v3.49); BOX = range boxes on / off (global). Grey = off, blue = on. v3.51: MP n = how many Master Pattern boxes are drawn (MP 1 = oldest box only, ... MP 6 = up to six boxes oldest to newest). -->
""", 1),
 ("""                  android:text="MP"
                  android:textColor="#FFFFFF"
                  android:textSize="8.2sp"
                  android:textStyle="bold" />

              <TextView
                  android:id="@+id/w_box"
""",
  """                  android:text="MP"
                  android:textColor="#FFFFFF"
                  android:textSize="8.2sp"
                  android:textStyle="bold" />

              <!-- v3.51 MP box-count chip: tap = 1 -> 2 -> ... -> 6 boxes -> 1 (oldest Master Pattern box first), all Pair Chart cards. -->
              <TextView
                  android:id="@+id/w_mpn"
                  android:layout_width="wrap_content"
                  android:layout_height="wrap_content"
                  android:layout_marginLeft="2dp"
                  android:background="#55677C"
                  android:gravity="center"
                  android:includeFontPadding="false"
                  android:paddingLeft="5.2dp"
                  android:paddingTop="3.4dp"
                  android:paddingRight="5.2dp"
                  android:paddingBottom="3.4dp"
                  android:singleLine="true"
                  android:text="MP 1"
                  android:textColor="#FFFFFF"
                  android:textSize="8.2sp"
                  android:textStyle="bold" />

              <TextView
                  android:id="@+id/w_box"
""", 1),
])

# ---------------- ChartData.java (RULES) ----------------
rep(A + "ChartData.java", [
 ("the gold band and the Master Pattern box are clipped to the visible candles. Not financial advice.\";",
  "the gold band and the Master Pattern box are clipped to the visible candles. Master Pattern box-count chip (v3.51): a chip right of MP on the Pair Chart full card reads MP 1 to MP 6 and sets how many Master Pattern boxes are drawn, from the OLDEST to the newest: MP 1 = the first (oldest) box only, MP 2 = the two oldest boxes, MP 3 = the three oldest, and so on to MP 6 = up to six boxes oldest to newest; the tap after MP 6 goes back to MP 1 (the oldest box, not the newest). When a chart has fewer boxes than the chip number, all boxes are drawn. ONE global setting for all Pair Chart cards (full + mini; blue when MP is on, grey when MP is off); mini cards draw the first boxes in the same order that touch their visible candle window. Master Pattern keeps the last 6 boxes (was 5). Not financial advice.\";", 1),
])

# ---------------- MainActivity.java (help) ----------------
rep(A + "MainActivity.java", [
 ("the last 5 boxes are kept. MP draws on the Candles chart",
  "the last 6 boxes are kept (v3.51: was 5). MP draws on the Candles chart", 1),
 ("""                + "MINI CHART CANDLES (v3.50): mini Pair Chart cards now draw real candles (wick + body, blue up and red down) instead of a close-price line. Optimized for the small card: only the newest candles that fit are drawn (each candle slot at least 2.6 dp wide: about 25 candles on a 1x1 card, up to 48 on a 2x2 card), the price range uses only the visible candles, the gold band and the Master Pattern box are clipped to the visible window, and the candles use two reused paints with float rects (no Path, no object per candle).\\n\\n"
""",
  """                + "MINI CHART CANDLES (v3.50): mini Pair Chart cards now draw real candles (wick + body, blue up and red down) instead of a close-price line. Optimized for the small card: only the newest candles that fit are drawn (each candle slot at least 2.6 dp wide: about 25 candles on a 1x1 card, up to 48 on a 2x2 card), the price range uses only the visible candles, the gold band and the Master Pattern box are clipped to the visible window, and the candles use two reused paints with float rects (no Path, no object per candle).\\n\\n"
                + "MASTER PATTERN BOX COUNT CHIP (v3.51): a new chip right of MP on every Pair Chart full card shows how many Master Pattern boxes are drawn: MP 1 to MP 6 (blue when MP is on, grey when MP is off). Each tap adds one box: MP 1 = the first (oldest) box only, MP 2 = the two oldest boxes, MP 3 = the three oldest, and so on to MP 6 = up to six boxes, from the oldest to the newest. The next tap after MP 6 goes back to MP 1 (the first, oldest box, not the newest). When a chart has fewer boxes than the chip number, all boxes are drawn. The choice is ONE global setting for all Pair Chart cards (full + mini); mini cards draw the first boxes in the same order that touch their visible candle window. Master Pattern now keeps the last 6 boxes (was 5).\\n\\n"
""", 1),
])

# ---------------- strings.xml ----------------
rep("android/btmm-adr-widget/res/values/strings.xml", [
 ("the gold band and the Master Pattern box are clipped to the visible candles. Not financial advice.</string>",
  "the gold band and the Master Pattern box are clipped to the visible candles; v3.51 MP box-count chip right of MP: MP 1 to MP 6 = how many Master Pattern boxes are drawn, oldest first (MP 1 = the oldest box only, MP 2 = the two oldest, ... MP 6 = up to six boxes oldest to newest; the tap after MP 6 goes back to MP 1, the oldest box); one global setting for all Pair Chart cards (full + mini); the last 6 boxes are kept. Not financial advice.</string>", 1),
 ("last 5 boxes); BOX = the gold range boxes",
  "last 6 boxes, v3.51); BOX = the gold range boxes", 1),
])

# ---------------- Api.java, build.sh ----------------
rep(A + "Api.java", [
 ('static final String USER_AGENT = "btmm-adr-widget/3.50";', 'static final String USER_AGENT = "btmm-adr-widget/3.51";', 1),
])
rep("android/btmm-adr-widget/build.sh", [
 ('VERSION_CODE="${VERSION_CODE:-72}"', 'VERSION_CODE="${VERSION_CODE:-73}"', 1),
 ('VERSION_NAME="${VERSION_NAME:-3.50}"', 'VERSION_NAME="${VERSION_NAME:-3.51}"', 1),
])

# ---------------- MasterPatternJvmTest.java ----------------
TEST = "android/btmm-adr-widget/test/MasterPatternJvmTest.java"
rep(TEST, [
 (""" * Desktop JVM check of the v3.49 Master Pattern helpers:
""",
  """ * Desktop JVM check of the v3.49 Master Pattern helpers (and v3.51: 6 boxes kept,
 * firstBoxes / nextBoxCount / boxCount for the MP box-count chip):
""", 1),
 ("""        if (fails == 0) System.out.println("MasterPatternJvmTest: all checks passed");
""",
  """        // --- v3.51: box-count chip helpers (1..6 boxes, oldest first) + 6 boxes kept
        eq("MAX_BOXES = 6 (was 5)", MasterPattern.MAX_BOXES, 6);
        eq("nextBoxCount 1 -> 2", MasterPattern.nextBoxCount(1), 2);
        eq("nextBoxCount 2 -> 3", MasterPattern.nextBoxCount(2), 3);
        eq("nextBoxCount 3 -> 4", MasterPattern.nextBoxCount(3), 4);
        eq("nextBoxCount 4 -> 5", MasterPattern.nextBoxCount(4), 5);
        eq("nextBoxCount 5 -> 6", MasterPattern.nextBoxCount(5), 6);
        eq("nextBoxCount 6 -> 1 (back to the oldest box)", MasterPattern.nextBoxCount(6), 1);
        eq("nextBoxCount 0 -> 1", MasterPattern.nextBoxCount(0), 1);
        eq("nextBoxCount 7 -> 1", MasterPattern.nextBoxCount(7), 1);
        eq("nextBoxCount -1 -> 1", MasterPattern.nextBoxCount(-1), 1);
        eq("boxCount 1", MasterPattern.boxCount(1), 1);
        eq("boxCount 6", MasterPattern.boxCount(6), 6);
        eq("boxCount 0 -> 1", MasterPattern.boxCount(0), 1);
        eq("boxCount -4 -> 1", MasterPattern.boxCount(-4), 1);
        eq("boxCount 7 -> 6", MasterPattern.boxCount(7), 6);
        eq("boxCount 99 -> 6", MasterPattern.boxCount(99), 6);

        List<MasterPattern.Box> six = MasterPattern.detect(sixBoxes());
        eq("detect keeps all 6 boxes (v3.51)", six.size(), 6);
        eq("6 boxes: first box bars", six.get(0).start + "-" + six.get(0).end, "4-16");
        eq("6 boxes: last box bars", six.get(5).start + "-" + six.get(5).end, "104-116");
        eqD("6 boxes: newest box centre", six.get(5).centre, 1.1030);
        eq("6 boxes: all confirmed", six.get(0).confirmed && six.get(5).confirmed, true);
        eqD("mpLevel with 6 boxes: newest confirmed centre", MasterPattern.mpLevel(sixBoxes()), 1.1030);

        // firstBoxes: the OLDEST boxes first (1 = box 1 only, 2 = box 1 + 2, ..., 6 = all boxes oldest to newest).
        List<MasterPattern.Box> fb1 = MasterPattern.firstBoxes(six, 1);
        eq("firstBoxes 1: count", fb1.size(), 1);
        eq("firstBoxes 1: the OLDEST box (bars 4-16)", fb1.get(0).start + "-" + fb1.get(0).end, "4-16");
        List<MasterPattern.Box> fb2 = MasterPattern.firstBoxes(six, 2);
        eq("firstBoxes 2: count", fb2.size(), 2);
        eq("firstBoxes 2: the two oldest boxes (4-16, 24-36)", fb2.get(0).start + "-" + fb2.get(0).end + "," + fb2.get(1).start + "-" + fb2.get(1).end, "4-16,24-36");
        eq("firstBoxes 3: oldest three", MasterPattern.firstBoxes(six, 3).get(2).start, 44);
        eq("firstBoxes 4: oldest four", MasterPattern.firstBoxes(six, 4).get(3).start, 64);
        eq("firstBoxes 5: oldest five", MasterPattern.firstBoxes(six, 5).get(4).start, 84);
        List<MasterPattern.Box> fb6 = MasterPattern.firstBoxes(six, 6);
        eq("firstBoxes 6: all six", fb6.size(), 6);
        eq("firstBoxes 6: newest is the 6th box (104-116)", fb6.get(5).start, 104);
        eq("firstBoxes 6: same box objects as detect", fb6.get(0) == six.get(0) && fb6.get(5) == six.get(5), true);
        eq("firstBoxes 99: clamped to six", MasterPattern.firstBoxes(six, 99).size(), 6);
        List<MasterPattern.Box> fb0 = MasterPattern.firstBoxes(six, 0);
        eq("firstBoxes 0: clamped to the oldest box", fb0.size() + ":" + fb0.get(0).start, "1:4");
        List<MasterPattern.Box> one = MasterPattern.detect(confirmed());
        eq("firstBoxes 4 with one box: all one", MasterPattern.firstBoxes(one, 4).size(), 1);
        eq("firstBoxes on empty list", MasterPattern.firstBoxes(new ArrayList<MasterPattern.Box>(), 3).size(), 0);
        eq("firstBoxes on null list", MasterPattern.firstBoxes(null, 3).size(), 0);
        eq("firstBoxes on trend boxes (none)", MasterPattern.firstBoxes(MasterPattern.detect(trend()), 3).size(), 0);

        if (fails == 0) System.out.println("MasterPatternJvmTest: all checks passed");
""", 1),
])
s = io.open(TEST, encoding="utf-8").read()
SIX = """
    /**
     * Six contraction boxes in one series (bars 0..124), the v3.51 port of
     * sixBoxesRows() in alerts/master-pattern-test.mjs: box 1 = confirmed()
     * (4-16), then box 2 (24-36), box 3 (44-56), box 4 (64-76), box 5
     * (84-96), box 6 (104-116). Every box has its two expansion legs.
     */
    static List<ChartData.Candle> sixBoxes() {
        List<ChartData.Candle> rows = new ArrayList<ChartData.Candle>();
        for (int i = 0; i < 125; i++) rows.add(base(i));
        List<ChartData.Candle> f = confirmed();
        for (int i = 0; i < 25; i++) rows.set(i, f.get(i));
        // box 2 (24-36): hi 1.1080, lo 1.0970; legs 40 (1.0950) / 44 (1.1100)
        rows.set(28, c(28, 1.1, 1.1, 1.097, 1.0993));
        rows.set(32, c(32, 1.1, 1.107, 1.1002, 1.1005));
        rows.set(36, c(36, 1.1, 1.1003, 1.099, 1.0994));
        rows.set(40, c(40, 1.1, 1.104, 1.095, 1.1));
        rows.set(44, c(44, 1.1, 1.11, 1.1, 1.105));
        // box 3 (44-56): hi 1.1100, lo 1.0960; legs 60 (1.0940) / 64 (1.1110)
        rows.set(48, c(48, 1.1, 1.1, 1.096, 1.0985));
        rows.set(52, c(52, 1.1, 1.109, 1.1002, 1.1005));
        rows.set(56, c(56, 1.1, 1.1, 1.097, 1.099));
        rows.set(60, c(60, 1.1, 1.104, 1.094, 1.1));
        rows.set(64, c(64, 1.1, 1.111, 1.1, 1.105));
        // box 4 (64-76): hi 1.1110, lo 1.0950; legs 80 (1.0930) / 84 (1.1120)
        rows.set(68, c(68, 1.1, 1.1, 1.095, 1.098));
        rows.set(72, c(72, 1.1, 1.1095, 1.1002, 1.1005));
        rows.set(76, c(76, 1.1, 1.1, 1.0965, 1.0985));
        rows.set(80, c(80, 1.1, 1.104, 1.093, 1.1));
        rows.set(84, c(84, 1.1, 1.112, 1.1, 1.106));
        // box 5 (84-96): hi 1.1120, lo 1.0940; legs 100 (1.0920) / 104 (1.1130)
        rows.set(88, c(88, 1.1, 1.1, 1.094, 1.0975));
        rows.set(92, c(92, 1.1, 1.1105, 1.1002, 1.1005));
        rows.set(96, c(96, 1.1, 1.1, 1.096, 1.098));
        rows.set(100, c(100, 1.1, 1.104, 1.092, 1.1));
        rows.set(104, c(104, 1.1, 1.113, 1.1, 1.106));
        // box 6 (104-116): hi 1.1130, lo 1.0930; legs 120 (1.0910) / 124 (1.1140)
        rows.set(108, c(108, 1.1, 1.1, 1.093, 1.0965));
        rows.set(112, c(112, 1.1, 1.1115, 1.1002, 1.1005));
        rows.set(116, c(116, 1.1, 1.1, 1.095, 1.0975));
        rows.set(120, c(120, 1.1, 1.104, 1.091, 1.1));
        rows.set(124, c(124, 1.1, 1.114, 1.1, 1.107));
        return rows;
    }
}
"""
idx = s.rstrip().rfind("\n}")
assert idx > 0
s = s[:idx] + "\n" + SIX
io.open(TEST, "w", encoding="utf-8", newline="\n").write(s)
print("ok sixBoxes helper")

# ---------------- alerts/master_pattern.mjs ----------------
rep("alerts/master_pattern.mjs", [
 ("export const MP_MAX_BOXES = 5;\n",
  "export const MP_MAX_BOXES = 6; // v3.51: 6 boxes kept (was 5), same as MasterPattern.java (MP box-count chip on the widget)\n", 1),
])
rep("alerts/master-pattern-test.mjs", [
 ("  const six = detect(sixBoxesRows());\n  eq(\"detect: last 5 boxes kept (box 1 dropped)\", six.map((z) => [z.start, z.end]), [[24, 36], [44, 56], [64, 76], [84, 96], [104, 116]]);\n  ok(\"detect: all 5 boxes confirmed with their legs\", six.every((z) => z.confirmed) && near(six[0].centre, 1.1025) && near(six[4].hi, 1.113) && near(six[4].lo, 1.093) && near(six[4].leg1Low, 1.091) && near(six[4].leg2High, 1.114));\n",
  "  const six = detect(sixBoxesRows());\n  eq(\"detect: last 6 boxes kept (v3.51: box 1 is not dropped)\", six.map((z) => [z.start, z.end]), [[4, 16], [24, 36], [44, 56], [64, 76], [84, 96], [104, 116]]);\n  ok(\"detect: all 6 boxes confirmed with their legs\", six.every((z) => z.confirmed) && near(six[0].centre, 1.102) && near(six[1].centre, 1.1025) && near(six[5].hi, 1.113) && near(six[5].lo, 1.093) && near(six[5].leg1Low, 1.091) && near(six[5].leg2High, 1.114));\n", 1),
 ("  ok(\"6 boxes: older boxes marked seen (5 confirmed keys)\", Object.keys(st.mpAlerts.seen).filter((k) => k.endsWith(\"|confirmed\")).length === 5);\n",
  "  ok(\"6 boxes: older boxes marked seen (6 confirmed keys)\", Object.keys(st.mpAlerts.seen).filter((k) => k.endsWith(\"|confirmed\")).length === 6);\n", 1),
])
print("ALL PATCHES OK")
