# Chart type panel on the chart cards (design) — 2026-12-24

Status: approved by the user and built in app v3.17 (versionCode 38). User
picks: chart types Candles, Renko (wicks), Range Bars, Point & Figure; one
blue type button (tap = next type) plus a `◀ 25 ▶` stepper; the panel goes on
the High/Low Break card and on the Pair Chart cards; the chart area must show
about 100-200 bricks / bars / boxes; and the High/Low Break **Candles** chart
too shows about 100-200 five-minute candles (user: "Yes, Candles too").
Mockups `shots/preview_hl_break_panel_mock.png`,
`shots/preview_chart_types_dense.png`; final preview
`shots/preview_chart_types_v317.png`.

## What the user sees

A strip at the bottom of the full chart card (High/Low Break and Pair Chart),
under the footer line, about 20 dp high at the 4x4 default size (chart height
minus a 22 dp x sc strip):

```
Prev 1h H 27892.87 · L 27805.17 · 87.7 pips
[ Renko ▾ ]              ◀  8  ▶  pips
```

- Blue type button (`w_type`): shows the current chart type; tap it and the
  card redraws at once with the next type:
  Candles → Renko → Range → P&F → Candles. Saved per widget (`ctype_<id>`).
- Stepper (`w_minus`, `w_size`, `w_plus`, `w_unit` "pips"): brick size
  (Renko), range size (Range Bars) or box size (P&F) in pips (same pip as
  the footer: FX 0.0001, JPY 0.01, indices / oil / BTC 1 point). Steps on a
  ladder: 1, 2, 3, 5, 8, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200,
  250, 300, 400, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000 pips.
  Hidden (INVISIBLE) on Candles: 5m candles have no size.
- Default size (prefs `csize_<id>` not set, "auto"): tries every ladder value
  and picks the one whose object count (bricks / bars / boxes) is nearest
  150, with a bonus for the 100-200 band (`TARGET_OBJ` 150, `MIN_OBJ` 100,
  `MAX_OBJ` 200, `COUNT_LIMIT` 600). The first tap on ◀ or ▶ stores a fixed
  value (prefs `csize_<id>` = pips).
- Mini cards (under 162 x 174 dp) and widgets without candles keep the
  plain card: no panel (too small).

## Chart types (drawn from the candles the card already has)

All four types use the card's own candles: High/Low Break = its 5-minute
rows (12 h buffer); Pair Chart H1 card = hourly candles (2 weeks), H8 card =
8-hour candles (2 months), M1 card = 1-minute candles (last 2 hours).

- **Candles** (default):
  - Pair Chart: the card as it is today (time axis, 30-minute boxes on M1,
    gold last-week / last-month box on H1 / H8, ET labels, live price).
  - High/Low Break (dense, new in v3.17): the newest 12 hours = up to 144
    five-minute candles. Window = 144 five-minute buckets ending at the newest
    candle bucket (`winFrom = floor(last / 300) * 300 - 143 * 300`); the newest
    candle sits at slot 143, then 5 empty slots on the right (Line Offset 5);
    columns = 149. Dotted grid and ET labels at the 3-hour lines; 90-minute
    black lines across the window; the previous high / low lines start at
    `max(prevFrom, winFrom)` (or the left edge when the previous period is
    older) and end 5 bars right of the newest candle, with the H / L labels.
    The server sends the 12 h of rows (`hl5View`), the app keeps them all
    (`hlFrom` is used for the H/L lines only). The mini card uses the same
    12 h window; `changePips` / `changeOf` use the 12 h window. The blue
    time frame chip (15m / H1 / 4h) now selects the previous high/low period
    for the H/L lines and the footer; it no longer changes the candle count.
- **Renko (wicks)**: bricks of the chosen size S (price = S pips x pip), made
  from the candle closes: a brick is added for every S the close moves past
  the last brick close (both directions, one brick reversal). The wick of a
  brick = the high / low of the candle that made the brick where it goes
  past the brick body, capped at one brick. Blue up bricks, red down bricks
  (filled, same colours as the candles), thin wicks.
