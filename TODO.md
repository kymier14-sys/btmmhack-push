# BTMMHACK to-do list

Open user requests in one place. Last updated: 2026-12-28 19:36 UTC.
Items 1, 2 and 8-11 from the 2026-12-25 check are built (see "Done" at the
end). Items 14-18 are new requests from the evening of 2026-12-25. Items 19,
20, 21 and 22 are new requests from 2026-12-26 (09:59, 10:09, 10:55 and
12:45 UTC). Item 24 is the TRADE panel Build 2 + overlay Build 2 request
from 2026-12-28 (built, v3.57). Item 25 is the NSDQ demo bot 24/7 request
from 2026-12-28 (rebuilt, live on the E8 SIM demo account; stopped the
same day, see item 26). Item 26 is the Asia range TYP demo bot request
from 2026-12-28 (built, live on the E8 SIM demo account).
Item 27 is the market maker model video study request from 2026-12-28
(research only, no bot). Item 28 is the MM Cycle Guide request from
2026-12-28 (guide-only web page, no bot).
Items 5, 7 and 13 are cancelled or skipped (see "Cancelled or skipped" at
the end). This project is research only: it places no orders. Not
financial advice.

## New: asked for on 2026-12-25

### 14. OFF / ON kill-switch widget
- **Request (2026-12-25 ~19:00 UTC):** "a off button widget to kill
  everything and then another button next to the off button to push
  everything back on".
- **Reference product:** "Close All Positions Pro" (MQL5 market, MT5
  utility, one click closes all open positions):
  https://www.mql5.com/en/market/product/219553
  The page screenshot shows a dark trade-control panel ("DG FUSION |
  TRADE CONTROL - Universal Position Closer v1.00 - Phase 6") with
  CLOSE ALL POSITIONS (red), CLOSE BUY / CLOSE SELL, CLOSE PROFITABLE /
  CLOSE LOSING, **HALT EAs (orange) / RESUME EAs (blue)** side by side,
  CANCEL PENDING, and count / P/L status lines. Copy of the screenshot:
  `shots/ref_close_all_positions_pro.png` (1919x927, sha256
  `62a609fd6a7f7043282a56be62d6fa7730f84ea01d8b9c0c061f3c74420b8099`).
- **What the user wants here:** one home screen widget with two large
  buttons side by side:
  - **OFF (red):** kill everything.
  - **ON (green):** push everything back on.
- **Draft meaning of "everything" (to confirm with the user):**
  - Alerts master switch OFF (existing `alerts_off` switch, no phone
    notifications from the alert client).
  - Pattern Agent auto scans paused and slow local auto off.
  - Any running local AI job stopped.
  - Widget state shows OFF, so the user can see it is off.
  - OFF ON: restore what OFF turned off (the settings from before OFF),
    not "force all on". Or ON = all on: need the user's pick.
- **Limit:** BTMMHACK places no live orders (E8 API is read-only here), so
  OFF cannot close trades. The reference product closes MT5 positions;
  this app has no trade API. OFF only stops this app's alerts and AI
  work.
- **Open points for design:** exact list of switches OFF turns off; does
  ON restore the old settings or force all on; one confirm tap on OFF or
  not; one shared state for every widget copy; look (3 drawn options
  first, user picks one, then spec, then build).
- **Pick 2026-12-26 ~08:50 UTC:** user said the web changes look good and
  asked what is next on the list; picked item 14 (kill-switch widget).
- **Mockups 09:00 UTC (drawing only, nothing built):**
  `shots/preview_kill_switch_widget_options.png` (1602×1816, sha256
  `938efe9950d69ec9…`, generator
  `btmm_desk/tools/mock_kill_switch_options.py`): 3 looks, each shown ON
  and after tapping OFF on a fake home screen (270×224 dp crop) with dim
  app icons:
  - **A — dark control bar (4×1, 250×76 dp):** like the reference panel;
    header "BTMM · KILL SWITCH" + state pill ("ON · ALL ACTIVE" green /
    "OFF · ALL STOPPED" red), two big buttons OFF (red) | ON (green).
  - **B — white status card (4×2, 250×132 dp):** like the other widgets;
    round power badge + "Everything ON" / "Everything OFF · since
    09:41 ET", 3 status rows (ALERTS 3/3 ON / OFF, PATTERN AUTOS ON /
    PAUSED, LOCAL AI idle / stopped), two buttons.
  - **C — two big round buttons (2×2, 164×164 dp):** dark square pad,
    round OFF (red) and ON (green) buttons, state line under them.
  In every option the button of the state now has a white ring and ✓.
  Sheet also shows the tap flow (widget -> phone server one state -> all
  copies + pages), the draft OFF list and open points.
- **Draft shown on the sheet:** OFF turns off the 3 alert switches (new
  alerts still saved, phone quiet, 2-minute check keeps running), pauses
  Pattern Agent auto scans + slow local auto (pairs, tfs, side, filter
  stay), stops a running local job (llama-server); one shared state on
  the phone server (loopback); no order closing (no trade API); nothing
  deleted. ON = put back what was on before OFF (draft).
- **Open points on the sheet:** pick A, B or C (or mix); ON = restore old
  settings (suggested) or all on; OFF confirm (one tap, or second tap on
  OFF within 5 s — suggested); is the OFF list right (also pause AI Desk
  2-minute line + weekly coach review? suggested yes); manual taps while
  OFF (ANALYZE / ASK / "Scan enabled now" — suggested they still work);
  where (home widget only suggested, or also app / pages).
- **User picks 09:15 UTC:** **B — white status card** (4×2, 250×132 dp);
  ON = put back what was on before OFF; OFF confirm = two taps on the
  widget (first tap shows "Tap OFF again to stop" for 5 s, ON is one tap);
  OFF list = draft + pause the AI Desk 2-minute line and the weekly
  review; manual taps while OFF = blocked too (ANALYZE, ASK, Scan enabled
  now, Replay, manual Asia report); home screen widget only.
- **Spec 09:40 UTC:**
  `docs/superpowers/specs/2026-12-26-kill-switch-widget-design.md` — new
  `alerts/kill_switch.mjs` (KV `kill_switch` `{off, at, onAt, snapshot}`:
  OFF saves the alert switch mix + `alerts_off`, writes all 3 switches
  false + `alerts_off` off, clears the kill doc on ON and restores the
  snapshot); `GET/POST /api/kill-switch` (POST loopback only) for the
  widget; gates while OFF in worker (alert switch routes 409, status
  `killOff`), pattern_agent (auto pass, weekly review, ANALYZE, replay),
  ai_desk (2-min tick, ASK), asia_report (03:30 ET job), local_ai
  (`runLocalJob` + stop llama-server on OFF); pattern/desk/home pages show
  an OFF banner and disable their AI buttons. App v3.44 (code 66): new
  `KillSwitchWidgetProvider` + `KillSwitch` helper + `widget_kill_switch`
  layout (white card, 3 status rows, OFF/ON buttons), new drawables, widget
  info + manifest receiver, `Api.fetchKillSwitch`/`postKillSwitch`,
  AdrStatusService poll + render, BootReceiver, `KillSwitchJvmTest`.
- **Built + deployed 09:56 UTC (user said go):**
  - Server on the phone (pid 23637, backups `*.bak-kill` in
    `~/btmmhack-server/scripts`, sha256 match, `node --check` ok):
    `alerts/kill_switch.mjs` (new) + `worker.mjs`, `pattern_agent.mjs`,
    `ai_desk.mjs`, `local_ai.mjs` (`localJobBusy`), `asia_report.mjs`,
    `phone_server.mjs`, `pattern_page.mjs`, `desk_page.mjs`,
    `high_low_page.mjs`.
  - Live check on the phone (Saturday, market closed): `GET /api/kill-switch`
    ON 3/3, pairs 2, auto true; `POST {off:true}` → off true, alerts 0/3,
    paused true; `/api/status` killOff true, alertsOff true, switches all
    false; `/api/pattern/bot` + `/api/desk/state` show `kill.off` true;
    `/api/alert-switches`, `/api/pattern/analyze`, `/api/pattern/run`,
    `/api/desk/ask` → 409 `Kill switch is OFF: turn it ON on the home
    screen widget.`; `/pattern` and `/desk` show the banner, `/` has
    `swCap`; KV `kill_switch` snapshot = `{week,month,asia all true,
    alertsOff {off:false,at:0}}`, `alerts_switches` all false,
    `alerts_off {off:true, at}`; log `kill switch: OFF (alerts 3/3 -> 0/3,
    snapshot saved, local job stopped)`. `POST {off:false}` → alerts 3/3
    restored, `alerts_off {off:false,at:0}`, kill doc cleared (`onAt` set,
    `snapshot:null`), status killOff false; log `kill switch: ON (alerts
    restored 3/3)`. No AI call ran while OFF.
  - Tests: `alerts/kill-switch-test.mjs` 103/103; existing suites still
    pass (`test`, `phone-server-test`, `desk-test`, `asia-report-test`,
    `local-ai-test`, `news-test`, `tracker-test`, `box-test`,
    `trade-plan-test`, `pattern-test`); `widget-layout-test` 14 files,
    0 bad tags; `KillSwitchJvmTest` 98/98 + 6 existing JVM tests pass.
  - App v3.44 (versionCode 66), 263,162 bytes, sha256
    `a215659e1a3f335eb1e2e43c82a39d8aa010725bd52b0f90defd8995a552d94a`,
    apksigner v2+v3 verified, badging 66 / 3.44. Backups
    `BTMMAdrWidget-v3.43-code65.bak` in `~/btmmhack-adr-widget/` and
    `~/storage/downloads/`; new APK copied to both (hash match);
    `termux-open` installer opened 09:56 UTC (open_rc=0). Installed app
    still versionCode 65 until the user taps Update.
  - Not seen yet: the new Kill Switch card on the phone screen, a real
    widget OFF / ON tap, the 5 s prompt, the 409 error lines on the
    Pattern / AI Desk widgets, the pages' banners in a browser.
- **Status:** built, server live on the phone. The v3.44 (code 66) APK was
  replaced on the phone by v3.45 (code 67, item 19), which holds the Kill
  Switch widget too; waiting for the user to tap Update and add the widget.

### 15. Market Reversal Alerts (MT4 indicator) (built, server live; dashboard widget v3.77 installed; chart MR chip v3.80 staged)
- **Request (2026-12-25 ~19:20 UTC):** link added to the list:
  https://www.mql5.com/en/market/product/46295
- **Product:** "Market Reversal Alerts" (MT4 indicator, 69 USD, v5.10,
  published 3 March 2020, rating 4.19).
- **What it does:**
  - Draws a rectangle on the last opposite-colour candle. This is the
    short-term structure that holds the current move.
  - The rectangle trails behind price as the trend goes on.
  - When a candle closes back through the rectangle, the rectangle turns
    into a solid block. This is a market structure shift, and an alert
    fires.
  - A second alert fires when price comes back to re-test the reversal
    zone. A re-test that holds marks a stronger entry.
  - Shows higher-timeframe reversal rectangles on the lower timeframe,
    and a higher-timeframe trend arrow on the chart.
  - Alert pick: all alerts, longs only, shorts only, or by the pair's
    trend. Alert types: pop-up, phone push, email.
- **Pick 17:32 UTC:** user said "do the market reversal alerts" (item 2
  of the "what's next" list).
- **Design 17:32 UTC (drawing only, not built):**
  `btmm_desk/tools/mock_market_reversal_options.py` (sha256
  `8284fa2e4cfe7fb454f130b98c0afc5a2e5e9438ab9faf67c17690392d2a55a5`) ->
  `shots/preview_market_reversal_options.png` (1,352 x 2,071, 289,432 B,
  sha256
  `ae6d9629f5dbcda248e4780d6355397099c08893250856bea15209dea4f0148d`;
  PIL drawing, not a phone screenshot): the rule on one sample GBP/USD H1
  chart (61 bars) + 3 options for what the phone sends.
  - **Rule:** new high = high above the highest high of the 5 closed
    bars before -> support rectangle = high and low of the last down
    candle; each new high replaces it (trails). Close below its low =
    SHIFT SHORT (rectangle becomes the block). Mirror: new low ->
    resistance rectangle on the last up candle; close above its high =
    SHIFT LONG. RE-TEST: price trades back into the block, then closes
    beyond the break candle's close (below for SHORT, above for LONG).
    1-bar pause after the break bar; the block is watched for 20 bars;
    cancelled if price closes through the far side of the block first.
    Closed candles only (no repaint).
  - **Option A (recommended):** SHIFT + RE-TEST - both alerts, two
    notifications per reversal (like the product). **Option B:** SHIFT
    only. **Option C:** RE-TEST only (one alert, sent later).
  - **In all options:** watch-list pairs (`st.selected`, max 12) on H1,
    M15, H8; 2-minute tick after the charts refresh (no extra E8 call);
    new phone alert type `rev`, title `Market Reversal · GBPUSD H1`;
    phone alert + `/` page Recent alerts (red SHORT, blue LONG) + AI
    Desk feed; muted when alerts are OFF (all 3 Pair Chart switches
    off) or kill switch OFF (the 3 single switches do not stop them);
    test route `POST /api/test-alert {"tool":"rev"}`; state
    `st.revAlerts`; no app change (phone termux-client copy updated).
    No chart drawing on the cards in this build, no M1, no orders.
- **Your picks (~18:15 UTC):** **A** SHIFT + RE-TEST; watch-list pairs on
  H1 + M15 + H8; lookback 5 bars. No 4th switch on the `/` page.
- **Built + deployed 18:55 UTC (server; app v3.49 holds the other item):**
  - New `alerts/reversal_alerts.mjs`: closed-candle walk, SHIFT + RE-TEST
    (lookback 5, pause 1 bar, block life 20 bars, alerts only for closed
    bars ≤ 30 min old, first look sends nothing), state `st.revAlerts`
    (`TF|SYM` newest closed bar). Alert type `rev`, kinds `shift` /
    `retest`, title `Market Reversal · <name> <TF>`, text as the preview.
  - `alerts/worker.mjs` block 6c2 after the pair alerts; muted when alerts
    are OFF or the kill switch is OFF; the 3 group switches do not mute.
  - `alerts/phone_server.mjs`: `POST /api/test-alert {"tool":"rev"}` (one
    SHIFT SHORT + one RE-TEST SHORT); `termux-client.mjs` accepts `rev`;
    `/` page `alertText` shows the body.
  - New `alerts/reversal-alerts-test.mjs` 51 PASS; `phone-server-test.mjs`
    90 PASS; all other server tests pass except two existing `test-e2e.mjs`
    checks (real-clock H8 bucket; "exactly one script block", the page has
    2 script blocks since the earlier web redesign), not from this change.
  - Phone 18:55 UTC: backups `worker.mjs.bak-v349`, `phone_server.mjs.bak-v349`,
    `high_low_page.mjs.bak-v349` (`~/btmmhack-server/scripts/`),
    `~/btmmhack-alerts/termux-client.mjs.bak-v349`; 6 files uploaded, sha256
    match, `node --check` ok; services restarted; `/health` ok (v2.2, tick
    ok, stateAlerts 53); state has `revAlerts`; test alert `rev` →
    `test-TEST-H1-S-1798311334` and `test-TEST-H1-R-1798311334`, alert
    client log shows both pushed (`Market Reversal · TEST H1`).
  - Not seen: the test notifications in the phone shade (only the client
    log in Termux was seen). Spec:
    `docs/superpowers/specs/2026-12-26-market-reversal-alerts-design.md`.
- **Market Reversals dashboard widget (v3.77, app code 99; user request 2026-12-29):**
  home screen widget "Market Reversals" (4x4, min 2x2): one row per
  watch-list pair and the Market Reversal state of H1, M15 and H8 (UP / DOWN
  leg with pips to the break edge, SHIFT S / L, RE-TEST S / L, -), newest
  Market Reversal alert in the footer, mini card with the strongest cell per
  pair, tap = alerts page, SYNC = refresh, dark / white theme. Server v2.7:
  `GET /api/reversals` (read only, no E8 call, no state write) from
  `reversal_alerts.mjs` (`reversalCell`, `reversalDashboard`), cached by
  `phone_server.mjs`. Live on the phone 21:51 UTC; APK staged in both phone
  folders 21:52 UTC (`.bak-v376` backups), not yet seen on the home screen.
- **MR chip: Market Reversal indicator on the Pair Chart cards (v3.78, app code 100; user request 2026-12-29 "can you turn this to a indicator control by a chip for the charts widgets"):**
  new `MarketReversal.java` (same rule as `simulate`: LOOKBACK 5, PAUSE 1,
  MAX_BARS 20, closed candles only, trailing rectangle runs, SHIFT blocks with
  break close and re-test bar, failed / expired). `ChartDraw`: new `mr` switch
  on the full and mini overloads, `C_REV_*` colours both themes, grey dashed
  trailing rectangle, amber SHIFT block with dashed break close, red / blue
  SHIFT triangle, yellow RE-TEST dot; Candles only (H1 / M15 / H8 / M1).
  `ChartWidgetProvider`: new global MR chip (`ACTION_MR`, prefs `chart_mr_on`,
  default off, `renderAll` incl. floating overlay cards); `w_mr` chip in
  `widget_chart.xml` between `w_mpn` and `w_box`, hidden on Renko / Range /
  P&F cards. Checks: build 100 / 3.78 OK, widget-layout 25 / 8,
  `MarketReversalJvmTest` 31 checks pass; preview
  `shots/preview_pair_chart_mr_chip.png`. APK sha256
  `1a4e8cd5efae4fc5cedf0c31d48ee8db5b2e8ee1b155f0c599819e8fb4f879e4`
  staged both phone folders 22:38 UTC (`.bak-v377` backups), notification
  sent; not yet seen on the phone. No server, bot, order or position change.
