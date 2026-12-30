# Master Pattern + BOX chips on the Pair Chart widget (design) — 2026-12-25

Status: approved by the user and built in app v3.29 (versionCode 51);
BOX double-tap rule built in app v3.33 (versionCode 55).
User picks: Master Pattern **look B** ("Clean levels", picture
`shots/preview_master_pattern_options.png`), chip layout **option 3**
(both chips at the right end of the bottom panel, picture
`shots/preview_widget_boxes_chip.png`), chip texts **MP** and **BOX**.

## What the user sees

Two new chips at the right end of the bottom panel of the Pair Chart full
card (`w_panel`), after the size stepper (the stepper is blank on Candles,
so on Candles the chips stand alone at the right):

```
[ Candles ▾ ]                 ◀  25  ▶  pips   [ MP ] [ BOX ]
```

- **MP** = Master Pattern (look B). On / off for **this widget only**
  (prefs `chart_mp_<id>`, default off). Grey `#55677C` = off, blue
  `#2F7FE0` = on, white bold text 8.2 sp, pad x 5.2 dp / y 3.4 dp (scaled
  with the widget scale). The indicator is drawn on the Candles chart of
  all four time frames (H1, M15, H8, M1). Renko / Range / P&F do not draw
  it; the chip keeps its state for the widget.
- **BOX** = the gold range boxes (M15 Asia, H1 last week, H8 last month,
  M1 first 30 minutes). Since v3.33: **1 tap** turns the boxes off (or on)
  for **that card only** (prefs `chart_boxes_card_<id>`; no key = follow
  the all-cards choice); **2 quick taps** on the same BOX chip turn them off
  (or on) for **all Pair Chart cards** at once (prefs `chart_boxes_on`, the
  all-cards choice): all off when every card already shows boxes, else all
  on; the per-card settings are dropped. A single tap acts after 0.35 s
  (`BoxRule.DOUBLE_TAP_MS`), to tell one tap from two. Blue = on, grey = off.
  When the boxes of a card are off: no gold box fill, no dashed border, no
  tag (ASIA / LAST WEEK / LAST MONTH / 30 MIN), no gold H / L axis values,
  no box H / L plates and no dashed extension lines; the footer reads
  `Boxes off · 1 tap BOX = this card · 2 taps = all cards`. The mini cards
  lose their light gold band. High/Low Break and Pattern Agent cards have
  no range boxes, so nothing changes there.
- Mini cards (under 162 x 174 dp) have no chips and no Master Pattern
  drawing (too small); they follow the all-cards BOX choice for the gold
  band. New cards start with boxes on (`setPair` saves their own pref
  true); existing cards keep their look (no own pref = follow the all-cards
  choice).
- Both chips vibrate on tap (Haptic.tick). A single tap on BOX redraws that
  card only (`renderOne`); a double tap redraws all Pair Chart widgets
  (LAST_SIG cleared + `renderAll`).

## Master Pattern rules (fixed numbers for the widget)

From the TRADE ATS video "Defining Master Pattern Contraction Points"
(manual drawing rules, so simple fixed numbers):

- Swing high / low: a bar with 3 higher highs / 3 lower lows on the left
  and 3 on the right (3 + 3 fractals). Two swings of the same type in a
  row: keep the more extreme one (simple zigzag).
- Contraction: **2 lower swing highs + 2 higher swing lows in a row**:
  four alternating swings H-L-H-L or L-H-L-H where each high is below the
  previous high and each low is above the previous low. Overlapping
  windows merge into one zone.
- Box: highest high and lowest low of the tightening zone (first swing
  bar to last swing bar).
- Centre line = (box high + box low) / 2 = **sensitive price level**.
- Expansion legs after the zone, within 20 bars: leg 1 = lowest low
  below the box low; leg 2 = first high above the box high after leg 1
  (circle 2 on the highest high up to that bar). The box is **confirmed**
  when both legs exist; otherwise it is **waiting**.
- The last 5 boxes are kept. Boxes, legs and labels outside the visible
  bars are skipped.

## Look B drawing (`ChartDraw.drawMasterPattern`)

- Box: no fill, thin grey `#788394` rectangle, solid when confirmed,
  dashed when waiting.
- Orange `#F57C00` sensitive price line from the box left edge to the
  right edge of the plot at the centre price; dashed on a waiting box.
- Newest confirmed box: orange price tag on the right axis with the
  centre price in white bold; small orange "sensitive level" label above
  the line, right aligned near the axis, with a white halo.
