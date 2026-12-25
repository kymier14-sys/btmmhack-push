# M15 "Asia range" card for the Pair Chart widget (v3.18)

Date: 2026-12-24
Status: built (app 3.18, versionCode 39; phone server `alerts/pair_chart.mjs` + `alerts/worker.mjs`; wire v8, optional fields only)

## Ask

Bring the M15 "Asia range" card back of the Pair Chart widget as ONE 15-minute chart with a
good view: today's forming Asia box and the previous day's full Asia box. Before any change
the user asked for after-effect pictures, then picked the window:

| Option | Window | Candles | Look |
|---|---|---|---|
| A | 30 hours | 120 | yesterday's box in full + today's forming box |
| B | 36 hours | 144 | both boxes in full, thinner candles |
| **C (chosen)** | **48 hours** | **192** | two full boxes + older clipped box, thinnest candles |

Pictures: `shots/preview_pair_m15_v317_compare.png` (mockups A/B/C) and, after the build,
the real app-render previews `shots/preview_pair_m15_48h.png`,
`shots/preview_pair_m15_48h_gbpjpy.png`, `shots/preview_pair_m15_48h_renko.png`.

## Card (app)

The v3.17 Pair Chart chrome stays: icon, pair name, blue time frame chip `M15 ▾`, grey chip
`48 hours`, LIVE, `↻ SYNC`, chart, footer line, bottom panel (`Candles ▾`, stepper hidden on
Candles). The time frame chip cycles **H1 → M15 → H8 → M1 → H1** (M15 sits after H1, as in v3.13).

Chart (one rolling 15-minute chart, 192 candle slots + 5 extension slots = 197 columns):

- Window: `m15From = newest bucket − 191 × 900 s`; the newest candle sits at slot 191 and the
  right 5 extension slots stay empty (the live dot is on the right edge of the plot).
- Margins: `mL = mR = 3u`, `mT = 4u`, `mB = 12·sc·u`, right axis `42·sc·u` (same as the M1 card).
- Price range: the window candles + the high / low of every Asia box in the window + the live
  price, padded ±7 %.
- Asia boxes = UTC day 00:00–07:00 (19:00–02:00 ET): gold fill 14 % (`(224,161,0,36)`), dashed
  gold border `(201,148,26)`, rounded 2.5u.
  - **Forming box** (box of the newest candle, `a0 ≤ last < a1`): the right edge is the end of
    the newest candle; high / low run as dashed gold lines from the box to the right edge of
    the plot; "H …" / "L …" in gold (bold 6.6·sc·u) on the right axis at the box top / bottom
    (prefix dropped when the text is wider than the axis − 2u; rows pushed apart when they
    collide). After 07:00 UTC the box stops at 07:00 and keeps its axis values.
  - **Previous full box** (`a0 ≥ winFrom`, not forming): "H …" plate inside the box top-right,
    "L …" plate inside the box bottom-right (bold 6.3·sc·u gold on a white plate, right
    aligned 1.5u from the box edge; the plate may overhang the box left edge, as in the
    chosen mockup).
  - **Clipped older box** (`a0 < winFrom`): gold fill and dashed border only, no H / L values.
  - **"ASIA" tag** on a white plate above the top-left corner of every box (bold 6.6·sc·u,
    gold); clamped inside the box when the box is narrow; moves inside the box top when there
    is no room above.
- 15-minute candles drawn between the box fill and the dashed borders (thin: body 62 % of the
  slot, wick ≤ 0.8u); the box borders and extension lines stay visible over the candles.
- Grid: dotted vertical line every 6 hours ET (ET hours 00, 06, 12, 18), ET from
  `ChartData.etParts` (DST safe). Labels at the bottom: ET date in bold dark at midnight
  ("Tue 22", "Wed 23"); "HH:00" grey at the other lines, dropped when its centre is within
  28 dp (≈ 78 px native) of a date label. Labels are centred on the line and clamped to the plot.
- Live price: blue dot `(31,111,235)` on `plotR`, white plate right-aligned at `plotR` above
  the dot: bold blue price (9.6·sc·u) + grey "spread X" (7.2·sc·u). When the plate would
  cover today's ASIA tag (or the tag's plate, which is clamped inside a narrow box), the
  plate moves left of the box / tag (`plateX = min(box.x0, tag.left) − plateW − 1.5u`) when
  it still fits in the plot. No dashed price line across.
- Footer: `Asia 19:00–02:00 ET · H {h} · L {l} · {pips} pips` — today's box (UTC day of the
  newest candle, rows in [dayStart, dayStart + 7 h)); "no candles yet" / "no Asia candles yet"
  when empty.
- No M15 rows (old server): card shows "No 15-minute candles for {pair} in the last 48 hours
  yet / Tap SYNC to refresh"; footer base `Asia 19:00–02:00 ET · tap SYNC to refresh`.
- Bottom panel: Renko, Range and P&F work from the M15 candles (`ChartDraw.renderAlt`,
  `candlesOf` TF_M15); no gold band on M15 (band stays H1 last week / H8 last month), no time
  axis, no boxes — as on the M1 card.