- **MR chip rework (v3.79 code 101 skipped; v3.80 code 102 staged 23:43 UTC; user picks after "wrong chip and logic"):**
  drawing = current setup only (`drawReversal`: newest trailing rectangle newer
  than the last shift, last SHIFT block only when open or re-tested, SHIFT
  triangle, yellow RE-TEST dot; old runs and failed / expired blocks are not
  drawn); `renderM15` block added (v3.78 missed it); `panelFit` shrinks the
  panel chips at a large system font; MR chip like BOX (`chart_mr_card_<id>`
  per card, `chart_mr_on` all-cards choice, mini cards follow it, 1 tap = this
  card after 350 ms, 2 quick taps = all cards via `everyCardMrOn`); diagnostics
  `chart.rx`, `chart.mr` (`single` / `double`), `mr=` / `rev=` in
  `chart.ok<id>`. Preview `shots/preview_pair_chart_mr_chip.png` redrawn. APK
  sha256 `9eefd347e5771b2ee40894b5370489b1dfe67b6afa4e417bfe196bc0bcb30e2b`
  staged both phone folders (`.bak-v379` backups), notification
  `btmm-update-380` sent; not yet seen on the phone. No server, bot, order or
  position change.
- **Trade Plan Risk % control on the page Controls (server + page live 2026-12-30 04:27 UTC; no app change):** user request 2026-12-30 "there should be a wave to where you can adjust the risk percentage just like how you can change the take profit targets in a specific area where it says controls within the trade plan web page". `alerts/trade_plan.mjs`: `RISK_PCT_DEFAULT` 0.5, `RISK_PCT_MIN` 0.01, `RISK_PCT_MAX` 100, `normRiskPct(v)` (0.01..100, 4 dp), `ladderFor(base, tps, stepPct)` and `progressOf(ladder, base, value, stepPct)` take the step fraction, state `riskPct` (default 0.5, `normalizeState` fallback), `applyTradePlanSettings` accepts `{ riskPct }` (error "riskPct must be a number from 0.01 to 100"), view adds `riskPct` and `plan.stepPct = riskPct / 100` (ladder targets / profits / lots / steps, live steps and the widget CHANGE cell follow it; base and log stay). Page Control card: `Risk %` number input (`id="riskPct"`, 0.01..100, step 0.01) + `Save risk` button (`id="saveRisk"`) like the TP pips; note line under the row; Plan card adds a `Risk % per step` cell; "What this means" text updated; page JS uses `plan.stepPct` for the base fallback. `worker.mjs`: settings bad-body error text mentions `{ riskPct }`. Tests: trade-plan-test all pass (1% / 20% ladders, normRiskPct, state / settings, view step 2 live step 3 at 1%, route GET + settings 1% -> 508030 / back to 0.5 / 400 on 0 and 100.5, page controls), phone-server-test, portfolio-test, widget-layout-test 25 / 8 0 bad. Deployed `trade_plan.mjs` + `worker.mjs` with `.bak-v382` backups, hash match, `sv restart btmmhack-server` pid 2240, health ok v2.7, tick ok; live `GET /api/trade-plan`: linked SIM, balance 199293.68, equity 197734.58, `riskPct` 0.5, `plan.stepPct` 0.005, ladder step 1 target 200120.4038, step 1, liveStep 1; live page HTML has `id="riskPct"`, `id="saveRisk"`, "Save risk", "Risk % per step"; `POST settings {riskPct:0.5}` 200 ok, `{riskPct:0}` 400. Not seen: page in a browser; not tapped Save risk on the phone. No app change, no bot, order or position change. Not financial advice.
- **Trade Plan progress look + live equity (v3.82 code 104 staged 2026-12-30 03:50 UTC; server live):** user request 2026-12-30 "The previews look good. Build the look and the live equity sync together now: the page ladder rows, the Trade Plan widget full and mini cards, and the faster E8 equity refresh." Approved previews `shots/preview_trade_plan_ladder.png`, `shots/preview_trade_plan_widget.png`. Server `alerts/trade_plan.mjs`: `LIVE_EQUITY_EVERY_SEC = 30`, `LIVE_EQUITY_TIMEOUT_MS = 8000`, exported `progressOf(ladder, base, value)`, new `refreshLiveEquity(env, now, e8Call, opts)` = one read-only `e8_account_info` call at most every 30 s (gate `eqTryAt` / `eqAt`, `force`, failed try waits 30 s), updates `snap.balance` / `equity` / `openPnl = equity - balance` / `eqAt` / `eqErr`; base, targets and `syncAt` never change; view adds `livePnl, liveStep, liveComplete, liveFrac, livePct, liveRemaining, liveSteps, closedFrac, closedSteps`, `auto` adds `eqAt, eqErr, liveEverySec`. `worker.mjs` GET `/api/trade-plan` calls `refreshLiveEquity`; `phone_server.mjs` drops `/api/trade-plan` from `GET_CACHE_PATHS`. Page: grid ladder with solid fill (closed), wave fill (live) + wavy edge, accent bar + filled check (done), outlined check + FLOATING chip, `◀` + LIVE nn% chip (current), dim future rows, sweep + check pop, two-layer bar, LIVE pill, live line, updated info text. App: `TradePlan.java` live fields + compact + helpers (`rowState`, `rowClosedPct`, `rowLivePct`, `barClosed`, `barLive`, `liveLine`, `stepPill`, `livePill`, `focusStep`), `FIXED_DP` 86 -> 101; `TradePlanWidgetProvider.applyRow` full + mini (ClipDrawable fills via `setImageLevel`, `tp_chk_done` / `tp_chk_float`, marker, dim future, window on live step); full card live strip + `ProgressBar w_tp_bar` (`tp_live_bar`), 6 new drawables, row XML rewrites, `WidgetTheme` live ink, `AdrStatusService` trade plan every 30 s tick, `build.sh` 104 / 3.82, `Api.USER_AGENT` 3.82, Help updated. Tests: trade-plan-test all pass, widget-layout 25 / 8, `TradePlanJvmTest` ALL PASS, phone-server / trade-manager / portfolio / trade-panel pass, build OK. APK 421,439 B sha256 `a2bb9b12c827609ad8dc6f3acb55cc194700ced665e7effb265ac3bb9bf7805d` staged both phone folders (`.bak-v381` backups), notification `btmm-update-382` sent; server live (`sv restart` pid 21456, `GET /api/trade-plan`: equity 197604.58, livePnl -1689.1, `eqAt` set). Not seen: page in a browser, widget cards on the phone (waiting for the Update tap).
- **E8 SIM order dots on the Pair Chart cards (v3.81 code 103 staged 2026-12-30 00:57 UTC; server route live):** user request 2026-12-30 "can we get order placement dots not horizontal lines just stop loss and take profit and order fill Mark dots on the widget charts"; picks: all E8 SIM orders (bot + manual), right edge dots only, open orders now + filled today (ET). New `GET /api/chart-orders` (loopback only, read only): `chartOrdersView` reads positions (entry prices), working orders (PENDING + VALIDATED) and FILLED orders from 00:00 ET; 60 s view cache, positions / working orders share the 15 s trade panel caches. App: `ChartOrders.java`, `Api.fetchChartOrders`, `ChartDraw.drawOrderDots` after the live dot on full + mini cards, all chart types: blue = order / fill, red = SL, green = TP; dots outside the visible price range skipped; close dots pushed apart in price order. Rejected orders are not drawn: E8 rejected the DOW SL 50500 / TP 47990.44 (manual) and the bot SL 50596.62, so DOW shows 3 order dots + 1 TP fill dot and no SL dot at 00:50 UTC. 14 stale altcoin SL / TP working orders from 2026-12-20 still show if such a card exists. Preview `shots/preview_pair_chart_order_dots.png`; APK sha256 `7cb66b03229472425d36f265fbec4ac15a519d078678e08f18f164193a08257b` staged both phone folders (`.bak-v380` backups), notification `btmm-update-381` sent; phone log 20:00 ET shows the v3.81 app running with `ord=4` (DOW) and `ord=1` (BTCUSD) card entries; the drawn dots were not viewed.
- **Status:** built, server live on the phone; Market Reversals dashboard
  widget v3.77 installed (code 99); MR chip v3.78 installed, v3.80 installed,
  order dots v3.81 staged 2026-12-30 00:57 UTC; Trade Plan look + live equity
  v3.82 staged 2026-12-30 03:50 UTC, waiting for the user to tap Update;
  Trade Plan Risk % control live on the phone server 2026-12-30 04:27 UTC
  (page + server only, no app change). Not financial advice.

### 16. Trade Portfolio Dashboard (MT4 utility)
- **Request (2026-12-25 ~19:20 UTC):** link added to the list:
  https://www.mql5.com/en/market/product/132081
- **Product:** "Trade Portfolio Dashboard" (MT4 utility, 69 USD, v1.50,
  published 11 February 2025, rating 5.0, author The Market Structure
  Trader; MT5 version is product 132613).
- **What it does:**
  - One chart shows closed trade history by day and week, open trades,
    and currency exposure.
  - Heatmap of open trades. A "D" toggle outlines trades in drawdown
    that sit above the average price on their symbol.
  - Quick close buttons: close all trades on one symbol, close one trade
    in full, or close part of a trade.
  - Auto close trade pairs: pairs a profitable trade with a losing trade
    to bank the profit and cut the loss.
  - Colours and sections can be changed.
- **Draft use here (not agreed):** a portfolio view built on the trade
  journal (closed trades by day and week, open trades, currency
  exposure, heatmap), on a page or a widget. BTMMHACK places no orders,
  so the close buttons cannot be copied.
- **Open points:** what part you want (history, exposure, heatmap, a
  link to the trade journal); where it lives (page `/pattern`, a new
  page, or a widget); no close buttons (no trade API).
- **Start 04:25 UTC (2026-12-27):** user said "let's start with number
  two" -> this item. Mockups drawn, nothing built.
- **Mockups 04:33 UTC (drawing only, not built):**
  `btmm_desk/tools/mock_trade_portfolio_options.py` (sha256
  `f6604296…35acfd`) -> `shots/preview_trade_portfolio_options.png`
  (1,150 x 3,202, 502,521 B, sha256 `907b3748…daefcb`; PIL drawing, not
  a phone screenshot): phone width 393 dp, new page accent amber -> rose.
  - **A — One scroll (recommended):** 4 tiles (Balance, Open P&L, Closed
    this week, Win rate ring), Closed P&L card (7 ET day bars for this
    week + 4 week bars), Open trades rows (symbol, side, lots, open P&L
    heat chip), Currency exposure bars (long right / short left, lots),
    Trade journal line + link to /pattern.
  - **B — Calendar heatmap:** 3 tiles (Balance, Open P&L, This week),
    Closed P&L calendar (7 day columns Mon-Sun x 4 week rows, green / red
    cell by day net, deeper = bigger, week total right, tap a day for its
    trades), Open trades heatmap tiles (one per open position), Currency
    exposure bars, journal line.
  - **C — Three tabs:** sticky switch `Closed | Open | Exposure`; Closed
    tab drawn (3 tiles, day + week bars, last closed trades list: day,
    symbol, side, lots, P&L); Open tab = heatmap tiles + rows; Exposure
    tab = currency bars + long / short lots per currency.
  - **Live data 04:20 UTC (real):** active account SIM-MXVC10Y1F1FC
    (ACTIVE), balance and equity $199,125 (currency empty -> $); open
    positions 0; closed orders 0; journal trades 0. The drawings use 34
    example closed trades over 4 ET weeks (17 W / 17 L, net +$213; this
    week +$119 from 12 trades), 4 example open trades (open P&L +$24.40)
    and a 12-trade example journal (7 W / 5 L, win 58%, avg R +0.42); the
    sheet says EXAMPLE and lists the empty lines used today ("No open
    trades now.", "No closed trades yet.", "No journal trades yet.").
  - **Shared (sheet "data and limits"):** data = the existing E8
    read-only sync of /trade-plan (closed orders, open positions,
    balance; every 10 min) + the manual journal on /pattern; no new E8
    calls; no close buttons and no auto-close pairs (no trade API); open
    positions have no entry price, so the product's "D" outline
    (drawdown above the average price) is out and heat = open P&L only;
    exposure draft = lots per currency from the pair name (EURUSD BUY
    0.40 = EUR +0.40 / USD -0.40; XAU and BTC own rows; indices NSDQ, SP,
    DOW, DAX count in USD); days and weeks ET, week = Monday to Sunday;
    new page /portfolio (one page file + route, no server data change, no
    app change).
  - **Open points on the sheet:** pick A, B, C or a mix (for example B's
    calendar inside A's one scroll); where it lives (new page /portfolio
    suggested, or a block on /trade-plan or /pattern); which parts (all
    four are drawn); exposure rule + Mon-Sun ET weeks OK; web menu only
    (suggested) or also the app's AI Desk DASHBOARDS panel later (app
    update). Suggested pick: A.
- **Pick 05:04 UTC (2026-12-27):** user: "ill pick b. keep it on a new
  page. yes exposure is okay. web menu" -> Option B Calendar heatmap,
  new page `/portfolio`, exposure rule as drafted, web menu only (no
  app change).
- **Design spec 05:04 UTC:**
  `docs/superpowers/specs/2026-12-27-trade-portfolio-dashboard-design.md`
  (Option B layout, data from `/api/trade-plan` + `/api/pattern/trades`,
  new `alerts/portfolio_page.mjs` + `/portfolio` route in `worker.mjs`,
  `ui_theme.mjs` EXTRAS + accent amber -> rose, tests, deploy plan).
- **Built and live 05:24 UTC (2026-12-27):** user "go". New
  `alerts/portfolio_page.mjs` (sha256 `59a1b4bd…f2482c`), `/portfolio`
  route in `alerts/worker.mjs` (sha256 `e72fb168…0892a8`), "Portfolio"
  in the web menu in `alerts/ui_theme.mjs` (sha256 `cb48b1e2…4f7b33`,
  `pie` icon, amber -> rose accent). No app change, no server data
  change, no new E8 calls. New `alerts/portfolio-test.mjs` 69 PASS;
  trade-plan-test, phone-server-test, pattern-test, desk-test,
  tracker-test, box-test, kill-switch-test, news-test pass; test-e2e
  same 18 pre-existing failures (checked with the edits removed too).
  Phone: backups `worker.mjs.bak-portfolio` + `ui_theme.mjs.bak-portfolio`,
  uploaded 3 files (sha256 match, `node --check` OK), `sv restart
  btmmhack-server` (pid 4746, 05:24:54 UTC), `/health` ok v2.2,
  `GET /portfolio` 200 sha256 `bc88008c…e42ed` = local, menu link on
  `/` and `/trade-plan`, `/api/trade-plan` + `/api/pattern/trades` ok.
  Live today: Balance $199,125, Open P&L $0 (0 open), This week $0
  (0 trades), calendar 4 empty weeks, "No open trades now." twice, "No
  journal trades yet." Preview shots `shots/preview_portfolio_page_*.png`
  checked at 393 / 360 / 1280 px; not seen in the phone's own browser.
  Not financial advice.

### 17. Trade Manager 4 Lite (MT4 utility)
- **Request (2026-12-25 ~19:20 UTC):** link added to the list:
  https://www.mql5.com/en/market/product/21108
- **Product:** "Trade Manager 4 Lite" (MT4 utility, 30 USD, v5.214,
  published 13 March 2017, rating 5.0; MT5 version is product 108720).
- **What it does:**
  - On-chart panel for manual trading: 65 combinations to set an order.
  - Take profit, stop loss and pending entry lines on the chart, moved
    by hand.
  - Break even, trailing stop loss, multiple orders at one click, one
    cancels the other, trailing pending order, pending order expiry,
    maximum spread.
  - Close market orders: all open positions, only buy, only sell, or
    only buy/sell in profit or loss. Delete pending orders by type.
  - Magic number and symbol filters; it can manage orders opened by
    other expert advisors. Workspaces, themes, and works in the
    Strategy Tester.
- **Draft use here (not agreed):** most of this product is for placing
  and closing live trades, so those parts cannot apply here. Possible
  parts: trade plan lines on a card, break-even and trailing rules as
  price alerts, an order checklist.
- **Open points:** what you want from this product for this project.
- **Start 05:40 UTC (2026-12-27):** user said "Let's start on number
  three: Trade Manager 4 Lite (item 17). Draw the layout markups first,
  then I'll pick." Mockups drawn, nothing built.
