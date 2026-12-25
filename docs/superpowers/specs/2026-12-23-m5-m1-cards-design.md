# Pair Chart M5 and M1 cards — design

Date: 2026-12-23
Status: approved (user: add the dashed extension lines to the M1 boxes too); live again from 2026-12-24 00:25 UTC (wire v6 restored after the v3.3 M1-only change was reverted; app v3.9 / versionCode 30). Rebuilt 2026-12-24 00:55 UTC: M1 card redrawn as `ChartDraw.renderM1`, M15 card moved to a fixed 96-slot UTC-day axis, time frame prefs store labels (app v3.10 / versionCode 31); M15 card moved to the 2-hour short-card window (app v3.12 / versionCode 33)

## Intent

Add two time frames to the Pair Chart widget:

- **M5 card**: 5-minute candles of the last 2 hours, with a rolling gold
  box on the last 60 minutes and dashed high/low extension lines to show
  breaks of the box.
- **M1 card**: 1-minute candles of the last 2 hours, with a gold box on the
  first half hour of each hour (HH:00-HH:30 UTC).

E8 has no 30-second candles, so the M1 card replaces the 30-second idea.
Both cards are charts only: no alerts. The blue time frame chip cycles
H1 -> M15 -> H8 -> M5 -> M1 -> H1.

## Cards

| Card | Candles | Window | Gold box | New box |
|------|---------|--------|----------|---------|
| M5 | 5-minute | last 2 hours (24 slots, ends at newest candle) | last 60 minutes (12 slots) | rolls each 5-minute bucket |
| M1 | 1-minute | last 2 hours (120 slots, ends at newest candle) | first 30 minutes of each hour (HH:00-HH:30 UTC), up to 3 in the window | each whole UTC hour |

- Window ends at the newest candle, so on a closed market (weekend) the
  card shows the last 2 hours of trading (like the M15 card shows the last
  saved session).
- Box high/low = highest high / lowest low of the candles inside the box.
  A forming box (current hour before HH:30) uses the candles so far.
- M5 dashed lines: from the box high and box low, a gold dashed horizontal
  line runs 5 candle slots to the right of the box into blank space. The
  plot has 29 columns: 24 candle slots + 5 extension slots.
- M1 card: each box also gets the same 5-slot gold dashed high/low
  extension lines (approved change). They run from the box right edge to
  5 slots right, over the candles that follow the box (for the forming box,
  into the blank space). Full card plot: 120 candle slots + 5 extension
  slots = 125 columns.
- Box tag inside the box: `60 MIN` (M5), `30 MIN` (M1).
- Right axis: gold `H ...` / `L ...` of the box (M5: the box; M1: the
  newest box in the window).
- Header: blue chip `M5` / `M1`; second chip `2 hours`.
- Footer:
  - M5: `Last 60 min 09:45-10:45 ET · H ... · L ... · ... pips`
  - M1: `First 30 min 10:00-10:30 ET · H ... · L ... · ... pips` (newest box)
  - No data: `Last 60 min · no candles yet` / `First 30 min · no box yet`.
- Mini card: close-price line of the window over a light gold band on the
  box span, dot at the live price (same as the M15 mini card).
- Time grid: M5 -> dotted line every 30 minutes, labels at window start,
  box start and window end (ET). M1 -> dotted line at each whole hour,
  labels at window start, whole hours and window end (ET).

## Server data

New state `st.shortcharts` (v1), saved in the same state value (no extra
KV write):

```
{ v: 1, builtAt, symbols: { E8: { e8, name, prec, pip,
  m5: [[t,o,h,l,c], ...],   // rolling 5-minute buckets, last 2.5 hours (30)
  m1: [[t,o,h,l,c], ...],   // rolling 1-minute candles, last 2.5 hours (150)
  updatedAt } }, errors: [] }
```

- `refreshShortCharts(env, st, now, e8Call, syms, recentByE8)` in
  `alerts/pair_chart.mjs`, called from `runCheck` after the other chart
  refreshes.
- Normal path: merges the 1-minute candles the run already fetched into
  the 5-minute buckets (`mergeM5`) and the 1-minute list (`mergeM1`). No
  extra E8 call.
- Backfill (first run, new pair, or gap > 7 min): two E8 calls per pair:
  `e8_trade_history` resolution `5` and resolution `1`, from = now - 2.5 h
  to now. Only on a gap, so the 10,000 calls/day budget holds.
- Trim: keep the newest 30 five-minute buckets and the newest 150
  one-minute candles. A closed market keeps the last saved candles; an
  empty first fetch stores nothing for that pair.
- A failed pair keeps its previous data (listed in errors); a fatal error
  is rethrown.

## Wire `/api/charts` v6

Top level adds: `m5: 300, m1: 60, m5Win: 7200, m1Win: 7200, m5Box: 3600,
m1Box: 1800, ext: 5`.

Per symbol adds (built on read from `st.shortcharts`, no extra state):

```
m5: [[t,o,h,l,c], ...],     // last 24 buckets, from newest - 23 * 300
m5From, m5BoxFrom, m5BoxH, m5BoxL,
m1: [[t,o,h,l,c], ...],     // last 120 minutes, from newest - 119 * 60
m1From, m1Boxes: [{ from, high, low }, ...],   // HH:00-HH:30 boxes in the window
shortUpdatedAt
```

Missing `st.shortcharts` -> empty arrays and null box values.

## Android

- `ChartData`: `V = 6`; `TF_M5 = 3`, `TF_M1 = 4`; chip cycle
  H1 -> M15 -> H8 -> M5 -> M1 -> H1; `nextTf`, `tfLabel`, `footerBase`,
  `footer`, `spanLabel`, `candlesOf`, `compact`, `fromPayload`, `RULES`
  and summary text updated.
