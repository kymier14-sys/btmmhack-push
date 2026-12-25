# BTMMHACK

Tools for the BTMM 3x ADR market study. One Android app holds every widget.
One small server on the phone serves every page and API. Research only: no
orders, no trades, no bot. (The NSDQ demo bot project was cancelled on
2026-12-23.) Not financial advice.

## What is in this repository

| Folder | What it holds |
| --- | --- |
| `android/btmm-adr-widget/` | **The app** (`com.btmmhack.adrwidget`, "BTMM 3x ADR", v3.21). Seven home screen widgets in one app: **3x ADR Dashboard**, **2 Page Dashboard** (alerts / tracker), **Pair Chart**, **High/Low Break**, **Pattern Agent** (AI H1 pattern read + self-taught record), **News Releases** and **Trade Plan**. Builds with `build.sh` (no Gradle: JDK 17 + Android SDK 34 + build-tools 34.0.0). |
| `android/archive/btmm-bot-widget/` | The old separate "BTMM Bot Status" app (`com.btmmhack.botwidget`, v1.4). Bot project cancelled 2026-12-23; kept for history only. |
| `alerts/` | The **phone server** (Node 24, Termux): `phone_server.mjs` runs the unchanged worker code (`worker.mjs`, `adr_tracker.mjs`, `pair_alerts.mjs`, `pair_chart.mjs`, `news_calendar.mjs`, `ui_fx.mjs`, `box_alert.mjs`, `asia_report.mjs`, `trade_plan.mjs`, `pattern_agent.mjs`, `pattern_library.mjs`, `local_ai.mjs`): Pair Chart alerts, 3x ADR tracker, pair charts, news calendar, box paper record, daily Asia report, Trade Plan (a live mirror of the PROP FUNDING TRADE PLAN block of `TradePlan.xlsx`, scaled to the linked E8 balance + automatic E8 trade log), Pattern Agent (`POST /api/pattern/analyze`: one Gemini read of the H1 chart, scan log, grading and weekly coach review). Tests: `test.mjs`, `pair-alerts-test.mjs`, `news-test.mjs`, `chart-test.mjs`, `tracker-test.mjs`, `box-test.mjs`, `asia-report-test.mjs`, `trade-plan-test.mjs`, `pattern-test.mjs`, `local-ai-test.mjs`, `widget-layout-test.mjs` (no plain `<View>` in widget layouts), `test-e2e.mjs`, `phone-server-test.mjs`. Client for the phone: `termux-client.mjs`. `README.md` is the full build and change log. |
| `termux-link/` | The link between the work machine and the phone (Tailscale + SSH), the phone-side installers (`phone/`) and the upload scripts (`vm/`). `README.md` is the log; `STATUS.txt` the latest state. |
| `btmm_desk/` | The desk: `scripts/` (28 Python research scripts, 2 Node scripts, 1 Pine indicator; NSDQ box research only, no bot), `out/` (reports and result files), `trades/` (forward-test files), `desk_state.json` (running state and change log), `README.md` (full research log). |
| `shots/` | Screenshots and mock previews used in the docs. |

## How it works

```
 Android phone (Termux, Node 24)                       Android app (same phone)
 +---------------------------------------------+       +------------------------------+
 | btmmhack-server  (runsv service, port 8787) | <---- | 7 widgets + AdrStatusService |
 |   worker code: 2-minute tick -> E8 candles  |  HTTP | (fetch every 30 s from        |
 |   state: kv.json                            | 127.0 |  http://127.0.0.1:8787)      |
 |   pages: / /tracker /news /box /asia /tp    | .0.0  +------------------------------+
 |   API: /api/*                               |
 | btmmhack-alertclient  -> Android notifications (Pair Chart leg A / leg B)
 +---------------------------------------------+
```

- The server started as a Cloudflare Worker. On 2026-12-23 it moved to the
  phone (Termux service `btmmhack-server`) because of the Cloudflare free-plan
  usage limits. The Worker code is unchanged; `alerts/phone_server.mjs` is a
  small adapter (KV -> `kv.json`, cron -> timer, `fetch` -> Node `http`).
- The widgets call `http://127.0.0.1:8787` on the phone. From another device
  on the same tailnet the pages are at `http://100.76.87.66:8787`.
- All schedules, page and widget times, alerts and logs use **Eastern Time**
  (ET, `America/New_York`): the Asia report runs at 03:30 ET and its grade at
  15:00 ET. Market-data math stays on UTC days (Pair Chart boxes and the M15
  alert start at 07:00 UTC).
- Data comes from the E8 Markets MCP API (read-only calls: trade history and
  the asset list; the daily call budget stays under 10,000) and the public
  ShowMyTrades economic calendar. Alerts go out through the phone's own
  notification client (`btmmhack-alertclient`); ntfy is removed.
- **Pair Chart alerts** (the one notification service): each gold box edge
  of the three Pair Chart cards (H1 last week, M15 Asia range, H8 last month)
  sends **leg A** on the first touch, waits for a **25-pip sweep**, then sends
  **leg B** when price comes back to the edge (potential second leg; it
  updates the same Android notification). Design:
  `docs/superpowers/specs/2026-12-23-notifications-design.md`. The Pair
  Chart widget also has an **M5 card** (last 2 hours of 5-minute candles,
  rolling gold box on the last 60 minutes, dashed high/low extension lines)
  and an **M1 card** (last 2 hours of 1-minute candles, gold boxes on the
  first half hour of each hour, same dashed lines); charts only, no alerts.
  Design: `docs/superpowers/specs/2026-12-23-m5-m1-cards-design.md`.

## Build the app