- **Range Bars**: bars of fixed range R (high - low = R), built from the
  candle high / low / close path in the candle direction (up candle: high
  then low then close; down candle: low then high then close). Every bar
  opens at the previous bar close and closes when price reaches R from the
  bar's other extreme. Drawn like candles (body open -> close, wick to the
  other extreme), blue up / red down. The last bar can still be forming.
- **Point & Figure**: boxes of size B (price), 3-box reversal, built from
  the candle closes. Up columns = blue X, down columns = red O, one box per
  B; the new column starts one box beyond the old column extreme. Boxes are
  drawn in cells of the column width.
- **Dense display**: Renko and Range Bars draw the newest up to 200 objects
  (slot = plot width / count, min slot 1.0 dp x sc); Point & Figure draws the
  newest columns that hold about 150 boxes (`pnfFrom`, max 64 columns). The
  builders count up to `COUNT_LIMIT` 600 objects.
- Renko, Range Bars and P&F have no time axis: no dotted period grid, no
  90-minute vertical lines, no ET time labels, no gold 30-minute boxes (M1
  card). Price overlays stay (they are price levels, not time):
  - High/Low Break: the previous period high and low as two solid black
    lines across the full plot width with the small bold "H" / "L" labels at
    the line ends; live dot, bold blue price and spread line as today.
    Footer unchanged ("Prev 1h H ... · L ... · pips").
  - Pair Chart H1 / H8: the gold last-week / last-month band (fill + dashed
    top / bottom + gold values on the right axis) across the full plot
    width; live price as today. M1: live price only.
  - The blue live dot sits on the right edge at the live price (same as
    candles on the HL card).
- Header chips and footer text stay as today (the blue time frame chip, the
  grey "5m" / span chip, the footer numbers).

## Code

- `ChartTypes.java` (pure Java, no Android imports): type constants
  (0 candles, 1 renko, 2 range, 3 pnf), labels ("Candles", "Renko", "Range",
  "P&F"), `buttonText()` ("Renko ▾"), `next()`, `hasSize()`, prefs
  `ctype_<id>` / `csize_<id>` (shared by both providers, widget ids are
  unique), the pips ladder, `nearestLadder()`, `ladderStep()`, `validPips()`,
  `pipsFor(type, savedPips, candles, pip)`, `rangePips()`.
- `AltChartDraw.java`: builders `renko(candles, S[, limit])`,
  `range(candles, R[, limit])`, `pnf(candles, B[, boxLimit])`, `count()`,
  `pnfFrom(cols, targetBoxes, maxCols)` and the shared drawing helpers
  `drawObjs()` (bricks with wicks, range bars) and `drawCols()` (X / O
  columns) used by both card renderers.
- `HlChartDraw.render(..., type, sizePips)`: candles -> dense 12 h window
  (`HlData.winFrom(p)`, `HlData.WIN_SLOTS` 144, 3-hour grid, 90-minute lines,
  H/L lines from `max(prevFrom, winFrom)`); other types -> `renderAlt`
  (renko / range / pnf from `p.m5`, dense object window, black H/L lines
  across the whole plot, live price, no time labels). `renderMini` draws the
  same 12 h window; `slotOf(t, winFrom, slots)`.
- `ChartDraw.render(..., type, sizePips)`: candles -> the current H1 / H8 /
  M1 cards; other types -> `renderAlt` (renko / range / pnf from the card's
  candles, dense object window; gold band across the full width for H1 / H8;
  live price; no time labels, no gold boxes).
- `HlData`: `WIN_SLOTS` 144, `winFrom(p)`, keeps all `hl5` rows (no
  `cd.t < p.hlFrom` filter in `fromPayload`), `changePips` over the 12 h
  window, RULES text.
