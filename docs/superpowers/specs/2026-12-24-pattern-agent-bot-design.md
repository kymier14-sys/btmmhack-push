# Pattern Agent bot: own dashboard, multi-time-frame, side filter; alerts only on last week / last month zones

Date: 2026-12-24 13:24 UTC. App v3.22 (versionCode 44), phone server scripts in `alerts/`. Not financial advice.

## User request (12:50 UTC)

1. The Pattern Agent bot needs its own dashboard.
2. The pair list follows the home screen Pattern Agent widgets (add a widget for a pair -> bot scans that pair).
3. The bot runs on several time frames; the dashboard can switch time frames off.
4. The dashboard can pick buy-only / sell-only signals.
5. The widget must let the user change the time frame (it was fixed H1).
6. The default time frame must be M15 (Asia range TYP1 / TYP2 / TYP3 setups), not H1.
7. Remove alerts on the M15 Asia range sweep; keep only the last-week (H1) and last-month (H8) zone alerts.

## Server

### `alerts/pattern_agent.mjs`
- Time frames: `PATTERN_TFS = ["M15","H1","H8"]`, `PATTERN_DEFAULT_TF = "M15"`,
  `PATTERN_TF_SEC = { M15: 900, H1: 3600, H8: 28800 }`.
- `patternChartInfo(st, e8, now, tf)`: reads `st.m15charts` (v1, `.m15`),
  `st.h1charts` (v3, `.h1`), `st.h8charts` (v4, `.h8`); closed candles only
  (`t + tfSec <= now`), last 72, minimum 24 (`PATTERN_MIN_BARS`); returns
  `candles`, `tf`, `tfSec`, week box (H1 chart), month box (H8 chart).
  A missing time frame argument means M15.
- Brief payload adds `tf`, `tfSec`, `side`, `horizonBars`, `monthHigh`,
  `monthLow`; prompts describe the time frame, the Asia range TYP setups on
  M15 and the side filter. A widget scan text: `Scan GBPUSD M15 now...`.
- Grading per time frame: `PATTERN_TF_GRADE_BARS = { M15: 96, H1: 24, H8: 24 }`
  (24 h / 1 day / 8 days). Forecast score after 5 closed bars of the time
  frame. Old scans without `tf` count as H1. An OPEN scan older than
  `PATTERN_EXPIRE_SEC` (2 days) becomes NODATA.
- Side filter `patternSide`: `BOTH` (default), `LONG` (buy only), `SHORT`
  (sell only). In `runPatternAgent` a clean setup on the other side becomes
  bias NONE with note `side filter: LONG only · HH:MM ET` (or `SHORT only`)
  and is not saved in `pattern_scans`. `opts.side` defaults to BOTH.
- `runPatternAgent(env, now, e8, { tf, side, ... })`: default tf M15; bad tf
  -> 400 `bad time frame`; missing chart -> 503 `no <TF> chart for <SYM> yet`.
- Bot state in KV key `pattern_bot` (v1): `settings { tfs { M15, H1, H8 }, side }`
  (defaults all on, BOTH), `pairs`, `pairsAt`, `last["E8|TF"]` (full result),
  `bar["E8|TF"]` (last scanned closed bar time), `lastAutoAt`, `updatedAt`.
- `setPatternSettings(env, patch, now)`: `{ tfs: { M15: false, ... } }` and/or
  `{ side: "LONG" }`; only sent keys change; bad values -> error.
- `setPatternPairs(env, pairs, now)`: upper case, dedupe, bad dropped, max 12
  (`PATTERN_MAX_PAIRS`). An empty list stops the bot and clears `last` / `bar`.
  Removed pairs lose their signals and bar marks.
- `runPatternScan(env, now, e8, opts)`: `runPatternAgent` with the bot side
  filter (unless `opts.side`), then saves the result in `last[e8|tf]` and the
  scanned bar in `bar[e8|tf]`.
- `maybePatternBot(env, now, opts)`: for each pair x enabled time frame, scan
  once per closed bar (`bar[key] < lastTs`). `force: true` scans again at
  once (dashboard "Scan enabled now"). Shared hourly budget of
  `PATTERN_MAX_PER_HOUR = 120` AI calls (auto + manual; `patternBudget`,
  `notePatternCall`): when it is empty the bar is not marked. A failed scan
  marks the bar too (no retry every 2 minutes). Returns `{ ok, scans,
  skippedScans, failed, due }`.
- Views: `patternBotState` (dashboard: settings, pairs, `last` without candle
  rows / forecast, record overall, `byTf`, recent 15 graded, lessons),
  `patternSignalsView` (full `last` for the app poll), `recordByTf`,
  `recentGraded`, `defaultPatternSettings`, `normalizePatternSettings`,
  `patternTf`, `patternSide`.

### `alerts/pattern_page.mjs` (new)
`/pattern` dashboard (phone only, dark style like `/trade-plan`): time frame
buttons (M15 · 15 min / H1 · 1 hour / H8 · 8 hours), side buttons (Buy + sell /
Buy only (LONG) / Sell only (SHORT)), Scan enabled now, banner (no pairs / all
time frames off / bot on), pairs + latest signal table, record (overall, per
time frame, per setup), recent graded scans, coach lessons. Buttons post to
`/api/pattern/settings` and `/api/pattern/run`; refresh every 15 s.

### `alerts/phone_server.mjs`
- `GET /pattern` and `/pattern.html` -> page HTML.
- `GET /api/pattern/bot`, `GET /api/pattern/signals`.
- `POST /api/pattern/pairs`, `/api/pattern/settings`, `/api/pattern/run`,
  `/api/pattern/analyze` (loopback or `x-ui-key`; other methods 405; other
  hosts 403). `analyze` body `{ e8, tf }` (tf default M15), limit keys
  `E8|TF`, shared hourly budget, logs `pattern GBPUSD M15 ok LONG ...`.
- `maybePattern` (2-min tick) runs the weekly review pass and the bot pass;
  logs `pattern bot: N scan(s), M failed...`.

### `alerts/pair_alerts.mjs`, `alerts/worker.mjs`
- `pairCards()` returns the H1 (last week) and H8 (last month) boxes only.
  The M15 Asia range card stays on the chart but sends no alert; old saved
  M15 edges are pruned by the next run (`keepEdges`).