- **Mockups 06:15 UTC (drawing only, not built):**
  `btmm_desk/tools/mock_trade_manager_options.py` (sha256
  `27a28c59…7ba251`) -> `shots/preview_trade_manager_options.png`
  (1,150 x 3,141, 537,645 B, sha256 `c0664786…6688ac`; PIL drawing, not
  a phone screenshot): phone width 393 dp, draft page accent cyan ->
  blue (#22D3EE -> #60A5FA), example plan GBPUSD H1 BUY 1.26800, SL
  1.26600 (-20 pips, $40), TP 1.27200 (+40 pips, $80), 0.20 lots, R:R
  1:2, break-even at +15 pips (1.26950), trailing from +20 pips
  (1.27000), price now 1.26910 (+11 pips, 4 pips to BE); balance
  $199,125 (live 05:25 UTC).
  - **A — On-chart panel (recommended, the product look):** chart card
    with GBPUSD H1 candles and plan lines (Entry white dashed, Stop
    red, Target green, BE trigger amber dotted, blue live tag); 3 tiles
    (Entry, Stop loss, Take profit); strip (lots, risk $40 · 0.02%,
    R:R 1:2); Stop-move alerts card (Next line: break-even at 1.26950,
    4 pips away; 3 switches: Break-even, Trailing stop, Target and
    stop); phone alert preview.
  - **B — Ticket + alert ladder:** no chart. Ticket card (pair chip,
    BUY / SELL, 2x2 fields Entry, Stop loss (-20 pips), Take profit
    (+40 pips), Lots; Risk $40 (0.02% of $199,125) · Reward $80 · R:R
    1:2; Arm plan + Clear); Alert ladder (5 alerts top to bottom:
    Target, Trail from 1.27000, Break-even BE 1.26950 NEXT · 4 pips,
    Entry, Stop loss: level, pips and the phone text); phone alert
    preview.
  - **C — Checklist + armed plans:** Order checklist (6 checks: risk
    $40 · 0.02% of $199,125, reward $80 · R:R 1:2, stop 20 pips (max
    40) PASS; break-even +15 pips, trailing +20 pips / 10-pip steps ON;
    phone alerts ON · kill switch ON); Armed plans card: the GBPUSD plan
    on a price track SL -> TP (Entry, now, BE trigger) + next alert
    line + "+ New plan for another pair" row; phone alert preview.
  - **Shared (sheet "what can be copied"):** copied = plan lines on a
    chart (typed in by hand, not dragged), break-even and trailing as
    phone alerts (you move the SL in MT4), order checklist; NOT copied =
    order placement (65 combinations, Buy / Sell buttons, many orders
    in one click, one cancels the other, trailing pending order, pending
    expiry, delete pending), close buttons (all / buy / sell / profit /
    loss) and max spread (E8 read only: no orders, no spread feed).
  - **Data and limits (sheet):** plan typed by hand (pair, side, entry,
    stop, target, lots) because E8 open positions carry no entry price,
    SL or TP; one plan per pair on the 12 watch-list pairs; saved on
    the phone server in one new key (/api/trade-manager: plan + 3
    switches); no new E8 calls; prices from the Pair Chart data (watch
    list, candles + live price), check in the 2-minute tick; each alert
    fires once per level, trailing again only after the next +10 pip
    step; same gates as the other alerts (alert switches + kill switch
    ON); test alert tool tm; new page /trade-manager in the web menu
    (Extra tools, like /portfolio); no app change in this build.
  - **Open points on the sheet:** pick A, B, C or a mix (for example
    A's chart with C's checklist); plan typed by hand OK; lots by hand
    or from a risk % of the balance; rule values (BE +15 pips, trail
    from +20 pips, SL 10 pips below price, next step +10 pips) fixed or
    typed; trigger on the live price (suggested: faster) or on closed
    candles only; web page only first (suggested) or also the plan lines
    on the Pair Chart widget card + a Trade Manager widget (needs an
    app update). Suggested pick: A.
- **Pick 16:10 UTC (2026-12-27):** user: "option c" -> Option C
  Checklist + armed plans from the 06:15 UTC markups. No answers yet on
  the open points, so the spec uses my calls: plan typed by hand (entry,
  stop, target as prices; pips shown live; lots by hand); rule values
  typed per plan with defaults (break-even +15 pips, trail from +20
  pips, 10-pip steps); trigger on the live price (fresh tick, BUY bid /
  SELL ask, else the last 1-minute close); web page only first (no app
  change).
- **Design spec 16:10 UTC:**
  `docs/superpowers/specs/2026-12-27-trade-manager-design.md` (Option C:
  new page `/trade-manager` in the web menu Extra tools, cyan -> blue
  accent; Order checklist 6 rows: risk $ <= 1% of the balance / R:R >=
  1:1 / stop 1..40 pips / break-even switch / trailing switch / phone
  alerts + kill switch; ticket form: pair, side, entry, SL, TP, lots, 3
  switches, 3 rule values; Armed plans price track SL -> TP, next alert
  line, Clear; phone alert card; new `alerts/trade_manager.mjs` +
  `trade_manager_page.mjs`, KV key `trade_manager`, state `st.tmAlerts`,
  worker block 6c4, `GET/POST /api/trade-manager`, test alert tool `tm`,
  termux-client + `/` page accept `tm`; tests, deploy plan). Alerts
  only: no orders, no close buttons, no max spread. No code, server,
  phone or data change yet. Waiting for the user's "go" to build.
- **Built 16:50 UTC (2026-12-27):** user 16:45 UTC: "Go: build Trade
  Manager 4 Lite Option C from the spec, with tests, phone deploy and
  docs." New `alerts/trade_manager.mjs` (sha256 `d62c2e36…54abbd`, 734
  lines; KV key `trade_manager`, checklist `checkPlan`, `validatePlan`,
  watcher `runTradeManagerAlerts`, view `tradeManagerView`) +
  `alerts/trade_manager_page.mjs` (sha256 `baee6fa7…27ded4`, 699 lines;
  393 px phone layout); `worker.mjs` block 6c4, routes `/trade-manager`
  and `GET/POST /api/trade-manager`; `ui_theme.mjs` EXTRAS entry + target
  icon + cyan -> blue accent; `phone_server.mjs` test alert tool `tm`;
  `termux-client.mjs` + `high_low_page.mjs` accept `tm`. Alerts only: no
  orders, no close buttons, no spread check, no new E8 calls, no app
  change. SELL break-even level = entry - bePips (the spec's 1.26750
  example was a slip; tests use 1.26650).
- **Tests 16:35 UTC:** new `alerts/trade-manager-test.mjs` (826 lines)
  188 PASS 0 FAIL; `portfolio-test`, `phone-server-test` (tm checks
  added), `trade-plan-test`, `desk-test`, `reversal-alerts-test`,
  `master-pattern-test`, `tracker-test`, `box-test`, `kill-switch-test`,
  `news-test`, `chart-test`, `pair-alerts-test`, `asia-report-test`,
  `local-ai-test`, `widget-layout-test`, `test`, `pattern-test` pass.
  `test-e2e.mjs`: 19 failures, the same list with the edits removed in a
  copy (pre-existing); `widget-chips-test`: 4 pre-existing failures.
- **Phone 16:50 UTC:** backups `*.bak-trademanager`; 7 files uploaded,
  sha256 match, `node --check` OK; server + alert client restarted;
  `/trade-manager` 200, `/api/trade-manager` ok (balance $199,124.78, 5
  watch pairs, 0 plans), test alert `tm` pushed (alert client log
  16:50:39 UTC). Shots: `shots/preview_trade_manager_page_phone_full.png`,
  `_phone_ticket.png`, `_phone_empty.png`, `_phone_done.png`,
  `_wide.png` (local preview).
- **Status:** Option C built, tested and live on the phone 16:50 UTC.
  Not seen: the page in the phone's own browser. Not financial advice.

### 18. Floating widget overlay (widget card that hides to the screen edge)
- **Request (2026-12-25 ~21:45 UTC):** "also you should be able to do
  this for widgets as well be able to slide them over to the side of the
  edge panel but from my understanding you can't do that to widgets so
  maybe we can create a custom overlay for the widget as well ... that way
  you can quickly hide the widget from your screen cuz a lot of people
  don't want to customize their home screen to be like that".
- **Mockups 21:50 UTC (drawing only):**
  `shots/preview_widget_overlay_options.png` (generator
  `btmm_desk/tools/mock_widget_overlay_options.py`): 3 ways to float a
  widget card over other apps and hide it at the edge: 1. edge tab +
  slide-out card (edge panel style), 2. floating card that docks to the
  edge, 3. mini bubble.
- **Pick 21:52 UTC: "option one"** (edge tab, slide-out card).
- **Spec 21:55 UTC (waiting for go):**
  `docs/superpowers/specs/2026-12-25-floating-widget-overlay-design.md`.
  App v3.36 (code 58) when built; no server change. My calls: all 5 card
  widgets (Pair Chart, High/Low Break, Pattern Agent, News Releases, Trade
  Plan), one floating widget at a time, white edge tab 28x56 dp docked
  left/right (same drag as the AI Desk button v3.35), card opens with a
  25 % dim (tap outside / Back / drag back closes it), on/off in a new
  "Floating widget" card in the app; the overlay pair joins the phone
  server watch list like a widget pair.
- **Go 22:05 UTC ("go"). Built 22:10 UTC, on the phone 22:11 UTC (app
  v3.36, versionCode 58, 224,907 B, sha256 `1d81a787770d749c…`):** new
  `WidgetOverlay.java` + `WidgetOverlayService.java` (edge tab 28x56 dp +
  slide-out card, notification 44), provider hooks in the 5 widget
  providers (renderAll, applyRemoteViews, sizeDp, Pattern startScan,
  overlay pair in the watch lists), ChartConfigActivity overlay kind,
  AdrStatusService stays on, MainActivity "Floating widget" card (kind
  cycle, pair picker, Show / Hide), BootReceiver, manifest. Build ok;
  `WidgetOverlayJvmTest` (64 checks) + the 5 existing JVM tests pass. APK
  backup `.bak-v335` in both folders, copies match, installer opened
  22:11 UTC. Server unchanged (pid 7848). **You need to do on the phone:**
  tap Update, open the app, in "Floating widget" pick the widget kind and
  pair, tap "Show floating widget"; then tap the edge tab, try the chips
  and drag the tab/card. Not seen on the phone yet: tab, card, chips,
  drag-back (no screen view from Termux).