```sh
bash android/btmm-adr-widget/build.sh
# -> android/btmm-adr-widget/dist/BTMMAdrWidget.apk (signed, v3.21 / versionCode 43)
```

Needs Java 17 and Android SDK platform 34 + build-tools 34.0.0 (default
toolchain folder `/tmp/btmm-toolchain`, override with `BTMM_TOOLCHAIN`).

Files the build needs but this repository does **not** contain (keep them
private):

| File | Use |
| --- | --- |
| `android/btmm-adr-widget/btmm-adr-widget.jks` + `keystore.pass` | Signing key of the app. Keep it to ship updates; never share it. |
| `alerts/ui-key.txt` | UI key for the edit / test-alert / run routes. Uploaded to the phone `env` (never committed). |

## Run the phone server

Files on the phone (uploaded by `termux-link/vm/upload-phone-server.sh`):

- `~/btmmhack-server/scripts/` - `phone_server.mjs` + the nine worker modules
- `~/btmmhack-server/env` (mode 600) - secrets: `E8_API_KEY`, `UI_KEY`
  (edit key for the pages, test alerts and `/api/run`), optional
  `GEMINI_API_KEY` (daily Asia report review)
- `~/btmmhack-server/kv.json` - state (alerts, Pair Chart alert state,
  catalog, alerts switch, tracker, charts, news, Asia report)

Install / restart: `sh termux-link/vm/connect.sh u0_a349 'sh -s' < termux-link/phone/install-phone-server.sh`
(see `termux-link/README.md`). Health check: `curl http://127.0.0.1:8787/health`
on the phone. Battery for Termux must stay Unrestricted; the boot script
starts `runsvdir`, which starts every service. The Termux shell and the four
btmmhack services set `TZ="America/New_York"` (`~/.bashrc`, `~/.profile`, the
boot script and the sv `run` files). The Android system time zone is separate:
set it to Eastern in Android Settings > Date & time > Time zone (Termux
cannot change it).

Other phone services (same folder): `btmmhack-alertclient` (Termux alert
client v1.3: shows the Pair Chart leg A / leg B notifications).

## Secrets: never committed

These files exist only in the private workspace on the phone and the work
machine, and are listed in `.gitignore`:

```
alerts/ui-key.txt   android/**/keystore.pass   android/**/*.jks
~/btmmhack-server/env
```

`E8_API_KEY`, `CLOUDFLARE_API_TOKEN` and the other keys are read from the
environment (Freebuff project secrets) and never stored in this repository.
The Tailscale key in `termux-link/phone/setup.sh` is a public SSH key.

## Tests

```sh
node alerts/phone-server-test.mjs      # phone server adapter
node alerts/trade-plan-test.mjs        # Trade Plan ladder, E8 sync, routes
node alerts/pair-alerts-test.mjs       # Pair Chart alert state machine
node alerts/test.mjs                   # alert helpers
node alerts/box-test.mjs               # box sweep paper record
node alerts/asia-report-test.mjs       # Asia bias report
node alerts/news-test.mjs              # news calendar: 130 checks
node alerts/chart-test.mjs             # pair chart merge: 247 checks
node alerts/tracker-test.mjs           # 3x ADR tracker
node alerts/test-e2e.mjs               # Worker flow end to end (fake E8 feed)
```

Java chart tests (`TestChart`) run on a desktop JVM against live
`/api/charts` and `/api/tracker` replies; they are not in this repository.

## Status and history

- 2026-12-22: research scripts and backtests; 3x ADR tracker; NSDQ demo bot;
  first Android widgets.
- 2026-12-23: Pair Chart and News Releases widgets; alarm and bot pages;
  Cloudflare Worker replaced by the phone server (04:41 UTC); **v2.3** merges
  the old Bot Status app into the one app (five widgets, versionCode 14).
- 2026-12-23 (later): **Eastern Time everywhere**: all schedules, pages,
  alerts, logs and widgets use `America/New_York` (ET); Asia report 03:30 ET,
  grade 15:00 ET; phone server v1.4; **v2.4** (versionCode 15).
- 2026-12-23 (later): box sweep alerts show their sweep numbers on the home
  page (the push text stays symbol + timeframe only); the glowing outline is
  removed from the web pages and is now on the Android widgets; **v2.5**
  (versionCode 16).
- 2026-12-23 (later): **Pair Chart H1 + last week box**: `/api/charts` v3
  serves H1 candles of last week and this week with the last-week box; the
  Pair Chart widget is rebuilt as the approved H1 last-week box card; **v2.6**
  (versionCode 17).
- 2026-12-23 (later): widget glow outline uses the two logo colors (blue
  `#2BA9E0` and orange `#F15A24`); the comets are 50 % smaller and 25 %
  slower; **v2.7** (versionCode 18).
- 2026-12-23 (later): **Pair Chart time frame button**: `/api/charts` v4 adds
  the M15 Asia range card (15-minute candles of today, Asia range box) next to
  the H1 last-week box card; the H1 tag becomes a blue time frame button
  (H1 / M15, like SYNC), saved per widget; **v2.8** (versionCode 19).