- Home page: sub text and legend no longer list the M15 Asia range alert;
  new link `Pattern Agent →` (`/pattern`).

## App (v3.22, versionCode 44)

- Blue time frame chip on the Pattern Agent card: `M15 ▾` default, tap
  cycles M15 -> H1 -> H8 -> M15 (`ACTION_TF`, per widget prefs `pat_tf_<id>`,
  keeps the pair).
- The card shows the latest bot signal of its pair + time frame:
  `GET /api/pattern/signals` polled every 30 s (`Api.fetchPatternSignals`
  from `AdrStatusService.tick`, prefs `pat_signals_payload`); the local
  ANALYZE reply is used when it is newer (`at`).
- `ANALYZE` sends `{ e8, tf }` (`Api.postPatternAnalyze(ctx, e8, tf)`),
  targets the Pattern widgets of the same pair AND time frame, checks the
  reply for e8 + tf.
- Chart, footer, note line, forecast pill (`✦ AI forecast · next 5 <TF>`) and
  the empty text (`No <TF> chart for this pair yet`) follow the chip time
  frame; old saved results without `tf` count as H1.
- `PatternData`: `tf` field, `fromJson(body, e8, tf)`, `fromSignals(json, e8,
  tf)` (`last["E8|TF"]`), `isTf`, `nextTf`, `chartTf`, `noteLine(..., tf)`,
  error lines for `no m15/h1/h8 chart` and `bad time frame`.
- `ChartWidgetProvider.syncPairs` sends the Pattern Agent widget pairs to
  `POST /api/pattern/pairs` (prefs `pat_pairs_sig`) in addition to
  `/api/widget-pairs`. Removing the last Pattern widget sends an empty list
  (bot stops).
- `Api.USER_AGENT = btmm-adr-widget/3.22`; `postPatternPairs`;
  `strings.xml` `pattern_widget_desc`; `MainActivity` sub / help / pages;
  `widget_pattern.xml` default chip text `M15`; `ChartData.RULES` notes that
  the M15 and M1 cards are charts only.

## Tests and checks
- `node alerts/pattern-test.mjs`: 184 checks pass (M15/H1/H8 chart info, TF
  grading, side filter, bot settings / pairs / auto scan / failure mark /
  views, routes `/pattern`, `/api/pattern/bot`, `/signals`, `/pairs`,
  `/settings`, `/run`, analyze with tf).
- `node alerts/pair-alerts-test.mjs`: pass (no M15 card, edge or alert; old
  M15 edge pruned).
- `node alerts/test.mjs` 38 pass, `phone-server-test.mjs` 86 pass,
  `chart-test.mjs` pass, `widget-layout-test.mjs` pass; `test-e2e.mjs` 142
  pass / 1 fail (known clock-dependent H8 forming-month box check).
- `bash android/btmm-adr-widget/build.sh`: versionCode 44 / 3.22, 171,014 B,
  sha256 `c36661a3f4ed175ca973d2e2e2a4543acad6c2e4df04202ad869ab11bd4618a6`,
  apksigner v2+v3 verified; `PatternJvmTest`: all checks pass.

## Deployment (15:05 UTC)

- **Phone server:** scripts copied to `~/btmmhack-server/scripts/` (old
  copies kept as `.bak-v21`): `pattern_agent.mjs` sha256
  `7983e859685a97b5f6c5cf0711c2bf7cab58a0c45f285504396de83b52515412`,
  `pattern_page.mjs` `6a3b4f4df9f221316ce0e3f6fdcd45009227595b8d09415b3cb7fa3b766e7448`
  (new), `phone_server.mjs`
  `060af50226b74dcb24eded05711da4d728e3e1299cdaa710c3edc5ab00d6d7ce`,
  `pair_alerts.mjs` `e9c10eb8d72c8adc4f8f9af5fed0f17fa5d2e288229d1e1d4a12ef075dec48d1`,
  `worker.mjs` `c1bd15684e3bd342f1d7cfa72a463b5d55438a0c6f99d07d708fa71cf06883af`;
  hashes match local; `node --check` ok; `sv restart btmmhack-server`
  (pid 3514). `/health` ok, `GET /pattern` 200 (19,092 B),
  `/api/pattern/bot` and `/api/pattern/signals` answer (pairs [], settings
  all time frames on, side BOTH).
- **SSH was down first:** at 13:05-13:24 UTC the phone pinged on Tailscale
  but TCP 8022 and 8787 did not answer; at 14:56 UTC only 8787 answered
  (server v2.1 up) and sshd stayed down until the user ran `sv up sshd` in
  Termux (service was "normally down", pid 27814).
- **Live bot check (loopback, temp pair GBPUSD, cleared afterwards):**
  14:58 UTC first run: 3 due (M15, H1, H8), 2 ok + 1 failed (H1 failed
  once; no reason was logged then). Added per-scan log lines
  (`pattern <E8> <TF> ok|FAIL ...`, via `opts.log`) in `maybePatternBot`
  and a one-pass-at-a-time guard (`botBusy` -> skipped, reason "busy"),
  because the 2-min tick and the forced run scanned the same bars together
  at 10:00 ET (2 + 3 calls). 15:00 UTC second run: `pattern bot: 3 scan(s),
  0 failed` from `POST /api/pattern/run` — M15 NONE "no clean setup",
  H1 LONG "W · second leg" 70 %, H8 LONG "W · second leg" 68 %. Log lines
  seen: `pattern pairs: GBPUSD`, `pattern GBPUSD M15 ok NONE 1198 ms`,
  `pattern GBPUSD H1 ok LONG 70% (AI 70) 3804 ms`, `pattern GBPUSD H8 ok
  LONG 68% (AI 68) 3020 ms`, `pattern bot: 2 scan(s), 0 failed`, `pattern
  scan now: 3 scan(s), 0 failed, 0 skipped`, `pattern pairs: (none)`;
  after clearing: pairs [], last {}. The live check saved real GBPUSD
  H1 / H8 LONG scans in `pattern_scans` (they grade like any scan).
  Tests after the change: `pattern-test` 184 pass, `phone-server-test` 86
  pass.