- `ChartDraw`: `renderM5` + `renderM1` (full card) and `renderMiniM5` +
  `renderMiniM1` (mini card).
- `ChartWidgetProvider`: accept the two new time frames, signature, no-data
  text for the two cards.
- App version 3.1 (versionCode 22); help text and widget description list
  the five time frames.

## Tests and checks

- `alerts/chart-test.mjs`: `refreshShortCharts` (first run, normal path no
  calls, gap backfill, trim, weekend keep), `buildChartsStatus` v6 fields
  (M5 window and box, M1 boxes, short windows, missing state), constants.
- `alerts/test-e2e.mjs`: fake E8 feed answers resolution `5`; `st.shortcharts`
  saved after run 1 and merged in run 2; wire v6.
- `alerts/phone-server-test.mjs`: `stateSummary` counts `shortCharts`.
- `node --check` on the changed modules; APK build (`build.sh`), badging
  check, copy to the phone, live `/api/charts` v6 check.

## Non-goals

- No alerts on the M5 and M1 cards.
- No change to the H1, M15, H8 cards or to the alert engine.
- No new E8 call in the normal 2-minute path.

## Rebuild (2026-12-24 00:55 UTC, app v3.10 / versionCode 31)

- M1 card: `ChartDraw.renderM1` replaces the shared M1 path (the M5 card
  keeps `renderShort`). 120 one-minute slots + 5 extension slots; gold
  30-minute boxes = the first half hour of each UTC hour (HH:00-HH:30), a
  forming box ends at the newest candle; 30 MIN tag on a white plate drawn
  after the candles; dashed H/L extension lines 5 slots right; right-axis
  H/L of the newest box; dotted hour grid; ET labels window start, whole
  hours, window end.
- M15 card: fixed 96-slot UTC-day axis (00:00-24:00 UTC, one slot per
  15-minute bucket), so the candles do not grow when the UTC day is young;
  the gold Asia box is the whole 00:00-07:00 UTC window (28 slots) with the
  Asia high/low so far; ET labels 19:00 (00:00 UTC), every 3 h, 19:00 (UTC
  day end); the mini card uses the same fixed axis and band.
- M15 card again, 2026-12-24 01:20 UTC (app v3.12): the user asked for a
  2-hour 15-minute chart, not a daily chart. `renderM15` / `renderMiniM15`
  now use the short-card layout: 8 fifteen-minute slots + 5 extension slots
  (13 columns); gold Asia box = the part of 00:00-07:00 UTC inside the
  2-hour window (forming box ends at the newest candle; box ends at 07:00
  UTC when it reaches the London open), dashed H/L extension lines 5 slots
  right, gold H/L on the right axis, ASIA tag, dotted hour grid, ET labels
  window start / whole hours / window end; span chip "2 hours".
- Prefs: `chart_tf_<id>` now stores a label ("M15", "H1", "H8", "M5",
  "M1"); old ints 0 M15, 1 H1, 2 H8, 3 or 4 M1 (the M1 widget saved under
  v3.3-v3.8 showed the M5 card in v3.9).
- Live price change, all cards, 2026-12-24 01:52 UTC (app v3.13): the user
  asked to remove the dashed blue live price line (it hides the analysis),
  keep the blue dot, show the live spread and make the LIVE chip glow or
  breathe. `ChartDraw.drawLive()` is now the one live marker for H1, H8,
  M15, M5 and M1: dot on the right edge, bold blue price on a white plate,
  small "spread 0.6" line under it (ask - bid in pips; hidden without a
  quote). Mini cards keep the dot only (no link line). The spread comes
  from the E8 terminal ticks endpoint (`/api/ticks`, public) read by the
  tick into `st.ticks`, served on /api/charts as optional `bid` / `ask`
  with `ticksAt` (wire stays v6). LIVE chip: `chip_live_bright` /
  `chip_live_dim` alternate on each widget rebuild (no animation possible
  on a home screen widget; the step between two glows is the breathing).
- M15 window mockups, 2026-12-24 01:36 UTC (no app change): four preview
  pictures of a rolling 15-minute chart ending at the newest candle with
  yesterday's closed Asia box and today's forming Asia box (24 / 30 / 36 /
  48 hours = 96 / 120 / 144 / 192 candles) in `shots/preview_pair_m15_*`.
  Backup option; the M15 card is still the 2-hour card of v3.12.
- M15 and M5 cards removed, 2026-12-24 02:06 UTC (app v3.14, wire v7): the
  user asked to delete the 15 minute widget and the 5 minute widget. The
  remaining cards are H1, H8 and M1; the chip cycles H1 -> H8 -> M1. A saved
  M15 time frame (label or old int 0) reads as H1, a saved M5 (label or old
  int 3) reads as M1. `ChartDraw`: `renderM15`, `renderMiniM15` and
  `renderShort` deleted, `renderMiniM1` is the M1-only mini renderer.
  `ChartData` V=7: no M15 / M5 fields or parsers; `compact()` keeps H1, H8,
  M1, bid and ask. Server wire v7: only H1, H8 and M1 cards plus bid / ask /
  ticksAt; `shortcharts` v2 holds M1 only (1-minute fetch only, no 5-minute
  fetch); `st.charts` (M5 day chart) stays for the box sweep alerts, the
  Pair Chart alerts and the Asia report. The M15 window mockups in `shots/`
  stay as a backup only.

## Note (2026-12-24)

The next widget is a separate one: see
`docs/superpowers/specs/2026-12-24-hl-break-widget-design.md` (High/Low
Break, wire v8, app v3.15). The Pair Chart cards above are unchanged.
