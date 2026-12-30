# Trade Plan widget: exact mirror of the sheet block (scaled to the account)

Date: 2026-12-23
Status: approved by the user (2026-12-23); built and live 2026-12-24 00:00 UTC (app v3.8 / versionCode 29, server `trade_plan.mjs` deployed). User answers: numbers scaled to the account balance; 4x6 default with all 17 rows. Polish live 2026-12-24 00:26 UTC (app v3.9 / versionCode 30): JSON null month mark is blank (no gold "null"), the "sync error: null" line is removed, and each row has a 1 dp horizontal line like the sheet grid.

## Intent

The user wants the Trade Plan widget to show the actual PROP FUNDING TRADE
PLAN block of `TradePlan.xlsx` (sheet "11"), not the compact summary cards of
the first build:

> "I was kind of hoping to get an exact mirror not a reimagined widget of that
> trade plan, I wanted the actual 1:1 copy of it."

The live E8 account still feeds the widget: the ladder is scaled to the
account balance (user choice), the real balance marks the current row, and
the existing controls stay on the widget.

## What the sheet block has (source: TradePlan.xlsx, sheet "11")

- Title: `PROP FUNDING TRADE PLAN`.
- Header block: `DEPOSIT 500000`, `CHANGE > 0.005 <` (the step change),
  `TP 50 | 375 | 250` with the labels `Forex | Index | N/A` (the three
  take-profit pips).
- Table: 17 rows, columns: month marker (`1MONTH` on row 8, `2MONTH` on
  row 17), `STEP`, `BALANCE` (target balance), `PROFIT`, then the three lot
  sizes `TP1`, `TP2`, `TP3`. The sheet keeps 4 decimals on balance, 6 on
  profit and 10 on lots (trailing zeros dropped). There is also a decorative
  emoji column (`💢`); it is not copied.
- With the sheet's own deposit of 500,000 the rows are:
  1: 502500 / 2500 / 5 / 0.6666666667 / 1; 2: 505012.5 / 2512.5 / 5.025 /
  0.67 / 1.005; 3: 507537.5625 / 2525.0625 / 5.050125 / 0.67335 / 1.010025;
  8 (1MONTH): 520353.522 / 2588.823492 / 5.177646985 / 0.6903529313 /
  1.035529397; 17 (2MONTH): 544243.2535 / 2707.677878 / 5.415355756 /
  0.7220474342 / 1.083071151.

## Widget design (default 4x6, all 17 rows)

```
+--------------------------------------------+
| PROP FUNDING TRADE PLAN      [SIM.. v]     |  gold title, account chip
| DEPOSIT $199,125     CHANGE > 0.005 <      |  deposit = ladder base
| TP 50 | 375 | 250  Forex | Index | N/A     |  blue cell, tap = next preset
|        STEP  BALANCE     PROFIT  TP1 TP2 TP3|
|          1  200120.4039  995.6239 1.99...  |
|          2  201121.0059  1000.602  ...     |
|          ...                              |
| 1MONTH   8  203436.02    2019.34   ...     |
|          ...                              |
| 2MONTH  17  218456.78    ...              |
| [ SYNC NOW ] [ RESET LOG ] [ HISTORY ]     |
+--------------------------------------------+
```

- **Title:** `PROP FUNDING TRADE PLAN` (the exact sheet title). The account
  balance moves to the `DEPOSIT` cell: the ladder base in whole dollars
  (`$199,125`), the same value the title showed before. No account linked:
  `DEPOSIT —`.
