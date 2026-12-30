## 2026-12-30 04:27 UTC — Trade Plan Risk % control in the page Controls (server + page only; no app change)

- User: "there should be a wave to where you can adjust the risk percentage
  just like how you can change the take profit targets in a specific area
  where it says controls within the trade plan web page" ("wave" = way).
  The risk % is the percent each ladder step adds (the sheet CHANGE cell:
  0.5 = 0.005).
- `trade_plan.mjs`: `RISK_PCT_DEFAULT` 0.5, `RISK_PCT_MIN` 0.01,
  `RISK_PCT_MAX` 100; `normRiskPct(v)` (0.01..100, 4 dp);
  `ladderFor(base, tps, stepPct)` and `progressOf(ladder, base, value,
  stepPct)` take the step fraction. State gains `riskPct` (default 0.5;
  `normalizeState` keeps a valid value, else 0.5). `applyTradePlanSettings`
  accepts `{ riskPct }` (error: "riskPct must be a number from 0.01 to
  100"). View adds `riskPct`; `plan.stepPct` is now `riskPct / 100` (the
  widget CHANGE cell and base fallback follow it with no app change). The
  17 targets, profits, lots, steps and live steps rebuild from the new
  percent on the same base and log.
- Page Control card: new `Risk %` number input (`id="riskPct"`, 0.01..100,
  step 0.01) + `Save risk` button (`id="saveRisk"`) next to the TP pips
  inputs, with a note line under the row. The Plan card adds a `Risk % per
  step` cell; the "What this means" text explains it; the page script uses
  `plan.stepPct` for the base fallback and shows the saved value.
- `worker.mjs`: the settings bad-body error text mentions `{ riskPct }`
  (the existing route handles it; no new route).
- Checks: `node alerts/trade-plan-test.mjs` all pass (new: ladder with 1%
  and 20% steps; `normRiskPct`; state default / save / invalid; view with
  riskPct 1 -> step 2, live step 3; riskPct 20 -> step 1 target 600000;
  route GET view riskPct 0.5; settings riskPct 1 -> step 1 target 508030
  with no E8 call, back to 0.5; riskPct 0 / 100.5 -> 400; page has
  `riskPct` + `saveRisk`); `node alerts/phone-server-test.mjs`,
  `node alerts/portfolio-test.mjs`, `node alerts/widget-layout-test.mjs`
  (25 layouts / 8 info files, 0 bad) all pass.
- Deploy: `trade_plan.mjs` + `worker.mjs` uploaded with `.bak-v382`
  backups, hash match, `sv restart btmmhack-server` (pid 2240, health ok
  v2.7, tick ok). Live `GET /api/trade-plan`: linked SIM, balance
  199293.68, equity 197734.58, `riskPct` 0.5, `plan.stepPct` 0.005, ladder
  step 1 target 200120.4038, step 1, liveStep 1. Live page HTML has
  `id="riskPct"`, `id="saveRisk"`, "Save risk", "Risk % per step".
  `POST /api/trade-plan/settings {riskPct:0.5}` -> 200 ok (same value, no
  change); `{riskPct:0}` -> 400 "riskPct must be a number from 0.01 to
  100". No APK build or phone app change; read only; no bot, order or
  position change. Not seen: the live page in a browser (no headless
  browser here); the Save risk button was not tapped on the phone. Not
  financial advice.

## 2026-12-30 03:50 UTC — Trade Plan progress look + live equity (app v3.82, code 104; server live equity refresh, no new route)

- User: "The previews look good. Build the look and the live equity sync
  together now: the page ladder rows, the Trade Plan widget full and mini
  cards, and the faster E8 equity refresh." Approved previews:
  `shots/preview_trade_plan_ladder.png`, `shots/preview_trade_plan_widget.png`.
- `trade_plan.mjs` (server):
  - `LIVE_EQUITY_EVERY_SEC = 30`, `LIVE_EQUITY_TIMEOUT_MS = 8000`; exported
    `progressOf(ladder, base, value)` -> `{ step, complete, frac, pct, steps,
    remaining }`.
  - new `refreshLiveEquity(env, now, e8Call, opts)`: one read-only
    `e8_account_info` call for the active account, at most once every 30 s
    (gate on `acc.eqTryAt` / `acc.eqAt`; `opts.force` bypasses it; a failed
    try also waits 30 s). Updates `snap.balance`, `snap.equity`,
    `snap.openPnl = equity - balance`, `snap.eqAt`, `acc.eqAt`, `acc.eqErr`,
    `acc.eqTryAt`, the account list balance / equity and `st.updatedAt`. The
    ladder base, targets and the full sync clock (`syncAt`) never change.
    The full sync also sets `acc.eqAt` / `acc.eqTryAt` / `acc.eqErr`.
  - view adds `equity`, `livePnl`, `liveStep`, `liveComplete`, `liveFrac`,
    `livePct`, `liveRemaining`, `liveSteps`, `closedFrac`, `closedSteps`;
    `auto` adds `eqAt`, `eqErr`, `liveEverySec`. `openPnl` keeps its
    snapshot meaning (the live refresh sets it to `equity - balance`).
  - page (`TRADE_PLAN_PAGE_HTML`): grid ladder `.lad` / `.lhead` / `.lrow`
    with `.lfill` layers (`lf-wave`, `lf-solid`, `lf-sweep`); done rows =
    soft full blue fill + 3 px left accent bar + filled blue check; floating
    rows = wave fill + outlined check + `FLOATING` chip; current row = live
    wave to live progress with a wavy right edge + `◀` marker + `LIVE nn%`
    chip; future rows dim; two-layer top bar (`b-wave` / `b-solid`), blue
    `LIVE n · nn%` pill, live line, live equity / live P&L tiles; sweep +
    check pop when a step completes (off with reduced motion); "What this
    means" text updated.
- `worker.mjs`: `GET /api/trade-plan` calls `refreshLiveEquity(env, nowTp,
  e8Call, {})` before building the view (falls back to `readTradePlan`).
- `phone_server.mjs`: `/api/trade-plan` removed from `GET_CACHE_PATHS` (the
  GET is dynamic now; cached replies would freeze the live equity).