- **v3.37 built 22:38 UTC (versionCode 59, 229,003 B, sha256
  `02ce926c66da997e…`), from user feedback ~22:16 UTC ("when I tap the
  widgets nothing is showing ... multiple chart tabs"):** up to 6 floating
  tabs (slots 0..5 = ids 990001..990006; slot 0 keeps the old keys,
  `ov_on1..5`, `ov_sel`), one edge tab per slot with its own side / y,
  `Tab: N of 6`, `Add another tab`, `Show this tab`, `Hide this tab`, kind
  switch copies the pair; all active slot pairs join the watch lists;
  built-in card states ("Loading ...", "Pick a pair ...", "Widget card
  failed to draw ... Tap to retry") + Diag lines `ov.show`, `ov.rv`,
  `ov.open`, `ov.apply ok/FAIL`, `ov.fail` — the user saw only a gray box
  when tapping the tab, and the log had no apply error, so the cause is
  not known yet. Build ok; WidgetOverlayJvmTest +24 checks, all 6 JVM
  tests pass; backup `.bak-v336`; copies match; installer opened 22:38
  UTC. **Next from you:** tap Update, try the tab(s); if the card shows a
  message card instead of the widget, tell me its text (the server log
  then shows which stage failed).
- **22:45 UTC — new request (v3.38, design written, waiting for go):**
  "let's build a dedicated widget dashboard for the overlay because it's
  hard to add and delete widgets since we're only allowed up to six". v3.37
  works on the phone (17:43:58 ET `ov.open` + `ov.apply ok kids=1`,
  chip taps 17:44:07 / 08 ET). Design:
  `docs/superpowers/specs/2026-12-25-overlay-widget-dashboard-design.md` —
  new in-app screen `OverlayDashboardActivity` (list of tabs with Add /
  Edit / Delete / edge switch; pair picker as today), cap raised 6 → 24
  tabs, MainActivity card gets one button "Open overlay widget dashboard",
  AI Desk DASHBOARDS panel gets an "Overlay widgets" row; also fixes the
  hide → show stale-render bug (`forgetSlot`). App only; no server change.
- **Built 23:06 UTC ("go" 22:56 UTC): v3.38, versionCode 60, 233,099 B,
  sha256 `cf00c4fe3daf0cc0…`.** New screen `OverlayDashboardActivity`
  "Overlay widgets" (list of tabs + Add widget / Edit / Delete; pair
  picker as today), cap 6 → 24 tabs (ids 990001..990024), auto-stack
  `stackY`, MainActivity card = state line + "Open overlay widget
  dashboard", AI Desk DASHBOARDS eighth row "Overlay widgets" (opens the
  app screen), `deleteSlot` clears the slot keys and every `*_<slotId>`
  pref, `forgetSlot` fix (hide → show), Diag `ov.dash add/del/kind`.
  Build ok; WidgetOverlayJvmTest + AiDeskJvmTest updated, all 6 JVM tests
  pass; backup `.bak-v337`; copies match; installer opened 23:06 UTC.
  **Next from you:** tap Update, open Floating widget > "Open overlay
  widget dashboard" (or AI Desk > DASHBOARDS > Overlay widgets), try Add
  / Edit / Delete. Report what you see.
- **23:20 UTC — new request (v3.39, design written, waiting for go):** card
  snaps back after a drag / opens at a fixed spot ("it's not floating ...
  when I adjusted it goes back to the default view"); with more pairs
  the tabs must auto-adjust to the screen size; and a **1x / 2x / 3x size
  scale** for the floating card. Design:
  `docs/superpowers/specs/2026-12-25-free-floating-card-sizes-design.md` —
  (1) card stays where dropped, spot saved per tab (`ov_cx{i}`,
  `ov_cy{i}`), close by dim tap / Back / drag onto the tab, Edit gets
  "Reset card position"; (2) auto tabs fit the edge (`fitY`: 72 dp stack,
  then touching, then even spread); (3) `ov_scale{i}` 1x small / 2x
  medium (today) / 3x large, set in dashboard Edit. Note from the log:
  at 18:16:45 ET the tab was switched `tradeplan->chart` with no pair, so
  `ov.show: n=0` — the tab is off screen until a pair is picked (Edit >
  Pair). App only; no server change.
- **Built 23:34 UTC ("go" 23:29 UTC): v3.39, versionCode 61, 237,195 B,
  sha256 `134c4f5e6ca5d1f4…`.** Free-floating card (stays where dropped,
  spot saved per tab `ov_cx{i}` / `ov_cy{i}`, close by dim tap / Back /
  drag onto the tab, Edit "Reset card position"); auto-fit tabs
  (`fitY`, `layoutTabs`, about 12 per edge); size 1x / 2x / 3x per tab
  (`ov_scale{i}`, default 2 = today; Edit "Size"); `slotCardSizeDp` for
  the providers' `sizeDp`; Diag `ov.dash scale`, `ov.dash reset-pos`.
  Build ok; WidgetOverlayJvmTest +60 checks, all 6 JVM tests pass;
  backup `.bak-v338`; copies match; installer opened 23:34 UTC. **Next
  from you:** tap Update, pick a pair for the Pair Chart tab (dashboard
  > Edit > Pair), then drag the card and reopen it, add more tabs to see
  the edge fit, and try Size 1x / 2x / 3x. Tell me what you see.
- **2026-12-26 00:12 UTC — AI Desk menu blank bug fix (v3.40, code 62,
  237,195 B, sha256 `ed3e052451f91be…`); also brings v3.39 (not
  installed).** User 23:43 UTC: the AI Desk overlay shows only a dark
  see-through screen, no AI DESK / DASHBOARDS card (picked that option;
  phone on v3.38). Tap log: since the v3.38 install every AI Desk use is
  button → close 1 s later, 10 times; before the install the menu worked.
  APK bytecode: AI Desk menu code same as v3.37 → suspect stale reused
  menu view. Fix: fresh menu window every open, fallback card when the
  card fails / is empty, Diag desk.open / desk.laid / desk.card /
  desk.menu / desk.pos, Diag MAX 60 → 300 (log was blind since 23:44:35
  UTC). Build ok, all 6 JVM tests pass; backup `.bak-v339`; copies match;
  installer opened 00:12 UTC. **Next from you:** tap Update (this also
  gives you the free-floating card, tab fit and 1x/2x/3x size); tap the AI
  Desk button: you should see the AI DESK / DASHBOARDS card again. If
  not, tell me the text on the small white card (or that it is still
  dark).
- **2026-12-26 00:49 UTC — Floating card drag + card content fix (v3.41,
  code 63, 237,195 B, sha256 `80274da44d467fd2…`).** User sent a YouTube
  short (recorded on v3.38: card jumps back to its tab edge) + "when I
  drag it and it doesn't stay anywhere". v3.40 log proof: AI Desk menu
  card is back (`desk.open: cat kids=1 525x416@450,849` 19:37:51 ET);
  `ov.open: slot=0 rv=no` 19:37:53 ET and nothing after → boot render of
  slot 0 came before the overlay service ran → RV dropped; `renderAll`
  skips unchanged signature → card stuck on built "Loading ..."
  placeholder (no drag listener). Fix: `requestSlotRender` forces the
  slot's widget card when it has no RV; placeholder draggable + refresh
  forces render; RV updates during a drag deferred (`rvPending`) and
  applied after the drop; CANCEL during drag saves the spot; Diag `ov.rv
  req|pending`, `ov.drop slot=<s> x,y dp=dx,dy`, `ov.drop cancel`. Build
  ok, all 6 JVM tests pass; backups `.bak-v340`; copies match; installer
  opened 00:49 UTC. **Next from you:** tap Update, open a tab (the card
  should fill with the chart, not "Loading"), drag it and let go — it
  should stay there; close and open it again — it should open at the same
  spot.
- **2026-12-26 01:04 UTC — Overlay card content + tab switch fix (v3.42,
  code 64, 241,291 B, sha256 `593e19ef92fcf30…`).** User after v3.41:
  drag "was perfect", but "when I go to touch another tab it cancels out
  that tab or like it closes that pair". Log: v3.41 placeholder card for
  slot 0 drags and stays, but `ov.rv: req slot=0` never became `ov.rv:
  slot=0` / `ov.apply` (silent failure on the Intent/RemoteViews path);
  add slot=1 at 00:54:08 worked; 00:54:20 `del slot=1`, `del slot=0` — no
  overlay tab is on now. Also the card's full-screen dim is above the
  older tab windows, so tapping another tab closed the card. Fix:
  `deliver` posts the RV straight to the running service (`inst.main` →
  `onRv`), Intent only fallback, silent paths log `ov.rv skip|FAIL|null`;
  dim tap on a tab opens that tab's card, elsewhere closes. Answer to
  the user: adding a tab does not resize or minimize other cards — each
  tab keeps its own spot and 1x/2x/3x size; only the edge tabs rearrange
  to fit. Build ok, all 6 JVM tests pass; backups `.bak-v341`; copies
  match; installer opened 01:04 UTC. **Next from you:** tap Update, add
  your two tabs again (Overlay widgets > Add), open one tab, tap   the other tab on the edge — the card should switch to that pair; drag cards
  as you like.
- **2026-12-26 01:30 UTC — Bulk add tabs + AI Desk button look (v3.43, code
  65, 245,468 B, sha256 `c53aec23aba4586…`).** User asked for bulk tab
  selection (tap pairs, pick the pair type, Done) and a new AI Desk button
  look (BTMM logo in white, "BTMM Desk", very small slow breathing radar
  dot). Both designs got "go for both" → one build.
  - Bulk add: Overlay widgets > Add widget > pair kind opens **Bulk add
    tabs**: 3 type buttons (✓), pair list with ✓ selection, status line,
    Done — add N tabs; `WidgetOverlay.bulkPlan` (order, free slots, 12-pair
    watch-list budget); tabs on `lastTabSide` (right edge when none), Chart
    H1 / HL H1 / Pattern M15, size 2x; Diag `ov.dash: bulk ...`.
  - AI Desk button: BTMM logo in white (9 paths, no badge), text "BTMM" /
    "Desk", dot 1.6 dp + ring 1.6 -> 5.5 dp fading, dot alpha 0.62 <->
    1.0, cycle 6 s, redraw 40 ms while attached.
  Build ok, all 6 JVM tests pass; backups `.bak-v342`; copies match;
  installer opened 01:30 UTC. **Next from you:** tap Update. Check the AI
  Desk button (logo, BTMM Desk, slow dot). Open Overlay widgets > Add
  widget > Pair Chart: tap several pairs, tap Done — the tabs should
  appear on the right edge.
- **2026-12-26 02:25 UTC — Web pages redesign (server pages only).** All 8
  pages: one dark violet theme, sidebar on wide screens / top bar + Menu on
  phones, own accent colour each, 4 stat tiles with ring charts, simple
  English (8th grade), "What this means" card. New `alerts/ui_theme.mjs`;
  tests pass; phone server restarted 02:24:50 UTC (pid 26708); all 8 pages
  HTTP 200. **Next from you:** open the pages on your phone and check the
  look and the words: `/`, `/tracker`, `/asia`, `/box`, `/news`, `/pattern`,
  `/trade-plan`, `/desk` (Menu button on the phone; sidebar on a computer).
  Tell me what to change.
- **2026-12-26 03:14 UTC — 6-step flow, info icons, Pattern Agent stop
  loss 27-30 pips (max 40).** User (02:52 UTC): explanations should hide
  behind a clickable eye / info icon (less clutter); arrange the pages as
  step 1 to the final step to find a trade setup; Box and AI Desk are
  extra tools; bot stop loss 27-30 pips, highest 40 (stops get hit too
  much). Built: "What this means" pill + round info buttons + one popup
  on all 8 pages; steps 1 News -> 2 Asia Report -> 3 High Low (home) ->
  4 Tracker -> 5 Pattern Agent -> 6 Trade Plan, extras Box + AI Desk;
  step chip + next-step card on each page, numbered menu groups, 6-step
  map on home; `pattern_agent.mjs` brief / prompts / answer check: stop
  27-30 pips from live, never under 27 or over 40, wider -> bias NONE.
  Spec `docs/superpowers/specs/2026-12-26-web-steps-info-icons-sl-design.md`.
  Tests pass; phone server restarted 03:14:34 UTC (pid 16924); 8 pages +
  APIs HTTP 200. **Next from you:** open the pages on your phone, tap the
  info icons / "What this means" and follow step 1 -> 6 with the next
  step card; then check the next Pattern Agent scan shows a stop of 27-40
  pips.

### 19. Remove the High/Low Break widget
- **Request (2026-12-26 09:59 UTC):** "get rid of the high and low brake
  widget as well as send the update prompt to update the app".
- **Built + deployed 10:08 UTC (app v3.45, code 67; server unchanged):**
  - Deleted `HlWidgetProvider.java`, `HlData.java`, `HlChartDraw.java`,
    `res/xml/hl_widget_info.xml`; manifest receiver and strings
    `hl_widget_label` / `hl_widget_desc` removed.
  - Floating overlay: kind `KIND_HL` removed (4 kinds now: Pair Chart,
    Pattern Agent, News Releases, Trade Plan: `KINDS`, `KIND_NAMES`,
    `nextKind`, `isPairKind`, `cardDp`, `kindHint`, `KIND_HL` branches in
    `WidgetOverlayService` and `OverlayDashboardActivity`). An old saved
    `hl` tab kind reads as Pair Chart (no migration needed).
  - Removed `Api.currentHl`, HL pair list / picker / render / forget hooks
    (`ChartWidgetProvider`, `ChartConfigActivity`, `AdrStatusService`,
    `BootReceiver`), the `hl5` / `hlFrom` / `hl5UpdatedAt` fields in the
    saved chart compact copy (`ChartData`), the HL status line and the HL
    help text in `MainActivity`; `AltChartDraw` stays (Pair Chart uses it).
  - `build.sh` defaults 67 / 3.45; `Api.USER_AGENT` 3.45.
  - Tests: `WidgetOverlayJvmTest` updated for 4 kinds and old `hl` ->
    chart; all 7 JVM tests pass; `widget-layout-test` 14 files 0 bad.
  - App v3.45 (versionCode 67), 250,802 bytes, sha256
    `ac0a8874b13e93603f0727722d791b362c05b2defa64292b03d7e2dd48e36627`,
    badging 67 / 3.45. Backups `BTMMAdrWidget-v3.44-code66.bak` (the
    v3.44 APK) in `~/btmmhack-adr-widget/` and `~/storage/downloads/`;
    new APK copied to both (hash match); `termux-open` installer opened
    10:08 UTC (rc 0). Installed app still versionCode 65 until the user
    taps Update.
  - On update Android removes the bound home-screen High/Low Break widget
    (id 311); the overlay on the phone has no HL tab (5 tabs, all Pair
    Chart).
  - Not seen yet: the install, the home screen after the update, the
    overlay dashboard with 4 kind buttons.
- **Status:** built, server unchanged, APK on the phone (waiting for the
  user to tap Update).

### 20. 2x2 widgets for every widget + overlay tab trash bin
- **Request (2026-12-26 10:09 UTC):** "you should be able to shrink that
  widget by to a 2x2 square including the peaks dashboard and the prop firm
  trading plan should be all adjusted to be able to go down to those
  particular sizes including future widgets.. then the card overlays tabs
  needs to have a trash box so like when I drag a particular icon and I'll
  swipe it across the screen a little small trash bin should pop up at the
  bottom of the screen to be able to quickly remove it instead of going into
  the app".
- **Built + deployed 10:30 UTC (app v3.46, code 68; server unchanged):**
  - Every widget resizes to a 2x2 square: `minResizeWidth=40dp`,
    `minResizeHeight=40dp` on `adr_widget_info.xml`, `dash_widget_info.xml`,
    `trade_plan_widget_info.xml`, `kill_switch_widget_info.xml` (Pair Chart,
    News and Pattern Agent already allow 1x1).
  - New mini cards (shown below the old full-card minimum):
    `widget_adr_mini.xml` + `widget_adr_mini_row.xml` (below 220 x 230 dp:
    sync cell, title, state, SYMBOL | PF | DR, 3 rows, footer);
    `widget_dash_mini.xml` + `widget_dash_mini_row.xml` (below 240 x 230 dp:
    prev / title / next / state, page 1 SYMBOL | WK | MO | ASIA with the
    strongest state per group via `Dash.groupCell`, page 2 SYMBOL | PF | DR,
    3 rows, footer + CLEAR chip); `widget_trade_plan_mini.xml` +
    `widget_trade_plan_mini_row.xml` (below 200 x 160 dp: title + account
    chip, DEPOSIT, TP row, 2 rows around the step: STEP | BALANCE | LOT TP1,
    SYNC / RESET); `widget_kill_switch_mini.xml` (below 200 x 110 dp: header +
    pill, badge + Everything ON / OFF, OFF | ON buttons).
  - Pure helpers + JVM checks: `KillSwitch.isMini/miniScale`,
    `TradePlan.isMini/miniScale/miniRows`,
    `Tracker.widgetIsMini/widgetMiniScale/WIDGET_MINI_ROWS`, `Dash.isMini/
    miniScale/groupCell/MINI_ROWS`; `AdrWidgetProvider.sizeDp`,
    `DashWidgetProvider.sizeDp`; provider `buildMiniViews` in Adr, Dash,
    TradePlan, KillSwitch.
  - Future widgets: `alerts/widget-layout-test.mjs` now also checks every
    `*_widget_info.xml` (minResize <= 110 dp both ways, resizeMode horizontal
    and vertical) and that `widget_X_mini.xml` exists for its `initialLayout`.
  - Overlay drag-to-trash: while a tab is dragged a red round trash bin
    (58 dp, white trash-can glyph) shows at the bottom center
    (`WidgetOverlay.trashBox`, not touchable); hover = brighter red + thicker
    ring + haptic (`WidgetOverlay.trashHit`, radius half + quarter); release
    on it deletes the tab at once through `deleteSlot` (same as Delete in the
    dashboard: prefs, pair sync, tab, card); other release docks as before.
    Logs `ov.trash show x= y= size=` and `ov.trash drop slot=N kind=...`.
    `MainActivity` help text notes the bin.
  - `build.sh` 68 / 3.46; `Api.USER_AGENT` 3.46.
  - Tests: 7 JVM tests pass (`KillSwitchJvmTest` 109 checks, Dash /
    TradePlan / WidgetOverlay checks added); `widget-layout-test.mjs` 21
    layouts 0 bad tags, 7 widget infos 0 bad.
  - App v3.46 (versionCode 68), 263,658 bytes, sha256
    `d803a95b2a386f64705fee36aa0ab4dc3679d279808c38358368535c4b198771`,
    badging 68 / 3.46. Phone was on code 67 (user had updated). Backups
    `BTMMAdrWidget-v3.45-code67.bak` in `~/btmmhack-adr-widget/` and
    `~/storage/downloads/`; new APK copied to both (hash match); `termux-open`
    installer opened 10:30 UTC (rc 0). Installed app still versionCode 67
    until the user taps Update.
  - Not seen yet: the install, the mini cards at 2x2 on the home screen, the
    trash bin during a real drag, a drop on the bin.
- **Status:** built, server unchanged, APK on the phone (waiting for the
  user to tap Update).

### 21. Private tabs folder instead of new Chrome tabs
- **Request (2026-12-26 10:55 UTC):** every widget tap opens the page in a
  new Chrome tab. The user wants those tabs in Incognito, in their own tab
  folder in Chrome, collected in one place, with bulk delete, and the same
  folder created again when deleted.
- **Chrome limit (checked):** Chrome for Android ignores
  `EXTRA_OPEN_NEW_INCOGNITO_TAB` from other apps and treats tab group intents
  as internal (Chromium `IntentHandler`; issue 511826446). An app cannot open
  Incognito tabs or create Chrome tab groups. No Chrome change was made.
- **Built + deployed 11:02 UTC (app v3.47, code 69; server unchanged):**
  - New private browser screen `PrivateTabsActivity` (singleTask, excluded
    from recents): top bar `Tabs · N` / title / `Clear all`; folder view lists
    every tab (title, path, `· open` marker, `✕` close one, tap row = open,
    empty card that says the next page starts a new folder); page view is a
    WebView (JS + DOM storage on, cookies refused, file/content/geolocation
    off, http/https only, JS confirm dialogs kept, page titles read).
    Private data (cookies, cache, history, WebStorage, form data, auth, SSL)
    cleared on Clear all, when the last tab closes and on destroy. Folder
    list saved in prefs `ptabs_json`; empty folder removes the key, so the
    next tap creates the folder again. Logs `ptabs open/nav/close/clear`.
  - Pure model `PrivateTabs` (accept, path, pathLabel, defaultTitle,
    cleanTitle, addOrFocus one tab per URL, retarget + merge, remove, clear,
    setTitle, JSON, MAX_TABS 50) + `test/PrivateTabsJvmTest.java` (114 checks).
  - All page entries go there: `OpenActivity` (widgets, overlay cards, alert
    notifications; pending intent no longer clears the task so the running
    folder screen is reused), `AiDeskService.openUrl` (AI Desk pages, ASK,
    CHART) and `MainActivity` (`Open 3x ADR dashboard`, new `Open private tabs
    (folder)` button); fallback to the browser stays. Manifest entry added;
    help text paragraph `PRIVATE TABS FOLDER (v3.47)` added.
  - `build.sh` 69 / 3.47; `Api.USER_AGENT` 3.47. Tests: 8 JVM tests pass
    (new PrivateTabsJvmTest 114 checks); `widget-layout-test` 21 layouts 0
    bad, 7 widget infos 0 bad.
  - APK 271,850 bytes, sha256
    `f8620b67d5367ae3ed6f3045ff8e75e86ce0bff6b35576ca9f266662a2b3bf86`,
    badging 69 / 3.47. Phone was on code 68 (installed). Backups
    `BTMMAdrWidget-v3.46-code68.bak` in `~/btmmhack-adr-widget/` and
    `~/storage/downloads/`; new APK copied to both (hash match); `termux-open`
    installer opened 11:02 UTC (rc 0). Installed app still versionCode 68
    until the user taps Update.
  - Not seen yet: the install, the private tabs screen, the folder list, a
    Clear all with the folder starting again, the WebView pages.
- **Status:** built, server unchanged, APK on the phone (waiting for the
  user to tap Update).

### 22. Overlay DASHBOARDS panel: Option B grouped tiles (built, v3.48)
- **Request (2026-12-26 ~12:45 UTC):** "and then the layout needs to be
  well better organized please demonstrate some examples on what you can
  do" + a phone screenshot of the overlay DASHBOARDS panel (v3.47: BACK +
  DASHBOARDS + "7 pages + app", 8 rows of 46 dp with a dot + name + path +
  chevron, live strip; about 250 x 499 dp card, 56% of the screen).
- **Examples drawn 12:53 UTC (drawing only; no app, server, phone or data
  change):** `btmm_desk/tools/mock_overlay_layout_options.py` ->
  `shots/preview_overlay_dashboard_layouts.png` (1,090 x 2,494, 307,106 B,
  sha256
  `40a88fdc533a9e891d85e02f3c63ffcf44a2816bd2c86cf6137d960d36c7d269`).
  4 cells (NOW + 3 options) on 300 dp wide screen crops, plus "what
  changes" and "open points":
  - **NOW (v3.47):** one tall list, 8 rows of 46 dp, colored dot + name +
    path + chevron; card 250 x 499 dp (56%).
  - **Option A — 2-column tile grid:** 2 cols x 4 tile rows (114 x 54 dp),
    colored badge with a 2-letter code (HL, PF, PA, TP, NR, AR, BR; a
    4-square icon for Overlay widgets) + name at 10 sp; no paths; same
    order; card 250 x 339 dp (38%).
  - **Option B — grouped tiles:** same tiles with section labels TRADING
    (4: High Low Alerts, Peak Formations, Pattern Agent, Trade Plan),
    BRIEFING (2: News Releases, Asia Report), RECORDS & TOOLS (2: Box
    Record, Overlay widgets); card 250 x 393 dp (44%).
  - **Option C — LAST OPENED + 3-column grid:** wide LAST OPENED row (last
    web page, one tap; hidden until a page is opened once; pref
    `desk_last_page`) + 8 tiles in 3 columns (74 x 58 dp, 8.8 sp names);
    card 250 x 353 dp (40%).
  - Shared: same 8 destinations (7 web pages -> private tabs folder,
    Overlay widgets -> app screen), 250 dp card width, dark navy style,
    live strip, disclaimer; plain Android layouts, no new library, no
    server change.
- **Your pick (~14:40 UTC):** Option B, the grouped tiles with TRADING /
  BRIEFING / RECORDS & TOOLS labels.
- **Built + deployed 14:47 UTC (app v3.48, code 70; server unchanged):**
  - `AiDesk.java`: `DASH_IDS` (7 pages + `overlay`), `DASH_CODES` (HL, PF,
    PA, TP, NR, AR, BR, "" = 4-square app icon), `DASH_GROUP_NAMES`,
    `DASH_GROUPS` ({0,1,2,3}, {4,5}, {6,7}) + helpers `dashTileCount`,
    `dashGroupCount`, `dashId`, `dashName`, `dashCode`, `dashCol`,
    `dashTileIsApp`, `dashGroupName`, `dashGroupTiles` (out of range ->
    null / -1).
  - `AiDeskOverlay.buildDashPanel` (Option B): dark 250 dp card, BACK +
    DASHBOARDS + `8 tools`; 3 groups with 8.2 sp labels (`#748AAA`, letter
    spacing 0.06); 2 columns of 54 dp tiles (10 dp radius, 6 dp gaps, 4 dp
    under a label, 8 dp between groups); tile = 24 dp colored badge (7 dp
    radius, white 8.2 sp 2-letter code; Overlay widgets = white 13 dp
    4-square icon on teal) + name 10 sp bold, one line, ellipsized; no
    paths, no dots, no chevrons; live strip + disclaimer unchanged. Tap a
    tile -> `svc.onPage(id)` as before. Height about 250 x 393 dp (was 499
    dp).
  - `MainActivity` help text paragraph `DASHBOARDS PANEL (v3.48)`;
    `build.sh` 70 / 3.48; `Api.USER_AGENT` 3.48; `AiDeskJvmTest` +35
    checks (tile order, codes, groups, labels, names / colours, app tile,
    destinations, out-of-range).
  - Tests: build OK, badging 70 / 3.48; all 8 JVM tests pass (PrivateTabs
    114 checks, KillSwitch 109 checks); `widget-layout-test` 21 layouts 0
    bad, 7 widget infos 0 bad.
  - APK 275,946 bytes, sha256
    `260b52824b4532e7f7db0624f55624fbb76e69f34fb0bb8a3953d5e5e3a06fe3`.
    Phone was on code 69 (v3.47 installed). Backups
    `BTMMAdrWidget-v3.47-code69.bak` in `~/btmmhack-adr-widget/` and
    `~/storage/downloads/`; new APK copied to both (hash match);
    `termux-open` installer opened 14:47 UTC (rc 0). Installed app still
    code 69 until the user taps Update.
  - Not seen yet: the install, the grouped tiles card on the phone. Spec:
    `docs/superpowers/specs/2026-12-26-overlay-dash-grouped-tiles-design.md`.
- **Status:** built, server unchanged, APK on the phone (waiting for the
  user to tap Update). Not financial advice.

### 23. AI Desk TRADE panel: manual market orders on the E8 SIM account (built, v3.53)
- **Request (2026-12-27):** screen overlay trade panel for market execution
  orders to place live trades; then compact floating style like the Trade
  Manager 4 Pro order window (solid bid / spread / ask boxes, red SELL /
  green BUY, floating pod, no outer card, no dim).
- **Picks:** inside the AI Desk menu (third row TRADE); market orders only in
  build 1 (no pending, no cancel / close); manual ticket; SIM account only;
  trading switch OFF by default; SL optional; max 5.00 lots; daily room >=
  2.00%; market open; fresh quote; confirm sheet; no auto-retry.
- **Spec:** `docs/superpowers/specs/2026-12-27-ai-desk-trade-panel-design.md`
  (rev 2, approved). Preview drawing: `shots/preview_trade_panel_overlay.png`.
- **Built + deployed 2026-12-27 (server + app v3.52, code 74):**
  - Server: new `alerts/trade_panel.mjs` (KV `trade_panel`; view, arm, order
    with one `e8_order_place` call max and `clientOrderId` duplicate checks,
    reconcile, error classes); `worker.mjs` loopback-only `GET/POST
    /api/trade-panel` + `e8Call` 4th `opts` argument (`timeoutMs`, `errKind`,
    `httpStatus`, `unknownOutcome`); `ai_desk.mjs` `which: "trade"` label
    `AI Desk menu · TRADE`. `alerts/trade-panel-test.mjs` 162 PASS; existing
    suites pass (`desk-test` 125, `trade-manager-test` 188,
    `trade-plan-test` 106, `kill-switch-test` 103, `phone-server-test` 92,
    `chart-test`, `test.mjs` 51, `widget-layout-test` 21 layouts 0 bad).
  - App: `TradePanel.java`, `TradePanelOverlay.java`, `AiDeskService.java`
    (`MODE_TRADE`, transparent root, compact ticket + order details pod +
    keypad, pair picker, arm confirm, confirm / sending / result sheets,
    10 s poll with late-reply guard, prefs `trade_pair` / `trade_lots`),
    `AiDeskOverlay.java` (third menu row TRADE), `Api.java` (`getTradePanel`,
    `postTradePanel`, UA 3.52), `build.sh` 74 / 3.52,
    `test/TradePanelJvmTest.java` 215 checks; all 11 JVM tests pass; APK
    308,792 B sha256
    `43b380b5e60751370545cc8bc506266724f28b195a64303467b27256f21044a1`.
  - Phone: backups `worker.mjs.bak-tradepanel`, `ai_desk.mjs.bak-tradepanel`;
    uploaded `trade_panel.mjs` + changed `worker.mjs`, `ai_desk.mjs`; server
    restarted 19:12 UTC. Live: non-loopback GET 403; loopback view shows
    SIM-MXVC10Y1F1FC ACTIVE room 4.00%, BTCUSD open with a live quote, other
    watch pairs closed, 0 attempts; arm ON 200 enabled true, arm OFF 200
    enabled false (no order); AI Desk tap `which:"trade"` label `AI Desk menu
    · TRADE`. APK copied to `~/btmmhack-adr-widget/` and
    `~/storage/downloads/` (sha256 match; old v3.51 backed up as
    `.bak-v351`); installer opened with `termux-open` 19:15 UTC.
- **Click-through fix (2026-12-27 19:40 UTC, app v3.53, code 75; server
  unchanged):** user reported that a tap on the chart outside the panel (to
  move candles from under the buttons) closed the panel and lost the order
  ticket. In `MODE_TRADE` the overlay window now wraps only the panel
  (`WRAP_CONTENT` + `FLAG_NOT_TOUCH_MODAL`, at the card x / y) instead of
  covering the full screen; `positionCard()` moves the window with the card;
  `onMenuOutsideTap()` never closes or cancels the trade panel. Touches
  outside the panel go to the chart or app below; the ticket and every
  sub-screen stay open. Close with the x chip. APK 308,792 B, sha256
  `481d689796e16bcfacc92e8e272b80406b4e963a032814ad737345d5215766ee`; all
  11 JVM tests pass; backups `.bak-v352` in both phone folders; new APK
  matches on both; installer opened 19:38 UTC. Not seen: the update tap and
  click-through on the phone screen.
- **User step:** tap Update, open AI Desk > TRADE, turn trading ON, test with
  small lots (0.01) when the market is open. Pan the chart outside the panel
  while the panel stays open. A real order may still return
  "Insufficient permissions" if the E8 key lacks `trade:execute` (shown as
  ORDER NOT PLACED).
- **Not seen:** the update tap, the TRADE row / ticket / order details pod /
  keypad / pair picker / confirm / result sheets on the phone screen, and a
  real SIM order fill. No order was placed by the assistant.
- **Status:** built, server live, APK v3.53 on the phone (waiting for the
  user to tap Update). Not financial advice.

### 24. TRADE panel Build 2 (2A) + Floating overlay Build 2 (3A) (built, v3.57)
- **Request (2026-12-28):** work on items 1, 2 and 3 at the same time from
  now on: 1) AI Desk Build 2 phone test, 2) TRADE panel Build 2,
  3) Floating overlay Build 2. Picks: TRADE panel = 2A (full scope),
  overlay = 3A (Mini size + edge swipe). AI Desk test: "Worked so far".