- **App:** v3.21 APK kept as `BTMMAdrWidget-v3.21-code43.bak` in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/` (sha `4d0ab616...`).
  v3.22 copied to both dirs (sha `c36661a3...18a6` matches local),
  `termux-open` sent, installed: `cmd package list packages
  --show-versioncode` -> `com.btmmhack.adrwidget versionCode:44` at
  14:56 UTC (log `client boot: android.intent.action.MY_PACKAGE_REPLACED`,
  `client svc.tick: ok`, chart widgets redraw `chart.ok`).
- **Not seen yet:** no Pattern Agent widget is on the home screen at the
  moment (`pat.onUpdate` only at 07:41 ET for widget 280 NSDQ), so the app
  has not posted `/api/pattern/pairs` yet and the bot pairs stay empty.
  The time frame chip, the `/pattern` dashboard in a browser and the
  widget-pair sync need a Pattern Agent widget added to the home screen.
  Not financial advice.

## Earlier status (13:24 UTC, before the phone answered)

## 2026-12-24 15:15 UTC — Pattern Agent v3.22 preview render + live SP widget fixes (bot retry, live-price rule)

- **Update prompt:** `termux-open ~/storage/downloads/BTMMAdrWidget.apk` re-sent
  at 15:07 UTC (v3.22 / versionCode 44 was already installed at 14:56 UTC;
  no Pattern Agent widget was on the home screen at that time).
- **Preview rendering:** `shots/preview_pattern_agent_v322_m15.png` (M15
  chip, real M15 candles from the phone `m15charts` for GBP/USD and
  GBP/JPY): before a scan, LONG 72 % with "next 5 M15" forecast, SHORT 64 %,
  and the 2x2 mini. Not a phone screenshot: `/system/bin/screencap` in Termux
  fails ("Capturing failed") on Android 14. `btmm_desk/tools/mock_pattern_agent.py`
  now takes a time frame (`prep(..., tf="M15")`, footer "Asia 19:00–02:00 ET
  · H ... · L ... · pips", pill "next 5 <tf>", M15 axis) and reads
  `/tmp/patmock/charts_m15.json`.
- **Live, from the home screen Pattern Agent widget (SP):** the app posted
  its pairs: `pattern pairs: AUDCAD` (10:05:57 ET), then `(none)`, then
  `pattern pairs: SP` (10:06:54 ET) -> pair sync works. The widget chip was
  tapped: `pat.ok290: e8=SP H8` (10:07:07 ET) -> the chip cycles M15 -> H1
  -> H8 on the phone. `pat.scan: SP H8 FAIL ...` came from an ANALYZE tap.
- **H1 / H8 failures:** SP H1 and H8 failed `AI reply failed checks: LONG
  needs sl < live < tp` (also H8 `SHORT needs tp < live < sl`). Cause: on SP
  H8 `live` (tick mid 7426.55) is far above the last closed H8 close
  (7388.7); the model set LONG levels from the closed candles, so tp sat
  behind live. Fix in `alerts/pattern_agent.mjs`: (1) one retry when the
  reply is not JSON or fails the checks (the retry text carries the check
  error and the tp/sl rules); (2) prompt rule: "live is the price NOW ...
  trade the right edge at live, not at lastClose ... if the target is
  already behind live, answer bias NONE"; brief text says the same. New
  test: failed check -> one retry with the error -> ok LONG (2 AI calls).
  `pattern-test` 185 checks pass, `phone-server-test` 86 pass.
- **Deployed:** `pattern_agent.mjs` sha256
  `7c0680d08100fa0ec398650a2919756a9eaddf7f6b1e75413917a3bb558b4179`,
  `sv restart btmmhack-server` (pid 12164). Forced run 15:14 UTC with the
  SP widget: `pattern scan now: 3 scan(s), 0 failed, 0 skipped`; SP|M15,
  SP|H1, SP|H8 all NONE "no clean setup · 10:14 ET".
- **Not seen yet:** a LONG / SHORT bot signal produced by the retry path on
  the phone, and the preview image vs the real card on the screen.
  Not financial advice.

## 2026-12-24 15:25 UTC — Pattern Agent widget v3.23 (versionCode 45): button card, no chart

User request (15:15 UTC): the box belongs to the chart widget (M15); the bot
widget should be a widget with buttons, not charts: press the button and it
scans that pair and time frame right then and there.

- **Button card, no chart** (`res/layout/widget_pattern.xml`,
  `PatternAgentWidgetProvider.java`): header (logo, pair, purple AGENT chip,
  state chip, pink SYNC), three time frame buttons **M15 / H1 / H8** (active =
  blue; tap selects that time frame on the card, no scan; `ACTION_TF` with
  data `btmmpat://tf/<id>/<TF>`; M15 default), the result panel (bias chip:
  green LONG / red SHORT / grey NO SETUP / purple READING; setup name;
  probability %; 10-segment text bar U+25B0 / U+25B1 + "probability · record
  x/y"; or "No scan yet · tap ANALYZE: the agent reads GBP/USD M15 now"),
  the note line (scan note or time frame footer), the blue button
  **✦ ANALYZE M15** (shows the selected time frame; "✦ ANALYZING…" while
  busy) and "not financial advice". Tap the result panel opens `/pattern`.
  No candle bitmap any more: `PatternChartDraw.render` is not called (the
  file stays: `pickCandles` is used by `PatternJvmTest`).
- **ANALYZE** sends `POST /api/pattern/analyze {e8, tf}` for the widget's pair
  + selected time frame (unchanged server route); every Pattern widget of the
  same pair + time frame shows READING and gets the reply; a newer local
  reply wins over the polled bot signal. No server change in this version.
- **Pair Chart card unchanged:** the Asia box stays on the Pair Chart M15
  card. The bot card has no box and no chart.
- **Files:** `widget_pattern.xml` rewritten; new drawables
  `pattern_tf_on_bg`, `pattern_tf_off_bg`, `pattern_result_bg`,
  `pattern_bias_long_bg`, `pattern_bias_short_bg`, `pattern_bias_none_bg`,
  `pattern_bias_busy_bg`; `pattern_widget_info.xml` (drop size 4x3 =
  250 x 140 dp, minResize 40 x 40); `PatternAgentWidgetProvider.java`
  rewritten; `PatternData.java` comment; `strings.xml`
  `pattern_widget_desc`; `MainActivity` help text; `build.sh` 45 / 3.23;
  `Api.USER_AGENT btmm-adr-widget/3.23`. Preview drawing
  `shots/preview_pattern_agent_v323_buttons.png` from the new
  `btmm_desk/tools/mock_pattern_agent_buttons.py` (drawing, not a phone
  screenshot).