- App v3.82 (code 104): `TradePlan.java` model fields `equity, livePnl, base,
  liveStep, liveComplete, liveFrac, livePct, eqAt, liveEverySec`; `compact`
  keeps `eq, lp, bse, lst, lcp, lfr, lpc` and `au[5]=eqAt, au[6]=liveEverySec`;
  helpers `equityOf, baseOf, focusStep, rowState (done / floating / current /
  future), rowStart, rowClosedPct, rowLivePct, barClosed, barLive,
  signedMoney, liveLine, stepPill, livePill`; `FIXED_DP` 86 -> 101 (live
  strip + bar; `rowsFit(160, 0.8)` 6 -> 5). `TradePlanWidgetProvider`: shared
  `applyRow` for full and mini rows - fills as ClipDrawables (`tp_fill_solid`,
  `tp_fill_wave`) sized with `setImageLevel` 0..10000, left accent bar on
  done rows, check badge (`tp_chk_done` filled, `tp_chk_float` outlined, via
  `setBackgroundResource`) or `◀` marker on the live row, dim future rows;
  the row window centres on the live step (mini card rows 5-6 in the sample).
  The full card adds the live strip (`BAL · EQ · P&L`, `STEP n / 17`,
  `LIVE n · nn%`) and the two-layer `ProgressBar w_tp_bar` (`tp_live_bar`:
  progress = closed balance, secondaryProgress = live equity). `WidgetTheme`:
  `w_tp_live` ink on white. New drawables `tp_fill_done`, `tp_fill_solid`,
  `tp_fill_wave`, `tp_chk_done`, `tp_chk_float`, `tp_live_bar`; rewritten
  `widget_trade_plan_row.xml` and `widget_trade_plan_mini_row.xml`;
  `widget_trade_plan.xml` live strip + bar. `AdrStatusService`:
  `fetchTradePlan` moved from the 90 s slow path to every 30 s tick (the
  server throttles the E8 call to 30 s). `build.sh` 104 / 3.82,
  `Api.USER_AGENT` 3.82, Help Trade Plan section + v3.82 bullet.
- Checks: `node alerts/trade-plan-test.mjs` all passed (new `progressOf`
  cases: 507900 -> step 4, 14%, 0.1428; 513650 -> step 6, 40%, 0.3997,
  1538.75 to target; complete; `refreshLiveEquity` not due / 1 call with 8 s
  timeout / snapshot + base + syncAt unchanged / force / failure + 30 s
  retry / no key / no account; route GET -> 1 `e8_account_info` call, second
  GET within 30 s -> 0 calls, failure keeps the view and sets `eqErr`; page
  scripts parse); `node alerts/widget-layout-test.mjs` 25 layouts / 8 info
  0 bad; `TradePlanJvmTest` ALL PASS (compact round trip, `liveLine`
  "BAL $507,900 · EQ $513,650 +$5,750", `livePill` "LIVE 6 · 40%", row
  states, closed fill 100 / 14 / 0, wave fill 0 / 100 / 40 / 0, bar 0.185 /
  0.318, mini window rows 5-6, live DONE, old payload fallback);
  `phone-server-test`, `trade-manager-test`, `portfolio-test`,
  `trade-panel-test` all pass. Build 104 / 3.82 OK. Not viewed: the live
  page in a browser and the widget cards on the phone (no screenshot).
- Deploy: `trade_plan.mjs`, `worker.mjs`, `phone_server.mjs` uploaded with
  `.bak-v381` backups, `sv restart btmmhack-server` (final pid 22939 after
  re-uploading `trade_plan.mjs` with a one-line sweep-memory fix, listening
  on 8787, worker code v2.7). Live `GET /api/trade-plan` on the phone: linked
  SIM account, balance 199293.68, equity 197604.58 then 197724.58 two
  minutes later (live refresh moves), livePnl -1689.1 then -1569.1, step 1,
  liveStep 1, `auto.eqAt` set, `eqErr` null, `liveEverySec` 30. APK v3.82
  421,439 B sha256
  `a2bb9b12c827609ad8dc6f3acb55cc194700ced665e7effb265ac3bb9bf7805d`,
  staged in both phone folders (`.bak-v381` backups), hash match,
  `termux-open` exit 0, notification `btmm-update-382` sent. Read only; no
  bot, order or position change. Not financial advice.

## 2026-12-30 01:00 UTC — E8 SIM order dots on the Pair Chart cards (app v3.81, code 103; server: `GET /api/chart-orders`)

- User: "can we get order placement dots not horizontal lines just stop loss
  and take profit and order fill Mark dots on the widget charts". Picks: all
  E8 SIM orders (bot + manual); right edge dots only; open orders now + filled
  today (ET).
- `trade_panel.mjs`: new `chartOrdersView(env, now, opts)` + `etDayStartSec`
  + `TP_CHART_ORDERS_CACHE_MS` (60 s) + `TP_CHART_FILL_PAGES_MAX` (3) +
  `chartOrdersCache` (cleared by `clearTradePanelCache` and
  `clearWorkingCaches`). Dots per E8 symbol: `o` = open position entry prices
  + working entry orders (PENDING + VALIDATED) + filled orders today,
  `s` = working SL orders + SL fills today (`sl-...` clientOrderId), `t` =
  working TP orders + TP fills today (`tp-...`), deduped by kind + price and
  sorted by price. Positions + working orders share the 15 s trade panel
  caches; filled orders (`e8_orders_list` status FILLED, page 1..3, 100 rows)
  are read only on a cache miss, from 00:00 ET (`matchedAt` / `updatedAt` /
  `createdAt`), `executedPrice` first. Rejected orders are not drawn.
  Read only: no place, cancel or close call.
- `worker.mjs`: `GET /api/chart-orders`, loopback only (`x-btmm-local: 1`),
  403 without it, 405 for non-GET.
- App v3.81 (code 103): new `ChartOrders.java` (pure Java: parse `pairs`,
  `forPair(e8)` via `OpenPositions.canonical`, `key(list)` signature) +
  `ChartOrdersJvmTest` (20 checks); `Api.CHART_ORDERS_URL` /
  `K_CO_*` prefs / `fetchChartOrders` (kind 12, payload kept as is) /
  `currentChartOrders`; `AdrStatusService.tick` calls it after
  `fetchOpenPositions`; `ChartWidgetProvider` loads the model in `renderIds`,
  passes the pair dots through `signature(...)` (`|O<key>`), `buildViews` /
  `buildMini`, logs `ord=<n>` in `chart.ok<id>`; `ChartDraw`: `C_ORD*`
  colours for both themes, `ords` parameter on the full and mini render
  overloads (old overloads pass null), `drawOrderDots` draws the dots on the
  right edge after the live dot on all chart types: full radius
  `max(2.0u, 2.2 sc u)`, mini `max(1.5u, 2.0)`, background ring, dots outside
  the visible price range skipped, overlapping dots pushed apart in price
  order (gap 2r + 0.5u). `build.sh` 103 / 3.81, `Api.USER_AGENT` 3.81, Help
  bullet + v3.81 note.