- **Specs:** `docs/superpowers/specs/2026-12-28-trade-panel-build2-design.md`,
  `docs/superpowers/specs/2026-12-28-overlay-build2-design.md`.
- **Built + deployed 2026-12-28 07:54 UTC (server v2.4, app v3.57, code 79):**
  - TRADE panel server (`trade_panel.mjs`): `order` with `orderType`
    market / limit / stop + `price` (limit BUY below ask, limit SELL above
    bid, stop BUY above ask, stop SELL below bid; SL / TP checked against
    the order price for limit / stop); new actions `cancel` (order_get
    pre-check -> one `e8_order_cancel` -> order_get verify), `close`
    (positions -> one `e8_position_close {accountId, symbol}` -> verify ->
    cancel the symbol's `sl-` / `tp-` orders once, best effort) and
    `close_all` (`e8_positions_close_all` -> verify -> cancel protective
    orders); gates: kill switch ON, trading ON, active SIM account,
    accountName match (no limits / room gate); one E8 write max, never
    retried; duplicate request id returns the saved action or reconciles
    once; `reconcile` resolves actions read-only; view adds `working`,
    `positions`, `actions`, `workingErr`, `positionsErr` (15 s cache); KV
    `actions[]` (max 20); shared busy lock. E8 has no modify tool (no
    SL / TP change) and the account is netting (no partial close).
  - TRADE panel app: ticket type chips MARKET | LIMIT | STOP + PRICE chip;
    ORDERS pod with CANCEL per row (entries, SL, TP); POSITIONS pod with
    P/L, CLOSE per row and CLOSE ALL; action confirm (KEEP + red button),
    sending, result (DONE, CHECK ORDER on unknown) sheets; order confirm /
    result updated for limit / stop; 10 s poll only on ticket / pair /
    ORDERS / POSITIONS; new pref `trade_type`; 400 / 409 / 502 errors now
    show from `r.err`.
  - Overlay app: 4th card size Mini (150 x 160 dp, mini card layouts;
    `normalizeScale` 0..3, bad -> 2; `nextScale` Mini -> 1x -> 2x -> 3x;
    width floor 120 dp); swipe a tab toward the screen center (mostly
    sideways, 24 dp+) to open its card; vertical drag, dock, trash and tap
    unchanged; Edit > Edge switches the edge; `Diag` `ov.swipe`.
  - Checks: `trade-panel-test` 314 PASS; all 17 server suites pass; all
    13 JVM tests pass (`TradePanelJvmTest` 360, `WidgetOverlayJvmTest`
    PASS); `widget-layout-test` OK. Build 79 / 3.57, UA 3.57, APK
    357,944 B sha256
    `28d026a04097e847ad049c1e1fd88948b3de9d7bba37b644d435368b1a54d3f1`.
  - Phone 07:53 UTC: backups `.bak-trade2` (`trade_panel.mjs`,
    `phone_server.mjs`), uploaded both (sha256 match), `sv restart
    btmmhack-server` pid 22775, `/health` v2.4; live loopback view:
    enabled, 17 working SL / TP orders, 1 position (BTCUSD SELL 0.20,
    +454.53), 0 actions, no errors; APK backups `.bak-v356`, new APK in
    both phone paths (sha256 match), `termux-open` rc 0.
- **User step:** tap Update, open AI Desk > TRADE: try LIMIT / STOP with a
  small lot, open ORDERS and POSITIONS, test CANCEL on a small order and
  the close sheets on the phone screen; in Overlay widgets > Edit set
  Size = Mini and swipe a tab toward the middle of the screen. No order,
  cancel or close was placed by the assistant.
- **Not seen:** Update tap, new trade screens, Mini cards, swipe, real
  SIM limit / stop order, cancel, close, close all. Not financial advice.

## New: asked for on 2026-12-28

### 25. NSDQ demo bot: 24/7, no 100 filter
- **Stopped 2026-12-28 ~18:35 UTC:** user: "so didn't Liz just scrap this
  but if it's unprofitable ...". Service `btmmhack-nsdqbot` stopped (`sv
  down`; flat, 0 trades today). Replaced by item 26 (Asia range TYP bot).
- **Request (2026-12-28 ~16:20 UTC):** "make changes to the bot take away
  the timing window that's supposed to trade at 9:00 a.m. and take away
  the 100 level as well so I can trade 24/7 with less restrictions".
- **State on request:** the old NSDQ demo bot was cancelled 2026-12-23 and
  deleted (no bot, no service). Four rule versions were tested and shown:
  old rule (near-100 + NY session) +458.6 pts (n=95, PF 1.49); near-100
  24/7 +613.1 pts (n=294, PF 1.18); no filter NY session -2,707.4 pts
  (n=441); **no filter 24/7 -4,532.3 pts (n=1,352, PF 0.79)**. User pick:
  "24/7, no 100 filter (as asked)".
- **Built (2026-12-28 ~17:07 UTC):** `btmm_desk/scripts/nsdq_demo_bot.py`
  rebuilt from scratch, one strategy `247utc`: 90-minute boxes aligned to
  00:00 UTC, prior clean box High/Low, first closed 5m close above High =
  BUY / below Low = SELL in the next box (slots 0..16, missing slot stops
  the scan), SL 80 / TP 20 attached, box-close time exit via
  `e8_position_close`, cost 2 pts. No session window, no round-100 filter.
  Same guards as the old bot (0.10% risk, caps 0.25% / $500 / 1.00 lot, 12
  trades per UTC day, room, daily loss, market open, NSDQ flat, trip wire
  3 losses, orphan scan, one instance lock, save before place, one E8
  write, no blind retry, `--arm`). E8 SIM demo `SIM-MXVC10Y1F1FC` only.
- **Backtest warning:** the live rule lost over 6 months: 1,372 trades,
  70.2% wins, -3.65 pts/trade, -5,006.7 pts, PF 0.77, TP/SL/box
  933/198/241, train -3.81 / test -3.44, all 7 months negative (tested
  rule: 1,352 trades, -4,532.3 pts, PF 0.79). E8 SIM demo forward test
  only, at the user's direction.
- **Checks:** workspace and phone `--selftest` PASS (84 checks: both
  replays matched exactly, fake-E8 order flow, guards, trip wire, dry
  run); phone `--check` CHECK OK (ACTIVE, balance $199,408.41, daily room
  4.00 pp, total room 5.56 pp, 0 NSDQ positions, 0 working orders, market
  open); phone `--canary --arm` CANARY OK: BUY 0.01 NSDQ filled 27816.24
  (order 62d9ebdb), closed flat, P&L -$0.0485, 0 protectives left;
  service `btmmhack-nsdqbot` started 17:07:49 UTC (`BOT START
  strategy=247utc mode=ARMED DEMO account=SIM-MXVC10Y1F1FC`). Loop fix
  17:14:56 UTC: the first build slept to the next 5m boundary instead of
  processing the just-closed bar; fixed, re-uploaded (sha256 `12758d25…761c`),
  restarted (pid 25151); live state `lastBarT` 17:15:00 at 17:20:03 UTC,
  `lastScanBox` 333051, flat, not disabled, no signal yet. Spec:
  `docs/superpowers/specs/2026-12-28-nsdq-bot-247-design.md`; details in
  `btmm_desk/README.md`. Phone: script + 6m data in `~/btmmhack-bot`,
  key read from `~/btmmhack-server/env`.
- **Not seen:** a live 247utc signal and trade on the phone yet. No app
  or phone server change. Not financial advice.

### 26. Asia range TYP demo bot (step-2 Asia report: TYP1 / TYP2 / TYP3)
- **Request (2026-12-28 ~18:30 UTC):** "so didn't Liz just scrap this but
  if it's unprofitable and let's focus on building a bot on the Asia's
  report section that we have on step two because that's literally what
  I'm trying to focus on is capturing a type 1 type 2 type 3 setup".
- **Stopped first:** the NSDQ `247utc` demo bot service `btmmhack-nsdqbot`
  on the phone (`sv down`; flat, 0 trades today, no order open; files,
  log and state stay on the phone for history).
- **Built (2026-12-28 ~18:42 UTC):** `btmm_desk/scripts/asia_typ_demo_bot.py`,
  strategy `asiatyp`. Watchlist = the live watchlist (phone KV
  `state.selected`): DOW, NSDQ, SP, BTCUSD, XAUUSD. SHORT only, UTC
  weekdays only, one trade per symbol per UTC day, first signal wins.
  Asia box = closed 5m bars 00:00-07:00 UTC (>= 68 of 84 bars), same box
  as the step-2 Asia report. Watch window = closed 5m bars 07:00-20:00
  UTC. TYP1 = single sweep of H, then close <= H (> L) within 8 bars;
  TYP2 = >= 2 touches of H within 12 bars, then close <= H (> L); SL =
  sweep / cluster high + 10 % of range, TP = L. TYP3 = high zone -> low
  zone -> bounce at mid -> close < L; SL = bounce high + 10 %, TP = L -
  50 %. Entry at the signal bar close, SL / TP attached, time exit 48
  bars or 20:00 UTC via `e8_position_close`. Study:
  `btmm_desk/scripts/asia_typ_study.py` -> `out/asia_typ_report.md`,
  `out/asia_typ_summary.json`, `data/asia_5m_6m.json`.
- **Backtest warning:** 6 months (2026-06-22..2026-12-22, E8 1m walk,
  spread cost): 401 trades, 34.9 % wins, +0.062 R/trade, +24.7 R, PF 1.10,
  TP/SL/time 61/241/99, max losing run 17; train 223 trades -0.032 R
  PF 0.95; test 178 trades +0.179 R PF 1.31; TYP1 +0.091 (n=235), TYP2
  +0.034 (n=153), **TYP3 -0.134 (n=13)**; DOW +0.034, NSDQ +0.195, SP
  -0.079, BTCUSD +0.188, XAUUSD +0.008; 4 of 7 months positive; cost x2
  +0.025 R, x3 -0.008 R; 5m replay +0.047 R PF 1.08; full data 484 trades
  +0.104 R PF 1.17. **Thin edge; TYP3 lost money; SIM demo forward test
  only.**
- **Guards:** 0.10 % risk per trade, caps 0.25 % / $500 / 1.00 lot, max 5
  trades per UTC day (one per symbol), daily room >= 2.0 pp, total room
  >= 3.0 pp, daily loss <= -1.0 %, ACTIVE, not breached, market open, no
  position and no working order on the symbol, trip wire 3 losses ->
  `--reset-trip`, lock, save before place, one E8 write, no retry,
  `--arm` required. E8 SIM demo `SIM-MXVC10Y1F1FC` hard-coded only. The
  manual BTCUSD positions are never touched (BTCUSD entries are skipped
  while they are open); a time exit closes only when the symbol has one
  position and it is the bot's short.
- **Checks:** workspace and phone `--selftest` PASS (85 checks: 5m replay
  exact, TYP1/TYP2/TYP3 fixtures, sizing, fake-E8 entry / timeout /
  rejected / TP / SL / trip wire / time exit / extra-position safety /
  manual-position safety / gates / dry run / handle_bar / reconcile);
  phone `--check` 18:42:24 UTC CHECK OK (ACTIVE, $199,408.36, daily room
  4.00 pp, total room 5.62 pp, 2 manual BTCUSD positions only, all 5
  markets open); phone `--canary --arm` 18:43:41 UTC CANARY OK (BUY 0.01
  DOW, order 0164b18f FILLED 50532.13, closed flat, -$0.0925, 0
  protectives left); service `btmmhack-asiabot` started 18:42:53 UTC
  (pid 27172); state 18:45:05 UTC `lastBarT` 18:40:00, done DOW (16:50
  TYP1 was before the start), armed, flat, not disabled. Spec:
  `docs/superpowers/specs/2026-12-28-asia-typ-bot-design.md`.
- **Not seen:** a live asiatyp signal and order fill on the phone yet. No
  app or phone server change, no widget / status publisher / FLATTEN.
  Not financial advice.

## Open from the missing list (check of 2026-12-25 11:42 UTC; open: 3, 4)

### 3. Trained model from your own scans and screenshots
- Built: scan log, grading, record blend, pattern library from 219 posts,
  weekly coach review.
- Not built: the trained model. The design turns it on at 300+ graded
  scans. Now about 8 directional scans (3 finished, 5 open).
- **Blocked** until the scan log has 300+ graded scans.

### 4. AI Desk widget
- A live AI that thinks and talks, watches your taps, and has a
  Gemini-like widget. Asked at 06:16 UTC on Dec 25.
- Plan given: first 3 drawn widget options, then a spec, then build.
- **Go given 19:24 UTC. Mockups made 19:36 UTC** (drawing only, nothing
  built): `btmm_desk/tools/mock_ai_desk_widget.py`.
  - `shots/preview_ai_desk_widget_options.png`: 3 layouts of a 4x3 card
    (250x140 dp): A ASK bar + 6 tiles (SCREEN, CHART, CAMERA, GALLERY,
    FILE, LIVE), Gemini grid style; B sparkle pill + big tiles, Gemini
    bar style; C dark live desk talk card. Draft rules and open points
    are on the sheet.
  - `shots/preview_ai_desk_widget_states.png`: Option A in 3 live states
    (idle / thinking / talking).
- **Pick 19:51 UTC: Option B**, and the AI Desk should be an **overlay
  screen button**, not a widget: tap it = sub-menus of the dashboard
  options. New mockup 20:01 UTC (drawing only):
  `shots/preview_ai_desk_overlay_options.png` (generator
  `btmm_desk/tools/mock_ai_desk_overlay.py`): the Option B gradient
  sparkle pill floating over any app + 3 menu layouts:
  - 1: tab panel (AI DESK | DASHBOARDS in one floating card),
  - 2: category menu (AI DESK, DASHBOARDS) then the list,
  - 3: bottom sheet (AI Desk part + DASHBOARDS rows).
  Dashboards list = the 7 pages: High Low Alerts, Peak Formations,
  Pattern Agent, Trade Plan, News Releases, Asia Report, Box Record.
- **Pick 20:30 UTC: menu option 2** (category menu, then the list: AI
  DESK and DASHBOARDS rows next to the button; each opens its own panel).
  Spec: `docs/superpowers/specs/2026-12-25-ai-desk-overlay-design.md`.
- **Go 20:55 UTC ("go"). Build 1 built and live 21:04 UTC:**
  - Server (live, restarted 21:03 UTC, pid 7848): new
    `alerts/ai_desk.mjs`, `alerts/desk_page.mjs`, `alerts/desk-test.mjs`
    (125 PASS); routes `GET /desk`, `GET /api/desk/state`,
    `POST /api/desk/tap`, `POST /api/desk/ask`; ticker step
    `maybeDeskTick`. On the phone the desk seeded its first look
    21:03:42 UTC: 30 alerts, 3 signals, asia 2026-12-25. Tap log
    `ai_desk_taps` (last 2,000), feed `ai_desk` (last 30). One tick line
    on big changes (one per 10 min, max 60 desk calls a day, shared
    400/day Gemini cap, Auto -> local backup).
  - App v3.34 (versionCode 56, 212,619 B, sha256 `22732f4f46b17e1e…`)
    built; `AiDeskJvmTest` and the other JVM tests pass; both phone copies
    match the local APK; installer opened on the phone 21:04 UTC.
  - App v3.35 (versionCode 57, 212,619 B, sha256 `c09fa7ca1c8a21af…`),
    live on the phone 21:30 UTC. User tried v3.34 on the phone (19 taps,
    CHART read by Gemini 16:22 ET) and asked: drag the button to the side
    like an edge panel handle. Now: press and drag at once (no long-press
    wait), dock flush on the nearest edge, square corners at the edge and
    round inner corners, drag along the edge or across to the other side,
    gesture exclusion rect so the back gesture does not take the handle.
    Installer opened 21:30 UTC — tap Update, then drag the button.
  - **You need to do on the phone:** tap Update in the installer, open
    BTMM 3x ADR, tap "Show AI Desk button", allow "Display over other
    apps". Then the pill shows over other apps.
  - Not seen on the phone yet: the overlay button, the menu, the panels,
    the page opens and the live strip (no screenshots from Termux).
- **Build 2 (next, not built):** SCREEN (screenshot), CAMERA / GALLERY /
  FILE, VOICE, LIVE.

### 6. Master Pattern everywhere you asked (built: app v3.49 + server)
- Works on the Pair Chart full cards (Candles only: H1, M15, H8, M1).
- Not drawn on mini cards, or Renko / Range / P&F (skipped). The High/Low
  Break widget was removed in v3.45. The Pattern Agent card is the table
  card since v3.24 (no chart anymore).
- No Master Pattern alerts or arrows.
- **Pick 16:39 UTC:** item 3 of the "what's next" list: Master Pattern on
  the mini Pair Chart cards and the Pattern Agent card, plus Master
  Pattern alerts.
- **Design 16:39 UTC (drawing only, not built):**
  `btmm_desk/tools/mock_master_everywhere.py` (sha256
  `9c95533cd749b544e408d2cc923589ba77fba440d36a704271623720be9ab954`) ->
  `shots/preview_master_pattern_everywhere_options.png` (1,352 x 2,259,
  293,437 B, sha256
  `627391d1082a74c5326bbd66cd8d0630122fecd39963ebe011ce436231d070be`;
  PIL drawing, not a phone screenshot):
  - Mini card, 3 looks (160 x 166 dp and 1x1): **M1** grey box + orange
    sensitive line to the right edge + orange dot at the right edge
    (suggested); **M2** M1 + small grey leg dots; **M3** grey box + orange
    right-edge dot only. MP follows that widget's MP chip; same look B
    colours; no text, no price tag.
  - Pattern Agent card, 3 looks: **P1** new `MP` cell after RECORD with
    the newest confirmed sensitive level in orange (suggested); **P2**
    thin MP strip between the data row and NOTE; **P3** orange `MP
    1.27025` pill in the header strip next to LIVE. Value from the same
    MP rules on the card's pair + time frame (last 72 closed candles).
  - Alerts (new `alerts/master_pattern.mjs`, alert type `mp`, phone
    alert): watch-list pairs on H1 + M15 + H8, closed candles only; 1)
    box confirmed once per box, 2) back at the sensitive level once per
    box after confirmation; muted when alerts are OFF / kill switch OFF;
    test route `POST /api/test-alert {"tool":"mp"}`; no arrows, no M1
    alerts.
- **Your picks (~18:15 UTC):** **M3** (grey box + orange right-edge dot
  only); **P1** (new MP cell after RECORD); MP alerts **both** kinds
  (confirmed + level); mini-card MP = **one global switch** for all Pair
  Chart cards (`chart_mp_on`).
- **Built + deployed 18:55–18:56 UTC (app v3.49 code 71; server code v2.2):**
  - App: `MasterPattern.mpLevel`, `PatternData.tfSec` / `closed72`,
    `ChartDraw.renderMini(..., boxes, mp)` + `drawMasterPatternMini`
    (M3 look on mini H1 / M15 / H8 / M1 cards), one global `chart_mp_on`
    switch toggled by the MP chip on any full Pair Chart card (old
    `chart_mp_<id>` keys ignored; full cards keep look B); Pattern Agent
    card new `MP` column after RECORD (`p_h_mp`, `p_mp`, weights 1.16 /
    0.60 / 1.22 / 0.72 / 0.76 / 1.10; orange `#FFB256` on `pattern_cell_mp`
    `#4A361E`, grey `—` when none) with the newest confirmed sensitive
    level on the card pair + TF (last 72 closed candles); help texts;
    `build.sh` 71 / 3.49; `Api.USER_AGENT` 3.49; new
    `test/MasterPatternJvmTest.java`.
  - Tests: `./build.sh` OK (badging 71 / 3.49); all 9 JVM tests pass;
    `node alerts/widget-layout-test.mjs` exit 0 (21 layouts, 7 infos,
    0 bad).
  - APK: 280,120 B, sha256
    `1f5218c58393945d0ece53430086c6c382459c4a10068b065d455ab34e3121b5`,
    badging 71 / 3.49. Phone was on code 70. Backups
    `BTMMAdrWidget-v3.48-code70.bak` in `~/btmmhack-adr-widget/` and
    `~/storage/downloads/`; new APK copied to both (hash match);
    `termux-open` installer opened 18:56 UTC (rc 0). Installed app still
    code 70 until the user taps Update.
  - Server: new `alerts/reversal_alerts.mjs` (other item) + new
    `alerts/master_pattern.mjs` (JS port of `detect`; box confirmed once
    per box + back at the sensitive level once per box after confirm;
    watch-list pairs on H1 + M15 + H8, closed candles only; state
    `st.mpAlerts`, `seen` kept to 400; 30-min max age; first look marks
    old boxes seen silently); `worker.mjs` block 6c3 after the pair alerts
    (muted by alerts OFF / kill switch OFF only); `phone_server.mjs`
    test-alert tool `mp`; `termux-client.mjs` + `/` page accept `mp`.
    New `alerts/master-pattern-test.mjs` 51 PASS; `phone-server-test.mjs`
    90 PASS. Phone 18:55 UTC: 6 files uploaded sha256 match, services
    restarted, `/health` ok (v2.2), state has `mpAlerts`; test alert `mp`
    -> `test-TEST-H1-C-1798311334`, `test-TEST-H1-L-1798311334`, alert
    client log shows both pushed (`Master Pattern · TEST H1`).
  - Not seen yet: the install, the M3 mini-card drawing, the Pattern Agent
    MP cell layout (check the price at the smallest card size), the global
    MP chip, the test notifications in the shade. Spec:
    `docs/superpowers/specs/2026-12-26-master-pattern-everywhere-design.md`.