- **Checks:** `widget-layout-test` 12 files, 0 bad tags; `build.sh` ->
  versionCode 45 / 3.23, 175,682 B, sha256
  `07e16bb20e77804902e3ce1073e00ba724c5e9ae399255d3c454e458033460e8`,
  apksigner v2+v3 verified; `PatternJvmTest` all checks passed.
- **Phone:** v3.22 APK kept as `BTMMAdrWidget-v3.22-code44.bak` in both
  dirs; v3.23 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), `termux-open`
  sent at 15:23 UTC; installed: `versionCode:45` at 15:23 UTC (log `client
  boot: android.intent.action.MY_PACKAGE_REPLACED`). The old SP Pattern
  widget was removed at 10:17 ET (`pattern pairs: (none)`), so no Pattern
  widget is on the screen after the update: add a new Pattern Agent widget
  to see the button card. **Not seen yet:** the button card on the screen, a
  time frame button tap, an ANALYZE scan from the new card.
  Not financial advice.

## 2026-12-24 15:40 UTC — /pattern dashboard in the tracker Market Maker table style; button card seen live

User request (15:28 UTC), with a screenshot of the ADR tracker
"Market Maker dashboard: all pairs" table: "I meant the widget should look
something like this as well as tell me again where are you scanning for what
does the box does". Read as the Pattern Agent dashboard (/pattern) look; the
home screen Pattern Agent widget stays the v3.23 button card.

- **`alerts/pattern_page.mjs` rewritten in the tracker look** (same header,
  brand logo, gold `table.mm` header cells, blue SYMBOL / TF / SCAN cells,
  green LONG, red SHORT, grey NO SETUP, bright blue PROB from 70 %, tables
  scroll sideways inside their panel; same API routes, same switches:
  `data-tf`, `data-side`, "Scan enabled now", `?key=` read-only rule).
  Main table "Pattern Agent dashboard: pairs and time frames": one row for
  each pair and time frame: SYMBOL | TF | BIAS | SETUP | PROB | RECORD |
  SCAN ET | NOTE. A TF that is off shows grey "H1 off" / "switched off in the
  settings"; a TF on without a scan yet shows "no scan yet: waiting for the
  next closed candle". Below: Settings (M15 / H1 / H8, Buy + sell / Buy only
  / Sell only, Scan enabled now), Record tiles, By time frame, By setup,
  Recent graded scans, Coach lessons, and a legend that says where the bot
  scans (pairs from the Pattern Agent widgets, last 72 closed candles of the
  time frame from the E8 Markets data, one call per closed candle) and what
  the box is (gold box on the Pair Chart M15 card = Asia range 00:00-07:00
  UTC = 19:00-02:00 ET, today's forming box and the day before; TYP1/2/3 on
  M15; Pair Chart H1 card = last-week box, H8 card = last-month box).
- **Checks:** page script `node --check` ok; `pattern-test` all pass,
  `phone-server-test` all pass; widget `alerts/pattern_page.mjs` sha256
  `49f719871109bfc325503d2b577376ca8dcc9bb582a3b6735280caa038b861b6`.
- **Phone (server):** `~/btmmhack-server/scripts/pattern_page.mjs` backed up
  as `pattern_page.mjs.bak-v322`, new file uploaded (phone sha = local sha),
  `sv restart btmmhack-server`, log `10:35:25 ET listening on
  http://0.0.0.0:8787 (worker code v2.1)`; `GET /pattern` -> 200, 23,399 bytes,
  has "Pattern Agent dashboard: pairs and time frames".
- **Rendered in a real browser** (Chromium, capture server
  `btmm_desk/tools/serve_pattern_page_capture.mjs` serving the phone's saved
  /pattern HTML + the real /api/pattern/bot reply at 10:35 UTC; no JS errors,
  no page overflow at 393 px or 925 px, tables scroll inside the panel):
  `shots/dashboard_pattern_v323_phone.png`,
  `shots/dashboard_pattern_v323_phone_right.png` (scrolled to NOTE) and
  `shots/dashboard_pattern_v323_wide.png`. Real data at that time: pairs
  ['NSDQ'], M15 on, H1 off, H8 off; NSDQ M15 = NO SETUP "no clean setup ·
  10:30 ET", H1 off, H8 off; Record 4 scans / 0 graded / 4 open; By setup
  "W · second leg" 4 open; no graded scans yet.
- **v3.23 button card seen live on the phone:** new widget 291 NSDQ
  343x360: `pat.ok291: e8=NSDQ M15 343x360 LIVE scan` ->
  `pat.scan: NSDQ M15 ok NONE no trade` -> `pat.ok291 ... LIVE NONE`;
  then H1 selected and scanned (`pat.scan: NSDQ H1 ok NONE no trade`);
  `pattern bot: 1 scan(s), 0 failed` at 10:30:06 ET; bot pairs ['NSDQ'].
  The user switched H1 and H8 off in the dashboard.
  Not financial advice.

## 2026-12-24 15:56 UTC — Pattern Agent widget v3.24 (versionCode 46): Market Maker table style

User request (15:44 UTC): "I wanted you to have the widget with the same type
of style that I just showed you in the picture" (the ADR tracker Market Maker
table: gold header cells, blue SYMBOL cell, coloured cells, dark gaps). The
home screen Pattern Agent widget now uses that table style; behaviour is the
same as v3.23 (time frame buttons select, ANALYZE scans that pair + time frame
now, tap the table opens /pattern).