- **Header rows:** `DEPOSIT $199,125` left, `CHANGE > 0.005 <` right (gold,
  the sheet's step change). The blue TP row: `TP 50 | 375 | 250` plus the
  labels for the active TP values (`Forex | Index | N/A` for the default
  50/375/250 preset). Tap = next TP preset (existing control). Other presets
  take their labels from the sheet blocks: 50/100/500 -> `15M-TP | 4H-TP |
  D1-TP`, 50/100/1500 -> no labels (sheet uses copyright marks), 500/1000/1500
  -> no labels.
- **Table rows (17):** month cell (`1MONTH` on step 8, `2MONTH` on step 17,
  gold), step, balance, profit, lots at TP1 / TP2 / TP3. Numbers use the
  sheet precision: balance up to 4 decimals, profit up to 6, lots up to 10,
  trailing zeros dropped, no thousands commas (like the sheet). Scaled to
  the account balance: target n = base x 1.005^n (base = balance at
  link/reset), profit n = target n - target n-1, lots = profit / (10 x TP
  pips), all computed from the unrounded values.
- **Live marking:** the current step row (first target above the real
  balance) is highlighted blue with bold white text. Rows above it (done)
  are dimmed. When the balance is at or above the last target, row 17 is
  highlighted. The account chip keeps its sync-state colour (green LIVE,
  red sync error, amber stale, gray no sync) and cycles accounts on tap.
- **No data / errors:** the same message line as before between the TP row
  and the rows ("No account linked yet. Tap SYNC NOW." / "sync error: ...").
  The rows stay when only the tap/sync failed.
- **Buttons:** unchanged: SYNC NOW (pink), RESET LOG (amber, two taps in
  15 s), HISTORY (blue) -> open `/trade-plan`. Card tap opens `/trade-plan`.
  Each tap vibrates.

## Sizing

- `trade_plan_widget_info.xml`: default 4x6 (`minWidth 270dp`,
  `minHeight 420dp`, `targetCellWidth 4`, `targetCellHeight 6`), resizable
  (`minResizeWidth 200dp`, `minResizeHeight 160dp`), previewLayout =
  the layout, updatePeriodMillis 1800000.
- Scale factor `sc = min(w / 270, h / 420)`, clamped 0.80 .. 2.4. All text
  sizes and paddings scale with `sc`.
- The rows box has weight 1; every row layout has `layout_weight="1"` so
  the rows always fill the box evenly at any size.
- Rows shown: `rowsFit = floor((h - FIXED_DP x sc) / (ROW_DP x sc))` with
  `FIXED_DP = 86`, `ROW_DP = 18`. At 4x6 (and 4x5) all 17 rows show. When
  fewer fit, the window is centered on the current step (clamped to 1..17).
- Still no mini card: small sizes show fewer rows around the current step.

## Server changes (`alerts/trade_plan.mjs`)

- `PLAN.title` -> `"PROP FUNDING TRADE PLAN"`. `plan.sub` stays the account
  balance string (`$199,125`; empty when not linked).
- `ladderFor(base, tps)`: target = round4(raw target), profit =
  round6(raw profit), lots = round10(raw profit / (10 x tp)); rows add
  `mark: "1MONTH" | "2MONTH" | null`; `month` ("1 MONTH" / "2 MONTH") stays
  for the page.
- `plan.tpLabels` follows the active TP values: 50/375/250 ->
  `Forex, Index, N/A`; 50/100/500 -> `15M-TP, 4H-TP, D1-TP`; the two other
  presets -> empty strings.
- `nextTarget` / `remaining` stay rounded to 2 decimals (money lines).
- Web page: the ladder table keeps its current display format (it already
  mirrors the columns); only the pill text becomes `PROP FUNDING TRADE PLAN`
  (plus the balance when linked).

## Android changes (v3.8, versionCode 29)

- `TradePlan.java`: model gains `ladder` (17 rows: n, target, profit, lots[3],
  mark), `deposit` (`plan.sub`), `change` (`plan.stepPct`), `tpLabels[3]`;
  helpers `sheetNum(v, maxDec)` (sheet precision, trimmed), `depositLine`,
  `changeLine`, `tpLine`, `rowMonth/rowStep/rowBalance/rowProfit/rowLot`.
  `compact()` keeps the 17-row ladder (about 1 KB, total well under 8 KB).
- `res/layout/widget_trade_plan.xml`: rewritten to the mirror: header
  (`w_tp_title`, `w_tp_acct`), deposit/change row (`w_tp_dep`, `w_tp_change`),
  TP cell (`w_tp_tp`), message (`w_tp_msg`), rows box (`w_tp_rows`),
  buttons (`w_tp_sync`, `w_tp_reset`, `w_tp_open`). Old ids (w_tp_step,
  w_tp_bar, w_tp_bal, w_tp_eq, w_tp_target, w_tp_lots, w_tp_stats,
  w_tp_last) are removed.
- `res/layout/widget_trade_plan_row.xml` (new): `r_month`, `r_step`,
  `r_bal`, `r_prof`, `r_l1`, `r_l2`, `r_l3`, root `r_root` with
  `layout_height="0dp" layout_weight="1"`. Column weights match the header
  spacing: month 0.9, step 0.5, balance 1.95, profit 1.5, lots 1.2 / 1.25 /
  1.25.
- `TradePlanWidgetProvider`: new base size 270 x 420 dp, min scale 0.80;
  rows box cleared with `removeAllViews` then filled from the ladder window;
  current row blue `#1F5AA8`, done rows `#8AA0BF`, future rows `#E6EDF6`,
  month cell gold `#CFA93C`; row text 7.0 sp, month 6.4 sp, lots 6.6 sp
  (all x sc). `w_tp_acct` keeps the 20 % larger size (8.4 sp, padding 5/3 dp).
  Controls and actions unchanged (account chip, TP cell, SYNC NOW,
  RESET LOG two taps, HISTORY / card tap -> `/trade-plan`).
- `res/xml/trade_plan_widget_info.xml`: 4x6 default, min resize 200 x 160 dp.
- `strings.xml` description, `MainActivity` help text, `Api.USER_AGENT
  btmm-adr-widget/3.8`, `build.sh` 29 / 3.8.

## Tests

- `alerts/trade-plan-test.mjs`: ladder values updated to the sheet precision
  (steps 1, 2, 3, 8, 17 vs the sheet literals), `mark` fields, scaled base
  200,000, `tpLabels` per preset, title `PROP FUNDING TRADE PLAN`, `plan.sub`
  `$199,125` style values, view/ladder rows present, compact view keeps 17
  rows and stays under 8 KB.
- `alerts/phone-server-test.mjs` unchanged (must still pass).
- Other existing tests that touch worker/phone_server must still pass
  (`test-e2e`, `chart-test`, `pair-alerts-test`, `box-test`, `tracker-test`,
  `asia-report-test`, `news-test`).

## Build, deploy, checks

1. Server: `trade_plan.mjs` uploaded (backup `.bak-mirror`), hash match,
   restart `btmmhack-server`, check `/api/trade-plan` (title, sub, ladder
   rows with marks, precision) and `/trade-plan`.
2. App: build v3.8, apksigner + badging 29 / 3.8, copy to both phone paths,
   hashes match, `termux-open`; user taps Update.
3. Docs: 6 files + this design doc status; report what was and was not seen
   on the phone (the widget itself and its taps are not seen).

## 2026-12-25 — Display change (page + v3.26, versionCode 48)

Request: dollar signs on the dollar amounts, no cents (too many decimals),
and vertical lines between the cells. The API numbers keep the sheet
precision; only the screen display changes.

- **Widget (`TradePlan.money`, `curSym`, `rowLot`, `widget_trade_plan_row.xml`,
  `widget_trade_plan.xml`):** BALANCE and PROFIT cells show whole dollars with
  the currency sign and thousands commas (`$200,120`, `$996`); lots show at
  most 2 decimals (trailing zeros dropped); 1 dp vertical cell lines
  (`r_s1`..`r_s6`) between the seven columns and a vertical line (`w_tp_hsep`)
  between DEPOSIT and CHANGE. Line colour `#2B3A4E`, `#4E86D6` on the current
  blue row.
- **Server page (`/trade-plan`):** the same display rules (whole dollars, lots
  2 dp max, vertical `border-right` cell lines on every table). Fixed a page
  script syntax error already in the template (template-literal escape on the
  Open P&L line); the page now loads and renders the data.
- **Checks:** widget-layout-test, `TradePlanJvmTest` (new money and lots
  cases), `trade-plan-test` (page script parses, cell lines, whole-dollar
  code), APK build 48 / 3.26, phone upload + restart, page viewed in a
  browser (`shots/preview_trade_plan_page_v326_wide.png`), widget on the phone
  screen not seen. Install confirmed 2026-12-25 01:40 UTC (termux-open sent
  again 01:39 UTC): `com.btmmhack.adrwidget versionCode:48`; log 20:39:48 ET
  `client boot: android.intent.action.MY_PACKAGE_REPLACED`, `client
  tp.onUpdate: n=1`, `client svc.tick: ok`. Not financial advice.

## 2026-12-30 — Risk % control in the page Controls (server + page only)

Request: "there should be a wave to where you can adjust the risk percentage
just like how you can change the take profit targets in a specific area
where it says controls within the trade plan web page". The risk % is the
percent each ladder step adds (the sheet CHANGE cell, 0.5 = 0.005).

- **State / server (`trade_plan.mjs`):** `RISK_PCT_DEFAULT` 0.5,
  `RISK_PCT_MIN` 0.01, `RISK_PCT_MAX` 100; `normRiskPct(v)` (0.01..100,
  4 dp); state `riskPct` (percent units); `normalizeState` keeps a valid
  value, else 0.5. `ladderFor(base, tps, stepPct)` and `progressOf(ladder,
  base, value, stepPct)` take the step fraction. `applyTradePlanSettings`
  accepts `{ riskPct }` (error "riskPct must be a number from 0.01 to
  100"); `changed` is set only when the value differs. View adds `riskPct`;
  `plan.stepPct` = `riskPct / 100`, so the widget CHANGE cell
  (`TradePlan.changeLine`) and `baseOf` follow it with no app change. Base,
  ladder start and the closed log never change when the percent changes.
- **Page:** in the Controls card, next to the TP pips inputs: `Risk %`
  number input (`id="riskPct"`, 0.01..100, step 0.01) and `Save risk`
  button (`id="saveRisk"`), plus a note line. The Plan card adds a
  `Risk % per step` cell; "What this means" explains the control; the page
  script uses `plan.stepPct` for the base fallback and keeps the input in
  sync when it is not focused. `worker.mjs`: settings bad-body text
  mentions `{ riskPct }` (same route, no new route).
- **Checks:** `node alerts/trade-plan-test.mjs` (ladder 1% / 20%,
  `normRiskPct`, state / settings, view step 2 and live step 3 at 1%,
  riskPct 20 -> step 1 target 600000, route GET / settings / 400, page
  controls), `phone-server-test`, `portfolio-test`, `widget-layout-test`
  25 / 8 0 bad. Deployed `trade_plan.mjs` + `worker.mjs` (`.bak-v382`
  backups, hash match, `sv restart` pid 2240, health v2.7 tick ok); live
  `GET /api/trade-plan`: `riskPct` 0.5, `plan.stepPct` 0.005, ladder step 1
  target 200120.4038, step 1, liveStep 1; live page HTML has the Risk %
  input and Save risk button; `POST /api/trade-plan/settings
  {riskPct:0.5}` 200 ok, `{riskPct:0}` 400. Not seen: the page in a
  browser; the Save risk tap on the phone. No app change, no orders.

## Out of scope

- The decorative emoji column, the deposit bar graphics, the other sheet
  blocks (4pp, TLCP, $4M, $40k, $100k, Simplified #1-#8), the page layout,
  order placement.

Not financial advice.