- Confirmed boxes: grey `#55677C` circles with a white "1" (below the
  low of leg 1) and "2" (above the high of leg 2).
- Drawn after the candles and before the blue live dot.

## Code

- New `MasterPattern.java`: pure Java, `detect(candles)` -> list of
  `Box { start, end, hi, lo, centre, confirmed, leg1, leg2, leg1Low,
  leg2High }` (LEFT 3, RIGHT 3, CONFIRM_BARS 20, MAX_BOXES 5).
- `ChartDraw`: `render(..., type, sizePips, levels, boxes, mp)` and
  `render(..., boxes, mp)` candle overloads (old overloads delegate with
  boxes = true, mp = false); `renderH1` / `renderH8` / `renderM1` /
  `renderM15` take `boxes, mp`; the box flag gates the gold box of each
  card (`boolean box = boxes && ...`, `nb = 0`, the Asia box loop);
  `renderAlt` gold band gated by `boxes`; `renderMini(..., boxes)` and
  the four mini renderers gate the light gold band; `drawMasterPattern`
  draws look B on the candle cards.
- `ChartData`: `FOOTER_BOXES_OFF` text; `RULES` text updated.
- `ChartWidgetProvider`: `ACTION_MP` (`btmmchart://mp/<id>`, request code
  id * 10 + 8), `ACTION_BOX` (`btmmchart://box/<id>`, id * 10 + 9);
  prefs `chart_mp_<id>` (per widget, default off), `chart_boxes_on`
  (global, default on); MP / BOX in the render signature; footer text
  when the boxes are off; chip colors in `buildViews`; chip text size and
  padding in `applyScale`; `chart_mp_<id>` removed in `onDeleted`.
- `res/layout/widget_chart.xml`: `w_mp` and `w_box` TextViews at the end
  of `w_panel` (after `w_unit`), grey background, white bold 8.2 sp.
- `build.sh` 51 / 3.29, `Api.USER_AGENT` 3.29, `MainActivity` help text,
  `strings.xml` chart description.

## Checks

- Build (`bash build.sh`), `alerts/widget-layout-test.mjs` (13 files,
  0 bad), JVM tests `PatternJvmTest` and `TradePlanJvmTest`, and a
  desktop JVM check of `MasterPattern.detect` on a synthetic contraction
  (box high / low / centre, leg bars, confirmation, waiting box, last 5
  boxes).
- APK deployed to the phone (versionCode 51); the chips and look B on
  the phone were not seen (no screenshots from Termux).

## v3.33: BOX double-tap rule

- `BoxRule.java` (pure Java): `DOUBLE_TAP_MS = 350`,
  `isDoubleTap(firstMs, firstId, nowMs, secondId)`, `afterSingleTap`,
  `allAfterDoubleTap`, `cardOn(allCardsOn, own)`.
- `ChartWidgetProvider`: `chart_boxes_card_<id>` own card pref (removed in
  `onDeleted`, set true by `setPair` for a new card); `chart_boxes_on` =
  all-cards choice (double tap; followed by mini cards and by cards with no
  own key). `boxesOn(context, id)`, `boxesAllOn`, `setBoxesCard`,
  `setBoxesAll` (drops all `chart_boxes_card_*` keys), `everyCardOn`.
  `ACTION_BOX` -> `boxTap(context, id)`: first tap held 350 ms on the
  main-thread `Handler`; second tap on the same chip within 350 ms cancels
  it and sets all cards; another card or a slow tap flushes the held single
  tap first. `renderIds` gives mini cards the all-cards state.
- Text: `FOOTER_BOXES_OFF`, `RULES`, `MainActivity` help, `strings.xml`.
- `build.sh` 55 / 3.33, `Api.USER_AGENT` `btmm-adr-widget/3.33`.
- Checks: build exit 0 (196,235 B, sha256
  `8c725713f4d671eeeca82e9205818b17f890e895e294b77eeae0823f4de3b223`),
  `BoxJvmTest`, `DashJvmTest`, `PatternJvmTest`, `TradePlanJvmTest` pass;
  APK on the phone (install needs a tap). Not seen on the phone screen.

## Not in this build

- Master Pattern drawing on Renko / Range / P&F.
- Master Pattern on High/Low Break, Pattern Agent or mini cards.
- Alerts, arrows, scans or server changes (widget-only drawing; no
  server change, `/api/charts` stays v8).

Not financial advice.