- **Follow-up 19:19 UTC (app v3.50, code 72; server unchanged):** user:
  "the mini chart cards must show candles and it must be optimized". The
  four mini renderers (H1, M15, H8, M1) now draw candlesticks (wick + body,
  blue up / red down) instead of the close-price line. Optimized: only the
  newest candle slots that fit (2.6 dp per slot, 12 to 48 candles: 1x1 ->
  25, 2x2 -> 48), price range from the visible candles only, gold band and
  Master Pattern box clipped to the visible window, two reused paints and
  float rects (no Path, no RectF per candle, 1 px minimum body and wick).
  New `ChartDraw.miniCandleSlots` / `miniFirstSlot`, new
  `test/MiniCandlesJvmTest.java`; help text `MINI CHART CANDLES (v3.50)`;
  `build.sh` 72 / 3.50; `Api.USER_AGENT` 3.50. Tests: build OK (badging 72
  / 3.50); all 10 JVM tests pass; widget-layout 21 files 0 bad. APK
  280,120 B, sha256
  `47345e5313d5108eac4239e6d5bff9dcdf7005fc8f8852709a5ca4a9eba6aaa1`.
  Phone 19:19 UTC: was code 71 (user installed v3.49); backups
  `BTMMAdrWidget-v3.49-code71.bak` in `~/btmmhack-adr-widget/` and
  `~/storage/downloads/`; new APK copied to both (hash match); `termux-open`
  installer opened 19:19 UTC (rc 0). Installed app still code 71 until the
  user taps Update. Not seen yet: the install, the mini candles on the
  phone (H1 / M15 / H8 / M1).