- **`res/layout/widget_pattern.xml` rewritten** (no white card): dark table
  `pattern_table_bg` (#16202C, rounded 16dp, border #263A59). Rows:
  strip (logo on white plate, `PATTERN AGENT`, LIVE cell green / red ERROR /
  grey, SYNC cell blue); gold header cells `SYMBOL | TF | BIAS | PROB |
  RECORD` (#CFA93C, dark text, bold); data cells `p_sym` (blue #2E7BD6, white
  bold left), `p_tf` (blue #3F6F9F), `p_bias` (green #2E9E44 LONG, red
  #C0392B SHORT, grey #3D4B5C NO SETUP / NO SCAN / ERROR, bright blue
  #1E86E0 READING), `p_prob` (blue, bright blue from 70 %), `p_record`
  (grey); gold `NOTE` label cell + grey note cell (`p_note`, up to 2 lines,
  auto-fit); time frame button cells `p_tf_m15` / `p_tf_h1` / `p_tf_h8`
  (selected = blue like SYMBOL, others grey) + bright blue `p_analyze`
  ("✦ ANALYZE M15", busy: grey "✦ ANALYZING…"); `p_hint` "not financial
  advice". Tap `p_result` (the table) opens `/pattern`. Table rows share
  the free height (weights 0.52 / 1.2 / 0.98), so the same card works from
  2x2 up and fills the 343 x 360 dp NSDQ widget.
- **New files:** drawables `pattern_table_bg`, `pattern_logo_bg`,
  `pattern_cell_head`, `pattern_cell_sym`, `pattern_cell_green`,
  `pattern_cell_green_dim`, `pattern_cell_red`, `pattern_cell_blue`,
  `pattern_cell_hot`, `pattern_cell_grey`; `res/values/pattern_styles.xml`
  (`PatternHeadCell`, `PatternCell`, `PatternBtnCell`). Removed the v3.23
  drawables (`pattern_tf_on_bg`, `pattern_tf_off_bg`, `pattern_bias_*_bg`,
  `pattern_result_bg`, `pattern_btn_bg`, `pattern_btn_busy_bg`,
  `chip_agent_bg`).
- **`PatternAgentWidgetProvider.java`**: buildViews / applyScale rewritten
  for the new ids and cells (note auto-fit: innerW = wDp - 44 * sc, max 2
  lines; `segBar` removed); state chip in table colours; same ACTION_TF /
  ACTION_ANALYZE / refresh / open `/pattern` intents. `strings.xml`
  `pattern_widget_desc`, `MainActivity` help text, `PatternData.java`
  comment, `pattern_widget_info.xml` comment, `build.sh` 46 / 3.24,
  `Api.USER_AGENT btmm-adr-widget/3.24`.
- **Checks:** `widget-layout-test` 12 files, 0 bad tags; `build.sh` ->
  versionCode 46 / 3.24, 179,771 B, sha256
  `8c92625ca64530841eeb6d5e8c2cc21f443963184177b0d6f376794574074085`,
  apksigner v2+v3 verified; `PatternJvmTest` all checks passed. Preview
  drawing `shots/preview_pattern_agent_v324_table.png` via new
  `btmm_desk/tools/mock_pattern_agent_table.py` (4 states at 343 x 360 dp,
  2 px per dp; drawing, not a phone screenshot).
- **Phone:** v3.23 APK kept as `BTMMAdrWidget-v3.23-code45.bak` in both
  dirs; v3.24 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), `termux-open`
  sent at 15:55 UTC; installed: `versionCode:46` at 15:55 UTC; log
  `client pat.onUpdate: n=1`, `client pat.ok291: e8=NSDQ M15 343x360 LIVE
  NONE`, `client boot: android.intent.action.MY_PACKAGE_REPLACED` at 10:55:35
  ET: the existing NSDQ widget (291) redrew with the new table layout
  without errors. **Not seen:** the new card on the phone screen. If the
  launcher keeps the old card, remove and re-add the Pattern Agent widget.
  Not financial advice.

2026-12-24 16:25 UTC: Pattern Agent follow-ups (server + widget v3.25, versionCode 47).
Server (phone `scripts/`, backups `.bak-v324`, `sv restart btmmhack-server`,
`GET /pattern` 200, 30,560 B): (1) NONE note keeps the model reason
("no clean setup · <reason> · HH:MM ET"); the prompt asks for a short NONE
reason and explains the Asia box fields. (2) `POST /api/pattern/replay
{e8, tf}` runs 6 older cuts of the chart (8, 20, 32, 44, 56, 68 bars back),
nothing saved; live test NSDQ M15: 6 cuts, 0 signals, 6 NONE, 0 failed, each
note with a real reason. (3) Dashboard "Open scans" table: live price, pips
from entry, progress to TP, bars left (live view: 4 open scans, e.g. GBPUSD
H8 LONG -8.9 pips, 1 bar, 23 left). (5a) M15 brief carries the Asia box of
the UTC day 00:00-07:00 (`asiaHigh`, `asiaLow`, `asiaMid`, `asiaPips`,
`asiaDay`, `asiaForming`), null on H1 / H8. (7) Scan history `log` in the bot
doc (last 30; dashboard "Scan history (last 20)"; ERROR rows for failed bot
scans). (8) `/api/pattern/bot` and `/api/pattern/signals` carry `nextRunAt` /
`nextRunTf` (+ `nextAt` per TF); dashboard banner shows the next scan time.
Replay panel on the dashboard ("Replay 6 older cuts"). Tests: pattern-test and
phone-server-test pass.
Widget v3.25 (183,947 bytes, sha256
7424c60d5441e2c8586c1c484e4deb92be32f1143be19286b3776b96fd303e14; build.sh
47 / 3.25, widget-layout-test 13 files 0 bad, PatternJvmTest pass; backups
`BTMMAdrWidget-v3.24-code46.bak`): (4) phone alert for a new LONG / SHORT of a
pair with a Pattern Agent widget (PatternAlerts: channel pattern_signals, one
alert per scan, signals older than 15 min are only marked seen, tap opens
/pattern); (5b) TF cell "H1 off" grey and note "bot off for H1 · tap ANALYZE
to scan now" when the bot does not scan that time frame; (6) stuck ANALYZING
fix: the busy mark saves its time (`K_BUSY_AT`) and clears after 110 s with
"AI reply timed out"; (8) hint "not financial advice · next bot scan M15
~HH:MM ET"; (9a) mini card `widget_pattern_mini.xml` when the widget is
smaller than 2x2 (`isMini`; the NSDQ widget showed 160x105 dp in the log);
(9b) Pair Chart M15 card draws entry (blue), TP (green) and SL (red) dashed
lines with labels for the latest bot M15 signal of that pair (max 48 h old,
candles type only).
**Seen:** server live checks (`/pattern`, bot view, replay), tests, build.
**Not seen:** the v3.25 widget on the phone screen (install not confirmed
yet: package still `versionCode:46` at 16:23 UTC), the phone alert popup, the
mini card and the M15 level lines. Not financial advice.

## 2026-12-24 17:09 UTC — Pattern Agent capabilities + rule set infographic

User request (17:02 UTC): "regenerate a picture demonstrating about capabilities
and rule set". New drawing `shots/pattern_agent_capabilities_rules.png` (1800 x 2905, 667416 bytes,
sha256 `63794dac3707dfc4...`) from new `btmm_desk/tools/mock_pattern_agent_infographic.py`
(PIL, DejaVu fonts, app / dashboard palette; drawing only, not a phone
screenshot). Source of truth: `alerts/pattern_library.mjs` +
`alerts/pattern_agent.mjs` (v3.25).