- `HlWidgetProvider` / `ChartWidgetProvider`: new actions `ACTION_TYPE`
  (cycle) and `ACTION_SIZE` (minus / plus, direction in the intent data
  `btmmchart://size/<id>/<d>`, `btmmhl://size/<id>/<d>`), intents on
  `w_type`, `w_minus`, `w_plus` (request codes id * 10 + 5 / 6 / 7), type +
  size in the signature; panel text, stepper visibility and text sizes in
  `buildViews` / `applyScale`; chart height minus the 22 x sc dp panel strip;
  prefs removed in `onDeleted`; `HlWidgetProvider.changeOf` over the 12 h
  window.
- `res/layout/widget_chart.xml`: `w_panel` (LinearLayout, horizontal,
  gravity center_vertical) under `w_footer`: `w_type`, a weighted spacer,
  `w_minus`, `w_size`, `w_plus`, `w_unit`. New drawables `panel_bg.xml`
  (light strip #EEF2F6, radius 6 dp, thin #D9E2EC border) and `step_bg.xml`
  (white, radius 4 dp, #CED8E4 border). Text set from code.
- `alerts/pair_chart.mjs`: `hl5View()` returns the last 12 h of 5-minute
  rows (`[floor(now / 300) * 300 - 143 * 300, now]`, at most 144 rows);
  `hlFrom` unchanged; wire stays v8; old app 3.15 / 3.16 still work.
  Tests `chart-test.mjs`, `test-e2e.mjs`, `phone-server-test.mjs` updated.
- `build.sh`: version 3.17 / 38; `Api` UA 3.17; `MainActivity` help text;
  `ChartData.RULES` text.

## Checks (desktop JVM, live v8.17 payload)

- `PanelTest`: 28 / 28. Auto sizes NSDQ High/Low Break (136 rows in the
  12 h window): Renko 8 pips -> 140 bricks, Range 25 -> 159 bars, P&F 8 ->
  144 boxes. GBPUSD Pair H1 (200 rows): Renko 5 -> 196, Range 20 -> 156,
  P&F 8 -> 117; H8: 15 -> 125, 40 -> 161, 15 -> 128; M1: 1 -> 60, 2 -> 88,
  1 -> 58 (1 pip is the ladder minimum). Rows older than `hlFrom` kept, levels
  unchanged; `slotOf` newest = 143, outside window = -1.
- Renders: `shots/preview_chart_types_v317.png` (sheet),
  `shots/preview_hl_break_candles_12h.png`, `preview_hl_break_renko.png`,
  `_range.png`, `_pnf.png`, `preview_pair_renko_h1.png`, `_range_h1.png`,
  `_pnf_h1.png`.

## Not in this build

- Tick (Const Volume), Point Original, TPO: need tick-by-tick / volume data
  that E8 does not give us here (checked: charts and ticks give no volume).
- Renko (no wicks), Mean Renko, Hybrid Renko, Flex Renko, Flexible Period,
  Range Bars w/o gaps: can be added later on the same panel.
- P&F reversal count (fixed 3 boxes), time-frame changes for alt charts.
- No alerts.

Not financial advice.

## 2026-12-25 — Bigger widget chip buttons (preview picture, pick pending)

User request: the chip buttons in the widgets must be bigger (pictures: the
Pattern Agent bottom row with M15 cut to "M…", this bottom panel "Candles ▾",
and the Pair Chart top chips M15 ▾ / LIVE / ↻ SYNC). New rule: show a preview
picture with 3 options first, pick one, then change the app.

- Drawing `shots/preview_widget_chips_options.png` (new
  `btmm_desk/tools/mock_widget_chips.py`; preview drawing, not a phone
  screenshot) at the phone's logged card sizes: Pair Chart / High-Low Break
  252 x 233 dp (sc 0.80), Pattern Agent 343 x 360 dp (sc 1.24); Roboto Bold /
  Regular at system font scale 1.5.
- Changes on the table (chart cards = `ChartWidgetProvider`, `HlWidgetProvider`,
  `widget_chart.xml`; Pattern = `PatternAgentWidgetProvider`,
  `widget_pattern.xml`):
  - **A Medium (~+25 %):** taller chip boxes, one-line chart header stays; TF
    8.2sp, LIVE/SYNC 7.6sp, type chip 8.6sp, bigger stepper; Pattern TF
    11.5sp in wider cells (weights 0.78 / 0.52 / 0.52, ANALYZE 2.88), ANALYZE
    12sp, padding y 6.2.
  - **B Large (~+45 %):** chart header in 2 lines (logo + pair + LIVE + SYNC,
    then TF chip + span); TF 11sp, LIVE/SYNC 10sp, type chip 11sp, panel minH
    31 dp; Pattern TF 12sp, ANALYZE 12.5sp (weights 0.84 / 0.55 / 0.55 /
    2.95), padding y 7.4; chart a little shorter.
  - **C Extra large (~+65 %):** 2-line header; TF 12.8sp, LIVE/SYNC 11.5sp,
    type chip 12.8sp, panel minH 36 dp; Pattern TF 12.5sp, ANALYZE 12.5sp
    (weights 0.92 / 0.62 / 0.62 / 3.30, pad x 5.4), padding y 8.8; shortest
    chart.
- Fit check inside the tool at font scale 1.55: A, B and C fit (spare at
  least 1.1 dp); NOW reproduces the cut M15 (-2.9 dp).
- **Picked: A** (2026-12-25 02:30 UTC), plus a web page panel "Widget chip
  text sizes": 6 sliders (chart TF chip, LIVE, SYNC, bottom type button,
  Pattern TF cells, Pattern ANALYZE), 70–140 %, step 5, 100 % = the A sizes,
  saved to KV `widgetChips` via `GET/POST /api/chip-settings`
  (`alerts/widget_chips.mjs`, `alerts/worker.mjs`; POST needs `x-ui-key` or
  loopback). The widget reads it every 30 s (`Api.fetchChipSettings`, kind 7;
  `AdrStatusService.tick`) and `applyScale` multiplies the chip sp by
  pct / 100 (`Api.chipMul`: tf, live, sync, type, patTf, patAn). Header row
  22 dp and panel 26 dp on the chart cards; Pattern strip and mini card
  unchanged. Implemented in widget v3.27 (versionCode 49, 183,947 B, sha256
  `c1e7801d5f34789c324f11394b0c923c1f854bf6545b6d37eed8c63a278ad7e2`), server
  live on the phone since 02:40 UTC; APK sent to the phone 02:41 UTC (user
  must tap Update).
- **Spread plate preview**: `shots/preview_widget_spread_options.png` (new
  `btmm_desk/tools/mock_spread_options.py`, drawing, not a phone screenshot)
  on the 252 x 233 dp Pair Chart card with Option A chips: NOW white plate
  48 x 23 dp; Option 1 price box only (48 x 12 dp) + "spread 0.6" at the
  right end of the bottom panel (Candles mode); Option 2 no box, blue price
  + grey spread with a white outline; Option 3 dark pill 60 % opaque. Pick
  pending; no chart drawing code changed. Not financial advice.
- **Spread plate pick (2026-12-25 03:40 UTC): blue dot only.** User pick:
  "just keep it as a blue dot". `ChartDraw.drawLive(cv, plotR, u, sc, yP)`
  draws only the blue dot on the right edge; no white plate (`C_PLATE`
  removed), no price text, no spread text. Used by `ChartDraw` (H1, M15,
  H8, M1 and the alternate chart types), `HlChartDraw` and
  `PatternChartDraw`. Widget v3.28 (versionCode 50, 183,947 B, sha256
  `cd09eeb0b242f1b10f8e80c61acaba8d0393849f0268f1d5ea1d9c7ef0b075f8`);
  installed on the phone 03:39 UTC. Preview:
  `shots/preview_widget_spread_dot.png` (`mock_spread_options.py dot`).
  Not financial advice.
