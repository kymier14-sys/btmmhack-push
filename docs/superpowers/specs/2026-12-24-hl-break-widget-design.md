# High/Low Break widget (design) — 2026-12-24

Status: approved by the user in chat (mockup `shots/preview_hl_break_widget_mock.png`).
First of two indicators from the user's other platform: "High/Low Break
Alerts". This build is the chart widget only (user: "chart only for now").
Alerts and the extra alert-only timeframes TF1-TF3 come later.

## What the user sees

A new home-screen widget, **High/Low Break**, next to Pair Chart. Same white
card look and chrome: pair title, blue high/low time frame chip
("15m ▾" / "H1 ▾" / "4h ▾", tap = next time frame), the chart chip "5m"
(grey, fixed), the LIVE chip (breathing glow) and the pink SYNC chip, the
chart, one footer line.

Chart (5-minute candles of the pair):
- The window is the previous completed high/low period plus the current
  period, aligned to UTC period starts: 15m = 6 five-minute candles, 1h = 24,
  4h = 96, plus 5 blank slots on the right (Line Offset 5).
- Previous period high and low: two solid black lines (width 1) from the
  start of the previous period to 5 slots right of the newest candle, with a
  small bold "H" and "L" label right after each line end.
- Dotted grid line at each period boundary in the window; ET time labels:
  window start, current period start, window end.
- Blue dot on the right edge of the plot at the live price, bold blue price on
  a white plate, live spread line under it (ask - bid in pips), as on the
  Pair Chart cards (v3.13).
- Footer: "Prev 1h H 27,883.07 · L 27,778.67 · 104.4 pips" ("Prev 15m ...",
  "Prev 4h ..."). No lines yet in the window: "Prev 1h · no high/low yet".
- Mini card (sizes below 162 x 174 dp): pair short name, state chip, live
  price, change in pips (tall enough), tiny close line with the two dark
  high/low lines and the live dot.

Time frames: 15m -> 1h -> 4h -> 15m (default 1h), saved per widget (prefs
`hl_tf_<id>` = "15m" / "H1" / "4h"; `hl_pair_<id>` = e8). One widget = one
pair, same pair picker as Pair Chart (ChartConfigActivity). The monitored
pairs on the server follow the Pair Chart and High/Low Break widgets on the
screen together (same 12-pair limit, same POST /api/widget-pairs).

## Approaches considered

- **Data source for the 5-minute candles.** (a) Reuse the UTC-day 5m chart
  `st.charts`: no, it starts at 00:00 UTC, so it is empty for the 4h window
  early in the UTC day. (b) New rolling 5-minute buffer `st.hl5charts` (v1,
  12 hours = 144 buckets per pair, one E8 "5" history fetch on the first run
  and after a gap of 7 min, merged from the 1-minute bars of each tick like
  every other chart): chosen. No extra E8 call in the normal path. Daily/1h/4h
  E8 candles were checked on the phone: E8 has "1","5","15","60","240","D",
  "W","M" (no 30m). The previous high/low of 15m, 1h and 4h is rolled up from
  the 5m buffer (3 / 12 / 48 buckets), so the lines and the chart always agree.
- **Wire.** (a) New endpoint `/api/hl`: a second poll for one payload the app
  already fetches. (b) Extend GET /api/charts to wire v8 with a per-symbol
  `hl5` (5m candles from the previous 4h period start to now; max 96 rows,
  the 15m and 1h windows are subsets) + `hlFrom` + `hlUpdatedAt`: chosen.
  One fetch, one compact payload, same offline fallback.
- **Card code.** (a) New `HlData` / `HlChartDraw` / `HlWidgetProvider` beside
  ChartData / ChartDraw / ChartWidgetProvider: chosen (a Pair Chart card has
  boxes; this one has previous-period lines; separate model keeps both
  simple). (b) Add a "HL" time frame to Pair Chart: no, the user asked for a
  new widget.
- **Alerts.** Not in this build (user: "Chart only for now").

## Parts

- Server `alerts/pair_chart.mjs`: `HL5_CHART_VERSION = 1`, `HL5_KEEP_SEC =
  43200`, `HL5_BACKFILL_AFTER_SEC = 420`, `refreshHl5Charts()`,
  `hlView()` (rows from the previous 4h period start), `buildChartsStatus`
  wire v8 (+ `hlFrom`, `hl5`, `hlUpdatedAt` per symbol; `st.hl5charts` in
  builtAt and errors). `alerts/worker.mjs`: section 6b4 calls
  `refreshHl5Charts` with the selected pairs and the tick's 1-minute bars.
- App v3.15 (versionCode 36): `HlData.java` (V = 8, pair parse, period
  alignment, previous high/low, footer, compact), `HlChartDraw.java` (full
  and mini render), `HlWidgetProvider.java` (pair and time frame prefs,
  signature skip, breathing LIVE chip, SYNC, chip tap), `ChartConfigActivity`
  picks the provider from the widget info; `ChartWidgetProvider.widgetPairs`
  includes High/Low Break widgets; `AdrStatusService` renders it every tick;
  manifest receiver + `res/xml/hl_widget_info.xml`; strings; help text;
  `Api` 3.15; `build.sh` 36 / 3.15. Layouts `widget_chart.xml` and
  `widget_chart_mini.xml` are reused unchanged (w_tf = high/low time frame,
  w_date = "5m").
- Tests: chart-test (HL5 refresh, trim, closed market, hlView, wire v8 keys),
  test-e2e, phone-server-test, plus the existing suite. Desktop harness:
  render 15m / 1h / 4h and the mini card from a live v8 payload.

## Not in this build

Break alerts (wait for 5-minute close above/below the line, touch alert),
alert-only timeframes TF1-TF3, the second indicator, settings for line
colour / width / text size (fixed: black, solid, 1, small "H" / "L"), the
"30m" time frame (E8 has no 30m candles).

## Addendum (2026-12-24 02:55 UTC): 90-minute vertical lines

Second indicator from the user's other platform, added to the High/Low Break
chart (both cards) in app v3.16; no server change (wire stays v8).
Inputs from the user's settings screenshot: Anchor Hour (NY time) 9, Anchor
Minute 0, Step (minutes) 90, Line Color black, Line Width 1, Line Style
Solid. The indicator name on the user's platform reads "90-Min Vertical Lines
(24h, Anchor 7:00 NY)"; the anchor used is 9:00 NY (the input value shown)
and is one constant in `HlChartDraw` (`VANCHOR_HOUR_NY`).
`HlChartDraw.vlines(fromSec, toSec)` returns the lines inside the chart
window: 09:00 New York time each day (Calendar, America/New_York, DST aware)
+ k x 5400 s for k = 0..15 (24 h = 16 steps: 09:00, 10:30, 12:00 ... 07:30
NY). Full card: solid black lines, width 1, plotT..plotB at the exact time
position, drawn after the dotted period grid and behind the candles; only
inside the candle window (previous + current period), none in the 5
extension slots. Mini card: same lines, thinner, behind the close line.