- E8 truth at 00:50 UTC: DOW dots = 3 orders (50353.11, 50447.28, 50462.76) +
  TP fill 50393.08; no SL dot (E8 rejected the manual SL 50500 / TP 47990.44
  and the bot SL 50596.62). BTCUSD order 47880.97.
- Checks: `node alerts/trade-panel-test.mjs` ALL PASS (new chart orders block:
  `etDayStartSec` EST / EDT / midnight, view shape, dedupe, 60 s cache, trade
  panel cache reuse, page 2, filled failure, no key, no account, route 403 /
  405); build 103 / 3.81 OK; `ChartOrdersJvmTest` 20, `OpenPositionsJvmTest`
  48, `MarketReversalJvmTest` 31, `BoxJvmTest`, `MiniCandlesJvmTest`,
  `TradePanelJvmTest` 360, widget-layout 25 / 8. Preview
  `btmm_desk/tools/mock_widget_order_dots.py` ->
  `shots/preview_pair_chart_order_dots.png` (viewed). Server files uploaded to
  the phone with `.bak-v381` backups, `sv restart btmmhack-server` (pid
  8648), live `GET /api/chart-orders` shows the dots. APK 412,798 B sha256
  `7cb66b03229472425d36f265fbec4ac15a519d078678e08f18f164193a08257b` staged in
  both phone folders 00:57 UTC (`.bak-v380` backups), hash match, `termux-open`
  exit 0, notification `btmm-update-381` sent. Phone log 20:00 ET: the v3.81
  client runs and logs `ord=4` (DOW H1 / H8 / M15 / M1) and `ord=1` (BTCUSD),
  so the app reads `/api/chart-orders` and passes the dots to the draw. Not
  seen: the drawn dots on a real card (no screenshot). No bot, order or
  position change. Not financial advice.

## 2026-12-29 23:43 UTC — MR chip rework (app v3.80, code 102; v3.79 code 101 skipped; no server change)

- User: "I think you misunderstood my request because you code it up the wrong
  chip and logic.. since we built a market reversals indicator I want that
  indicator on the chart with a button to toggle off and on just like the other
  indicators chips". Two questions asked; picks: current setup only; chip like
  BOX (1 tap = this card only, 2 quick taps = all cards).
- v3.79: `ChartDraw.renderM15` Market Reversal block was missing (v3.78 had
  H1, H8, M1 + mini only) -> added; `ChartWidgetProvider.panelFit` + `applyScale`
  shrink the bottom panel chips when the row is wider than the card at a large
  system font; diagnostics `chart.rx`, `chart.mr`, `mr=` / `rev=` in
  `chart.ok<id>`.
- v3.80: `ChartDraw.drawReversal` current setup only: newest trailing rectangle
  (newer than the last shift), last SHIFT block when open or re-tested (amber
  fill + outline + dashed break close), SHIFT triangle, yellow RE-TEST dot; old
  runs and failed / expired blocks are not drawn. MR chip like BOX: pref
  `chart_mr_card_<id>` per full card, `chart_mr_on` all-cards choice (mini
  cards follow it, default off), `mrTap` / `flushMrTap` (BoxRule 350 ms double
  tap), `everyCardMrOn`, `setMrCard` / `setMrAll`; `chart.mr` logs `single` /
  `double`; Help text + v3.80 note; `build.sh` 102 / 3.80, UA 3.80.
- Checks: build 101 / 3.79 and 102 / 3.80 OK, widget-layout 25 / 8,
  `MarketReversalJvmTest` 31, `BoxJvmTest` pass; preview
  `shots/preview_pair_chart_mr_chip.png` redrawn (viewed). APK 408,702 B sha256
  `9eefd347e5771b2ee40894b5370489b1dfe67b6afa4e417bfe196bc0bcb30e2b` staged in
  both phone folders 23:43 UTC (`.bak-v379` backups), hash match, `termux-open`
  exit 0, notification `btmm-update-380` sent. Not seen on the phone: code 102
  installed, the chip taps and the drawing on a real card. No server, bot,
  order or position change. Not financial advice.

## 2026-12-29 22:38 UTC — MR chip: Market Reversal indicator on the Pair Chart cards (app v3.78, code 100; no server change)

- User request: turn the Market Reversal rule into an on-chart indicator controlled
  by a chip on the Pair Chart widgets.
- `MarketReversal.java` (new, pure Java): the same rule as `simulate` in
  `reversal_alerts.mjs` (LOOKBACK 5, PAUSE 1, MAX_BARS 20, closed candles only
  `t + tfSec <= now`): trailing rectangle runs, SHIFT blocks (from, to, zone hi /
  lo, break close, rectangle candle, `retest` / `failed` / `expired`, re-test
  bar), direction at the end; all indices point into the caller candle list.
- `ChartDraw.java`: new `mr` switch on the full and mini render overloads (old
  overloads default to off), `C_REV_*` colours for both themes, `drawReversal` /
  `drawMiniReversal` / `drawMiniReversalSlots`: grey dashed trailing rectangle
  (newest run brighter), amber SHIFT block with dashed break-close line, red
  triangle above the SHIFT SHORT candle, blue triangle below the SHIFT LONG
  candle, yellow RE-TEST dot. Candles charts only, all four time frames; Renko /
  Range / P&F ignore it.
- `ChartWidgetProvider.java`: `ACTION_MR`, prefs key `chart_mr_on`, `mrOf` /
  `setMr` (global switch, default off, clears `LAST_SIG`), handled like MP
  (`renderAll` includes the floating overlay cards); `mr` in the render
  signature and the `ChartDraw` calls. `widget_chart.xml`: new `w_mr` chip
  ("MR") between `w_mpn` and `w_box` (blue on / grey off, hidden on Renko /
  Range / P&F cards), request code `id * 10 + 17`. Help bullet + v3.78 note,
  `build.sh` 100 / 3.78, `Api.USER_AGENT` 3.78.
- Checks: build 100 / 3.78 OK (v2 + v3 signed), widget-layout 25 / 8, new
  `test/MarketReversalJvmTest.java` 31 checks pass (sample story SHIFT SHORT
  bar 28 -> RE-TEST 35, SHIFT LONG 47 -> RE-TEST 52, 15 rectangle runs,
  forming bar, failed shift, pause, expiry, SHIFT LONG mirror, `tfSeconds`).
  Preview drawing `shots/preview_pair_chart_mr_chip.png`.