- **Left column — Capabilities:** auto bot (pairs of the Pattern Agent widgets,
  max 12; M15 / H1 / H8; side filter Buy + sell / Buy only / Sell only; next
  scan time; 120 AI scans per hour; failed scan marks the bar); on demand
  (ANALYZE on the widget, "Scan enabled now", "Replay 6 older cuts" 8 / 20 /
  32 / 44 / 56 / 68 bars back, nothing saved); `/pattern` dashboard (main
  table, open scans with live pips / progress / bars left, scan history last
  20, record, lessons); widget + phone (table card, small card under 162 x
  174 dp, phone alert for a new LONG / SHORT max 15 min old, Pair Chart M15
  Entry / TP / SL lines for the latest bot M15 signal max 48 h, candles chart
  only); grades + weekly coach; limits (research only, no orders, no position
  sizes, shapes are study notes); card examples (LONG, SHORT, NO SETUP,
  ERROR, OFF / BUSY); good to know (closed candles only, pairs follow
  widgets, settings keep signals, alert age, shared budget).
- **Right column — Rule set:** what it sees (last 72 closed candles, live mid,
  week / month boxes, Asia box 00:00-07:00 UTC on M15, ADR 14, day open,
  24-bar swings); all 18 library shapes with direction tags and core reads
  (TYP1, TYP2, Box trade / Trap / Stop hunt, W / M second leg); must-pass
  checks (LONG needs SL < live < TP, SHORT needs TP < live < SL; TP / SL in
  the 72-bar range +- 3x; from inside the chart; prob 50-95; 5 valid forecast
  candles, start within 1 range of live, end nearer TP than SL; one retry,
  else ERROR; NONE cases); shown probability formula
  `(6 x AI prob + 100 x TP-first) / (6 + graded)`, own record from 3 graded,
  below 50 % or 6+ graded with hit rate 50 % or less -> NO SETUP, clamp
  50-95 %; grading (TP / SL first, both -> SL; 96 M15 / 24 H1 / 24 H8 bars;
  NONE; OPEN; NODATA after 2 days; forecast score after 5 bars); weekly coach
  (Sunday 10:00 UTC+, 5+ new graded, max 6 lessons of 100 chars or less,
  text only).
- **Bottom band:** one scan step by step (1 Trigger -> 2 Brief -> 3 AI answer
  -> 4 Checks -> 5 Filter + blend -> 6 Output -> 7 Grade + coach). Footer:
  research only, not financial advice.
- **Checked:** viewed the PNG (text fits, both columns end level, no clipped
  cells). No server, app or test change. Not financial advice.

## 2026-12-25 16:45 UTC — Weekly coach review: local fallback

Missing-list item 8 (local AI scope): the weekly review was skipped while
Gemini quota was out. Now:

- `runPatternReview(env, now, opts)`: `opts.local: true` runs the local
  0.8B; a Gemini quota error (HTTP 429 with quota text) also runs one local
  call; other Gemini errors keep the old lessons and never start the model.
- Local call: same review brief (record, setups, last 20 graded cases,
  current lessons), `PATTERN_REVIEW_SYSTEM_PROMPT_LOCAL` (3-4 lessons of
  20-90 chars, one setup or pair + one action), `PATTERN_REVIEW_LOCAL_SCHEMA`
  (lessons: 1-4 strings, 12-90 chars -> llama-server grammar), maxTokens
  350, `runLocalJob` memory guard and start-stop. `sanitizeLessons` still
  caps 6 lessons / 100 chars and dedupes.
- `pattern_lessons` doc adds `model` (`gemini-...` or
  `local:qwen3.5-0.8b`); the `patternBotState` lessons view and the
  `/pattern` "Last review" line show it; the `phone_server` review log line
  ends with ` [local]` for a local review.
- `maybePatternReview`: when `ai_state.quotaOut` is true and the review is
  due, the tick runs the local review (Gemini is not called). A failed
  local review waits `PATTERN_REVIEW_LOCAL_RETRY_SEC` (1,800 s) before
  another try (`local review retry later`).
- Tests: `pattern-test.mjs` 286 checks (16 new), `local-ai-test.mjs` 61,
  `phone-server-test.mjs` 86 pass.
- Phone: scripts deployed 16:39-16:45 UTC (backup
  `~/local-ai/backup-before-review/`), `sv restart btmmhack-server` pid
  22712. Live test `termux-link/phone/local-ai-review-test.mjs` on a kv copy
  (fake Gemini 429): 48.45 s, 4 usable lessons, model stopped after.
  Not seen live: a real quota-out Sunday tick; the dashboard model tag on
  screen. Not financial advice.

## 2026-12-25 17:40 UTC — AI engine modes, slow local auto, Gemini quota phone alert

Missing-list items 9 and 10.

- Settings (`pattern_bot.settings`): `aiMode` in `auto` (default) | `gemini`
  | `local` (`patternAiMode`, valid from `setPatternSettings`), `localAuto`
  boolean (default false). `normalizePatternSettings` defaults both.
- Engine behaviour:
  - `auto`: Gemini scans; on quota out, automatic Gemini scans pause, the
    30-min probe runs, manual ANALYZE and the weekly review use the local
    model; slow local auto may run instead of the paused Gemini scan.
  - `gemini`: Gemini only. No local fallback for ANALYZE or the review
    (Gemini 429 on the review returns an error saying the local backup is
    off; the tick skips the review while `quotaOut`). Slow local auto never
    runs. The probe still runs, force ("Scan enabled now") tries Gemini.
  - `local`: no Gemini calls for Pattern Agent. ANALYZE and weekly review
    use the local model (review with no Gemini key), no probe. Force starts
    one background local M15 scan (`pickLocalForcePlan`) and `/api/pattern/run`
    returns `scan.localAuto` + logs `pattern scan now: local scan started`.
    Replay is disabled on `/pattern`.
  - `/api/pattern/analyze`: `wantLocal = local:true || aiMode === "local" ||
    (aiMode === "auto" && ai_state.quotaOut)`.
