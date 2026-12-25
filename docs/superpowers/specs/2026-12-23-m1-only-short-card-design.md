# Pair Chart: remove the M5 card (1-minute half-hour box card only) — design

Date: 2026-12-23
Status: superseded — reverted by the user request on 2026-12-24 00:25 UTC (app v3.9 / versionCode 30, server wire v6): the M5 card and the five-frame chip cycle H1 → M15 → H8 → M5 → M1 → H1 are back; the M1 card stays (first-half-hour boxes)

## Intent

You asked to change the M5 (5-minute) card to 1-minute candles with the
half-hour boxes, the same rules as the M1 card. The M1 card already shows
that: 1-minute candles of the last 2 hours, a gold box on the first half
hour of each UTC hour (HH:00-HH:30) and the gold dashed high/low extension
lines. Two chips with the same chart add nothing, so the M5 card and the
M5 chip are removed.

User decision: remove the M5 chip. Widgets that are set to M5 now show the
M1 card.

## Rule

- Pair Chart chip cycle: H1 -> M15 -> H8 -> M1 -> H1 (four time frames).
- M1 card: unchanged (1-minute candles, last 2 hours = 120 slots + 5
  extension slots, half-hour boxes `30 MIN`, dashed lines, footer
  `First 30 min ...`).
- H1, M15 and H8 cards: unchanged.
- Charts only: no alerts on the M1 card (unchanged).

## Server

- `alerts/pair_chart.mjs`: `CHARTS_WIRE_VERSION = 7`,
  `SHORT_CHART_VERSION = 2`.
  - `GET /api/charts` v7: top level drops `m5`, `m5Win`, `m5Box` (keeps
    `m1: 60`, `m1Win: 7200`, `m1Box: 1800`, `ext: 5`). Per symbol drops
    `m5`, `m5From`, `m5BoxFrom`, `m5BoxH`, `m5BoxL`. The M1 fields stay:
    `m1`, `m1From`, `m1Boxes`, `shortUpdatedAt`.
  - `st.shortcharts` v2: per symbol `{ e8, name, prec, pip, m1, updatedAt }`
    (no `m5`). A v1 record is ignored, so the first run after the deploy
    backfills each pair once (one E8 call per pair, resolution `1`).
  - `refreshShortCharts`: merges only `mergeM1`; backfill = one
    `e8_trade_history` call with resolution `"1"`, from = now - 2.5 h;
    trims the newest 150 candles; a closed market keeps the saved candles;
    a failed pair keeps its old data. The normal 2-minute path still makes
    no extra E8 call. Removed constants: `M5_WIN_BUCKETS`, `M5_BOX_SEC`,
    `M5_KEEP_BUCKETS`.
  - The internal 5-minute day chart `st.charts` (M15 card, alerts; `M5_SEC`,
    `mergeM5`, `buildM15`) stays as it is.
- `alerts/worker.mjs`: comments only (runCheck step 6b2, `/api/charts` v7).

## Android app (v3.3, versionCode 24)

- `ChartData`: `V = 7`; `TF_M5` removed; chip cycle H1 -> M15 -> H8 ->
  M1 -> H1; a saved time frame `3` (old M5) reads as M1, so old M5 widgets
  show the M1 card; labels H1 / M15 / H8 / M1; `2 hours` span; `m5`
  fields removed from `compact` / `fromPayload`; `RULES` lists four time
  frames.
- `ChartDraw`: remove `renderM5` and `renderMiniM5`; the M1 renderer is
  used for the M1 chip.
- `ChartWidgetProvider`: `tfOf` maps 3 -> `TF_M1`; M1 no-data text stays.
- `MainActivity` help text, `strings.xml` widget description and the
  picker subtitle: four time frames, cycle H1 -> M15 -> H8 -> M1 -> H1, no
  M5 card text.
- `Api.USER_AGENT = btmm-adr-widget/3.3`; `build.sh` defaults 24 / 3.3.
- Widget pairs sync (v3.2): unchanged.

## Tests and checks

- `alerts/chart-test.mjs`: `refreshShortCharts` (first run 1 call per pair,
  normal path no call, gap backfill, trim, weekend keep, v1 record
  ignored), `buildChartsStatus` v7 fields (M1 window and boxes, no m5
  keys, missing state), constants.
- `alerts/test-e2e.mjs`: `/api/charts` v7; `st.shortcharts` v2 saved after
  run 1 and merged in run 2; no m5 keys.
- `alerts/phone-server-test.mjs`: `/api/charts` v7 asserts; tick summary
  `shortCharts`.
- `node --check`, tests, APK build + badging (versionCode 24 / 3.3), deploy
  `pair_chart.mjs` + `worker.mjs`, restart, live `/api/charts` v7 check,
  copy the APK to both phone paths.

## Non-goals

- No change to the H1, M15, H8 cards or to the alert engine.
- No change to the web page or the widget pairs sync.