- APK 408,702 B sha256
  `1a4e8cd5efae4fc5cedf0c31d48ee8db5b2e8ee1b155f0c599819e8fb4f879e4`
  staged both phone folders with `.bak-v377` backups (v3.77 sha `d1a5d3e7…`),
  hash match, `termux-open` exit 0, update notification sent. Not seen on the
  phone: code 100 installed, the chip and indicator on a card. No server, bot,
  order or position change. Not financial advice.

## 2026-12-29 21:56 UTC — Market Reversals dashboard widget (app v3.77, code 99; server v2.7)

- `reversal_alerts.mjs`: `reversalCell(cands, tfSec, now, pip, opts)`
  summarizes one pair + time frame from the same `simulate` rule on closed
  candles only: `shift` (open block: dir, bars since the shift bar, zone
  hi / lo, break close), `retest` (newest block re-tested within `showBars`,
  default `REV_MAX_BARS` = 20), `up` / `down` (current leg; `zoneHi` /
  `zoneLo` = trailing rectangle when it sits on the last closed bar;
  `distPips` = pips from the last close to the break edge, rounded to 0.1),
  `none` (< 2 closed candles or no direction). `reversalDashboard(st, now)`
  returns `{ ok, v: 1, now, lastRun, tfs: ["H1", "M15", "H8"], rows: [{ e8,
  name, cells }], last }` from `st.selected`, `st.h1charts` / `st.m15charts` /
  `st.h8charts` and the newest `rev` alert in `st.alerts`.
- `worker.mjs`: new read-only route `GET /api/reversals` (saved state only,
  no E8 call, no state write). Adds `alertsOff: true` when the kill switch is
  off or all 3 pair switch groups are off. `phone_server.mjs`: the route is
  cached between ticks; `SERVER_VERSION` 2.7.
- Phone 21:51 UTC: backups `reversal_alerts.mjs.bak-v377`,
  `worker.mjs.bak-v377`, `phone_server.mjs.bak-v377`; 3 files uploaded,
  sha256 match, `node --check` ok, `sv restart btmmhack-server` (pid 7353),
  `/health` v2.7, tick ok. Live `/api/reversals` 200: 4 pairs (DOW, NSDQ, SP,
  BTCUSD) x H1 / M15 / H8 with live cells and the newest rev alert; second
  reply same sha256 (cache hit). Tests: `reversal-alerts-test.mjs` adds 6
  blocks (cells, dashboard, route), `phone-server-test.mjs` and
  `kill-switch-test.mjs` pass.
- Android v3.77 (code 99): `Reversals.java` + `ReversalsWidgetProvider.java`,
  layouts `widget_reversals`, `widget_reversals_row`, `widget_reversals_mini`,
  `widget_reversals_mini_row`, `res/xml/reversals_widget_info.xml` (4x4,
  min 2x2), label "Market Reversals", `Api.fetchReversals` (30 s tick),
  theme apply / refreshAll, boot redraw, help + version note. Full card:
  SYMBOL | H1 | M15 | H8 per watch-list pair (UP / DOWN with pips, SHIFT S /
  L, RE-TEST S / L, -); mini card: up to 3 pairs, SYMBOL | STATE | TF with
  the strongest cell; footer: newest Market Reversal alert; tap = `/` alerts
  page; SYNC = refresh. Checks: `ReversalsJvmTest` 58, widget-layout 25 / 8,
  build 99 / 3.77. APK 404,606 B sha256
  `d1a5d3e74f787b9f37390db62d7e7335dc3e536c92395b1c754cbea05c2029ac`
  staged both phone folders with `.bak-v376` backups. Not seen on the phone:
  the widget on the home screen. No bot, order or position change. Not
  financial advice.

## 2026-12-29 21:30 UTC — Lock screen card customization (app v3.76, code 98)

- User request: the lock screen card should be a transparent card at the top
  left of the lock screen, with a full range of general customization
  settings.
- New `LockCardStyle.java` (app prefs `lc_*` keys, save at once): position 9
  anchors `lc_pos` (default `TL` = top left) + `lc_dx` / `lc_dy` offsets
  (8 dp steps, ±320 dp, stops at the screen edge); width 140-340 dp (default
  232); text size 80-140 % (default 100); corner radius 0-32 dp (default
  16); border on/off (default off); text shadow on/off (default on);
  background opacity 0-100 % (default 0 = transparent) and dark / light
  tone; text color white (default) / dark; accent dot green / blue / gold /
  pink; dim screen behind card on/off (default off); show dot / show open
  trade P/L / show tap hint (all on by default). `compactView` draws the small
  card (transparent, white text with shadow, bright green / red P/L, top left
  below the status bar); `params` applies the anchor, base margins and
  offsets; `summary` gives the look line; `reset` puts the defaults back.
- `LockCardActivity`: small card and root scrim now come from `LockCardStyle`
  (no dark scrim by default); the full Pair Chart card on tap is unchanged.