- Mini card: close line of the 48-hour window (blue up / red down) over light gold bands on the
  Asia boxes, blue live dot on the right edge.
- Persisted time frame: string "M15"; old int prefs (0 = old M15, 3 = old M5) read as M15.

## Server (`alerts/pair_chart.mjs`, `alerts/worker.mjs`)

Rolling 15-minute buffer, same shape as the High/Low Break 5m buffer (`st.m15charts`, v1):

- `M15_SEC = 900`, `M15_WIN_SEC = 48 h` (192 buckets), `M15_KEEP_SEC = 58 h` (232 buckets),
  `M15_BACKFILL_AFTER_SEC = 420`.
- `refreshM15Charts(env, st, now, e8Call, syms, recentByE8)`: first run of a pair and gaps
  > 7 min do one full E8 fetch `e8_trade_history` `resolution: "15"`, `from = now − 58 h`,
  `to = now`; the normal path merges the 1-minute bars already fetched in the run into 15-minute
  buckets (`mergeM15`, same open / high / low / close rules as `mergeM5`). A closed market
  (empty full fetch) keeps the saved rows; a failed pair keeps its old data and adds one
  error; fatal errors are rethrown. Buffer trimmed to the newest 232 buckets.
- `m15View(rec, now)`: wire view built on read. Window anchored at the newest saved bucket:
  `m15From = newest − 191 × 900`, rows in `[m15From, newest]` (≤ 192 rows). Rows after `now`
  are dropped.
- Wire stays **v8**; M15 fields are added and are optional: top-level `m15: 900`; per symbol
  `m15: [[t,o,h,l,c], …]`, `m15From`, `m15UpdatedAt`. `buildChartsStatus` includes
  `st.m15charts` in the symbol union, `builtAt` and `errors`. App 3.17 and older ignore the
  new fields; server before this change sends none and the M15 card shows its message.
- `worker.mjs` step `6b2c` calls `refreshM15Charts` right after the High/Low Break refresh
  (same `chartSyms` and `recentByE8`, no extra KV write, never fails the run).

## Files

- `android/btmm-adr-widget/src/com/btmmhack/adrwidget/ChartData.java`: `TF_M15 = 3`,
  `M15_SEC`, `M15_SLOTS = 192`, `ASIA_END_SEC`, labels (`M15`, `48 hours`,
  `Asia 19:00–02:00 ET`), `Pair.m15 / m15From / m15UpdatedAt`, `compact`, `candlesOf`,
  `nextTf`, `utcDayStart`, `asiaHL`, `footer`, `spanLabel`, `RULES`, callout text.
- `.../ChartDraw.java`: `renderM15`, `renderMiniM15`, dispatch in `render` / `renderMini`.
- `.../ChartWidgetProvider.java`: tf prefs (`M15`), cycle, signature includes the M15 rows,
  footer, no-data message.
- `.../MainActivity.java`, `.../Api.java` (UA 3.18, help text), `build.sh` (39 / 3.18).
- `alerts/pair_chart.mjs`, `alerts/worker.mjs`, tests `alerts/chart-test.mjs`,
  `alerts/test-e2e.mjs`, `alerts/phone-server-test.mjs`.

## Checks

- `node alerts/chart-test.mjs` (332 passed), `node alerts/test-e2e.mjs`, `node alerts/phone-server-test.mjs`.
- Desktop JVM harness (`/tmp/tdraw/M15Draw`): real `ChartData.fromPayload` + `ChartDraw.render`
  on the live 15-minute rows; box numbers match the approved mockup (GBPUSD previous
  1.27970 / 1.27550, today 1.27799 / 1.27483, 31.6 pips; GBPJPY 206.797 / 206.208, 206.660 /
  206.169, 49.1 pips); geometry checked on pixels (plotR dot 568.5 px, box edges 233 / 313,
  506 / 555 px).
- APK build + `apksigner verify`; live `/api/charts` after upload.

Not financial advice.


## Rollback (2026-12-24 05:44 UTC)

The M15 Asia range card shipped in app v3.18 (versionCode 39). Right after that
install the user's home-screen widgets showed only the launcher loading
placeholder ("no charts are loading"). Diagnostics build v3.19 showed that the
app updates every widget successfully (`chart.ok<id>`, `hl.ok<id>`, zero
exceptions); the placeholder stays in the launcher (One UI 9 / Android 17).
The user asked to go back to the build before the Renko / Range / P&F panel and
this M15 card, and to put the chart feature in a separate app. The widget app
on the phone is back on v3.16 code (rollback APK versionCode 41, sha256
`c8ff7ae308f5ce9e946f0b34d66d13f15e7db664605331351cffccfdfcae4ebb`, see
`alerts/README.md` "Rollback to v3.16 after the grey widgets"). This design
doc and the v3.19 source stay as the base for the separate chart-type app.
Not financial advice.
