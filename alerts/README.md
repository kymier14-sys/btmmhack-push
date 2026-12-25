# BTMMHACK Pair Chart alerts + phone server

**Pair Chart alerts** are the one notification service (2026-12-23). Every
gold box edge of the three Pair Chart cards sends an alert: **leg A** on the
first touch, then after a **25-pip sweep** a **leg B** alert when price comes
back to the edge (potential second leg). The three cards are H1 (last week
high / low), M15 (Asia high / low, only after 07:00 UTC) and H8 (last month
high / low). Design: `docs/superpowers/specs/2026-12-23-notifications-design.md`.
The NSDQ demo bot, the ntfy push and the old weekly / tracker / box / Asia
pushes are cancelled.

The service runs on the phone (`btmmhack-server`, Node 24, Termux):
http://127.0.0.1:8787 on the phone, http://100.76.87.66:8787 on the tailnet.
The same server hosts the **3x ADR tracker** (research logger, no orders),
the box sweep paper record (`/box`) and the daily Asia bias report (`/asia`).

- Home page (read only): `/` (the alert list and Pair Chart edge states)
- Tracker page: `/tracker` (JSON: `/api/tracker`, public read-only).
- Box paper record: `/box` (JSON: `/api/box`, `/api/status.box`).
- Asia bias report: `/asia` (JSON: `/api/asia-report`).
- Charts (five Pair Chart cards): `/api/charts` v6. News: `/api/news`.
- Cancelled on 2026-12-23: `/bot`, `/api/bot/*` and the flatten command
  (all return 404).
- Alerts ON/OFF switch (weekly dashboard button): `POST /api/alerts-off` with
  header `x-ui-key: <ui-key>` and body `{"off":true}` or `{"off":false}`;
  `/api/status` reports `alertsOff` and `alertsOffAt`. Stored in KV key
  `alerts_off`, separate from `state`.
- Web page (with edit link): https://btmmhack-alerts.btmmhack.workers.dev/?key=<ui-key>
  The key is in `alerts/ui-key.txt` and in the Worker secret `UI_KEY`. The page
  saves the key in the browser and cleans the URL, so the change buttons work
  on later visits from the same phone/browser.
- Status API: `/api/status`, pair list: `/api/catalog`, change pairs: `POST /api/selection`
  with header `x-ui-key: <ui-key>` and body `{"symbols":["DOW","GBPUSD"]}`.
- Manual check (testing): `POST /api/run` with header `x-ui-key: <ui-key>`.
- Test alerts: `POST /api/test-alert` with `x-ui-key` and body `{"tool":"all"|"legA"|"legB"}` adds test Pair Chart alerts.
- Phone notifications: no ntfy. The phone client `termux-client.mjs` reads `/api/status` and shows one Android notification per new Pair Chart alert; leg B uses the same notification id as its leg A, so it updates that notification.
- Termux alert client (phone, browser not needed): `termux-client.mjs` runs on
  the phone as the termux-services service `btmmhack-alertclient`. It polls
  `/api/status` every 15 s and shows an Android notification per new alert via
  Termux:API. Installed on the phone 2026-12-22 11:23 UTC. Updated 2026-12-22
  14:29 UTC to show tracker alerts from `a.title` / `a.body`; old weekly alerts
  still use the old text builder. (The old client showed tracker alerts as
  "touched last week LOW"; fixed.) Service restarted, pid 10779, single copy.

## Files

- `worker.mjs`: Cloudflare Worker (and the phone server code). Cron
  `*/2 * * * *` (every 2 minutes). Reads candles from the E8 Markets MCP API,
  keeps state in Workers KV, runs the Pair Chart alert engine, serves the page
  and the APIs. No push: `st.alerts` holds only `type: "pair"` alerts (newest
  first, max 100). Also serves the alerts ON/OFF switch
  (`POST /api/alerts-off`, KV key `alerts_off`).
- `pair_alerts.mjs`: Pair Chart alert engine (leg A on touch, 25-pip sweep,
  leg B on return) for the H1, M15 (from 07:00 UTC) and H8 boxes; state in
  `st.pairAlerts` (edges keyed `TF|SYM|SIDE` + one 1-minute cursor per symbol);
  only completed 1-minute candles; new box resets the edge; first look sets the
  state from the current price (no past alerts).
- `pair-alerts-test.mjs`: local tests for the Pair Chart alert engine (state
  machine, sweep size, leg B, resets, box periods, bootstrap, M15 07:00 UTC
  gate, state pruning, text). All pass.
- `adr_tracker.mjs`: pure ADR ladder + Peak Formation tracker logic, the
  `/tracker` page HTML and the tracker status builder (version 3).
- `box_alert.mjs`: box sweep paper record (alert only, no trades): box = the
  previous 8 closed 5-minute bars from `st.charts`; a 5m bar that sweeps above
  the box high and closes back inside is recorded; cooldown 17 bars, sweeps
  older than 30 min are skipped, first look only marks the newest bar; state
  in `st.box`. Since 2026-12-23 it is a paper record on the `/box` page only:
  no push and no phone alert.
- `asia_report.mjs`: daily Asia bias report: rule score 0-10 for the sell-bias
  template (25-pip anomaly, sweep, return, close vs mid), structure guess,
  Gemini review (final score/bias/structure/setup/note; rule fallback when the
  key is missing or the call fails), KV key `asia_report` (+ `asia_report_done`),
  `GET /api/asia-report`, `POST /api/asia-report/run` (`x-ui-key`), `/asia` page.
- `deploy.sh`: uploads the modules (`worker.mjs` main + `adr_tracker.mjs` +
  `pair_alerts.mjs` + `pair_chart.mjs` + `news_calendar.mjs` + `ui_fx.mjs` +
  `box_alert.mjs` + `asia_report.mjs`), sets secrets (E8 key, UI key) and cron
  with the Cloudflare API, checks the page and pair list, checks that `/bot`
  and `/api/bot` return 404 and that the edit / run routes refuse calls
  without the UI key (HTTP 403), runs one check, prints tracker, charts and
  news. (The production service is the phone server; see `termux-link/`.)
  Step 5 retries empty edge replies and uses a normal User-Agent. Fixed the
  double-slash URL bug (`$URL/api/...` used to call `//api/...` -> 404).
- `test.mjs`: unit tests for the level state machine, week boundary, status
  and 50-pip warning flags, alerts switch flag in status. 38/38 pass.
- `test-e2e.mjs`: full test of catalog, `runCheck`, selection API, page, with
  a fake E8 feed and no ntfy: Pair Chart leg A / sweep / leg B / plain touch /
  second sweep, notifyId, `/api/run` with `x-ui-key`, 404 for the cancelled
  bot routes, upgrade from the old state, alerts OFF (muted) and the page HTML.
  All pass.
- `tracker-test.mjs`: pure tests for the tracker (daily roll-up, ADR, ladder
  touches, alerts, causal cycle replay, live 15m buckets, confluence, outcome
  horizons, status, alert builder). 69/69 pass.
- `box-test.mjs`: tests for the box sweep alert (closed bars, sweep rule,
  bootstrap, dedupe, 17-bar cooldown, 30-min age limit, `NSDQ 5m` push text,
  Termux client text, `st.charts` state pruning). All pass.
- `asia-report-test.mjs`: tests for the Asia bias report (local clock / due,
  rule score and structures, 25-pip anomaly up and down, Gemini JSON parse /
  merge / retry, fallback, alerts OFF, history, alert record, page syntax).
  All pass.
- `ui-key.txt`: key for the page edit link.
- `termux-client.mjs`: phone client (Node, no extra packages). Polls
  `/api/status`, sends one `termux-notification` per new alert, keeps seen
  alert ids in `~/btmmhack-alerts/seen.json` so restarts do not repeat alerts.
  When `/api/status` says `alertsOff: true`, or an alert is marked `muted`, it
  marks the alert as seen without a notification (no burst when alerts are
  switched back ON). Installer: `termux-link/phone/install-alert-client.sh`.

## Data source

E8 MCP endpoint `https://trade.e8markets.com/api/mcp`, JSON-RPC `tools/call`,
`Authorization: Bearer <E8_API_KEY>`.

- `e8_trade_history` resolution `15` (`from` = last Sunday 00:00 UTC minus 7 days, `to` = now): last week's high/low and this week's running high/low are rolled up from these 15-minute candles. One call per pair per week. E8 `D` (daily) candles are NOT used: they are incomplete on many dates (see `btmm_desk/README.md`, "Data warning"). Fixed 2026-12-22; saved levels rebuild once after deploy (`levelMethod: "15m-rollup"`), the pair selection and alert list stay.
- `e8_trade_history` resolution `1` (`countBack: 8`): 1-minute candles for touch
  and cutoff detection each run.
- Tracker: resolution `15` (`from` = now - 40 days, `to` = now) for UTC daily
  candles, ADR(14) and the 3-day cycle, plus resolution `1` (`from` = today
  00:00 UTC, `to` = now) for today's backfill. Both happen once per UTC day per
  selected pair (about 24 extra E8 calls/day for 12 pairs). The tracker reuses
  the weekly 1m candles for its live step.
- `e8_trade_asset_list`: the pair catalog (below).

Week = Sunday 00:00 UTC to the next Sunday 00:00 UTC. A new week rebuilds the
levels and resets all states.

## Pairs and the catalog

The page lists every E8 pair that can be monitored, grouped by type, and the
user selects which ones to monitor (default: the original 9 watchlist pairs).
Only selected pairs are polled. Maximum 12 pairs at the same time (see limits).

| Group | Count | Pairs |
| --- | --- | --- |
| Forex | 28 | AUDCAD AUDCHF AUDJPY AUDNZD AUDUSD CADCHF CADJPY CHFJPY EURAUD EURCAD EURCHF EURGBP EURJPY EURNZD EURUSD GBPAUD GBPCAD GBPCHF GBPJPY GBPNZD GBPUSD NZDCAD NZDCHF NZDJPY NZDUSD USDCAD USDCHF USDJPY |
| Indices | 6 | ASX (AUS200) DAX (GER30) DOW (US30) NIKKEI (JP225) NSDQ (NAS100) SP (SPX) |
| Commodities | 4 | BRENT WTI XAGUSD XAUUSD |
| Crypto | 33 | AAVEUSD ADAUSD ALGOUSD APTOSUSD ARWUSD ATOMUSD AVAXUSD BCHUSD BNBUSD BTCUSD CAKEUSD DASHUSD DOGEUSD DOTUSD DYDXUSD EGLDUSD ETCUSD ETHUSD GRTUSD HBARUSD IMXUSD LINKUSD LTCUSD NEARUSD SOLUSD THETAUSD TRUMPUSD TRXUSD UNIUSD XLMUSD XMRUSD XRPUSD XTZUSD |

E8 does not offer GBPDKK (the cut-off 10th row in the old watchlist picture);
it is not in the list. E8 `HL_*` synthetic / DEX instruments are left out.

Catalog build (cached in KV key `catalog` for 24 hours; max once a day): one
`assetClass=forex` query, 26 `search=<letter>USD` queries for the crypto pairs,
and one `search=<symbol>` lookup for each of the 10 CFD symbols (E8's
`assetClass` filter returns nothing for cfd/futures/stocks and `limit` is max
100, so the narrower queries are used). About 37 E8 calls per day.

Pip size used for cutoff, warning and display: FX pairs 0.0001 (JPY quote
0.01), everything else 1 point (`pip` per pair is stored in the catalog).

## Alert rule (per level: last week HIGH, last week LOW)

States: `ARMED`, `FIRED`, `BEYOND`.

- `ARMED`: price touches the level (1-minute candle low <= level <= high) ->
  push alert "touched", state `FIRED`.
- `FIRED`: no new alert while price stays within 25 pips past the level. If a
  candle goes more than 25 pips past the level (high > level + 25 pips for
  HIGH, low < level - 25 pips for LOW) -> state `BEYOND`.
- `BEYOND`: alerts are cut off. When price comes back and touches the level
  -> push alert "back at" (retest), state `FIRED`.

So a level alerts again only after price went more than 25 pips beyond it and
then came back to touch it. One alert per level per candle timestamp.

**Warning only (page, no push):** when the price is within 50 pips of a level
(absolute distance, on either side), the card shows a yellow border and a
yellow "NEAR" badge (`⚠ NEAR`) on that level. It does not send a push and does
not change the states.

Cron runs every 2 minutes and reads 1-minute candles, so a push can arrive up
to about 2 to 3 minutes after the actual touch.

## Termux alert client (phone, no browser needed)

Why: the Worker pushes through ntfy.sh. On 2026-12-22 ntfy.sh answered HTTP
429 (rate limit) to 4 of the 5 alert pushes from the Worker (same Cloudflare
address used by other users). Those pushes never reached the phone. The
alerts are still saved in `/api/status` with `pushed: false`. The browser page
alerts only while it is open.

What the client does:

- Polls `https://btmmhack-alerts.btmmhack.workers.dev/api/status` every 15 s
  (public, read only, no key). No ntfy.
- For each alert id not seen before: shows a notification with
  `termux-notification --priority high --group btmmhack --sound --vibrate`
  (needs the `termux-api` package and the Termux:API app).
- First run marks the alerts already on the server as seen (no old-alert
  burst). If the notification command fails, the alert stays unseen and is
  retried on the next poll.
- Sends one notification when `/api/status` reports a new feed error (`fatal`).
- Runs as termux-services service `btmmhack-alertclient` (supervised, restart
  on exit; started by runsvdir from the btmmhack boot script). Log:
  `$PREFIX/var/log/sv/btmmhack-alertclient/current`.

Install (workspace to phone over the Tailscale SSH link, once sshd is up):

```sh
sh termux-link/vm/connect.sh u0_a349 'mkdir -p ~/btmmhack-alerts'
sh termux-link/vm/connect.sh u0_a349 'cat > ~/btmmhack-alerts/termux-client.mjs' < alerts/termux-client.mjs
sh termux-link/vm/connect.sh u0_a349 'sh -s' < termux-link/phone/install-alert-client.sh
```

Phone side (Termux):

```sh
node ~/btmmhack-alerts/termux-client.mjs --test    # test notification
sv status $PREFIX/var/service/btmmhack-alertclient
tail -n 20 $PREFIX/var/log/sv/btmmhack-alertclient/current
```

Needs on the phone: `pkg install termux-api` and the Termux:API app
(F-Droid). Set Termux and Termux:API battery use to Unrestricted. The phone
stores no keys; the status API is public and read only.

Installed on the phone 2026-12-22 11:23 UTC (`termux-api` 0.60.1, Termux:API
app present, node v24.24.0). Service `btmmhack-alertclient` runs under
runsvdir; log shows the start line and the first run (5 existing alerts marked
seen). `--test` sent the notification `btmmhack-test`. A mock status server on
the phone sent one more alert through the full client path (notified=1,
failed=0; notification removed after the check). The phone's
`termux-notification-list` does not answer (it needs the notification-access
permission), so the client does not use it.

**Tracker alerts:** when `a.type === "tracker"`, `alertTitle(a)` returns
`a.title` and `alertBody(a)` returns `a.body`. Updated on the phone 2026-12-22
14:29 UTC (sha256 `988af235...`; old file kept as
`~/btmmhack-alerts/termux-client.mjs.bak-2026-12-22-v1`). Service restarted:
pid 10779, heartbeat `alerts=14 new=0 seen=14 lastRun=1797949583`. Tested on the
phone with a one-line import: tracker title and body printed correctly, and
the import exits at once (fixed: `node --input-type=module -e` left argv[1]
undefined and used to start the polling loop). No real live tracker alert has
been notified yet; ntfy push is still rate-limited (HTTP 429), so the phone
client is the path that matters for tracker alerts.

**Alerts OFF switch support:** updated on the phone 2026-12-22 23:09 UTC
(sha256 `7ea34c73...`; old file kept as
`~/btmmhack-alerts/termux-client.mjs.bak-2026-12-22-v2`). If `/api/status`
reports `alertsOff: true`, the client sends no notification and marks the
current alerts as seen; alerts recorded with `muted: true` are also skipped.
So turning alerts back ON sends no burst of old notifications. Live check:
alerts switched OFF on the Worker, phone log line `alerts are OFF on the
dashboard: 34 alert(s) on server, no notifications`; back ON, `--once`
returned `notified:0 muted:0`; service running (pid 27409). Also tested with a
fake status server (6 checks: OFF silent, back ON notifies only new alerts,
late muted alert silent, normal alert after mute notified).

## ADR ladder + Peak Formation tracker (2026-12-22)

- **What it is:** a causal, measure-first event logger inside the existing
alert Worker (`adr_tracker.mjs`, imported by `worker.mjs`). No orders, no
stops, no costs. Page `/tracker`; JSON `/api/tracker`; tracker state lives in
`st.tracker` in the same KV `state` key (no new KV writes).
- **Why inside this Worker:** the weekly alerts already use 12 pairs x 720
  runs = 8,640 E8 calls/day (cap about 10k) and 720 KV writes/day (free cap
  1,000). A separate Worker would double the call and write budget. The tracker
  adds only the daily history pull and no extra KV writes.
- **Rules (closed candles only):**
  - Day = UTC day rolled up from E8 15m candles. Complete day = first bar at
    00:00 UTC, bars >= 60% of median, ended. ADR(14) = mean high-low of the
    previous 14 complete UTC days. E8 daily D candles are never used.
  - Ladder bands = day open +/- 0.5, 1, 1.5, 2, 2.5, 3.0 x ADR(14). First 1m
    touch per band side; touch price = close of the touch 1m bar; entryTs =
    touch bar close. Push alerts only for 1x, 2x and 3x.
  - 5 UTC day window (running day + 4 prior days). **PFH:** a 5-day high made
    within the last 2 UTC days, then a closed 15m candle closes >= 0.35 x ADR
    below that high AND below EMA50(15m). **PFL** is the mirror (fresh 5-day
    low, close >= 0.35 x ADR above it and above EMA50).
  - 3-day cycle levels I / II / III = price travels 0.5 / 1.0 / 1.5 x ADR(at
    peak) from the confirmed peak in the cycle direction. A new 5-day extreme
    in the cycle direction replaces the peak and resets its levels. **An
    opposite peak can confirm only after Level III is reached.**
  - **Level III + ADR event:** the day first touches a 1.5x ADR band while the
    cycle already has Level III reached (one per day/pair). Paper direction =
    fade at the touch side.
  - **Paper outcomes:** MFE/MAE in ADR units (1.0 = one ADR(14)) after the
    event entry in fade/cycle direction, at 1h, 2h, EOD, 1d, 3d; plus
    back-to-open and EOD-close-inside-band for ADR touches. Each horizon
    average uses only events where that horizon has ended (`done1h`, `done2h`,
    `doneEod`, `doneD1`, `doneD3`); before that values are running partials and
    stay out of stats. The 1d result is cut at entry + 1 day, not later bars.
  - M/W and H&S stay human review. The page only sets `chopCandidate` when,
    after a >=1.5x ADR touch, the last four closed 15m bars stay inside
    0.35 x ADR.
- **Events and alerts:** `type: "tracker"`; event types `adr_touch`,
  `new_peak`, `cycle_level`, `level3_confluence`. Alert id `al-<eventId>`;
  title/body are pre-built for ntfy and the Termux client; `side` is HIGH for
  sell direction and LOW for buy direction. First start logs today's existing
  touches as `boot: true` (no push, not counted in live/week stats). Backfilled
  touches older than 900 s get `backfill: true` and no push.
- **Live check 2026-12-22 14:18-14:30 UTC (version 3):** uploaded (multi-module),
  deploy.sh exit 0, `/api/tracker` `ok:true`, 12/12 pairs built, ADR(14) pips
  match the rolled-up local data, 5 boot events, 0 live events, pair errors
  `[]`, fatal `null`; cron `lastRun` advanced every 2 minutes. `/tracker` shows
  12 cards, week panel, event log and rules in the browser preview; tabs and
  console clean. WTI has no confirmed cycle yet ("waiting for peak formation").
- **Rule fix found by the 6-month study:** the first draft (no freshness limit,
  flip on any 0.35 ADR/EMA break) gave 8,594 peaks in 1,341 symbol-days (about
  6 per symbol-day, cycle ~2 hours). Freshness alone gave 1,575 peaks. Adding
  the Level III flip gate gave 260 peaks (about 29 per symbol in 6 months).
  Because an opposite flip requires Level III, "L3 reversed" is not an
  independent result; the study reports timing and confluence instead.
- **6-month study** (`btmm_desk/scripts/adr_peak_study.mjs`, outputs in
  `btmm_desk/out/adr_peak_study.{md,json}`, `adr_peak_events.csv`,
  `adr_peak_days.csv`): 1,341 evaluated symbol-days; 13 3x ADR touches (2 UP /
  11 DOWN) matching the 5m ladder study; 100 days (7.5%) with any >=1.5x touch;
  48 days (48% of those) at Level III before the first >=1.5x touch (46 aligned
  with the cycle direction); 6 of 13 3x touches at Level III; cycle phase at
  first >=1.5x touch: PEAK 35, L1 7, L2 10, L3 48; median cycle length 5.76
  calendar days, median peak->L3 3.68 days; Asian range (00:00-07:00 UTC) / ADR
  top quartile had >=1.5x touch on 16.1% of days vs 2.4% in bottom quartile.
  These are descriptions of a small 6-month sample, not an edge.
- **Gemini review** (`btmm_desk/out/gemini_brief_adr_tracker.md`,
  `gemini_review_adr_tracker.md`): first call HTTP 503 (high demand), retry
  passed. Verdict CAUTION, numbers check ok. Flags: Level III flip gate is
  tautological for "L3 reversed"; 3x sample is thin (13); 74% of >=1.5x touches
  in New York session (session bias); wants the forward log to test aligned
  Level III + 1.5x/3x events and the Asia Q4 filter. No look-ahead found.
- **Weekly report / forward log:** `python3 btmm_desk/scripts/adr_tracker_weekly.py`
  fetches `/api/tracker` (read-only, no keys) and writes
  `btmm_desk/out/adr_tracker_weekly.md` and
  `btmm_desk/trades/adr_tracker_events.csv`. No automatic weekly scheduler;
  run it by hand or read the live week panel on `/tracker`.
- **Market Maker dashboard table on `/tracker` (2026-12-22):** the `/tracker`
  page now starts with an "all pairs" table in the look of the G-Labs Market
  Maker Dashboard (MQL5 product 58535; notes in
  `btmm_desk/out/mql5_58535_notes.md`). Columns: SYMBOL, PF H/L, STATUS,
  REAL TIME, ADR PIPS, DR, 3x ADR LADDER. The page script builds it from
  `/api/tracker` only (no API or Worker storage change): gold header cells,
  blue symbol cells, green PFL / red PFH (number = days since the peak, 0 =
  today in grey), STATUS = furthest extreme from the cycle peak in ADR units,
  REAL TIME = price vs peak in ADR units (bright blue at 3x ADR or more), DR =
  today high-low in pips (red when above ADR(14)), 3x ADR LADDER = highest band
  touched today (gold at 3x; our own column). StopHunt and RSI columns are
  left out (we do not track the Asian box or M15 RSI). Checked live in the
  browser: 12 rows, classes pfl 3 / pfh 2 / over 1 / lad on 4, the table
  scrolls inside its panel (660 px vs 361 px) with no page overflow, console
  clean; screenshot `shots/tracker_market_maker_dashboard.png`. A Node stub run
  of the page script against live `/api/tracker` also renders 12 rows.
- **Limits / not checked:** no live tracker event has fired since the version 3
  boot yet (only 5 boot events; earlier v1 test-run alerts were reset with the
  version bump, and their ntfy pushes failed with HTTP 429). So a real live
  tracker notification on the phone has not been observed; the rendering was
  tested on the phone with the installed file. ntfy.sh is still rate-limited;
  the Termux client reads `/api/status` every 15 s, so it should still deliver
  tracker alerts. Causal coding of Gemini's draft, not Steve Mauro's exact
  subjective chart rules. Not financial advice.
- **Timeframe study (2026-12-22, no rule change):** the 15m tracker rule was
  replayed on closed 15m/30m/1h/2h/4h/1D bars for 12 symbols (6 months E8 5m
  data, including GBPAUD/GBPCAD/GBPNZD) in
  `btmm_desk/scripts/pf_timeframe_study.mjs` ->
  `btmm_desk/out/pf_timeframe_study.{md,json}`. 15m marks the least clean
  peaks: 43.5% of confirmed peaks hold for 3 days, 36.9% of cycles reach
  Level III, 5.66 flips per symbol-month, and its direction disagrees with 2h
  34% and 4h 46% of the time. 1h 63.9% / 54.9%, 2h 70.2% / 65.6%, 4h 70.9% /
  70.5%, 1D 74.0% / 72.6% (but only 73 peaks, 1.3 per symbol-month). No
  timeframe has an edge from the confirmation close (edge3 -0.19 to -0.01
  ADR; +1 ADR before -0.5 ADR 19-25%). 15m flips with price on the same side
  of the 2h EMA50 did better (edge3 +0.58, trade 39.0%, n=41 vs -0.13, 22.1%,
  n=276). GBPUSD and GBPJPY are UP on 15m/1h but still DOWN on 2h from the
  9 Dec highs (GBPJPY 4h/1D too; GBPUSD 1D DOWN from 4 Nov). Gemini review:
  CAUTION, numbers check ok; 2h for cycle bias, 15m only for execution.
  Recommendation: 2h main cycle timeframe, 4h/1D bias check, 15m timing only
  in the 2h direction. Tracker code and rule unchanged. Not financial advice.

## NSDQ demo bot status page + Android widget (2026-12-22)

- **What it is:** a small live status page for the NSDQ demo bot (the armed
  copy on the phone) and an Android home screen widget with the same status.
  The page and `/api/bot` are read only. Since v1.3 the widget FLATTEN cell
  sends one close-only command to the phone bot (see "Flatten button v1.3"
  below); the phone bot does the close. Nothing here places or changes an
  order. Demo account only. Not financial advice.
- **Links:** page https://btmmhack-alerts.btmmhack.workers.dev/bot, JSON
  https://btmmhack-alerts.btmmhack.workers.dev/api/bot. The page checks the
  API every 10 s.
- **Data path:** the phone runs `bot_status_publisher.py` as the runit service
  `btmmhack-botstatus` and POSTs the status every 10 s to `/api/bot/publish`
  (header `x-bot-key`; key files `alerts/bot-key.txt` in the workspace and
  `~/btmmhack-bot/bot_publish_key` mode 600 on the phone; Worker secret
  `BOT_KEY`). The Worker stores it in the new D1 database `btmmhack_bot`
  (table `bot_status`, one row, uuid
  `97e522e1-78d1-4287-a8bd-acdf4e80d4e8`). D1 is used instead of KV because
  the weekly alert state already uses ~720 of the 1,000 free KV writes/day;
  D1 allows 100,000 writes and 5,000,000 reads/day. A status older than 45 s
  (4+ missed posts) is shown as STALE. Observed: one post every 10 s, age
  1-10 s.
- **Publisher reads (read only):** `~/btmmhack-bot/trades/nsdq_bot_0800_30m_state.json`,
  the last 64 KB of `~/btmmhack-bot/out/nsdq_bot.log`, today's trade CSV
  (`nsdq_bot_0800_30m_trades.csv`, closed P&L only) and `sv status` of
  `btmmhack-nsdqbot` plus `/proc` for the bot PID. It imports the bot's own
  rule table (`nsdq_demo_bot.py`) for the New York session clock and next
  change. Installer: `termux-link/phone/install-bot-status.sh`; installed
  2026-12-22 15:57 UTC, restarted 16:03 UTC, pid 6829. Log:
  `$PREFIX/var/log/sv/btmmhack-botstatus/current`.
- **What the page shows:** state pill (LIVE / STALE / DISABLED / BOT OFF /
  NO DATA), tiles (mode, trades today x/12, realized P&L today for closed
  trades, loss streak x/3, open trade or Flat, next change), bot rows
  (strategy, account `SIM-MXVC10Y1F1FC (E8 demo)`, NY trading day, risk, service
  state / PID, started, state file time, last processed 5m bar, publisher
  time), session rows (phase, NY time, window, in-window, next change, UTC
  clock), open trade and last closed trade panels when present, and up to 12
  log events for the bot day (signals, fills, closes, warnings).
- **Android widget app:** `android/btmm-bot-widget/` (plain Java, no Gradle,
  no AndroidX; package `com.btmmhack.botwidget`, version 1.2, versionCode 3,
  minSdk 26, targetSdk 34). Output `android/btmm-bot-widget/dist/BTMMBotWidget.apk`
  (33,703 bytes, sha256
  `e97ed5f8fe68a2ae0e28876907c4355d3da47788336deb63bfd1ea4dece795ad`, signed
  v2+v3 with `android/btmm-bot-widget/btmm-bot-widget.jks`; password file
  `keystore.pass` mode 600, never printed; keep both to sign updates).
  Build: `bash android/btmm-bot-widget/build.sh` (needs JDK 17, Android
  platform 34 and build-tools 34.0.0 in `/tmp/btmm-toolchain`; the folder is
  outside the workspace and can be recreated as before: Temurin JDK 17 +
  Android command line tools).
  - Widget (4x3): table layout in the look of the G-Labs Market Maker
    Dashboard screenshots (MQL5 product 58535; notes in
    `btmm_desk/out/mql5_58535_notes.md`). Row 1: pink `↻ SYNC` cell (refresh
    now; same place as MINIMIZE), gold title cell `BTMM · NSDQ DEMO BOT`,
    state cell (green LIVE, amber STALE, red DISABLED / BOT OFF / ERROR, grey
    NO DATA). Table 1, gold headers over value cells: `SYMBOL` (blue `NSDQ`),
    `MODE` (`ARMED DEMO`, deep blue), `TRADES` (`x/12`, bright blue when the
    cap is used), `P&L` (`$x.xx`, green plus / red minus), `STREAK` (`x/3`,
    amber when above 0). Table 2: `OPEN` (`FLAT` or side + lots, bright blue
    when in a trade), `SESSION` (`WINDOW OPEN`, `BOX FORMING`, ...; deep blue
    in window), `NEXT` (`11:30 NY`, ...), `LAST EVENT` (`11:33 BOT START`).
    Footer: `Updated hh:mm:ss UTC · hh:mm NY · tap = /bot`. Tap opens `/bot`;
    `↻ SYNC` polls now. (v1.0 was a 4x2 dark card; replaced 16:35 UTC.)
    v1.3: the `OPEN` header is now `FLATTEN`; the cell and its header open a
    confirm dialog (see below).
  - Scalable (v1.2): `resizeMode="horizontal|vertical"`, `minResizeWidth`
    180 dp, `minResizeHeight` 110 dp (default 4x3 = 250x150 dp). Every table
    row has height 0dp with a weight and every cell fills its row
    (`match_parent`), so the table fills the widget at any size (no fixed
    top-anchored block). On resize, `onAppWidgetOptionsChanged` redraws that
    widget: text sizes and padding scale with the widget size in dp
    (scale 1.0 at 250x150 dp, clamp 0.65-2.2, smaller of width and height
    ratio; portrait uses MIN_WIDTH/MAX_HEIGHT, landscape MAX_WIDTH/MIN_HEIGHT).
    Each widget instance gets its own scale on every 15 s refresh.
  - Updates: foreground service `BotStatusService` (type dataSync, ongoing
    low-priority notification) polls `/api/bot` every 15 s and updates the
    widget. The widget shows cached data at once and refreshes on
    `onUpdate` (30-minute `updatePeriodMillis` fallback). `BootReceiver`
    restarts live updates after a phone reboot only if the user turned them
    on. `MainActivity` has Start / Stop / Refresh now / Open page and the
    setup steps.
- **Install on the phone (user taps; not done yet):** the APK is copied to
  `~/storage/downloads/BTMMBotWidget.apk` (same sha256) and
  `~/btmmhack-widget/BTMMBotWidget.apk`.
  1. Open Files > Downloads > tap `BTMMBotWidget.apk` > Install (allow
     installing unknown apps for Files or Termux if Android asks).
  2. Open the app **BTMM Bot Status** > tap **Start live updates** > Allow
     notifications.
  3. Settings > Apps > BTMM Bot Status > Battery > **Unrestricted** (so
     Samsung does not stop the live updates).
  4. Long-press the home screen > Widgets > **BTMM Bot Status** > add the
     4x3 widget.
  5. Resize: long-press the widget, then drag the corner or edge handles.
     The table and text grow or shrink to fill the new size.
- **Checks done:** `node alerts/bot-test.mjs` 28/28 PASS; `alerts/test.mjs`
  all pass; `alerts/test-e2e.mjs` 78/78 PASS; `bash alerts/deploy.sh` exit 0
  (D1 binding + `BOT_KEY` secret); `/api/bot` live true, age 1-10 s; phone
  `curl /api/bot` returns 200 live; page `/bot` rendered in the browser
  preview: LIVE, ARMED DEMO, 0/12 trades, $0.00, Flat, streak 0/3, next
  interval 11:30 NY, 1 activity line (`BOT START`), console clean, no
  horizontal overflow; APK badging, permissions and manifest checked,
  apksigner v2+v3 verified, sha256 matches on workspace and phone copy.
  Fixed a missing `]` in a page JS row found in the preview (now covered by
  the page-script test in `bot-test.mjs`).
- **Not checked:** the widget display and resizing were not seen. The phone
  has v1.1 installed (installed `base.apk` sha256 matched the workspace
  build); v1.2 is copied and the installer was opened, but the update tap,
  placing/resizing the widget and the live display were not seen. Tapping
  Start live updates and setting battery Unrestricted are manual user steps.
  Foreground-service survival under Samsung battery management
  and after reboot was not observed. D1 usage was not measured in the
  Cloudflare dashboard (estimate: about 8,640 writes/day from the 10 s
  publisher and under 10k reads/day from widget + page; limits 100k writes /
  5M reads per day).

- **Widget v1.1 rebuild + phone copy (2026-12-22 16:35 UTC):** rebuilt with
  the 4x3 Market Maker table layout; `aapt2 dump badging` shows
  versionCode 2 / versionName 1.1; apksigner v2+v3 verified; sha256
  `b35d07b823885b846df854312c1bd644ece92209179617e98cf04be9243537db` (33,703
  bytes) matches on the workspace and on both phone copies
  (`~/storage/downloads/BTMMBotWidget.apk`, `~/btmmhack-widget/BTMMBotWidget.apk`);
  `termux-open` exit 0 (installer opened). All tests still pass after the
  tracker page change (tracker-test, bot-test 28/28, unit, e2e 78/78).
  Not checked: widget v1.1 display on the phone (not installed / placed yet).

- **Widget v1.2 scalable rebuild + phone copy (2026-12-22 20:53 UTC):** user
  reported that the widget image stays the same when resized, and confirmed
  "3x80r" = 3x ADR dashboard. Changes: weighted rows + `match_parent` cells
  (fills any size), `minResizeWidth` 180 dp / `minResizeHeight` 110 dp,
  `onAppWidgetOptionsChanged` re-render with scaled text and padding.
  `aapt2 dump badging`: versionCode 3 / versionName 1.2; compiled layout
  checked (25 `layout_weight`, rows 0dp, cells -1 = match_parent); appwidget
  info checked (resizeMode 3, minResize 180/110, targetCell 4x3); apksigner
  v2+v3 verified; sha256
  `e97ed5f8fe68a2ae0e28876907c4355d3da47788336deb63bfd1ea4dece795ad` (33,703
  bytes); phone copies in both paths match the hash; `termux-open` exit 0
  (installer opened). The installed app on the phone was v1.1 (installed
  `base.apk` hash matched `b35d07b8...`). Not checked: update to v1.2,
  resize on the phone, live widget display (no emulator or device screen
  here).

### Flatten button v1.3 (2026-12-22 22:36 UTC)

- **Why:** the user saw the widget `OPEN` cell that says `FLAT` and wanted to
  tap it to flatten the demo bot position. The cell was a plain label.
- **Widget (v1.3, versionCode 4):** gold header `OPEN` is now `FLATTEN`; the
  value cell shows `FLAT` or `BUY/SELL x.xx`. Tapping the cell or its header
  opens `FlattenActivity`, a confirm dialog (it no longer opens `/bot`; the
  rest of the widget still does). Dialog: when the cached status is LIVE and
  an NSDQ trade is open it shows the open trade line and a warning; `Flatten
  now` (red) sends the command; when the bot is flat, not live or has no data
  it only explains and shows `Close`. After sending, the dialog polls
  `/api/bot` every 2.5 s for up to 60 s: `Flat. The position is closed.` when
  a live status returns without `openTrade`; on a refused command it shows the
  Worker error text; on timeout it offers `Retry flatten`. Footer:
  `hh:mm UTC · FLATTEN = close · rest = /bot`.
- **Command path (close-only):** widget `POST /api/bot/flatten` (header
  `x-flatten-key`, key from the generated `FlattenKey` class built from
  `alerts/flatten-key.txt`; new Worker secret `FLATTEN_KEY`) -> Worker stores
  one row in D1 `bot_command` (`action: flatten`, `status: pending`, 60 s
  TTL; a second press within 10 s returns the same command). Refusals (409):
  no status yet, status stale (>45 s), bot not running, bot in dry run.
  Phone bot polls `GET /api/bot/command` (header `x-bot-key`, key file
  `~/btmmhack-bot/bot_publish_key`) every 3 s with an open trade and every
  10 s when flat, then `POST /api/bot/command/ack` (`done` / `failed`,
  message) -> command cleared. Only the current command id can be acked.
- **Phone bot change (`~/btmmhack-bot/scripts/nsdq_demo_bot.py`, same as
  `btmm_desk/scripts/nsdq_demo_bot.py`, sha256
  `66e230940584877324b50813607e2704d5f9e0286240d14f9b5fe0fad7eab506`; old file
  kept as `nsdq_demo_bot.py.bak-2026-12-22-v1`):** when armed it polls the
  Worker between steps. `flatten` closes any NSDQ position with
  `e8_position_close`, cancels working NSDQ orders with `e8_order_cancel`,
  and only after `assert_demo_account` (ACTIVE `SIM-*` account). It never
  calls `e8_order_place`. Its own open trade is recorded with exit reason
  `FLATTEN` (P&L from the close reply or `find_close_pnl`, CSV row, loss
  streak / trip wire as usual); a pending entry is cleared without a CSV row;
  an orphan position is closed without a CSV row. `lastCmdId` in the state
  file stops a repeated command; unknown actions are acked `failed`; poll
  errors are logged at most once per 5 min and never stop trading. Dry-run
  mode does not poll. Restarted on the phone 22:35:49 UTC (pid 5983, one
  `BOT START` line; state flat, 0 trades today).
- **Checks done:** `node alerts/bot-test.mjs` 52/52 PASS (new: key guards,
  stale / not-running / dry-run 409, pending + rapid second press, TTL expiry,
  ack guards, ack clears command, new command after done, D1 write error);
  `test.mjs`, `test-e2e.mjs` 78/78 and `tracker-test.mjs` 69/69 still pass;
  Python local test on a fake E8 client: open trade -> CSV row `FLATTEN`
  (+$50 test), orphan position, already flat, pending entry + working order
  cancel, two tickets with `positionId`, close error kept state, unknown
  action, `lastCmdId` dedupe, offline poll, dry-run guard, zero failures;
  `bash alerts/deploy.sh` exit 0 (new `FLATTEN_KEY` secret); live: no key /
  wrong key -> 403 on both new endpoints, phone key on `/api/bot/command` ->
  `{ok:true, command:null}`; live flatten while flat: `POST /api/bot/flatten`
  -> pending `fl-1797978970-602c`, phone bot log
  `22:36:22Z FLATTEN OK command fl-1797978970-602c: already flat` (15 s after
  the post, bot flat), activity line shown on `/api/bot`, ack cleared the
  command, state file has `lastCmdId`, bot still live, flat, not disabled.
  APK v1.3: 37,799 bytes, sha256
  `109fefd28077c540754ec169c7ce3e16bba69fcb38d511753ad3d0a845f97344`;
  `aapt2 dump badging` versionCode 4 / versionName 1.3; apksigner v2+v3
  verified; manifest has `FlattenActivity` (dialog theme, not exported);
  compiled layout header text `FLATTEN`; dex has `FlattenKey`, `sendFlatten`,
  `fetchBotOnce`, `x-flatten-key`, `/api/bot/flatten`; phone copies
  `~/storage/downloads/BTMMBotWidget.apk` and
  `~/btmmhack-widget/BTMMBotWidget.apk` match the hash; `termux-open` exit 0
  (installer opened).
- **Not checked:** widget v1.3 install/update on the phone (the update tap is
  a user step; the installed version could not be read from Termux), the
  dialog and its buttons were not seen on a device, and a real close of an
  OPEN position through the button was not exercised (the bot was flat at
  test time; only the flat path ran live). The flatten logic with an open
  trade was checked only against a fake E8 client. New Worker request load:
  about 8,640/day when flat at the 10 s poll (more when a trade is open, 3 s
  poll); the free plan is 100k requests/day. The key in the APK can only
  queue a flatten (close-only, demo account); rotate `FLATTEN_KEY` and
  rebuild the APK to change it.

## 3x ADR dashboard Android widget (2026-12-22; table restored in v1.2 2026-12-23 01:04 UTC; v1.3 row fix + company logo 2026-12-23 01:45 UTC)

- **What it is:** a separate Android widget app, `BTMM 3x ADR`
  (`android/btmm-adr-widget/`, package `com.btmmhack.adrwidget`, version 1.3,
  versionCode 4, since 2026-12-23 01:45 UTC; v1.2 and earlier are history
  below). The home-screen widget is the "Market Maker dashboard: all
  pairs" table from the top of `/tracker`. Read only: it only calls public
  GET `/api/tracker`; nothing places or changes an order. Not financial
  advice.
- **What the widget shows:** the all-pairs table, with the same texts,
  numbers and colours as `mmRowHtml` on `/tracker`:
  - top bar: pink `↻ SYNC` cell (refresh now, same place as the bot widget),
    gold title `BTMM · 3x ADR DASHBOARD`, state cell LIVE green / STALE
    amber / NO DATA grey / ERROR red.
  - gold column headers: `SYMBOL` | `PF H/L` | `STATUS` | `REAL TIME` |
    `ADR PIPS` | `DR` | `3x ADR LADDER`.
  - one row per pair in page order (12 pairs), added with
    `RemoteViews.addView` from one row template; each row has height 0dp
    with a weight and each cell fills the row, so the table fills any widget
    size:
    - SYMBOL: blue cell (#2E7BD6), white bold text.
    - PF H/L: `0 PF L` / `0 PF H` grey when the peak is from today; `N PF L`
      green with white text / `N PF H` red with white text when the peak is
      from an earlier day (N = days back).
    - STATUS: gap between the peak and the day's extreme in x ADR
      (`0.52*ADR`), blue #3F6F9F, bright blue #1E86E0 at 3x ADR or more.
    - REAL TIME: gap between the peak and the current price in x ADR, same
      colours.
    - ADR PIPS: ADR(14) in pips (rounded), slate cell (#3D4B5C).
    - DR: day range (High - Low) in pips, one decimal, slate; red #C0392B
      when above ADR.
    - 3x ADR LADDER: highest cycle band touched today (`2x UP`), deep blue
      #1F5AA8; gold #CFA93C with dark text at 3x; `-` grey when none.
    - a pair without a cycle (WTI) shows `-` in PF H/L, STATUS and REAL TIME.
  - footer: `Run hh:mm UTC · 3x today N · week N · tap = /tracker`.
  - Tapping the table opens `/tracker`; `↻ SYNC` refreshes through the live
    service. With no pairs or no data a centred message replaces the rows.
- **Data:** compact payload v3 carries only what the table shows (time
  stamps, summary counts and per symbol: name, e8, empty, pip, price, high,
  low, adr, adrPips, path mult/side, cycle dir/peakLabel/peakPrice/peakTs);
  2,859 bytes against 41,654 for the full reply. A v2 payload (the v1.1 card
  format) left in the cache shows "Table needs fresh data / Tap SYNC to
  refresh" until the first fetch (~30 s). States: LIVE when the last phone
  fetch is <= 150 s old and the server `lastRun` is <= 15 min old; otherwise
  STALE with the last good table. No payload = NO DATA; bad reply = ERROR.
  `BootReceiver` restarts live updates after reboot only if the user turned
  them on. `MainActivity` has Start / Stop / Refresh now / Open 3x ADR
  dashboard, the status text and the table setup steps.
- **Build:** `VERSION_CODE=3 VERSION_NAME=1.2 bash android/btmm-adr-widget/build.sh`
  -> `android/btmm-adr-widget/dist/BTMMAdrWidget.apk` (33,708 bytes, sha256
  `5d8908b8ab1baf7e8dfeaf415d64dba36db949bac9b08d6212c33b6f867c9416`). Signed
  v2+v3 with the same key `android/btmm-adr-widget/btmm-adr-widget.jks`
  (password file `keystore.pass` mode 600, never printed; keep both to sign
  updates). Badging: package `com.btmmhack.adrwidget`, versionCode 3,
  versionName 1.2, minSdk 26, targetSdk 34, label `BTMM 3x ADR`, widget label
  `3x ADR Dashboard`; User-Agent `btmm-adr-widget/1.2`. Layouts
  `res/layout/widget_adr.xml` (table) and `res/layout/widget_adr_row.xml`
  (one row); 3 drawables in `res/drawable` (`ic_launcher_fg`, `ic_stat`,
  `widget_bg`).
- **Checks done:** build exit 0; `apksigner` v2+v3 verified true; badging
  versionCode 3 / versionName 1.2; `aapt2 dump xmltree`: resizeMode 3
  (horizontal|vertical), minResize 220/230 dp, targetCell 4x5; 21 `R.id`
  references in the provider = 21 ids in the two layouts; 13 weights in
  `widget_adr.xml` + 8 in `widget_adr_row.xml`. Table logic (pure Java
  `Tracker.java`, no Android imports) compiled and run on a desktop JVM with
  org.json against live `/api/tracker`: all 21 fields per row (text,
  background colour, text colour of the 7 cells) equal to the real page
  `mmRowHtml` (extracted from `TRACKER_PAGE_HTML` and run in Node) for 12/12
  live pairs and 8 synthetic rows (0.5x + 3x DOWN ladder, 2x UP, 1.5x DOWN,
  status and real time at 3x ADR hot with DR above ADR, peak today -> grey
  `0 PF L`, empty symbol, no cycle with a band, empty band list). States
  checked: LIVE, STALE, stale cron, NO DATA, ERROR, no pairs, and the v2
  card payload guard (shows "Table needs fresh data / Tap SYNC to refresh").
  Compact payload 2,859 bytes (full reply 41,654). APK copied to the phone
  as `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (sha256 matches); `termux-open`
  exit 0 (installer opened). The user tapped Update: the installed `base.apk`
  sha256 now matches this v1.2 build and `pm list packages --show-versioncode`
  shows versionCode 3 (01:04 UTC). An `APPWIDGET_UPDATE` broadcast was sent
  from Termux (`am broadcast ... AdrWidgetProvider`) to re-render the widget
  and start the live service; Termux cannot see the other app's process or
  files (`ps` / `shared_prefs`), so the service run was not seen.
- **Not checked:** the widget display, the SYNC tap and resizing were not
  seen on the phone (no emulator or device screen here).
- **Setup on the phone (user taps):** the app is updated to v1.2 (same key;
  app data and the placed widget stay). After the update the widget can show
  "Table needs fresh data / Tap SYNC to refresh" for up to 30 s: the cached
  v2 card payload has no table fields; the live service fetches new data at
  once, or tap SYNC once. To re-add: long-press the home screen > Widgets >
  **BTMM 3x ADR** > add **3x ADR Dashboard** (4x5, resize from 220x230 dp).
- **History:**
  - v1.1 (versionCode 2, 2026-12-23 00:50 UTC): one `/tracker` pair card at
    a time with `‹` / `›` arrows (APK 55,548 bytes, sha256
    `3174b730ce194b381a36a84ee2c54924bd6a38e49973e2c2a1dc4aa7766b63df`,
    installed 00:54 UTC). The user rejected it: "no meant that I want this
    dashboard we made to be the widget", with the `/tracker` table
    screenshot. Replaced by v1.2.
  - v1.0 (versionCode 1, 2026-12-22 21:14 UTC): first all-pairs table
    widget, APK 33,708 bytes, sha256
    `66b8274f924f407cef30635ace83476a65c44713d3e704cb6c83f11167e30962`.
    v1.2 brings this table back, with a v2 payload guard and the User-Agent
    `btmm-adr-widget/1.2`.


## Widget button vibration v1.5 (2026-12-23 02:21 UTC)

The user asked for tactile feedback when a button on the dashboard widget is
tapped. Added to the BTMM 3x ADR app (`com.btmmhack.adrwidget`, version 1.5,
versionCode 6); the bot widget app is not changed.

- **`Haptic.java`:** one short vibration (25 ms, strength 180 of 255, one
  shot) through `VibratorManager` (Android 12+) or `Vibrator`. It does nothing
  when the phone has no vibrator. Needs `android.permission.VIBRATE` (added).
- **Where it runs:** widget views belong to the launcher, so
  `performHapticFeedback` is not available. The tick runs in our own code:
  - `DashWidgetProvider.onReceive`: `‹` (`DASH_PREV`), `›` (`DASH_NEXT`) and
    `SYNC` (`DASH_REFRESH`).
  - `AdrWidgetProvider.onReceive`: `SYNC`.
  - `OpenActivity` (new, invisible, `Theme.Translucent.NoTitleBar`): the table
    tap of both widgets now starts this activity through
    `PendingIntent.getActivity` (request codes `id*10` / `1`, flags
    `NEW_TASK | CLEAR_TASK | EXCLUDE_FROM_RECENTS`). It vibrates, opens the
    page URL with `ACTION_VIEW`, and calls `finish()` at once.
- **Other:** User-Agent `btmm-adr-widget/1.5`; `build.sh` defaults 6 / 1.5;
  app help text notes the vibration.
- **Checks:** `bash android/btmm-adr-widget/build.sh` exit 0: 58,586 bytes,
  sha256 `725019362ba1f5804aeec12a8fa6e608fb5c67c80c2afb2e6e684208ae95b349`;
  badging versionCode 6 / versionName 1.5; apksigner v2+v3 verified;
  `aapt2 dump badging` lists `android.permission.VIBRATE`; `aapt2 dump xmltree`
  shows `.OpenActivity` (exported=false, noHistory=true,
  excludeFromRecents=true, theme `@android:style/Theme.Translucent.NoTitleBar` =
  0x01030010); dex has `Haptic`, `OpenActivity`, `createOneShot`,
  `getDefaultVibrator`, `btmm-adr-widget/1.5`; `javap -c` shows `Haptic.tick`
  calls in `DashWidgetProvider` (2: refresh and prev/next), `AdrWidgetProvider`
  (1) and `OpenActivity` (1), and `OpenActivity.pending` for the table tap in
  both providers.
- **Phone:** APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk`, sha256 matches; `termux-open`
  exit 0 at 02:21 UTC. The phone had adrwidget versionCode 5 (the user had
  updated v1.4); the user must tap Update for v1.5.
- **Not checked:** the vibration itself, the table tap through `OpenActivity`
  (opens the browser and closes), the arrow and SYNC taps on the phone. Termux
  cannot tap the widget or read the app screen.

## 3 Page Dashboard widget v1.4 (2026-12-23 02:13 UTC)

The user asked for the three live pages (`/`, `/tracker`, `/bot`) in one Android
widget, with arrow cells to change the page, in the same Market Maker table
style as the 3x ADR dashboard widget. It is a third widget provider in the
same app (`BTMM 3x ADR`, package `com.btmmhack.adrwidget`, version 1.4,
versionCode 5). No worker change, no deploy.

- **Widget "3 Page Dashboard"** (`DashWidgetProvider`, `widget_dash.xml`,
  `widget_dash_row_a.xml`, `dash_widget_info.xml`): 4x5 default (270x320 dp),
  resizable 240x230 dp+. Top bar: blue `‹` cell (`w_prev`), pink `↻ SYNC`
  (`w_sync`), gold title cell with the company logo and page title
  (`BTMM · ALERTS` / `BTMM · TRACKER` / `BTMM · DEMO BOT`), blue `›` cell
  (`w_next`), state cell (`w_state`, min 46 dp). Footer starts `Page N/3 · …`
  and ends `tap = /…`.
- **Pages:**
  - 1 ALERTS (`/api/status`): table SYMBOL | PRICE | LW HIGH | ST | DIST |
    LW LOW | ST | DIST; one row per pair from `widget_dash_row_a.xml` added
    with `RemoteViews.addView`; the row box is cleared with `removeAllViews`
    first. State cells ARMED (deep blue), FIRED (gold, dark text), BEYOND
    (red); NEAR DIST cells gold with dark text (50 pips, warning only).
    State cell: LIVE green, STALE gold, OFF red with white text when live and
    alerts are off, NO DATA grey, ERROR red.
  - 2 TRACKER (`/api/tracker`): the same table as the 3x ADR widget, rows
    from `widget_adr_row.xml` into `t_rows` (cleared with `removeAllViews`).
  - 3 DEMO BOT (`/api/bot`): five header + value tables (SYMBOL/MODE/TRADES/
    P&L/STREAK; OPEN/SESSION/NEXT; ACCOUNT/STRATEGY/RISK/PHASE; SERVICE/PID/
    NY TIME/DAY; LAST EVENT full width). Read only: no FLATTEN cell here.
- **Arrows:** `w_prev` / `w_next` send explicit broadcasts `DASH_PREV` /
  `DASH_NEXT` with the widget id, data URI `btmmdash://<action>/<id>` and
  request code `id*10+1` / `id*10+2`. The page of each widget is saved in the
  service prefs key `dash_page_<id>` (removed in `onDeleted`). Wrapping:
  `‹` on 1 -> 3, `›` on 3 -> 1. Tap on the table opens the URL of the page
  shown (request code `id*10`); SYNC sends `DASH_REFRESH` (`id*10+3`).
- **Service and API:** `Api` fetches `/api/tracker`, `/api/status` and
  `/api/bot` every 30 s (`AdrStatusService.tick`), each with its own compact
  payload and error slot; User-Agent `btmm-adr-widget/1.4`. Notification text
  `BTMM widgets are live`. App screen: subtitle and help text describe the
  new widget; status line adds `3 Page widget: Alerts <state> · Tracker
  <state> · Bot <state>`.
- **Checks:**
  - `VERSION_CODE=5 VERSION_NAME=1.4 bash android/btmm-adr-widget/build.sh`
    exit 0: 58,586 bytes, sha256
    `2e4169a4561beca35f5d15594993b8cf4b015586f7c67254feea8648fb037cba`;
    badging versionCode 5 / versionName 1.4; apksigner v2+v3 verified, same
    signer `CN=BTMMHACK` (cert sha256 `ae1e8cd4…`).
  - `aapt2 dump xmltree`: receiver `.DashWidgetProvider` exported with
    `APPWIDGET_UPDATE` and meta-data `android.appwidget.provider` =
    `@xml/dash_widget_info`; resources include `layout/widget_dash`,
    `layout/widget_dash_row_a`, `xml/dash_widget_info`. Every `R.id` used by
    `DashWidgetProvider` exists in the layouts (68 ids, no duplicates).
  - dex has `btmm-adr-widget/1.4`, `/api/status`, `/api/bot`, `/api/tracker`,
    `DASH_PREV`, `DASH_NEXT`, `DASH_REFRESH`, `dash_page_`, `btmmdash://`,
    `DashWidgetProvider`, `BTMM · DEMO BOT`, `BOX TMRW`.
  - Desktop JVM test (`Dash.java` + `Tracker.java`, org.json) with live
    `/api/status`, `/api/bot`, `/api/tracker`: compact status 2,629 bytes
    (from 14,225), compact bot 635 bytes (from 1,560). 12/12 alerts rows
    match the page `cardHtml` logic (symbol, price, levels, states, dist,
    colours); bot cells match `/bot` (LIVE, ARMED DEMO, 0/12, $0.00, 0/3,
    FLAT, FINISHED, BOX TMRW 08:00 NY, `22:36 FLATTEN OK COMMAND ...`,
    SIM-MXVC10Y1F1FC, 0800-30m, 0.1%, FINISHED, RUN, 5983, 20:56 NY,
    2026-12-22); tracker 12 rows LIVE, footer `Page 2/3 · 01:54 UTC · 3x
    today 0 · week 0 · tap = /tracker`.
  - State cases: null -> NO DATA; bad JSON -> ERROR; v2 payload -> STALE
    "Alerts need fresh data"; old fetch or old cron -> STALE; alertsOff ->
    OFF red; no pairs -> LIVE + `no pairs` footer; bot: no publish -> NO DATA,
    disabled -> DISABLED red, not running -> BOT OFF red + service DOWN red,
    outer live false or old fetch -> STALE, open trade -> `BUY 0.2` hot blue,
    12/12 trades hot blue, negative P&L -> red `-$45.50`, streak 2/3 gold.
  - APK copied to the phone `~/storage/downloads/BTMMAdrWidget.apk` and
    `~/btmmhack-adr-widget/BTMMAdrWidget.apk`, sha256 matches; `termux-open`
    exit 0 at 02:13 UTC. `build.sh` defaults are now 5 / 1.4, so a plain
    `bash android/btmm-adr-widget/build.sh` gives the same version (APK bytes
    differ between builds; 58,586 bytes both times). Phone had adrwidget versionCode 4 when the installer
    opened; the user must tap Update.
- **Not checked:** the widget display on the phone (three pages, arrow taps,
  SYNC, resize) was not seen. The user must update the app, add "3 Page
  Dashboard" from the widget list and tap the arrows.

## Company logo across the products + 3x ADR widget v1.3 (2026-12-23 01:45 UTC)

The user sent the BTMMHACK company logo (two rising zigzag arrows, orange above
blue, with four source bars on white) and reported two widget faults: the
dashboard showed the pair list two times, and repeated resize or screen swipes
squeezed the rows until no text was left. Both faults had one cause.

- **Widget fix (v1.3, versionCode 4):** the launcher re-applies the same widget
  layout to the existing view tree on each update (`RemoteViews.reapply`).
  `AdrWidgetProvider` built a new `RemoteViews` and added 12 rows with
  `rv.addView(R.id.w_rows, row)` on every update, so each refresh or resize
  added another set of rows (2 sets, then 3, ...), and every row got a smaller
  share of the fixed table height until the text was clipped away. Fix:
  `rv.removeAllViews(R.id.w_rows)` before the rows are added (the documented
  way to clear children when a `RemoteViews` is re-applied).
  `onAppWidgetOptionsChanged` now passes its `newOptions` bundle straight to
  the scale function, so a resize uses the new size at once. Title text 9.5sp
  to make room for the logo.
- **Logo files (both widget apps):** recreated as vector art from the user's
  image: `res/drawable/ic_company_logo.xml` (78x68, white rounded badge so the
  navy parts stay visible), `res/drawable/ic_launcher_fg.xml` (adaptive icon
  foreground, centered in the 66dp safe zone; `icon_bg` is now white
  `#FFFFFF`), `res/drawable/ic_stat.xml` (white logo mark for the notification
  icon).
- **Logo places:** 3x ADR widget title cell (`w_logo` ImageView with layout
  weight next to `w_title`; `applyScale` scales its top/bottom inset); 3x ADR
  app screen header (56x49 dp logo next to the title); NSDQ bot widget v1.4
  (versionCode 5) title cell, app screen header, launcher icon and notification
  icon; the `/`, `/tracker` and `/bot` page headers (40x35 px white badge
  before the `<h1>`, `.brand` / `.logo` CSS) and the favicon on all three pages
  (logo SVG data URI).
- **Web checks:** `node --check` on the three modules ok; `test.mjs`,
  `test-e2e.mjs` 95/95, `tracker-test.mjs` 69/69 and `bot-test.mjs` 52/52 all
  pass; `bash alerts/deploy.sh` exit 0 (script upload, secrets, cron, pages,
  tracker 12 pairs, bot live). Live pages in the browser at 390 px: logo badge
  shown left of the title on `/`, `/tracker` and `/bot`; the title wraps to two
  lines on `/` and `/tracker`; no horizontal overflow; no console errors;
  tracker table 12 rows. Screenshots
  `shots/logo_{alerts,tracker,bot}_mobile_2026-12-23.png`.
- **Android checks:** both APKs build exit 0.
  - 3x ADR v1.3: 37,882 bytes, sha256
    `bfb245ae34679390f76698c23f6731bda8e4af8771ed10d254a27b1e73636d2b`;
    badging versionCode 4 / versionName 1.3; User-Agent
    `btmm-adr-widget/1.3`; apksigner v2+v3 verified.
  - Bot v1.4: 41,973 bytes, sha256
    `a8bf06f3ff6a77cc6dfcf1536864c84e8ddf58d42604417e376b96e45050d826`;
    badging versionCode 5 / versionName 1.4; User-Agent
    `btmm-bot-widget/1.4`; apksigner v2+v3 verified.
  - `aapt2 dump xmltree`: `w_title_box` LinearLayout with `w_logo` ImageView
    (`src` = ic_company_logo) and `w_title` TextView in both widget layouts;
    every `R.id` used by both providers exists in the layouts (22 adr / 24
    bot); dex has `removeAllViews`; `javap -c` shows `removeAllViews` in
    `buildViews` before `addView`; `icon_bg` = #FFFFFFFF.
  - Both APKs copied to the phone (`~/storage/downloads/` and
    `~/btmmhack-adr-widget/` / `~/btmmhack-widget/`), hashes match;
    `termux-open` exit 0. The user updated both apps: `pm list packages
    --show-versioncode` shows adrwidget versionCode 4 and botwidget versionCode
    5; installed `base.apk` sha256 values match the builds (01:46 UTC).
- **Not checked:** the widget display on the phone, the resize behaviour and
  the SYNC tap were not seen (Termux cannot read the other app's screen, process
  or files); the logo was seen in the browser pages and as a rendered SVG, not
  in the Android app, widget or launcher.

## /tracker pair card redesign (2026-12-22 22:57 UTC)

The user sent two GBPCAD mockups and chose the first design for the pair
cards on the `/tracker` page (the second mockup was the old card). The change
is page HTML/CSS/JS only, inside `TRACKER_PAGE_HTML` in `alerts/adr_tracker.mjs`
(new `cardHtml`, `tgtCell`, `pipU` and `pc-*` CSS). `/api/tracker` data,
rules and alert logic are unchanged. Worker deployed, `deploy.sh` exit 0.

Each card now has:
- Header block: symbol (with E8 code below when different), big price, change
  vs day open in % and pips (green up / red down), Day Open, ADR(14), EMA50 (15m).
- Cycle pill bar: green "UP CYCLE • PFL • LEVEL I" + "BULLISH BIAS", red
  "DOWN CYCLE • PFH • ..." + "BEARISH BIAS", grey "NO CYCLE YET" + "NEUTRAL"
  when there is no cycle. The CHOP warning stays as a small yellow line.
- DAY'S ADR PROGRESS: Day Low / Current / Day High, gradient bar (scale 0 to
  1.25x ADR) with a knob at (high - low) / ADR, a dashed 1.0x ADR mark at
  80%, "0.79x ADR Used (67 pips / 85 pips)" (green; yellow at 1.0x or more)
  and "Peak 1.83125 (PFL at 06:45) • +0.79x ADR off peak" (date added when
  the peak is not from today).
- TARGET TABLE: only the 0.5x, 1x and 3x rows (3x gold); down values show
  "(-44 pips)", up values "(+42 pips)"; touched bands are green with a check.
- NEXT TARGET box: "LEVEL II at 1.83975 (44 pips away)" and "Intraday Levels:
  Level I [Active] → Level II [Next]"; "all cycle levels reached" after Level
  III; waiting text when there is no cycle.

The card no longer shows the Range H/L multiples, the 1.5x/2x/2.5x rows, the
5-day H/L numbers and today's path. Those stay in the all-pairs table, in the
band data and in the week panel. Checks: tracker-test 69/69, bot-test,
test.mjs and test-e2e pass; live page at 390 px and 1280 px: 12 cards, no
horizontal overflow, 3 columns on desktop, console clean. Screenshots:
`shots/tracker_card_gbpcad_mobile_2026-12-22.png`,
`shots/tracker_card_nas100_mobile_2026-12-22.png`,
`shots/tracker_card_wti_mobile_2026-12-22.png`,
`shots/tracker_cards_desktop_2026-12-22.png`. The Android 3x ADR widget is
not changed in that task; it got the same card style in v1.1 on 2026-12-23
(see the 3x ADR widget section above).

## Alerts ON/OFF switch (2026-12-22 23:10 UTC)

The user asked for an OFF button on the weekly alerts dashboard. The `/` page
now has a master switch at the top, in the header row: green
`ALERTS ON - tap to turn OFF` (class `on`) or red `ALERTS OFF - tap to turn ON`
(class `off`), next to the sound button. Tapping OFF asks for confirmation,
then calls `POST /api/alerts-off` with header `x-ui-key` (same private edit
key as the pair selection) and body `{"off":true}`; tapping the red button
turns alerts back ON with no confirmation. Without the edit key the button is
disabled (`Read-only view...`), and the API returns 403.

What OFF does:
- No ntfy push for new weekly or tracker alerts, and no feed-error push.
- New alerts are still detected and kept in the alert list, marked
  `muted: true` and `pushed: false`; the Recent alerts list shows
  `alerts were off (no push)`. Alert states (ARMED/FIRED/BEYOND) and the
  tracker keep running.
- The Termux alert client skips notifications while `alertsOff: true` or for
  `muted` alerts, and marks them as seen.
- The dashboard itself sends no sound or browser notification while OFF (and
  resets its sound button to off). An orange banner under the header shows
  `Alerts are OFF since <time>...`.
- The 2-minute check, the ADR tracker, the week panel and the page refresh
  keep running. `alertsOff` and `alertsOffAt` are in `/api/status`.

Storage: KV key `alerts_off` = `{"off":true,"at":<ts>}` or
`{"off":false,"at":0}` (separate key, so a check that is writing `state`
cannot overwrite the switch). `/api/alerts-off` checks: no key -> 403, wrong
key -> 403, bad body -> 400. `deploy.sh` now checks the 403 and prints
`alertsOff` in the run summary.

Live checks (2026-12-22 23:08-23:10 UTC): `deploy.sh` exit 0; `POST
/api/alerts-off` without key 403; wrong key 403; bad body 400; OFF -> 200 with
`alertsOff:true` and time, `/api/status` shows it, 34 alerts and 12 pairs
untouched; ON -> 200 with `alertsOff:false`, `alertsOffAt:0`. Browser (390 px,
private key saved in that browser): button ON -> confirm -> OFF (red button,
orange banner, `Alerts are OFF.`, API `alertsOff:true`) -> ON again (green
button, banner hidden, API `alertsOff:false`), no horizontal overflow.
Screenshots: `shots/weekly_alerts_on_mobile_2026-12-22.png`,
`shots/weekly_alerts_off_mobile_2026-12-22.png`. Tests: `test.mjs` 38/38,
`test-e2e.mjs` 95/95 (includes muted push, switch guards, page script syntax),
`tracker-test.mjs` 69/69, `bot-test.mjs` 52/52. Phone client update and live
OFF/ON check as above. Not checked: a real alert arriving while OFF (tested
with fake runs and a fake status server only), ntfy push (no ntfy call is made
while OFF), and other browsers (the private key is needed there).

## Pair Chart widget v1.6 + /api/charts (2026-12-23 02:45 UTC)

The user asked for a candlestick chart widget like the attached reference image
(light rounded card, blue/red daily candles, dotted grid, right price axis,
dashed last-price line with a blue dot and a bold blue price, month labels,
title `Germany 40 · D1`) with the Asia range added, one widget per watchlist
pair.

Worker:
- `pair_chart.mjs` (new): builds D1 candles from E8 `e8_trade_history`
  resolution `60` (1h, 110 calendar days ≈ 1,845 bars per pair, 12 calls) with
  the same UTC-day rollup rules as the tracker (first bar 00:00 UTC, n ≥ 60 %
  of the median bars per day, stub days dropped, today's running day kept; 66
  candles kept). Asia range per day = high/low of the 1h bars that start
  00:00–07:00 UTC (README definition); a day needs at least 3 bars. Today's
  Asia range is forming while the session runs.
- Stored in the same KV state value as `st.charts` (no extra KV writes). The
  existing 2-minute cron rebuilds charts at most every 1800 s (`CHART_TTL_SEC`);
  errors retry after 300 s; a failed pair keeps its old candles. 12 E8 calls
  per rebuild, at most 576/day.
- `GET /api/charts` -> `{ok, v:1, builtAt, ttl, keep, day, asia:{from,to},
  symbols:[{e8, name, prec, pip, d1:[[t,o,h,l,c]], asia:[[t,h,l]], builtAt}],
  errors}`. Live at 02:34 UTC: 12 symbols, 66 candles + 66 Asia rows each,
  `errors: []`, 60,020 bytes.
- `chart-test.mjs`: 46/46 checks; `test.mjs`, `test-e2e.mjs`,
  `tracker-test.mjs`, `bot-test.mjs` still pass. `deploy.sh` uploads
  `pair_chart.mjs` and checks `/api/charts`. Deployed 02:33 UTC (exit 0).

Android (same app `BTMM 3x ADR`, v1.6, versionCode 7, UA `btmm-adr-widget/1.6`):
- New widget "Pair Chart" (`ChartWidgetProvider`, `chart_widget_info.xml`,
  `widget_chart.xml`): 4×4 default (270×290 dp), resizable 230×200 dp+; pink
  SYNC, gold title with the company logo (`BTMM · <pair> · D1`), state cell
  (LIVE / STALE / NO DATA / ERROR). Tap the chart -> short vibration then
  `/tracker` (OpenActivity); tap SYNC -> vibration + refresh all APIs.
- One pair per widget: adding the widget opens `ChartConfigActivity` (pair
  picker with the watchlist from the chart payload, or the fallback list),
  saved per widget id in `chart_pair_<id>`.
- `ChartDraw.java` draws the chart into a Bitmap (RGB_565, capped 320,000 px
  ≈ 640 KB, well inside the 1 MB Binder limit): light rounded card `#F5F7FB`,
  dotted grid, right price axis with nice levels, blue `#2F7FE0` up / red
  `#E5484D` down candles, gold Asia band `#E0A100` at 25 % alpha behind each
  candle, dashed gold AH / AL lines and labels at the latest Asia high and low,
  legend `Asia 00:00–07:00 UTC`, dashed blue last-price line with a blue dot
  and bold blue price, month labels `Oct / Nov / Dec`. The live last price and
  today's candle are merged from the fresh tracker payload when it is less
  than 150 s old.
- Footer: Asia H, L and size in pips of the latest Asia session (with its date
  when the newest candle has no Asia range yet).
- `ChartData.java` (payload compact, states, `displayName`: DAX Germany 40,
  DOW US 30, NSDQ US Tech 100, SP S&P 500, WTI WTI Crude Oil, BTCUSD Bitcoin,
  6-letter FX GBP/AUD), `Api.java` (`fetchCharts`, `currentCharts`, prefs keys
  `charts_*`), `AdrStatusService` fetches charts every 30 s and renders the
  chart widgets, `MainActivity` status line + help text, `build.sh` 7 / 1.6.
- Checks: `build.sh` exit 0, 75,277 bytes, sha256
  `41be7c3821c979fbaf5d97d6e4144b2a8f69370b0c850fb68deb17095af8168a`,
  apksigner v2+v3; badging versionCode 7 / versionName 1.6; manifest:
  `ChartConfigActivity` exported, `Theme.Material.NoActionBar`,
  `ChartWidgetProvider` receiver, `chart_widget_info` configure =
  `ChartConfigActivity`, 4×4, minResize 230×200; dex strings (`/api/charts`,
  `btmm-adr-widget/1.6`, `chart_pair_`, `ChartDraw`); dexdump shows
  `Haptic.tick` + `renderOne` in the picker and `setImageViewBitmap`; desktop
  JVM test of `ChartData` / `ChartDraw` helpers against live `/api/charts` +
  `/api/tracker`: 47/47 (12 pairs, DAX 66 candles + 66 Asia rows, footer
  texts, state cases, live price merge, axis helpers). The layout was also
  drawn on the desktop with a Python copy of the same geometry
  (`shots/preview_pair_chart_{dax,gbpusd,dax_big}_mock.png`); that is a mock,
  not the Android output.
- Phone: APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open` run
  02:45 UTC; the user tapped Update: `pm` shows adrwidget versionCode 7 at
  02:46 UTC. Add "Pair Chart" once per pair.
- Not checked: the widget on the phone (bitmap clarity, label placement,
  candle and Asia band look, pair picker, SYNC and chart taps, resize).

## Pair Chart v1.7: live Asia-session card + gold Asia box (2026-12-23 03:10 UTC)

The user asked to change the whole look of the Pair Chart widget to the FxBlue
market-data card style (small white card, pair name + timeframe at the top,
mini candlestick chart below) and to draw the Asia box. A whole-day chart is
too small in a widget, so the chart shows the Asia session only: 00:00 UTC
(Asia open) to 07:00 UTC (London open), the Asia range window of this project.

Worker (`pair_chart.mjs` v2, `/api/charts` v2):
- Chart = today's Asia session in 5-minute (M5) candles, 84 slots across the
  width (00:00 to 07:00 UTC), plus `asiaH` / `asiaL` = highest high / lowest
  low of that session.
- Source: the 1-minute candles the 2-minute cron already fetches for every
  pair (`e8_trade_history` resolution "1", countBack 8, forming minute
  included). Each run merges them into M5 buckets: first 1m open = bucket
  open, max high, min low, last 1m close = bucket close. No extra E8 call in
  the normal path. A backfill call (resolution "1", from 00:00 UTC to now)
  runs only when the last merge is older than 420 s (missed cron runs, or the
  first run of the day after 00:07 UTC) and the pair has bars today.
- After 07:00 UTC + 10 min grace the session is complete: it is kept for the
  rest of the day and no more 1m bars are stored. A new UTC day starts a new
  session. Weekend, holiday or before the first candle: the last saved
  session is served (up to 4 days old).
- Stored in the same KV state value (`st.charts`), so no extra KV writes.
  Live `/api/charts` at 03:05 UTC: 12 pairs, 38 M5 buckets each (00:00-03:05,
  no gaps), `asiaH` / `asiaL` equal to the bucket extremes, 22.4 KB (was 60 KB
  with the D1 history).
- `chart-test.mjs` rewritten: 102/102 checks (merge open rules, window edges
  06:59 in / 07:00 out, incremental merge, backfill, 07:00 grace, weekend
  keep, Monday rollover, late first run, old session drop > 4 days, error
  keeps old, fatal rethrow, v1 state replaced, status v2). `test.mjs`,
  `test-e2e.mjs`, `tracker-test.mjs`, `bot-test.mjs` pass. Deploy 03:09 UTC
  exit 0.

Android (same app `BTMM 3x ADR`, v1.7, versionCode 8, UA `btmm-adr-widget/1.7`):
- New card layout `widget_chart.xml` + `chart_card_bg.xml`: dark outer
  background `#18232F` (same as the other widgets) with a white rounded card
  `#FFFFFF` (border `#C9D2DE`, 6 dp corners). Header inside the card: company
  logo, pair name (`GBP/USD`, `Germany 40`), `M5` tag, session date (`Today`
  or `Fri 18 Dec` on a weekend), state chip (`LIVE` / `STALE` / `NO DATA` /
  `ERROR`), pink `SYNC` chip (haptic). Footer: `Asia 00:00–07:00 UTC · H … ·
  L … · … pips`.
- `ChartDraw.java` rewritten: white chart area, blue `#2F7FE0` up / red
  `#E5484D` down M5 candles, dotted light hour lines (01:00-06:00 UTC), gold
  Asia box `#E0A100` (14 % fill, dashed `#C9941A` border) whose right edge
  follows the newest candle (grows to the right while the session runs, full
  width after 07:00 UTC), `ASIA` tag, gold `H …` / `L …` values on the right,
  dashed blue live-price line with a blue dot and bold blue price, time labels
  `00:00`, `03:00`, `07:00` under the plot. The live price from the tracker
  payload (younger than 150 s) moves the line and dot all day; after 07:00 UTC
  the candles stay as the completed Asia session.
- Pair picker unchanged (`ChartConfigActivity`, one pair per widget in
  `chart_pair_<id>`). `ChartData.java` v2 (M5 model, `sessionLabel`,
  `footer`), `ChartWidgetProvider` new header fields and bitmap size (chart
  area = widget − padding − header − footer; cap 320,000 px as before),
  `MainActivity` help text, `Api` UA 1.7, `build.sh` 8 / 1.7.
- Checks: build exit 0, 75,353 bytes, sha256
  `69538d344e53050511ce5f63f6bbba45e1fa8f485c59ce5dd703deb2e3c11346`,
  apksigner v2+v3; badging versionCode 8 / versionName 1.7; manifest and
  resources (`chart_card_bg`, `widget_chart`, `chart_widget_info`), new ids
  `w_card`, `w_tf`, `w_date` present, no missing ids; dex has
  `btmm-adr-widget/1.7`, `/api/charts`, `chart_card_bg`; desktop JVM test of
  `ChartData` / `ChartDraw` helpers on live `/api/charts` v2 + `/api/tracker`:
  67/67 (12 pairs, DAX 39 M5 candles at 03:05, footer texts, weekend session
  label, states incl. v1 payload -> STALE, bucket math). Desktop Python mock
  of the card layout and chart geometry against live data:
  `shots/preview_pair_card_{dax,gbpusd,wti}_live_mock.png` and
  `shots/preview_pair_card_gbpjpy_small_mock.png` (mock, not Android output).
- Phone: APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open` run
  03:11 UTC; phone had versionCode 7. The user tapped Update: at 03:12 UTC
  `pm` shows versionCode 8 and the installed APK sha256 starts `69538d34…`
  (same as the build). Live `/api/charts` at 03:12:23 UTC: GBPUSD 39 buckets
  (00:00-03:10), no gaps, `errors: []` — the chart grows with each cron run.
- Not checked: the widget on the phone (card and chart look, text sizes, the
  box growth during the session, box spanning the full width after 07:00 UTC,
  live price line, pair picker, SYNC and chart taps, resize).

## News Releases widget v1.8: ShowMyTrades economic calendar + /api/news + /news (2026-12-23 03:35 UTC)

The user asked for a "news release widget" of high-priority economic releases,
with buttons and toggles to change what it shows, "fueled by that btmm logo
API". The secret `BTMM_LOGO` is an OHLC.io Free-plan key (US stocks/ETFs daily
bars, tested 2026-12-23 02:50 UTC): news and indicators return HTTP 403
`capability-not-entitled` on it, and OHLC.io has no economic calendar. So the
widget uses another source. In chat the user picked the ShowMyTrades free
calendar and the simpler toggle set (impact and window only). Short design:
`btmm_desk/out/news_widget_design.md`.

Source (tested live 03:15 UTC; free, no key, no signup):
`GET https://showmytrades.com/api/public/calendar/v1?days=7&impact=high,medium&format=json`
- 9 currencies (USD, EUR, GBP, JPY, AUD, NZD, CAD, CHF, CNY), impact
  high/medium/low, UTC time, forecast, previous, actual, status
  (scheduled / moved / tentative), id.
- Sample at 03:15 UTC: 39 events in 7 days (10 high, 29 medium; 15 with a
  forecast; 5 moved, 1 tentative). No actual value was in the sample (nothing
  had released yet), so the actual field filling in is not proven.
- Not picked: FXMacroData free (USD only, no forecasts, values 15 min late,
  $50/month for all currencies); Forex Factory weekly feed (no actual values,
  HTTP 429 after repeated calls); Finance Calendar ($4.99/month).
- Attribution is not required by the source; the page gives credit anyway
  ("Economic calendar by ShowMyTrades").

Worker (`news_calendar.mjs` v1):
- `refreshNews(env, st, now)` runs in the 2-minute cron (after the charts
  step): it fetches the calendar when there is no saved copy, when the saved
  copy is older than `NEWS_REFRESH_SEC` (600 s = 144 calls/day) or when the
  last try failed more than `NEWS_RETRY_SEC` (120 s) ago. Saved in `st.news`
  in the same KV state value (no extra KV writes). A failed fetch keeps the
  saved events and records `lastErr`; it never fails the run.
- Trimmed event: `t` (UTC seconds), `ccy`, `imp` (high | medium), `title`,
  `f` forecast, `p` previous, `a` actual, `s` status. Rows older than 1 h
  before the fetch or more than 7 days + 1 h ahead are dropped; low impact is
  dropped; sorted by time; duplicate ids dropped; cap 250. An empty list is a
  valid reply.
- `GET /api/news` -> `{ok, v:1, now, builtAt, fetchedAt, ageSec, stale,
  staleAfter:1800, refreshSec:600, days:7, source:{name,page,attribution},
  events:[{t,ccy,imp,title,f,p,a,s}], errors}`. `stale` when there is no copy
  or the copy is older than 1800 s; events released more than 1 h ago are left
  out at serve time.
- `GET /news` -> dark page in the look of `/bot`: state pill (LIVE / STALE /
  NO DATA / ERROR), filter buttons HIGH | HIGH+MED and TODAY | 24H | WEEK, the
  next-release line, a table of the week (UTC day headers; columns UTC, CCY,
  Impact, Event, Forecast, Previous, Actual, Status), and a poll of
  `/api/news` every 60 s. The filter buttons are client-side only (the same
  two filters as the widget).
- `news-test.mjs`: 130/130 checks (normalise filters/cuts/sort/dedupe/cap;
  fetch / refresh / retry / error paths; old copy kept on error; status shape
  and stale boundaries; 40-event payload size; page strings and script
  parse). The other tests still pass: chart-test 102/102, test.mjs,
  test-e2e.mjs, tracker-test.mjs, bot-test.mjs. Deployed 03:26 UTC and again
  03:35 UTC (favicon line), exit 0.
- Live 03:26 UTC: ok true, v 1, 38 events (9 high, 29 medium; 5 moved,
  1 tentative), 5,118 bytes, errors []. `/news` opened in the browser: LIVE,
  38 events stored, the default view (HIGH + 24H) showed today's 6 HIGH rows,
  next `13:30 UTC CAD GDP MoM`; clicking HIGH+MED and WEEK redrew 43 rows
  (38 events + 5 day headers) and the next line changed to `08:00 UTC EUR
  GDP QoQ (ES)`. The first load logged one console 404 (favicon); the favicon
  link was added and the Worker redeployed. After that deploy the page was
  checked with `curl` only (HTTP 200).

Android (same app `BTMM 3x ADR`, v1.8, versionCode 9, UA `btmm-adr-widget/1.8`):
- 4th widget "News Releases" (`NewsWidgetProvider`, `widget_news.xml`,
  `widget_news_row.xml`, `news_widget_info.xml`, receiver in the manifest;
  4x4 / 270x290 dp, resizable 230x200 dp+).
- Card: white card on the dark background, like the Pair Chart card. Header:
  logo, `BTMM · NEWS`, state chip, pink `↻ SYNC`. Next line:
  `NEXT 13:30 UTC · 10h 02m · CAD` (text turns red within 60 minutes before
  the release; `NEXT —` when nothing matches). Then two blue toggle cells:
  `HIGH` <-> `HIGH+MED` and `TODAY` -> `24H` -> `WEEK`. Then the upcoming
  releases; footer `Updated 03:26 UTC · ShowMyTrades · tap = /news`.
- Row: line 1 = time cell (UTC `13:30`, or `Thu 06:00` on another day),
  currency cell, event title; line 2 = impact badge (`HIGH` red, `MED` amber)
  and `F 0.2% · P 0.3%` (forecast / previous; `moved` / `tentative` when the
  source says so; `-` when empty).
- Toggles save per widget (`news_imp_<id>`, `news_win_<id>`, removed in
  `onDeleted`), give the short vibration (`Haptic.tick`) and redraw that
  widget at once. SYNC gives the vibration and refreshes all APIs. Tapping the
  list opens `/news` through `OpenActivity` (vibration, then the browser).
- Only upcoming releases are listed: an event leaves the list when its time
  passes (checked on each 30 s tick); the countdown and the next line refresh
  on the same tick. Row count comes from the height (`rowCount`: 9 at 4x4, up
  to 12); rows are cleared with `removeAllViews` before they are added.
- `NewsData.java` (pure Java, desktop-tested): compact payload (`{v, ok,
  fetchedAt, stale, events:[[t,ccy,imp,title,f,p,a,s]]}`), `fromPayload` state
  machine (LIVE when the phone fetch is <= 150 s old, `fetchedAt` is <= 1800 s
  old and the server did not mark it stale; STALE; NO DATA with no copy or
  `fetchedAt` 0; ERROR on a bad reply; v != 1 -> STALE), event sort, `visible`,
  `nextLine`, `countdown`, `whenLabel`, `vals`, `footer`. `Api.fetchNews` +
  `currentNews`; `AdrStatusService` fetches `/api/news` and renders the news
  widgets every 30 s; `MainActivity` status line and help text; `build.sh`
  defaults 9 / 1.8.
- Checks: build exit 0, 83,767 bytes, sha256
  `06fb9dc87a74256fba71b332bc1b030aa723fe9518232a439d80e5e30486ee9f`,
  apksigner v2+v3 verified, badging versionCode 9 / versionName 1.8; manifest
  receiver `.NewsWidgetProvider` with `@xml/news_widget_info`; resources
  `layout/widget_news`, `layout/widget_news_row`, `xml/news_widget_info`,
  `string/news_widget_label` = News Releases; 16 `R.id` refs all present in
  the two layouts (17 ids defined, `w_logo` XML only); dex has
  `btmm-adr-widget/1.8`, `/api/news`, `NewsWidgetProvider`, `NewsData`,
  `NEWS_IMP`, `NEWS_WIN`, `NEWS_REFRESH`, `btmmnews://`, `widget_news_row`,
  `ShowMyTrades`, `/news`, `News Releases`. Desktop JVM test of `NewsData` on
  the live payload plus 7 synthetic events: 83/83 (filters HIGH / HIGH+MED x
  TODAY / 24H / WEEK, countdown, labels, values line, states, boundaries
  150 s / 1800 s / future 120 s; live 38 events: LIVE, 6 high today, 26 both
  today, 6 high in 24 h, 9 high in the week, next `NEXT 13:30 UTC · 10h 02m ·
  CAD`; compact 3,351 bytes against 5,118 full). Desktop Python mock of the
  card: `shots/preview_news_high_today_mock.png`,
  `preview_news_both_24h_mock.png`, `preview_news_high_week_mock.png`,
  `preview_news_high_today_small_mock.png` (mock, not Android output); live
  page screenshot `shots/news_page.png`.
- Phone: APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (sha256 matches), `termux-open`
  run 03:32 UTC; phone had versionCode 8 (v1.7).
- Not checked: the widget on the phone (update tap not yet seen, card look,
  text fit, row count, toggle taps and vibration, SYNC tap, tap to `/news`,
  resize, the 30 s countdown tick); actual values filling in after a release
  (no actual was in the sample); behaviour when ShowMyTrades is down or rate
  limits (unit tests only: STALE state, saved events kept); the `/news` page
  after the favicon redeploy (curl 200 only).

## News Releases widget v1.9: resize down to 1x1 cell + mini card (2026-12-23 03:46 UTC)

The user asked to scale the News Releases widget all the way down to 1x1
cell. v1.8 stopped at minResize 230 x 200 dp. v1.9 (versionCode 10, UA
`btmm-adr-widget/1.9`) is the same News Releases widget with two changes:

- `res/xml/news_widget_info.xml`: `minResizeWidth` / `minResizeHeight`
  230/200 dp -> 40/40 dp, so launchers let the widget resize down to 1x1
  cell. Default drop size stays 4x4 (270 x 290 dp, targetCell 4 x 4).
- Small sizes use a new mini card (`res/layout/widget_news_mini.xml`), because
  the full card needs at least 162 x 174 dp (scale 0.6, about 3x3). Below
  that (`isMini`: wDp < 162 or hDp < 174) the provider draws the mini card:
  - white card on the dark background like the full card; header `NEWS` +
    state chip (the chip shows `EMPTY` instead of `NO DATA`, which is too wide
    for a 1x1 cell);
  - next release: blue currency chip + UTC time (`13:30`, or `Thu 06:00` on
    another day; the currency chip is left out in a 1x1 cell when a day name
    is there, and when nothing matches);
  - time left: `in 10h 02m` (red in the last hour, same rule as the full
    card);
  - event title line, only when hDp >= 104 dp (e.g. 1x2, 2x2);
  - two blue toggle cells at the bottom, same actions and per-widget state as
    the full card: `HIGH` <-> `H+MED` (short label for the narrow cell) and
    `TODAY` -> `24H` -> `WEEK`, with the short vibration;
  - no match or no data: `NEXT —`; the reason (`No HIGH in TODAY`) shows when
    wDp >= 96 dp;
  - tap on the card opens `/news` (same PendingIntent request code as the full
    card). The mini card has no SYNC chip; the 30 s service tick refreshes it
    (and tapping the card opens the page, which polls every 60 s);
  - mini scale `miniScaleFor`: min(wDp/60, hDp/66), clamp 0.8 - 1.9 (1.0 near
    60 x 66 dp = one cell); text sizes come from the provider; a weighted
    spacer keeps the toggle cells at the bottom. Paddings stop growing at
    mid scale.
- `scaleFor`, `rowCount` and the full card are unchanged; the full card is
  used from min(w/270, h/290) >= 0.6 up.
- `MainActivity` help text: added the resize note for the News Releases
  widget (down to 1x1, what the mini card shows).
- Checks: build exit 0, 87,940 bytes, sha256
  `1ef12e6cce49be252a1124e6fbe495846b47bc01e9c7ae81e51c1582ec39ce55`,
  apksigner v2+v3 verified, badging versionCode 10 / versionName 1.9;
  `aapt2 dump xmltree` shows minResizeWidth 40dp, minResizeHeight 40dp,
  minWidth 270dp, minHeight 290dp, targetCell 4 x 4, resizeMode 3 (both);
  resource `layout/widget_news_mini` and ids `m_card, m_ccy, m_count, m_ev,
  m_imp, m_state, m_title, m_when, m_win` exist; 25 `R.id` refs in the
  provider, 0 missing; dex has `btmm-adr-widget/1.9`, `widget_news_mini`,
  `H+MED`, `EMPTY` and the `m_*` ids, and no `btmm-adr-widget/1.8`.
- Desktop mock of the mini card (PIL, not Android output):
  `shots/preview_news_mini_1x1_mock.png` (60x60), `preview_news_mini_1x1_med_mock.png`
  (70x70, H+MED + 24H), `preview_news_mini_1x2_mock.png` (65x140, title line),
  `preview_news_mini_2x2_mock.png` (140x140), `preview_news_mini_2x1_mock.png`
  (140x65). All fit in the mock numbers (2x2 and 3x2 are the tight cases;
  the mock font is wider than Roboto). A `NO DATA` 1x1 mock showed `NEWS`
  clipped to `NE…` next to the wide chip; that is why the mini chip says
  `EMPTY`.
- Phone: APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (phone sha256 matches
  `1ef12e6c…`), `termux-open` run 03:46 UTC; phone showed versionCode 8 at
  03:46 UTC (no Update tap yet; one tap installs v1.8 and v1.9 together).
- Not checked: resize on the phone (that the launcher lets it go to 1x1, the
  mini card look, text fit in a real cell, toggle taps in the mini card, tap
  to `/news`, the title line on tall mini cards, the switch mini <-> full at
  the boundary). The launcher dp sizes are estimates (1x1 about 57-73 dp).

## Pair Chart v2.0: no candle limit — today's M5 candles 00:00 UTC to the newest candle (2026-12-23 04:05 UTC)

The user asked to remove the candle limit of the "Asia to London open" chart
(Pair Chart widget, v1.7-v1.9): the chart stopped at 07:00 UTC (84 M5
buckets). Now the chart shows the whole UTC day: 00:00 UTC (Asia open) to the
newest candle, up to 288 buckets. The gold Asia box still covers the Asia
window 00:00-07:00 UTC (its high and low come only from those 84 buckets).

Worker (`pair_chart.mjs` logic v3; wire stays `v: 2`):
- New constants: `CHART_END_SEC = 24 * 3600`, `CHART_BUCKETS = 288`;
  `ASIA_START_SEC` 0, `ASIA_END_SEC` 7 h and `ASIA_BUCKETS` 84 are unchanged.
  `CHART_CLOSE_GRACE_SEC` is removed (no freeze at 07:00 UTC any more).
- `mergeM5`: the window is the whole UTC day by default (`opts.from` /
  `opts.to`; the old names `opts.asiaFrom` / `opts.asiaTo` still work, e.g.
  `asiaTo: ASIA_END_SEC` for the Asia window only).
- `refreshCharts`: the day never closes early. Every cron run merges the
  recent 1-minute bars into today's M5 list (the same code path as before
  07:00 UTC, no extra E8 call). The backfill (resolution "1", from 00:00 UTC
  to now, once after a gap > 420 s) now covers the whole day. `closed` = the
  Asia window is complete (07:00 UTC passed); candles keep growing until
  00:00 UTC. The next UTC day starts a new list (weekend / holiday: the last
  saved day is served up to 4 days, as before).
- `asiaRange(m5, toTs)`: optional end; `refreshCharts` passes 07:00 UTC, so a
  high or low after 07:00 UTC never moves `asiaH` / `asiaL`.
- `GET /api/charts`: `buckets: 288`, new `asiaBuckets: 84`; `asia: {from: 0,
  to: 25200}` and all symbol fields unchanged. The wire version stays 2 on
  purpose: an installed v1.7-v1.9 app (84-slot axis) ignores buckets 84 and
  up and still draws the 00:00-07:00 Asia session as before, so the Worker
  deploy does not break the app that is on the phone.
- `chart-test.mjs`: 126/126 checks (whole-day merge, 07:00 and 23:55 buckets
  kept, next day 00:00 out, `asiaTo` window option, `from`/`to` option,
  `asiaRange` with and without the 07:00 end, a run after 07:00 adds the
  07:00 bucket with `closed true`, afternoon backfill with a 08:00 spike kept
  in the chart but out of `asiaH` / `asiaL`, a 07:00 bar does not move the
  box, weekend / Monday / old state / fatal error as before, status `buckets
  288` + `asiaBuckets 84`, full-day wire size). Other tests pass: `test.mjs`,
  `test-e2e.mjs`, `tracker-test.mjs`, `bot-test.mjs`, `news-test.mjs`
  130/130. Deploy 04:04 UTC exit 0. Live `/api/charts` at 04:04:20 UTC:
  `v 2`, `buckets 288`, `asiaBuckets 84`, 12 pairs x 49 buckets (00:00-04:00,
  5-minute spacing, no gaps), 28,333 bytes, `closed false`, errors [].
- Size note: a full day is 288 buckets per pair. One FX pair is about 12.7 KB;
  12 pairs reach about 155 KB at the end of the day (about 45 KB was the
  maximum with 84 buckets). The phone fetches `/api/charts` every 30 s while
  live updates run.

Android (same app `BTMM 3x ADR`, v2.0, versionCode 11, UA `btmm-adr-widget/2.0`):
- `ChartDraw.java`: `DAY_BUCKETS = 288`, `ASIA_BUCKETS = 84`; `bucketOf` maps
  0..287. The x axis spans 00:00 UTC to the end of the newest candle bucket
  (`slots = lastIdx + 1`, `slot = plotW / slots`), so the same width holds
  1-288 candles; candles get thinner as the day goes on (`bodyW = max(1.2 px,
  slot * 0.62)`, `wickW = max(1 px, min(0.8 dp, slot * 0.3))`). The gold box
  covers slots 0-83 only (`min(lastIdx + 1, 84)`): full width while the
  candles are inside the Asia window, then it stays over 00:00-07:00 while
  new candles draw to its right. Time grid and labels follow the span: a
  dotted line and a label every 3 h up to 8 h (96 slots), every 6 h on a
  longer span, 00:00 at the left, the newest candle time at the right edge
  (e.g. `04:05`, `10:05`); a middle label is skipped when it would touch the
  right label.
- `ChartData.java`: `hm(sec)` helper ("03:55") for the axis; `RULES` and
  `summaryLong` text updated ("no candle limit ... gold box is the Asia range
  00:00-07:00 UTC"); `closed` comment = Asia window finished; footer
  unchanged ("Asia 00:00-07:00 UTC · H ... · L ... · pips"). `V` stays 2
  (same wire).
- `ChartWidgetProvider` doc, "No candles for ... today yet" message,
  `MainActivity` help text (Pair Chart paragraph + subtitle), `strings.xml`
  chart description, layout comment, `Api` UA 2.0, `build.sh` defaults
  11 / 2.0.
- Checks: build exit 0 (one compile error fixed: a local `lx` name clash in
  ChartDraw), 87,940 bytes, sha256
  `a7bb272eca2eed0b4de264ad4038a890e0765213dea5fac36dc5de4094a89d65`,
  apksigner v2+v3 verified, badging versionCode 11 / versionName 2.0; dex has
  `btmm-adr-widget/2.0`, `DAY_BUCKETS`, `ASIA_BUCKETS`, "no candle limit",
  "No candles for ", and no `btmm-adr-widget/1.9`; resources: new chart
  description string. Desktop JVM test (`TestChart`, updated: dynamic candle
  count, day buckets 288, bucket 07:00 = 84, 23:55 = 287, next day 00:00 = -1,
  `hm`, an afternoon synthetic payload with a 07:00 spike kept as a candle
  and out of the box, texts): 79/79 on live `/api/charts` + `/api/tracker`
  at 04:00 UTC (49 candles per pair). Desktop PIL mock of the new geometry:
  `shots/preview_pair_card_dax_live_mock.png` (live 04:00, 49 candles: box
  full width, labels 00:00 / 03:00 / 04:05),
  `shots/preview_pair_card_dax_1000_mock.png` (synthetic 10:00, 121 candles:
  box over 00:00-07:00, labels 00:00 / 06:00 / 10:05),
  `shots/preview_pair_card_dax_2000_mock.png` (synthetic 20:00, 241 candles:
  thin candles, labels 00:00 / 06:00 / 12:00 / 20:05),
  `shots/preview_pair_card_gbpusd_live_mock.png`; mock only, not Android
  output.
- Phone: APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (phone sha256 matches
  `a7bb272e...`), `termux-open` run 04:04 UTC. Phone showed versionCode 10 at
  04:04 UTC (the user tapped Update for v1.9); versionCode 11 is not
  installed yet.
- Not checked: the widget on the phone after this change (look of the day
  chart, thin candles late in the day, the box edge at 07:00 UTC, labels, the
  live growth after 07:00 UTC - the after-07:00 path is covered by unit tests
  only); the v1.9 app on the new payload on the phone (backward look is from
  code only). After the deploy the 04:06:23 UTC cron run added the 04:05
  bucket: 12 pairs x 50 buckets (00:00-04:05), 5-minute spacing, no gaps,
  `asiaH` / `asiaL` unchanged (checked by curl at 04:07 UTC).

## Pair Chart v2.1: resize down to 1x1 cell + mini card (2026-12-23 04:26 UTC)

The user said the 1x1 resize was also meant for "the regular chart widget"
(the Pair Chart), not only for the News Releases widget. Android-only change:
the Worker (`/api/charts`) is unchanged from v2.0.

- `res/xml/chart_widget_info.xml`: `minResizeWidth` / `minResizeHeight`
  230/200 dp -> 40/40 dp, so every launcher lets the Pair Chart resize down to
  1x1 cell. Default drop stays 4x4 (270 x 290 dp, targetCell 4 x 4); the pair
  picker (`configure` = ChartConfigActivity) is unchanged.
- Small sizes use a new mini card (`res/layout/widget_chart_mini.xml`): the
  full chart card needs at least 162 x 174 dp (scale 0.6, about 3x3). Below
  that (`ChartWidgetProvider.isMini`: wDp < 162 or hDp < 174) the provider
  draws the mini card:
  - white card on the dark background like the full card; header: pair short
    name (`GBPUSD`, `GER30`, `NAS100`; `CHART` when no pair is picked yet) +
    state chip (`EMPTY` instead of `NO DATA`, which is too wide for a 1x1
    cell);
  - live last price in bold blue (the last close when no fresh tracker
    price), `—` grey when there is no candle yet;
  - change of the session in pips (`+42.9 pips` blue, `-29 pips` red,
    `0 pips` grey; from the first open of the day shown to the last price) -
    only when hDp >= 84 dp (e.g. 1x2, 2x2, 3x2), like the title line of the
    News mini card;
  - mini chart bitmap (`ChartDraw.renderMini`): the close line of today's
    candles (00:00 UTC to the newest candle, same x span as the full chart, no
    candle limit) in blue when the session is up and red when down, a light
    gold band over the Asia window (first 84 slots = 00:00-07:00 UTC, full
    width while the candles are inside it), a dot at the live last price on
    the right edge with a short link line from the last close (or the dot on
    the last close when there is no fresh price); no axes, labels or candles
    (the chart area is about 40 x 27 dp at 1x1);
  - tap on the card opens `/tracker` (same PendingIntent as the full card).
    No SYNC chip in the mini card (the 30 s service tick and the 2-minute
    Worker cron refresh it; the full card has SYNC);
  - `miniScaleFor`: min(wDp/60, hDp/66), clamp 0.8 - 1.9 (1.0 near 60 x 66 dp
    = one cell); text sizes from the provider; paddings stop growing at mid
    scale.
- `ChartData.changePips(pair, price)`: "+12.4 pips" / "-8 pips" / "0 pips" /
  "" (no candles) - pure Java, JVM-tested. `scaleFor`, the full chart card and
  the chart drawing of the full card are unchanged.
- `MainActivity` help text (Pair Chart paragraph) and `strings.xml` chart
  description: resize note and mini card.
- Checks: build exit 0, 92,114 bytes, sha256
  `c531e1187bb527465a81d7c42226995b5f2962393be05f990069e4f0d2ba527d`,
  apksigner v2+v3 verified, badging versionCode 12 / versionName 2.1; `aapt2
  dump xmltree` on chart_widget_info: minResizeWidth 40dp, minResizeHeight
  40dp, minWidth 270dp, minHeight 290dp, targetCell 4 x 4, resizeMode 3,
  configure ChartConfigActivity; resource `layout/widget_chart_mini` and ids
  `m_card, m_chart, m_chg, m_price, m_state, m_title` exist; 16 `R.id` refs in
  ChartWidgetProvider, 0 missing, mini ids all in the layout; dex has
  `btmm-adr-widget/2.1`, `widget_chart_mini`, `renderMini`, `changePips`,
  `EMPTY`, and no `btmm-adr-widget/2.0`. Desktop JVM test (`TestChart`, +11
  checks: changePips up/down/flat/empty, isMini at 140x140 / 162x174 /
  270x65, miniScaleFor 0.91 at 60x60, clamps 0.8 / 1.9): 90/90 on live
  `/api/charts` (53 buckets per pair, 04:20 UTC) + `/api/tracker`. Desktop PIL
  mock of the mini card: `shots/preview_chart_mini_1x1_mock.png` (60x60
  GBPUSD), `preview_chart_mini_1x1_dax_mock.png` (70x70 GER30),
  `preview_chart_mini_1x2_mock.png` (65x140, change line),
  `preview_chart_mini_2x2_mock.png` (140x140), `preview_chart_mini_2x1_mock.png`
  (140x65); mock only, not Android output.
- Phone: APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (phone sha256 matches
  `c531e118...`), `termux-open` run 04:25 UTC. Phone showed versionCode 11 at
  04:25 UTC (the user had tapped Update for v2.0; installed hash `a7bb272e...`);
  versionCode 12 is not installed yet.
- Not checked: the mini card on the phone (that the launcher lets the Pair
  Chart go to 1x1, the look, the text fit, the chart bitmap, the tap to
  `/tracker`, the switch mini <-> full at the 3x3 edge, the change line on
  tall mini cards); the launcher dp sizes are estimates (1x1 about 57-73 dp).

## Phone server: everything moves from Cloudflare to the phone (2026-12-23 04:44 UTC)

The user got Cloudflare usage alert limits (free plan: requests per day, KV
writes, D1 writes; the widgets, the alert client, the bot publisher and the
demo bot all polled the Worker all day). Decision: host everything on the
Android phone itself (Termux, Node 24) and stop the Cloudflare Worker.

**Design.** The Worker code is unchanged (`worker.mjs` + `adr_tracker.mjs` +
`pair_chart.mjs` + `news_calendar.mjs` + `bot_status.mjs`). New adapter
`alerts/phone_server.mjs` (v1.0) runs it under Node:

- Workers KV (`env.ALERTS`) -> one JSON file `~/btmmhack-server/kv.json`
  (keys `state`, `catalog`, `alerts_off`; atomic write tmp + rename).
- D1 (`env.BOT_DB`) -> SQLite file `~/btmmhack-server/bot.db` through
  `node:sqlite` (same 2 tables: `bot_status`, `bot_command`).
- Cron every 2 min (`scheduled`) -> a timer aligned to even UTC minutes
  (first tick 4 s after start; overlap skipped; tick ok line in
  `~/btmmhack-server/server.log` with lastRun, alerts, tracker events, charts,
  news, errors, fatal).
- `fetch()` -> Node `http` server on `0.0.0.0:8787`: the same routes and pages
  (`/`, `/tracker`, `/bot`, `/news`, `/api/status`, `/api/tracker`,
  `/api/charts`, `/api/news`, `/api/bot*`, `/api/catalog`, `/api/selection`,
  `/api/alerts-off`, `/api/run`), plus `GET /health` (pid, ticks, lastTick*,
  requests, requestsToday, stateLastRun, stateAlerts, stateFatal, selected).
- Secrets: `E8_API_KEY`, `NTFY_TOPIC`, `UI_KEY`, `BOT_KEY`, `FLATTEN_KEY` in
  `~/btmmhack-server/env` (mode 600; uploaded by the VM script, never printed).
- ntfy click links: `CONFIG.pageUrl` / `trackerUrl` -> `http://127.0.0.1:8787/`
  and `http://127.0.0.1:8787/tracker` (`applyPageUrls`; optional override
  `BTMM_PAGE_URL` / `BTMM_TRACKER_URL`).
- Reachability: `http://127.0.0.1:8787` on the phone (widgets, alert client,
  bot publisher, demo bot, phone browser); `http://100.76.87.66:8787` over
  Tailscale from other devices (the VM reaches it through the tailscaled
  SOCKS5 proxy `127.0.0.1:1055`: `curl --socks5-hostname 127.0.0.1:1055 ...`).

**New files.** `alerts/phone_server.mjs`, `alerts/phone-server-test.mjs`
(54 checks: env file, KV adapter, D1 adapter on real SQLite, the real Worker
code behind HTTP for status/tracker/charts/news/bot/publish/flatten/command/
ack/alerts-off, restart persistence from files, tick path with a stand-in
worker, overlap skip, error reporting, click URLs),
`termux-link/phone/install-phone-server.sh` (phone side: checks, one-shot
`--once` tick, runit service `btmmhack-server`, health check),
`termux-link/vm/upload-phone-server.sh` (VM side: uploads the 6 modules, the
env file and an optional kv.json).

**Migration (state kept, no reset).** Before the cutover the KV keys were read
with the Cloudflare API (state 82,855 B at 04:40:23 UTC: 12 selected pairs,
34 alerts, tracker v3 with 15 events, charts 12 symbols, news 38 events;
catalog 10,214 B; alerts_off `{off:false,at:0}`) and packed into `kv.json`
(103,081 B) -> `~/btmmhack-server/kv.json`. D1 bot status was not migrated
(the publisher rewrites it every 10 s); no flatten command was pending.

**Cutover (2026-12-23).**
- 04:41:10 phone `--once` tick ok: 3454 ms, lastRun 04:41:07, 12 pairs,
  34 alerts, 15 tracker events, news 38, errors 0, fatal null.
- 04:41:16 service `btmmhack-server` started (pid 7813); 04:41:23 timer tick
  ok (startup tick); 04:41:35 `/health` ok on the phone.
- 04:41:27 Cloudflare cron schedule removed (`PUT .../schedules` `[]`;
  `GET` shows `{"schedules": []}`). The 04:42:00 cron that was already in
  flight made the last cloud write at 04:42:23 UTC; the cloud KV state stayed
  frozen there (checked 04:44:13 and later). The Worker script is still
  deployed but idle (no cron) as a frozen fallback; delete it after the phone
  app shows versionCode 13 (then nothing calls workers.dev any more).
- 04:42:02 phone server restarted with a fixed `stateSummary` (charts count
  was 0 because `charts.symbols` is an object; now 12). Ticks: 04:42:06
  (3129 ms ok), 04:44:00 (2952 ms ok), state lastRun 04:44:00.
- Phone-side clients switched to `127.0.0.1:8787` (old files kept as
  `*.bak-2026-12-23-v1`):
  - `alerts/termux-client.mjs` v1.1 (sha256 `dc47ea07...`): log
    `start v1.1 url=http://127.0.0.1:8787/api/status poll=15s ...` and
    `heartbeat: alerts=34 new=0 seen=34 lastRun=1798000926`; service
    `btmmhack-alertclient` restarted 04:42:52 (pid 8419). No duplicate
    notification (same seen.json, same alert ids).
  - `alerts/bot_status_publisher.py` (sha256 `affa8764...`): log
    `bot status publisher start | url=http://127.0.0.1:8787/api/bot/publish`;
    service `btmmhack-botstatus` restarted 04:42:53 (pid 8430).
  - `btmm_desk/scripts/nsdq_demo_bot.py` (sha256 `fa710bee...`;
    `BOT_API_BASE` default `http://127.0.0.1:8787`, env `BTMM_BOT_API` still
    wins): `sv restart btmmhack-nsdqbot` 04:42:52; the old process got TERM
    and the finish script waited 20 s, then the bot started again at 04:43:16
    (`BOT START ... mode=ARMED DEMO`, pid 8483, flat).
- Flatten loop test over the phone server (04:43:28 UTC, via Tailscale):
  `POST /api/bot/flatten` -> command `fl-1798001009-qyx7` pending; the bot
  picked it up from `127.0.0.1:8787` and logged
  `04:43:38Z FLATTEN OK command fl-1798001009-qyx7: already flat`;
  `/api/bot` shows live true, age 3 s, running true, pid 8483, and
  lastEvent `FLATTEN OK ...`. Close-only on the demo account; no order was
  placed.
- Phone app v2.2 (versionCode 13, 92,195 B, sha256
  `a23802ed40d8a70feece716420c2163ae5b3a05e58fa06288dbe66606ae82f79`,
  v2+v3 signed, UA `btmm-adr-widget/2.2`): `Api.BASE` and `Dash.BASE_URL` ->
  `http://127.0.0.1:8787`; new `res/xml/network_security_config.xml` allows
  plain HTTP only for `127.0.0.1` and `localhost` (Android blocks cleartext
  by default; all other traffic stays HTTPS only); manifest
  `networkSecurityConfig`; MainActivity shows a `Data: BTMMHACK phone
  server on this phone (http://127.0.0.1:8787 ...)` line. dex: 11x
  `http://127.0.0.1:8787`, no `workers.dev`. Copied to both phone paths
  (hash matches), installer opened 04:43:59 UTC; phone showed versionCode 12
  at 04:44:13 (v2.1 installed) -> the user must tap Update.

**Checks.**
- `node alerts/phone-server-test.mjs`: 54/54. Existing tests unchanged and
  passing: test, bot-test, news-test, chart-test (126), tracker-test,
  test-e2e.
- Phone server over Tailscale 04:44: UTC: `/`, `/tracker`, `/bot`, `/news` ->
  200 (HTML 23.6 / 35.7 / 16.0 / 12.0 KB, 0.25-0.52 s each); `/api/status`,
  `/api/tracker` (12 symbols, 15 events), `/api/charts` (v2, buckets 288,
  asiaBuckets 84, 12 symbols x 57 m5, last 04:40 UTC), `/api/news` (38
  events), `/api/bot` (live, running), `/api/catalog` (Forex 28, Indices 6,
  Commodities 4, Crypto 33; selected 12, max 12) -> all 200.
- JVM `TestChart` on the phone server data (`/tmp/charts_v22.json`,
  `/tmp/tracker_v22.json`): 90/90.
- Build exit 0; `aapt2`: network_security_config domains 127.0.0.1 + localhost
  cleartext true, manifest attribute present; badging versionCode 13 /
  versionName 2.2.

**Not checked.** The app on the phone against 127.0.0.1 (widgets and pages
after the user taps Update: 3x ADR table, 3 Page dashboard, Pair Chart, News,
tap to /tracker), a new alert notification through the phone server (no alert
fired since the cutover), boot start after a phone reboot (runit boot script
plus service), long-run stability with the screen off (wake lock held,
Termux battery Unrestricted was already set), `/api/selection` live (not
tested to avoid changing the pairs; same code as the tested Worker), deleting
the Cloudflare Worker script (after the phone shows versionCode 13).

**Rollback.** The VM side still has the Worker code and `alerts/deploy.sh`.
To go back: re-add the cron (`PUT .../schedules` `[{"cron":"*/2 * * * *"}]`),
re-point the clients to the worker URL (phone: the three `*.bak-2026-12-23-v1`
files; app: rebuild with the old base). Not planned: the cloud state stopped
at 04:42:23 UTC, so any alert after that exists only on the phone.

## One app v2.3: Bot Status widget merged into BTMM 3x ADR + repo tidy (2026-12-23 05:05 UTC)

The user asked to consolidate the tools, tidy the code for release, merge
everything into one app, and upload the project to GitHub (account
`kymier14-sys`).

**One app.** The old separate app `com.btmmhack.botwidget` ("BTMM Bot Status",
v1.4, versionCode 5) is merged into `com.btmmhack.adrwidget` ("BTMM 3x ADR",
now v2.3, versionCode 14, UA `btmm-adr-widget/2.3`). The app now holds five
widgets: 3x ADR Dashboard, 3 Page Dashboard, Pair Chart, News Releases and
Bot Status. The old app folder is archived at `android/archive/btmm-bot-widget`
(not built any more; remove the old app from the phone after the new Bot
Status widget is added).

- New `BotWidgetProvider.java` (same ids as the old widget: `w_state`, `w_mode`,
  `w_trades`, `w_pnl`, `w_streak`, `w_open`, `w_session`, `w_next`, `w_event`,
  `w_footer`, `w_sync`, `w_title`, `w_logo`, `h2_open`), reuses `Api.currentBot`
  -> `Dash.Bot` (same table look as before). ACTION_REFRESH
  `com.btmmhack.adrwidget.BOT_REFRESH`; request codes: root `100000 + id`
  (open `/bot`), sync `200000`, flatten `300000 + id`.
- New `BotApi.java` (status URL, flatten URL `/api/bot/flatten`, header
  `x-flatten-key` from `FlattenKey.VALUE`, `fetchBotOnce`).
- New `FlattenActivity.java` (confirm dialog; close-only flatten command; can =
  has data, open != FLAT, state LIVE; short vibration on tap).
- `FlattenKey.java` is generated at build time from `alerts/flatten-key.txt`
  into `build/gen/...` (never committed).
- `AdrStatusService` renders the bot widgets on each 30 s tick (same fetch of
  `/api/bot`), `BootReceiver` renders after boot, `strings.xml` has
  `bot_widget_label` "Bot Status" + `bot_widget_desc`, manifest has
  `BotWidgetProvider` receiver (`@xml/bot_widget_info`: 4x3, min 250x150 dp,
  resize 180x110 dp+) and `FlattenActivity`, `res/layout/widget_bot.xml` and
  `res/xml/bot_widget_info.xml` copied from the old app.
- `MainActivity` help text: Bot Status paragraph added; Worker wording changed
  to the phone server (`http://127.0.0.1:8787`); sub line lists five widgets.
- `build.sh`: VERSION_CODE 14, VERSION_NAME 2.3; builds `FlattenKey.java` from
  `alerts/flatten-key.txt` (the build fails if the key file is missing).

**Checks (v2.3).**
- `bash android/btmm-adr-widget/build.sh` exit 0: `BTMMAdrWidget.apk`
  100,531 bytes, sha256
  `5c3cecbe3213dec593876a4a48b2280f97834cc26e22435c2fc884af1a1c917f`,
  apksigner v2+v3 true. Badging: versionCode 14, versionName 2.3.
- Manifest: 6 receivers (Adr, Dash, Chart, News, Bot widgets + BootReceiver),
  activities MainActivity, OpenActivity, ChartConfigActivity, FlattenActivity,
  service AdrStatusService. `bot_widget_info`: 250x150 dp, resize 180x110 dp+,
  target cells 4x3. `R.id` used by the bot sources: 24, 0 missing. Dex
  strings: `btmm-adr-widget/2.3` 1, `btmm-adr-widget/2.2` 0,
  `com.btmmhack.adrwidget.BOT_REFRESH` 1, `widget_bot` 1, `Bot Status` 5,
  `FlattenKey` 2, `/api/bot/flatten` 1, `com.btmmhack.botwidget` 0,
  `workers.dev` 0; flatten key bytes in the dex: 1 (value not printed).
- Desktop JVM `TestChart` (all sources + generated classes, fresh phone server
  `/api/charts` + `/api/tracker` at 05:02 UTC): 90/90. (A run on the 04:44
  snapshot failed 1 check: `state live got=STALE` - the snapshot was 18 minutes
  old; not a code fault.) `phone-server-test.mjs` passed 54/54 at 04:44; no
  server code changed since.
- APK copied 05:01 UTC to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (sha256 matches), `termux-open` run
  (exit 0). At 05:01 UTC `pm` showed adrwidget versionCode 12; at 05:05 UTC it
  showed **adrwidget versionCode 14** (the user tapped Update). The old
  botwidget versionCode 5 is still installed.

**Repo tidy and GitHub.**
- New root `README.md` (folders, architecture, build, run, secrets policy,
  tests, disclaimer, license note) and `.gitignore` (secret txt files,
  keystores, build/dist, raw data, csv, logs, temp).
- Old app moved to `android/archive/btmm-bot-widget/` (kept for history; not
  in the GitHub upload together with its keystore and pass file).
- Secret scan over the whole tree: the key files and `keystore.pass` are the
  only files that hold a secret value; no env secret (`E8_API_KEY`,
  `CLOUDFLARE_*`, `BTMM_LOGO`) appears in any source, doc or state file.
- GitHub repo created: `kymier14-sys/btmmhack` (private, default branch `main`,
  05:03 UTC) with 2 commits so far: `.gitignore` (`eda0a23`) and `README.md`
  (`cfa814e`). The GitHub app tools can only send a file's content inside the
  chat tool call, so the full tree (about 6-8 MB: sources, docs, `shots/`
  screenshots, reports) cannot go through them. Full push needs a token in
  Freebuff: Settings -> Project settings -> Secrets -> `GITHUB_TOKEN`
  (fine-grained, repo `btmmhack`, Contents read and write). Not uploaded yet:
  everything except `.gitignore` and `README.md`.

**Not checked.** The merged Bot Status widget on the phone (look, SYNC, tap to
`/bot`, FLATTEN dialog and its effect on the demo bot, resize); the app on
the phone against the phone server (phone showed versionCode 12 at 05:01 UTC;
the phone is on versionCode 14 since 05:05 UTC); the old app uninstall; the
GitHub full upload (blocked on the token).

## Test alerts on all tools: `/api/test-alert` (2026-12-23 05:42 UTC)

The user asked to send test alerts on all tools. The phone server has a new
extra route (not in the Worker, like `/health`) that sends test alerts
through the same paths as real alerts, and the phone side was tested once:

- `POST /api/test-alert` (phone server, `v1.1`), header `x-ui-key: <UI_KEY>`,
  body `{"tool":"all"}` or `"weekly"` | `"tracker"` | `"error"`.
  - `weekly`: a test weekly alert record (`id test-weekly-<now>`, `sym TEST`,
    `name "TEST alert"`, `side HIGH`, `kind touch`, `test: true`) goes into
    `state.alerts` and through the Worker `sendPush` (ntfy title
    "TEST alert touched last week HIGH").
  - `tracker`: a test tracker alert record (`id test-tracker-<now>`,
    `type tracker`, title "BTMMHACK TEST: tracker alert", `dir -1`,
    `test: true`) goes into `state.alerts` and through `sendPush` (ntfy title
    "BTMMHACK TEST: tracker alert").
  - `error`: the ntfy feed-error push only (Title "BTMMHACK alerts: feed
    error (TEST)", priority 5, tags warning); no state record.
  - 403 without the right key, 400 for an unknown tool, 503 if state is
    missing. Test alerts bypass the alerts ON/OFF switch (the caller asked
    for them).
- Code: `phone_server.mjs` v1.1 (`buildTestAlerts`, `runTestAlert`, route in
  `handle`, `sendPush` can be injected for tests), `worker.mjs` exports
  `sendPush` (one-word change, no logic change).
- Tests: `node alerts/phone-server-test.mjs` -> 64/64 (10 new checks:
  403 no key, 403 wrong key, 400 bad tool, 200 all, three tool results,
  two pushes called, one ntfy error push, state records with `test: true`,
  tracker only). `bot-test.mjs` and `chart-test.mjs` (126) pass.
- Phone: `phone_server.mjs` + `worker.mjs` uploaded (sha256 match local;
  backups `*.bak-v1.1`), syntax check ok, service `btmmhack-server`
  restarted (v1.1, pid 7353, 05:41:49 UTC). Test run at 05:42:03 UTC:
  - `POST /api/test-alert {"tool":"all"}` -> `weekly` ok, `tracker` ok,
    `error` ok (ntfy accepted all three pushes).
  - `node ~/btmmhack-alerts/termux-client.mjs --test` -> "test notification
    sent".
  - The running alert client (service `btmmhack-alertclient`, pid 8419)
    picked up both state alerts on its next poll: log 05:42:13 UTC
    `ALERT test-tracker-1798004523 | BTMMHACK TEST: tracker alert | ...`,
    05:42:16 UTC `ALERT test-weekly-1798004523 | BTMMHACK: TEST alert touched
    last week HIGH | ...`. `seen.json` holds both test keys. `/api/status`
    shows 37 alerts (35 + 2 test; `test: true`, `pushed: true`).
- Expected on the phone: 3 Android notifications from the Termux alert
  client (weekly test, tracker test, client --test) and 3 ntfy pushes
  (TEST alert touched last week HIGH, BTMMHACK TEST: tracker alert,
  BTMMHACK alerts: feed error (TEST)).
- Not checked: what the phone displays (seen by the user); the ntfy app
  subscription on the phone (the pushes were accepted by ntfy.sh, HTTP 200);
  a test of the flatten/widget path (not an alert tool). The two test
  records stay at the top of the dashboard alert list until they age out
  (list keeps 100).

## BTMM alerts widget NO DATA fix + dashboard button / laser FX (2026-12-23 06:00 UTC)

The user saw the 3 Page Dashboard widget page 1 ALERTS show NO DATA after the
test alerts, and asked for dashboard button press effects and a tracing laser
outline.

**Why the ALERTS page showed NO DATA (fixed):**
- The app `Api.fetch` (`Api.java`) accepts a reply only when the JSON has
  `"ok": true`; otherwise it returns `server: <error|not ok>` and saves no
  payload. The Worker `/api/status` reply was `buildStatus(...)` with **no**
  `ok` field (also `/api/run`). The tracker, charts, news and bot replies all
  carry `ok: true`, so only the alerts page of the widget stayed empty.
- Proof: live `/api/status` (15,323 bytes) had keys `now, alertsOff, ...,
  symbols` and no `ok`; `Dash.compactStatus` + `alertsFrom` on that data in a
  desktop JVM gives state LIVE, 12 rows; the app service was polling (server
  `/health` requests +10 per 30 s, 5 endpoints x 2 polls); news widget on the
  phone showed data. `Dash.alertsFrom(null)` is exactly the screenshot text
  ("NO DATA", "Waiting for first update / Open the app and tap Start live
  updates").
- Fix in `worker.mjs`: `/api/status` -> `jsonResp({ ok: true, ...buildStatus(...) })`;
  `/api/run` -> `jsonResp({ ok: true, ...buildStatus(st) })`. No app rebuild
  needed: the app gets the payload on its next 30 s poll.
- The ALERTS page of the widget is the weekly level table (SYMBOL, PRICE,
  LW HIGH, ST, DIST, LW LOW, ST, DIST). It does not list alert events; the
  "Recent alerts" list is on the web page `/`.

**Dashboard effects (`alerts/ui_fx.mjs`, new module `UI_FX_CSS` + `UI_FX_JS`):**
- Added to all 4 pages (`/`, `/tracker`, `/bot`, `/news`): CSS before
  `</style>`, script before `</body>`. `phone_server.mjs` doc comment and the
  upload/install scripts now list `ui_fx.mjs` (7 modules).
- Button press (`button` and `a.btn`, not disabled): `:active` sinks the
  button (`translateY(2px) scale(.98)`), dark gradient (rgba 0,0,0 .74 -> .1),
  inset shadow, `brightness(.8)`.
- After a press: the button pops back up but keeps a dust-like black texture
  (3 radial-gradient speckle layers, 5/7/11 px tiles, dark top gradient,
  inset shadow). The press time is saved in `localStorage` under
  `btmmFxPress:<path>|<id or text>|<href>`; the look lasts 30 minutes from
  the last press, stays after a reload / when the page is opened again, and a
  timer removes it at 30 minutes. A `MutationObserver` re-applies it when the
  pages draw buttons later (pair chips after the fetch, news rows).
- The state is the attribute `data-fx="recent"`, not a class: the page
  scripts rewrite `className` on click (pair chips: `this.className = 'chip' + on`),
  which wiped a class.
- Laser outline: fixed `.fx-frame` (pointer-events none) with 2 ring layers
  x 2 pairs (4 px sharp beam + 14 px blurred halo). Blue-white comet 7 s
  clockwise, gold comet 9 s counter-clockwise. Rings use `mask-composite:
  exclude` / `-webkit-mask-composite: xor` inside an `@supports` guard (the
  frame stays hidden if unsupported). `prefers-reduced-motion` stops the spin.
- Android widget buttons (RemoteViews) cannot show `:active` or animation, so
  the effects are on the dashboard web pages only. Press times stay on the
  phone browser (localStorage), nothing is sent to the server.

**Checks:**
- `node alerts/phone-server-test.mjs` -> 65/65 (new: `/api/status` has
  `ok: true`; the 4 pages include the fx CSS + script). `test.mjs`,
  `test-e2e.mjs`, `tracker-test.mjs`, `bot-test.mjs`, `chart-test.mjs` (126),
  `news-test.mjs` (130/130) pass.
- Browser preview (desktop Chromium, 408 x 693, real pages from a local
  phone-server copy of the phone kv.json): pressed -> `matrix(0.98, 0, 0,
  0.98, 0, 2)`, dark gradient, brightness 0.8; release -> dust radial
  gradients; reload -> dust stays; 3.5 s before expiry -> dust, then cleared
  by itself; 31 min old -> clean; tracker `a.btn` press -> dust after
  returning; frame present and animating on `/`, `/tracker`, `/news`, `/bot`.
  Shots: `shots/ui_fx_2_pressed.png`, `ui_fx_3_dust.png`, `ui_fx_4_reload.png`,
  `ui_fx_6_glow_a.png`, `ui_fx_6_glow_b.png`.
- Phone: uploaded `worker.mjs`, `adr_tracker.mjs`, `bot_status.mjs`,
  `news_calendar.mjs` and new `ui_fx.mjs` (sha256 match local; backups
  `*.bak-uifx`), syntax ok, service `btmmhack-server` restarted 06:00:11 UTC
  (pid 12612, v1.1). `/api/status` starts `{"ok":true,...}`; the 4 pages
  include the fx markup; `/health` requests +~10 per 30 s (app polls). JVM
  `compactStatus` + `alertsFrom` on the new phone reply: LIVE, 12 rows,
  footer "Page 1/3 . ALERTS ON . 06:00 UTC . tap = /".
- Not checked: the phone screen (widget fill after its 30 s poll, the effects
  in the phone browser). The user must look at the widget and the pages.

## Box sweep alerts + daily Asia bias report (2026-12-23 ~06:55 UTC)

The user asked for alert-only box alerts (push shows the symbol and timeframe
only) and a daily AI report at the end of Asia (03:30 phone time,
America/Chicago) that rates the 5-minute range against the selling-bias
template from the screenshots.

- **Box sweep alert (`box_alert.mjs`, new):** alert only, no trades, no stop,
  no target. Box = high/low of the previous 8 closed 5-minute bars (`st.charts` M5
  data, the same bars as the Pair Chart widget; no extra E8 call). A closed 5m
  bar that sweeps above the box high (`high > box high`) and closes back inside
  the box (`box low < close < box high`) gives one alert: `trap_short` from the
  screenshot study + box backtest (`btmm_desk/out/yt/yt_box_backtest_report.md`:
  +1,790.8 R in-sample, 5m best). One alert per pair per bar; cooldown 17 bars
  (85 min, the backtest one-trade-at-a-time rule); sweeps older than 30 min are
  skipped (no burst after downtime); the first look at a pair only marks the
  newest closed bar. State in `st.box` (same KV state value, pruned with the
  selection). Wired into `runCheck` right after the chart refresh, with the
  ALERTS OFF switch (muted, not pushed).
- **Push text = symbol + timeframe only:** title and body are `NSDQ 5m` (E8
  symbol + `5m`). `pushContent(alert)` in `worker.mjs` builds the ntfy title,
  body, icon and click link for every type (`box`, `tracker`, `asia`, weekly).
  The Termux client v1.2 (`alertTitle` / `alertBody`) returns `a.title` /
  `a.body` for type `box`; the home page alert list and browser notification
  show the same text (`TEST 5m` for the test alert). `/api/test-alert` has a new
  tool `box` (and `all` now sends weekly, tracker, box, error).
- **Daily Asia bias report (`asia_report.mjs`, new):** runs on the phone server
  ticker once a local day at 03:30 America/Chicago (`BTMM_ASIA_TZ` /
  `BTMM_ASIA_TIME` override; 09:30 UTC in winter, 08:30 UTC in summer), after
  the Asia range box 00:00-07:00 UTC closes. Data: `st.charts` M5 for the
  selected pairs (same as `/api/charts`). Per pair: Asia high/low/mid (50 %),
  range pips, last close, sweep above the high / below the low in pips, the
  **25-pip anomaly** (high goes >= 25 pips beyond the Asia high and a later
  closed bar returns to the Asia high: first/second leg of the M), back inside,
  below mid, and a **rule score 0-10** for the sell-bias template (sweep high
  +2, 25-pip anomaly +3, quick return within 8 bars +1, back inside +1, below
  mid +1, below high +1, above low +1) with a rule structure guess (TYP1, TYP2,
  TYP3, 22, trap, range, breakout, breakdown).
- **AI review (Gemini, the desk's analyst):** when `GEMINI_API_KEY` is in the
  phone env (`~/btmmhack-server/env`, uploaded by `upload-phone-server.sh` from
  the project secret; never printed), the brief (template from the 219
  screenshots + today's feature table) goes to `gemini-3.5-flash-lite`
  (`GEMINI_MODEL` override) with up to 3 tries on busy 429/5xx. The AI returns
  the final score 0-10, bias (SELL/WATCH/NEUTRAL), structure, setup and a
  one-line note per pair plus a 2-sentence summary. If the key is missing or
  the call fails, the rule values stay (`source: "rule"`, `ai.ok: false`, error
  saved). History: one line per local day, last 14.
- **Where to see it:** `/asia` page (cards with score bar, bias, structure,
  setup, note, features), `GET /api/asia-report`, manual run `POST
  /api/asia-report/run` with header `x-ui-key` (does not mark the day done, so
  the 03:30 run still happens; a same-day report is replaced). Saved in KV key
  `asia_report`; scheduled-day marker in `asia_report_done`. One push per
  scheduled report (`BTMMHACK · Asia bias report`, body = summary, click =
  `/asia`) and one alert record of type `asia` in the alert list, so the Termux
  alert client shows it too. Respects ALERTS OFF (muted, no push).
- **Scripts:** `upload-phone-server.sh` uploads 9 modules (+ `box_alert.mjs`,
  `asia_report.mjs`) and writes `GEMINI_API_KEY` into the phone env when it is
  set; `install-phone-server.sh` checks 9 modules and mentions the key;
  `deploy.sh` lists `ui_fx.mjs`, `box_alert.mjs`, `asia_report.mjs`.
- **Checks:** `box-test.mjs`, `asia-report-test.mjs`, `phone-server-test.mjs`
  (incl. `/asia`, `/api/asia-report`, `/api/asia-report/run` 403 without key,
  test-alert tool `box`), `test.mjs`, `test-e2e.mjs`, `tracker-test.mjs`,
  `bot-test.mjs`, `chart-test.mjs` (126), `news-test.mjs` (130/130) all pass.
  Phone: v1.2 restarted 06:44:22 UTC (pid 26103, alert client v1.2 pid 26112),
  then 06:47 UTC (pid 27106, 3-try Gemini retry) and 06:51 UTC (pid 29205,
  calibrated bias guide); tick ok; `st.box` bootstrapped for 12 pairs and its
  `lastBar` moves with each closed 5m bucket (06:45 while the 06:50 bucket was
  still forming); `GET /asia` 14,883 bytes with fx; test box alert `TEST 5m`
  pushed + Termux `ALERT test-box-1798008300 | TEST 5m | TEST 5m`; manual
  report runs: first try Gemini 503 -> rule fallback saved and pushed; after
  the retry, run 2 (6.2 s) Gemini ok (`gemini-3.5-flash-lite`), 12 rows,
  pushed, history [2026-12-23], Termux `ALERT asia-2026-12-23 | BTMMHACK · Asia
  bias report | ...`; run 3 with the bias guide: Gemini ok, 12 rows all NEUTRAL
  (no sweep in the partial Asia session at 00:51 local), pushed. VM dry run on
  the same live charts: Gemini ok, 12 rows. Phone clock check:
  America/Chicago 00:44 -> not due before 03:30.
- **Not checked:** a real box sweep alert (no sweep in today's 5m bars so far),
  the scheduled 03:30 run itself (first real run 09:30 UTC today; the same
  function was run by hand), and the pages on the phone screen. Research only,
  alert only, no orders. Not financial advice.

## Follow-ups round 1: live record, grade, scaled anomaly, guards (2026-12-23 ~09:50 UTC)

The user said "get things going" for the ranked follow-up list. Done: #1 (live
record), #2 (end-of-day grade), #3 (scaled anomaly threshold), #4 (failure push
+ incomplete Asia data), #5 (walk-forward study, sub-agent), #6 (push only on a
signal), #7 (more context in the AI brief), #8 (/box page + box push click).
Phone server v1.3 (pid 9698, restarted 09:21 UTC, same 9 modules and env).

- **#1 Box live record (`box_alert.mjs`):** every box alert is saved in
  `st.box.recs` (last 200) and followed on paper for 17 bars (85 min) on the
  closed 5m bars of `st.charts`: entry = swept bar close, target = box low, stop
  = sweep bar high (same paper rule as the walk-forward study), plus best /
  worst move (favPips / advPips) and retPips = (entry - last close) / pip.
  Result: `target first` (box low before sweep high), `stop first`, `both`
  (one bar) or none (timeout); `boxStats()` gives totals, target %, averages.
  A past-day record closes with note `day end` (today's charts are the only
  bars kept). `GET /api/box` and `/api/status` (`box` field) expose it.
- **#8 `/box` page + push click:** new page `/box` (`BOX_PAGE_HTML`, fx
  included): live paper record tiles (alerts, open, target first, stop first,
  no level, target %, avg fav / adv / ret pips), today's sweeps table (box
  high/low, sweep high, entry, fav/adv, bars, result) and earlier alerts. The
  box push still carries only the symbol and timeframe ("NSDQ 5m"); its click
  now opens `/box` (`CONFIG.boxUrl`, phone `http://127.0.0.1:8787/box`). Home
  page has a "Box sweeps ->" link.
- **#3 Scaled anomaly threshold (`asia_report.mjs`):** FX pairs (two fiat
  currencies: GBPAUD, GBPCAD, GBPCHF, GBPJPY, GBPNZD, GBPUSD) keep the
  template's 25 pips. Indices, WTI and BTCUSD use 25 % of the Asia range
  (`anomalyMinPips`, min 0.25 pips, no 25-pip floor because WTI's pip is $1).
  Each row stores `anomMinPips` and `anomScaled`; the brief, page and rule note
  show the threshold. Live check 09:21 UTC: DAX 18.9 pips (range 75.7), DOW
  27.6, NSDQ 81.5, SP 10.7, BTCUSD 368.4, WTI 0.3, FX 25.
- **#4a Partial Asia data:** `partial` when fewer than 80 % of the expected
  Asia 5m buckets exist (for example the phone was off during Asia). Partial
  rows get score 0, NEUTRAL / `other`, setup "Partial Asia data (n of m bars)
  -> not scored", sort last, and are left out of the summary and of the AI
  merge. `coverage`, `missingBars`, `expectedBars`, `partialCount` are saved and
  shown (PARTIAL chip, "n of m bars"). If every pair is partial the AI is not
  called.
- **#4b Failure push + weekend skip (`phone_server.mjs`):** the scheduler skips
  Saturday and Sunday UTC (no Asia session; no failed retries all weekend). On
  a weekday it retries every 30 min; after the second failed try it sends one
  push per local day, "BTMMHACK · Asia report FAILED" (body has the time and
  error; click `/asia`; alert record in `state.alerts`; respects ALERTS OFF)
  through `notifyAsiaFailure`. Later failures stay silent until the next day.
- **#6 Push only on a signal:** default push mode `signal`: the daily push and
  the alert record go out only when a scored pair is SELL or WATCH. The report
  is saved every day in both modes; on a NEUTRAL day `pushed:false`,
  `pushSkipped:"no signal"`, `signal:false`. `BTMM_ASIA_PUSH=always` in the
  phone env pushes every day. Manual route runs use the same rule.
- **#2 End-of-day grade (`asia_report.mjs`, `phone_server.mjs`):** at 15:00
  America/Chicago (21:00 UTC in winter; `BTMM_ASIA_GRADE_TIME` override), after
  the New York session, the ticker grades today's report against the closed 5m
  bars after the report time. Per row: `worked` (for SELL / WATCH calls: did
  price reach the Asia low before the Asia high), `firstTouch`, `hitLow`,
  `hitHigh`, day high/low/last and range, `dayPos`, `structureSeen` (breakout,
  breakdown, reversal_down = ran above the high then closed back inside,
  reversal_up, range). Saved as `report.grade` (+ grade line in the history
  day) and marker KV `asia_grade_done`. No push. `/asia` shows the grade on
  each card, in the meta line and in "Past reports".
- **Scorecard to the AI:** the next day's brief gets a "Recent scorecard" line
  (past graded days: worked/calls per day); the system prompt tells Gemini to
  use it to adjust confidence. History keeps 14 days.
- **#7 More context in the AI brief:** each row gets `ctx`: last week high/low
  (`weekHigh`, `weekLow`, position, pips to each), ADR(14) in pips and % used
  today, the 3-day cycle (dir, peak label, phase) from the tracker, the day
  open and change from it, the 1h and 2h change in pips and a trend label (up /
  down / mixed / flat). The prompt explains the fields; the `/asia` card shows
  one ctx line.
- **#5 Walk-forward study (sub-agent, `btmm_desk/out/yt_box_walkforward_report.md`):**
  box 8 trap_short (paper: entry = signal close, stop = sweep high + 5 % box,
  target = box low, 17-bar timeout, 1m walk, 12 pairs, 220 days) is positive
  out of sample but thin: in-sample +91.4 R (11,361 trades, avg +0.008 R),
  out-of-sample +572.9 R (7,465 trades, 30.4 % wins, avg +0.077 R, worst
  losing run 19); rolling walk-forward +400.6 R, 5 of 8 windows positive, 2
  clearly negative. Break-even cost is only 0.26-0.54 pips on the three FX
  pairs that make money; NSDQ, BTCUSD and DAX have more room. No session
  filter. The 25-pip filter hurts on the box alert (rejected there); it stays
  in the Asia report as its own check. The live record now collects true
  out-of-sample alerts for this rule.
- **Checks:** `box-test.mjs` (new: record target / stop / both / timeout, day
  end, stats, /box page syntax), `asia-report-test.mjs` (new: scaled threshold,
  partial rows, push modes, grade, scorecard, ctx, failure push, page legend),
  `phone-server-test.mjs` (new: /box page, /api/box, boxUrl, scheduler weekend /
  not due / failure push), `test.mjs`, `test-e2e.mjs`, `tracker-test.mjs`,
  `chart-test.mjs` (126), `news-test.mjs` (130/130), `bot-test.mjs` pass.
  Phone 09:21 UTC: v1.3 tick ok, /box 14,466 B, /api/box ok (12 pairs seen),
  manual report run with the new code: AI ok, 12 rows, all partial=false and
  coverage 1, scaled thresholds, ctx present, signal true (DAX and DOW WATCH
  6/10) -> pushed.
- **Phone after restart (09:30 UTC):** the scheduled 03:30 America/Chicago run
  fired on v1.3 at 09:30:03 UTC (log `asia report saved (day 2026-12-23, 03:30
  America/Chicago, 12 pairs, AI gemini-3.5-flash-lite, pushed true, partial
  0)`); `asia_report_done` set, history [2026-12-23, built 09:30], scorecard
  empty. Report: DAX 6/10 SELL TYP1, DOW 6/10 SELL TYP1 (anomaly true, scaled
  thresholds 18.9 and 27.6 pips), GBPAUD, GBPCAD, GBPNZD, SP 5/10 WATCH, the
  rest NEUTRAL; AI ok; signal true -> pushed. Real box sweeps fired earlier
  under v1.2 from 08:25 to 09:20 UTC (WTI, GBPJPY, GBPCAD, DAX, DOW, SP, NSDQ,
  GBPNZD, BTCUSD, GBPUSD, GBPCHF; for example `ALERT box-GBPUSD-5m-1798017000 |
  GBPUSD 5m | GBPUSD 5m` in the alert client log at 09:16 UTC, push ok). They
  were made before the record code, so `st.box.recs` starts empty and takes the
  next sweep.
- **Not checked:** a box record with a result (no alert since 09:21 UTC), the
  15:00 grade run (first real run 21:00 UTC today), the pages on the phone
  screen (/box, /asia). Research only, alert only, paper record only. Not
  financial advice.

## OHLC.io API test (Free plan key, 2026-12-23 02:50 UTC)

The user added a second market data API key as the secret `BTMM_LOGO` (an
OHLC.io key, `https://api.ohlc.io/v2`, auth `Authorization: Bearer <key>`).
Live test only: no Worker code or app code uses it yet. Notes:
`btmm_desk/out/ohlc_io_api_notes.md`.

- Plan on the key (`GET /v2/usage`): **Free**. 100 distinct symbols per UTC
day, 25,000 credits per day, 30 requests/min, 2 concurrent, 10 MCP calls a
day, 5 years of history, personal use only.
- Works: `GET /v2/eod` daily bars for U.S. stocks and ETFs (any ticker;
  `XNAS:TSLA`, `SPY`, `QQQ`, `DIA` tested), max 500 rows per page, cursor
  pages cost again (5 credits per symbol per page), 5 years back to
  2021-12-23, batches of symbols, `ETag` -> 304 costs 0, `/v2/quotes`
  (delayed 15+ min, 5 credits per symbol), `/v2/snapshot`, `/v2/instruments`,
  `/v2/calendar`, dividends, splits, earnings.
- Does not work (403): `FOREX:*`, `INDEX:*`, `CRYPTO:*`, non-U.S. exchanges,
  `/v2/bars` (all intraday), whole-market queries, news, indicators, history
  before 2021-12-23.
- So this key cannot back up the current 12 watchlist pairs (FX, indices,
  WTI, BTC) and cannot give the Asia range or a live candle. It could back up
  S&P 500 / Nasdaq 100 / Dow 30 daily candles through the U.S. ETFs SPY, QQQ
  and DIA (end of day, 5 years), or feed a U.S. stock/ETF watchlist. FX,
  indices, crypto and intraday need the Pro plan ($149/month).


## Blank alert cards fixed + glow outline moved from the web pages to the widgets (2026-12-23 ~15:00 UTC)

User: "we have many alerts that's coming in blank figure out what's the cause
of that and I meant that the animated style that glows around I don't want it
on the web page app I want it on the Android phone widgets".

- **Cause of the blank alert cards:** the 41 box sweep alerts (`type: "box"`,
  id `box-<SYM>-5m-<ts>`) hold only `title` and `body` = symbol + timeframe
  ("NSDQ 5m"), because the push text rule is symbol + timeframe only. The home
  page alert list (`alertText()`) printed only that title for box alerts, so
  each card showed "NSDQ 5m" and the time and nothing else. The record already
  has the numbers (`boxHigh`, `boxLow`, `sweepHigh`, `entry`). The 31 weekly
  high/low alerts have no `title` / `body` fields; the page builds their text
  from `name`, `side`, `kind`, `level`, `price` (not blank; checked on the
  live list).
- **Fix (web page only):** `worker.mjs` `alertText(a, d)` now adds a
  `boxText()` detail line to box cards, for example
  `NSDQ 5m · swept 27517.97 · box 27452.67 – 27500.07 · closed back at 27489.47`.
  Price precision comes from `alert.prec` (new field, stored by
  `buildBoxAlert` from the pair chart) or from the matching `symbols[]` entry
  for older alerts. Push text and the Termux notification stay "NSDQ 5m"
  (`title` / `body` unchanged).
- **Glow outline off the web pages:** `ui_fx.mjs` no longer adds the
  `.fx-frame` / `.fx-laser` / `.fx-beam` laser comets. The button press look
  (sink + 30 min dust) stays. Tests updated: `phone-server-test`,
  `asia-report-test`, `box-test` now check the press fx and that the pages
  have no `fx-frame` / `fx-laser` / `fx-beam` markup.
- **Glow outline on the Android widgets (app v2.5, versionCode 16):**
  `Glow.java` draws a low-resolution glow frame (blue + gold halo, thin edge,
  two comets: blue clockwise 7 s, gold counterclockwise 9 s, white-hot head,
  fading tail). `AdrStatusService` sends a new frame to the `w_glow`
  ImageView of every widget 8 times a second (125 ms) while the screen is on.
  All 7 widget layouts are wrapped in a `FrameLayout` with the transparent
  `w_glow` ImageView on top; the 5 providers call `Glow.attach()` before each
  `updateAppWidget`.
- **Uploaded to the phone:** `worker.mjs`, `ui_fx.mjs`, `box_alert.mjs`
  (backups `*.bak-fx`); server restarted 14:55 UTC (pid 6902, v1.4). Pages
  `/`, `/tracker`, `/bot`, `/news`, `/asia`, `/box`: 0 `fx-frame`, 0
  `fx-beam`, 0 `fx-laser`, press fx present; the home page script has
  `boxText`. Live simulation of the alert list: box alert ->
  `NSDQ 5m · swept 27517.97 · box 27452.67 – 27500.07 · closed back at 27489.47`.
  Tests pass: box, asia-report, phone-server 80, test, test-e2e, tracker,
  chart 126, news 130/130, bot. APK v2.5 (104,627 B, sha256
  `d991d840d48e6e34a52609c42c57c75139ba3a5c26626059c7a7c85459482457`) copied to
  the phone in both paths (hash matches), installer opened ~14:57 UTC.
- **Not checked:** the glow on the phone screen (the user must tap Update; the
  animation cannot run in the APK build here), a box alert card in a real
  browser, the widget tap targets after the layout wrap, battery use of the
  8 fps glow. Not financial advice.

## Limits / notes

Since 2026-12-23 04:41 UTC the Cloudflare Worker cron is off and the phone
server runs everything (see the phone server section above). The Worker notes
below describe the Cloudflare era and stay as history.

All times shown by the phone server, the pages, alerts and widgets are Eastern
Time (ET) since 2026-12-23 (see the last section).

- ntfy.sh push from the Worker is often rate-limited (HTTP 429). Look at the
  alert `pushed` field: `pushed: false` means no ntfy message went out.
- E8 calls: 1 per selected pair per run => 12 pairs x 720 runs = 8,640/day,
  plus about 37/day for the catalog = under 10,000/day. That is why the
  selection is capped at 12 pairs. One extra 15-minute call per pair per week
  (about 12 calls a week) rebuilds the weekly levels. Tracker adds 2 calls per
  pair per UTC day (40-day 15m history + today's 1m backfill) = 24/day for 12
  pairs (up to 3 retries per pair while the day open is missing), so about
  8,700/day total. Pair charts (v1.7) reuse the 1-minute candles of that per-run
  call and add NO E8 call in the normal path (a backfill call per pair runs
  only after missed runs or a late first run of the day). Charts live in the
  same state value, so they add no KV writes.
- KV writes: one state write per run = 720/day (free plan allows 1,000/day),
  plus one catalog write per day and one state write per selection change. The
  tracker lives in the same state value and adds no KV writes.
- Workers KV is eventually consistent (up to ~60 s between locations): right
  after a change the page or a check can briefly show the previous pair list
  or previous state. It settles by itself.
- The page is public, but it holds no keys. Changing pairs needs the edit key.
  The ntfy topic and the edit key live only in Worker secrets and the two
  `*.txt` files next to this README.
- The E8 key in Worker secrets can also trade; the Worker code only calls
  `e8_trade_history` and `e8_trade_asset_list`.


## Eastern Time everywhere (2026-12-23 ~14:45 UTC)

The user asked: "please change everything to Eastern standard time and I mean
everything". All schedules, page times, widget times, alert and push text,
logs, bot labels and docs now use **Eastern Time (ET)**, `America/New_York`
(EST = UTC-5 in winter, EDT = UTC-4 in summer).

- **Schedule:** the daily Asia bias report runs at **03:30 ET** (08:30 UTC in
  winter, 07:30 UTC in summer; `ASIA_DEFAULT_TZ = "America/New_York"`,
  `BTMM_ASIA_TZ` / `BTMM_ASIA_TIME` overrides unchanged). The end-of-day
  grade runs at **15:00 ET** (20:00 UTC in winter, 19:00 UTC in summer;
  `BTMM_ASIA_GRADE_TIME` override unchanged). The next scheduled run after
  this change is 08:30 UTC (03:30 EST).
- **Internal math stays UTC:** chart / ADR / box / Asia window still use the
  UTC day (Asia window 00:00-07:00 UTC, week starts Sunday 00:00 UTC). Only
  the display and the schedule convert to ET, and every clock time carries
  the `ET` label.
- **Server modules (`alerts/`):**
  - `asia_report.mjs`: row field `lastUtc` -> `lastEt`, `dayLastUtc` ->
    `dayLastEt`, `etHm` / `tzLabel`, page subtitle "Daily at 03:30 ET ...
    graded at 15:00 ET", legend, cards, meta, empty and state text, failure
    push "(HH:MM ET)".
  - `phone_server.mjs`: `SERVER_VERSION = "1.4"`, log timestamps
    `YYYY-MM-DD HH:MM:SS ET` (`toLocaleString("sv-SE", { timeZone:
    "America/New_York" })`).
  - `worker.mjs`: `fmtTime` in ET ("HH:MM ET"), legend "Saturday evening ET".
  - `box_alert.mjs`: today filter on the ET day, table headers, page JS `ET`,
    `hhmm` / `etDay` in ET.
  - `adr_tracker.mjs`: `hhmmOf` / `weekdayOf` in ET, alert body "ET.",
    rules, sub "+ all times Eastern (ET)", "This week (ET)", JS `etParts`,
    `fmtTime`, `fmtFull`, titles and info in ET.
  - `news_calendar.mjs`: release times, day labels, TODAY window on the ET
    day, next line, banners, header `ET`, footer "ET".
  - `bot_status.mjs`: `fmtTime` / `fmtFull` in ET, labels "Trading day (ET)",
    "Last 5m bar processed" uses `lastBarEt`, "Eastern time", "Phone clock
    (ET)".
  - `bot_status_publisher.py`: `et_hm`, `ts_to_et`, activity `t` "HH:MM ET",
    `nyNow` "ET", window labels "ET", `lastBarUtc` -> `lastBarEt`.
  - `btmm_desk/scripts/nsdq_demo_bot.py`: strategy label and 90-minute window
    label in ET (signals 08:30-15:00 ET in winter), `exitLabel` "HH:MM ET".
- **Push texts:** box push text is still symbol + timeframe only ("NSDQ 5m").
  Alert titles and bodies that hold a time show "HH:MM ET".
- **Phone (`u0_a349`):**
  - Uploaded the 7 changed server modules to `~/btmmhack-server/scripts/`
    and the 2 bot scripts to `~/btmmhack-bot/scripts/` (old files kept as
    `*.bak-et`).
  - `kv.json` migrated (backup `kv.json.bak-et`): `asia_report.tz`
    `America/Chicago` -> `America/New_York`, `localTime` "03:30" -> "04:30"
    (built 09:30 UTC = 04:30 EST), 12 rows `lastUtc` -> `lastEt`; in `state`
    24 stored `time` fields and 2 `weekday` fields recomputed in ET (`at`
    stays "03:30", day 2026-12-23, `asia_report_done` 2026-12-23 stays).
  - `export TZ="America/New_York"` added to `~/.bashrc`, `~/.profile`,
    `~/.termux/boot/btmmhack.sh` and the sv run scripts of `btmmhack-server`,
    `btmmhack-alertclient`, `btmmhack-botstatus`, `btmmhack-nsdqbot` (backups
    `run.bak-et`); services restarted (server pid 21512, v1.4).
  - `termux-link/phone/install-phone-server.sh`: the server run script now
    sets `TZ="America/New_York"`; note text says 03:30 ET.
- **Phone checks (14:27-14:31 UTC):** `/health` v1.4, tick ok 2,782 ms; log
  line `2026-12-23 09:27:06 ET tick ok (timer)`; pages `/`, `/asia`,
  `/box`, `/news`, `/tracker`, `/bot`: 0 "UTC", 0 "Chicago / CST / CDT";
  `/api/asia-report` tz `America/New_York`, at "03:30", localTime "04:30",
  rows have `lastEt`; alert client heartbeat ok; `/api/bot` live
  (`ageSec` 3-7 s), `lastBarEt` "2026-12-23 09:20 ET", `windowLabel` "Box
  08:00-09:00 ET · Entries 09:00-15:00 ET", `nextChange` "Next interval 09:30
  ET", bot ARMED DEMO, flat; `TZ=America/New_York date` on the phone shows
  EST.
- **Android app v2.4 (versionCode 15):** see `termux-link/README.md`.
  Installer opened on the phone; user update tap pending.
- **Tests:** `box-test` 48, `asia-report-test` 95, `phone-server-test` 78,
  `test`, `test-e2e`, `tracker-test` 69, `chart-test` 126, `news-test`
  130/130, `bot-test` 52 all pass.
- **Not checked:** live scheduled 03:30 ET run (first 08:30 UTC), 15:00 ET
  grade run (first 20:00 UTC), the widgets on the phone screen after Update,
  a live push with the new ET text. The Android system time zone is still
  `America/Chicago`; Termux cannot change it (`settings put global time_zone`
  fails with SecurityException). The user must set Settings > Date & time >
  Time zone > Eastern (New York). Two old alert texts in `state.alerts` keep
  their historical "UTC" wording. Research only. Not financial advice.

## Pair Chart H1 + last week box: mockup only, not built (2026-12-23 ~17:30 UTC)

The user asked to move the Pair Chart to the one hour (H1) time frame and
draw a box of last week's price action (last week's high and low), in the
style of the gold Asia box, and to see the card first before any development.
No code, APK or server change was made.

- Mockups (desktop PIL, real E8 H1 candles 13-23 Dec 2026, live values from
  `/api/status`; mock only, not Android output):
  `shots/preview_pair_h1_lastweek_dax_mock.png` (Germany 40: this week broke
  above the box) and `shots/preview_pair_h1_lastweek_gbpusd_mock.png`
  (GBP/USD: this week inside the box). The box high/low equal the weekly
  alert levels: DAX 25521.69 / 24764.34, GBPUSD 1.29228 / 1.27145.
- Proposed card: H1 tag and "2 weeks" chip in the header (LIVE, SYNC
  unchanged); H1 candles from last week's first candle to the newest candle,
  weekend gap skipped (small break); gold dashed box with light gold fill
  from the start to the end of last week's candles, top = last week high,
  bottom = last week low, "LAST WEEK" tag inside the top-left corner; gold
  H / L values on the right axis; blue dashed live price line, dot and bold
  number unchanged; time labels in ET (day + date, right label has the newest
  candle time); footer "Last week 13-18 Dec ET · H ... · L ... · ... pips";
  the blue + gold glow outline stays on the card.
- Week rule: Sunday 00:00 UTC to Sunday 00:00 UTC, same as the weekly alerts
  (`weekStartOf`); last week = [weekStart - 7 days, weekStart).
- Waiting for the user to approve the look before building it.
- The user approved the mockups; built the same day (see the last section).

## Pair Chart H1 + last week box: built (2026-12-23 ~18:00 UTC)

The user approved the mockups ("look good. Build it as shown for the Pair
Chart widget and the phone server."). Built as approved:

- **Phone server `/api/charts` v3 (H1).** `alerts/pair_chart.mjs`:
  `H1_CHART_VERSION=3`, `h1WeekStart(now)` (Sunday 00:00 UTC, same rule as
  the weekly alerts `weekStartOf`), `normalizeH1`, `mergeH1` (1-minute
  candles from the worker's `recentByE8` are added to this week's H1 buckets;
  last week's buckets stay as they are), `h1Box` (last week high and low),
  `refreshH1Charts` and `buildChartsStatus` (v3). Reply: `{ok, v:3, now,
  builtAt, weekStart, from, h1:3600, symbols:[{e8, name, prec, pip,
  weekStart, h1:[[t,o,h,l,c]], boxH, boxL, updatedAt}], errors}`. E8
  60-minute fetch (`from: weekStart - 604800, to: now`) only once per UTC
  day per pair or after a gap of more than 420 s (`H1_BACKFILL_AFTER_SEC`):
  no E8 call in the normal 2-minute path. Stored in `st.h1charts` in the same
  KV value (no extra KV write). The old M5 `st.charts` / `refreshCharts` /
  `CHART_VERSION=2` stay unchanged for the box sweep alerts and the Asia
  report. `worker.mjs` runCheck step 6: `refreshH1Charts` first (own
  try/catch), then the M5 chart refresh; `/api/charts` serves v3.
  `phone_server.mjs` stateSummary adds `h1Charts`. Comments in
  `box_alert.mjs`, `asia_report.mjs` and the charts print in `deploy.sh`
  updated.
- **Android app v2.6 (versionCode 17).** `ChartData` V=3, TF_LABEL "H1",
  SPAN_LABEL "2 weeks", parses v3 (weekStart, h1, boxH, boxL; the old M5 /
  Asia fields are gone). `footer()` = "Last week 13–18 Dec ET · H … · L … ·
  … pips" (ET dates of the first and last last-week candle, en dash, cross
  month "28 Nov–4 Dec"); ET helpers `etParts`, `dayLabel` ("Sun 13"),
  `dayTimeLabel` ("Wed 23 12:00"). `ChartDraw.render`: compressed x axis (one
  slot per H1 candle, 2-slot gap between the weeks), dotted grid at ET
  midnight candles, gold box over last week's slots (fill 0x24E0A100, dashed
  C9941A stroke, LAST WEEK tag), gold H / L values on the right, live price
  line / dot / number unchanged, ET time labels: left = first candle day,
  right = last candle day + time, interior = ET midnight candles on Wed /
  Fri / Mon when they fit (3.5 dp gap). `ChartDraw.renderMini`: close line of
  both weeks with the 2-slot gap and the light gold band over last week.
  `ChartWidgetProvider`: header chip "2 weeks", signature (weekStart, box,
  candle count, first / last candle), empty-chart message. `Api` USER_AGENT
  `btmm-adr-widget/2.6`; MainActivity subtitle and Pair Chart help text,
  `widget_chart.xml`, `widget_chart_mini.xml`, `activity_chart_config.xml`,
  `strings.xml` `chart_widget_desc`, `build.sh` defaults.
- **Checks:** chart-test 175/175; test-e2e (60-minute fixture, one fetch per
  pair per day, `/api/charts` v3); phone-server-test (STATE `h1charts`, v3
  assert); the other 6 alert suites pass. APK: 108,723 bytes, sha256
  `c7aa095394ee95fb4efb4f3ebd215abe3f99a766466489a881c67b7ea46641f1`,
  apksigner v2+v3 verified, badging versionCode 17 / versionName 2.6.
  Desktop JVM test of `ChartData` against the live v3 reply: 12 pairs; GBPUSD
  122 + 68 H1 candles, box 1.29228 / 1.27145, footer "Last week 13–18 Dec ET
  · H 1.29228 · L 1.27145 · 208.3 pips"; DAX 118 + 68, box 25521.69 /
  24764.34, "757.3 pips"; cross-month footer "29 Nov–4 Dec"; v2 payload ->
  STALE. Live phone server (restart 17:53 UTC, pid 29471, v1.4): ticks ok,
  `charts` 12, `h1Charts` 12, errors 0; `/api/charts` v3 has 12 pairs, boxes
  equal the `/api/status` levels for all 12 pairs (WTI 81.87 / 75.57 is the
  same level rounded to 2 decimals). Modules uploaded: `pair_chart.mjs`,
  `worker.mjs`, `phone_server.mjs` (backups `*.bak-h1`).
- **APK on the phone:** copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0 (installer opened). The user must tap Update. Until then the old app
  v2.5 shows STALE "Chart data needs an update" (it expects v2). Not seen:
  the new card on the phone screen, the update tap, the mini card, the glow.
  Research only. Not financial advice.

## Widget glow: logo colors, 50 % smaller, 25 % slower (2026-12-23 ~18:10 UTC)

The user asked to change the widget glow animation: it must show the two
colors of the logo, and the comets must be 50 % smaller and 25 % slower.
`Glow.java` only (the web pages have no glow since v2.5):

- Colors: the router blue / gold pair is replaced by the two BTMMHACK logo
  colors of `ic_company_logo.xml`: blue `#2BA9E0` and orange `#F15A24`
  (halo band, thin edge line and comets all use the two logo colors; blue
  comet clockwise, orange comet counterclockwise).
- Size: comet head radius `max(0.65, min * 0.011)` (was `max(1.3, min *
  0.022)`), tail span floor 18 (was 36), tail and head blur / glow radii
  halved: the comets are half the size of the v2.5 build.
- Speed: blue lap 8750 ms (was 7000), orange lap 11250 ms (was 9000): 25 %
  slower; 70 / 90 frames per lap at 125 ms per frame (8 fps unchanged).
- App **v2.7** (versionCode 18), 108,723 B, sha256
  `99873ff89da89d2a4779ade1ac9df239e91f8ae9e6d236457f3cb85e4f801d88`,
  apksigner v2+v3 verified, badging versionCode 18 / versionName 2.7, Api
  USER_AGENT `btmm-adr-widget/2.7`. Includes the v2.6 H1 card.
- Desktop preview of one new frame over the approved GBPUSD mock (Python
  copy of the frame formula, not Android output):
  `shots/preview_widget_glow_logo_2026-12-23.png` (blue comet on the top
  edge, orange comet on the left edge, both small).
- APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. Phone install was v2.5 or v2.6; the user must tap Update. Not
  seen: the glow on the phone screen. Research UI only. Not financial
  advice.


## Pair Chart time frame button: H1 + M15 Asia range (2026-12-23 ~18:35 UTC)

- User request: add a time frame change button on the Pair Chart widget, like
  the SYNC button, to also monitor the 15-minute chart of the Asia range.
- **Server `/api/charts` v4 (wire).** `alerts/pair_chart.mjs`: one reply holds
  both cards. `CHARTS_WIRE_VERSION=4`, `M15_SEC=900`, `M15_ASIA_BUCKETS=28`,
  `M15_DAY_BUCKETS=96`; `buildM15(m5, dayStart, prec)` groups the stored 5m
  `st.charts` rows into 3 x 5m = 15-minute candles (sorted, out-of-day rows
  dropped, flat bucket kept). `buildChartsStatus(st, now)` reply:
  `{ok, v:4, now, builtAt, weekStart, from, h1:3600, m15:900,
  asia:{from:0, to:25200}, symbols, errors}`; per symbol `{e8, name, prec,
  pip, weekStart, h1, boxH, boxL, updatedAt, day, closed, asiaH, asiaL, m15,
  sessUpdatedAt}`. Built on read from `st.h1charts` + `st.charts` (no extra
  state, KV write or E8 call). `worker.mjs` comments updated only (route +
  step 6a); `deploy.sh` charts print now shows `m15` counts and `asia` H/L.
- **Phone server live** (restart 18:18 UTC, pid 12980, worker code v1.4;
  backups `*.bak-tf`): tick ok, `charts` 12, `h1Charts` 12, errors 0.
  `/api/charts` v4: `v:4, h1:3600, m15:900, asia:{from:0, to:25200}`,
  12 symbols, errors []; every symbol has 74 M15 rows (18:xx UTC; all
  t % 900 == 0, inside the UTC day); GBPUSD m15 74, asiaH 1.27970 /
  asiaL 1.27550, box 1.29228 / 1.27145, h1 191; `/api/status` 200.
- Tests: `chart-test.mjs` 185 passed, 0 failed (buildM15 + v4 cases);
  `test-e2e.mjs` (v4 asserts, GBPUSD m15 + Asia levels), `phone-server-test.mjs`
  (v4 + m15 grouping), box, asia-report, news 130, tracker, bot, test all
  pass.
- **App v2.8** (versionCode 19), 112,819 B, sha256 `0837dbd9afffb3a366a8987a420ea0217a81047ed6a62812262f2a5dfca3b513`,
  apksigner v2+v3 verified, badging versionCode 19 / versionName 2.8, Api
  USER_AGENT `btmm-adr-widget/2.8`. `ChartData` V=4: `TF_M15=0`, `TF_H1=1`
  (default H1), `tfLabel`, `footerBase`, `candlesOf`, `hasData`, `footer(p, tf)`
  (H1 "Last week 13-18 Dec ET . H . L . pips"; M15 "Asia 19:00-02:00 ET . H
  . L . pips"), `spanLabel` ("2 weeks" / "Today" or "Fri 18 Dec"),
  `changePips(p, price, tf)`; compact keeps `h1`, `m15`, `day`, `closed`,
  `asiaH`, `asiaL`, `sessUpdatedAt`. `ChartDraw`: `render(p, tf, ...)` and
  `renderMini(p, tf, ...)` dispatch to H1 (unchanged card) and M15 (900 s
  buckets, 96 day slots, 28 Asia slots, ASIA tag, 3 h dotted grid, ET time
  labels, gold Asia H/L, live price). `ChartWidgetProvider`: `ACTION_TF`,
  prefs `chart_tf_<id>` (per widget), blue chip `w_tf` text "H1 / M15 + down
  arrow" with its own PendingIntent (`btmmchart://tf/<id>`), tap toggles
  H1 <-> M15 and redraws; `w_date` shows the span / date; signature includes
  tf + H1 + session fields. Layout: `w_tf` is now a blue pill button
  (`#2F7FE0`, white bold 7.2 sp); strings, config text, MainActivity help and
  subtitle updated.
- Desktop JVM test of `ChartData` against the live v4 reply: ALL PASS (compact
  keys, both frames parsed, M15 step 900, dayStart, footers, span labels,
  change pips, out-of-day filter, M15-only case, v3 -> STALE, no payload).
- APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. Phone install was v2.7; the user must tap Update. Old v2.7 app
  shows STALE on `/api/charts` v4 until then. Not seen: the M15 card and the
  time frame tap on the phone screen. Research UI only. Not financial advice.


## Pair Chart H8 last-month box (2026-12-23 ~18:45 UTC)

- User request: the next time frame is 8-hour (H8); box off last month's
  high and low.
- **Server `/api/charts` v5.** `alerts/pair_chart.mjs`: new H8 card section.
  `H8_CHART_VERSION=4`, `H8_SEC=28800`, `H8_BACKFILL_AFTER_SEC=420`;
  `monthStartOf`, `prevMonthStart`, `nextMonthStart` (UTC calendar months);
  `buildH8(h1, from, to, prec)` groups E8 60-minute candles into 8-hour
  buckets at 00:00 / 08:00 / 16:00 UTC (8 rows per bucket, sorted, open =
  first hour open, close = last hour close); `mergeH8(h8, bars1m, monthStart,
  {windowFrom, windowTo, prec})` merges the 1-minute candles into the
  current month's buckets; `h8Box(h8, from, monthStart)` = last month high /
  low; `refreshH8Charts(env, st, now, e8Call, syms, recentByE8)` stores
  `st.h8charts` v4: `{v, builtAt, triedAt, monthStart, from, day, symbols:
  {e8: {e8, name, prec, pip, monthStart, from, day, h8, boxH, boxL,
  updatedAt}}, errors}`. Full 60-minute fetch = two E8 calls per pair
  (last month `[prevMonthStart, monthStart]` and this month `[monthStart,
  now]`), once per UTC day per pair, on a new month, or after a gap > 420 s.
  Wire v5 adds top-level `monthStart`, `monthFrom`, `h8:28800` and per symbol
  `monthStart`, `h8`, `h8BoxH`, `h8BoxL`, `h8UpdatedAt`; `builtAt` = max of
  the three states; errors of the three states joined.
- `alerts/worker.mjs`: imports `refreshH8Charts`, new step 6b after
  `refreshH1Charts` (try/catch, same state, no extra KV write), route comment
  v5. `alerts/phone_server.mjs`: stateSummary adds `h8Charts`.
  `alerts/deploy.sh`: charts print adds `h8` counts and `h8box` values.
- **Phone server live** (restart 18:36 UTC, pid 20377, worker code v1.4;
  backups `*.bak-h8`): first tick 10.0 s (24 history calls), later ticks
  2.5-2.7 s; `charts` 12, `h1Charts` 12, `h8Charts` 12, errors 0.
  `/api/charts` v5 (217,747 bytes): `v:5, h1:3600, m15:900, h8:28800,
  weekStart 1797724800, from 1797120000, monthStart 1796083200 (Dec 1 2026),
  monthFrom 1793491200 (Nov 1 2026)`, 12 symbols, errors []. H8 rows: 122 for
  each FX pair / index / WTI (68 last month + 54 this month, first bucket
  Nov 1 16:00 UTC), BTCUSD 159 (90 + 69, 24/7, first bucket Nov 1 00:00 UTC);
  every row t % 28800 == 0. Boxes equal the max/min of last month's H8 rows
  and match the raw E8 60-minute November data: GBPUSD 1.35009 / 1.30106,
  DAX 27001.24 / 24537.39, BTCUSD 81153.99 / 55133.73.
- Tests: `chart-test.mjs` 247 passed, 0 failed (month helpers, buildH8,
  mergeH8, h8Box, refreshH8Charts A-H, buildChartsStatus v5, wire size);
  `test-e2e.mjs` (mock 60m split H1 / H8, v5 asserts, H8 box 125/85 and
  buckets), `phone-server-test.mjs` (v5 + h8charts state + tick h8Charts),
  box, asia-report, news 130, tracker, bot, test all pass.
- **App v2.9** (versionCode 20), 116,915 B, sha256 `8a6e6b42b719f204bfa0e360593f26c83f88b9bf1e8580bad71c5a2dfa36ad4f`,
  apksigner v2+v3 verified, badging versionCode 20 / versionName 2.9, Api
  USER_AGENT `btmm-adr-widget/2.9`. `ChartData` V=5: `TF_H8=2`, `H8_SEC`,
  `TF_LABEL_H8 "H8"`, `SPAN_H8 "2 months"`, `FOOTER_H8 "Last month"`,
  `nextTf` (H1 -> M15 -> H8 -> H1), `monthStartOf` / `prevMonthStart` /
  `nextMonthStart`, Pair `monthStart, monthFrom, hasH8Box, h8BoxH, h8BoxL,
  h8UpdatedAt, h8`; `footer(p, H8)` = "Last month Nov 2026 ET . H ... . L ...
  . ... pips"; `spanLabel` H8 = "2 months"; compact + fromPayload handle the
  H8 fields (rows filtered to [monthFrom, nextMonthStart)). `ChartDraw`:
  `renderH8` (slot per 8-hour candle, 2-slot gap, gold box over last month
  with LAST MONTH tag, H/L in gold, dotted grid line + day label at each UTC
  Monday 08:00 candle via `isWeekLine`, ET labels, live price) and
  `renderMiniH8` (close line, gold band over last month). Provider: chip
  cycles H1 -> M15 -> H8 (`ChartData.nextTf`), `tfOf` accepts TF_H8,
  signature and "no candles ... this month yet" message updated. Texts
  (strings, config, MainActivity help + subtitle) describe the three time
  frames.
- Desktop JVM test of `ChartData` against the live v5 reply: ALL PASS
  (compact keys, 12 pairs, H1/M15/H8 data, footers H1/M15/H8, span labels,
  tf cycle, change pips, M15 + H8 window filters, v4 -> STALE, synthetic
  month helpers, week-line formula on live rows: 8 week lines for GBPUSD).
- APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. Phone install was v2.8 (or the version the user updated to); the
  user must tap Update. Old v2.8 app shows STALE on `/api/charts` v5 until
  then. Not seen: the H8 card and the chip cycle on the phone screen.
  Research UI only. Not financial advice.

## Pair Chart notifications v1 + NSDQ demo bot cancelled (2026-12-23 ~19:57 UTC)

- User request (approved design): cancel the NSDQ demo bot project; rebuild
  the notification service on the three Pair Chart cards: leg A on touch,
  25-pip sweep, leg B on return; M15 starts at 07:00 UTC. Design doc:
  `docs/superpowers/specs/2026-12-23-notifications-design.md`.
- **New `alerts/pair_alerts.mjs`** (engine): per box edge `TF|SYM|SIDE`
  (H1 last-week high/low, M15 Asia high/low after 07:00 UTC, H8 last-month
  high/low): ARMED -> touch = leg A (TOUCHED); TOUCHED + 25 pips or more past
  the edge = SWEPT (no alert, sweep size kept); SWEPT + touch = leg B (back to
  TOUCHED, same leg A alert id in `notifyId`). A new sweep replaces the kept
  sweep size. A touch with less than a 25-pip sweep gives no leg B; a plain
  touch after leg B sends nothing. A new box resets the edge (H1 UTC week,
  M15 UTC day from 07:00 UTC, H8 UTC month). Only completed 1-minute candles
  (`ts + 60 <= now`). State `st.pairAlerts = {v:1, edges, syms}`; edges of
  pairs that are no longer selected are dropped. First look at an edge sets
  the state from the current price (>= 25 pips past = SWEPT, past/at = TOUCHED,
  else ARMED), no past alerts; if the engine sees a fresh box start (within
  600 s, symbol already known) the edge starts ARMED and scans the first
  candles. Title `Pair Chart · <NAME> <TF>`; leg A `leg A: touched last week
  high 1.30000. Price 1.30020.`; leg B `leg B: back at last week high 1.30000
  after a 26-pip sweep. Potential second leg. Price 1.30010.`
- `alerts/worker.mjs`: ntfy push removed (`pushContent`, `sendPush`,
  `makeAlert` gone); `st.alerts` is a clean list of `type: "pair"` alerts only
  (newest first, max 100; old alerts wiped once on the first run), alerts OFF
  marks new pair alerts `muted`; weekly / tracker / box / Asia alerts no longer
  push or go to the list (box alerts only feed the `/box` paper record;
  `runBoxAlerts` and `runAsiaReport` stay for the pages). `POST /api/run` now
  needs `x-ui-key` (was the ntfy topic). Bot routes removed.
- `alerts/asia_report.mjs`: alert record only if a push function is passed
  (none now). `alerts/termux-client.mjs` v1.3: Pair Chart title/body, one
  Android notification per alert, id `btmmhack-<notifyId>` so leg B updates
  the leg A notification. `alerts/phone_server.mjs` v2.0: no D1, no push, no
  bot routes; `SECRET_NAMES = E8_API_KEY, UI_KEY, GEMINI_API_KEY`; test tools
  `legA` / `legB` (leg B listed before leg A; `tool` is case sensitive).
- **NSDQ demo bot cancelled**: removed `alerts/bot_status.mjs`,
  `bot_status_publisher.py`, `bot-test.mjs`, `bot-key.txt`,
  `flatten-key.txt`, `ntfy-topic.txt`, `termux-link/phone/install-bot-status.sh`,
  `btmm_desk/scripts/nsdq_demo_bot.py`, `btmm_desk/out/nsdq_bot.log`,
  `btmm_desk/trades/nsdq_bot*`; NSDQ research scripts and reports stay.
  `upload-phone-server.sh`, `install-phone-server.sh`, `deploy.sh` and
  `.gitignore` updated (env: E8_API_KEY, UI_KEY, optional GEMINI_API_KEY;
  9 modules with `pair_alerts.mjs`).
- **App v3.0** (versionCode 21): four widgets: 3x ADR Dashboard, 2 Page
  Dashboard (page 1 ALERTS, page 2 TRACKER; footer Page 1/2, 2/2), Pair Chart,
  News Releases. Removed Bot Status widget, page 3 of the dashboard, FLATTEN
  button + `FlattenActivity`, `BotApi.java`, `BotWidgetProvider.java`,
  `widget_bot.xml`, `bot_widget_info.xml`, `BOT_URL`/`/api/bot` calls, the
  flatten key step in `build.sh`, bot help text; `Dash.PAGES = 2`,
  `USER_AGENT btmm-adr-widget/3.0`. Build: 100,387 B, sha256
  `00b17e973f686b67c211b99019b58dce65997ed8969666d84c2e7047fdfd12cf`,
  apksigner v2+v3 verified, badging versionCode 21 / versionName 3.0.
- Tests (workspace): `pair-alerts-test.mjs` pass; `test-e2e.mjs` rewritten
  (fake E8 feed, no ntfy) pass; `phone-server-test.mjs` rewritten pass;
  `box-test.mjs`, `tracker-test.mjs`, `asia-report-test.mjs`, `chart-test.mjs`
  247, `news-test.mjs` 130, `test.mjs` pass. `node --check` on all modules OK.
  Not run: a real E8 tick with the new engine (phone offline).
- **Write lock in `alerts/phone_server.mjs`**: a tick reads the state, does
  its E8 work (about 3 s) and writes the state back. A state write from an
  HTTP request during that time was overwritten (the first test alert at
  20:12 UTC was lost on the next tick). Now one writer at a time: `runTick`,
  `POST /api/test-alert`, all POST routes to the worker code (selection, run,
  asia run) and the Asia report / grade run in a promise queue. `GET` / `HEAD`
  run at once. New test in `phone-server-test.mjs` (slow tick + test alert
  during the tick -> both alerts kept).
- **Phone live at 20:16 UTC** (pid 23854 after the lock restart, worker code
  v2.0; backups `kv.json.bak-notify`, `scripts/*.mjs.bak-notify`,
  `termux-client.mjs.bak-notify`, `env.bak-notify`). Uploaded `worker.mjs`,
  `phone_server.mjs`, `pair_alerts.mjs`, `asia_report.mjs` and
  `termux-client.mjs`. `~/btmmhack-server/env` now has 3 keys: `E8_API_KEY`,
  `UI_KEY`, `GEMINI_API_KEY` (the old ntfy / bot / flatten keys stripped; no
  value printed). Removed services `btmmhack-nsdqbot` (runsv and svlogd killed,
  service dir removed) and `btmmhack-botstatus` (service and log dirs),
  `~/btmmhack-bot`, `~/btmmhack-server/bot.db`. The bot was flat
  (`openTrade: None`, tradesToday 0, last log `FLATTEN OK ... already flat`
  at 04:43 UTC), so no FLATTEN was needed. Restarted `btmmhack-server` (pid
  23854) and `btmmhack-alertclient` (pid 22381, v1.3).
- **Live checks (phone, 20:10-20:16 UTC)**: `/health` ok, v 2.0, stateAlerts
  0 at boot, fatal null. `/api/status` ok, alerts 0, selected 12, alertsOff
  false. `/bot` 404, `/api/bot` 404, `POST /api/bot/flatten` 404,
  `POST /api/bot/publish` 404, `GET /api/bot/command` 404. `POST /api/run`
  without key 403, wrong key 403, `POST /api/test-alert` without key 403.
  `/api/charts` v5, 12 symbols, errors 0. Pages `/`, `/box`, `/tracker`,
  `/news`, `/asia` 200; home page shows the leg A / leg B legend and no ntfy
  text. First tick 20:10:23 UTC (3,452 ms): alerts 0, trackerEvents 27,
  charts 12, h1Charts 12, h8Charts 12, news 20, errors 0; state
  `st.pairAlerts` v1 bootstrapped from the current price: 72 edges (H1 24,
  M15 24, H8 24) and 12 symbol cursors: H1 17 ARMED / 6 SWEPT / 1 TOUCHED,
  M15 14 ARMED / 5 SWEPT / 5 TOUCHED, H8 19 ARMED / 5 SWEPT. Tick at 20:16:03
  UTC: alerts 2 (the test alerts), errors 0.
- **Notification test (live)**: `POST /api/test-alert` tool `all` at 20:14:46
  ET -> `test-TEST-H1-HIGH-A-1798056885`, `test-TEST-H1-HIGH-B-1798056885`.
  The alert client posted leg A at 20:14:50 (`Pair Chart · TEST H1` /
  `leg A: touched last week high 1.3000. Price 1.3005.`) and leg B at
  20:14:52 (`leg B: back at last week high 1.3000 after a 31-pip sweep.
  Potential second leg. ...`), both ids in `seen.json`; leg B `notifyId` = the
  leg A id, so it updates the same Android notification. The two test alerts
  stay in the alert list (test: true, `TEST H1`). Not seen: a real E8 touch
  alert and the notification on the phone screen.
- **APK v3.0** copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate uploads; both
  sha256 match `00b17e973f686b67c211b99019b58dce65997ed8969666d84c2e7047fdfd12cf`;
  `termux-open` exit 0. The user must tap Update. Not seen: the 2 Page
  Dashboard (page 1/2, 2/2), the removed Bot Status widget and the new
  alert list on the phone screen. Research UI only. No orders, no bot. Not
  financial advice.
- **Pair Chart M5 + M1 cards, wire v6 (2026-12-23 21:04 UTC):** design
  `docs/superpowers/specs/2026-12-23-m5-m1-cards-design.md` (approved; the
  user added the dashed extension lines to the M1 boxes too). E8 has no
  30-second candles, so the M1 card replaces the 30-second idea. Charts
  only: no alerts on the two new cards.
  - `alerts/pair_chart.mjs`: `CHARTS_WIRE_VERSION = 6`; new
    `normalizeBars` and the short-chart section: `SHORT_CHART_VERSION = 1`,
    `M1_SEC = 60`, `SHORT_WIN_SEC = 7200` (2 h), `M5_BOX_SEC = 3600`
    (rolling last 60 min), `M1_BOX_SEC = 1800` (first half hour of each
    hour, HH:00-HH:30 UTC), `SHORT_KEEP_SEC = 9000` (2.5 h buffer: 30
    five-minute buckets, 150 one-minute candles), backfill after 420 s,
    `SHORT_EXT_SLOTS = 5`; `mergeM1`, `buildM1Boxes`, `shortView`,
    `emptyShortCharts`, `refreshShortCharts`. `st.shortcharts` (v1):
    symbols `{ e8, name, prec, pip, m5, m1, updatedAt }`. Normal path: the
    1-minute candles of the run are merged (no extra E8 call). Full fetch
    (resolution "5" + resolution "1", from = now - 2.5 h, to = now) only
    on the first run of a pair or after a gap longer than 7 min. A closed
    market (empty fetch) keeps the saved candles; the windows end at the
    newest candle. `buildChartsStatus` adds `m5`, `m1`, `m5Win`, `m1Win`,
    `m5Box`, `m1Box`, `ext` and per symbol `m5`, `m5From`, `m5BoxFrom`,
    `m5BoxH`, `m5BoxL`, `m1`, `m1From`, `m1Boxes`, `shortUpdatedAt`.
  - `alerts/worker.mjs`: calls `refreshShortCharts` after the other chart
    refreshes; `/api/charts` comment v6. `alerts/phone_server.mjs`:
    `stateSummary` adds `shortCharts`.
  - Tests: `chart-test.mjs` 280 pass (new: `normalizeBars`, `mergeM1`,
    `buildM1Boxes`, `shortView`, `refreshShortCharts` first run / normal
    path / gap / closed market / empty / trim / errors, wire v6);
    `test-e2e.mjs` (fake E8 answers resolution "5"; `st.shortcharts` after
    run 1, one 5m + one 2.5-hour 1m fetch per pair, none on later runs;
    wire v6; M5 box + M1 box of the flat bar); `phone-server-test.mjs`
    (shortcharts state, v6 asserts, tick `shortCharts` 2);
    `pair-alerts-test`, `box-test`, `tracker-test`, `asia-report-test`,
    `news-test` (130) still pass. `node --check` OK.
  - App v3.1 (versionCode 22): `ChartData` V=6, `TF_M5 = 3`, `TF_M1 = 4`,
    chip cycle H1 -> M15 -> H8 -> M5 -> M1 -> H1; `footer` (`Last 60 min
    15:05\u201316:05 ET \u00b7 H ... \u00b7 L ... \u00b7 ... pips`, `First 30 min
    15:00\u201315:30 ET \u00b7 ...`), `spanLabel` "2 hours", `compact` /
    `fromPayload` for the new fields, `RULES` + summary. `ChartDraw`:
    `renderShort` (M5: 24 candle slots + 5 extension slots, gold box on the
    right 12 slots, gold dashed high/low lines 5 slots right of the box;
    M1: 120 + 5 slots, HH:00-HH:30 boxes growing until HH:30, same dashed
    lines; newest box H/L in gold on the right; grid every 30 min / at each
    hour; ET labels) and `renderMiniShort`. `ChartWidgetProvider`: `tfOf`
    accepts TF_M5 / TF_M1, signature, no-data text. `MainActivity` help,
    `strings.xml` description, `USER_AGENT btmm-adr-widget/3.1`. Build:
    108,579 B, sha256
    `21d81cd79854cee44c1b8494e3476642a98aec279650a197e56b20b7b69dcd6f`,
    v2+v3 verified, badging versionCode 22 / versionName 3.1.
  - Phone deploy 21:01 UTC: backups `scripts/*.bak-m5m1` (pair_chart,
    worker, phone_server); uploaded the three modules (sha256 match);
    `sv restart btmmhack-server` (pid 6231). Tick 21:02:03 UTC (8,447 ms,
    first run: 24 short-chart history calls): `shortCharts` 12, errors 0.
    Tick 21:04:03 UTC (3,447 ms, normal path): `shortCharts` 12, errors 0.
    `/api/charts` v6 (306,297 bytes): 12 symbols, `m5` 24 buckets with the
    box on the last 12 (`m5BoxFrom = newest - 11 * 300`), `m1` 120 candles
    with 3 boxes (19:00 cut at the window start, 20:00, 21:00 forming),
    errors []; `kv.json` 540K.
  - APK v3.1 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
    `~/storage/downloads/BTMMAdrWidget.apk`; both sha256 match;
    `termux-open` exit 0; the user must tap Update. Not seen: the M5 / M1
    cards on the phone screen. Research UI only. Not financial advice.
- 2026-12-23 21:30 UTC: **Dashboard pairs follow the Pair Chart widgets**.
  Design `docs/superpowers/specs/2026-12-23-widget-pairs-design.md` (approved).
  - `alerts/worker.mjs`: new `POST /api/widget-pairs` (body `{ pairs: [...] }`):
    auth `x-btmm-local: 1` (set by the phone server for loopback only) or
    `x-ui-key`; 400 for bad body, unknown pair (`Not on E8: ...`) or more
    than 12 pairs; sets `st.widgetPairs`; if the monitored list changes:
    `st.selected = next` (selected pairs keep their place first, new pairs
    follow in widget order) and `runCheck` runs at once (drop removed state,
    bootstrap new pairs); no change: no `runCheck`, state write only; empty
    list: `st.widgetPairs = []`, selected stays. Reply
    `{ ok, applied, widgetPairs, selected, maxSelected }`. `/api/catalog` adds
    `widgetPairs`.
  - `alerts/phone_server.mjs`: sets `x-btmm-local: 1` only when the socket
    remote address is 127.0.0.1 / ::1 / ::ffff:127.0.0.1 (incoming value
    removed); `stateSummary` adds `widgetPairs` (count).
  - Tests: `test-e2e` (403 without header/key, 400 bad body / unknown pair /
    13 pairs, same list applied false, add DOW with UI key -> selected
    [GBPUSD, DOW], catalog widgetPairs, remove GBPUSD drops its state, empty
    list keeps selected, back to GBPUSD), `phone-server-test` (loopback POST
    without key, state saved, empty list, tick `widgetPairs: 2`; M1 box
    assert made clock-robust) pass; `chart-test` 280, `pair-alerts-test` pass.
  - Live (21:24 UTC): backups `scripts/worker.mjs.bak-widgetpairs`,
    `scripts/phone_server.mjs.bak-widgetpairs`; both uploaded (sha256
    067f6905...62762 and 04531d09...33486 match); `sv restart btmmhack-server`
    pid 15207; ticks 21:24:49 UTC (3,461 ms) and 21:26:03 UTC (3,629 ms) ok,
    `widgetPairs` 0, selected 12, alerts 3, errors 0. Live checks: POST from
    the tailnet without key -> 403; loopback POST `{"pairs":[]}` -> 200
    `applied` false, selected 12 kept, `kv.json` `widgetPairs: []`;
    `/api/catalog` groups Forex 28, Indices 6, Commodities 4, Crypto 33,
    `widgetPairs: []`.
  - App v3.2 (versionCode 23, 112,675 B, sha256 `f14be10a...0cd6`): picker
    lists the full E8 catalog grouped (saved catalog prefs
    `catalog_payload`, fallback last saved then 12-pair watchlist), blocks a
    13th different pair with `12 pairs max (E8 call limit). Remove a Pair
    Chart widget first.`, `ChartWidgetProvider.widgetPairs` / `syncPairs`
    (POST in background when prefs `pairs_sig` differs, save sig + refresh),
    called on pick, `onDeleted`, `onUpdate`, `MainActivity.onCreate`.
  - APK v3.2 copied to both phone paths (hashes match), `termux-open` exit 0;
    the user must tap Update and open the app so the widget pairs sync. Not
    seen: the picker with the full E8 list and the synced pairs on the phone.
    Research UI only. Not financial advice.
- 2026-12-23 21:45 UTC: **M5 card removed — the M1 card (1-minute candles,
  half-hour boxes) is the only short card**. Design
  `docs/superpowers/specs/2026-12-23-m1-only-short-card-design.md` (approved;
  widgets set to M5 now show the M1 card).
  - `alerts/pair_chart.mjs`: `CHARTS_WIRE_VERSION = 7`,
    `SHORT_CHART_VERSION = 2`. `/api/charts` v7 drops the M5 fields (top
    level `m5, m5Win, m5Box`; per symbol `m5, m5From, m5BoxFrom, m5BoxH,
    m5BoxL`); keeps `m1: 60, m1Win: 7200, m1Box: 1800, ext: 5` and per
    symbol `m1, m1From, m1Boxes, shortUpdatedAt`. `st.shortcharts` v2: per
    symbol `{ e8, name, prec, pip, m1, updatedAt }`. `refreshShortCharts`
    merges only `mergeM1`; backfill = one `e8_trade_history` call
    (resolution `"1"`, from = now - 2.5 h); trim 150 candles; a v1 record
    is ignored (one backfill per pair on the first run); removed constants
    `M5_WIN_BUCKETS`, `M5_BOX_SEC`, `M5_KEEP_BUCKETS`. The internal
    5-minute day chart `st.charts` (M15 card, alerts) is unchanged.
    `alerts/worker.mjs`: comments only.
  - Tests: `chart-test` 280 (shortcharts v2: first run 1 call per pair, no
    call on the normal path, gap backfill, trim, weekend keep, v1 ignored;
    wire v7: no m5 keys, M1 window + boxes; old v1 state ignored),
    `test-e2e` (v7, shortcharts v2, no resolution-5 short fetch),
    `phone-server-test` (v7 asserts, no M5 keys, tick `shortCharts`),
    `pair-alerts-test`, `box-test`, `tracker-test`, `asia-report-test`,
    `news-test` 130 pass.
  - Live (21:42 UTC): the v3.2 app had already synced the home screen
    widgets: `widgetPairs` [GBPUSD, GBPJPY, DOW, NSDQ, SP, BTCUSD] (6),
    `selected` [GBPJPY, GBPUSD, DOW, NSDQ, SP, BTCUSD] (GBPJPY kept its place
    first), alerts 3. Backups `scripts/pair_chart.mjs.bak-m1only`,
    `scripts/worker.mjs.bak-m1only`; both uploads hash match (07673db1...aae3,
    e7c7c9fd...35bc); `sv restart btmmhack-server` pid 20015. Tick 21:42:20 UTC
    (3,553 ms, first run: 6 backfill calls resolution 1) and 21:44:01 UTC
    (1,773 ms, normal path, no extra E8 call) ok: selected 6, `shortCharts`
    6, `widgetPairs` 6, errors 0. `/api/charts` v7: 152,396 bytes (was
    306,297), 6 symbols, each `m1` 120 candles (from 19:43 UTC) + 2 boxes, no
    m5 keys; `st.shortcharts` v2 (`m1` 150 candles, keys e8, name, prec, pip,
    m1, updatedAt); `kv.json` 322K (was 540K).
  - App v3.3 (versionCode 24, 108,579 B, sha256 `f62e44e9...4654`):
    `ChartData` V=7, `TF_M5` removed, chip cycle H1 -> M15 -> H8 -> M1 -> H1,
    a saved time frame 3 (old M5) reads as M1, `ChartDraw` M5 branches
    removed (M1 renderer only), `ChartWidgetProvider.tfOf` maps 3 -> M1,
    help text / `strings.xml` / picker subtitle: four time frames,
    `USER_AGENT btmm-adr-widget/3.3`, `build.sh` 24 / 3.3.
  - APK v3.3 copied to both phone paths (hashes match), `termux-open` exit 0;
    the user must tap Update. Not seen on the phone screen: an old M5 widget
    now showing the M1 card. Research UI only. Not financial advice.
- 2026-12-23 22:00 UTC: **Widget glow at the screen frame rate (60-120 Hz)**.
  Design `docs/superpowers/specs/2026-12-23-glow-vsync-design.md` (approved).
  Android only (`Glow.java`, `AdrStatusService.java`, `MainActivity.java`).
  Limit: a widget changes only through `updateAppWidget`; the launcher draws
  the frames on its own thread, so the app offers frames at the screen rate
  and the launcher shows what it can apply.
  - Frame timer in `Glow.start(context)` (own `glow` thread,
    `scheduleAtFixedRate`): period = 1000 / display refresh rate ms (16.67 ms
    at 60 Hz, 8.33 ms at 120 Hz; refresh rate clamped 30-120 Hz, default 60,
    re-read every 2 s and the timer restarted when it changed). Stops while
    the screen is off. `AdrStatusService` calls `Glow.start(this)` in
    `onCreate` and `Glow.stop()` in `onDestroy` (the old 125 ms / 8 fps timer
    is removed).
  - Continuous phase: comet position from `elapsedRealtimeNanos()`
    (`u = (t % lap) / lap`, blue 8750 ms clockwise, orange 11250 ms
    counterclockwise); frame steps removed.
  - Cheap frames: static layer (halo band + thin edge) drawn once per bitmap
    size and cached; comets from pre-drawn 64 px soft sprites (3: blue,
    orange, white) with ADD xfermode, no `BlurMaskFilter` per dot; two
    frame bitmaps per size used alternately; `SizeState` cache (static layer,
    `PathMeasure`, `len`, `hr`, buffers).
  - Light update per frame: a small `new RemoteViews(pkg, layoutId)` with
    only `setImageViewBitmap(R.id.w_glow, bmp)` (same layout id, so the
    launcher re-applies only the glow ImageView). The full widget
    RemoteViews goes out every 1 s, on `attach`, and when the screen turns
    on (keeps the launcher's stored copy complete).
  - `Glow.statusText()`: "target N Hz · sent M fps" (measured frames sent
    per second) or "off"; `MainActivity` shows it under Live updates
    ("Glow outline: ...") and the help text notes the frame rate and battery
    use.
  - App v3.4 (versionCode 25, 112,675 B, sha256 `3ba8592b...7e4a`),
    apksigner v2+v3 verified, badging versionCode 25 / versionName 3.4,
    `Api.USER_AGENT btmm-adr-widget/3.4`, `build.sh` 25 / 3.4.
  - APK v3.4 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
    `~/storage/downloads/BTMMAdrWidget.apk` (hashes match), `termux-open`
    exit 0; the user must tap Update. Not seen: the glow motion and the
    launcher's drawn frame rate on the phone screen, the "Glow outline" line
    in the app. Server unchanged (last tick 21:58:02 UTC ok, selected 6,
    errors 0). Research UI only. Not financial advice.
- 2026-12-23 22:05 UTC: **Glow outline removed completely**. Design
  `docs/superpowers/specs/2026-12-23-remove-glow-design.md` (the user first
  wanted three small bouncing dotted lines in the bottom-right corner, then
  answered "just remove it all together"). Android only: `Glow.java`
  deleted; the `w_glow` ImageView layer removed from the six widget layouts
  (`widget_adr`, `widget_dash`, `widget_chart`, `widget_chart_mini`,
  `widget_news`, `widget_news_mini`; the FrameLayout roots stay);
  `Glow.attach` removed from the four widget providers; `Glow.start` /
  `Glow.stop` removed from `AdrStatusService` (no glow timer thread); the
  "Glow outline" line and the glow sentence removed from `MainActivity`.
  `grep` for `Glow` / `w_glow` in `src`, `res`, `AndroidManifest.xml`: no
  matches. App v3.5 (versionCode 26, 104,483 B, sha256 `095edbfc...6c49`),
  apksigner v2+v3 verified, badging versionCode 26 / versionName 3.5,
  `Api.USER_AGENT btmm-adr-widget/3.5`, `build.sh` 26 / 3.5. APK v3.5 copied
  to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hashes match), `termux-open`
  exit 0; the user must tap Update. Not seen: the widgets without the glow
  on the phone screen. Server and web page unchanged. Research UI only. Not
  financial advice.
- 2026-12-23 23:26 UTC: **Trade Plan widget + automatic E8 trade log**.
  Design `docs/superpowers/specs/2026-12-23-trade-plan-widget-design.md`
  (approved). `alerts/trade_plan.mjs` (new): the PROP FUNDING $500,000 block
  of `TradePlan.xlsx` (17 steps, +0.5 % per step, 1 MONTH at step 8, 2 MONTH
  at step 17, TP 50 / 375 / 250 pips, presets `[50,375,250]`, `[50,100,500]`,
  `[50,100,1500]`, `[500,1000,1500]`). Ladder scaled to the account balance
  at link/reset: target n = base x 1.005^n, profit = target - previous
  target, lots = profit / (10 x TP pips); step = first target above the real
  balance (above the last target = complete). `syncTradePlan` (read only on
  the E8 side: `e8_accounts_list`, `e8_account_info`, `e8_positions_list`,
  `e8_orders_list` FILLED + SETTLED, pageSize 100, max 3 pages; no orders, no
  AI model) runs on the ticker every 10 minutes (`SYNC_EVERY_SEC=600`) and
  on demand (manual gap 20 s); first sync auto-links the first ACTIVE account
  (a `SIM-*` demo first). Closed log = FILLED/SETTLED orders with a realized
  P&L, from the link/reset time (`since`), newest first, max 200. State in
  its own KV key `tradePlan` (the 10-minute sync never rewrites `state`).
  `worker.mjs`: `e8Call` exported; routes `GET /trade-plan` (page),
  `GET /api/trade-plan`, `POST /api/trade-plan/sync`, `POST
  /api/trade-plan/settings` (`{accountId}` or `{tps}`; an account switch
  syncs at once), `POST /api/trade-plan/reset` (409 before the first
  snapshot); POST auth `x-btmm-local: 1` or `x-ui-key`; main page link
  "Trade plan ->". `phone_server.mjs`: `maybeTradePlan` in the ticker loop
  after the Asia grade (inside `withStateLock`), log line "trade plan sync ok
  (N E8 calls, step x/17, C closed, O open)", `stateSummary(st, tp)` adds
  `tradePlan`. Live E8 shapes (2026-12-23 23:24 UTC, phone, values masked):
  `e8_accounts_list` `{accounts:[{accountId, accountNumber, status, balance
  (string), equity, ...}], total, activeCount, defaultAccountId}`;
  `e8_account_info` flat `{accountId, accountNumber, status, balance (number),
  equity, marginUsed, freeMargin, unrealizedPnl, realizedPnl,
  positionsCount}`; `e8_positions_list` `{accountId, accountNumber,
  positions:[], totalUnrealizedPnl, totalMarginUsed}`;
  `e8_orders_list` `{orders:[{id, accountId, symbol, market, side, orderType,
  amount (string), executedPrice, slippage, realizedPnl (string), status,
  createdAt, matchedAt}], pagination:{page, pageSize, total, totalPages}}`;
  SETTLED returns an empty list (total 0), all orders are FILLED, closed
  trades are FILLED orders with a non-zero `realizedPnl`. Normalisers adapted
  (`accountNumber` as the account name, `matchedAt` as the closing time).
  Tests: new `alerts/trade-plan-test.mjs` (sheet ladder steps 1, 2, 3, 8, 17,
  scaling to 200k, TP presets, `stepOf`, stats, normalisers with the live
  shapes, closed-log dedupe/since filter, sync happy path / cadence / error
  keeps the snapshot / account switch / complete plan, routes with fake KV
  and fake E8, auth 403, 400, 409, 405, 404, page smoke) all pass;
  `phone-server-test.mjs` adds the trade plan hook (no key -> failed sync
  recorded, inside 10 min -> skipped) and the `stateSummary.tradePlan`
  block; `chart-test` 280, `test-e2e`, `pair-alerts-test`, `box-test`,
  `tracker-test`, `asia-report-test`, `news-test` 130/130 pass. Phone
  (23:26 UTC): backups `scripts/worker.mjs.bak-tradeplan` +
  `scripts/phone_server.mjs.bak-tradeplan`; uploads hash match (trade_plan
  2e7017bd...0a87, worker cf76b281...6815, phone_server be07eb4a...bf0d);
  `sv restart` pid 13174. Live: `/trade-plan` 200 (17,849 B), main page
  link, first ticker sync 18:26:57 ET "trade plan sync ok (5 E8 calls, step
  1/17, 0 closed, 0 open)" -> linked the ACTIVE demo account
  SIM-MXVC10Y1F1FC (7 accounts: 1 ACTIVE, 5 BREACHED, 1 PASSED); tick
  18:28:02 ET 2,415 ms with the `tradePlan` summary in the tick log; loopback
  POST sync 200 (4 E8 calls, 1,057 ms), base 199,124.78, step 1/17, next
  target 200,120.40, need 995.62, lots 1.991248 / 0.2655 / 0.39825; second
  sync right after -> skipped "too soon"; `GET /api/trade-plan/sync` 405.
  App v3.6 (versionCode 27, 121,025 B, sha256 `6b829cf8...6531`): new
  `TradePlan.java`, `TradePlanWidgetProvider.java`, `widget_trade_plan.xml`
  (dark 4x3 card), `trade_plan_widget_info.xml` (270 x 200 dp, minResize
  180 x 140 dp), fifth receiver, strings, `Api.fetchTradePlan` (kind 5) +
  `postTradePlan`, `USER_AGENT btmm-adr-widget/3.6`, `AdrStatusService`
  fetches `/api/trade-plan` + `TradePlanWidgetProvider.renderAll`,
  `MainActivity` help + status + Refresh now, `build.sh` 27 / 3.6;
  apksigner v2+v3 verified, badging 27 / 3.6. APK copied to both phone paths
  (hashes match), `termux-open` sent; the user must tap Update and add the
  Trade Plan widget. Not seen: the widget on the phone screen, the widget
  taps (account chip, lots row, SYNC NOW, RESET LOG, HISTORY), a closed
  trade in the log (the demo account had no open or closed trades at sync
  time; the log starts at link time, older E8 orders are not imported), and
  the position fields while a trade is open. Research UI only. Not financial
  advice.
- 2026-12-23 23:41 UTC: **Trade Plan title follows the account balance; bigger
  buttons**. The Trade Plan title no longer shows the sheet's "$500K":
  `tradePlanView` sets `plan.sub` to the trading balance the ladder starts
  from, whole dollars with the currency symbol (`subFor(base, currency)`,
  e.g. "$199,125"); no account linked -> empty. The widget title shows
  "PROP FUNDING \u00b7 $199,125" (fallback "PROP FUNDING"), the page pill
  "PROP FUNDING $199,125", the page header text no longer says $500K. The
  Trade Plan account chip (the green button that shows the sync state and
  cycles accounts) is 20 % bigger: text 7.0 -> 8.4 sp, padding 5 dp / 3 dp.
  The Pair Chart time frame button (`w_tf`, blue H1 / M15 / H8 / M1) is about
  8 % bigger: text 7.2 -> 7.8 sp, padding 5.4 dp / 2.2 dp. Tests:
  `trade-plan-test` (subFor, title $503,000 after sync, empty before link,
  $100,000 after the account switch), `phone-server-test` pass. Phone:
  backup `scripts/trade_plan.mjs.bak-title`, upload hash match
  a17545a3...35f6, `sv restart` pid 23791; `GET /api/trade-plan` plan.title
  "PROP FUNDING", plan.sub "$199,125", step 1, balance 199,124.78;
  `/trade-plan` 200 (17,915 B). App v3.7 (versionCode 28, 121,025 B, sha256
  `00580088...9450`): `TradePlan.TITLE` fallback, widget XML default title,
  `strings.xml` description, `MainActivity` help, `USER_AGENT
  btmm-adr-widget/3.7`, `build.sh` 28 / 3.7; apksigner v2+v3 verified,
  badging 28 / 3.7. APK copied to both phone paths (hashes match),
  `termux-open` sent; the user must tap Update. Not seen: the new title and
  the bigger buttons on the phone screen. Research UI only. Not financial
  advice.
- 2026-12-24 00:00 UTC: **Trade Plan widget is now an exact mirror of the sheet
  block** (design: `docs/superpowers/specs/2026-12-23-trade-plan-mirror-design.md`,
  approved by the user; numbers scaled to the account balance, 4x6 default
  with all 17 rows). `trade_plan.mjs`: `PLAN.title` "PROP FUNDING TRADE
  PLAN"; `ladderFor` uses the sheet precision from the raw values (target 4
  decimals, profit 6, lots 10; new `round10`; e.g. base 500,000 row 1
  502500 / 2500 / 5 / 0.6666666667 / 1, row 8 520353.522 / 2588.823492 /
  5.1776469847 / 0.6903529313 / 1.0355293969, row 17 544243.2535 /
  2707.677878 / 5.4153557564 / 0.7220474342 / 1.0830711513) and adds `mark`
  ("1MONTH" step 8, "2MONTH" step 17); `TP_PRESET_LABELS` + `tpLabelsFor`
  set `plan.tpLabels` from the active TP preset (50/375/250 -> Forex /
  Index / N/A, 50/100/500 -> 15M-TP / 4H-TP / D1-TP, the other two presets
  no labels, custom values keep the default labels); `stepOf` tolerance
  1e-4; `tradePlanCompactView` keeps `ladder` and `plan` (newest 6 closed);
  page pill "PROP FUNDING TRADE PLAN \u00b7 $199,125", lots line shows the
  labels only when the preset has them. Tests: `trade-plan-test` (sheet
  literals, marks, labels, compact), `phone-server-test`, `chart-test`
  280, `test-e2e`, `news-test` 130, `box-test` pass. Phone: backup
  `scripts/trade_plan.mjs.bak-mirror`, upload hash match fccd877b...9a69,
  `sv restart` pid 9001; live `/api/trade-plan`: title "PROP FUNDING TRADE
  PLAN", sub "$199,125", tpLabels [Forex, Index, N/A], 17 rows, step 1,
  row 1 200120.4038 / 995.623899 / 1.991247799 / 0.2654997065 /
  0.3982495598, marks 1MONTH / 2MONTH; `/trade-plan` 200; log "trade plan
  sync ok (4 E8 calls, step 1/17, 0 closed, 0 open)". App v3.8 (versionCode
  29, 121,107 B, sha256 `bbd7151b...f9a6`): widget XML rewritten (title,
  DEPOSIT, CHANGE, blue TP row, rows box, SYNC NOW / RESET LOG / HISTORY),
  new `widget_trade_plan_row.xml`, `TradePlan.java` ladder model + sheet
  number text, provider rows window (rows fitting = 17 at 4x6; smaller =
  rows around the current step; current row blue, done dim, month gold),
  info XML 4x6 (270x420 dp, min 200x160), strings, MainActivity help,
  `USER_AGENT btmm-adr-widget/3.8`, `build.sh` 29 / 3.8; JVM check
  `android/btmm-adr-widget/test/TradePlanJvmTest.java` passes; apksigner
  v2+v3 verified, badging 29 / 3.8. APK copied to both phone paths (hashes
  match), `termux-open` sent; the user must tap Update. Not seen: the mirror
  widget on the phone screen, the row window and taps, a trade in the log.
  Research UI only. Not financial advice.
- 2026-12-24 00:26 UTC: **M1-only change reverted** (user: the candles are
  too big): `alerts/pair_chart.mjs` is the v6 backup again (`CHARTS_WIRE_VERSION`
  6, `SHORT_CHART_VERSION` 1, M5 card + M1 card from `st.shortcharts` v1,
  backfill resolution 5 + 1 once per pair); `chart-test` 282,
  `test-e2e`, `phone-server-test`, `pair-alerts-test` pass again. Phone:
  backup `.bak-m1rev`, upload check ok, hash match
  (`a33042b6...f21b`), `sv restart` 00:25 UTC (pid 19247); live
  `/api/charts` v6: 6 pairs with M5 and M1 data, errors []. App **v3.9**
  (versionCode 30, 121,107 B, sha256 `03836f9a...a738`): the v3.3 app
  edits are reversed (`ChartData` V=6, `TF_M5` + `TF_M1`, five frames;
  `ChartDraw` M5 24 slots + 5 ext slots, 60 MIN box; provider accepts
  `chart_tf` M5; help, strings, chart config). Trade Plan polish:
  `TradePlan.java` clean text for JSON null (month blank, no "sync error:
  null" line); `widget_trade_plan_row.xml` has a 1 dp `r_line` separator
  under each row; provider sets it to `#2B3A4E` (`#4E86D6` on the blue
  current row). JVM `TradePlanJvmTest` passes with null fields in the
  payload; apksigner v2+v3 verified, badging 30 / 3.9. APK copied to both
  phone paths (hashes match), `termux-open` sent; the user must tap Update.
  Not seen on the phone: the widgets' new look, the M5 card, the chip
  cycle, taps. Research UI only. Not financial advice.
- 2026-12-24 00:55 UTC: **M15 Asia range card and M1 1-minute card rebuilt**
  (app **v3.10**, versionCode 31, 125,203 B, sha256 `ad77ef4d...a09b`; no
  server change, `/api/charts` stays v6). M15 card (`renderM15` /
  `renderMiniM15`): fixed 96-slot UTC-day axis (00:00-24:00 UTC, one slot
  per 15-minute bucket) so the candles stay thin at any hour; the gold Asia
  box is the whole 00:00-07:00 UTC window (28 slots) from the start of the
  day, top/bottom = Asia high/low so far, gold H/L on the right; ASIA tag on
  a white plate; dotted grid every 3 h; ET labels: 19:00 (00:00 UTC), 3 h
  labels (22:00 skipped when tight), 19:00 (UTC day end). M1 card: new
  `renderM1` (M5 keeps `renderShort`): 120 one-minute slots + 5 extension
  slots, gold 30-minute boxes HH:00-HH:30 UTC (a forming box ends at the
  newest candle), gold fill + dashed border, 30 MIN tag on a white plate
  drawn after the candles, dashed H/L extension lines 5 slots right,
  right-axis H/L of the newest box, dotted hour grid, ET labels window
  start / hours / window end, live price line. `ChartWidgetProvider` time
  frame prefs now store labels ("M15" ... "M1"); an old int 3 or 4 reads as
  M1, so a 1-minute widget saved before v3.9 shows the M1 card again (v3.9
  showed the M5 card on it). Checked with the JVM render harness (live v6
  data 00:50 UTC and a synthetic 60-candle day; 270x290 and 330x360 dp,
  40x24 dp minis); tests pass: `chart-test` 282, `test-e2e`,
  `phone-server-test`, `pair-alerts-test`, `trade-plan-test`, `box-test`,
  `tracker-test`, `asia-report-test`, `news-test` 130. apksigner v2+v3
  verified, badging 31 / 3.10. APK copied to both phone paths (hashes match;
  v3.9 kept as `.bak-v39`), `termux-open` sent; the user must tap Update.
  Not seen on the phone: the rebuilt cards on the widgets, the pref
  migration, taps. Research UI only. Not financial advice.
- 2026-12-24 01:15 UTC: **News Releases widget: Eastern Standard Time
  made explicit + Eastern Time day fix** (app **v3.11**, versionCode 32,
  125,203 B, sha256 `53f12326...9396`; server `alerts/news_calendar.mjs`
  sha256 `fb394e2b...2ec4`). The widget already converted release times to
  Eastern Time (`America/New_York`; the installed app was confirmed v3.10
  with a temporary User-Agent log on the phone server, removed after). Live
  check 20:13 ET with the desktop JVM on the phone's device zone
  `America/Chicago`: 06:00 UTC -> 01:00 EST, 23:30 UTC -> 18:30 EST.
  Changes: `NewsData.zoneLabel` returns "EST" (winter) or "EDT" (summer);
  `whenLabelZ` = time + zone; widget rows "Thu 01:00 EST", NEXT line "NEXT
  Thu 01:00 EST · 4h 46m · JPY", footer "Updated 19:58 EST", mini card
  "01:00 EST" (day-name times with zone only on wide minis); rules and help
  text say Eastern Time (EST in winter, EDT in summer). Bug fixed:
  `NewsData.dayStart` took the ET day from the UTC date, so from 19:00 to
  24:00 ET it returned the next ET day: day names vanished ("01:00" for the
  Thursday 01:00 release at 20:00 ET Wednesday) and the TODAY window ran a
  day too long (`windowEnd` now `dayEnd(sec) = dayStart(dayStart(sec) +
  DAY + 3600)`). The /news page TODAY window had the same 23:00-24:00 ET
  slip (`dayStart(now + 90000)` -> `dayStart(dayStart(now) + 86400 +
  3600)`). Checked: JVM day-boundary probe (winter, summer, DST days) and
  live payload probe with device TZ Chicago; tests pass: `news-test` 130,
  `test-e2e`, `phone-server-test`, `chart-test` 282. Phone: backup
  `news_calendar.mjs.bak-today`, upload check ok, sha match, `sv restart`
  (pid 19928), `/news` 200, `/api/news` ok 19 events; apksigner v2+v3
  verified, badging 32 / 3.11. APK copied to both phone paths (hashes match;
  v3.10 kept as `.bak-v310`), `termux-open` sent; the user must tap Update.
  Not seen on the phone: the news widget after Update. Research UI only.
  Not financial advice.
- 2026-12-24 01:20 UTC: **M15 card rebuilt as a 2-hour 15-minute chart with
  the Asia range box where it falls in the window** (user: it should not be a
  daily chart) (app **v3.12**, versionCode 33, 125,203 B, sha256
  `96976c7c...9f15`; no server change). `ChartData.M15_SLOTS = 8` (8 x 15 min
  = 2 h), new `Pair.m15From` = newest 15-minute bucket - 7 x 15 min,
  `spanLabel` M15 = "2 hours". `ChartDraw.renderM15` / `renderMiniM15`
  rewritten: 8 fifteen-minute slots + 5 extension slots (13 columns); gold
  Asia box = the part of 00:00-07:00 UTC inside the 2-hour window (a forming
  box ends at the newest candle; a box that reaches 07:00 UTC ends there);
  dashed H/L extension lines 5 slots right of the box, gold H / L on the
  right axis, ASIA tag on a white plate, dotted grid at each whole hour, ET
  labels window start / whole hours / window end, live price line. After
  about 03:45 ET the Asia window has left the 2-hour chart and the card
  shows the 15-minute candles only. Footer "Asia 19:00-02:00 ET · H · L ·
  pips" unchanged; help text, strings, rules text and the no-candles message
  updated. Render harness PNGs checked: live 01:25 UTC GBPUSD, DOW, XAUUSD
  (6 candles 19:00-20:30 ET, box from 19:00 to the newest candle, H 1.27564
  / L 1.27483), synthetic 07:15 UTC (box 00:30-02:00 ET, box ends at 02:00
  ET, dashed lines to 03:15 ET, 07:15 candle outside the box), synthetic
  14:45 UTC (candles only, no box), mini. Tests pass: `chart-test` 282,
  `test-e2e`, `phone-server-test`, `news-test` 130. apksigner v2+v3
  verified, badging 33 / 3.12. APK copied to both phone paths (hashes match;
  v3.11 kept as `.bak-v311`), `termux-open` sent; the user must tap Update.
  Not seen on the phone: the M15 card after Update. Research UI only. Not
  financial advice.
- 2026-12-24 01:36 UTC: **M15 window preview mockups (no app change)**: the user asked
  for pictures of a fuller 15-minute chart before any change. Real GBPUSD
  15-minute candles (E8 history) drawn as one rolling 15-minute chart ending
  at the newest candle (01:30 UTC) with gold Asia boxes for yesterday
  (closed; H/L inside the box) and today (forming; H/L on the right):
  `shots/preview_pair_m15_24h_96c_mock.png` (24 h = 96 candles),
  `shots/preview_pair_m15_30h_120c_mock.png` (30 h = 120 candles),
  `shots/preview_pair_m15_36h_144c_mock.png` (36 h = 144 candles),
  `shots/preview_pair_m15_48h_192c_mock.png` (48 h = 192 candles) and the
  compare sheet `shots/preview_pair_m15_mock_compare.png`. The user likes
  them as a backup; no option is picked yet, so the M15 card stays v3.12
  (2 hours, 8 candles). Not financial advice.
- 2026-12-24 01:52 UTC: **Pair Chart live price change on all cards: no dashed blue price
  line, blue dot kept, live spread under the price, LIVE chip glows** (user:
  the blue line hides the analysis; keep the dot; add the spread; the LIVE
  chip should glow or breathe) (app **v3.13**, versionCode 34, 125,358 B,
  sha256 `4d83f261...ddcf`; phone server `pair_chart.mjs` sha256
  `f0a02059...6bc9` + `worker.mjs` sha256 `c4bc12dc...2e42`, service
  restarted, pid 14608; wire stays v6, new optional fields only).
  `ChartDraw`: new `drawLive()` helper replaces the 5 identical "live last
  price" blocks (H1, H8, M15, M5, M1): blue dot on the right edge of the
  plot, bold blue price on a white plate, second small gray line
  "spread 0.6" (ask - bid in pips) when the quote is present and the live
  price is fresh; the dashed line across the plot is gone. Mini cards
  (H1, H8, M15, M5/M1) draw the dot only (no link line). `ChartData.Pair`
  new `hasSpread` / `spread` from the new `bid` / `ask` fields of
  /api/charts, `spreadLabel()`, `compact()` keeps bid/ask.
  `ChartWidgetProvider`: `setStateChip()` — when charts are live the state
  chip is the breathing LIVE light (new drawables `chip_live_bright` /
  `chip_live_dim` alternate on each rebuild through `pulse`, white text);
  other states keep the flat state color; spread added to the widget
  signature. Server: `pair_chart.mjs` `refreshTicks()` calls the public E8
  terminal ticks endpoint `GET https://trade.e8markets.com/api/ticks?symbols=...`
  (no key; reply bid / ask / mid), stored as `st.ticks = { ts, q }` by the
  tick (new section 6b3 in worker.mjs, same KV write, a failure never fails
  the run); `ticksView()` serves `bid` / `ask` per symbol and `ticksAt` on
  /api/charts while fresh (`TICKS_FRESH_SEC = 420`). Render harness PNGs
  checked: GBPUSD M15, H1, M1 with bid/ask — no dashed line, dot at the
  right edge, "1.27634" with "spread 0.6" under it. Tests pass: `chart-test`
  291 (+9 ticks tests), `test-e2e`, `phone-server-test`, `news-test` 130,
  `tracker-test`, `box-test`, `pair-alerts-test`, `asia-report-test`,
  `test`. Live check after restart: /api/charts ticksAt fresh, bid/ask for
  GBPJPY, GBPUSD, DOW, NSDQ, SP, XAUUSD (GBPUSD 1.27686 / 1.27699).
  apksigner v2+v3 verified, badging 34 / 3.13. APK copied to both phone
  paths (hashes match; v3.12 kept as `.bak-v312`), `termux-open` sent; the
  user must tap Update. Not seen on the phone: the new label, the spread
  line and the glowing LIVE chip after Update. Research UI only. Not
  financial advice.

- 2026-12-24 02:06 UTC: **M15 and M5 Pair Chart cards removed** (user: delete
  the 15 minute widget and the 5 minute widget) (app **v3.14**, versionCode
  35, 117,166 B, sha256 `2ede07d9...05ca`; phone server `pair_chart.mjs`
  sha256 `514ff260...7e2f` + `worker.mjs` sha256 `da63d304...35d0`, service
  restarted, pid 21639; wire v7). Server `pair_chart.mjs`:
  `CHARTS_WIRE_VERSION` 7, `SHORT_CHART_VERSION` 2 (M1 only); `buildM15`,
  the `M15_*` constants, `M5_WIN_BUCKETS`, `M5_BOX_SEC`, `M5_KEEP_BUCKETS`
  removed. `buildChartsStatus` serves only the three cards (H1, H8, M1)
  plus `bid` / `ask` / `ticksAt`: no `m15`, `m5*`, `day`, `closed`,
  `asiaH`, `asiaL`, `sessUpdatedAt` keys and no `asia` base object;
  `st.charts` (M5 day chart) stays for the box sweep alerts, the Pair Chart
  alerts and the Asia report. `shortView` / `refreshShortCharts` v2:
  1-minute fetch only (one E8 call per pair on the first run and after a
  gap of 7 min), no 5-minute fetch, `st.shortcharts` keys `e8, m1, name,
  pip, prec, updatedAt`; v1 state is ignored. `worker.mjs`: comments only.
  Tests: `chart-test` 285 (status v7, M15 tests removed, M5 wire keys gone,
  old v1 shortcharts ignored, ticks), `test-e2e`, `phone-server-test`,
  `news-test` 130, `tracker-test`, `box-test`, `pair-alerts-test`,
  `asia-report-test`, `test` pass. App **v3.14**: `ChartData` V=7,
  `TF_M15` / `TF_M5` removed, chip cycle H1 -> H8 -> M1 (ints H1 = 1,
  H8 = 2, M1 = 4 unchanged), a saved M15 (label or int 0) reads as H1, a
  saved M5 (label or int 3) reads as M1; M15 / M5 fields, parsers and
  compact keys removed; `ChartDraw`: `renderM15`, `renderMiniM15`,
  `renderShort` and `bucket15` removed (1819 -> 1172 lines),
  `renderMiniShort` -> `renderMiniM1` (M1 only); provider `tfOf` / `setTf`,
  signature, help text, `strings.xml`, `Api` 3.14, `build.sh` 35 / 3.14.
  Render harness: GBPUSD H1, H8, M1 and the M1 mini card from a v7 payload
  (footers "Last week 13-18 Dec ET ...", "Last month Nov 2026 ET ...",
  "First 30 min ..."; spread line shown). Live (02:05 UTC tick after
  restart): /api/charts v7, 122,616 bytes, 6 symbols (GBPJPY, GBPUSD, DOW,
  NSDQ, SP, XAUUSD), each h1 199, h8 123, m1 120 + 3 boxes, bid / ask fresh
  (GBPUSD 1.2777 / 1.27776), errors []; kv.json 262,329 B; `st.shortcharts`
  v2, 6 symbols. apksigner v2+v3 verified, badging 35 / 3.14. APK copied to
  both phone paths (hashes match; v3.13 kept as `.bak-v313`), `termux-open`
  sent; the user must tap Update. Not seen on the phone: the 3-frame chip
  cycle, the old M15 / M5 widgets now showing H1 / M1 after Update.
  Research UI only. Not financial advice.

## High/Low Break widget v1: 5m chart + previous period high/low lines (2026-12-24 ~02:48 UTC)

User request: recreate the "High/Low Break Alerts" indicator from the user's
other platform as a new widget (first of two; the second comes later). User
picked: blue chip cycles the high/low time frame 15m -> 1h -> 4h; chart only
for now (no alerts in this build). Mockup accepted as concept:
`shots/preview_hl_break_widget_mock.png`. Design:
`docs/superpowers/specs/2026-12-24-hl-break-widget-design.md`.

- **Server** (`scripts/pair_chart.mjs`, `scripts/worker.mjs`; wire v7 -> v8):
  new rolling 5-minute buffer `st.hl5charts` v1 (per pair e8, name, prec,
  pip, m5, updatedAt; newest 144 five-minute buckets = 12 h). New section 6b2b
  in the tick calls `refreshHl5Charts()` with the selected pairs and the
  1-minute bars already fetched: normal path merges those bars into 5-minute
  buckets (no extra E8 call); a full history fetch (resolution "5", from =
  now - 12 h to now) runs only on the first run of a pair and after a gap
  longer than 7 min (closed market: an empty fetch keeps the saved rows).
  `hl5View()` builds the wire window on read: `hlFrom` = start of the previous
  4-hour period (UTC 00/04/08/12/16/20), `hl5` = 5-minute rows from hlFrom to
  now (max 96 rows; the 1h and 15m windows are subsets), plus
  `hl5UpdatedAt` per symbol; st.hl5charts builtAt and errors are on the wire.
  Charts only: no alerts. Tests updated for v8: chart-test 285 -> 307
  (hl5View window, run1 fetch args, 1m bars merged into 5m buckets, gap
  > 7 min vs exactly 7 min, closed market, trim to 144 buckets, errors +
  fatal, wire v8 keys, size < 6 KB), test-e2e (v8, hlFrom / hl5, st.hl5charts
  v1, one 12-hour 5m fetch for DOW, none on runs 2-8), phone-server-test (v8,
  hl5 fixture window, empty DAX chart). news-test 130, tracker-test, box-test,
  pair-alerts-test, asia-report-test, test pass.
- **App** v3.15 (versionCode 36; `V = 8` in ChartData and HlData): new widget
  "High/Low Break" beside Pair Chart (same layouts `widget_chart.xml` /
  `widget_chart_mini.xml`, new `res/xml/hl_widget_info.xml`, manifest receiver
  `.HlWidgetProvider`, strings `hl_widget_label` / `hl_widget_desc`).
  `HlData`: parse `/api/charts` v8 (pair e8/name/prec/pip/bid/ask, hlFrom,
  hl5 rows, hl5UpdatedAt; compact() + fromPayload() with state / LIVE glow /
  stale logic), time frames TF_15M (0), TF_H1 (1, default), TF_H4 (2), labels
  "15m" / "H1" / "4h", `nextTf` cycle, `levels()` (previous period high/low
  from the 5m rows, window = previous + current period: 6 / 24 / 96 five-minute
  slots, + 5 extension slots, newest candle slot), `footer()` ("Prev 1h H ...
  · L ... · ... pips"), `changePips()` for the mini card, `spreadLabel()`.
  ChartData.compact() keeps hlFrom / hl5 / hl5UpdatedAt (same saved payload);
  ChartData V = 8. `HlChartDraw`: full card (5-minute candles, two solid black
  lines from slot 0 to newest candle slot + 5 with small bold "H" / "L"
  labels at the line ends, dotted period grid at current period start and end,
  ET labels window start / current period start / window end, live price dot +
  bold blue price plate + spread line via shared ChartDraw.drawLive; shared
  drawCandle / yOf / clamp); mini card (close line + the two black lines +
  live dot). `HlWidgetProvider`: prefs `hl_pair_<id>`, `hl_tf_<id>` ("15m" /
  "H1" / "4h"), ACTION_TF cycles 15m -> H1 -> 4h, ACTION_REFRESH, signature
  skip (includes prevFrom so the window rolls with the clock), breathing LIVE
  chip, SYNC chip, tap opens /tracker. `ChartWidgetProvider.widgetPairs()` now
  returns the pairs of Pair Chart + High/Low Break widgets (monitored pairs on
  the phone server follow both; same 12-pair limit); `ChartConfigActivity`
  reads the provider from the widget info and saves / redraws the right
  provider; `AdrStatusService` renders the HL widgets every tick; MainActivity
  help text + status line; Api UA 3.15 + `currentHl()`; build.sh 36 / 3.15.
  The old app 3.14 (V = 7) shows STALE on /api/charts v8 until the user
  installs 3.15.
- **Checks**: server files uploaded to `~/btmmhack-server/scripts/` (syntax
  check, sha256 match, `.bak-v314` kept), `sv restart btmmhack-server` (pid
  14570). Live tick 02:45:26 UTC ok: /api/charts v8, 143,124 bytes, 6 pairs
  (GBPJPY, GBPUSD, DOW, NSDQ, SP, XAUUSD), hlFrom 1798056000 (20:00 UTC,
  previous 4h start), hl5 82 / 82 / 72 / 74 / 72 / 70 rows, 5-minute aligned,
  bid / ask fresh, errors []; `st.hl5charts` v1, errors [], 144 / 144 / 134 /
  136 / 134 / 132 buckets (11.92 h span), kv.json 302,605 B. Desktop harness
  (HLDraw on the live v8 payload, NSDQ, now 1798080341, live 27846.90):
  footers "Prev 15m H 27851.57 · L 27810.17 · 41.4 pips", "Prev 1h
  H 27883.07 · L 27778.67 · 104.4 pips", "Prev 4h H 27969.17 ·
  L 27763.87 · 205.3 pips", mini 80x56; PNGs
  `shots/preview_hl_break_widget_15m.png`, `_h1.png`, `_4h.png`. apksigner
  v2 + v3 verified, badging 36 / 3.15, 129,526 B, sha256
  `99bd72c920d275b5e0318cba3443dac7d68e6f42749227323fe63b7227e25812`. APK
  copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.14 kept as
  `.bak-v314`) and `~/storage/downloads/BTMMAdrWidget.apk` (v3.14 kept as
  `.bak-v314`) in two separate calls; both hashes match; `termux-open` sent.
  The user must tap Update.
  Not seen on the phone: the "High/Low Break" card after Update (add it from
  the widget list, pick a pair, tap the blue chip 15m -> H1 -> 4h, resize to
  the mini card). In the 15m render the live price plate can cover the "H"
  label when the live price is near the level (the plate is drawn on top).
  Research UI only. Not financial advice.

## High/Low Break widget: 90-minute vertical lines (2026-12-24 ~02:55 UTC)

Second indicator from the user's other platform: "90-Min Vertical Lines
(24h, Anchor 7:00 NY)" on the user's NAS100 5m chart, inputs screenshot:
Anchor Hour (NY time) 9, Anchor Minute 0, Step (minutes) 90, Line Color
black, Line Width 1, Line Style Solid. Added to the High/Low Break chart
only (`HlChartDraw.java`); no server change, wire stays v8, monitor pairs
and alerts unchanged.

- `HlChartDraw.vlines(fromSec, toSec)`: times of the lines in the window,
  ascending. The grid starts at 09:00 New York time every day and steps 90
  minutes around the clock: 24 h = 16 steps, so the lines repeat at the same
  New York times each day (09:00, 10:30, 12:00, 13:30, 15:00, 16:30, 18:00,
  19:30, 21:00, 22:30, 00:00, 01:30, 03:00, 04:30, 06:00, 07:30 NY). New York
  Time follows DST (09:00 EST = 14:00 UTC, 09:00 EDT = 13:00 UTC).
  Constants: VSTEP_SEC = 5400, VANCHOR_HOUR_NY = 9, VANCHOR_MIN_NY = 0,
  VLINES_PER_DAY = 16. The input screenshot shows 9; the indicator title on
  the user's platform says "Anchor 7:00 NY" — the anchor is one constant if
  the user wants 7:00 instead.
- Full card: solid black lines, width 1 (`C_LINE`, `max(1.5 px, 1 dp)`), from
  plotT to plotB at the exact time position `plotL + (t - prevFrom) / 300 *
  slot`, drawn after the dotted period grid and behind the candles. Only lines
  inside the candle window (previous + current period) are drawn; none in the
  5 extension slots. A line can fall on a period boundary (e.g. H1 at 21:00
  ET) or on the window start (4h at 15:00 ET, at the left edge).
- Mini card: the same lines (width `max(1 px, 0.7 dp)`) behind the close line
  and the two black high/low lines.
- Version: app v3.16, versionCode 37 (`Api` UA 3.16, `build.sh` 37 / 3.16).
- Checks: `vlines()` on the desktop JVM: 4h window 15:00-23:00 ET -> 6 lines
  (15:00, 16:30, 18:00, 19:30, 21:00, 22:30 ET); 15m window 21:30-22:00 ET ->
  0 lines; H1 window 20:00-22:00 ET -> 1 line (21:00); summer window 08:00-
  16:00 ET -> 09:00 EDT = 13:00 UTC, 10:30 = 14:30 UTC ...; 48 h -> 32 lines
  (16 per day). Harness PNGs from the live v8 payload (NSDQ, now 1798080341,
  live 27846.90): `shots/preview_hl_break_widget_4h.png` (black lines at
  16:30, 18:00, 19:30, 21:00, 22:30 inside the 15:00-23:00 ET window, behind
  the candles; 15:00 on the left edge), `_h1.png` (line at 21:00), `_15m.png`
  (no line in 21:30-22:00), mini 4h (lines behind the close line). APK:
  129,526 B, sha256
  `3aca4c50a65a9c980b78edb2348c355b7d2f3bdcb1e8e4005467d87f303e9724`,
  apksigner v2 + v3 verified, badging 37 / 3.16. Copied to both phone paths
  (v3.15 kept as `.bak-v315`), hashes match, `termux-open` sent; the user must
  tap Update. Not seen on the phone: the lines on the widget card after
  Update.
  Research UI only. Not financial advice.


## Chart type panel on the chart cards + dense Candles (app v3.17, 2026-12-24 03:55 UTC)

User request: chart-type panel at the bottom of the High/Low Break and Pair
Chart cards (blue type button, tap = next type; `◀ 25 ▶` size stepper), chart
types Candles, Renko (wicks), Range Bars, Point & Figure built from the
candles the cards already have; about 100-200 bricks / bars / boxes; and the
High/Low Break **Candles** chart also shows about 100-200 five-minute candles
(user: "Yes, Candles too"). Design: `docs/superpowers/specs/2026-12-24-chart-type-panel-design.md`;
mockups `shots/preview_hl_break_panel_mock.png`, `shots/preview_chart_types_dense.png`;
final preview `shots/preview_chart_types_v317.png` (live payload).

### Server (`alerts/pair_chart.mjs`, wire stays v8)

- `hl5View()` now sends the last 12 h of 5-minute rows for every monitored
  pair: `[b - (144 - 1) * 300, now]` where `b = floor(now / 300) * 300`, so
  at most 144 rows ending at the current 5-minute bucket. `hlFrom` (previous
  4h period start) is unchanged; the app uses it for the H/L lines only.
- Old app versions (3.15 / 3.16) keep working: they still filter rows
  `t < hlFrom` for the old period window.
- Live after the restart (`pair_chart.mjs` sha256
  `be1f34de3ebcc285b2503ea659f6c74cdeb43c5398c88f7b7241a676b0f6eb85`, old
  `dc41dbda...194a5` kept as `pair_chart.mjs.bak-v317`, service restarted,
  listening on `0.0.0.0:8787`): `/api/charts` `hl5` rows GBPJPY 144, GBPUSD
  144, DOW 134, NSDQ 136, SP 134, XAUUSD 132, span 11.92 h (143 x 300 s) for
  all six; `hlFrom` 1798056000.
- Tests (updated locally): `node alerts/chart-test.mjs` 307 passed,
  `alerts/test-e2e.mjs` ok (hl5 <= 144 rows, inside the 12 h window),
  `alerts/phone-server-test.mjs` ok (`hFrom = max(HL5N - 143 * 300,
  HL4PREV - 600)`).

### App (v3.17, versionCode 38)

- `ChartTypes.java` (pure Java): types 0 Candles, 1 Renko, 2 Range, 3 P&F;
  labels `Candles`, `Renko`, `Range`, `P&F` (button shows `Candles ▾` ...);
  prefs `ctype_<id>` / `csize_<id>`; pips ladder 1, 2, 3, 5, 8, 10, 15, 20,
  25, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1500,
  2000, 3000, 5000, 7500, 10000; `TARGET_OBJ` 150, `MIN_OBJ` 100, `MAX_OBJ`
  200, `COUNT_LIMIT` 600, `PNF_REVERSAL` 3. Auto size (`csize` not set) tries
  every ladder value and picks the object count nearest 150 with a bonus for
  the 100-200 band; a saved size wins; Candles has no size.
- `AltChartDraw.java`: `renko` (bricks from closes, wick = candle high / low
  past the body, capped at one brick), `range` (path high / low / close in the
  candle direction, close at low + R / high - R, last bar forming), `pnf`
  (3-box reversal from closes, box k = floor(close / B)), `count`,
  `pnfFrom(cols, targetBoxes, maxCols)` = newest columns holding about 150
  boxes (max 64 columns), `drawObjs` / `drawCols`.
- Dense display: Renko and Range draw the newest up to 200 objects (slot min
  1.0 dp x sc); P&F draws the columns from `pnfFrom`. No time axis: no grid,
  no 90-minute lines, no ET labels, no time-based boxes.
- `HlChartDraw.render(..., type, sizePips)` + `renderAlt`: HL alt charts draw
  the black previous H/L lines across the whole plot (to `plotR - labW -
  2.4u`) with the H / L labels; live dot, price plate and spread line as
  before.
- `HlChartDraw` dense **Candles**: window = 144 five-minute buckets ending at
  the newest candle bucket (`from = bucket(last) - 143 * 300`; newest candle
  at slot 143; columns 149 = 143 + 5 offset + axis); dotted grid and ET
  labels at the 3-hour lines; 90-minute lines across the window; H/L lines
  start at `max(prevFrom, winFrom)` and end 5 bars right of the newest
  candle; mini card same 12 h window; `slotOf(t, winFrom, slots)`.
- `HlData`: `WIN_SLOTS` 144, `winFrom(p)`, keeps all `hl5` rows (no
  `cd.t < p.hlFrom` filter), `changePips` over the 12 h window, RULES text;
  `HlWidgetProvider.changeOf` over the 12 h window.
- `ChartDraw.render(..., type, sizePips)` + `renderAlt`: Pair H1 / H8 draw
  the gold last-week / last-month band (fill + dashed border + gold H/L
  values on the right axis) across the whole width; M1 has no boxes; live
  price as today.
- Providers (both `HlWidgetProvider` and `ChartWidgetProvider`): `ACTION_TYPE`
  (`btmmhl://type/<id>`, `btmmchart://type/<id>`) cycles the type;
  `ACTION_SIZE` (`btmmhl://size/<id>/<-1|1>`) steps the ladder from
  `pipsFor(type, saved, candles, pip)`; type + pips in the signature;
  `w_type`, `w_minus`, `w_size`, `w_plus`, `w_unit` set in `buildViews`
  (stepper INVISIBLE on Candles); panel strip 22 dp x sc taken from the chart
  height; prefs removed in `onDeleted`; `applyScale` sizes / paddings.
- `res/layout/widget_chart.xml`: `w_panel` strip after `w_footer` (blue
  `w_type`, spacer, `w_minus`, `w_size`, `w_plus`, `w_unit` "pips"); new
  drawables `panel_bg.xml` (`#EEF2F6`, radius 6 dp, border `#D9E2EC`) and
  `step_bg.xml` (white, radius 4 dp, border `#CED8E4`).
- `build.sh` 38 / 3.17; `Api` UA 3.17; `MainActivity` help text;
  `ChartData.RULES` text.

### Checks

- Desktop JVM `PanelTest` on the live v8.17 payload: 28 / 28 passed. Auto
  sizes NSDQ High/Low Break (136 rows in the 12 h window): Renko 8 pips ->
  140 bricks, Range 25 -> 159 bars, P&F 8 -> 144 boxes. GBPUSD Pair H1 (200
  rows): Renko 5 -> 196, Range 20 -> 156, P&F 8 -> 117; H8: Renko 15 -> 125,
  Range 40 -> 161, P&F 15 -> 128; M1: Renko 1 -> 60, Range 2 -> 88, P&F 1 ->
  58 (1 pip is the ladder minimum). Older rows than `hlFrom` kept and levels
  unchanged; `slotOf` newest = 143, before / after window = -1.
- Renders from the live payload (NSDQ 27855.47, GBPUSD 1.27732, now
  1798084352): `shots/preview_hl_break_candles_12h.png`,
  `preview_hl_break_renko.png`, `_range.png`, `_pnf.png`,
  `preview_pair_renko_h1.png`, `_range_h1.png`, `_pnf_h1.png`, sheet
  `shots/preview_chart_types_v317.png`.
- APK: 141,955 B, sha256
  `05c3860edaa06009d4e033a2fe33fe0b742be5be3d784e878aa23f9f9e3e9d8e`,
  apksigner v2 + v3 verified, badging 38 / 3.17. Copied to both phone paths
  (v3.16 kept as `.bak-v316`), hashes match, `termux-open` sent; the user must
  tap Update. Not seen on the phone: the panel, type tap cycle, stepper, the
  dense 12 h Candles chart and the alt charts after Update.
  Research UI only. Not financial advice.

## M15 Asia range card back: 48 h rolling 15-minute chart (app v3.18, 2026-12-24 04:50 UTC)

User request: bring the M15 "Asia range" card back of the Pair Chart widget as
one 15-minute chart with a good view (today's forming Asia box + the previous
day's full Asia box); after-effect mockups first. User picked option C: 48
hours = 192 candles (`shots/preview_pair_m15_v317_compare.png`); design
`docs/superpowers/specs/2026-12-24-m15-asia-card-design.md`. Final previews
(real app-render bitmaps from the live `/api/charts`):
`shots/preview_pair_m15_48h.png`, `shots/preview_pair_m15_48h_gbpjpy.png`,
`shots/preview_pair_m15_48h_renko.png`.

Server (`~/btmmhack-server/scripts/pair_chart.mjs` sha256
`5a5c75e3d7e31507542fb90e8eee0c1bb25f87266024365ca5f7fcc88ec7b46b`, old
`be1f34de...b0f6eb85` kept as `.bak-v317-m15`; `worker.mjs` sha256
`a84cab0af0e4dd1a83482fa00d7120b76b1ca22804d703a84b4e6e1666200bc4`, old
`7cb3929d...6341cf` kept as `.bak-m15`; service restarted, listening on
`0.0.0.0:8787`; wire stays v8, new fields optional): `M15_CHART_VERSION=1`,
`M15_SEC=900`, `M15_WIN_SEC=172800` (192 buckets), `M15_KEEP_SEC=208800` (232
buckets), `M15_BACKFILL_AFTER_SEC=420`; `mergeM15`, `emptyM15Charts`,
`refreshM15Charts` (first run per pair / gap > 7 min: one E8
`e8_trade_history` `resolution:"15"`, from = now - 58 h, to = now; normal
path merges the run's 1-minute bars into 15-minute buckets; closed market
keeps the saved rows; failed pair keeps old rows + error; fatal rethrown;
rolling trim to 232 buckets), `m15View` (window anchored at the newest saved
bucket: `m15From = newest - 191 * 900`, at most 192 rows). `buildChartsStatus`:
top-level `m15: 900`; per symbol `m15`, `m15From`, `m15UpdatedAt`;
`st.m15charts` in the symbol union, `builtAt`, `errors`. `worker.mjs` step
`6b2c` calls `refreshM15Charts` after the High/Low Break refresh (same
`chartSyms` / `recentByE8`, no extra KV write, never fails the run). Old app
3.17 ignores the new fields. Live `/api/charts` (04:47 UTC): v8, `m15` 900,
errors [], 7 symbols with m15 rows 185-192 (GBPJPY 192, GBPUSD 192, DOW 186,
NSDQ 191, SP 188, XAUUSD 185, AUDUSD 192), `m15From` 1797915600 on all, last
bucket 1798087500 (04:45 UTC, forming); h1 / h8 / m1 / hl5 unchanged.
Tests: `chart-test.mjs` 332 passed, 0 failed (mergeM15, m15View,
refreshM15Charts runs 1 / normal / gap / closed market / trim / errors, wire
v8 m15, size < 11 KB), `test-e2e.mjs` all passed (resolution 15 fixture split:
58 h M15 fetch vs levels fetch; st.m15charts saved; charts API v8 M15 rows +
window + m15From), `phone-server-test.mjs` all passed (192-row M15 window,
DAX empty).

App v3.18 (versionCode 39, 146,051 B, sha256 `09a79f6b...e712`): `ChartData`
`TF_M15 = 3`, `M15_SEC 900`, `M15_SLOTS 192`, `ASIA_END_SEC 7 h`, labels
`M15` / `48 hours` / `Asia 19:00-02:00 ET`, `Pair.m15` / `m15From` /
`m15UpdatedAt` (compact keeps them; older payload -> empty list -> message),
`candlesOf`, `nextTf` H1 -> M15 -> H8 -> M1 -> H1, `utcDayStart`, `asiaHL`,
`footer` ("Asia 19:00-02:00 ET . H . L . pips" of today's box = UTC day of
the newest candle), `spanLabel`, `RULES`, summary. `ChartDraw.renderM15`: 192
candle slots + 5 extension slots (197 cols), `winFrom = m15From`, newest
candle at slot 191; gold boxes = UTC day 00:00-07:00 (19:00-02:00 ET):
forming box grows to the newest candle with dashed gold H / L lines to the
right edge + gold H / L on the right axis (prefix dropped when wider than the
axis, rows pushed apart), previous full box with "H ..." / "L ..." white
plates inside top-right / bottom-right, clipped older box without values;
"ASIA" plate above every box top-left; price range = window candles + box
highs / lows + live, +-7 %; dotted 6-hour ET grid, bold ET date at midnight
("Wed 23"), "HH:00" labels dropped within 28 dp of a date label (a 6-hour
line on the left edge keeps its date label); live dot on `plotR` + white
plate (price + "spread X"), plate moves left of today's box / tag when it
would cover the ASIA tag; `renderMiniM15` (close line + gold bands on the
Asia boxes + live dot); `renderAlt` unchanged for M15 (no band, no boxes).
`ChartWidgetProvider`: tf prefs "M15" (old ints 0 / 3 read as M15), cycle,
signature includes the M15 rows, no-data message "No 15-minute candles for
{pair} in the last 48 hours yet", footer via `ChartData.footer`. `MainActivity`
help + subtitle, `Api` UA 3.18, `build.sh` 39 / 3.18.

### Checks

- Desktop JVM harness `M15Draw` (real `ChartData.fromPayload` + `ChartDraw`
  on the live rows): box numbers match the approved mockup: GBPUSD previous
  1.27970 / 1.27550, today 1.27799 / 1.27483, 31.6 pips; GBPJPY previous
  206.797 / 206.208, today 206.673 / 206.169, 50.4 pips; clipped boxes have no
  values. Pixels of the GBPUSD render: live dot centre x 568.5 (plotR 569.25),
  box borders at 233 / 313 (previous), 506 / 555 (forming), clipped box ends
  at 39.6. Zoom renders of the forming box (GBPUSD, GBPJPY) show the moved
  live plate clear of the ASIA tag. `PanelTest` 28 / 28. Old server payload
  (no m15 fields): `hasData` false, footer "Asia 19:00-02:00 ET . no candles
  yet"; H1 / H8 / M1 still empty (M15 rows do not leak).
- Renders: `shots/preview_pair_m15_48h.png`, `preview_pair_m15_48h_gbpjpy.png`,
  sheet `preview_pair_m15_48h_renko.png` (Candles + Renko type).
- APK: apksigner v2 + v3 verified, badging 39 / 3.18. Copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.17 kept as `.bak-v317`) and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
  match; `termux-open` sent. The user must tap Update. Not seen on the phone:
  the M15 card, chip cycle, alt types and mini card after Update.
  Research UI only. Not financial advice.

## Widgets grey after v3.18: diagnostics build v3.19 (2026-12-24 05:09 UTC)

User report: 'no charts are loading' with a screenshot of three grey loading
placeholders on the home screen right after the v3.18 install. Server check:
/api/charts fine (v8, 8 pairs, m15 185-192 rows, errors []); tick ok. Last
app call seen: POST /api/widget-pairs at 04:54:01 UTC (pairs 7 -> 8).

Server (`~/btmmhack-server/scripts/phone_server.mjs` sha256
`ac50a304bd67499a274a3768dc739b1690c8ff3ecd52f0281d818f763c6a6408`, old
`be07eb4a...4dbf0d` kept as `.bak-v318-clientlog`, restarted, listening on
`0.0.0.0:8787`): new `POST /api/client-log` (loopback only, like
`/api/widget-pairs`): writes one `client <text>` line into the server log
(max 1800 chars, newlines -> ` | `); non-loopback gets 403. Selftest logged
`client selftest from phone node`. `phone-server-test.mjs` and
`chart-test.mjs` (332) pass.

App v3.19 (versionCode 40, 150,147 B, sha256 `221cd39d...5708`, `Api` UA
3.19, `build.sh` 40 / 3.19; `Api.fetch` catch also calls `Diag.log`): new
`Diag.java` (`stack(Throwable)` one line: class, message, 4 frames, cause;
`log(context, tag, msg)` POSTs `tag: msg` to `BASE/api/client-log` on a
background thread, each different line once per process, max 60).
`ChartWidgetProvider`: `onUpdate`, `onReceive` (now `onReceiveSafe`) and
`renderAll` catch `Throwable` and report `chart.onUpdate` / `chart.onReceive`
/ `chart.renderAll`; `renderIds` shared block reports `chart.data`; each
widget's catch reports `chart.id<id>` and then paints a plain error card
(`errorViews`: `w_chart` GONE, `w_msg` "Chart error" + exception class and
message, footer "Tap SYNC to refresh", tap = refresh) so a failed widget no
longer stays on the launcher placeholder; after `mgr.updateAppWidget` a
`chart.ok<id>` line (tf, type, pips, size dp, mini flag, state, m15 rows)
and `chart.draw<id>` on the render catch. `HlWidgetProvider`: same for
`hl.onUpdate` / `hl.data` / `hl.id<id>` / `hl.ok<id>` / `hl.draw<id>`.
`AdrWidgetProvider`, `DashWidgetProvider`, `NewsWidgetProvider`,
`TradePlanWidgetProvider`: `*.onUpdate n=<ids>` line. `AdrStatusService.tick`
catches `Throwable` and logs `svc.tick` (ok / stack). `BootReceiver` now also
handles `android.intent.action.MY_PACKAGE_REPLACED` (added to the manifest
intent-filter): after an app update it redraws all six widget providers
itself (`AdrWidgetProvider.renderAll` also on boot as before).

APK: apksigner v2 + v3 verified, badging 40 / 3.19. Copied to
`~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.18 kept as
`.bak-v318.apk`) and `~/storage/downloads/BTMMAdrWidget.apk`; both hashes
match; `termux-open` sent. Waiting for the user to tap Update; the cause of
the grey widgets is not known yet (read `grep 'client ' ~/btmmhack-server/server.log`
after the update). Not seen on the phone. Not financial advice.


## Rollback to v3.16 after the grey widgets (2026-12-24 05:44 UTC)

User request: "The widgets don't load anymore. Can we revert back to the previous settings or before we added the wrinkles? I believe we should go back to that stage and maybe do a separate application for that chart feature." Read as: go back to the build before the Renko / Range / P&F chart-type panel (v3.17) and before the M15 Asia range card (v3.18); the chart-type feature can live in a separate app later.

### What v3.19 showed on the phone (read 05:31 UTC)

v3.19 was installed at 05:28:35 UTC (the installer ran ~3 min after termux-open).
`grep 'client ' ~/btmmhack-server/server.log`: `boot: android.intent.action.MY_PACKAGE_REPLACED`,
`dash.onUpdate: n=1`, `chart.onUpdate: n=19`, then `chart.ok<id>` for all 19 Pair
Chart widgets (tf H1 / M15 / H8 / M1, sizes 252x233 -> 334x189 and 461x399 dp,
`mini=false`, `LIVE`, m15 185-192 rows), `hl.onUpdate: n=2` + `hl.ok272/273`,
`news.onUpdate: n=1`, `svc.tick: ok`; later `hl.onUpdate: n=1` + `hl.ok275`
(new High/Low Break widget, 270x290 -> 343x488), `tp.onUpdate: n=1` (new Trade
Plan widget at 00:33 ET). Zero `chart.id*`, `chart.data*`, `chart.draw*` or
`hl.id*` error lines. So the app drew every widget and `updateAppWidget`
returned without error; the grey loading placeholder stays in the launcher
(One UI 9 / Android 17, build `S911U1UES8GZK4`, 17 Nov 2026). Cause not found;
no app-side exception. The same text is logged as JSON notes in
`btmm_desk/desk_state.json`.

### Rollback APK (v3.16 code, versionCode 41)

Android will not install a lower versionCode over v3.19, and a reinstall of the
old APK would drop every widget instance and pref. So the rollback APK is the
phone backup of v3.16 (`~/btmmhack-adr-widget/BTMMAdrWidget.apk.bak-v316`,
versionCode 37, 129,526 B, sha256
`3aca4c50a65a9c980b78edb2348c355b7d2f3bdcb1e8e4005467d87f303e9724`) with only
the `versionCode` value in the binary `AndroidManifest.xml` changed from 37 to
41 (in place; `versionName` stays 3.16). `classes.dex` sha256 unchanged
(`84d79d9f0017cb98ac977761b8b0f5a56d7f947905664931614e2e5cf30c1a05`), resource
dump unchanged, signer certificate SHA-256
`ae1e8cd40835c2d848191c4e6ae358d65f7eae2938461e6dfdb066ba46226367` (same as
v3.16 / v3.18), zipalign 4, apksigner v2 + v3 verified, 129,550 B, sha256
`c8ff7ae308f5ce9e946f0b34d66d13f15e7db664605331351cffccfdfcae4ebb`. Local copy
`android/btmm-adr-widget/dist/BTMMAdrWidget-v3.16-code41.apk`. It installs as
an update over v3.19 and keeps the home-screen widgets and their prefs.

v3.16 has: Pair Chart (H1 / H8 / M1), High/Low Break (12 h 5 m chart + 90-minute
vertical lines), ADR, Dash, News, Trade Plan widgets. It has no bottom button
panel (Candles / Renko / Range / P&F + stepper), no M15 Asia range card and no
`Diag` client-log code.

### Upload

Copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
`~/storage/downloads/BTMMAdrWidget.apk` (previous v3.19 kept as `.bak-v319` in
both, in two separate calls); both hashes `c8ff7ae3...4ebb`; `termux-open` sent
at 05:42 UTC. The user must tap Update. Not yet seen on the phone: whether the
widgets load after the rollback (the launcher placeholder may need a phone
restart or a widget remove / add).

### Notes

- App source stays at v3.19 (`ChartTypes.java`, `AltChartDraw.java`, M15 code in
  `ChartData` / `ChartDraw` / `ChartWidgetProvider`) as the base for the
  separate chart-type app (Renko / Range / P&F) the user suggested. A future
  widget build from this source must set `build.sh` above versionCode 41.
- Phone server unchanged (`/api/charts` v8; v3.16 reads `hl5` rows `t < hlFrom`
  as before; `/api/client-log` stays, harmless). Not seen on the phone yet.
  Research UI only. Not financial advice.


## Test alert sent: weekly high touch (2026-12-24 05:46 UTC)

User asked for a test of a weekly alert. Ran `POST /api/test-alert` with
`{"tool":"all"}` on the phone loopback `127.0.0.1:8787` (header `x-ui-key` read
from `~/btmmhack-server/env`, not printed): `ok: true`, ids
`test-TEST-H1-HIGH-A-1798091182` and `test-TEST-H1-HIGH-B-1798091182`.
Texts: "Pair Chart · TEST H1 | leg A: touched last week high 1.3000. Price
1.3005." and "leg B: back at last week high 1.3000 after a 31-pip sweep.
Potential second leg. Price 1.3002.". Alert client service
`btmmhack-alertclient` was running (v1.3), alerts ON (`alertsOff: false`), and
its log shows `ALERT test-TEST-H1-HIGH-A-...` at 05:46:35 UTC and
`ALERT test-TEST-H1-HIGH-B-...` at 05:46:38 UTC (the `ALERT` line is written
only after the Termux notification command succeeds). `/api/status`: 8 alerts,
the two test alerts on top. Not seen on the phone: the notification shade.
Research UI only. Not financial advice.


## Pattern Agent widget: first mockups only (2026-12-24 05:58 UTC)

User request (~05:50 UTC): the pattern recognition engine runs in a separate
widget itself; like the other chart widgets (the pictures on the user's
YouTube channel); "a live agent at the click of a button so quickly analyze
the charts and give out a future or a rating on the probability of a
particular setup demonstrating for predicting candles"; "always give me the
mock up of how it will look like before we build anything".

Mockups only (nothing built, no app or server change): generator
`btmm_desk/tools/mock_pattern_agent.py` (PIL; live `/api/charts` v8 payload,
GBP/USD H1 last 72 candles; GBP/JPY H1 for the SHORT example). Sheets:
`shots/preview_pattern_agent_options.png` (3 layouts, before and after the
tap), `shots/preview_pattern_agent_states.png` (Option A: scanning, LONG
result, SHORT result, 2x2 mini cards); single cards
`shots/preview_pattern_agent_card_ready.png`, `_card_long.png`,
`_card_short.png`, `_card_split.png`.

Concept shown: a separate "Pattern Agent" widget in the same family as the
other chart cards (white card, logo + pair, blue TF chip, new purple
`✦ AGENT` chip, LIVE, pink SYNC, candles, 5 forecast slots on the right).
Bottom blue `✦ ANALYZE CHART` button. Tap: scanning state (1-3 s) -> result:
bias chip (`▲ LONG` / `▼ SHORT`), setup name (e.g. `W · second leg`),
probability bar + % (72% / 64%), dashed "ghost" forecast candles for the next
5 H1 candles drawn into the right slots, green target zone (`TP 1.28130`,
`+42.1 pips`), red invalidation line (`SL 1.27420`, `-28.9 pips`), purple
W / M pattern mark on the chart and a one-line note. The 2x2 mini card shows
the rating, setup, mini forecast and an ANALYZE button.

Three layout options:
- **Option A, verdict strip** (recommended): chart stays big; a slim strip
  under it shows bias + setup + probability bar + %; the note line replaces
  the footer after a scan; ANALYZE button in the bottom panel.
- **Option B, agent panel**: dark navy panel at the bottom with a big %,
  bias, setup, forecast / TP / SL lines, note and a RE-SCAN button; the
  chart is smaller.
- **Option C, split card**: chart on the top half; bottom block has a
  probability gauge, bias, setup, forecast / TP / SL lines and the ANALYZE
  button; before the first scan it reads "Tap ANALYZE".

Open, waiting for the user: which option to build; chart and time frame
(H1 Pair Chart candles, TF chip?); the engine (AI model like the daily Asia
report's Gemini, a rule engine on the back-tested setups, or both); whether
the forecast stays 5 ghost candles + TP / SL; wording of the not-financial-
advice line on the card. Mockups only. Research UI only. Not financial advice.


## Pattern Agent widget: Option A picked, 2x2 mini card = same as the 4x4 card (2026-12-24 10:35 UTC)

User reply (~10:25 UTC): "the small card needs to represent the same thing on
the full cards. and I like option A.."

Mockups regenerated (still mockups only, nothing built, no app or server
change). Generator `btmm_desk/tools/mock_pattern_agent.py`:
- `render_mini()` now returns `render_A(info)` scaled to 378x432 (half of the
  758x866 card). The 2x2 mini card is the same Option A card at half size:
  header (logo, pair, H1 chip, AGENT chip, LIVE, SYNC), candles, 5 ghost
  forecast candles, green TP zone, red SL line, W / M mark, verdict strip
  (bias chip, setup, probability bar + %), note line and the ANALYZE /
  ANALYZE AGAIN button. Same states: ready, scan, long, short.
- The old separate mini design (big % + sparkline only) is gone.
- LONG note line now computes the pips from the live price; the old
  hardcoded +42.1 / -28.9 did not match the chart labels after the data
  refresh.
- Sheet captions shrink to fit the cell width (no more overlap).

Live `/api/charts` v8 fetched 10:32 UTC (GBP/USD H1 live 1.27675): LONG
example "W second leg" 72%, TP 1.28130 (+45.5 pips), SL 1.27420 (-25.5 pips);
SHORT example GBP/JPY "M second leg" 64%, TP 206.573 (+16.8), SL 206.857
(-11.6). Files in `shots/`: `preview_pattern_agent_states.png` (Option A:
scanning, LONG, SHORT + 2x2 minis), `preview_pattern_agent_options.png`
(3 layouts, A marked as pick), `preview_pattern_agent_card_ready.png`,
`_card_long.png`, `_card_short.png`, `_card_split.png`,
`preview_pattern_agent_mini_ready.png`, `_mini_long.png`, `_mini_short.png`.

Picked: Option A (verdict strip). Still open before the design doc: which
engine (AI model like the Asia report's Gemini, rule engine on the tested
setups, or both) and if the forecast stays "next 5 candles + TP / SL".
Mockups only. Research UI only. Not financial advice.

## Pattern Agent widget: design doc for approval — AI model, next 5 H1 candles (2026-12-24 11:30 UTC)

User reply (~11:20 UTC): the engine is the trained AI model ("trained AI
model will be the choice"), and forecast option 2 is correct (next 5
candles + TP / SL).

Design doc written (not built; no app or server change):
`docs/superpowers/specs/2026-12-24-pattern-agent-widget-design.md`.
Key points:
- Option A verdict-strip card; the 2x2 mini card is the same card at half
  size (378x432 from 758x866).
- Engine: the pre-trained Gemini model that the Asia report already uses
  (`GEMINI_API_KEY` in the phone env; `GEMINI_MODEL` or default
  `gemini-3.5-flash-lite`), prompted as a BTMM pattern analyst with the
  pair's last 72 H1 candles from `/api/charts` v8 and computed levels
  (week high / low, ADR(14), swings). No custom training.
- Reply: strict JSON with bias LONG / SHORT / NONE, setup name,
  probability, TP, SL, pattern start level and 5 forecast H1 candles. The
  server checks the numbers (TP / SL sides of live price, valid OHLC,
  final forecast close nearer the target), clamps the probability to
  50-95 (below 50 shows as NO SETUP) and writes the note line itself.
- Phone server extra route `POST /api/pattern/analyze` (x-ui-key) in new
  module `alerts/pattern_agent.mjs`; limits: one scan per pair at a time,
  8 s between scans of the same pair, 60 scans an hour; one log line per
  scan. No server save in this build.
- App: new widget "Pattern Agent" in the BTMM 3x ADR app (next build
  after the phone's v3.16, versionCode 42 or more). H1 fixed, one pair
  per widget through the existing pair picker. States: ready, scanning,
  LONG, SHORT, no setup, error. Every card shows "not financial advice"
  right of the ANALYZE button.
- Not in this build: push alerts, scorecard / grading, server history,
  model training, other time frames, Worker changes.
Waiting for the user's OK on the design doc before any build. Research UI
only. Not financial advice.

## Pattern Agent widget: self-taught loop added to the design (2026-12-24 11:40 UTC)

User (~11:35 UTC): "if we can have the pattern I mean the robot be
self-taught will be nice. because the screenshots and past results on a
YouTube channel are very unique setups".

Design doc updated (not built; no app or server change):
`docs/superpowers/specs/2026-12-24-pattern-agent-widget-design.md` now has
a "Self-taught loop" section. The Gemini model itself does not change
between calls (no fine-tuning), so the robot learns around it:
- Pattern library: `btmm_desk/data/pattern_library.json` (new) built once
  from the 219 marked screenshots (`out/yt/labels.json`: 146 rows with
  setup tags; typ1 33, typ2 25, trap 40, style22 10, box_trade 10, ...),
  `yt_patterns_report.md` and the box walk-forward study. One record per
  setup: name, price action, box markup, direction, count, back-test note.
  A compact copy goes into every scan brief. The channel teaches shapes:
  the archive has no dates or exit prices, so the posts are claims, not
  verified results.
- Scan log + grader: every scan saved in KV `pattern_scans` (last 300:
  pair, time, 72 H1 candles, live price, answer, displayed probability).
  The 2-min tick and each scan grade it with the real H1 candles: TP
  first, SL first (a candle that touches both counts as SL), open, none
  after 24 H1 candles, no data. Forecast score: real close after 5 H1
  candles vs the last ghost close (error in pips, direction ok / wrong).
- Next brief gets the record block (overall + per-setup record, last 3
  graded cases, lessons). Model must use it and return NONE when the
  setup has 6+ graded scans and hit rate <= 50 %. Displayed probability
  blended: `shown = round((6 * p_ai + tp_first) / (6 + graded))`, whole
  number 50-95, below 50 = NO SETUP. Label above the bar shows
  `probability · record 6/9` once the setup has 3+ graded scans.
- Weekly self-review ("coach"): Sunday after 10:00 UTC with >= 5 new
  graded scans; one Gemini call returns max 6 short lessons, saved in KV
  `pattern_lessons` (last 10 sets) and put into the next briefs. Text only:
  it cannot change the card, checks or TP / SL.
- Later (not in this build): at 300+ graded scans, try a small trained
  model (logistic regression) on our own features with walk-forward; turn
  on only if it beats the blended record on the last 50 graded scans.
- Mockups regenerated with the record label:
  `shots/preview_pattern_agent_card_long.png` (record 6/9),
  `_card_short.png` (record 11/16), `_card_ready.png`, `_card_scan.png`,
  `preview_pattern_agent_states.png`, `_mini_long.png`, `_mini_short.png`,
  `_mini_ready.png`; generator `btmm_desk/tools/mock_pattern_agent.py`
  (record label in Option A). Label checked: no overlap on the 4x4 card or
  the 2x2 mini.
Waiting for the user's OK on the design before any build. Research UI
only. Not financial advice.

## 2026-12-24 12:20 UTC — Pattern Agent widget v3.20 + self-taught loop built

User: "OK, build the Pattern Agent widget and the self-taught loop as designed."

**Server (phone server v2.1).** New `alerts/pattern_agent.mjs`,
`alerts/pattern_library.mjs` (compact copy of the pattern library, 18
setups) and a new route in `alerts/phone_server.mjs`:
- `POST /api/pattern/analyze {e8}`. Auth: **loopback OR `x-ui-key`** (the
  same `local || keyOk` check as `/api/widget-pairs` and
  `/api/trade-plan/*`): the widget app has no UI key. The design said
  `x-ui-key` only; this is the one deliberate deviation. 400 bad pair,
  403 non-loopback without key, 429 busy / 8 s gap per pair / 60 scans per
  hour, 503 no H1 chart or no key, 502 AI call failed or failed checks.
  Log: `pattern <E8> ok <bias> <ms> ms` or `pattern <E8> FAIL <reason>`
  (the key is never logged).
- `runPatternAgent`: last 72 H1 candles + live price + pattern library +
  record block (overall and per-setup record, last 3 graded cases,
  lessons) -> Gemini (`GEMINI_MODEL` or `gemini-3.5-flash-lite`), retry once
  on a retryable error. Reply checks (`validatePatternAnswer`): bias,
  setup, prob clamp 50-95, side order (`LONG: sl < live < tp`), tp / sl
  inside 3x the 72-bar range, `from` inside the range, 5 forecast candles
  with valid OHLC and at least 1 pip of range, inside a sane range, first
  open near live, last close nearer TP than SL. Bad reply -> 502.
- Blend in percent units: `shown = round((6 * p_ai + 100 * tp) /
  (6 + graded))`; own setup record when it has 3+ graded scans, else the
  overall record; clamp 50-95; raw below 50 or (graded >= 6 and hit-rate
  <= 50 %) -> NO SETUP. Label `probability · record a/b` when the record
  used has 3+ graded scans.
- Only LONG / SHORT scans are saved in KV `pattern_scans` (last 300).
  Grading (2-min tick and each scan): closed H1 bars only; TP / SL touched
  in the same candle = SL; OPEN with bars; NODATA after 2 days without
  chart data; forecast error in pips (real close after 5 H1 vs the last
  ghost close).
- Weekly coach review in the tick (`maybePattern`): Sunday (UTC) at
  >= 10:00 UTC, not yet run that UTC day, 5+ new graded scans -> Gemini
  returns max 6 lessons (100 chars each), saved in KV `pattern_lessons`
  with history (last 10 sets), added to the next briefs. Text only.
- Note format: `<setup> off <from> · TP <tp> (+<pips>) · SL <sl> (−<pips>)
  · HH:MM ET` (one decimal pips); NONE: `no clean setup · HH:MM ET`.
- Tests: new `alerts/pattern-test.mjs` — all pass. Existing `test.mjs`,
  `phone-server-test.mjs`, `chart-test.mjs` pass; `test-e2e.mjs` has 3
  old clock-dependent failures (worker pair edges / month box; not
  touched by this change).

**Android app v3.20 (versionCode 42).** New
`PatternAgentWidgetProvider.java`, `PatternData.java`,
`PatternChartDraw.java`, `res/layout/widget_pattern.xml`,
`res/xml/pattern_widget_info.xml`, drawables `pattern_btn_bg`,
`pattern_btn_busy_bg`, `chip_agent_bg`; manifest receiver; strings
(`Pattern Agent`). Card (Option A): header (logo, pair, blue H1 chip,
purple `✦ AGENT` chip, state chip, pink `↻ SYNC`), one bitmap = last 72
H1 candles + 5 ghost forecast candles (blue for LONG, red for SHORT) +
green TP band + red dashed SL line + price / pips labels + `W` / `M` ring
at the extreme swing candle + blue live price + ET date axis + verdict
strip (bias chip, setup, `probability · record a/b`, 10-segment bar, big
%), one note line, bottom panel with the blue `✦ ANALYZE CHART` /
`✦ ANALYZING…` / `✦ ANALYZE AGAIN` button and `not financial advice`
(shown in every state). The same layout is used at 2x2 (scale 0.6) up to
big sizes; bitmap RGB_565, capped at 320,000 pixels.
- ANALYZE tap -> provider broadcast -> `Api.postPatternAnalyze` (POST
  loopback, no key, read timeout 60 s) -> result saved in widget prefs ->
  every Pattern widget of that pair redraws. Result stays until ANALYZE
  AGAIN. A failed scan keeps the old result and shows the amber strip
  `Agent not ready · <short reason>` (or `Agent busy · try again in N s`).
  SYNC chip = refresh; chart tap = tracker page.
- Pair picker: same `ChartConfigActivity`; the pattern pair joins
  `ChartWidgetProvider.widgetPairs()` (monitored pairs, 12-pair limit).
  `AdrStatusService.tick` redraws Pattern widgets every 30 s.
  `Api.USER_AGENT` = `btmm-adr-widget/3.20`.
- Desktop JVM test `test/PatternJvmTest.java` passes (reply parse,
  guards, JSON round trip, labels, pips, buttons, error text, note line,
  pickCandles). APK: 166,918 bytes, sha256
  `758753a06d2a002dffefd49a9345d4130e95ad8ad24ce6f3c1da7e104a0e0574`,
  apksigner v2+v3 verified, badging 42 / 3.20.

**Deploy and live checks (12:17-12:20 UTC).**
- 3 files uploaded to `~/btmmhack-server/scripts/` (old `phone_server.mjs`
  kept as `phone_server.mjs.bak-v20`); `btmmhack-server` restarted (pid
  24358); `/health` v2.1; next tick ok.
- Live route test from the phone loopback (real `GEMINI_API_KEY`):
  GBPUSD 200 ok NONE `no clean setup · 07:18 ET` 1170 ms; GBPJPY 200 ok
  NONE 3208 ms; XAUUSD 200 ok NONE 837 ms. All three were NONE at this
  hour, so the live LONG / SHORT path (levels, forecast, blend, record)
  was checked with the fake Gemini tests only, not by the live model yet.
  No pattern key in `kv.json` yet (NONE scans are not saved).
- APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), `termux-open`
  sent (installer dialog open on the phone; user taps Update).
- Not seen: the widget on the home screen (display, tapping ANALYZE from
  the phone, a real LONG / SHORT card), grading after closed H1 bars, the
  Sunday coach review. Research UI only. Not financial advice.

## 2026-12-24 12:40 UTC — Widget blank-screen fix: app v3.21 (versionCode 43)

**Cause found.** The dark blank cards (launcher placeholder, no error in
  the app log) came from a plain `<View>` in the widget layouts. RemoteViews
  inflates only classes with the `@RemoteView` annotation (AOSP RemoteViews:
  `INFLATER_FILTER = clazz -> clazz.isAnnotationPresent(RemoteViews.RemoteView.class)`),
  and `android.view.View` has none (AOSP View.java:
  `@UiThread public class View implements ...`). The launcher fails to
  inflate the layout (`Class not allowed to be inflated android.view.View`)
  and shows its placeholder; `AppWidgetManager.updateAppWidget` in the app
  still succeeds, so the log showed `chart.ok...` for every card.
- **Where:**
  - `res/layout/widget_chart.xml` line 198: spacer in the new bottom panel
    `w_panel`, added in v3.17 -> all Pair Chart and High/Low Break cards
    failed from v3.17 to v3.20. This is why the v3.16 rollback worked and
    v3.20 failed again.
  - `res/layout/widget_news_mini.xml` line 140: spacer in the small News
    card (older) -> that card never inflated.
  - `res/layout/widget_trade_plan_row.xml` line 113: the `r_line` divider
    -> the Trade Plan card never inflated (added on the phone at 00:33 ET
    during the outage, so it was never seen working).
- **Fix:** all three `<View>` elements are now `<FrameLayout>` (allowed
  class; same size / weight / color). New guard test
  `alerts/widget-layout-test.mjs` checks every `res/layout/widget_*.xml`
  against the RemoteViews allowed class list: `widget layouts: 12 files,
  0 bad tags`. `grep '<View' res/layout/widget_*.xml` -> none. Compiled
  APK xmltree: no `E: View`; `FrameLayout` at the three places.
- **Build:** `build.sh` defaults VERSION_CODE 43 / VERSION_NAME 3.21;
  `Api.USER_AGENT` = `btmm-adr-widget/3.21`. APK 166,918 B, sha256
  `4d0ab6165e9feb5f58e8a68c3da036a458b482bf4b998527528171252c446afe`,
  apksigner v2+v3 verified, badging 43 / 3.21; `PatternJvmTest` passes.
- **Phone:** v3.20 APK kept as `BTMMAdrWidget-v3.20-code42.bak` in both
  dirs (sha `758753a0...0574`); v3.21 copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hashes match), `termux-open`
  sent. Installed at 12:39 UTC (versionCode 43 on the phone at 12:40 UTC;
  server log shows chart widget 233 redrawing `chart.ok` lines). The cards
  on the home screen are not seen yet; if a card stays blank, remove it
  and add it again.
- Not seen: the cards on the home screen after the update. Not financial
  advice.

## 2026-12-24 13:24 UTC — Pattern Agent bot: own dashboard, multi-time-frame (M15 / H1 / H8), side filter, M15 default; Asia range alerts removed

User request (12:50 UTC): the Pattern Agent bot needs its own dashboard; the
pair list must follow the home screen Pattern Agent widgets; the bot must run
on several time frames; the dashboard must switch time frames off and on and
pick buy-only / sell-only signals; the widget must let the user change the
time frame; the default must be M15 (Asia range TYP1/2/3 setups), not H1;
remove alerts on the M15 Asia range sweep, keep only the last-week (H1) and
last-month (H8) zone alerts.

**Server (alerts/):**
- `pattern_agent.mjs`: time frames `M15, H1, H8` (`PATTERN_TFS`,
  `PATTERN_DEFAULT_TF = "M15"`); `patternChartInfo(st, e8, now, tf)` reads
  `st.m15charts` (v1, `.m15`), `st.h1charts` (v3, `.h1`), `st.h8charts`
  (v4, `.h8`), closed candles only (`t + tfSec <= now`), last 72, min 24;
  brief adds `tf`, `tfSec`, `side`, `horizonBars`, `monthHigh / monthLow`;
  grading per time frame (`PATTERN_TF_GRADE_BARS`: M15 96 bars = 24 h, H1 24,
  H8 24 = 8 days; an OPEN scan older than 2 days becomes NODATA); side filter
  (LONG / SHORT): the other side becomes NONE with note
  `side filter: LONG only · HH:MM ET` and is not saved as a scan;
  `runPatternAgent` takes `opts.tf` (default M15) and `opts.side` (default
  BOTH).
- Bot state KV key `pattern_bot` (v1): `settings { tfs {M15,H1,H8}, side }`
  (defaults all on, BOTH), `pairs` (from the app), `last["E8|TF"]` (full
  result), `bar["E8|TF"]` (last scanned closed bar), `pairsAt`, `lastAutoAt`,
  `updatedAt`. Functions: `setPatternSettings`, `setPatternPairs` (upper
  case, dedupe, bad dropped, max 12; empty list stops the bot and clears
  `last` / `bar`; removed pairs are pruned), `runPatternScan` (agent +
  save), `maybePatternBot` (every 2-min tick: each pair x enabled time
  frame once per closed bar; a failed scan marks the bar so it is not
  retried every tick; shared hourly AI budget 120 calls, auto + manual),
  `patternBotState` (dashboard view, no candle rows), `patternSignalsView`
  (full results for the app poll), `recordByTf`, `recentGraded`,
  `patternBudget`.
- `pattern_page.mjs` (new): `/pattern` dashboard (dark style like
  `/trade-plan`): time frame buttons M15 / H1 / H8, side buttons Buy + sell /
  Buy only (LONG) / Sell only (SHORT), Scan enabled now, pairs + latest
  signal per pair and time frame, record overall + per time frame + per
  setup, recent 15 graded scans, coach lessons.
- `phone_server.mjs`: routes `GET /pattern` (+ `/pattern.html`),
  `GET /api/pattern/bot`, `GET /api/pattern/signals`,
  `POST /api/pattern/pairs`, `POST /api/pattern/settings`,
  `POST /api/pattern/run` (loopback or `x-ui-key`), updated
  `POST /api/pattern/analyze {e8, tf}` (default M15, bad tf 400, limit keys
  `E8|TF`, shared budget, log `pattern E8 TF ok ...`); `maybePattern` also
  runs `maybePatternBot` and logs `pattern bot: N scan(s), M failed`.
- `pair_alerts.mjs`: the M15 Asia range card is charts only: `pairCards()`
  returns H1 (last week) + H8 (last month) only; old saved M15 edges are
  pruned by the next run. `worker.mjs` home page text updated (no M15 alert
  line, new Pattern Agent link); `ChartData.RULES` text updated in the app.

**App (v3.22, versionCode 44):**
- Pattern widget: blue time frame chip (`M15 ▾` default; tap = M15 -> H1 ->
  H8 -> M15, saved per widget `pat_tf_<id>`, broadcast `ACTION_TF`); card
  shows the latest bot signal of its pair + time frame from
  `GET /api/pattern/signals` (polled every 30 s by `AdrStatusService`), or
  the local ANALYZE reply when newer; ANALYZE sends `{e8, tf}` and targets
  widgets of the same pair AND time frame; chart, footer, note, forecast pill
  (`next 5 <tf>`) and empty text (`No <tf> chart...`) use the chip time
  frame; default result parse for old saved data = H1.
- `PatternData`: `tf` field, `fromJson(body, e8, tf)`, `fromSignals(json,
  e8, tf)` (`last["E8|TF"]`), `isTf`, `nextTf`, `chartTf`, `noteLine(...,
  tf)`, error line for `no m15/h8 chart`, `bad time frame`.
- `ChartWidgetProvider.syncPairs`: also sends the Pattern Agent widget pairs
  to `POST /api/pattern/pairs` (prefs `pat_pairs_sig`); the general
  `/api/widget-pairs` list is unchanged (still includes Pattern widgets).
- `Api`: `USER_AGENT btmm-adr-widget/3.22`, `fetchPatternSignals`,
  `savedPatternSignals`, `postPatternPairs`, `postPatternAnalyze(ctx, e8, tf)`;
  `strings.xml` `pattern_widget_desc`, `MainActivity` sub / help / pages
  text, `widget_pattern.xml` default chip `M15`.

**Checks:** `node alerts/pattern-test.mjs` 184 checks pass; `pair-alerts-test`
pass (M15 block now expects no M15 card / edge / alert and pruning of an old
M15 edge); `test` 38, `phone-server-test` 86, `chart-test` pass;
`test-e2e` 142 pass / 1 fail (known clock-dependent H8 forming month box);
`widget-layout-test` passes; `build.sh` -> versionCode 44 / 3.22, 171,014 bytes,
sha256 `c36661a3f4ed175ca973d2e2e2a4543acad6c2e4df04202ad869ab11bd4618a6`,
apksigner v2+v3 verified; `PatternJvmTest` all checks pass.
**Phone:** NOT deployed yet: Tailscale pings the phone (DERP) but TCP ports
8022 (sshd) and 8787 (server) did not answer at 13:05-13:24 UTC, so the
scripts stay in `alerts/` and the APK in `android/btmm-adr-widget/dist/`.
The phone still runs server v2.1 and app v3.21. Push both together (server
first) when the phone answers again. Design:
`docs/superpowers/specs/2026-12-24-pattern-agent-bot-design.md`.
Not financial advice.

## 2026-12-24 15:05 UTC — Pattern Agent bot v3.22 deployed to the phone (server + app)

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

## 2026-12-25 01:20 UTC — Trade Plan: dollar signs, whole dollars, cell lines (page + widget v3.26)

User request (2026-12-25 01:05 UTC): "for the prop fund trading plan there needs
to be dollar signs on the dollar amounts. and then for some odd reason you are
having too much decimals or digits for the cent we don't need to know the exact
cent. and then there's vertical lines that separates the other cells that's
missing".

- **Server page (`/trade-plan`, `alerts/trade_plan.mjs`):** `money()` shows
  whole dollars with the currency sign and thousands commas (`$200,120`,
  `+$996`, no cents); `lots()` shows at most 2 decimals (trailing zeros
  dropped: `1.99`, `0.27`, `0.4`); all tables get vertical cell lines
  (`border-right: 1px solid #22314d`; off on the last cell; lighter
  `#2f5a91` on the blue current row). Fixed a page script syntax error that
  was already in the template (a template-literal escape on the Open P&L line
  turned the class attribute into a broken JS string), so the script did not
  parse and the page stayed on "Loading..." without calling the API. The
  Open P&L line now uses single-quoted strings. `trade-plan-test` adds checks
  that the page script parses and that the page carries the cell lines and
  whole-dollar money code.
- **Widget v3.26 (versionCode 48, 183,947 bytes, sha256
  `471a47b162842efced4a6c72c04a8dc53eb381d9a9f19b0fa09169a33d8036bc`):**
  BALANCE and PROFIT cells show whole dollars with the currency sign and
  commas (`$200,120`, `$996`; new `TradePlan.money` and `curSym`), lots show
  at most 2 decimals (`rowLot` uses `sheetNum(..., 2)`); vertical 1 dp cell
  lines (`r_s1`..`r_s6` in `widget_trade_plan_row.xml`, row colour: `#2B3A4E`,
  `#4E86D6` on the current blue row) and a vertical line between the DEPOSIT
  and CHANGE header cells (`w_tp_hsep`). `strings.xml` and `MainActivity` help
  updated. build.sh 48 / 3.26, `Api.USER_AGENT` 3.26; widget-layout-test 13
  files 0 bad; `TradePlanJvmTest` pass on the live payload (whole-dollar
  money cases, lots 2 dp, rows 1 and 17).
- **Phone:** `trade_plan.mjs` uploaded (backup `trade_plan.mjs.bak-v326`,
  sha256 `bc2867900d219b6f9e4a024938f74ef0b5dbc7d3c21eb004677d6f4143d26e0d`
  matches), `sv restart btmmhack-server` (pid 3445), log 20:16:32 ET
  "listening on http://0.0.0.0:8787"; loopback `GET /trade-plan` 200, 17,978 B
  with the new CSS and `Math.round(v)` money; `/api/trade-plan` ok (title PROP
  FUNDING TRADE PLAN, sub $199,125, 17 rows). APK copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (hash matches), backups
  `BTMMAdrWidget-v3.25-code47.bak` in both dirs, `termux-open` sent 01:16 UTC.
- **Seen:** the `/trade-plan` page rendered in a browser (separate capture
  server: page HTML with the live `/api/trade-plan` JSON inlined, because the
  preview proxy needs a sign-in cookie for API paths): 17 rows, values
  `$200,120` / `$996` / `1.99 · 0.27 · 0.4`, header `$199,125`, vertical cell
  lines between all columns (1 px solid, none after the last column), blue
  current row. Screenshots `shots/preview_trade_plan_page_v326_wide.png` and
  `shots/preview_trade_plan_page_v326.png`. Tests and build: trade-plan-test,
  widget-layout-test, TradePlanJvmTest pass; badging 48 / 3.26, apksigner v2+v3
  ok.
- **Install confirmed (2026-12-25 01:40 UTC):** `termux-open` sent again at
  01:39 UTC (`open_rc=0`); `cmd package list packages --show-versioncode`
  returned `com.btmmhack.adrwidget versionCode:48`. Phone server log 20:39:48
  ET: `client boot: android.intent.action.MY_PACKAGE_REPLACED`, `client
  tp.onUpdate: n=1`, `client pat.onUpdate: n=7`, `client news.onUpdate: n=1`,
  `client svc.tick: ok`, many `client chart.ok*` lines.
- **Not seen:** the v3.26 widget on the phone screen (Termux has no phone
  screenshot; the log shows the widget update ran), the cell lines and `$`
  values in the real widget, the `/trade-plan` page in the phone browser (the
  same HTML is live on the phone server, 200).
- Not financial advice.

## 2026-12-25 02:07 UTC — Bigger widget chip buttons: 3 preview options (no change yet)

User request: the chip buttons in the widgets must be bigger (pictures: the
Pattern Agent bottom row with M15 cut to "M…", the chart bottom panel
"Candles ▾", the chart top chips M15 ▾ / LIVE / ↻ SYNC). New rule from the
user: make a preview picture with 3 options first, pick one, then change the
app.

- **Preview drawing** `shots/preview_widget_chips_options.png` (2,174 x 962,
  227,995 B, sha256
  `d8388f7e9c3340264874a14064e2eaf7c3eff5034c8432c1f52988efeb15f86f`) via new
  `btmm_desk/tools/mock_widget_chips.py` (PIL, Roboto Bold / Regular, system
  font scale 1.5; not a phone screenshot). Same card sizes the phone logs
  show: Pair Chart / High-Low Break 252 x 233 dp (sc 0.80), Pattern Agent
  343 x 360 dp (sc 1.24).
- **Options:**
  - A Medium (~+25 %): taller boxes, one-line chart header stays; TF 8.2sp,
    LIVE/SYNC 7.6sp, Candles 8.6sp, bigger stepper (arrows minW 16 dp);
    Pattern TF 11.5sp in wider cells (weights 0.78 / 0.52 / 0.52, ANALYZE
    2.88) so M15 fits, ANALYZE 12sp, padding y 6.2.
  - B Large (~+45 %): chart header 2 lines (logo + pair + LIVE + SYNC, then
    TF chip + span); TF 11sp, LIVE/SYNC 10sp, Candles 11sp, panel minH 31;
    Pattern TF 12sp, ANALYZE 12.5sp (weights 0.84 / 0.55 / 0.55 / 2.95),
    padding y 7.4; chart a little shorter.
  - C Extra large (~+65 %): 2-line header; TF 12.8sp, LIVE/SYNC 11.5sp,
    Candles 12.8sp, panel minH 36; Pattern TF 12.5sp, ANALYZE 12.5sp (weights
    0.92 / 0.62 / 0.62 / 3.30, pad x 5.4), padding y 8.8; shortest chart.
- **Fit check** inside the tool at font scale 1.55: all A/B/C rows fit (spare
  at least 1.1 dp); NOW reproduces the cut M15 (-2.9 dp) and the tight
  one-line header (0.5 dp spare).

## 2026-12-25 02:43 UTC — Chip buttons Option A + chip text size settings + spread plate preview

User picked Option A, asked for settings on the web page to adjust the text
size of the chips, and asked for a preview of changes to the white spread
plate that hides candles on the chart cards.

- **Widget v3.27 (versionCode 49, 183,947 B, sha256
  `c1e7801d5f34789c324f11394b0c923c1f854bf6545b6d37eed8c63a278ad7e2`)**:
  - Option A chip sizes, chart cards (`ChartWidgetProvider`, `HlWidgetProvider`,
    `widget_chart.xml`): title 11.5sp; TF chip 8.2sp, pad 5.8 / 3.9 dp; date
    7.8sp, padL 2.4; LIVE 7.6sp, pad 4.6 / 2.6, minW 32 dp; SYNC 7.6sp, pad
    5.8 / 3.6; type chip 8.6sp, pad 7.0 / 4.4, panel minH 26 dp; arrows 8.0sp,
    minW 16 dp, pad 3.6 / 3.0; size 9.4sp, minW 22 dp, pad x 2.0; unit 8.0sp.
    Header row 17 -> 22 dp, panel 22 -> 26 dp in both providers; the chart
    area gets a little shorter.
  - Option A, Pattern Agent (`PatternAgentWidgetProvider`, `widget_pattern.xml`,
    `pattern_styles.xml`): TF cells 11.5sp, pad x 1.9 / y 6.2 dp, weights
    0.78 / 0.52 / 0.52; ANALYZE weight 2.88, 12.0sp, pad 5.2 / 6.2. Pattern
    strip (LIVE / SYNC) and the mini card stay unchanged.
  - Live chip text scale: `Api.CHIP_SETTINGS_URL` (`/api/chip-settings`),
    `Api.fetchChipSettings` (fetch kind 7, payload kept as is), `chipPct` /
    `chipMul` (70..140 %, default 100). `AdrStatusService.tick` and the
    MainActivity "Refresh now" worker call it (every 30 s in live mode).
    `applyScale` multiplies TF / LIVE / SYNC / type chip sp by pct / 100 on
    the chart cards, and the Pattern TF cell / ANALYZE sp by patTf / patAn.
  - `build.sh` 49 / 3.27, `Api.USER_AGENT` 3.27, `strings.xml` descriptions
    and MainActivity help text updated. Checks: `widget-layout-test` 13 files,
    0 bad tags; `PatternJvmTest` and `TradePlanJvmTest` pass; aapt2 badging
    49 / 3.27; apksigner v2 + v3 verified.
- **Chip text size settings (web page `/`)**:
  - New `alerts/widget_chips.mjs`: KV key `widgetChips`, chips `tf`, `live`,
    `sync`, `type` (chart cards) and `patTf`, `patAn` (Pattern Agent);
    70 .. 140 %, step 5, 100 % = the Option A sizes; `cleanChipSizes`,
    `applyChipSettings`, `chipsView`.
  - `alerts/worker.mjs`: `GET /api/chip-settings` (always 200 with defaults)
    and `POST /api/chip-settings` (needs `x-ui-key` or loopback
    `x-btmm-local: 1`; 400 on bad input; saves to KV). New "Widget chip text
    sizes" panel on `/` (6 sliders with a live preview, Save, Reset, note).
  - New test `alerts/widget-chips-test.mjs`: 31 checks pass (defaults, clamp
    / round, 403 without key, 400 bad input, save + read back, loopback POST,
    page panel markup, page script parse).
- **Deployed on the phone server**: `widget_chips.mjs` (new) and
  `worker.mjs` uploaded (backup `worker.mjs.bak-v327`; sha256 match:
  widget_chips `ff55be67f7dd4638f07261b1478ff9124071d9640156520bba0464890299fc3a`,
  worker `50fb1f7bad873f18293847a9ba43dd8f20d88de994d05a7cc21681d452e00e09`),
  `sv restart btmmhack-server` 21:40:40 ET listening. Loopback checks: GET
  defaults 200, POST {tf:115, live:90} saved (updatedAt 1798166444), GET after
  = saved, bad number -> 400, reset to 100 -> ok, `GET /` serves the panel.
- **Spread plate preview (pick pending)**: new
  `btmm_desk/tools/mock_spread_options.py` (sha256
  `b3fe75c8a1f76a7474138669f2c7781e5baff5cfb01fa3a3d418649976b74e62`) ->
  `shots/preview_widget_spread_options.png` (1,734 x 1,298, 256,517 B, sha256
  `4e5b2e63ef1336482cbf12b8a248e5ae56f544b642e8f9acdc3f1b2fa7dc6487`; drawing,
  not a phone screenshot). NOW: white 0xF2FFFFFF plate behind the live price
  and "spread 0.6", 48 x 23 dp (~1111 dp2); Option 1 price box only
  (48 x 12 dp, -47 %) with "spread 0.6" at the right end of the bottom panel
  (Candles mode); Option 2 no box, blue price + grey spread with a white
  outline; Option 3 dark pill 60 % opaque. Waiting for the user to pick 1, 2,
  3 or keep NOW; no chart drawing code changed yet.
- **APK v3.27 copied** to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match `c1e7801d...7e2`),
  v3.26 kept as `BTMMAdrWidget-v3.26-code48.bak` in both dirs, `termux-open`
  sent 02:41 UTC (rc 0). At 02:42 UTC the installed version is still
  versionCode 48: the user must tap Update. Not seen yet: the v3.27 chips on
  the phone screen, a chip size change reaching a widget, the web page panel
  in a browser (page script parse checked offline only).
- Not financial advice.
- **Status:** waiting for the user to pick A, B or C. No app, server or phone
  change in this step. Not financial advice.

## 2026-12-25 03:40 UTC — Live price = blue dot only (v3.28, user pick)

User pick for the live price / spread plate: "just keep it as a blue dot".
No option 1, 2 or 3: the white plate, the price number and the spread text
are removed. The blue dot on the right edge shows the live last price.

- **Widget v3.28 (versionCode 50, 183,947 B, sha256
  `cd09eeb0b242f1b10f8e80c61acaba8d0393849f0268f1d5ea1d9c7ef0b075f8`)**:
  - `ChartDraw.drawLive(cv, plotR, u, sc, yP)`: blue dot only (same size and
    color 0xFF1F6FEB). `C_PLATE` removed; no price text, no spread text, no
    move-left rule for the ASIA tag. Used by the H1, M15, H8, M1 cards, the
    alternate chart types (Renko / Range / P&F), `HlChartDraw` (Candles and
    Renko / Range / P&F) and `PatternChartDraw`.
  - Comments, `strings.xml`, `HlData.RULES` and MainActivity help text now
    say: blue dot only, no price or spread text.
  - `build.sh` 50 / 3.28, `Api.USER_AGENT` 3.28. Checks:
    `widget-layout-test` 13 files 0 bad tags; `PatternJvmTest` pass;
    `TradePlanJvmTest` pass; aapt2 badging 50 / 3.28; apksigner v2 + v3
    verified.
- **Preview drawing (before / after)**: `btmm_desk/tools/mock_spread_options.py`
  new arg `dot` (sha256
  `893932a2ff05e22016f08fe739977d5421f804be2fdaaf02f55a5c1473690cde`) ->
  `shots/preview_widget_spread_dot.png` (882 x 1,235, 167,204 B, sha256
  `32b5a8d35acf36ee10fb24930585760df402c11bc071f45ab8278175ba5eba2f`;
  drawing, not a phone screenshot). Left: v3.27 white price + spread box;
  right: v3.28 blue dot only. Checked by viewing the PNG (title and captions
  fit).
- **Deployed**: APK v3.28 copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk`
  and `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match
  `cd09eeb0...75f8`), v3.27 kept as `BTMMAdrWidget-v3.27-code49.bak` in both
  dirs, `termux-open` sent 03:38 UTC (rc 0). The user had installed v3.27
  (versionCode 49 seen at 03:38 UTC); v3.28 is installed: versionCode 50 at
  03:39 UTC, log 22:38:56 ET `MY_PACKAGE_REPLACED`, `svc.tick: ok`,
  `pat.ok*` and `chart.ok*` lines.
- Not seen: the dot-only cards on the phone screen (Termux has no
  screenshot). Check a Pair Chart and a High/Low Break card on the home
  screen. Not financial advice.

## 2026-12-25 04:02 UTC — Master Pattern contraction indicator: 3 look options (preview, pick pending)

User request: "can you replicate this into a indicator?" with the TRADE ATS
video "The Best Way to Call Tops and Bottoms - Defining Master Pattern
Contraction Points" (https://youtu.be/Au8S-npP0Dk, 2020). The video is a manual
drawing method: contraction (lower highs + higher lows), expansion (sweeps
the box high and the box low), trend (move up or down); box = high and low
of the tightening zone; box centre = sensitive price level; confirmed when
the first two expansion legs sweep the box low and the box high; price later
returns to the centre line. The video gives no fixed numbers.

- New drawing `btmm_desk/tools/mock_master_pattern.py` (sha256
  `2c4adac22c695c4fb238ef75f656cbd0f7e1e6c0b83dd906dfb04142814409b9`) ->
  `shots/preview_master_pattern_options.png` (1,536 x 802, 84,904 B, sha256
  `722f1ef2b9b9c1faf09316390c8a447913f192bb258beb3ef1bda4657135834e`;
  drawing, not a TradingView screenshot). Dark TradingView-style chart,
  EUR/USD 15m, 90 sample candles built for the preview: rise, contraction
  box (high 1.08544, low 1.08505, centre 1.08525), expand low (1), expand
  high (2), confirmation, trend down, return to the centre line.
- Three looks, same rules: **A** ATS style (blue box with fill, CONTRACTION
  tag, gold sensitive line with axis price tag, amber 1 / 2 circles, green
  CONFIRMED tag); **B** Clean levels (no fill, thin grey box, orange
  sensitive line + axis price tag + label, small grey 1 / 2 circles); **C**
  Phase colors (background bands + legend for CONTRACTION / EXPANSION /
  TREND, plain box, white dotted sensitive line, amber dots).
- Proposed rules for the TradingView Pine indicator (all inputs): swing
  highs / lows 3 bars left + 3 right; contraction = 2 lower swing highs + 2
  higher swing lows in a row; box = highest high and lowest low of that
  zone; waiting box dashed, confirmed (solid) when price trades below the
  box low and above the box high within 20 bars; phase label contraction /
  expansion / trend; last 5 boxes; alerts box confirmed, price at centre
  line, box high / low break.
- Waiting for the user: pick A, B or C for the look; map + alerts only or
  also buy / sell arrows. No app, server or phone change. Not financial
  advice.
- Update 04:18 UTC: the user picked **B** (clean levels) and made the
  Master Pattern a **widget indicator**, toggled on / off by a new chip
  button on the widgets. New drawing
  `shots/preview_master_pattern_widget.png` (not a phone screenshot):
  Pair Chart card 252x233 dp, GBP/USD M15 sample candles, look B on,
  chip "MP" (grey = off, blue = on) in 3 places: 1 bottom panel next to
  Candles, 2 small badge inside the chart top-left, 3 bottom panel right
  end. Header chip not offered (it cuts the pair name on the 252 dp
  card). Waiting for the user: pick option 1, 2 or 3. No app, server or
  phone change yet. Not financial advice.
- Update 04:28 UTC: the user asked for a second chip: one switch for the
  range boxes (Asia, last week, last month, first 30 min) that works for
  all time frames and also changes the other widgets, so the chips do not
  have to be switched off one by one. New drawing
  `shots/preview_widget_boxes_chip.png` (not a phone screenshot): two
  chips on the Pair Chart cards - MP (Master Pattern, this widget only)
  and BOX (range boxes, global: every Pair Chart widget, H1 / M15 / H8 /
  M1, full and mini cards). 3 layouts: 1 both chips in the bottom panel
  after Candles, 2 MP badge in the chart top-left + BOX at the panel
  right end, 3 both at the panel right end. Row 2 shows 4 other Pair
  Chart widgets (H1, M15, H8, M1, different pairs) after one tap on BOX:
  no gold box, no tag, no gold H / L values, BOX grey everywhere, footer
  "Boxes off \u00b7 tap BOX on any card to show them". High/Low Break and
  Pattern cards have no range boxes. Waiting for the user: pick 1, 2 or 3
  and confirm the BOX chip text. No app, server or phone change yet. Not
  financial advice.
- Update 04:56 UTC: user picked option 3 (both chips at the right end of the
  bottom panel). Built in widget v3.29 (versionCode 51, 192,139 B, sha256
  a9f48a0d51d7514cd593ac4bc71df832bff0bec1d0a4d87d27b14863504512d6).
  New MasterPattern.java (pure Java): swing highs / lows 3 bars left + 3
  right, simple zigzag, contraction = 2 lower swing highs + 2 higher swing
  lows in a row (4 alternating swings; overlapping windows merge), box =
  highest high and lowest low of the tightening zone, centre = (high + low)
  / 2 = sensitive price level, expansion leg 1 = lowest low below the box
  low in the next 20 bars, leg 2 = high above the box high after leg 1
  (circle on the highest high up to that bar), confirmed when both legs
  exist else waiting, last 5 boxes. ChartDraw.drawMasterPattern (look B):
  thin grey #788394 box solid / dashed (waiting), orange #F57C00 sensitive
  line from the box left edge to the right edge, orange price tag on the
  right axis with the centre price + small orange "sensitive level" label
  above the line (newest confirmed box, white halo), grey #55677C circles
  1 / 2 on the two legs; drawn on the H1 / M15 / H8 / M1 Candles cards
  when the per-widget MP chip is on (prefs chart_mp_<id>, default off).
  BOX chip = global pref chart_boxes_on (default on): gates the gold box
  of H1 / H8 / M1 / M15 (fill, dashed border, tag, H / L plates and axis
  values, dashed extension lines), the gold band of Renko / Range / P&F
  and the light gold band of the mini cards; footer "Boxes off \u00b7 tap
  BOX on any card to show them". Two chips at the right end of w_panel
  after w_unit (w_mp, w_box; 8.2 sp bold white, pad 5.2 / 3.4 dp, grey
  #55677C off, blue #2F7FE0 on); actions CHART_MP (btmmchart://mp/<id>,
  request code id*10+8) and CHART_BOX (btmmchart://box/<id>, id*10+9,
  clears LAST_SIG + renderAll); MP / BOX in the render signature; mini
  cards have no chips and no MP drawing. build.sh 51 / 3.29, Api UA
  btmm-adr-widget/3.29, MainActivity help, strings.xml chart_widget_desc,
  spec docs/superpowers/specs/2026-12-25-master-pattern-widget-design.md.
  Checks: build exit 0; desktop JVM MpTest ALL PASS (confirmed box bars
  4..32 hi 1.1061 lo 1.0979 centre 1.1020, leg1 bar 36, leg2 bar 40;
  waiting box not confirmed; no box on a trend; empty list); PatternJvmTest
  pass; TradePlanJvmTest pass; widget-layout-test 13 files 0 bad; APK ids
  w_mp / w_box and dex strings CHART_MP / CHART_BOX / chart_boxes_on /
  "Boxes off" / "sensitive level" / 3.29 present. Phone: backup
  BTMMAdrWidget-v3.28-code50.bak in both dirs; APK copied to
  ~/storage/downloads and ~/btmmhack-adr-widget (sha256 matches),
  termux-open sent 04:53 UTC; installed versionCode 51 at 04:53 UTC; the
  chart widgets redrew at 04:53:39 UTC (6 full cards chart.ok). Not seen
  on the phone: the new chips, MP chip tap, BOX tap, look B drawing and
  the "Boxes off" footer (no screenshots from Termux). Not financial advice.

## 2026-12-25 06:44 UTC — Pattern Agent local filter v2 (change gate) deployed: phone server v2.2

- **Why a new rule:** the first local filter (levels: week / month / Asia /
  swing / 72-bar, 20 % ADR reach, touch or sweep in the last 6 bars) passed
  99 % of the 2322 saved bars on the phone charts (M15 100 %, H1 98 %, H8
  99 %), so it saved no AI calls. Level-only rules that cut calls (big
  levels, 10 % ADR reach, sweep in 3 bars: pass 33.7 %, M15 55.3 %) would
  have blocked the 6 distinct saved directional scans at their bars (they
  formed mid-range near the 24-bar swing, not at last week / month / Asia
  levels).
- **New rule (`patternLocalFilter`, `alerts/pattern_agent.mjs`):** after an
  automatic AI scan of a pair + time frame the phone server keeps the live
  price and the bar of that scan (`bot.last[key]`). On each next closed
  candle the filter passes (AI call) only when: no earlier AI scan of that
  pair + time frame exists; or the last scan found a signal (LONG / SHORT:
  check the next candle); or price moved >= `PATTERN_FILTER_MOVE` (0.1) x
  ADR(14) since the last AI scan (floor `PATTERN_FILTER_MIN_PIPS` 1 pip;
  without ADR: `PATTERN_FILTER_RANGE_PART` 0.1 x the 72-bar range); or
  `PATTERN_FILTER_BARS` (4) candles passed since the last scan (heartbeat:
  1 h on M15, 4 h on H1, 32 h on H8). Otherwise the bar is blocked ("quiet:
  moved X pips, need Y, N of 4 bars since last scan"), marked in `bot.bar`
  and no AI call is made. The last 10 blocked rows stay in
  `bot.filter.lastBlocked`; `bot.filter` keeps since / at / checked /
  passed / blocked. Tests against the phone log: the bot asked the AI on
  six BTCUSD M15 bars in a row (05:16-06:30 UTC) with the same NONE note
  "price at Asia high"; the gate skips such bars.
- **Measured on the phone charts** (bar by bar with the shipped function,
  last scan = last passed bar, no signal rule): pass M15 28.8 % (blocked
  71.2 %), H1 38.8 % (61.2 %), H8 73.2 % (26.8 %); about 39 AI calls per
  pair per day instead of 123 (68 % fewer), 274 instead of 861 for 7 pairs.
  Saved directional scans at their bars kept: 2 of 6 without the signal rule
  (GBPUSD H1, GBPUSD H8); the 4 M15 scans (GBPUSD, XAUUSD, SP x2) sat on
  quiet bars (< 10 % ADR move) and would be delayed until the move or the
  4-bar heartbeat.
- **Other code:** settings `localFilter` (default true; bad value -> "Bad
  local filter: send true or false."); `patternBotPass` calls the filter with
  `bot.last[d.key]` for non-force passes and counts `filtered`; force
  ("Scan enabled now") and ANALYZE never use the filter; `phone_server.mjs`
  log lines (`pattern bot: N scan(s), F filtered (local filter), M failed`,
  settings log `local filter ON/OFF`, run log `, F filtered` only when > 0);
  dashboard text (settings note, legend with the measured numbers, toggle
  message).
- **Checks:** `node --check` on the 3 modules + extracted page script OK;
  `pattern-test` 240 PASS (block 8b unit tests: first scan, last scan
  LONG / SHORT, 10 % ADR boundary 10 vs 9.9 pips, heartbeat 3 vs 4 bars,
  no-ADR rule 22 pips on a 220-pip range, 1-pip floor, opts overrides,
  missing candle / price / tfSec; bot pass test: first scan, quiet bars 1,
  2, 3 blocked, heartbeat scan, signal re-check, quiet again, force bypass,
  filter OFF, no new bar tick); `phone-server-test` 86 PASS.
- **Phone deploy 06:44 UTC:** backups `pattern_agent.mjs.bak-pre-v22`,
  `pattern_page.mjs.bak-pre-v22`, `phone_server.mjs.bak-pre-v22` (old v2.1
  copies); uploaded `pattern_agent.mjs` sha256
  `0cf5f72d7117cde6b764bd9c75e65111003c4a8b8433e93998f919f2f8d15d23`,
  `pattern_page.mjs`
  `a34dcde9ff309602c5f58bd5cac944420093d4b04a427ade3c1d172634b818c9`,
  `phone_server.mjs`
  `29eca40491d4835a59efa69225f6e93b885725d5d682611bf4255448a2c35fb6`
  (hashes match local), `node --check` OK; `sv restart btmmhack-server`
  (pid 7779), log `listening on http://0.0.0.0:8787 (worker code v2.2)`.
  `/health` v 2.2, `GET /pattern` 200 (33,871 B, new legend text),
  `/api/pattern/bot` settings `{tfs: all on, side: BOTH, localFilter: true}`,
  7 pairs, 21 saved pair|tf results. First filtered tick 01:46:04 ET:
  `pattern bot: 0 scan(s), 1 filtered (local filter), 0 failed` (only
  BTCUSD M15 was due: FX / index markets are closed on Dec 25, BTCUSD
  trades 24/7), `filter` `{checked 1, passed 0, blocked 1}`, lastBlocked
  `BTCUSD M15 · quiet: moved 13.5 pips, need 237.1, 1 of 4 bars since last
  scan`. Not seen live: a passed bar in the log (covered by the tests) and
  the dashboard on the phone screen. Not financial advice.

## High Low Alerts restructure: Option 3 web page, widget page 1 Option C, solid new colours, 3 alert switches, Peak Formations (2026-12-25 ~07:50 UTC)

User request (from the option previews `shots/preview_high_low_*.png`): build
"High Low Alerts" for real: web page = Option 3; widget page 1 = Option 1
layout with the bottom row Option C (old footer text at the left, compact chip
at the right), no theme chip and no themes; CLEAR OFF = solid version of the
new colours: ARMED deep blue `#1F5AA8` with light text, FIRED high `#C0392B`
with white text, FIRED low `#1E86E0` with white text, BEYOND `#F2C94C` with
black text; CLEAR ON = see-through: ARMED no fill + black text, FIRED high
50 % red / low 50 % blue + black text, BEYOND solid yellow + black text, dark
card removed. Page 2 title `BTMM · PEAKS`; the tracker page and its alerts are
renamed Peak Formations. Three alert switches (on / off): last week high &
low (H1 box), last month high & low (H8 box), Asia range 15m high & low (M15,
00:00-07:00 UTC).

- **Server (`alerts/worker.mjs`, `alerts/pair_alerts.mjs`)**:
  - Three switches in KV `alerts_switches` (`{week, month, asia}`, default
    all on), `readAlertSwitches(env)`, `ALERT_SWITCH_KEYS`. New
    `POST /api/alert-switches` body `{ week | month | asia: bool }`: needs
    `x-ui-key: UI_KEY` (page) or loopback `x-btmm-local: 1` (the widget app
    on this phone; `phone_server.mjs` sets it for loopback). 400 on a bad
    body, 403 without key, 503 when `UI_KEY` is not set.
  - Legacy `POST /api/alerts-off` also writes the three switches (all off /
    all on) so the old master switch and the new page agree.
  - `/api/status`: new `switches:{week,month,asia}`, per symbol
    `levels:{week,month,asia:{high,low,hiState,loState}}` from
    `st.pairAlerts.edges` (H1 -> week, H8 -> month, M15 -> asia; state map
    ARMED -> ARMED, TOUCHED -> FIRED, SWEPT -> BEYOND; missing -> `null`,
    `""`). `alertsOff` = all three switches off.
  - `runCheck`: pair alerts are muted by group (H1 -> week, H8 -> month,
    M15 -> asia) or by the legacy off flag; the check and the state words
    keep updating.
  - `pairCards` (`pair_alerts.mjs`) adds the Asia M15 range card: the most
    recent completed 00:00-07:00 UTC box from `st.m15charts`
    (`ASIA_END_SEC = 7 * 3600`; before 07:00 UTC the box of the day before).
    Asia leg A / leg B alerts then use the existing pair alert flow
    (`tf "M15"`, side names `Asia high` / `Asia low`).
  - `GET /` and `/index.html` serve the new page; the old inline `PAGE_HTML`
    and its `UI_FX` import are removed.
- **Web page (new `alerts/high_low_page.mjs`, 25,807 chars, served at `/`)**:
  Option 3: title `BTMMHACK - High Low Alerts`; three switch cards ("Last
  week high & low" H1 box, "Last month high & low" H8 box, "Asian range 15m
  high & low" M15 00:00-07:00 UTC) with an ON / OFF pill, each POSTs
  `/api/alert-switches`; "Pairs (n)" panel with the pair picker and Save
  (`/api/selection`, `x-ui-key`); one card per selected pair with a HIGH /
  LOW matrix for the 3 groups (level price + state chip); "Recent alerts"
  list; legend; sound button. One `<script>` block (parse checked). Includes
  `UI_FX_CSS` / `UI_FX_JS` (button press indentation + 30 min dust, no glowing
  outline), like the other pages.
- **Peak Formations rename (`alerts/adr_tracker.mjs`, `/tracker`)**: title
  `BTMMHACK - Peak Formations`, brand `BTMMHACK · Peak Formations`, back
  button `High Low Alerts` (`/`). Built HTML checked: new title, brand and
  button present, old title text gone. Alert titles already said "Peak
  Formation High/Low confirmed" (unchanged).
- **Android widget v3.30 (versionCode 52, 2 Page Dashboard)**:
  - `Dash.java`: `TITLES = {"BTMM · HIGH LOW", "BTMM · PEAKS"}`,
    `PAYLOAD_V = 2`; compact `/api/status` keeps the 3 switch booleans and,
    per pair, the 3 groups (`high` / `low`, `hiState` / `loState`);
    `stateCell(state, side, clearOn, groupOn)` colours: CLEAR OFF solid
    (`0xFF1F5AA8` ARMED, `0xFFC0392B` FIRED high, `0xFF1E86E0` FIRED low,
    `0xFFF2C94C` BEYOND; switch off / no state grey cell `0xFF3D4B5C`), CLEAR
    ON see-through (ARMED no fill + black text, FIRED 50 % `0x80C0392B` /
    `0x801E86E0` + black text, BEYOND solid yellow + black text; switch off /
    no state clear + grey text).
  - `DashWidgetProvider.java`: pref `dash_clear_on` (`Dash.PREF_CLEAR`,
    default off) toggled by the CLEAR chip (`ACTION_CLEAR`, request code
    id*10+4), page 1 only; page 2 keeps the dark card and hides the CLEAR
    chip. Three switch cells `a_sw_week` / `a_sw_month` / `a_sw_asia`
    (`ACTION_SWITCH`, extra `grp`, request codes id*10+5..7) flip one switch:
    POST `/api/alert-switches` from a background thread, then
    `Api.fetchAlerts` + render. No theme chip, no themes.
  - `widget_dash.xml` / `widget_dash_row_a.xml`: pair rows with symbol +
    6 state cells (week high / low, month high / low, Asia high / low);
    bottom row Option C: `w_footer` (old footer text) at the left, compact
    `w_clear` chip at the right.
  - `Api.java`: `USER_AGENT = "btmm-adr-widget/3.30"`,
    `ALERT_SWITCHES_URL`, `postAlertSwitches(ctx, json)`. `strings.xml`
    widget description updated. New `test/DashJvmTest.java`.
  - Build `VERSION_CODE=52 VERSION_NAME=3.30 bash android/btmm-adr-widget/build.sh`
    -> `dist/BTMMAdrWidget.apk`, 196,235 bytes, versionCode 52 /
    versionName 3.30, sha256
    `2397482ce49af021753d11fb15c897abd66a22a89ee2a62e5c66baa32378572e`,
    apksigner v2 + v3 verified; `DashJvmTest` and `PatternJvmTest` pass;
    `widget-layout-test` 13 files, 0 bad tags.
- **Workspace checks (all green)**: `test` 51 PASS; `test-e2e` 163 PASS
  (new page title / one script / no ntfy, `/api/alert-switches` no key 403,
  wrong key 403, loopback `x-btmm-local` 200, keyed 200, bad body 400, week
  switch OFF mutes the leg B alert, `/api/status` switches + levels);
  `pair-alerts-test` 83 PASS; `phone-server-test` 86 PASS (dust fx on `/`,
  `/tracker`, `/news`, `/asia`; the new `/` page needed `UI_FX` in the page);
  `tracker-test` 69 PASS; `pattern-test` 240 PASS; `widget-layout-test`
  13 files, 0 bad; page script parse OK; `node --check` OK on the 4 edited
  server modules.
- **Deployed on the phone server 08:04 UTC** (the phone was offline 06:58-08:03
  UTC, so this happened as soon as it came back): backups
  `worker.mjs.bak-pre-hl`, `pair_alerts.mjs.bak-pre-hl`,
  `adr_tracker.mjs.bak-pre-hl` in `~/btmmhack-server/scripts/`; uploaded
  `worker.mjs`, `pair_alerts.mjs`, `adr_tracker.mjs` and new
  `high_low_page.mjs` (sha256 on the phone match the local hashes above;
  `phone_server.mjs` and `ui_fx.mjs` unchanged from v2.2), `node --check` OK
  on all 4, `sv restart btmmhack-server` (pid 17920, `/health` v2.2).
  Checked from the phone loopback: `GET /` title `BTMMHACK - High Low
  Alerts` with `/api/alert-switches` and the `data-fx="recent"` dust CSS;
  `GET /tracker` title `BTMMHACK - Peak Formations` with the `High Low
  Alerts` back button; `/api/status` `ok:true`, `switches:{week:true,
  month:true, asia:true}`, `alertsOff:false`, 8 symbols with `levels`
  (GBPJPY week ARMED / ARMED, month ARMED / FIRED; BTCUSD Asia high
  49782.68 / low 49046.02, BEYOND / ARMED). On Dec 25 the FX and index
  markets were closed 00:00-07:00 UTC, so today's Asia box is empty for
  them -> Asia `levels` are `null` / `""` (as designed; the card rows exist
  again on the next open session). `POST /api/alert-switches {asia:true}`
  from loopback (phone app path, no key) -> 200. `ok:true`, `fatal:null`
  after the following ticks.
- **APK v3.30 sent 08:05 UTC**: `~/btmmhack-adr-widget/BTMMAdrWidget.apk`
  and `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match
  `2397482c...78572e`, 196,235 B); v3.29 kept as
  `BTMMAdrWidget-v3.29-code51.bak` in both folders; `termux-open` rc 0.
  The installed versionCode 52 was NOT checked: `dumpsys` and `pm` are not
  usable from Termux here, so the install needs the user's tap on the phone.
- Not seen on the phone: the new page in a browser (only its HTML checked by
  curl), the widget look (CLEAR OFF solid / CLEAR ON see-through, Option C
  bottom row) and a widget switch tap. Not financial advice.

## Local small model test on the phone: llama.cpp + Qwen3-1.7B Q4_K_M (2026-12-25 ~08:15 UTC)

User request: test build of an offline small language model on the Galaxy
S23 as a backup when Gemini credits run out (idea: on standby, run at set
times; see the analysis in the previous reply). Test only: nothing in the
server, the pages or the widgets calls the local model yet.

- **Test script**: new `termux-link/phone/local-ai-test.sh` (sha256
  `93f1d2058582c9eb25e33d7b7e4071bddbd0e924cfa4e940d00004a71db85b47`),
  uploaded to `~/local-ai/local-ai-test.sh`, run in the background with
  `setsid nohup`. It: installs Termux package `llama-cpp` (or builds
  `llama-server` from source when the package is missing); downloads a model
  and checks sha256 (`qwen3.5-2b` 1,280,835,840 B
  `aaf42c8b...99223`, `qwen3-1.7b` 1,107,409,472 B `b139949c...81897`;
  with free RAM under 2.6 GB the 1.7B is tried first); starts
  `llama-server` on 127.0.0.1:8089 (`-t nproc` max 4, `--ctx-size 2048`,
  `--parallel 1 -ngl 0`, thinking off); records MemAvailable before / after
  load / after stop and the server VmRSS; sends 3 test requests through
  `/v1/chat/completions` (tiny JSON; a BTMM-style brief; a 1,805-token
  prompt) and writes `~/local-ai/test-result.txt`. Result on the phone:
  `~/local-ai/test-result.txt`, log `~/local-ai/test.log`, server log
  `~/local-ai/server-qwen3-1.7b.log`.
- **Flags found by testing (llama.cpp v1.2.0)**: `--no-mmap` is gone (error
  `invalid argument`); v1.2.0 uses `--load-mode none` for a no-mmap load
  (used only with 2.8 GB+ free RAM, else the default mmap), and thinking is
  off with `--reasoning off` + `--reasoning-budget 0`. The script detects
  these from `llama-server --help`. Test 3 was first built with 160 candle
  lines = 7,145 tokens (over the 2,048 context, HTTP 400) and cut to 40
  lines = 1,805 tokens.
- **Phone result 08:05-08:11 UTC** (Termux `llama-cpp` 1.2.0 package, 8.5 MB,
  `llama-server` in `$PREFIX/bin`; model `qwen3-1.7b`, sha256 ok; 3 cores
  visible to the SSH session, `nproc` = 3; free RAM 1,809 MB at start, disk
  free 30.6 GB; total run 394 s incl. package install and the 1.11 GB
  download):
  - load: 28 s (mmap), MemAvailable 1,809 -> 1,596 MB after load, server
    VmRSS 2,215 MB; during the long test 997 MB; after stop 3,405 MB
    (2,921 MB some seconds later). The phone server stayed up all through
    (`/health` ok, pid 17920).
  - test 1 tiny JSON: 3 s, 41 prompt tokens -> 6 answer tokens, 18.7 tok/s
    prompt, 6.9 tok/s answer, JSON ok (`{"ok": true}`).
  - test 2 BTMM-style brief: 39 s, 237 -> 139 tokens, 18.6 / 5.3 tok/s, JSON
    ok, bias LONG, one-line setup text, prob / tp / sl numbers.
  - test 3 long prompt: 122 s, 1,805 -> 6 tokens, 15.1 tok/s prompt, JSON ok.
- **Workspace check (2 x86_64 cores, llama.cpp b13710 binaries, same
  script end to end)**: `qwen3.5-2b` 1.28 GB: MemAvailable 3,467 -> 2,128
  MB (`--load-mode none`), 7.7 tok/s answer, 67-74 tok/s prompt, test 2
  25 s (160 tokens, JSON ok, bias NONE), test 3 25 s; `qwen3-1.7b`: 8.0
  tok/s answer, test 2 22 s (145 tokens, bias LONG), test 3 31 s. So the
  phone is about 2.5-4x slower than the VM for prompt reading.
- **What the numbers mean**: on the phone a ~2,000-token prompt costs about
  2 minutes (1,805 tokens read in ~120 s at 15-19 tok/s) and an answer
  runs at ~5 tok/s (139 tokens = 39 s). A Pattern Agent scan with the full
  brief (~2-4k tokens) plus 150-300 answer tokens would take about 3-5
  minutes: not usable in the 2-minute auto scan loop or the 45 s Gemini
  timeout, and it would keep the phone busy for minutes per call. One call
  per day (Asia report, daily review) or a tap on ANALYZE is feasible with
  a longer timeout (about 1-3 minutes). Still open: Qwen3.5-2B on the phone
  (free RAM was under the 2.6 GB threshold), answer quality on the real
  briefs against Gemini, battery / heat, and GPU (OpenCL) or NPU paths
  (CPU only so far). Next: pick the fallback design (for example local
  model only for the once-a-day jobs and manual ANALYZE, auto scans off
  when Gemini quota is out).
- **Smaller models added to the test script (2026-12-25 ~09:10 UTC)**: the
  phone script takes a model name now (`sh ~/local-ai/local-ai-test.sh
  [qwen3.5-0.8b | qwen3-0.6b | smollm2-360m | qwen3-1.7b | qwen3.5-2b |
  all]`; no argument = the old RAM-based 2B / 1.7B pick). New entries (all
  Apache-2.0, unsloth GGUF, sha256 checked in the script): Qwen3.5-0.8B
  Q4_K_M 532,517,120 B
  `bd258782e35f7f458f8aced1adc053e6e92e89bc735ba3be89d38a06121dc517`;
  Qwen3-0.6B Q4_K_M 396,705,472 B
  `ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a`;
  SmolLM2-360M-Instruct Q4_K_M 270,590,560 B
  `16c7f1667fea34bacad196a57b548effcb37614db4ab5677a20c8c7b823b9e63`.
  Local script sha256
  `a2125d6bf0f45f684180b497dcc926294cb54b92b0fe3db29a971fe2355b5bb7` (the
  phone copy is still the older one: the phone went offline again ~08:15
  UTC). Workspace VM check (2 x86_64 cores, llama.cpp b13710, 2048 context,
  `--load-mode none`): Qwen3.5-0.8B: load 8 s, free RAM 3,467 -> 2,810 MB;
  test 1 JSON ok (21.9 tok/s answer); test 2 BTMM brief 9 s / 150 tokens,
  JSON ok, bias LONG (setup text too long for the 24-char rule -> would
  fail validatePatternAnswer); test 3 1,805-token prompt 10 s (182 tok/s
  prompt) JSON ok. Qwen3-0.6B: load 2 s; test 1 33 tok/s answer; test 2
  10 s / 193 tokens JSON ok (wrapped in a ```json block), bias LONG; test 3
  14 s. SmolLM2-360M: load 2 s, 31.7 tok/s answer; tests 1 and 3 JSON ok;
  test 2 echoed the format template (not valid JSON) -> too weak for the
  BTMM brief. Phone timings for the small models are not measured yet;
  from the VM-to-phone ratio of the 1.7B run (phone 3-4x slower on prompt
  reading) a 0.8B full-brief scan should take about 1-1.5 min on the phone.
  Still pending on the phone: the temporary Pattern Agent pair list BTCUSD
  + NSDQ (old list NSDQ, GBPUSD, XAUUSD, BTCUSD, SP, DOW, DAX, read 08:17
  UTC) and the small-model test run.
- **Phone back online + temporary pair list + small-model phone test
  (2026-12-25 ~09:06 UTC)**: the workspace Tailscale node
  (`btmmhack-workspace`) was grey in the phone app because `tailscaled` on
  the workspace died at 08:41 UTC (log ends at "netcheck: UDP is blocked");
  `bash termux-link/vm/tailscale-up.sh` restarted it at 08:56 UTC and the
  phone (online the whole time) answered at once. Pattern Agent pairs: the
  list was SP just before the change (app push 08:47:09 UTC; saved to
  `~/local-ai/pattern-pairs-before.txt`). POSTed BTCUSD + NSDQ 08:56:57
  UTC. The Android app then pushed its home-screen Pattern Agent widget
  pairs: SP,BTCUSD at 09:02:58 UTC and replaced the list; re-POSTed BTCUSD
  + NSDQ at 09:03:53 UTC. Bot tick 09:04 UTC: `pattern BTCUSD M15 ok NONE`
  (950 ms), H1 ok NONE (3,992 ms), H8 ok NONE (958 ms), `pattern bot: 3
  scan(s), 0 failed`; NSDQ skipped (market closed). The app pushes the
  widget pairs again whenever the home-screen Pattern Agent widget pairs
  change, so the 2-pair list holds only until then (change the widgets to
  BTCUSD + NSDQ to keep it, or POST the old list to restore: SP, or the
  7-pair list from 08:17 UTC = NSDQ, GBPUSD, XAUUSD, BTCUSD, SP, DOW, DAX).
  Updated test script (sha256 `a2125d6b...`) copied to the phone; phone
  runs 08:57-09:04 UTC (mmap, ctx 2048): **Qwen3.5-0.8B**: load 16 s, RAM
  free 1,769 MB; test 1 10.8 tok/s answer JSON ok; test 2 (BTMM brief) 22 s,
  149 tokens, 10.2 tok/s, JSON ok, bias LONG; test 3 (1,805-token prompt)
  59 s (30.6 tok/s prompt); total 151 s. **Qwen3-0.6B**: load 12 s, RAM
  free 1,868 MB; test 1 16.2 tok/s; test 2 20 s, 176 tokens, 11.3 tok/s,
  JSON ok, bias LONG; test 3 60 s (30.0 tok/s prompt); total 134 s.
  **SmolLM2-360M**: load 6 s, RAM free 2,269 MB; test 2 echoed the
  template (json_ok=no), test 3 92 s (19.7 tok/s prompt); total 142 s.
  Estimate for a full 2,890-token brief on the phone at ~30 tok/s prompt:
  about 1.7-2 min per scan for 0.8B/0.6B (1.7B: 1,805-token prompt took
  122 s). All three model files stay in `~/local-ai/models/` (disk free
  28 GB); `llama-server` stopped after the test (pgrep 0). Not financial
  advice.
- **Local backup: quality test + the phone crash (2026-12-25 09:12-09:50
  UTC)**: user asked for the easiest safe way after the phone stopped. New
  test script `termux-link/phone/local-ai-quality.mjs` (sha256
  `9278d4e580a11b6f2177709a4229c593cb461b472465ba96dae88c78a7f4173b`, on
  the phone in `~/local-ai/`): runs the server's own code (pattern_agent.mjs,
  asia_report.mjs) on kv.json, sends the real brief + system prompt to
  llama-server and applies the real parse + validatePatternAnswer / mergeAi.
  Options: --prompt full|local, --candles N, --pairs, --tfs, --asia,
  --model, --base. It never writes to the server KV.
  - **Real prompt size (Qwen3 tokenizer):** full Pattern prompt 6,136
    tokens = system 1,159 + brief 4,960. The brief is mostly candles: 72
    rows cost 3,360 tokens (every digit of a price is a token), setups 927,
    recent 214, record 106. So the old "~2,400 tokens" estimate was wrong:
    the full prompt cannot fit ctx 2048 or 4096. Asia: system 825 + brief
    469 (1 row today) = 1,311 tokens (a 6-row day was 4,197 chars, about
    1,650 tokens + 825 = ~2,500).
  - **Local short prompt (candidate for the backup):** short system prompt
    584 tokens, brief without the 18-rule `setups` list and with the last 40
    candles as [o,h,l,c] (no timestamps) = 2,096 tokens -> 2,726 total
    (2,739 with the chat template). llama.cpp call: without
    `response_format: {type:"json_object"}` the 1.7B rambles (~750+ tokens,
    no JSON; cut by hand); with a JSON schema grammar (`json_schema`, bias
    enum, forecast = 5 x 4 numbers) it answers clean.
  - **Workspace VM results (llama.cpp b13710, 2 cores, ctx 4096):** 1.7B:
    full prompt -> HTTP 400 "request (6136 tokens) exceeds the available
    context size (4096)". Short prompt, json_object (no schema): rambling.
    Short prompt + json_schema: BTCUSD M15 valid `NONE` on attempt 1 (111 s,
    2,726 prompt tokens, 46 answer tokens; Gemini: NONE). Asia (real
    prompt): ok, mergeAi 1/1 (30 s, 1,311 tokens, 137 answer tokens; score
    7 SELL TYP1). Qwen3.5-0.8B: short prompt + json_schema: BTCUSD M15 / H1
    / H8 all valid `NONE` on attempt 1 (29 / 33 / 31 s, 2,712-2,739 prompt
    tokens, 230-232 answer tokens; Gemini: NONE) but the answer is
    `bias: NONE` with the extra setup fields filled (the schema allows
    them). An `anyOf` schema (LONG/SHORT branch vs NONE branch) made it pick
    the NONE branch but repeat the note to max_tokens 400. Asia with the
    real prompt on 0.8B: reply not usable (mergeAi 0 rows, 14 s).
  - **Phone crash with 1.7B, ctx 4096 (f16 KV):** llama-server loaded in
    24 s with 1,609 MB free before, 1,406 MB free after load; during the
    first 2,726-token prompt free memory fell to 761 MB; at ~09:32 UTC
    Termux was stopped (Tailscale node `kymiers-s23` still answered ping,
    port 8022 refused for 8 min; the phone server, bot and tick died with
    it). The user reopened Termux at ~09:36 UTC: `btmmhack-server` (pid
    31315) and `sshd` back under runsvdir, ticks ok again from 09:40 UTC,
    bot pairs BTCUSD,NSDQ with normal filter skips at 09:18:39 and 09:30:03
    UTC, no llama-server left, free RAM 2,268 MB. No local result from the
    phone run.
  - **Memory (VM /proc RssAnon + RssFile):** 0.8B ctx 4096 f16 KV: 811 MB
    anon + 530 MB file (mmap weights); 0.8B ctx 3072 with q8_0 K and V
    cache: 318 MB anon + 531 MB file. Safe phone config chosen: Qwen3.5-0.8B
    (0.53 GB), ctx 3584, `--cache-type-k q8_0 --cache-type-v q8_0`, `-t 2`,
    start only with 1.5 GB+ free, stop right after each job, local model
    only for manual ANALYZE + the once-a-day fallbacks. Not financial
    advice.
- **Local AI backup built + live (2026-12-25 10:00-10:25 UTC)**: user asked
  to build the safe local backup: Qwen3.5-0.8B with the memory guard, the
  short prompt and the local call into the real engine, plus tests; manual
  ANALYZE and the once-a-day fallback only, auto scans paused when Gemini
  is out.
  - New `alerts/local_ai.mjs` (no key): llama-server on 127.0.0.1:8089
    (Qwen3.5-0.8B Q4_K_M in `~/local-ai/models/`, `-t 2 --ctx-size 3584
    --cache-type-k q8_0 --cache-type-v q8_0 --parallel 1 -ngl 0 --reasoning
    off --reasoning-budget 0`, log `~/local-ai/server-local.log`), started on
    demand and stopped with SIGTERM right after every job (also on error),
    one job at a time. Memory guard: start only with MemAvailable >= 1500
    MB; stop with an error when free memory after the load is below 700 MB.
    Call: `/v1/chat/completions` (thinking off, temperature 0.2, JSON
    answer; `response_format` json_schema grammar when a schema is given,
    else json_object), 10 min timeout (15 min Asia).
  - KV key `ai_state`: `quotaOut` (a Gemini HTTP 429 with quota text, or 3
    failed Gemini calls in a row), `quotaAt`, `quotaErr`, `probeAt`,
    `failStreak`, last Gemini ok / error, UTC-day Gemini call counter and
    the last local job (`lastLocalAt`, `lastLocalOk`, `lastLocalErr`,
    `lastLocalMs`). Every Gemini scan, review and Asia call writes it; KV
    errors are swallowed. Scans and reports from the local model carry the
    model tag `local:qwen3.5-0.8b`.
  - Pattern Agent (`pattern_agent.mjs`): `PATTERN_SYSTEM_PROMPT_LOCAL` (the
    quality-test v2 prompt, 2,386 chars), `patternLocalPayload()` (same
    brief without the 18 setup rule texts, last 40 candles as `[o,h,l,c]`,
    no timestamps: 2,726 prompt tokens) and `PATTERN_LOCAL_SCHEMA` (bias enum
    LONG / SHORT / NONE, setup, prob, from, tp, sl, forecast 5 x 4 numbers,
    note; bias required). The local path runs when `POST
    /api/pattern/analyze` asks `local: true` or when `ai_state.quotaOut` is
    true; the same `validatePatternAnswer` checks and the 2-attempt retry
    apply. `POST /api/pattern/run` ("Scan enabled now") stays Gemini-only.
    Auto scans (2-min tick) pause while quota is out; a quota error mid-pass
    pauses the rest of that pass; the weekly review is skipped. Every 30 min
    the bot sends one tiny Gemini probe (`Reply with the JSON object
    {"ok":true}.`); an OK answer clears `quotaOut` and the next tick scans
    again, a failed one waits another 30 min. `/api/pattern/bot` now has `ai`
    (view of `ai_state`); the `/pattern` info line shows "Gemini quota out:
    auto scans paused, ANALYZE uses local qwen3.5-0.8b"; the scan log line
    ends with ` [local]`; the bot log shows the probe outcome.
  - Asia report (`asia_report.mjs`): only on a Gemini quota error one local
    call runs with the same system prompt + brief and `ASIA_LOCAL_SCHEMA`
    (summary + symbols: sym, score, bias enum SELL / WATCH / NEUTRAL / BUY,
    structure, setup, note); if `mergeAi` applies rows the report uses them
    (`model: local:qwen3.5-0.8b`, `ai.geminiErr` keeps the Gemini error).
    Other Gemini errors (503, bad reply) keep the rule fallback with no
    local call; a local failure or the memory guard leaves the rule values
    and puts both errors in `ai.err`.
  - Tests: new `alerts/local-ai-test.mjs` (quota error detection, meminfo
    parser, ai_state streak / quota / probe / daily counter / KV errors,
    model label and ai view, askLocal request shape and errors, localHealth,
    start / stop with a fake spawn and fake fetch, missing binary ENOENT,
    load exit, health timeout, memory guard refusal at 1499 MB and pass at
    1500 MB, low-memory stop after load, start error, model HTTP 500, busy
    guard, server already up). `pattern-test.mjs`: local payload, local
    agent ok / non-JSON 502 / model error 503, ai_state writes, route
    `local: true`, automatic local on quota out, memory guard 503, log
    `[local]`; quota pause, probe fail / non-JSON / ok, mid-pass pause, force
    Gemini, review skip, bot state `ai`. `asia-report-test.mjs`: quota 429
    -> local ok, local fail -> rule, low memory -> rule, 503 -> no local
    call, Gemini ok -> no local call. Pass: `local-ai-test`, `pattern-test`,
    `asia-report-test`, `phone-server-test`, `test.mjs`, `pair-alerts-test`,
    `box-test`, `chart-test`, `news-test`, `tracker-test`,
    `widget-layout-test`. Old stale fails in untouched areas: `test-e2e` 1
    (charts H8 forming bucket expects 00:00 UTC, real clock 10:04 UTC),
    `trade-plan-test` 1 (`/` link to /trade-plan; it is now on /pattern),
    `widget-chips-test` 4 (`/` chip panel markup is not in the page source).
  - VM check (real llama-server x64 b13710 in `/tmp/qtest`, kv.json
    snapshot): `runPatternAgent` with `local: true` BTCUSD M15 -> ok NONE,
    44 s, model `local:qwen3.5-0.8b`, `ai_state.lastLocalOk` true, server
    stopped.
  - Phone deploy (2026-12-25 10:06 UTC): backups of the 4 changed scripts
    in `~/local-ai/backup-before-local/`; `local_ai.mjs` + the 4 changed
    scripts uploaded (sha256 match, `node --check` ok); `sv restart
    btmmhack-server` (pid 17389), `/health` ok, `/api/pattern/bot` has `ai`
    with `localModel: local:qwen3.5-0.8b`. One guarded live manual ANALYZE
    with the local model on the phone (`POST /api/pattern/analyze
    {"e8":"BTCUSD","tf":"M15","local":true}`, loopback): MemAvailable
    2,216 MB before, 2,324 MB after, result ok NONE, model
    `local:qwen3.5-0.8b`, 200,755 ms, log line `pattern BTCUSD M15 ok NONE
    200755 ms [local]`, `ai_state.lastLocalOk` true; ticks at 05:08:01 ET
    (1,366 ms) and 05:10:03 ET (3,382 ms) ran ok during the job;
    llama-server stopped after the job, MemAvailable back to 2,490 MB. The
    local scan (~200 s) is longer than the widget ANALYZE read timeout
    (60 s): a tap while the quota is out times out in the app, the scan
    still finishes and the saved result is picked up by the 30 s
    `/api/pattern/signals` poll; a longer widget timeout needs a new APK
    (not built). Not seen live: the local Asia fallback, the quota-out pause
    and probe on the phone, a local LONG / SHORT answer. Not financial
    advice.
- **Manual local ANALYZE end to end + Asia local fallback live test
  (2026-12-25 10:15-10:35 UTC)**: user asked to make manual local ANALYZE
  usable end to end (the widget timed out at 60 s before the ~200 s local
  scan saved its result) and to test the Asia local fallback with the real
  0.8B model on the phone.
  - Widget v3.31 (versionCode 53, 196,235 B, sha256
    `b3c7d003791fdd5ee856f5e537a50af17b9aaf03c4fb5629d0ddff34f55afd90`):
    `Api.postPatternAnalyze` read timeout 60 s -> 300 s;
    `PatternData.BUSY_MAX_SEC` 110 s -> 330 s (the card stays READING
    during a local scan, no false "timed out"); the READING note says
    "1-3 s, or up to 3 min on the local backup"; USER_AGENT
    `btmm-adr-widget/3.31`. `PatternJvmTest` updated (busy expiry 330 s;
    200 s and 300 s not expired; local `NONE` reply with the model tag
    parsed) and passes; DashJvmTest and TradePlanJvmTest pass; apksigner
    v2+v3 verified; badging 53 / 3.31. APK copied to `~/btmmhack-adr-widget/`
    and `~/storage/downloads/` (sha256 match, v3.30 kept as
    `BTMMAdrWidget-v3.30-code52.bak`), `termux-open` rc 0: the install
    needs a tap on the phone (the version code cannot be read from
    Termux).
  - Live check through the real route with a 300 s client budget
    (`curl -m 300`, loopback `POST /api/pattern/analyze {"e8":"BTCUSD",
    "tf":"M15","local":true}`): HTTP 200 in 209.8 s, `ok: true`, bias
    NONE, model `local:qwen3.5-0.8b`, 72 candles, note "no clean setup ·
    05:25 ET", log `pattern BTCUSD M15 ok NONE 209755 ms [local]`,
    `ai.lastLocalMs` 209,667, llama-server stopped, MemAvailable 2,282 ->
    2,120 MB. The reply arrives inside the new 300 s widget read timeout.
  - Asia local fallback live test on the phone: new test script
    `termux-link/phone/local-ai-asia-test.mjs` (sha256
    `3d7e122977bc9c46d9e0d996cf9b4d823c7be0a235a78ed69db00027fe8d10d4`,
    on the phone in `~/local-ai/`): runs the phone server's own
    `runAsiaReport` on a COPY of kv.json (`~/local-ai/kv-asia-test.json`,
    the live kv.json is not written) with a fake Gemini HTTP 429 quota
    error and the real local model. Run 1 (10:19 UTC): 95.6 s, `ai.ok`
    true, model `local:qwen3.5-0.8b`, aiRows 1/1 (BTCUSD score 7, bias
    SELL, structure TYP1, source ai), but the summary was 400 chars and
    clipped mid-word ("Symbol: BT") because 0.8B writes a long text.
    Fix: `trimLocalSummary()` + `ASIA_LOCAL_SUMMARY_MAX = 280` in
    `asia_report.mjs` cut the local summary to whole sentences before
    `mergeAi` (tests in `asia-report-test.mjs`); deployed (sha256
    `2547494d880b0a5162679d01ab9a7c987f93b7f12460062cf9475328eade3298`,
    backup `asia_report.mjs.bak-1006`, `sv restart`, pid 24895). Run 2
    (10:29 UTC): 98.2 s, aiRows 1/1 (BTCUSD score 7, bias SELL, TYP1,
    setup "Sweep above Asia high, then close back inside"), summary 2
    clean sentences, `ai.geminiErr` keeps the 429 error, `ai_state`
    quotaOut true + lastLocalOk true, MemAvailable 2,075 -> 1,574 ->
    2,114 MB, llama-server stopped. Verdict: the Asia local answer is
    usable (schema rows applied, score and bias match the rule values,
    summary in whole sentences). Pass: `asia-report-test`,
    `pattern-test`, `local-ai-test`, `phone-server-test`. Not seen: a
    real Gemini quota-out day, the widget v3.31 tap on the phone (the
    install needs the user's tap). Not financial advice.