- 2026-12-23 (later): **Pair Chart H8 last-month box**: `/api/charts` v5 adds
  the H8 card (8-hour candles of last month + this month, gold box around last
  month's high and low); the time frame chip now cycles H1 -> M15 -> H8;
  **v2.9** (versionCode 20).
- 2026-12-23 (later): **Pair Chart notifications + NSDQ bot cancelled**:
  the one alert service is rebuilt on the three Pair Chart cards (leg A on
  touch, 25-pip sweep, leg B on return; M15 starts at 07:00 UTC); ntfy is
  removed; the NSDQ demo bot, its services, routes, widget and FLATTEN
  command are cancelled; weekly / tracker / box / Asia pushes stop; **v3.0**
  (versionCode 21, four widgets, 2 Page Dashboard).
- 2026-12-23 (later): **Pair Chart M5 + M1 cards**: `/api/charts` v6 adds
  the M5 card (last 2 hours of 5-minute candles, rolling gold box on the last
  60 minutes, gold dashed high/low lines 5 slots right of the box) and the
  M1 card (last 2 hours of 1-minute candles, gold boxes on the first half
  hour of each hour, same dashed lines); the time frame chip now cycles
  H1 -> M15 -> H8 -> M5 -> M1; charts only, no alerts;   **v3.1**
  (versionCode 22).
- 2026-12-23 (later): **Dashboard pairs follow the Pair Chart widgets**:
  `POST /api/widget-pairs` sets the monitored pairs to the Pair Chart
  widgets on the home screen (dashboard, alerts, tracker, charts follow);
  the picker lists the full E8 catalog and stops at 12 different pairs;
  **v3.2** (versionCode 23).
- 2026-12-23 (later): **M5 card removed**: the M1 card (1-minute candles,
  half-hour boxes, dashed lines) is the only short Pair Chart card; the chip
  cycle is H1 -> M15 -> H8 -> M1 -> H1; widgets set to M5 show the M1 card;
  `/api/charts` v7 drops the 5-minute card data; **v3.3** (versionCode 24).
- 2026-12-23 (later): **Widget glow at the screen frame rate**: the outline
  animation timer follows the display refresh rate (60 Hz -> 16.67 ms,
  120 Hz -> 8.33 ms), with cached static layer, comet sprites and glow-only
  widget updates per frame; the app shows "Glow outline: target N Hz · sent
  M fps"; **v3.4** (versionCode 25).
- 2026-12-23 (later): **Glow outline removed**: the glow animation around
  the widgets is removed completely, with no replacement animation;
  **v3.5** (versionCode 26).
- 2026-12-23 (later): **Trade Plan widget + automatic E8 trade log**:
  the PROP FUNDING $500,000 plan from `TradePlan.xlsx` (17 steps of
  +0.5 %, TP 50 / 375 / 250) becomes the fifth widget, fed by a read-only E8
  sync every 10 minutes (balance, open trades, closed orders) with the full
  trade log on the `/trade-plan` page; the account chip, TP presets, SYNC
  NOW and RESET LOG work from the widget; **v3.6** (versionCode 27).
- 2026-12-23 (later): **Trade Plan title follows the account balance**: the
  widget title reads "PROP FUNDING \u00b7 $199,125" (the linked account
  balance, not the sheet's $500K); the Trade Plan account chip is 20 %
  bigger and the Pair Chart time frame button about 8 % bigger; **v3.7**
  (versionCode 28).
- 2026-12-24: **Trade Plan widget is an exact mirror of the sheet block**:
  the widget shows the PROP FUNDING TRADE PLAN block of `TradePlan.xlsx` as
  it is, scaled to the account balance: sheet title, DEPOSIT and CHANGE
  cells, blue TP row with the sheet labels, and the 17 rows (month mark
  1MONTH / 2MONTH, STEP, BALANCE, PROFIT, lots TP1 / TP2 / TP3) with the
  sheet precision; the current row is blue, done rows are dim; 4x6 default
  shows all 17 rows; **v3.8** (versionCode 29).
- 2026-12-24 (later): **M1-only change reverted on the Pair Chart widgets**
  (user: the candles are too big): the M5 (5-minute) card and the chip
  cycle H1 → M15 → H8 → M5 → M1 → H1 are back; server `/api/charts` is
  wire v6 again (`alerts/pair_chart.mjs` = v6 backup,
  `CHARTS_WIRE_VERSION` 6, `SHORT_CHART_VERSION` 1, backfill resolution
  5 + 1). **Trade Plan widget polish**: JSON `null` is now clean text
  (month column blank, no "sync error: null" line) and each row has a
  horizontal separator line like the sheet; **v3.9** (versionCode 30).
- 2026-12-24 00:55 UTC: **M15 Asia range card and M1 1-minute card rebuilt**
  on the Pair Chart widget (no server change): the M15 card is a fixed
  96-slot UTC-day 15-minute chart with the gold Asia range box over
  00:00-07:00 UTC (ET labels 19:00 / 3 h / 19:00), and the M1 card is
  1-minute candles with gold 30-minute boxes (HH:00-HH:30 UTC), 30 MIN
  tags and dashed high/low extension lines; the time frame pref now stores
  labels, so the old 1-minute widget shows the M1 card again; **v3.10**
  (versionCode 31).
- 2026-12-24 01:15 UTC: **News Releases widget**: every release time now
  carries the Eastern Time zone label (EST in winter, EDT in summer), and
  the Eastern Time day is fixed (19:00-24:00 ET used the next ET day, which
  dropped day names and made the TODAY window a day too long); the /news
  page TODAY end is fixed the same way; **v3.11** (versionCode 32).
- 2026-12-24 01:20 UTC: **M15 card rebuilt** as the last 2 hours of
  15-minute candles (8 candles + 5 extension slots) with the gold Asia range
  box where it falls in the window — not a whole-day chart; the span chip
  shows "2 hours"; **v3.12** (versionCode 33).
- 2026-12-24 01:36 UTC: M15 window preview mockups (no app change) — one rolling
  15-minute chart with yesterday's closed Asia box and today's forming Asia
  box, in 24 h / 30 h / 36 h / 48 h window sizes
  (`shots/preview_pair_m15_mock_compare.png`); backup only, the card stays
  v3.12.
- 2026-12-24 01:52 UTC: **Pair Chart live price on all cards**: dashed blue live price
  line removed, blue dot kept, live spread ("spread 0.6") under the live
  price (E8 terminal bid/ask via the phone server), LIVE chip breathes;
  **v3.13** (versionCode 34).
- 2026-12-24 02:06 UTC: **M15 and M5 Pair Chart cards removed**: the time
  frame chip now cycles H1 -> H8 -> M1, saved M15 widgets show H1 and saved
  M5 widgets show M1; the server serves wire v7 with only the H1, H8 and M1
  cards; **v3.14** (versionCode 35).
- 2026-12-24 02:48 UTC: **High/Low Break widget v1** (chart only, no alerts):
  new home-screen widget "High/Low Break" next to Pair Chart — 5-minute
  candles of the previous + current high/low period, two solid black previous
  high/low lines to 5 bars right of the newest candle with "H" / "L" labels
  (Line Offset 5), blue chip cycles the high/low time frame 15m -> H1 -> 4h,
  grey chip "5m"; server wire v8 adds `hlFrom` / `hl5` / `hl5UpdatedAt`
  (rolling 12-hour 5-minute buffer `st.hl5charts`); **v3.15** (versionCode 36).
- 2026-12-24 02:55 UTC: **90-minute vertical lines on the High/Low Break
  chart**: second indicator from the user's other platform — solid black lines
  (width 1) at 9:00 New York time and every 90 minutes around the clock
  (24 h, DST aware), behind the candles and inside the candle window; mini
  card too; no server change; **v3.16** (versionCode 37).
- 2026-12-24 03:55 UTC: **Chart type panel + 100-200 objects + dense 12 h
  High/Low Break Candles**: bottom panel on the High/Low Break and Pair
  Chart cards — blue button cycles Candles -> Renko -> Range -> P&F, `◀ 25 ▶`
  pips stepper (hidden on Candles), auto size picks about 150 bricks / bars /
  boxes; the High/Low Break Candles chart now shows the newest 12 h (up to
  144 five-minute candles) with 3-hour ET grid; server `hl5View` sends the
  12-hour rows (wire stays v8); new `ChartTypes.java`, `AltChartDraw.java`;
  **v3.17** (versionCode 38).
- 2026-12-24 04:50 UTC: **M15 Asia range card back on the Pair Chart**
  (the window the user picked from the mockups: 48 hours = 192 fifteen-minute
  candles): one rolling 15-minute chart with the Asia range boxes (UTC day
  00:00-07:00 = 19:00-02:00 ET) — today's forming box (dashed gold high / low
  lines to the right edge + gold H / L on the axis), the previous full box
  (H / L plates inside), an older clipped box; ASIA tag above every box;
  6-hour ET dotted grid with the ET date in bold; chip cycle H1 -> M15 -> H8
  -> M1; server keeps a rolling 58-hour 15-minute buffer (`st.m15charts`, E8
  resolution 15 full fetch on the first run / after a 7-minute gap, 1m bars
  merged into 15-minute buckets; wire stays v8, optional fields `m15`,
  `m15From`, `m15UpdatedAt`, `m15: 900`); **v3.18** (versionCode 39). Previews:
  `shots/preview_pair_m15_48h.png`, `_gbpjpy.png`, `_renko.png`.
- 2026-12-24 05:09 UTC: **Widgets grey after v3.18 — diagnostics build v3.19**
  (versionCode 40): a failed widget now shows a `Chart error …` card instead of a
  grey placeholder; the app reports widget update errors and `chart.ok` lines to
  the phone server (`POST /api/client-log`, loopback only, written to
  `server.log`); `BootReceiver` now also handles `MY_PACKAGE_REPLACED` and
  redraws all widgets right after an app update. APK: 150,147 B, sha256
  `221cd39d…5708`. Waiting for the user to tap Update; cause not yet known.
- 2026-12-24 05:44 UTC: **Reverted the widget app to v3.16 after the grey
  widgets**. Diagnostics build v3.19 (installed 05:28:35 UTC) reported
  `chart.ok<id>` for all 19 Pair Chart widgets and `hl.ok` for the High/Low
  Break widgets, with zero exceptions: the app updates every widget, but the
  One UI 9 (Android 17) launcher stays on its grey loading placeholder. The
  user asked to go back before the Renko / Range / P&F panel (v3.17) and the
  M15 Asia card (v3.18), and to put the chart feature in a separate app. The
  phone now gets the v3.16 code with only `versionCode` raised 37 -> 41
  (`android/btmm-adr-widget/dist/BTMMAdrWidget-v3.16-code41.apk`, 129,550 B,
  sha256 `c8ff7ae3…4ebb`, same key, dex and resources unchanged, v2 + v3
  signed) so it installs as an update and keeps the widgets and prefs; copied
  to both phone paths (v3.19 kept as `.bak-v319`), `termux-open` sent; the
  user must tap Update; not yet seen on the phone whether the widgets load.
  Source stays at v3.19 for the separate chart-type app.
- 2026-12-24 05:46 UTC: **Test weekly alert sent to the phone**
  (`POST /api/test-alert {"tool":"all"}` on 127.0.0.1:8787): two test alerts,
  "Pair Chart · TEST H1" leg A (touched last week high 1.3000. Price 1.3005.)
  and leg B (back after a 31-pip sweep. Price 1.3002.); the alert client
  logged `ALERT` for both (notifications sent at 05:46:35 and 05:46:38 UTC);
  alerts ON, `/api/status` shows 8 alerts.
- 2026-12-24 05:58 UTC: **Pattern Agent widget — first mockups (not built)**
  for the user's separate "pattern recognition" widget: a live agent on a
  blue `✦ ANALYZE CHART` button; one tap scans the chart, names the setup
  (e.g. `W · second leg`), rates the probability (72%), draws the next 5
  candles as dashed ghost candles with a green TP zone and a red SL line.
  3 layouts: A verdict strip (recommended), B dark agent panel, C split card;
  states + 2x2 mini cards: `shots/preview_pattern_agent_options.png`,
  `shots/preview_pattern_agent_states.png`; generator
  `btmm_desk/tools/mock_pattern_agent.py` (live H1 data). Waiting for the
  user to pick a layout before any build.
- 2026-12-24 10:35 UTC: **Pattern Agent widget — Option A picked; 2x2 mini
  card = same as the 4x4 card** (mockups only, not built). User picked
  Option A (verdict strip) and asked that the small card shows the same
  content. `render_mini()` is now `render_A()` scaled to half size: same
  header, chart, ghost forecast, TP zone, SL line, W/M mark, verdict strip,
  note line and ANALYZE button. Updated: `shots/preview_pattern_agent_states.png`,
  `shots/preview_pattern_agent_mini_long.png`, `_mini_short.png`,
  `_mini_ready.png`, cards regenerated on live data 10:32 UTC (GBP/USD
  1.27675, TP +45.5 pips, SL -25.5 pips). Open: engine (AI model vs rule
  engine vs both) and forecast length.
- 2026-12-24 11:30 UTC: **Pattern Agent widget — design doc for approval**
  (not built). User picked the trained AI model (Gemini, the same model as
  the Asia report) and confirmed the forecast: next 5 H1 candles + TP / SL.
  Design: `docs/superpowers/specs/2026-12-24-pattern-agent-widget-design.md`
  — phone route `POST /api/pattern/analyze` in `alerts/pattern_agent.mjs`,
  new "Pattern Agent" widget (Option A; 2x2 = the same card at half size)
  in the next app build. Waiting for approval before any build.
- 2026-12-24 11:40 UTC: **Pattern Agent widget — self-taught loop added to
  the design** (not built). User asked for a self-taught robot that learns
  the channel's unique setups. Design doc now has: pattern library from
  the 219 marked screenshots (`btmm_desk/data/pattern_library.json`),
  every scan saved and graded with real H1 candles (TP first / SL first),
  the real record blended into the shown probability (`record 6/9` label
  on the card), and a weekly "coach" review that writes max 6 short
  lessons into the next briefs. A trained model comes later, at 300+
  graded scans. Mockups regenerated with the record label. Waiting for
  approval before any build.
- 2026-12-24 12:20 UTC: **Pattern Agent widget v3.20 (versionCode 42) +
  self-taught loop built and deployed.** New widget: one tap on ANALYZE
  sends `POST /api/pattern/analyze` to the phone server (v2.1, loopback,
  no key on the phone); Gemini reads the last 72 H1 candles + the pattern
  library and returns bias, setup, probability, TP / SL, 5 forecast
  candles and a note; the card draws the scan candles, the ghost forecast,
  the TP band, the SL line, the W / M mark and the verdict strip with the
  `probability · record a/b` label; the result stays until ANALYZE AGAIN.
  Self-taught loop: only LONG / SHORT scans are saved in KV
  `pattern_scans`; the 2-minute tick grades them with real H1 candles
  (TP / SL, same candle = SL, 24 bars, NODATA after 2 days); the shown
  probability is blended with the real record; a Sunday coach review
  (>= 10:00 UTC, 5+ new graded scans) writes max 6 lessons into the next
  briefs. Tests: `alerts/pattern-test.mjs` and the JVM `PatternJvmTest`
  pass. Live loopback scans (GBPUSD, GBPJPY, XAUUSD) all returned NONE
  at 07:18-07:19 ET. APK copied to the phone, installer open; the
  widget on screen, a live LONG / SHORT card, grading and the Sunday
  review are not seen yet. Not financial advice.
- 2026-12-24 12:40 UTC: **Widget blank-screen fix: app v3.21 (versionCode
  43).** The dark blank cards since v3.17 came from plain `<View>`
  elements in widget layouts. RemoteViews inflates only `@RemoteView`
  classes and `android.view.View` is not one, so the launcher failed to
  inflate the card and showed its placeholder, while the app log still
  said `ok`. `widget_chart.xml` (spacer in the v3.17 bottom panel) broke
  all Pair Chart and High/Low Break cards; `widget_news_mini.xml` and
  `widget_trade_plan_row.xml` had the same fault. All three now use
  `FrameLayout`; new guard test `alerts/widget-layout-test.mjs` (12
  layouts, 0 bad tags). Installed on the phone at 12:39 UTC (versionCode 43);
  the cards on the home screen are not seen yet. Not financial advice.
- 2026-12-24 13:24 UTC: **Pattern Agent bot: own dashboard, multi-time-frame
  (M15 / H1 / H8), side filter; M15 is the default; Asia range alerts
  removed.** `/pattern` dashboard (time frame switches M15 / H1 / H8, buy +
  sell / buy only / sell only, Scan enabled now, pairs + latest signal,
  record per time frame and setup, recent graded, lessons); the bot (2-min
  tick, KV `pattern_bot`) scans the pairs of the Pattern Agent widgets once
  per closed candle of each enabled time frame and keeps the latest signal
  per pair + time frame; the widget gets a tappable time frame chip (M15
  default) and shows the bot's latest signal; its pairs follow the home
  screen widgets (POST /api/pattern/pairs). Pair Chart alerts now fire only
  on the H1 last-week and H8 last-month boxes; the M15 Asia range card is
  charts only. App v3.22 (versionCode 44, sha256 `c36661a3...18a6`) built and deployed
  to the phone at 14:56-15:01 UTC: server scripts live (pid 3514,
  `/pattern` 200, bot per-scan log lines + one-pass guard added after the
  live check), app versionCode 44 installed; live bot run on GBPUSD:
  M15 NONE, H1 LONG, H8 LONG (pairs cleared after the test). No Pattern
  Agent widget is on the home screen yet, so the bot waits for one. Tests: `pattern-test` 184 pass, `pair-alerts-test`, `test`,
  `phone-server-test`, `chart-test`, `widget-layout-test`, `PatternJvmTest`
  pass. Not financial advice.
- 2026-12-24 15:15 UTC: **Pattern Agent v3.22 preview + live widget
  fixes.** Preview rendering `shots/preview_pattern_agent_v322_m15.png`
  (M15 chip, real M15 candles; not a phone screenshot: Termux screencap
  fails on Android 14). Live from the SP home screen widget: pairs
  sync works, chip cycles to H8, bot scanned SP. SP H1/H8 failed the
  reply checks because live was far from the last closed H8 candle ->
  added one retry with the check error and the rule "live is the price
  now; target behind live -> NONE". After deploy: SP M15/H1/H8 all
  NONE, 3 scans, 0 failed. Not financial advice.
- 2026-12-24 15:25 UTC: **Pattern Agent widget v3.23 (versionCode 45):
  button card, no chart.** Three time frame buttons M15 (default) / H1 /
  H8 select the time frame; the blue button "✦ ANALYZE M15" scans
  that pair + time frame right then and the result panel shows the
  assessment (bias chip, setup, probability, note with TP / SL; or NO
  SETUP). Tap the result panel opens `/pattern`. The Asia box stays on
  the Pair Chart M15 card. Preview drawing
  `shots/preview_pattern_agent_v323_buttons.png`; APK sha256
  `07e16bb2...60e8`, installed (versionCode 45); the old SP Pattern
  widget was removed, so add a new Pattern Agent widget to see it.
  Not financial advice.
- 2026-12-24 15:40 UTC: **`/pattern` dashboard in the tracker Market
  Maker table style.** Gold header cells, blue SYMBOL / TF / SCAN
  cells, green LONG / red SHORT / grey NO SETUP; one row for each pair
  and time frame (SYMBOL | TF | BIAS | SETUP | PROB | RECORD | SCAN ET
  | NOTE), tables scroll sideways inside the panel. Settings, Record
  tiles, By time frame, By setup, Recent graded scans, Coach lessons
  and a legend on where the bot scans and what the box is. Live on
  the phone (`pattern_page.mjs` sha256 `49f71987...61b6`); browser
  screenshots `shots/dashboard_pattern_v323_wide.png` and
  `shots/dashboard_pattern_v323_phone.png`. The v3.23 button card
  was seen live (widget NSDQ: TF scan NONE on M15 and H1, bot run 1
  scan, 0 failed at 10:30 ET). Not financial advice.
- 2026-12-24 15:56 UTC: **Pattern Agent widget v3.24 (versionCode 46):
  Market Maker table style.** Dark table, gold header cells (SYMBOL |
  TF | BIAS | PROB | RECORD), blue SYMBOL cell, green LONG / red SHORT /
  grey NO SETUP, blue TF and PROB, bright blue ANALYZE, gold NOTE label
  with the note cell. Same behaviour: TF cells select M15 (default) /
  H1 / H8, ANALYZE scans that pair + time frame at once, tap the table
  opens `/pattern`. Preview drawing
  `shots/preview_pattern_agent_v324_table.png`; APK sha256
  `8c92625c...4085`, installed (versionCode 46); widget 291 NSDQ redrew
  with the new layout (log `pat.ok291`). Not financial advice.
- 2026-12-24 16:25 UTC: Pattern Agent follow-ups: dashboard Replay test + Open scans + scan history + next scan time, NONE reason + Asia box in the M15 brief (server live); widget v3.25 (code 47): alert for new LONG / SHORT of widget pairs, "H1 off" cell, stuck ANALYZING timeout, hint with next bot scan time, mini card under 2x2, entry / TP / SL lines on the Pair Chart M15 card. Not financial advice.
- 2026-12-24 17:10 UTC: Pattern Agent capabilities + rule set infographic
  `shots/pattern_agent_capabilities_rules.png` (drawing, not a phone screenshot). Not financial advice.
- 2026-12-25 01:20 UTC: Trade Plan (PROP FUNDING): `$` signs on the dollar
  amounts, whole dollars (no cents), lots at most 2 decimals, vertical cell
  lines; `/trade-plan` page script fixed (it stayed on Loading); widget v3.26
  (code 48) installed on the phone at 01:39 UTC (log `MY_PACKAGE_REPLACED`,
  `tp.onUpdate: n=1`). Not financial advice.
- 2026-12-25 02:07 UTC: bigger widget chip buttons — 3 preview options (A
  medium, B large, C extra large) in `shots/preview_widget_chips_options.png`;
  waiting for the pick, no change yet. Not financial advice.
- 2026-12-25 02:43 UTC: user picked Option A. Widget v3.27 (code 49, sha256
  `c1e7801d...7e2`) built and sent to the phone (install pending); chip text
  size settings on `/` ("Widget chip text sizes", 6 sliders 70–140 %,
  `GET/POST /api/chip-settings`, KV `widgetChips`) live on the phone server
  since 02:40 UTC; spread plate preview `shots/preview_widget_spread_options.png`
  (NOW + 3 options, pick pending). Not financial advice.
- 2026-12-25 03:40 UTC: user pick for the spread / live price plate: "just
  keep it as a blue dot". Widget v3.28 (code 50, sha256 `cd09eeb0...75f8`)
  built and installed on the phone at 03:39 UTC (versionCode 50, log
  `MY_PACKAGE_REPLACED`, `chart.ok*`, `pat.ok*`): the white price / spread
  plate is removed from the Pair Chart (H1, M15, H8, M1), High/Low Break and
  Pattern chart cards; only the blue dot on the right edge stays. v3.27
  chips + chip text size settings are in the same build. Before / after:
  `shots/preview_widget_spread_dot.png` (drawing, not a phone screenshot).
  Not financial advice.
- 2026-12-25 04:02 UTC: TRADE ATS "Master Pattern contraction points" video
  -> indicator preview with 3 look options (A ATS style, B clean levels, C
  phase colors) in `shots/preview_master_pattern_options.png` (drawing, not
  a TradingView screenshot). Proposed TradingView Pine rules: contraction
  box (lower highs + higher lows), centre line = sensitive level, confirmed
  when both expansion legs sweep the box low and high. Waiting for look pick
  and scope (map + alerts, or also arrows). No change yet. Not financial
  advice.
- 2026-12-25 04:18 UTC: the user picked look **B** (clean levels) and made
  the Master Pattern a **widget indicator**, switched on / off by a new
  chip button on the widgets. Preview with 3 chip places in
  `shots/preview_master_pattern_widget.png` (drawing, not a phone
  screenshot): 1 bottom panel next to Candles, 2 small MP badge inside the
  chart top-left, 3 bottom panel right end. Header chip not offered (it
  cuts the pair name on the 252 dp card). Waiting for the chip pick. No app
  change yet. Not financial advice.
- 2026-12-25 04:28 UTC: second chip request - one switch for the range
  boxes (Asia, last week, last month, first 30 min) for all time frames,
  global across the Pair Chart widgets. Preview with 3 two-chip layouts in
  `shots/preview_widget_boxes_chip.png` (drawing, not a phone screenshot):
  MP = Master Pattern (this widget), BOX = range boxes (all Pair Chart
  widgets and time frames). Waiting for the pick. No app change yet. Not
  financial advice.
- 2026-12-25 04:56 UTC: user picked option 3 (both chips at the right end
  of the bottom panel). Built in widget v3.29 (versionCode 51, 192,139 B,
  sha256 a9f48a0d51d7514cd593ac4bc71df832bff0bec1d0a4d87d27b14863504512d6): MP chip = Master Pattern look B (swing highs / lows 3 bars
  left + 3 right, contraction = 2 lower swing highs + 2 higher swing lows in
  a row, box = highest high and lowest low of the tightening zone, orange
  line + orange price tag = centre line sensitive price level, grey circles
  1 / 2 = expansion legs, solid box when confirmed within 20 bars else
  dashed, last 5 boxes), on / off per widget (prefs chart_mp_<id>, default
  off), drawn on the H1 / M15 / H8 / M1 Candles cards; BOX chip = one global
  switch for the gold range boxes (Asia, last week, last month, first 30
  min) on every Pair Chart widget and time frame (full and mini cards,
  prefs chart_boxes_on, default on), footer "Boxes off" when hidden; High /
  Low Break and Pattern cards unchanged. Build, layout test (13 files, 0
  bad), PatternJvmTest, TradePlanJvmTest and desktop JVM MpTest pass; APK
  sent to the phone 04:53 UTC and installed (versionCode 51); chips and look
  B not viewed on the phone. Spec
  `docs/superpowers/specs/2026-12-25-master-pattern-widget-design.md`.
  Not financial advice.
- 2026-12-25 06:44 UTC: Pattern Agent local filter, second rule (user pick:
  local filter first). The first level filter passed 99 % of the saved phone
  bars (no savings). New change gate in phone server v2.2: after each
  automatic AI scan of a pair + time frame, the next closed candles call the
  AI again only when price moved 10 % of ADR(14) since that scan (without
  ADR: 10 % of the 72-bar range, at least 1 pip), when the last scan found a
  signal (LONG / SHORT), or when 4 candles passed since the last scan
  (heartbeat). Simulated bar by bar on the phone charts: blocked 71 % of the
  M15 calls, 61 % of H1, 27 % of H8, about 68 % fewer AI calls in all
  (39 per pair per day instead of 123). Switch `Local filter` on / off on the
  `/pattern` dashboard; ANALYZE and `Scan enabled now` always call the AI.
  Deployed 06:44 UTC (pid 7779, `/health` v2.2); first live tick 01:46 ET
  filtered 1 BTCUSD M15 bar ("quiet: moved 13.5 pips, need 237.1, 1 of 4
  bars since last scan"), 0 AI calls. Checks: `pattern-test` 240 PASS,
  `phone-server-test` 86 PASS. Details in `alerts/README.md` (2026-12-25
  06:44 UTC). Not financial advice.
- 2026-12-25 ~07:50 UTC: High Low Alerts restructure (user picks: web Option
  3 page; widget page 1 Option C bottom row with the old footer text left
  and a compact CLEAR chip right; no theme chip; CLEAR OFF = solid new
  colours, CLEAR ON = see-through look with black text and no dark card).
  New web page `alerts/high_low_page.mjs` at `/`, three alert switches
  (last week H/L, last month H/L, Asia 15m H/L) with
  `POST /api/alert-switches` (key or loopback) and `/api/status` `switches`
  + per-pair `levels`; Asia M15 card in the pair alerts; `/tracker` renamed
  Peak Formations (page 2 `BTMM · PEAKS`). Widget v3.30 / versionCode 52
  built (APK sha256 `2397482c...78572e`). Checks: `test` 51, `test-e2e` 163,
  `pair-alerts-test` 83, `phone-server-test` 86, `tracker-test` 69,
  `pattern-test` 240 PASS; `DashJvmTest`, `PatternJvmTest`, widget layout
  test pass. Deployed 08:04 UTC (pid 17920, `/health` v2.2; `/` and
  `/tracker` titles, `/api/status` switches + levels and the loopback
  `POST /api/alert-switches` checked by curl; BTCUSD shows the Asia M15
  box, FX / index are null because those markets were closed 00:00-07:00
  UTC on Dec 25). APK v3.30 copied to both phone folders (sha256 match) and
  `termux-open` sent (rc 0); the install needs a tap on the phone. Details
  in `alerts/README.md` (2026-12-25 ~07:50 UTC). Not financial advice.
- 2026-12-25 08:15 UTC: first local small model test on the phone (user
  asked for a test build of an offline model as a Gemini backup). New
  `termux-link/phone/local-ai-test.sh`: Termux `llama-cpp` 1.2.0 package,
  Qwen3-1.7B Q4_K_M (1.11 GB, sha256 checked), `llama-server` on
  127.0.0.1:8089 (CPU, 3 threads, 2048 context, thinking off). Phone
  result (`~/local-ai/test-result.txt`, 394 s incl. install + download):
  18.7 tok/s prompt reading, 6.9 tok/s answer (tiny JSON), a 237-token
  BTMM-style brief 39 s -> valid JSON (139 tokens), a 1,805-token prompt
  122 s; MemAvailable 1,809 -> 1,596 MB with mmap, server RSS 2,215 MB,
  back to 3,405 MB after stop; the phone server stayed up. A ~2,000-token
  prompt costs ~2 min on the phone, so the local model does not fit the
  2-minute auto scan loop; fine only for once-a-day calls / manual taps.
  Nothing in the server, pages or widgets uses it yet. Details in
  `alerts/README.md` (2026-12-25 ~08:15 UTC). Not financial advice.
- 2026-12-25 10:00-10:25 UTC: safe local backup built and live (user
  asked for 0.8B with the memory guard, the short prompt, the local call
  into the real engine and tests; manual ANALYZE + the once-a-day Asia
  fallback only, auto scans paused when Gemini is out). New
  `alerts/local_ai.mjs`: llama-server on 127.0.0.1:8089 (Qwen3.5-0.8B
  Q4_K_M, ctx 3584, q8_0 K/V cache, 2 threads, thinking off), started on
  demand and stopped right after every job, one job at a time; memory
  guard start >= 1500 MB free, stop < 700 MB; KV key `ai_state` (quota out
  on Gemini HTTP 429 quota or 3 failed calls in a row, 30-min tiny Gemini
  probe); model tag `local:qwen3.5-0.8b`. Pattern Agent: local path for
  `POST /api/pattern/analyze` with `local: true` or while quota is out
  (`PATTERN_SYSTEM_PROMPT_LOCAL`, brief without setup rules, last 40
  candles as `[o,h,l,c]` = 2,726 tokens, `PATTERN_LOCAL_SCHEMA` grammar,
  same answer checks); auto scans and the weekly review pause while quota
  is out; "Scan enabled now" stays Gemini. Asia report: a Gemini quota
  error runs one local call with `ASIA_LOCAL_SCHEMA`; other Gemini errors
  keep the rule fallback. `/api/pattern/bot` has `ai`; `/pattern` shows the
  quota-out note; log `[local]`. New `alerts/local-ai-test.mjs` plus new
  tests in `pattern-test.mjs` and `asia-report-test.mjs`; those and
  `phone-server-test`, `test.mjs`, `pair-alerts-test` pass (old stale
  fails: `test-e2e` 1 clock-dependent, `trade-plan-test` 1,
  `widget-chips-test` 4). Deployed to the phone 10:06 UTC (pid 17389); live
  local ANALYZE BTCUSD M15 on the phone: ok NONE, 200,755 ms, model
  `local:qwen3.5-0.8b`, free RAM 2,216 -> 2,324 -> 2,490 MB, ticks ok
  during the job, llama-server stopped after. The ~200 s local scan is
  longer than the widget ANALYZE 60 s read timeout (the result arrives via
  the 30 s signals poll). Details in `alerts/README.md` (2026-12-25
  ~10:25 UTC). Not financial advice.
- 2026-12-25 10:15-10:35 UTC: manual local ANALYZE made usable end to end
  and the Asia local fallback tested live with the real 0.8B model on the
  phone (user request). Widget v3.31 / versionCode 53 (APK sha256
  `b3c7d003...5afd90`): ANALYZE read timeout 60 s -> 300 s, busy timeout
  110 s -> 330 s, READING note mentions up to 3 min on the local backup;
  APK copied to both phone folders and `termux-open` sent (install needs a
  tap). Live local ANALYZE on the phone with a 300 s client budget: HTTP
  200 in 209.8 s, ok NONE, model `local:qwen3.5-0.8b`. Asia fallback live
  test (`termux-link/phone/local-ai-asia-test.mjs`, fake Gemini 429, kv.json
  copy): 98 s, 1/1 rows updated (BTCUSD 7 SELL TYP1), summary cut to whole
  sentences by new `trimLocalSummary()` in `asia_report.mjs` (deployed, pid
  24895). Details in `alerts/README.md` (2026-12-25 ~10:35 UTC). Not
  financial advice.
- Full change logs: `alerts/README.md`, `btmm_desk/README.md`,
  `termux-link/README.md`, `btmm_desk/desk_state.json`.

## License and disclaimer

No license file yet: all rights reserved by the owner until a license is
chosen before a public release. This project is a research and logging tool.
It places no live orders. It is not financial advice.