- Slow local auto (`patternLocalAutoPlan`, `slowLocalPass`,
  `startSlowLocalScan`, `runLocalAutoScan`): M15 only; first 2 pairs of the
  widget list; one local job at a time (`localAutoBusy`), background, the
  tick returns at once; gap `PATTERN_LOCAL_AUTO_GAP_SEC` 1,200 s; night
  window 22:00-07:00 ET (`patternInLocalAutoWindow`); charging only
  (`phoneCharging` -> `termux-battery-status` JSON status CHARGING / FULL,
  cached 60 s, error = not charging); at most `PATTERN_LOCAL_AUTO_MAX_DAY`
  18 per ET day; scan bar marks make the next pick rotate between the 2
  pairs. KV `pattern_local_auto` `{day,count,lastAt,lastKey}`; logs
  `pattern <pair> M15 ok|FAIL ... [local]`; failed local scan marks the bar
  and adds an ERROR row; `patternBotState.localAuto` in `/api/pattern/bot`.
- Quota alert (`maybeQuotaAlert`, `quotaAlertBody`, called from
  `phone_server.mjs` `maybePattern`): one `state.alerts` record per
  quota-out episode `{ id: "ai-quota-<quotaAt>", type: "ai", t, title:
  "BTMMHACK · Gemini quota out", body }`; body per AI engine / slow local
  auto; once per episode via new `ai_state.quotaAlertAt`; `noteGeminiFail`
  keeps `quotaAt` while already out; muted (no notification) when all three
  alert switches are off or (without switches) legacy `alerts_off` is off;
  skipped when there is no `state`. `termux-client.mjs` v1.4 accepts
  `type === "ai"` in `alertTitle` / `alertBody`.
- `/pattern`: AI engine buttons, Slow local auto switch, PAUSED pill,
  banners for Local only / quota out with and without slow local auto /
  Gemini only, run note and Scan now message for Local only.
- Tests: `pattern-test.mjs` 341, `local-ai-test.mjs` 64,
  `phone-server-test.mjs` 86, `box-test.mjs`, `tracker-test.mjs`,
  `asia-report-test.mjs` pass. Phone 17:22-17:24 UTC: deployed
  (backups `~/local-ai/backup-before-ai-modes/`), server pid 15186, alert
  client v1.4 pid 15194; alert-client test with fake notify ok; real local
  slow auto scan on a KV copy 182.8 s, BTCUSD M15 NONE, model stopped.
  Memory guard seen on the first try (1,237 MB < 1,500 MB). Not seen live:
  a real quota-out tick / notification, a charging slow local auto tick.
  Not financial advice.

## Trade journal tied to scans (2026-12-25)

- KV `pattern_trades`: array newest first, max `PATTERN_TRADES_MAX` 500.
  `readPatternTrades` drops broken rows, fixes case, hides the exit of a
  non-closed trade and keeps unique ids.
- One trade: `{id, at, exitAt, e8, tf, side, setup, entry, stop, target,
  size, exit, result, notes, scanId, pip, pips, r, updatedAt}`. `id`
  `tr-<now>` (or `tr-<now>-<n>` on a same-second add). `at` = open time
  (log time or optional `at`), `exitAt` = close time (now when the trade
  closes, kept on later edits, cleared back to OPEN), `pip` snapshot at
  save time (linked scan pip, else the pair chart info pip of the time
  frame, else the saved pip), `pips` and `r` for WIN / LOSS / BE only
  (`pips = (exit - entry) / pip` signed by side, 1 dp; `r = pips / stop
  distance`, 2 dp).
- Validation (`parseTradeInput`): pair `A-Z0-9` 2-12, time frame M15 /
  H1 / H8, side LONG / SHORT, entry / stop / target > 0, LONG stop <
  entry < target, SHORT target < entry < stop, size empty or > 0,
  result OPEN (default) / WIN / LOSS / BE / CANCELLED, WIN / LOSS / BE
  need a positive exit (WIN on the right side of entry, LOSS on the
  wrong side), OPEN / CANCELLED store no exit, setup max 80 chars, notes
  max 400 chars, scan id optional and `[A-Za-z0-9_-]{1,60}`.
- `patternTradeStats`: total, open, win, loss, be, cancelled, closed,
  winRate = WIN / (WIN + LOSS) (null when none), pips (sum over closed
  trades with pips), avgR (closed trades with R).
- `patternTradesView(env, now, scansArg)`: `{trades, stats, scanChoices}`;
  each trade gets `scan`: light summary `{id, at, e8, tf, bias, prob,
  setup}` of the linked scan or null; `scanChoices` = newest 25 scans
  with bias LONG or SHORT. `patternBotState` now carries `trades`,
  `tradeStats`, `scanChoices`.
- Routes (`phone_server.mjs`): GET `/api/pattern/trades` -> `{ok, trades,
  stats, scanChoices}` (the GET pattern-bot block takes only non-POST
  `/api/pattern/trades`; POST falls through); POST `/api/pattern/trades`
  (no id = add, id = update) and POST `/api/pattern/trades/delete` ->
  200 `{trade, ...patternBotState}` or 400 `{error}`; log `pattern trade
  added|updated|deleted <id>: <pair> <tf> <side> <result>`.
- `/pattern` (`pattern_page.mjs`): "Trade journal: real trades" section
  after Open scans: form (pair + datalist, time frame, side, result,
  entry, stop, target, size, exit enabled only for WIN / LOSS / BE,
  setup + datalist, scan picker filling pair / time frame / side /
  setup, notes, Save / Cancel), tiles (total, open, closed, win rate,
  pips, avg R), table TIME ET | PAIR | TF | SIDE | SETUP | ENTRY | STOP
  | TARGET | SIZE | EXIT | RESULT | PIPS | R | SCAN | NOTES | EDIT with
  Edit (fills the form) and Delete (one confirm); pips and R cells are
  green / red by sign; the linked scan cell shows pair, TF and bias.