- New `LockCardSettingsActivity` (manifest `exported=false`, label "Lock
  screen card"): dark screen opened by "Customize lock card" in the Overlay
  widgets lock card. Live preview on a wallpaper-like box, on/off button,
  permission / Last status, 3 x 3 anchor grid, steppers for offsets, width,
  text size, corner radius and background opacity, toggles and cycles for
  border, text shadow, background tone, text color, accent dot, dim screen,
  show dot / open trade P/L / tap hint, Reset position, Reset all look
  settings, Done. The scroll position stays after each tap.
- `OverlayDashboardActivity` lock card: title "Lock screen card (v3.76)",
  look line from `LockCardStyle.summary`, new "Customize lock card ▸" button.
  `LockCardTest`: channel name / notification text now "Lock screen card"
  (same channel id `lock_card`, id 45, same `lock_card_on` pref).
- `HelpContent`: "Lock screen card (v3.76)" section + version note; `build.sh`
  98 / 3.76; `Api.USER_AGENT` 3.76.
- Checks: build 98 / 3.76 OK; apksigner v2 + v3; manifest xmltree has
  `LockCardSettingsActivity` and `LockCardActivity` (`showWhenLocked=true`,
  `turnScreenOn=false`); widget-layout 21 layouts / 7 info 0 bad; dex has
  `lc_bg_alpha`, "Customize lock card", "Top left". APK 391,913 B sha256
  `a5269bf31b62ae2978f6c9c3ed70845cceab8c9a78258d45cc34e298884e4703`.
- Phone staging 21:30 UTC: phone showed versionCode 97 installed and the
  staged files held v3.75 (sha `94b4a29b…`); `.bak-v375` backups in both
  folders (hash matches old APK); new APK copied to `~/storage/downloads/`
  and `~/btmmhack-adr-widget/`, hashes match; installer opened (`termux-open`,
  exit 0). Phone server v2.6 unchanged. Not seen on the phone: code 98
  installed, the transparent top-left card, the Customize screen, its live
  preview, and the new look on the lock screen. No bot, order or position
  change. Not financial advice.

## 2026-12-29 (after 20:32 UTC) — Lock screen test result: works on the phone

- User installed v3.75 (code 97) on the phone, ran the test and said "it
  works": the small Pair Chart card shows over the lock screen and opens the
  full Pair Chart card. Phone check: `com.btmmhack.adrwidget versionCode:97`,
  Android 17.
- The test toggle in Overlay widgets and the "Lock screen test (v3.75)" help
  section stay as they are. App version stays 3.75 / code 97 (no new build).
  No server, bot, order or position change. Not financial advice.

## 2026-12-29 20:32 UTC — Lock screen test (app v3.75, code 97; TEST)

- Question: can floating screen tabs be on the lock screen? No: Android hides
  `TYPE_APPLICATION_OVERLAY` windows on the lock screen. User agreed to test a
  full-screen intent card over the lock screen instead.
- New `LockCardTest.java`: pref `lock_card_on`, `chartSlot` (first active
  Pair Chart floating tab), `fsiAllowed` (`canUseFullScreenIntent` on
  Android 14+), `notifEnabled`, channel `lock_card` (id 45, high, silent),
  last status pref `lock_card_status`. `AdrStatusService` screen receiver
  calls `LockCardTest.onScreenOn` (350 ms delay, only when the keyguard is
  locked) and `onScreenOff` (cancels the notification). `trigger` posts a
  silent high-importance notification with `setFullScreenIntent` to
  `LockCardActivity`; status lines say when it is blocked (notifications off
  / full-screen notifications not allowed / no Pair Chart tab).
- New `LockCardActivity` (manifest: `exported=false`, `singleTop`,
  `showWhenLocked=true`, `turnScreenOn=false`, translucent; manifest adds
  `USE_FULL_SCREEN_INTENT`): small 232 dp white card with dot, pair · time
  frame, live open trade P/L (same OpenPositions colors) and "Pair Chart ·
  tap to open"; tap = full Pair Chart card from the slot's cached
  RemoteViews (`WidgetOverlayService.latestRv` new; `requestSlotRender` when
  empty; polls every 700 ms for newer RV); chart body tap / Back = small
  card; outside tap, Back, `ACTION_USER_PRESENT` or `ACTION_SCREEN_OFF` =
  finish; finishes at once when the keyguard is not locked. Chips in the
  full card stay live.
- `OverlayDashboardActivity`: "Lock screen test (v3.75)" card in the list
  with status (Full-screen notifications allowed / App notifications / Last),
  Turn on / off lock card test button, Allow full-screen notifications
  button (`Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT`, fallback app
  notification settings); turning on asks for notification permission and
  opens the special access page when full-screen notifications are not
  allowed.
- `HelpContent`: "Lock screen test (v3.75)" section + version note.
  `build.sh` 97 / 3.75; `Api.USER_AGENT` 3.75.
- Checks: build 97 / 3.75 OK; manifest xmltree shows `USE_FULL_SCREEN_INTENT`
  and `LockCardActivity` with `showWhenLocked=true`, `turnScreenOn=false`;
  widget-layout 21 layouts / 7 info 0 bad; APK 383,721 B sha256
  `94b4a29bfce61cd21cdddb7a63a646856ef346c479aaa8f5f0f6146168722e6f`.
- Phone staging 20:32 UTC: phone showed versionCode 96 installed and the
  staged files held the v3.74 APK (sha `38876814…`); `.bak-v374` backups in
  both folders; new APK copied to both folders, hashes match; installer
  opened (`termux-open`, exit 0). Phone server v2.6 unchanged (no server
  work). Not seen on the phone: code 97 installed, the Overlay widgets test
  card, the permission grant, the lock screen card over the lock screen.
  Test only; no bot, order or position change. Not financial advice.

## 2026-12-29 19:52 UTC — Open trade P/L on the floating screen tabs (app v3.74, code 96)

- User approved the mockup. Floating edge tabs of Pair Chart and MM Cycle
  Guide now show the live P/L of an open position on that pair only.
- `WidgetOverlayService.refreshTab`: for pair kinds with a pair, find the open
  position with `Api.currentOpenPositions(this).find(pair)`; `TabView.setPnl`
  gets `OpenPositions.tabText(pos)` and the color of `OpenPositions.color(tone,
  true)` (green profit, red loss, grey flat); without a position the P/L text
  is cleared and the tab draws as before.
- `TabView.onDraw`: with a P/L line it draws dot, pair (7.2 sp bold), time
  frame (5.6 sp) and the colored bold P/L at 6.4 sp, shrunk in 0.25 sp steps
  to fit the width minus 4 dp. Tab stays 28 x 56 dp.
- `WidgetOverlayService.refreshTabLabels(ctx)` posts a main-thread label
  refresh over the running tabs; `AdrStatusService.tick` calls it right after
  `Api.fetchOpenPositions(this)` every 30 s (no tab sync, no extra refresh
  request). `OpenPositions.tabText` added.
- Home-screen widget P/L code stays removed. `build.sh` 96 / 3.74;
  `Api.USER_AGENT` 3.74; HelpContent Floating widgets "Open trade P/L on the
  tab" + v3.74 version note.
- Checks: build 96 / 3.74 OK; widget-layout 21 layouts / 7 info 0 bad;
  `OpenPositionsJvmTest` PASS (48 checks). Phone server v2.6 unchanged
  (`/api/open-positions` live with the open DOW position).
- Phone staging 19:52 UTC: APK 375,529 B sha256
  `38876814fe344bbed2a4fdef2e527f8cd126901f72d6be038de407586769c579` in
  both phone folders, hashes match; `.bak-v373` backups (old sha
  `ebfb2a64b4e90c7ce976af2cf78ee8dc352af40ac36d80628e04afdb7600ba36`);
  installer opened (`termux-open`). Phone showed versionCode 95 when staging.
  Not seen: versionCode 96 installed and the P/L line on the floating tabs
  (no emulator). No bot, order or position change. Not financial advice.

## 2026-12-29 19:37 UTC — Widget P/L reverted; floating tab P/L proposal (not built yet)

- User: the P/L must show on the floating screen tabs (edge tabs such as DOW /
  M15), not on the widgets. Widget P/L code removed again from
  `ChartWidgetProvider`, `MmPlaybookWidgetProvider`, `widget_chart.xml`,
  `widget_mm_playbook.xml`, `WidgetTheme.apply` and the HelpContent widget
  text. Server v2.6 `/api/open-positions`, `OpenPositions.java`,
  `Api.fetchOpenPositions` and the 30 s fetch stay for the tab P/L.
- Mockup: `shots/tab_pnl_mockup.png` (by `shots/make_tab_pnl_mockup.py`).
  Tab stays 28 x 56 dp, right/left docked as now: green dot, pair name, time
  frame, plus a third line with the live P/L in green / red / grey, shrunk to
  fit the tab width. Tabs without an open trade, NEWS and PLAN tabs do not
  change. No APK built or staged; phone has versionCode 95 installed (the
  widget P/L build). Waiting for user OK.

## 2026-12-29 19:27 UTC — Open trade P/L on the pair widgets (app v3.73, code 95; phone server v2.6)

- User ask: show the profit and loss of a trade on the widget of that pair
  (for example the US 30 widget while in a US 30 trade), for every pair with
  an open trade.
- Server v2.6: new `GET /api/open-positions` (worker.mjs route, loopback
  only, read only; `openPositionsView` in trade_panel.mjs). Returns the open
  positions of the active SIM account: symbol, side, lots, entryPrice,
  markPrice, pnl. One `e8_positions_list` call, cached 15 s and shared with
  the trade panel view; keeps the last list and sets `error` when E8 fails.
  `SERVER_VERSION` 2.6. Tests: `trade-panel-test.mjs` adds 10 cases (view,
  cache, failure keep, no key, no account, route 403 / 405 / 200) -> 324 PASS;
  `phone-server-test.mjs` all pass.
- App v3.73 (code 95): new `OpenPositions.java` (payload parse, symbol aliases
  US 30 -> DOW, NAS100 -> NSDQ, SPX / US500 -> SP, GER30 / GER40 -> DAX,
  JP225 -> NIKKEI, AUS200 -> ASX, USOIL -> WTI, UKOIL -> BRENT; money text
  `+$12.40` / `-$710.30` / `$0.00`; lots text; tone and theme colour; hedge
  rows netted; redraw key). `Api.fetchOpenPositions` runs in every 30 s widget
  tick; `AdrStatusService.tick` calls it. `ChartWidgetProvider`: full card
  shows a bold colored line under the header `TRADE SELL 2 · P/L -$710.30`
  (green profit, red loss, grey flat); chart height is reduced by the line;
  mini card shows `P/L -$710.30` in place of the pips change at any mini
  height (also when no chart data); the P/L key is in the redraw signature.
  `MmPlaybookWidgetProvider`: full card line under the header; mini card
  title shows `P/L -$710.30`; P/L key in `WidgetRenderCache` signature.
  `w_pnl` TextView added to `widget_chart.xml` and `widget_mm_playbook.xml`,
  colours set for both themes in `WidgetTheme.apply`. Help: Pair Chart
  "Open trade P/L" section, MM Cycle Guide note and v3.73 version note.
  `build.sh` 95 / 3.73; `Api.USER_AGENT` 3.73.
- Checks: build 95 / 3.73 OK; widget-layout 21 layouts / 7 info 0 bad;
  `OpenPositionsJvmTest` PASS (45 checks); node tests as above. Live phone
  test: `/api/open-positions` returned `{"symbol":"DOW","side":"SELL","lots":2,
  "pnl":-660.3...}` (same trade as the trade panel POSITIONS list); `/health`
  v2.6 pid 29414; `/api/trade-panel` and `/api/charts` 200.
- Phone staging 19:27 UTC: APK 375,529 B sha256
  `ebfb2a64b4e90c7ce976af2cf78ee8dc352af40ac36d80628e04afdb7600ba36` in
  both phone folders, hashes match; `.bak-v372` backups (old sha
  `c3818020933602002cf4427a0a32b7feb66062715c1dddf7d3cf9b7b9a164522`);
  installer opened (`termux-open`). Phone showed versionCode 94 when staging.
  Not seen: versionCode 95 installed, the P/L lines on the phone widgets (no
  emulator). No bot, order or position change. Not financial advice.

## 2026-12-29 19:11 UTC — Main screen and help restyle (app v3.72, code 94)

- User ask: make the main app screen more presentable like the web cards,
  and organize the help text into readable paragraphs.
- `MainActivity` (v3.72): web card palette (page `#0D0B18`, card `#18142B`,
  line `#2C2547`, text `#F1EEFF`, dim `#A79FC8`, faint `#8E86AC`), 16 dp
  rounded cards, pill buttons (`#221C3A` with `#3A3160` line; primary buttons
  use the violet to pink gradient `#8B5CF6` → `#EC4899`), a BTMMHACK brand
  line with a pink HACK, a pink “RESEARCH ONLY · NOT FINANCIAL ADVICE” pill,
  and small uppercase section titles (Status, Live updates, AI Desk button,
  Overlay widgets, Pages, Help). The buttons keep the same labels and
  actions; status, AI Desk and overlay text sit in cards.
- New `HelpContent.java`: the help is structured text (`#` card title, `##`
  sub-heading, `-` bullet, other line paragraph). `MainActivity.addHelp`
  renders one card per topic with short paragraphs, sub-headings and pink
  bullet lists: Quick start, 3x ADR table, 2 Page Dashboard, Pair Chart, News
  Releases, Trade Plan, MM Cycle Guide, Floating widgets, AI Desk button,
  AI Desk trade panel, Settings, Pages and private tabs, Widget chip text
  sizes, and short Version notes (v3.27 to v3.72).
- `build.sh` 94 / 3.72; `Api.USER_AGENT` 3.72.
- Checks: build 94 / 3.72 OK; widget-layout 21 layouts / 7 info files 0 bad.
- Phone staging 19:11 UTC: APK 375,529 B sha256
  `c3818020933602002cf4427a0a32b7feb66062715c1dddf7d3cf9b7b9a164522` in
  both phone folders, hashes match; `.bak-v371` backups of the old APK
  (sha256 `7bdd31458d281d4d41cc3da82aabd8000130846c20354ce895b10c2af9c8d92c`);
  installer opened (`termux-open`). The phone showed versionCode 93 when
  staging (the v3.71 Update was tapped). Not seen: versionCode 94 installed,
  the new main screen and the help cards on the phone (no emulator). No
  server, bot, order or position change. Not financial advice.

## 2026-12-29 18:58 UTC — Dark theme switch fix (app v3.71, code 93)

- User report: after tapping the theme chip from WHITE to DARK the chart
  turned dark, but the widget frame, card, header, panel and borders stayed
  white.
- Cause: Android's widget host re-applies a new RemoteViews to the same view
  tree when the layout id is the same. `WidgetTheme.apply` only set colours
  in the white theme (`if (!white) return`), so the light backgrounds and
  ink text were never reset on the switch back to dark.
- Fix: `WidgetTheme.apply` now sets the theme backgrounds and text colours
  for both themes (dark drawables and the dark XML palette on DARK, the v3.69
  light drawables and ink palette on WHITE) in every layout branch (chart,
  chart mini, ADR, ADR mini, Dash, Dash mini, news, news mini, news row,
  trade plan, trade plan mini, kill switch, kill switch mini, MM playbook,
  MM playbook mini). New dark palette constants in `WidgetTheme`: `DARK_INK`,
  `DARK_DIM`, `DARK_FAINT`, `DARK_ACCENT`, `DARK_AMBER`, `DARK_ON`,
  `DARK_LINE`, `DARK_NEXT_BG`, `DARK_TIME_BG`.
- Help paragraph `WIDGET THEME FIX (v3.71)` + `chart_widget_desc`;
  `Api.USER_AGENT` 3.71; `build.sh` 93 / 3.71.
- Checks: build 93 / 3.71 OK; widget-layout 21 layouts / 7 info files 0
  bad.
- Phone staging 18:58 UTC: APK 375,529 B sha256
  `7bdd31458d281d4d41cc3da82aabd8000130846c20354ce895b10c2af9c8d92c` in
  both phone folders, hashes match; `.bak-v370` backups of the old APK
  (sha256 `558486d74f3174b7d3483500838287716b8ea59da48c703c05d1b04b7ddc4ddc`);
  installer opened (`termux-open`). Installed app was still versionCode 92 on
  the phone at 18:59 UTC (Update not tapped yet). Not
  seen: dark widgets after Update. No server, bot, order or position change.
  Not financial advice.

## 2026-12-29 17:20 UTC — Speed and battery pass (app v3.70, code 92; phone server v2.5 live)

- User pick: optimize speed and battery of the app, widgets and phone server.
- Server code (deployed to the phone 18:26 UTC, server v2.5):
  - `phone_server.mjs`: `createKV` adds `version()` bumped on every `put` /
    `delete`; the HTTP handler caches 200 GET replies for `/api/status`,
    `/api/tracker`, `/api/charts`, `/api/news`, `/api/trade-plan`,
    `/api/chip-settings` keyed by path + query until the KV version changes
    (or any KV write happens). Only 200 replies are cached.
    `/api/kill-switch` is not cached (local job busy state is not in KV).
    `SERVER_VERSION` 2.5.
  - `worker.mjs`: `/api/mm-playbook` sends one pre-serialized JSON string
    (`MM_PLAYBOOK_JSON`) instead of stringifying 36 KB on every poll.
- App v3.70 (code 92, APK 375,529 B sha256
  `558486d74f3174b7d3483500838287716b8ea59da48c703c05d1b04b7ddc4ddc`):
  - `AdrStatusService`: screen on / off receiver cancels the 30 s timer while
    the screen is off and starts an immediate tick on screen on. Fast fetch
    (tracker, status alerts, charts, kill switch) every 30 s; news, trade
    plan and chip sizes every 90 s; MM Playbook every 5 min; first tick,
    `ACTION_REFRESH` (SYNC / new widget) force all.
  - `WidgetRenderCache`: signatures for ADR, Dashboard, News (minute bucket
    for the countdown), Trade Plan and MM Playbook; unchanged widgets skip
    the RemoteViews rebuild. `forgetSlot` covers News, Trade Plan and MM
    Playbook; `WidgetOverlayService.requestSlotRender` drops the slot
    signature before rendering.
  - `Api.fetch`: no `kTry` write on success, `kOk` written at most once a
    minute, unchanged payload not rewritten, HTTP / `ok:false` failures now
    recorded with `kTry` + `kErr`.
  - `AiDeskService`: live strip / TRADE polls stop on screen off and start
    again on screen on.
  - Help paragraph `SPEED AND BATTERY (v3.70)` + `chart_widget_desc`;
    `Api.USER_AGENT` 3.70.
- Review cleanups: removed the repeated condition inside `Api.fetch`;
  `Api.USER_AGENT` was still 3.69 and is now 3.70; moved the
  `MM_PLAYBOOK_JSON` constant after the imports in `worker.mjs`; the server
  cache hit path writes status 200 and stores no extra status field.
- Checks: build 92 / 3.70 OK; 15 JVM tests pass; widget-layout 21 layouts /
  7 info files 0 bad; node tests `test`, `phone-server-test`,
  `trade-plan-test`, `trade-panel-test`, `kill-switch-test`, `chart-test`,
  `mm-backtest-test`, `desk-test` pass; server cache round trip checked
  locally (repeat GET cached, KV write cleared it, new `alertsOff` shown).
- Phone staging 18:26 UTC: APK in both phone folders (`~/storage/downloads/`
  and `~/btmmhack-adr-widget/`), hashes match, `.bak-v369` backups,
  installer opened (`termux-open`); the user tapped Update, installed app is
  now versionCode 92 (seen on the phone at 18:29 UTC). Server files
  `phone_server.mjs` (sha256
  `5d188463bb6b15681c1c24b547b7853556985430ed0701998339ed0cbaebd35b`)
  and `worker.mjs` (sha256
  `8e270aaa614725edd8ef45e9980db16c2dfd80744b5c695514ad6d40b602a539`)
  uploaded with `.bak-v24` backups; service restarted (pid 25076); `/health`
  v2.5, first two ticks ok, `/api/mm-playbook`, `/api/status`, `/api/tracker`
  and `/api/charts` 200; three `/api/status` replies had the same sha256
  (cache hit). Not seen: the widgets on the phone after Update, the
  screen-off pause and the battery use were not measured (no emulator). No
  bot, order, position or Pattern Agent change. Not financial advice.

## 2026-12-29 05:10 UTC — Global white / dark theme chip (app v3.69, code 91)

- User ask: add another chip next to the blue time frame chip button to
  change the theme for all widgets to White or dark.
- App v3.69:
  - `widget_chart.xml`: new `w_theme` chip next to `w_tf` (shows DARK or
    WHITE, tap = `ACTION_THEME`, `btmmchart://theme/<id>`).
  - New `WidgetTheme.java`: saved global pref `widget_theme_white` (default
    dark), palette, light drawable variants, per-layout overrides, neutral
    row-cell mapping, Kill Switch colour mapping and `refreshAll` (redraws
    all 7 widget providers: ADR, Dashboard, Pair Chart, News, Trade Plan,
    Kill Switch, MM Cycle Guide; floating overlay cards included by each
    provider's `renderAll`).
  - All seven providers apply the theme; Chart and Kill Switch cache
    signatures include the theme state so the toggle redraws them.
  - `ChartDraw`, `AltChartDraw` and `MmPlaybookDraw` add a white palette
    (white plot, dark labels, blue / rose candles, amber boxes, light pills).
  - New light drawables (`widget_bg_light`, `widget_frame_bg_light`,
    `chart_card_bg_light`, `panel_bg_light`, `step_bg_light`,
    `zoom_pill_bg_light`, `chip_off_bg_light`, `chart_scroller_bg_light`,
    `mm_playbook_bg_light`, `kill_card_bg_light`, `kill_panel_bg_light`,
    `kill_pill_on_light`, `kill_pill_off_light`, `kill_badge_on_light`,
    `kill_badge_off_light`, `ic_power_green_dark`, `ic_power_red_dark`);
    two divider IDs added to `widget_kill_switch.xml` (`k_sep1`, `k_sep2`).
  - Help paragraph and `chart_widget_desc` updated.
- Version: `build.sh` 91 / 3.69, `Api.USER_AGENT` 3.69. Checks: build OK
  (badging 91 / 3.69); 15 JVM tests pass; `widget-layout-test` 21 layouts /
  7 info files, 0 bad.
- Phone: APK 371,433 B sha256
  `c69edf2942d002854ba5c02b16e900f0229f854b8af129161ccc3a63be4ce43c`
  staged in both phone folders with `.bak-v368` backups and installer
  requested. No server change.
- Not seen: the white theme and the new chip on the phone (no emulator);
  installed app stays code 88 until the user taps Update. Home-screen taps
  still depend on the launcher. Not financial advice.

## 2026-12-29 04:55 UTC — Pair Chart + / - true zoom (app v3.68, code 90)

- User ask: the plus and minus sign does not really zoom in; it only
  stretches the chart horizontally. Try changing the settings to scaling.
- App v3.68:
  - `ChartView.visibleCount(total, zoom, min)`: pure helper returning all
    slots at zoom 0, otherwise the newest 1 / zoomFactor part (min 8, or 6
    for Renko / Range / P&F), clamped to total.
  - `ChartDraw` full renders now zoom the time axis as well as the price
    axis. `renderM1` / `renderM15`: at zoom > 0 shift `winFrom` so only the
    newest visible candles stay, shrink `candleSlots`, shrink extension
    slots and recompute `cols`, `endT`; M1 boxes outside the window are
    skipped and do not set hi / lo. `renderH1` / `renderH8`: drop the oldest
    slots (week / month candles first, then the gap and the current week /
    month candles). `renderAlt`: keep the newest bricks / bars / columns.
    Price range still comes from `ChartView.priceWindow`, so candles get
    wider and taller. Zoom 0 auto fit and the mini renders are unchanged.
  - Also fixed the M1 `30 MIN` tag plate to the dark plot colour.
  - Help paragraph and `chart_widget_desc` updated.
- Version: `build.sh` 90 / 3.68, `Api.USER_AGENT` 3.68. Checks: build OK
  (badging 90 / 3.68); 15 JVM tests pass (new `visibleCount` checks);
  `widget-layout-test` 21 layouts / 7 info files, 0 bad.
- Phone: APK 353,669 B sha256
  `09d8c0775528ef947ae20ec454543cb0876f5bea36330a580168484d37eee033`
  staged in both phone folders with `.bak-v367` backups and installer
  requested. No server change.
- Not seen: the zoom on the phone (no emulator); installed app stays code
  88 until the user taps Update. Home-screen taps still depend on the
  launcher. Not financial advice.

## 2026-12-29 04:45 UTC — Blue time frame chip is back (app v3.67, code 89)

- User ask: bring back the blue chip button for the time frame changer as
  well (the black scroller from v3.65 stays).
- App v3.67:
  - `widget_chart.xml`: new `w_tf` blue pill chip in the Pair Chart header
    (`@drawable/chip_blue_bg`, white bold text, e.g. `M15 ▾`,
    contentDescription "Change time frame") between the pair name and the
    span line. `w_date` now shows only the span (`↕ 48 hours` on floating
    cards, `48 hours` on home cards); `w_state` gets a 3 dp left margin.
  - `ChartWidgetProvider`: sets `w_tf` text from `ChartData.tfLabel(tf)`;
    sets a tap PendingIntent on `w_tf` (`ACTION_TF`, `btmmchart://tf/<id>`,
    no direction = next) that works on home-screen and floating cards;
    `w_date` stays a tap target on home-screen cards; `applyScale` sizes
    and pads `w_tf` with the time frame chip-size slider (`mulTf`) and sizes
    the span text with it too.
  - Help paragraph, layout comment and `chart_widget_desc` updated.
  - The black scroller (v3.65) and the vertical chart slide (v3.62) still
    change the time frame. The time frame chip cycles H1 -> M15 -> H8 -> M1.
- Version: `build.sh` 89 / 3.67, `Api.USER_AGENT` 3.67. Checks: build OK
  (badging 89 / 3.67); 15 JVM tests pass; `widget-layout-test` 21 layouts /
  7 info files, 0 bad.
- Phone: APK 353,669 B sha256
  `f49f6d485c1142bd4aba58678f874dedf8ff5e902a8dfd25139f31767235354c`
  staged in both phone folders with `.bak-v366` backups and installer
  requested. No server change.
- Not seen: the new chip on the phone (no emulator); installed app stays
  code 88 until the user taps Update. Home-screen taps still depend on the
  launcher. Not financial advice.