- **Follow-up 19:40 UTC (app v3.51, code 73; server master_pattern.mjs 6
  boxes):** user: a chip where each tap shows one more Master Pattern box,
  up to 6, and the 7th tap resets to 1 = the first (oldest) box ("in the
  order of the oldest Master pattern building up to the most recent"). New
  chip `MP n` right of MP on every Pair Chart full card (blue with MP on,
  grey with MP off): each tap cycles 1 -> 2 -> ... -> 6 -> 1. MP 1 = the
  oldest box only, MP 2 = the two oldest boxes, ... MP 6 = up to six boxes
  oldest to newest; fewer boxes than n -> all boxes. ONE global pref
  `chart_mp_count` (default 1) for all Pair Chart cards (full + mini). Full
  cards draw `MasterPattern.firstBoxes(detect(...), n)`; mini cards draw the
  first n boxes that touch the visible window. `MasterPattern.MAX_BOXES` 6
  (was 5) in Java and `alerts/master_pattern.mjs` (`MP_MAX_BOXES` 6); new
  helpers `firstBoxes` / `nextBoxCount` / `boxCount`; `ChartDraw` `mpBoxes`
  argument on the full + mini renderers; `w_mpn` in `widget_chart.xml`;
  help paragraph `MASTER PATTERN BOX COUNT CHIP (v3.51)`, `ChartData.RULES`,
  `strings.xml`; `build.sh` 73 / 3.51; `Api.USER_AGENT` 3.51. Tests: build
  OK (badging 73 / 3.51); all 10 JVM tests pass (`MasterPatternJvmTest`
  `sixBoxes()`: 6 kept, `firstBoxes` oldest first 1..6, `nextBoxCount` 6 ->
  1); `master-pattern-test` all checks passed; widget-layout 21 files 0
  bad. APK 280,120 B, sha256
  `b27324c595de653c0f1152f5e6b27cee89d7ad43e366daabce1603a3347e48a5`.
  Server 19:38 UTC: `master_pattern.mjs` uploaded (sha256 `e202593d…7503c4b`,
  backup `master_pattern.mjs.bak-v351`), restarted (pid 5758), `/health` ok,
  tick ok (alerts 57). Phone 19:39 UTC: was code 72 (user installed v3.50);
  backups `BTMMAdrWidget-v3.50-code72.bak` in `~/btmmhack-adr-widget/` and
  `~/storage/downloads/`; new APK copied to both (hash match); `termux-open`
  installer opened (rc 0). Installed app still code 72 until the user taps
  Update. Not seen yet: the install, the `MP n` chip, the oldest-first box
  selection. Update prompt sent again 2026-12-27 04:17 UTC
  (`termux-open ~/storage/downloads/BTMMAdrWidget.apk`, rc 0; both APK
  copies still match sha256 `b27324c5…347e48a5`, 280,120 B). Update prompt
  sent again 2026-12-27 05:30 UTC (`termux-open
  ~/storage/downloads/BTMMAdrWidget.apk`, rc 0; both APK copies still
  match sha256 `b27324c5…347e48a5`, 280,120 B).
- **Status:** built, server live on the phone, app APK v3.51 on the phone
  (waiting for the user to tap Update). Not financial advice.

### 12. Web pages inside one Android app (built: Pages screen, v3.54)
- **Request (missing list 2026-12-25 11:42 UTC):** the web pages inside
  one Android app. Open point: a Pages screen in the current app, or a
  small separate app.
- **Pick 2026-12-27 ~19:50 UTC:** user said "let's do item 12". My call: a
  Pages screen in the current app (no second app to install or keep in
  sync).
- **Built + APK on the phone 2026-12-27 20:00 UTC (app v3.54, code 76;
  server unchanged):**
  - New native `PagesActivity` (launcher button `Open Pages` in
    MainActivity): top bar Back + `Tabs · N` (opens the private tabs
    folder); intro card; **Trade setup · 6 steps** (1 News Releases, 2 Asia
    Report, 3 High Low Alerts, 4 Peak Formations, 5 Pattern Agent, 6 Trade
    Plan) and **Extra tools** (Box Sweeps, AI Desk, Portfolio, Trade
    Manager). Each row: coloured badge, name, one short line, path,
    chevron. Tap opens the page in `PrivateTabsActivity` (the app's private
    tabs folder), not Chrome.
  - New `Pages.java` (data + helpers) and `PagesJvmTest` (183 checks);
    `PrivateTabs.defaultTitle` now names `/portfolio` and
    `/trade-manager`; `PrivateTabsActivity.tabCount`; manifest entry for
    `PagesActivity`; MainActivity help paragraph `PAGES SCREEN (v3.54)`;
    `build.sh` 76 / 3.54; `Api.USER_AGENT` 3.54.
  - Tests: build OK (badging 76 / 3.54, v2 + v3 signature); all 12 JVM
    tests pass (new `PagesJvmTest` 183 checks); `widget-layout-test` 21
    layouts 0 bad. APK 308,792 B, sha256
    `36529965e90918fc65a4d1dd877967830f4f6536e0588cea2516eb2d0f152996`.
  - Phone: backups `.bak-v353` in `~/btmmhack-adr-widget/` and
    `~/storage/downloads/`; new APK copied to both (sha256 match);
    `termux-open` installer sent (rc 0). Installed app is still the old
    version until the user taps Update.
  - Not seen: the Pages screen on the phone (button, rows, scroll,
    `Tabs · N`, opening a page in the private folder, Back).
- **Status:** built, server unchanged, APK v3.54 on the phone (waiting for
  the user to tap Update). Not financial advice.

## Waiting on you (not on the missing list)

- **OpenAI API backup:** you asked "can we just use openai" (you have
  credits). Needs your pick of role and model (suggested: backup after
  Gemini, model gpt-6-luna) and `OPENAI_API_KEY` in the phone env file
  and project secrets. Not built.
- **High Low widget colour pick (ARMED A, B or C)** is still open.

## Cancelled or skipped (your call, 2026-12-25 19:21 UTC)

- **5. Automatic reading of new YouTube screenshots into the pattern
  library:** cancelled. The library stays on the 219 saved posts; new
  screenshots are not read automatically.
- **7. Chart types left out of the design:** skipped. No more work on
  Tick, Point Original, TPO, Renko variants, gap-free Range bars, the
  P&F reversal setting, other alt time frames, or the separate
  chart-type app.
- **13. Multi-phone mesh to share AI scans:** skipped. Not built, no
  more work.

## Done

- 1: All 2 Page Dashboard widgets change page together (widget v3.32).
- 2: Double-tap rule for the range boxes on Pair Chart cards (widget
  v3.33).
- 8: Weekly coach review local fallback (live 2026-12-25 ~16:45 UTC).
- 9: `/pattern` AI mode switches (live 2026-12-25 ~17:30 UTC).
- 10: Phone alert when Gemini quota goes out (live 2026-12-25 ~17:30
  UTC).
- 11: Daily Gemini call soft cap, 400 calls per UTC day (live 2026-12-25
  18:56 UTC).
- Extra on request: trade journal tied to scans (live 2026-12-25 ~18:00
  UTC).
- Peak Formations page layout pick: Option B (scoreboard + day log) built
  and live 2026-12-27 03:50 UTC (from the 2026-12-26 21:38 UTC markups;
  see `alerts/README.md` 2026-12-27 03:52 UTC).
- 16: Trade Portfolio Dashboard Option B (calendar heatmap) live on
  `/portfolio` 2026-12-27 05:24 UTC (from the 04:33 UTC markups; user
  picked B 05:04 UTC; see `alerts/README.md` 2026-12-27 05:24 UTC).
- High Low Alerts: "Find a trade setup in 6 steps" link block removed
  2026-12-27 22:20 UTC (web only). No links to other pages; the app tabs
  / Pages screen and the web Menu select pages. From the 3 drawn options,
  none built. Live `/` 200, all 10 pages 200; see `alerts/README.md`
  2026-12-27 22:20 UTC.
- AI Desk Build 2 (all six inputs) + Settings screen: built and deployed
  2026-12-28 04:15 UTC (server v2.3, app v3.55 code 77). SCREEN, CAMERA,
  GALLERY, FILE, VOICE and LIVE are live; A choice is default in Settings
  (answer card vs `/desk`, default question + Change vs default only,
  phone speech + TTS vs Gemini Live, vibration On vs Off). Spec:
  `docs/superpowers/specs/2026-12-27-ai-desk-build2-design.md`; see
  `alerts/README.md` 2026-12-28 04:15 UTC. Not seen: Update tap, Settings,
  the six input flows and LIVE on the phone. Review fixes 2026-12-28
  04:40 UTC (app v3.56 code 78, server v2.3): Gemini Live setup shape,
  capture state restore, desk task affinity, LIVE TTS fallback, VOICE
  keeps CHANGE, worker-thread base64, auth-gated 10 MB body limit, temp
  cleanup, provider query/mode, cleanup. All tests pass; APK on phone
  (code 78). Not seen on the phone yet. Not financial advice.
- TRADE panel Build 2 (2A) + Floating overlay Build 2 (3A): built and
  deployed 2026-12-28 07:54 UTC (server v2.4, app v3.57 code 79). See
  item 24 above and `alerts/README.md` 2026-12-28 07:54 UTC. Not seen:
  the new trade screens, Mini cards and swipe on the phone screen; no
  order, cancel or close placed. Not financial advice.
- 25: NSDQ demo bot rebuilt for 24/7 with no 100 filter (strategy
  `247utc`, live on the E8 SIM demo account 2026-12-28 17:07 UTC). See
  item 25 above and `btmm_desk/README.md` (2026-12-28 ~17:10 UTC).
  Backtest warning: the rule lost money over 6 months (live rule -5,006.7
  pts, PF 0.77; tested rule -4,532.3 pts, PF 0.79). Not seen: a live
  247utc signal and trade. Not financial advice.
- 26: Asia range TYP demo bot live (strategy `asiatyp`, E8 SIM demo
  account). See item 26 above and `btmm_desk/README.md` (2026-12-28
  ~18:45 UTC). 6-month test: 401 trades, +0.062R, PF 1.10; TYP3 negative;
  thin edge. Not seen: a live asiatyp signal and trade. Not financial
  advice.
- 27: Market maker model ("type 1") video study + backtest on BTCUSD and
  NSDQ (2026-12-28, research only, no bot, no orders). See
  `btmm_desk/README.md` (2026-12-28 ~19:35 UTC) and
  `btmm_desk/out/mm_model/report.md`. No edge at desk costs; London cycle
  too rare (3-5 trades); one weak post-hoc slice (NSDQ shorts, FVG, 1R).
  Not financial advice.
- 28: MM Cycle Guide built (guide only, no bot, no orders; 2026-12-28
  ~23:00 UTC). Self-contained page `btmm_desk/out/mm_cycle_guide/index.html`
  + report `guide_report.md`: 5m candles, Asia box, PDF rails, line
  schematic overlay, replay, guide panel, next-session playbook, Template
  101. Selftest 26 pass; loaded in the cloud browser at 500 px width with
  no JS errors. Not seen: desktop-width rendering, visual review. See
  `btmm_desk/README.md` and item 28 notes there. Not financial advice.
  2026-12-29: pair chart widget MM chip added (app v3.58, code 80) to open
  the live guide in the private tabs folder; example photo regenerated
  without the blue Asia zone highlight. APK staged on the phone; install
  pending. See `alerts/README.md`. Not financial advice.
  2026-12-29 ~01:22 UTC: BACKTEST tab added to the MM Cycle Guide (GUIDE /
  BACKTEST switch, ENTER LONG / ENTER SHORT / EXIT & SAVE at the replay
  bar, RULE MISSED / RULE AGREED tag, mark list, JSON export) and marks
  saved on the phone server via `/api/mm-backtest` (KV `mm_backtest`, loop-
  back only) for Pattern Agent / future bots. MM chip now opens
  `http://127.0.0.1:8787/mm-guide` (app v3.59, code 81; APK staged, install
  pending). Tests 94 + browser round trip; phone server round trip checked;
  public guide page redeployed. See `alerts/README.md`. Not financial advice.
  2026-12-29 ~02:15 UTC: user ask "change it from the 5 minute chart to the
  15 minute chart solely". The whole MM Cycle Guide now uses 15-minute bars
  only: engine, Asia box (23 of 28 15m bars), raid/shift/RTO/targets,
  chart candles, guide text, report and Backtest tab (resampled from the
  same 40-day E8 1m cache; `BAR` 900 s). Off-by-one fixed (next day's
  00:00 bucket no longer counted; max 96 bars/day). Tests: guide selftest
  27 pass; `alerts/mm-backtest-test.mjs` 96 checks pass. Page
  `index.html` 360,321 B sha256 `25f5443b…24c648`;
  `alerts/mm_guide_page.mjs` 379,914 B sha256 `1e0ef514…56f4c7db`. Phone
  server restarted (pid 2920; `/mm-guide` 200, sha256 match, KV clean) and
  public site redeployed (production 200, sha256 match). Cloud browser
  checked 15m chart and a Backtest mark (short 08:15 -> 09:15, RULE AGREED,
  saved, reload, 2-tap delete). Not seen: the 15m page on the phone. No
  app, bot, order, position or Pattern Agent change. See
  `alerts/README.md` and `btmm_desk/README.md`. Not financial advice.
  2026-12-29 ~02:50 UTC: user sent the NEXT SESSION PLAYBOOK - SCHEMATIC
  PROJECTION panel and asked "can we use this as a widget". Built the
  **MM Playbook** home-screen widget (app v3.60 / code 82): one symbol per
  widget (BTCUSD or NSDQ picker), full card (header, next-session subtitle,
  dark schematic with bands, box, bear/bull paths, T1/T2, PDH/PDL, ADR
  rails, axes and right callout column), mini card under 3x3, tap opens
  `/mm-guide`; data from new phone endpoint `GET /api/mm-playbook` fed by
  `alerts/mm_playbook_data.mjs`. Phone server restarted (pid 20546) and API
  verified; APK 374,649 B sha256 `e609f18b…9108235f` staged in both phone
  folders with `.bak-v359` backups and installer requested. Tests: guide
  selftest 27, mm-backtest-test 104, widget-layout 23/8 0 bad, 14 JVM
  tests (MmPlaybookJvmTest 90 checks). Not seen: widget/picker on the
  phone (no emulator); schematic checked with a desktop mock only. No bot,
  order, position or Pattern Agent change. See `alerts/README.md`.
  2026-12-29 ~03:10 UTC: user asked to adjust the MM Playbook widget pair
  selection to "show all pairs like default". App v3.61 (code 83):
  `MmPlaybookConfigActivity` now lists the full E8 catalog like the Pair
  Chart picker (saved catalog or watchlist at once, then `/api/catalog`
  refresh; groups Forex, Indices, Commodities, Crypto; 71 rows; no 12-pair
  limit). `mm_cycle_guide.mjs` builds the playbook for every catalog pair:
  new 15m daily-summary cache `btmm_desk/data/mm_playbook_days.json` and
  catalog `btmm_desk/data/e8_catalog.json`, `--fetch-playbook` flag,
  decimals 0-6 in `MmPlaybook.java`, callout font 6.6u with shrink-to-fit.
  Payload 36,488 B, 70 of 71 pairs (ASX skipped: last valid Asia session
  23 Dec gives a stale next date; it shows the no-data card until a new
  valid Asia session). Phone server uploaded and restarted (pid 32117);
  loopback `/api/mm-playbook` 200 36,305 B 70 pairs, `/mm-guide` 200
  360,321 B sha matches, `/api/catalog` 71 items. APK 374,649 B sha256
  `3ee24d9e…9dfe1dc2` staged in both phone folders with `.bak-v360`
  backups and installer requested. Tests: guide selftest 27,
  mm-backtest-test 114, widget-layout 23/8 0 bad, 14 JVM tests
  (MmPlaybookJvmTest 112 checks with live payload). Not seen: picker and
  FX/crypto widget cards on the phone (no emulator). No bot, order,
  position or Pattern Agent change. See `alerts/README.md`.
  2026-12-29 ~03:25 UTC: user asked to reimagine the chips and start with the
  time frames, so the chip can go and the thumb slides up / down for a
  quicker time frame change. App v3.62 (code 84): removed the blue time
  frame chip from the Pair Chart full card; the blue header line now shows
  the frame and span (e.g. M15 · 48 hours, with ↕ on floating overlay
  cards). On floating overlay Pair Chart cards, slide up / down on the
  card body: slide up = next time frame, slide down = previous (one step
  per slide, haptic); drag the card by its top strip or sideways. Home
  screen widgets cannot get slide gestures, so their time frame line is a
  tap button. Added WidgetOverlay.tfSwipeStart / tfSwipeDir,
  ChartData.prevTf / stepTf, ChartWidgetProvider.stepTf, help text and
  strings updates. APK 378,745 B sha256 `3bfed149…fa8cf6ff` staged in both
  phone folders with `.bak-v361` backups and installer requested. Checks:
  build 84 / 3.62 OK, widget-layout 23/8 0 bad, 14 JVM tests pass
  (WidgetOverlayJvmTest +22 checks), mm-backtest-test 114 pass. Not seen:
  the new header line or the slide on the phone (no emulator). No server,
  bot, order, position or Pattern Agent change. Next: redesign the other
  chips if wanted. See `README.md`.
  2026-12-29 ~03:55 UTC: user asked to remove the Pattern Agent and replace it
  with the MM Cycle Guide so the data syncs to the phone server. App v3.63
  (code 85) + phone server v2.4: removed the Pattern Agent widget, floating
  card kind, `/pattern` page, step 5, AI Desk tile and bot/alerts ticker
  call. `/pattern` now 302 redirects to `/mm-guide`; step 5, AI Desk tile and
  overlay kind use MM Cycle Guide; old `pattern` overlay kinds and
  `pat_pair_*` pairs migrate to MM. MM Cycle Guide widget pairs sync to the
  phone server automatically (`POST /api/mm-widget-pairs`, KV
  `mm_widget_pairs`, no 12-pair cap). APK 344,867 B sha256 `7986df3d…`
  staged in both phone folders with `.bak-v362` backups; server files
  uploaded with `.bak-v363` backups and restarted; `/pattern` 302
  `/mm-guide`, `/mm-guide` 200, `/api/mm-widget-pairs` GET/POST 200, no
  pattern scan in the ticker. Checks: build 85 / 3.63 OK, 12 JVM tests pass,
  widget-layout 21 layouts / 7 info files 0 bad, desk / portfolio /
  trade-manager / mm-backtest / phone-server / kill-switch / pattern tests
  pass. Not seen: new widget card, picker sync or AI Desk tile on the phone.
  See `README.md`.
  2026-12-29 ~04:20 UTC: user asked for the chart scroller on the black box on
  the right side of the Pair Chart and + / - zoom buttons at the bottom
  (screenshot of the M15 card). App v3.64 (code 86): added the black scroller
  box with dashed grip on the right chart edge and the black + / - zoom pill
  in the bottom panel (Candles cards; Renko / Range / P&F keep the pips
  stepper). + / - zoom the price scale in five steps (auto fit, 1.4x..4x);
  panning at auto fit zooms in one step first. On floating overlay cards drag
  the scroller to pan the zoomed price window (tap steps up); on home-screen
  cards tap the upper / lower half of the black box to pan up / down. Zoom
  and pan reset on time frame or pair change; mini cards unchanged.
  `ChartView` holds the zoom / pan math; `ChartDraw` applies the price window;
  `ChartWidgetProvider` saves zoom / scroll per card and handles the new
  actions; `WidgetOverlayService` handles scroller drags. Help text and
  strings updated. APK 349,118 B sha256
  `eca286417a1ce3e71491912b992292ba2b5eed40de73388f5763def8db68a7d9`
  staged in both phone folders with `.bak-v363` backups and installer
  requested. Checks: build 86 / 3.64 OK, 14 JVM tests pass (new
  `ChartViewJvmTest`), widget-layout 21 layouts / 7 info files 0 bad. Not
  seen: the scroller, zoom pill or pan behavior on the phone (no emulator).
  No server, bot, order or position change. See `README.md`.
  2026-12-29 ~04:30 UTC: user feedback on v3.64: + / - did nothing, and the
  black scroller is meant to change time frames, not pan prices; home-screen
  widget taps also do nothing (likely the launcher). App v3.65 (code 87):
  fixed tap link parsing with pure `ChartLinks` (first path segment = widget
  id, second = direction); this repairs `zoom/<id>/<dir>` and the older
  `size/<id>/<dir>` stepper links that read the last segment as the id. Black
  scroller now changes time frame: floating card slide up = next, slide down
  = previous, tap = next; home card upper half = next, lower half = previous
  (`ACTION_TF` with optional dir). Removed price scroll / pan; + / - zoom the
  price scale only. Help and strings updated. APK 349,118 B sha256
  `e8af805f232e0a57e62046d3b705c9fe90d127211e5614d95c9a59cc3743de13`
  staged in both phone folders with `.bak-v364` backups and installer
  requested. Checks: build 87 / 3.65 OK, 15 JVM tests pass (new
  `ChartLinksJvmTest`), widget-layout 21 layouts / 7 info files 0 bad. Not
  seen: the scroller or zoom taps on the phone (no emulator); home-screen
  widget taps depend on the launcher. No server, bot, order or position
  change. See `README.md`.
  2026-12-29 ~04:40 UTC: user asked for design updates so the home-screen
  widgets and chart widgets match the webcards look. App v3.66 (code 88):
  applied the dark violet webcard theme to all 21 widget layouts, mini cards
  and floating cards: deep violet frame, violet card (#18142B) with a 1 dp
  #2C2547 line, #F1EEFF text, #A79FC8 / #8E86AC secondary text; new pill
  gradient drawables (violet to pink, blue to cyan, amber, good green, dark
  off chip); recoloured widget drawables (chart card, panel, stepper, zoom
  pill, scroller, MM Playbook, Kill Switch card / panel / pills / badges /
  buttons, LIVE chip); chart bitmap dark plot (#15112A) with blue / rose
  candles, cyan live dot, amber boxes, violet grid; AltChartDraw and
  MmPlaybookDraw recoloured; ChartWidgetProvider mini colours and MP / BOX
  gradients; News, TradePlan and KillSwitch widget colours updated; help
  text and layout comments updated. DashJvmTest and KillSwitchJvmTest colour
  expectations updated to the new palette. APK 353,669 B sha256
  `5b42e2b20cd45013b47bd627beaad4f5d932cf78c434bff81cae2bd75bcbb5b8`
  staged in both phone folders with `.bak-v365` backups and installer
  requested. Checks: build 88 / 3.66 OK, 15 JVM tests pass, widget-layout
  21 layouts / 7 info files 0 bad. Not seen: the new look on the phone home
  screen (no emulator). No server, bot, order or position change. See
  `README.md`.
  2026-12-29 ~04:45 UTC: user asked to bring back the blue chip button for the
  time frame changer as well. App v3.67 (code 89): added `w_tf` blue pill
  chip (`@drawable/chip_blue_bg`, white bold text `M15 \u25be`) in the Pair
  Chart header; `w_date` now shows only the span text (overlay cards keep
  the `\u2195 ` prefix). Tap the chip (ACTION_TF, no dir = next) cycles
  H1 -> M15 -> H8 -> M1 on home-screen and floating cards; the span line
  stays a tap target on home-screen cards; the black scroller and the chart
  vertical slide still work. `applyScale` sizes the chip with the TF chip
  slider. Help paragraph, layout comments and `chart_widget_desc` updated.
  APK 353,669 B sha256
  `f49f6d485c1142bd4aba58678f874dedf8ff5e902a8dfd25139f31767235354c`
  staged in both phone folders with `.bak-v366` backups and installer
  requested. Checks: build 89 / 3.67 OK, 15 JVM tests pass, widget-layout
  21 layouts / 7 info files 0 bad. Not seen: the chip on the phone (no
  emulator). No server, bot, order or position change. See `README.md`.
  2026-12-29 ~04:55 UTC: user asked to make + / - really zoom in, not only
  stretch the chart horizontally; try scaling. App v3.68 (code 90): true
  two-axis zoom. New `ChartView.visibleCount(total, zoom, min)` helper.
  `ChartDraw` full renders (`renderM1`, `renderM15`, `renderH1`, `renderH8`,
  `renderAlt`) keep only the newest 1 / zoomFactor part at zoom > 0 (min 8
  slots, Alt min 6), rightmost newest; M1 / M15 shift `winFrom` and shrink
  extension slots, H1 / H8 trim oldest slots + gap, Alt trims `from`. Price
  window still uses `ChartView.priceWindow`, so candles / bricks get wider
  and taller. Zoom 0 auto fit unchanged; mini renders untouched; M1 boxes
  outside the zoomed window are hidden and do not set the price range; M1
  30 MIN tag plate dark. Help + `chart_widget_desc` updated; `Api`
  USER_AGENT 3.68. APK 353,669 B sha256
  `09d8c0775528ef947ae20ec454543cb0876f5bea36330a580168484d37eee033`
  staged in both phone folders with `.bak-v367` backups and installer
  requested. Checks: build 90 / 3.68 OK, 15 JVM tests pass, widget-layout
  21 layouts / 7 info files 0 bad. Not seen: zoom on the phone (no
  emulator). No server, bot, order or position change. See `README.md`.
  2026-12-29 ~05:10 UTC: user asked for another chip next to the blue time
  frame chip button to change the theme for all widgets to White or dark. App
  v3.69 (code 91): new global theme chip `w_theme` in the Pair Chart header
  (shows DARK / WHITE, tap `ACTION_THEME` btmmchart://theme/<id> flips pref
  `widget_theme_white` and redraws all 7 providers, home + floating cards).
  New `WidgetTheme` helper: palette, light drawables (`widget_bg_light`,
  `widget_frame_bg_light`, `chart_card_bg_light`, `panel_bg_light`,
  `step_bg_light`, `zoom_pill_bg_light`, `chip_off_bg_light`,
  `chart_scroller_bg_light`, `mm_playbook_bg_light`, `kill_*_light`, dark
  power icons), per-layout overrides, neutral row-cell mapping, Kill Switch
  text mapping. `ChartDraw` / `AltChartDraw` / `MmPlaybookDraw` palettes
  switch to light plots (C_BG white, dark labels, blue / rose candles, amber
  boxes). `ChartWidgetProvider`, `AdrWidgetProvider`, `DashWidgetProvider`,
  `NewsWidgetProvider`, `TradePlanWidgetProvider`,
  `KillSwitchWidgetProvider`, `MmPlaybookWidgetProvider` all apply the theme
  and redraw on toggle; Chart / Kill Switch signatures include the theme.
  Help + `chart_widget_desc` updated; `Api` USER_AGENT 3.69. APK 371,433 B
  sha256 `c69edf2942d002854ba5c02b16e900f0229f854b8af129161ccc3a63be4ce43c`
  staged both phone folders with `.bak-v368` backups and installer requested.
  Checks: build 91 / 3.69 OK, 15 JVM tests pass, widget-layout 21 layouts /
  7 info files 0 bad. Not seen on phone (no emulator). No server, bot, order
  or position change. See `README.md`.
  2026-12-29 ~17:20 UTC: user picked "Speed and battery of app, widgets and
  phone server" (optimize everything). Built 17:20 UTC, staged and deployed
  18:26 UTC: App v3.70 (code 92) + phone server v2.5. Screen-off pause for
  `AdrStatusService` (30 s timer cancelled on `ACTION_SCREEN_OFF`, immediate
  tick on `ACTION_SCREEN_ON`), slow endpoint cadence (news / trade plan /
  chip sizes every 90 s; MM Playbook every 5 min; forced fetch on first tick
  / SYNC / new widget / ACTION_REFRESH), `WidgetRenderCache` signatures for
  ADR / Dashboard / News (minute bucket) / TradePlan / MM Playbook (with
  overlay forgetSlot + requestSlotRender drop), `Api.fetch` fewer prefs
  writes (payload only when changed, kOk at most once a minute, kTry only on
  error, HTTP / ok:false errors recorded), `AiDeskService` polls paused on
  screen off and restarted on screen on, server KV `version()` + GET
  response cache for 6 read-only widget routes (200 replies only),
  `MM_PLAYBOOK_JSON` serialized once. Review cleanups: repeated condition in
  `Api.fetch` removed, USER_AGENT fixed to 3.70, `MM_PLAYBOOK_JSON` moved
  after the imports, cache hit path writes status 200. Help + strings
  updated. APK 375,529 B sha256
  `558486d74f3174b7d3483500838287716b8ea59da48c703c05d1b04b7ddc4ddc`
  staged in both phone folders with `.bak-v369` backups, hash match,
  installer opened; the user tapped Update and the phone shows versionCode
  92 at 18:29 UTC. Server `phone_server.mjs` sha256
  `5d188463bb6b15681c1c24b547b7853556985430ed0701998339ed0cbaebd35b` and
  `worker.mjs` sha256
  `8e270aaa614725edd8ef45e9980db16c2dfd80744b5c695514ad6d40b602a539`
  uploaded with `.bak-v24` backups, service restarted (pid 25076), `/health`
  v2.5, first two ticks ok, `/api/mm-playbook` `/api/status` `/api/tracker`
  `/api/charts` 200, three `/api/status` replies same sha256 (cache hit).
  Checks: build 92 / 3.70 OK, 15 JVM tests pass, widget-layout 21 layouts /
  7 info 0 bad, node tests `test`, `phone-server-test`, `trade-plan-test`,
  `trade-panel-test`, `kill-switch-test`, `chart-test`, `mm-backtest-test`,
  `desk-test` pass, server cache round trip checked locally (cached reply,
  KV write cleared it). Not seen: widgets after Update; screen-off pause and
  battery use not measured on phone. No bot/order/position change.
  See `README.md`.
  2026-12-29 18:58 UTC: user report: after tapping the theme chip from
  WHITE to DARK the chart turned dark but the white frame, card, header,
  panel and borders stayed. Fix (app v3.71, code 93): the launcher re-applies
  a new RemoteViews to the same view tree when the layout id is the same, so
  `WidgetTheme.apply` now sets backgrounds and text colours for both themes
  (dark drawables + dark XML palette on DARK; light drawables + ink on
  WHITE) in all 15 layout branches, with new `DARK_*` palette constants;
  help paragraph `WIDGET THEME FIX (v3.71)` + `chart_widget_desc` updated;
  `Api.USER_AGENT` 3.71; `build.sh` 93 / 3.71. Checks: build 93 / 3.71 OK,
  widget-layout 21 layouts / 7 info files 0 bad. APK 375,529 B sha256
  `7bdd31458d281d4d41cc3da82aabd8000130846c20354ce895b10c2af9c8d92c`
  staged in both phone folders at 18:58 UTC with `.bak-v370` backups (old
  sha `558486d7…ddc4ddc`), hash match, installer opened; phone still code 92 at 18:59 UTC
  (Update not tapped yet), dark widgets after Update not seen. No server, bot,
  order or position change. See `README.md`.
  2026-12-29 19:11 UTC: user ask: make the main app screen more presentable
  like the web cards and organize the help text into readable paragraphs.
  App v3.72 (code 94): `MainActivity` uses the web card look (deep violet
  page #0D0B18, violet cards #18142B with #2C2547 line, violet to pink pill
  buttons #8B5CF6 -> #EC4899, small uppercase section titles, BTMMHACK brand
  line, disclaimer pill); buttons keep the same labels and actions. New
  `HelpContent.java` + `MainActivity.addHelp`: one titled card per help topic
  with short paragraphs, sub-headings and pink bullet lists. `build.sh`
  94 / 3.72; `Api.USER_AGENT` 3.72. Checks: build 94 / 3.72 OK,
  widget-layout 21 layouts / 7 info 0 bad. APK 375,529 B sha256
  `c3818020933602002cf4427a0a32b7feb66062715c1dddf7d3cf9b7b9a164522`
  staged in both phone folders at 19:11 UTC with `.bak-v371` backups (old
  sha `7bdd3145…c8d92c`), hash match, installer opened. Phone showed app
  versionCode 93 when staging (v3.71 Update tapped); code 94 and the new
  screen/help not seen on the phone. No server, bot, order or position
  change. See `README.md`.
  2026-12-29 19:27 UTC: user ask: show the trade profit and loss on the
  widget of that pair (example: US 30 widget while in a US 30 trade), for
  every pair with an open trade. Phone server v2.6: new loopback-only,
  read-only `GET /api/open-positions` (one `e8_positions_list` call cached
  15 s, shared with the trade panel view; symbol, side, lots, entryPrice,
  markPrice, pnl). Deployed 19:26 UTC: trade_panel.mjs / worker.mjs /
  phone_server.mjs with `.bak-v25` backups, sha256 match, `sv restart` pid
  29414, `/health` v2.6; live DOW SELL 2 position returned (pnl -660.30).
  App v3.73 (code 95): `OpenPositions.java` (parse, aliases US 30 -> DOW
  etc., +$ / -$ text, lots, tone colour, hedge net, redraw key);
  `Api.fetchOpenPositions` in each 30 s tick; Pair Chart full card line
  `TRADE SELL 2 · P/L -$710.30`, mini card `P/L -$710.30` in place of the
  pips change; MM Cycle Guide full card line and mini card P/L title; new
  `w_pnl` in both layouts + theme colours; help Open trade P/L section and
  v3.73 note; build.sh 95 / 3.73; Api.USER_AGENT 3.73. Checks: build 95 /
  3.73 OK, widget-layout 21 layouts / 7 info 0 bad, OpenPositionsJvmTest
  45 checks pass, trade-panel-test 324 PASS, phone-server-test pass. APK
  sha256 `ebfb2a64b4e90c7ce976af2cf78ee8dc352af40ac36d80628e04afdb7600ba36`
  staged both phone folders 19:27 UTC with `.bak-v372` backups, hash match,
  installer opened; phone showed code 94 when staging; code 95 and the P/L
  lines not seen on the phone. No bot, order or position change.
  See `README.md`.
  2026-12-29 19:37 UTC: user clarified: the P/L must show on the floating
  screen tabs (edge tabs like DOW / M15), not on the widgets. Reverted the
  widget P/L code (ChartWidgetProvider, MmPlaybookWidgetProvider,
  widget_chart.xml, widget_mm_playbook.xml, WidgetTheme.apply, HelpContent
  widget text). Kept server v2.6 `/api/open-positions`, OpenPositions.java,
  Api.fetchOpenPositions and the 30 s fetch for the tabs. Made proposal
  mockup `shots/tab_pnl_mockup.png` (script `shots/make_tab_pnl_mockup.py`):
  28 x 56 dp tab keeps dot + pair + time frame and adds a third line with the
  live P/L (green / red / grey, auto-fit to the tab width). Phone has
  versionCode 95 installed. No new APK built or staged; waiting for the user
  OK before the tab code and v3.74 build. See `README.md`.
  2026-12-29 19:52 UTC: user approved the mockup; add P/L to the floating
  screen tabs for pairs with open trades on that pair only. App v3.74 (code
  96): WidgetOverlayService.refreshTab finds the pair position (Pair Chart /
  MM Cycle Guide tabs only) and TabView draws dot + pair + time frame + bold
  colored P/L line (green profit, red loss, grey flat; 6.4 sp shrunk to fit
  the 28 x 56 dp tab); no position = old look. New refreshTabLabels called in
  the 30 s tick after Api.fetchOpenPositions; OpenPositions.tabText added;
  widget P/L stays removed; HelpContent Floating widgets tab P/L section +
  v3.74 note; build.sh 96 / 3.74; Api.USER_AGENT 3.74. Checks: build 96 /
  3.74 OK, widget-layout 21 layouts / 7 info 0 bad, OpenPositionsJvmTest 48
  checks pass. APK 375,529 B sha256
  `38876814fe344bbed2a4fdef2e527f8cd126901f72d6be038de407586769c579`
  staged in both phone folders 19:52 UTC with `.bak-v373` backups (old sha
  `ebfb2a64...`), hash match, installer opened; phone showed code 95 when
  staging; code 96 and the tab P/L not seen on the phone. Phone server v2.6
  unchanged. No bot, order or position change. See `README.md`.
  2026-12-29 20:32 UTC: user asked if the floating screen tabs can be on the
  lock screen; answered no (Android hides overlay windows on the lock
  screen) and proposed a lock screen card test; user said yes. App v3.75
  (code 97, TEST): new LockCardTest.java (pref lock_card_on, channel
  lock_card id 45 high silent, fsiAllowed, chartSlot = first Pair Chart
  floating tab, status pref, fullScreenSettings intent) and
  LockCardActivity.java (showWhenLocked, turnScreenOn=false, translucent;
  232 dp small card with dot + pair · tf + live open trade P/L + tap to
  open; tap = full Pair Chart card from the slot RemoteViews
  (WidgetOverlayService.latestRv new, requestSlotRender when empty, 700 ms
  poll); chart body tap / Back = small card; outside tap / Back / unlock /
  screen off = close; finishes when not locked). AdrStatusService screen
  receiver calls LockCardTest.onScreenOn / onScreenOff; manifest adds
  USE_FULL_SCREEN_INTENT and LockCardActivity; OverlayDashboardActivity
  list has a Lock screen test (v3.75) card with status, turn on/off and
  Allow full-screen notifications button; HelpContent has the section and
  v3.75 note; build.sh 97 / 3.75; Api.USER_AGENT 3.75. Checks: build 97 /
  3.75 OK, manifest xmltree ok, widget-layout 21 layouts / 7 info 0 bad.
  APK 383,721 B sha256
  `94b4a29bfce61cd21cdddb7a63a646856ef346c479aaa8f5f0f6146168722e6f`
  staged both phone folders 20:32 UTC with `.bak-v374` backups (old sha
  `38876814...`), hash match, installer opened (exit 0); phone showed code
  96 installed before staging; code 97 + lock card not seen on the phone.
  Phone server v2.6 unchanged. Test only; no bot/order/position change.
  See `README.md`.
  Result (after 20:32 UTC): user installed code 97 on the phone, ran the
  lock screen test and said it works. Phone check: adrwidget versionCode:97,
  Android 17. No new build; app stays 3.75 / code 97. Not financial advice.
  2026-12-29 21:30 UTC: user asked for a transparent lock screen card at the
  top left of the lock screen with a full range of general customization
  settings. App v3.76 (code 98): new LockCardStyle.java (lc_* prefs: 9
  anchors lc_pos default TL, lc_dx/lc_dy offsets 8 dp steps ±320 dp, width
  140-340 default 232, text 80-140 % default 100, radius 0-32 default 16,
  border off, shadow on, bg opacity 0-100 % default 0 with dark/light tone,
  ink white default / dark, accent dot green/blue/gold/pink, dim off, show
  dot / P/L / hint on; compactView, params, summary, reset) and new
  LockCardSettingsActivity (live preview, anchor grid, steppers, toggles and
  cycles, Reset position, Reset all look, Done; saves at once).
  LockCardActivity uses LockCardStyle for the small card + root scrim
  (transparent by default); full card unchanged. OverlayDashboardActivity
  lock card title "Lock screen card (v3.76)" + look line + Customize button;
  LockCardTest notification text "Lock screen card"; HelpContent section +
  v3.76 note; build.sh 98 / 3.76; Api.USER_AGENT 3.76. Checks: build 98 /
  3.76 OK, manifest xmltree has LockCardSettingsActivity + LockCardActivity
  (showWhenLocked=true, turnScreenOn=false), widget-layout 21 layouts / 7
  info 0 bad. APK 391,913 B sha256
  `a5269bf31b62ae2978f6c9c3ed70845cceab8c9a78258d45cc34e298884e4703`
  staged both phone folders 21:30 UTC with `.bak-v375` backups (old sha
  `94b4a29b...`), hash match, installer opened (exit 0); phone showed code 97
  before staging; code 98, transparent top-left card, Customize screen and
  preview not seen on the phone. Phone server v2.6 unchanged. No
  bot/order/position change. See `README.md`.


Not financial advice.