- Tests: `pattern-test.mjs` 374 (33 new), `local-ai-test.mjs` 64,
  `phone-server-test.mjs` 86, `box-test.mjs`, `tracker-test.mjs`,
  `asia-report-test.mjs`; inline page script `node --check`.
- Phone 2026-12-25 17:58-17:59 UTC: deployed (backups
  `~/local-ai/backup-before-trade-journal/`), sha256 `pattern_agent.mjs`
  4c7b58d5..., `pattern_page.mjs` 9e1c5614..., `phone_server.mjs`
  027bda07..., `node --check` ok, server pid 3137, `/health` ok;
  `~/local-ai/trade-journal-test.mjs` (sha256 a4a87d4c...) USABLE true
  on a KV copy (linked live scan `SP-1798133402` SP M15 LONG 72%: add
  open, close WIN at target +40 pips R 2, view + linked scan + stats,
  bot state, delete); live GET `/api/pattern/trades` 200 (0 trades, 8
  scan choices), live `/pattern` 200 bytes 54,955 with the journal form,
  live `pattern_trades` untouched (0 trades).
- Not seen live: the journal page in a browser (page JS syntax-checked
  only; the local capture page was blocked in the cloud browser), a
  trade added / edited / deleted from the real `/pattern` form against
  the live server, a real trade row on the phone screen. Not financial
  advice.

## Daily Gemini call soft cap (2026-12-25)

Missing-list item 11 (the AI must not burn the Gemini quota in one day).
Server only; no new setting, no APK change.

- `local_ai.mjs`: `GEMINI_DAY_CAP = 400`; `geminiDayCalls(ai, now)` = 0
  unless `ai.day` is the UTC day of `now`, else `ai.geminiCalls`;
  `geminiDayCapped(ai, now, cap = GEMINI_DAY_CAP)` = calls >= cap. The
  count is the existing `ai_state.geminiCalls` / `ai_state.day` counter
  (`noteGeminiOk`, one per successful Gemini call, resets on the first
  call of a new UTC day). At the cap the code does not call
  `noteGeminiFail`, so `quotaOut` stays false and no `ai` alert is sent.
  `aiStateView` adds `geminiCap: 400` and `geminiCapped`; it keeps
  `geminiCallsToday` (now from `geminiDayCalls`).
- `pattern_agent.mjs`:
  - `runPatternAgent`: if Gemini would be used and `geminiDayCapped` ->
    `{ok: false, status: 429, error: "Daily AI cap reached (400 calls
    today): no more model calls until 00:00 UTC."}` before any fetch
    (also when `quotaOut` is true). `local: true` is not affected. The
    message has no "gemini" / "busy" word, so the widget error line
    shows its default text.
  - `runPatternReview`: same 429 error before any Gemini or local call
    when `local` is not true.
  - `runPatternReplay`: same 429 error before any Gemini call.
  - `maybePatternReview`: when due and capped: Auto -> run the local
    review (`local: true`); Gemini only -> `{ok: true, skipped: true,
    reason: "gemini daily cap reached"}`.
  - `patternLocalAutoPlan`: `ai.geminiCapped === true` makes Gemini
    unusable for the slow local plan (like quota out).
  - `maybePatternBot`: capped (and not `quotaOut`) -> Auto scans pause
    with `reason: "gemini daily cap reached"`, no bar marked, no history
    row, no probe; `quotaOut` still gives `gemini quota out`. Force:
    Auto -> one slow local M15 scan in the background via new helper
    `localForceScan` (also used by Local only force), `reason: "local
    scan started: <pair> M15"`; Gemini only -> skipped `gemini daily cap
    reached`. In the Auto pass loop, `aiCapped` + `pauseCheck()` stop the
    pass at the cap after a successful or failed scan without marking
    the bars ERROR.
  - `patternBotState.ai` carries `geminiCap` and `geminiCapped`.
- `phone_server.mjs`: POST `/api/pattern/analyze`: Auto +
  `geminiDayCapped` -> `wantLocal = true` (local scan); Gemini only ->
  the 429 error from `runPatternAgent`; the FAIL log line carries the
  cap message.
- `asia_report.mjs`: when `geminiDayCapped` at report time: no Gemini
  call, no `noteGeminiFail`, `gemErr = "Daily AI cap reached (400 calls
  today): no Gemini call"`, one local backup call (rule values kept if
  the local model fails).
- `pattern_page.mjs`: AI engine note "daily soft cap of 400 Gemini calls
  per UTC day", replay note "daily Gemini cap is reached", info line
  `Gemini calls today N/400` and `daily cap reached`, banners for Auto
  (slow local model) and Gemini only (paused until 00:00 UTC), run note
  for Auto + capped, replay button disabled when capped.
- Tests: `pattern-test.mjs` 394 (20 new), `local-ai-test.mjs` 72 (8
  new), `asia-report-test.mjs` 115 (2 new), `phone-server-test.mjs`
  86, `box-test.mjs`, `tracker-test.mjs`; inline page script
  `node --check`.
- Phone 2026-12-25 18:55-18:56 UTC: deployed (backups
  `~/local-ai/backup-before-gemini-cap/`), sha256 `local_ai.mjs`
  4e264ac9..., `pattern_agent.mjs` c6163db1..., `phone_server.mjs`
  42a5f2d9..., `asia_report.mjs` ce1d9c7e..., `pattern_page.mjs`
  1614695a..., `node --check` ok, server pid 28488, `/health` ok;
  `~/local-ai/gemini-cap-test.mjs` (sha256 fbb6bee7...) USABLE true on
  a KV copy at 400 calls: `runPatternAgent` 429 (0 Gemini calls),
  `maybePatternBot` skipped `gemini daily cap reached` (0 calls),
  `runPatternReplay` 429 (0 calls), `quotaOut` false, `failStreak` 0,
  day and count kept; live GET `/api/pattern/bot` `ai.geminiCap` 400,
  `geminiCapped` false, `geminiCallsToday` 19, live `/pattern` 200 bytes
  56,966 with the cap notes, live `ai_state` untouched.
- Not seen live: the cap reached on the phone, the real 00:00 UTC
  reset, a real local scan from the Auto + capped "Scan enabled now"
  path, the new `/pattern` banners and counter in a browser (page JS
  syntax-checked only). Not financial advice.
