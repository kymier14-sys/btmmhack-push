# BTMMHACK

Tools for the BTMM 3x ADR market study. One Android app holds every widget.
One small server runs on the same phone in Termux (a terminal app). Everything
runs natively on your own phone: no computer, no cloud account and no rented
server.

**New here? Go to [Install on your phone](#install-on-your-phone).**

Research tools plus a manual Market / Limit / Stop trade ticket with working
orders and positions on an E8 SIM account (AI Desk TRADE panel Build 2, v3.57).
No live account orders. The NSDQ demo bot (strategy `247utc`) was stopped on
2026-12-28 because its 6-month backtest lost money. The Asia range TYP demo bot
(strategy `asiatyp`, step-2 Asia report box, TYP1/TYP2/TYP3 shorts) runs on the
E8 SIM demo account only; its 6-month test shows a thin edge (TYP3 negative).
Not financial advice.

## Install on your phone

Everything runs on your own Android phone. You do not need a computer.

You need:

- An Android phone with Android 8.0 or newer.
- **Termux**, **Termux:API** and **Termux:Boot** from F-Droid. Do not use the
  Google Play copies: they are old and may not work. Install all three from the
  same source.
- An E8 Markets account and its API key. The server uses the key to read
  candles, charts and your account data. The endpoint is
  `https://trade.e8markets.com/api/mcp`.
- Optional: a Google Gemini API key for the AI features.

### Step 1: Install the helper apps

1. Install **Termux**, **Termux:API** and **Termux:Boot** from F-Droid.
2. Open each app one time.
3. Allow notifications for Termux and Termux:API.
4. Go to Android Settings -> Apps -> Termux -> Battery and select
   **Unrestricted**. Do the same for Termux:API.

Termux:Boot starts the server when the phone starts. You must open Termux:Boot
one time after you install it.

### Step 2: Install the tools in Termux

Open Termux and type these lines one by one:

```sh
pkg update -y && pkg upgrade -y
pkg install -y nodejs-lts git termux-api termux-services
termux-wake-lock
```

Type `node -v` to check Node.js. It should print v20 or newer.

### Step 3: Get the project

```sh
git clone https://github.com/kymier14-sys/btmmhack-push.git ~/btmmhack-push
```

### Step 4: Add your keys

First, make a random UI key:

```sh
node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"
```

Copy the line it prints. Then make the key file. Replace the values with your
own keys:

```sh
mkdir -p ~/btmmhack-server
cat > ~/btmmhack-server/env <<'EOF'
E8_API_KEY=your_e8_key
UI_KEY=your_ui_key
GEMINI_API_KEY=your_gemini_key
EOF
chmod 600 ~/btmmhack-server/env
```

- `E8_API_KEY` (required): your E8 Markets API key (the E8 MCP key).
- `UI_KEY`: the random key from above. It lets you use the edit buttons on the
  web pages from another device. Pages opened on this phone work without it.
- `GEMINI_API_KEY` (optional): remove this line if you do not have a key. All
  widgets and alerts still work without it; only the AI features stay off.
- Keep this file private. Never share it.

### Step 5: Start the phone server

```sh
mkdir -p ~/btmmhack-server/scripts
cp ~/btmmhack-push/alerts/*.mjs ~/btmmhack-server/scripts/
sh ~/btmmhack-push/termux-link/phone/install-phone-server.sh
```

The installer checks the files, runs one E8 test call (up to 90 seconds),
creates the service `btmmhack-server`, and starts it. You can run it again
later.

Check the server:

```sh
curl -s http://127.0.0.1:8787/health
```

Open `http://127.0.0.1:8787/` in the phone browser to see the pages. Your data
is saved in `~/btmmhack-server/kv.json`. The server log is
`~/btmmhack-server/server.log`.

### Step 6: Turn on phone alerts

```sh
mkdir -p ~/btmmhack-alerts
cp ~/btmmhack-push/alerts/termux-client.mjs ~/btmmhack-alerts/
sh ~/btmmhack-push/termux-link/phone/install-alert-client.sh
```

The script creates the service `btmmhack-alertclient` and sends a test
notification. If no notification shows, allow notifications for Termux:API,
and set Termux:API battery to Unrestricted.

### Step 7: Start the services after a reboot

Termux:Boot runs the scripts in `~/.termux/boot/` when the phone starts. Make
the boot script:

```sh
mkdir -p ~/.termux/boot
cat > ~/.termux/boot/btmmhack.sh <<'EOF'
#!/data/data/com.termux/files/usr/bin/sh
export PATH="$PREFIX/bin:$PATH"
export SVDIR="$PREFIX/var/service"
export LOGDIR="$PREFIX/var/log"
termux-wake-lock
exec >> "$HOME/btmmhack-boot.log" 2>&1
if ! pgrep -f runsvdir >/dev/null 2>&1; then
  runsvdir -P "$SVDIR" &
fi
EOF
chmod 700 ~/.termux/boot/btmmhack.sh
```

After a reboot, test the server again with
`curl -s http://127.0.0.1:8787/health`.

### Step 8: Install the app and add widgets

1. On the phone, open the [latest release](https://github.com/kymier14-sys/btmmhack-push/releases/latest)
   and download `BTMMAdrWidget-v3.82.apk`.
   Direct link: [BTMMAdrWidget-v3.82.apk](https://github.com/kymier14-sys/btmmhack-push/releases/latest/download/BTMMAdrWidget-v3.82.apk).
2. Open the file. If Android asks, allow your browser to install unknown apps.
3. Open **BTMM 3x ADR**. Allow notifications. Tap **Start live updates**. This
   keeps the widgets fresh every 30 seconds.
4. For the floating AI Desk button and overlay cards: tap **Open overlay widget
   dashboard** and allow **Display over other apps**.
5. Touch and hold an empty spot on the home screen -> **Widgets** ->
   **BTMM 3x ADR**. Drag the widgets you want. Pair Chart asks for a pair.
6. You can resize widgets down to the mini card (2x2). The Pair Chart widgets
   set the watch list for the dashboard, alerts, tracker and charts (up to 12
   pairs).

### Step 9: Link your E8 account

Open `http://127.0.0.1:8787/trade-plan` in the phone browser. Pick your E8
account from the list. The Trade Plan page and widget then follow that account.

The manual TRADE panel (AI Desk button -> TRADE) places orders only on an E8
SIM (demo) account whose name starts with `SIM-`. Live accounts are blocked.
The trading switch is OFF by default: turn it on in the TRADE panel after you
link a SIM account. Every order needs a confirm tap. The Kill Switch widget
must be ON.

### Optional extras

- **Gemini AI features**: add `GEMINI_API_KEY` to `~/btmmhack-server/env`, then
  restart the server: `export SVDIR="$PREFIX/var/service"; sv restart btmmhack-server`.
- **Offline AI model**: `sh ~/btmmhack-push/termux-link/phone/local-ai-test.sh qwen3.5-0.8b`
  installs llama.cpp, downloads the 0.53 GB Qwen3.5-0.8B model to
  `~/local-ai/models`, and runs a test. The phone needs about 1.5 GB of free
  memory.
- **Research scripts and the Asia TYP demo bot**: separate Python tools in
  `btmm_desk/scripts/`. You do not need them for the app, widgets or alerts.
  See `btmm_desk/README.md`.

### Update later

```sh
cd ~/btmmhack-push
git pull
cp ~/btmmhack-push/alerts/*.mjs ~/btmmhack-server/scripts/
export SVDIR="$PREFIX/var/service"
sv restart btmmhack-server
```

For a new app version, install the new APK from the Releases page. It updates
over the old app.

### If something does not work

| Problem | What to do |
| --- | --- |
| Server does not answer | Run `curl -s http://127.0.0.1:8787/health`. Restart: `export SVDIR="$PREFIX/var/service"; sv restart btmmhack-server`. Read `~/btmmhack-server/server.log`. |
| Widgets are empty or old | The server must run. Open the app and tap **Start live updates**. Tap SYNC on the widget. |
| No phone alerts | Allow notifications for Termux:API. Set its battery to Unrestricted. Test: `node ~/btmmhack-alerts/termux-client.mjs --test`. |
| Stops when the screen is off | Set battery to Unrestricted for Termux and Termux:API. Run `termux-wake-lock`. |
| Services do not start after a reboot | Open Termux:Boot one time. Check that `~/.termux/boot/btmmhack.sh` exists and is executable. Check `~/btmmhack-boot.log`. |
| E8 errors | Check `E8_API_KEY` in `~/btmmhack-server/env` and your internet connection. |

### Keep your phone and data safe

- Never share `~/btmmhack-server/env` or `kv.json`. They hold your API keys and
  account data. They stay on your phone.
- The server listens on port 8787 on all network interfaces by default. Other
  devices on the same Wi-Fi can open the read-only pages (charts, balance,
  positions). Do not use it on public Wi-Fi. Edit buttons from another device
  need your UI key. The TRADE routes accept only the phone itself.
- If you use only this phone, you can make the server local only: add
  `export BTMM_HOST=127.0.0.1` before the `exec node` line in
  `$PREFIX/var/service/btmmhack-server/run`, then restart the service.
- All schedules and page times use Eastern Time (New York). The Termux
  services set this time zone. The Android clock uses the phone time zone: set
  it to Eastern in Android Settings -> Date & time -> Time zone if you want it
  to match.
- This is a research tool. It places no orders on live accounts. Not financial
  advice.

## What is in this repository

| Folder | What it holds |
| --- | --- |
| `android/btmm-adr-widget/` | **The app** (`com.btmmhack.adrwidget`, "BTMM 3x ADR", v3.83). Eight home screen widgets in one app: **3x ADR Dashboard**, **2 Page Dashboard** (alerts / tracker; all copies share one page), **Pair Chart**, **MM Cycle Guide** (next-session schematic projection from the MM Cycle Guide, 15-minute bars; one widget per symbol, picker on add lists the full E8 catalog like Pair Chart, 70 of 71 pairs with data, full + mini card, tap opens `/mm-guide`; v3.63 replaces the removed Pattern Agent widget, floating card and `/pattern` page), **News Releases**, **Trade Plan**, **Kill Switch** (OFF / ON) and **Market Reversals** (v3.77, 4x4: the Market Reversals dashboard matrix SYMBOL | H1 | M15 | H8 for the watch-list pairs from `GET /api/reversals`, built by the phone server from the saved charts with the same Market Reversal rule as the phone alerts; full card shows all pairs, the mini card up to 3 pairs with the strongest cell of each pair, the footer shows the newest Market Reversal alert, tap opens the alerts page, SYNCH refreshes, follows the dark / white theme; read only, no E8 call, no orders). The floating AI Desk button in the same app has a **TRADE** row: Market, Limit and Stop orders, the ORDERS list (working entries, SL / TP; CANCEL) and the POSITIONS list (CLOSE, CLOSE ALL) on the E8 SIM account only (Build 2, v3.57; every action has a confirm sheet, closing also cancels the SL / TP orders, CHECK ORDER on unknown, no auto-retry). Floating overlay tabs have 4 card sizes (Mini, 1x, 2x, 3x) and open when swiped toward the screen center (v3.57). **Hide / Show overlay tabs** (v3.83): the Overlay widgets section in the app gets "Show overlay tabs" and "Hide overlay tabs" buttons (like Show / Hide AI Desk button), and the AI Desk menu gets a HIDE TABS / SHOW TABS row; hiding removes every floating tab and card at once without turning any slot off (pairs, edges, heights, card places and sizes stay saved) and showing brings them all back in the same places; opening the app also brings the tabs back. The Pair Chart full card shows a blue time frame + span line instead of the blue time frame chip (v3.62): tap it on a home-screen card, or slide up / down on a floating overlay Pair Chart card, to cycle H1 / M15 / H8 / M1. The Pair Chart full card has a violet **MM** chip at the right end of the bottom panel; it opens the MM Cycle Guide + Backtest page on the phone server (`/mm-guide`) in the private tabs folder (v3.58, v3.59). The bottom panel also has a blue **MR** chip right of MP 1 (v3.78): one global switch (blue = on, grey = off, default off) for the Market Reversal indicator on all Pair Chart full and mini cards, Candles cards only (H1 / M15 / H8 / M1): trailing grey rectangle, amber SHIFT block with the break close, red / blue SHIFT triangle and yellow RE-TEST dot from the same rule as the Market Reversal alerts; dark / white theme, no orders. An **Open Pages** screen lists all 10 web pages (6 setup steps + 4 extra tools) and opens each in the private tabs folder. Floating screen tabs (edge tabs) of Pair Chart and MM Cycle Guide show a colored live P/L line under the time frame when the active E8 SIM account has an open position on that pair (v3.74, phone server v2.6 `GET /api/open-positions`, read only); tabs for pairs without an open trade and NEWS / PLAN tabs do not change, and the home-screen widget cards do not show P/L. The lock screen card (v3.76, code 98; first test v3.75, user confirmed it works on the phone) shows a small Pair Chart card over the lock screen when the phone is locked and the screen turns on (needs full-screen notifications permission): a transparent card in the top left corner by default, with settings (Overlay widgets > Customize lock card, live preview) for position (9 anchors + X / Y offset), width, text size, corner radius, border, shadow, background opacity and tone, text color, accent dot color, dim behind the card, and what it shows; tap it for the full chart card. Builds with `build.sh` (no Gradle: JDK 17 + Android SDK 34 + build-tools 34.0.0). |
| `android/archive/btmm-bot-widget/` | The old separate "BTMM Bot Status" app (`com.btmmhack.botwidget`, v1.4). Bot project cancelled 2026-12-23; kept for history only. |
| `alerts/` | The **phone server** (Node 24, Termux): `phone_server.mjs` runs the unchanged worker code (`worker.mjs`, `adr_tracker.mjs`, `pair_alerts.mjs`, `reversal_alerts.mjs`, `master_pattern.mjs`, `pair_chart.mjs`, `news_calendar.mjs`, `ui_fx.mjs`, `box_alert.mjs`, `asia_report.mjs`, `trade_plan.mjs`, `pattern_agent.mjs`, `pattern_library.mjs`, `local_ai.mjs`, `trade_panel.mjs`, `trade_manager.mjs`, `ai_desk.mjs`, `mm_backtest.mjs`, `mm_guide_page.mjs`, `mm_playbook_data.mjs`): Pair Chart alerts, 3x ADR tracker, pair charts, news calendar, box paper record, daily Asia report, Trade Plan (a live mirror of the PROP FUNDING TRADE PLAN block of `TradePlan.xlsx`, scaled to the linked E8 balance + automatic E8 trade log), Pattern Agent (`POST /api/pattern/analyze`: one Gemini read of the H1 chart, scan log, grading and weekly coach review), Trade Manager (alerts only) and the AI Desk (overlay tap log + TRADE panel: manual Market / Limit / Stop orders, working orders, cancel and close on the E8 SIM account only, loopback-only routes). Tests: `test.mjs`, `pair-alerts-test.mjs`, `reversal-alerts-test.mjs`, `master-pattern-test.mjs`, `news-test.mjs`, `chart-test.mjs`, `tracker-test.mjs`, `box-test.mjs`, `asia-report-test.mjs`, `trade-plan-test.mjs`, `trade-panel-test.mjs`, `trade-manager-test.mjs`, `desk-test.mjs`, `kill-switch-test.mjs`, `pattern-test.mjs`, `local-ai-test.mjs`, `widget-layout-test.mjs` (no plain `<View>` in widget layouts), `test-e2e.mjs`, `phone-server-test.mjs`. Client for the phone: `termux-client.mjs`. `README.md` is the full build and change log. |
| `termux-link/` | The link between the work machine and the phone (Tailscale + SSH), the phone-side installers (`phone/`) and the upload scripts (`vm/`). `README.md` is the log; `STATUS.txt` the latest state. |
| `btmm_desk/` | The desk: `scripts/` (Python research scripts, 2 Node scripts, 1 Pine indicator; NSDQ box research plus the NSDQ demo bot `nsdq_demo_bot.py` (strategy `247utc`, stopped 2026-12-28) and the Asia range TYP demo bot `asia_typ_demo_bot.py` (strategy `asiatyp`, live on demo), E8 SIM demo only), `out/` (reports and result files), `trades/` (forward-test files), `desk_state.json` (running state and change log), `README.md` (full research log). |
| `shots/` | Screenshots and mock previews used in the docs. |
| `TODO.md` | Standing to-do list: open user requests (newest first), what is blocked and what waits for a user pick. |

## How it works

```
 Android phone (Termux, Node 24)                       Android app (same phone)
 +---------------------------------------------+       +------------------------------+
 | btmmhack-server  (runsv service, port 8787) | <---- | 8 widgets + AdrStatusService |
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

Most users do not need this: install the signed APK from the
[Releases page](https://github.com/kymier14-sys/btmmhack-push/releases/latest).

To build the app yourself:

```sh
bash android/btmm-adr-widget/build.sh
# -> android/btmm-adr-widget/dist/BTMMAdrWidget.apk (signed, v3.83 / versionCode 105)
```

Needs Java 17 and Android SDK platform 34 + build-tools 34.0.0 (default
toolchain folder `/tmp/btmm-toolchain`, override with `BTMM_TOOLCHAIN`).

Files the build needs but this repository does **not** contain (keep them
private):

| File | Use |
| --- | --- |
| `android/btmm-adr-widget/btmm-adr-widget.jks` + `keystore.pass` | Signing key of the app. Keep it to ship updates; never share it. |
| `alerts/ui-key.txt` | UI key for the edit / test-alert / run routes. Uploaded to the phone `env` (never committed). |

## Run the phone server (maintainer SSH upload)

This section is for the maintainer link (work machine to phone over SSH). For
a normal install on your own phone, use
[Install on your phone](#install-on-your-phone).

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
client v1.4: shows the Pair Chart leg A / leg B notifications).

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
node alerts/trade-panel-test.mjs       # AI Desk TRADE panel: gates, order call, reconcile, routes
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
- 2026-12-25 ~12:33 UTC: widget v3.32 / versionCode 54 (APK sha256
  `40f57591...d6b97662`): all 2 Page Dashboard widgets share one saved page
  (`dash_page`, like the global BOX switch): an arrow tap on one widget
  turns every copy to the same page (`Dash.flipPage` + `renderAll`).
  `DashJvmTest`, `PatternJvmTest`, `TradePlanJvmTest` pass; APK on the phone
  (v3.31 kept as backup), install needs a tap. Details in
  `alerts/README.md` (2026-12-25 ~12:33 UTC). Not financial advice.
- 2026-12-25 ~14:56 UTC: widget v3.33 / versionCode 55 (APK sha256
  `8c725713...4de3b223`): Pair Chart BOX double-tap rule: 1 tap = range
  boxes on / off for that card only (own pref `chart_boxes_card_<id>`);
  2 quick taps on the same BOX chip = on / off for all Pair Chart cards
  (all off when every card already shows boxes, else all on; global
  `chart_boxes_on`, per-card settings dropped); a single tap acts after
  0.35 s; mini cards follow the all-cards choice; new cards start with
  boxes on; footer `Boxes off · 1 tap BOX = this card · 2 taps = all
  cards`. New `BoxRule.java` + `BoxJvmTest`; `BoxJvmTest`, `DashJvmTest`,
  `PatternJvmTest` and `TradePlanJvmTest` pass. APK on the phone (v3.32
  kept as backup), install needs a tap. Details in `alerts/README.md`
  (2026-12-25 ~14:56 UTC). Not financial advice.
- 2026-12-25 ~16:45 UTC: weekly coach review local fallback (missing-list
  item 8): while Gemini quota is out the Sunday review runs on
  Qwen3.5-0.8B instead of being skipped; a Gemini 429 quota error on the
  review also runs one local call (`PATTERN_REVIEW_SYSTEM_PROMPT_LOCAL`,
  `PATTERN_REVIEW_LOCAL_SCHEMA` grammar 1-4 lessons of 12-90 chars;
  `PATTERN_REVIEW_LOCAL_RETRY_SEC` 1,800 s wait after a failed local
  review). Saved lessons record `model`; `/pattern` and the log show
  `local:qwen3.5-0.8b` / `[local]`. `pattern-test.mjs` 286 checks,
  `local-ai-test.mjs` and `phone-server-test.mjs` pass; live phone test on
  a KV copy: 48.5 s, 4 usable lessons, model stopped after. Details in
  `alerts/README.md` (2026-12-25 ~16:45 UTC). Not financial advice.
- 2026-12-25 ~17:40 UTC: Pattern Agent AI engine + slow local auto +
  Gemini quota phone alert (missing-list items 9 and 10). `aiMode`: Auto
  (Gemini first, local backup on quota out; default), Gemini only (no
  local backup), Local only (no Gemini calls for Pattern Agent scans);
  `localAuto` (off): one slow background local M15 scan at a time on the
  first 2 pairs, 20 min apart, 18 per ET day, 22:00-07:00 ET, only while
  charging (`termux-battery-status`, cached 60 s), state in
  `pattern_local_auto`, log `[local]`. One `type:"ai"` phone alert per
  quota-out episode (`ai-quota-<quotaAt>`, `ai_state.quotaAlertAt`, muted
  when alerts are off); alert client v1.4. `pattern-test.mjs` 341,
  `local-ai-test.mjs` 64, `phone-server-test.mjs` 86 pass. Phone: deployed
  (server pid 15186, alert client v1.4), alert-client test ok with fake
  notify (no real notification), real local slow auto scan on a KV copy:
  183 s, BTCUSD M15 NONE, model stopped after. Details in
  `alerts/README.md` (2026-12-25 ~17:40 UTC). Not financial advice.
- 2026-12-25 ~18:00 UTC: Pattern Agent trade journal tied to scans
  (user request). KV `pattern_trades` (newest first, max 500): pair,
  time frame, side, entry, stop, target, size, exit, result (OPEN / WIN
  / LOSS / BE / CANCELLED), setup, notes, linked scan id, plus pips, R
  and exit time; validation and pip / R math in `pattern_agent.mjs`.
  GET `/api/pattern/trades`, POST `/api/pattern/trades` (add / update),
  POST `/api/pattern/trades/delete`; `/pattern` gets a "Trade journal:
  real trades" form, tiles and table with edit / delete and a scan
  picker that fills pair, time frame, side and setup. `pattern-test.mjs`
  374, `local-ai-test.mjs` 64, `phone-server-test.mjs` 86 pass. Phone:
  deployed (server pid 3137), KV-copy phone test with the real scan
  SP-1798133402 ok (open, close +40 pips R 2, delete), live
  `/api/pattern/trades` and `/pattern` serve the journal, live KV has 0
  trades. Not viewed in a browser. Details in `alerts/README.md`
  (2026-12-25 ~18:00 UTC). Not financial advice.
- 2026-12-25 ~19:00 UTC: daily Gemini call soft cap (missing-list item
  11). Fixed cap of 400 successful Gemini calls per UTC day
  (`ai_state.geminiCalls` / `day`, no new setting, resets at 00:00 UTC,
  no alert, not `quotaOut`). At the cap: Auto scans pause and ANALYZE,
  weekly review and the slow local auto pass use the local model;
  "Scan enabled now" in Auto starts one slow local M15 scan, in Gemini
  only it is skipped `gemini daily cap reached`; replay returns 429;
  the Asia report skips Gemini and uses the local backup; `/pattern`
  shows `Gemini calls today N/400`, banners and disables replay.
  `pattern-test.mjs` 394, `local-ai-test.mjs` 72, `phone-server-test.mjs`
  86, `asia-report-test.mjs` 115 pass. Phone: deployed (server pid
  28488), KV-copy phone test ok (429, skip, no Gemini call, live
  `geminiCap` 400 / `geminiCapped` false / 19 calls today, live KV
  untouched). Not viewed in a browser. Details in `alerts/README.md`
  (2026-12-25 ~19:00 UTC). Not financial advice.
- 2026-12-25 ~19:36 UTC: **AI Desk widget — first mockups (not built)**
  (missing-list item 4; user go 19:24 UTC). Generator
  `btmm_desk/tools/mock_ai_desk_widget.py` (drawing only, not a phone
  screenshot). `shots/preview_ai_desk_widget_options.png`: 3 layouts of
  the AI Desk widget as a 4x3 card (250x140 dp), like the user's Gemini
  widget picture — A ASK bar + 6 tiles (SCREEN, CHART, CAMERA, GALLERY,
  FILE, LIVE) + live strip; B gradient sparkle pill + big tiles + chips +
  strip; C dark live desk with last tap, thinking bubble, taps ticker and
  Ask / Talk / Screen buttons. `shots/preview_ai_desk_widget_states.png`:
  Option A in 3 live states (idle / thinking / talking). Draft rules: taps
  on BTMMHACK widgets and pages go to a phone tap log (cap 2,000); the AI
  reads them and comments on big changes under the 400 Gemini calls/day
  cap with the local backup; no orders. Waiting for the user: pick A, B or
  C (or mix) and the open points (tiles, tap log, comment timing, engine,
  voice, name). No app, server or phone change. Details in
  `alerts/README.md` (2026-12-25 ~19:36 UTC). Not financial advice.
- 2026-12-25 ~20:01 UTC: **AI Desk — Option B picked; overlay button with
  dashboard sub-menus (mockup only, not built)**. User pick 19:51 UTC:
  Option B, and an overlay screen button instead of a widget: tap it =
  sub-menus of the dashboard options. New
  `btmm_desk/tools/mock_ai_desk_overlay.py` (drawing only) ->
  `shots/preview_ai_desk_overlay_options.png`: the Option B gradient
  sparkle pill floating over any app (needs "Display over other apps")
  and 3 menu layouts — 1 tab panel (AI DESK | DASHBOARDS in one floating
  card), 2 category menu then the list, 3 bottom sheet. Dashboards list
  = the 7 pages: High Low Alerts, Peak Formations, Pattern Agent, Trade
  Plan, News Releases, Asia Report, Box Record. Waiting for the user:
  pick menu option 1, 2 or 3 (or mix) + open points (overlay over other
  apps, list contents, button dock/hide, tap log, comment timing, AI
  engine, voice, name). No app, server or phone change. Details in
  `alerts/README.md` (2026-12-25 ~20:01 UTC). Not financial advice.
- 2026-12-25 ~20:30 UTC: **AI Desk overlay — menu option 2 picked; spec
  written (not built)**. User pick 20:30 UTC: "option two" = category
  menu, then the list: AI DESK and DASHBOARDS rows next to the Option B
  pill; AI DESK opens the Option B tiles card, DASHBOARDS opens the list
  of the 7 pages. Spec: `docs/superpowers/specs/2026-12-25-ai-desk-overlay-design.md`.
  Build 1 (after the user's go): button + Option 2 menu + AI Desk panel
  (ASK, CHART active; other tiles dimmed "soon") + DASHBOARDS panel +
  tap log + 2-minute tick line on big changes + `/desk` chat page +
  live strip; app v3.34. Build 2: SCREEN, CAMERA / GALLERY / FILE,
  VOICE, LIVE. No app, server or phone change. Details in
  `alerts/README.md` (2026-12-25 ~20:30 UTC). Not financial advice.
- 2026-12-28 ~17:10 UTC: **NSDQ demo bot rebuilt — strategy `247utc` (24/7,
  no 100 filter), live on the E8 SIM demo account**. User: take away the
  9:00 a.m. timing window and the 100 level "so I can trade 24/7 with less
  restrictions". The old bot was cancelled 2026-12-23. Four rule versions
  tested on the same 6 months: old rule +458.6 pts (n=95, PF 1.49);
  near-100 24/7 +613.1 pts (n=294, PF 1.18); no filter NY session
  -2,707.4 pts; no filter 24/7 -4,532.3 pts (n=1,352, PF 0.79). User pick:
  "24/7, no 100 filter (as asked)". Rebuilt `btmm_desk/scripts/
  nsdq_demo_bot.py` from scratch: 90-minute UTC boxes (16/day), prior clean
  box High/Low, first closed 5m close above High = BUY / below Low = SELL
  in the next box (bars aligned from box start, slots 0..16), market order
  with SL 80 / TP 20 attached, time exit at box close via
  `e8_position_close`, cost 2 pts; no session window, no 100 filter. Same
  guards (0.10% risk, caps 0.25% / $500 / 1.00 lot, 12 trades per UTC day,
  daily room 2.0 pp, total room 3.0 pp, daily loss -1.0%, market open, NSDQ
  flat, trip wire 3 losses -> `--reset-trip`, orphan scan, one instance
  lock, save before place, one E8 write, no blind retry, `--arm` needed).
  Account SIM-MXVC10Y1F1FC only. **Backtest warning:** live rule 1,372
  trades, 70.2% wins, -3.65 pts/trade, -5,006.7 pts, PF 0.77, all 7 months
  negative (tested rule 1,352 trades, -4,532.3 pts, PF 0.79); SIM forward
  test only. Checks: `--selftest` PASS 84 checks (workspace + phone, both
  replays exact, fake-E8 order flow, guards, trip wire, dry run); phone
  `--check` OK (ACTIVE, $199,408.41, daily room 4.00 pp, total room 5.56
  pp, 0 NSDQ positions, 0 working orders); `--canary --arm` OK (BUY 0.01
  NSDQ order 62d9ebdb filled 27816.24, closed flat, -$0.0485); service
  `btmmhack-nsdqbot` started 17:07:49 UTC (`BOT START strategy=247utc
  mode=ARMED DEMO`). Spec:
  `docs/superpowers/specs/2026-12-28-nsdq-bot-247-design.md`; log
  `~/btmmhack-bot/out/nsdq_bot.log`. Not seen: a live 247utc signal and
  trade. Not financial advice.
- 2026-12-28 ~07:54 UTC: **TRADE panel Build 2 + Floating overlay Build 2
  live (server v2.4, app v3.57, code 79)**. User picked 2A and 3A and asked
  to work on items 1, 2 and 3 together (AI Desk phone test, TRADE panel
  Build 2, Floating overlay Build 2). TRADE panel Build 2: LIMIT / STOP
  orders (type chips + PRICE chip; limit buy below ask, limit sell above
  bid, stop buy above ask, stop sell below bid; SL / TP checked against
  the order price), ORDERS list of working orders (entries, SL, TP) with
  CANCEL, POSITIONS list with CLOSE (whole netting position) and CLOSE
  ALL; every cancel / close has a confirm sheet (KEEP or the red action
  button); closing cancels the `sl-` / `tp-` orders of the position;
  CHECK ORDER on unknown reads E8 only; no auto-retry; server actions
  `cancel`, `close`, `close_all`, `orderType` / `price` on `order`, view
  `working` / `positions` / `actions` (15 s cache), KV `actions[]` audit.
  Floating overlay Build 2: 4th card size Mini (150 x 160 dp, mini card
  layouts) in Edit > Size, and swipe a tab toward the screen center
  (24 dp, mostly sideways) to open its card; vertical drag and Edit >
  Edge stay; horizontal drag across the screen is replaced by the swipe.
  Checks: `trade-panel-test` 314 PASS, all 17 server suites and all 13
  JVM tests pass (`TradePanelJvmTest` 360 checks, `WidgetOverlayJvmTest`
  PASS); build 79 / 3.57, UA 3.57, v2 + v3 signed, APK 357,944 B sha256
  `28d026a04097e847ad049c1e1fd88948b3de9d7bba37b644d435368b1a54d3f1`.
  Phone 07:53 UTC: backups `.bak-trade2` for `trade_panel.mjs` +
  `phone_server.mjs`; uploaded both (sha256 match, `node --check` ok);
  `sv restart btmmhack-server` pid 22775; `/health` v2.4; live loopback
  view: enabled, 17 working SL / TP orders, 1 position (BTCUSD SELL 0.20,
  +454.53), 0 actions, no errors. Phone had app code 78; APK backup
  `.bak-v356`; new APK copied to both phone paths (sha256 match);
  `termux-open` rc 0. Specs:
  `docs/superpowers/specs/2026-12-28-trade-panel-build2-design.md`,
  `docs/superpowers/specs/2026-12-28-overlay-build2-design.md`. Not seen:
  Update tap, all new ticket / ORDERS / POSITIONS / action sheets, Mini
  cards and swipe on the phone screen; no order, cancel or close placed.
  Details in `alerts/README.md` (2026-12-28 07:54 UTC). Not financial
  advice.
- 2026-12-28 ~04:15 UTC: **AI Desk Build 2 live — SCREEN, CAMERA,
  GALLERY, FILE, VOICE, LIVE + Settings screen (server v2.3, app v3.55,
  code 77)**. User: build all six inputs; every first choice (A) is default
  and a Settings screen in the app changes the app. Settings: Answer card
  over the app (A, default) vs `/desk` page (B); Default question + Change
  (A, default) vs default only (B); LIVE Phone speech + Google TTS (A,
  default) vs Gemini Live API voice (B); Tap vibration On (A, default) vs
  Off (B); opened from `Open Settings` and the AI Desk panel `SETTINGS`
  pill. App: all six tiles live; SCREEN asks Android every time and
  captures one frame; CAMERA via `DeskFileProvider`; GALLERY and FILE
  pickers (6 MB max); VOICE via Google speech; preview card (thumbnail or
  file info, default question, CHANGE, CANCEL / SEND) and answer card
  (DONE / OPEN DESK) or `/desk`; pictures downscaled to 1280 px JPEG and
  deleted after use. LIVE: mode A Google speech + TTS; mode B microphone
  PCM16 16 kHz -> `/api/desk/live` -> Gemini Live voice + AudioTrack 24 kHz.
  Server v2.3: attachments (Gemini only, 6 MB, images/PDF inline_data,
  text/CSV 100k chars, default questions, no bytes stored/logged), Gemini
  Live WebSocket call, 10 MB desk body limit, new tap keys. Tests:
  `desk-test`, `phone-server-test`, `pattern-test`, `widget-layout-test`
  and all 13 JVM tests pass (new `DeskSettingsJvmTest`); APK 341,560 B
  sha256 `065ebbd9f9bd71d02fbbcf225a0cdb0b95b0291183a17d1dd81f8a4d82d4ac84`.
  Phone: server files uploaded with `.bak-desk2` backups, server
  restarted pid 29127 (`/health` v2.3, `/desk` 200); APK backup
  `.bak-v354`, new APK copied to both phone paths (hash match), installer
  opened 04:15 UTC. Not seen: Update tap, Settings, the six input flows,
  LIVE, a real Gemini Live call. Spec:
  `docs/superpowers/specs/2026-12-27-ai-desk-build2-design.md`. Details in
  `alerts/README.md` (2026-12-28 04:15 UTC). Not financial advice.
- 2026-12-28 ~04:40 UTC: **AI Desk Build 2 fresh-eyes review — fixes
  (app v3.56, code 78; server v2.3)**. Fixed: Gemini Live setup now sends
  `generationConfig.responseModalities:["AUDIO"]` (not top level);
  `DeskCaptureActivity` saves state so a picker result is not lost on
  re-create; desk cards use their own task affinity so they sit over the
  app the user is in (SCREEN does not capture BTMMHACK); LIVE mode A no
  longer gets stuck if Google TTS fails to start; the question setting
  covers screen, pictures and files, while VOICE always keeps CHANGE to
  fix misheard words; file read/base64 moved off the UI thread; 10 MB
  desk body limit applies only to loopback or valid `x-ui-key`; stale
  `cache/desk/` files older than 24 h are removed and failed JPEG
  writes leave no partial file; `DeskFileProvider` implements `query`
  and honours the open mode; dead code and unused imports removed.
  Checks: `desk-test` (incl. non-loopback live over 200 KB -> 413
  without key, 200 with key), `phone-server-test`, `pattern-test`,
  `widget-layout-test`, all 13 JVM tests pass; build OK, badging 78 /
  3.56, v2 + v3 signed, APK 341,560 B sha256
  `e6b370ae32c9c8f53a49dd29e8a855e6ae0d7115e4b6eecffcb33ca7bde6f18b`.
  Phone: server files `ai_desk.mjs` and `phone_server.mjs` uploaded with
  `.bak-desk2fix` backups (sha256 match), restarted pid 11330 (`/health`
  v2.3, `/desk` 200, GET live 405, empty live POST 400); phone had code
  77 installed; APK backup `.bak-v355`, new APK in both phone paths
  (hash match), installer opened 04:38 UTC. Not seen: v3.56 install,
  Settings, the six tools, LIVE and a real Gemini Live call on the phone.
  Details in `alerts/README.md` (2026-12-28 04:40 UTC). Not financial
  advice.
- 2026-12-27 ~22:20 UTC: **High Low Alerts: "Find a trade setup in 6
  steps" link block removed (web only; server restarted)**. User said no
  links to other pages because the app tabs and Pages screen already
  select pages (reply to 3 drawn options, none built). Removed
  `stepsBlock("home")` from `/` and the unused `stepsBlock` /
  `stepsHelpHtml` + CSS from `alerts/ui_theme.mjs`. The "Step 3 of 6"
  chip and bottom next-step card stay; Menu / sidebar links stay. Tests
  pass; phone files uploaded with backups `.bak-stepblock`, server
  restarted 22:20 UTC, live `/` 200 with the block gone and all 10 pages
  200. Details in `alerts/README.md` (2026-12-27 22:20 UTC). Not
  financial advice.
- 2026-12-27 ~20:00 UTC: **Pages screen in the app (TODO item 12, app
  v3.54, code 76; server unchanged)**. User picked item 12. I chose a
  Pages screen inside the current app (not a separate app). New native
  `PagesActivity` ("Pages"): top bar with Back and `Tabs · N` (opens the
  private tabs folder); intro; "Trade setup · 6 steps" (News Releases,
  Asia Report, High Low Alerts, Peak Formations, Pattern Agent, Trade
  Plan) and "Extra tools" (Box Sweeps, AI Desk, Portfolio, Trade
  Manager); each row has a badge, name, one short line, page path and
  chevron. Tap a row opens that page in `PrivateTabsActivity` (the app's
  private tabs folder), not Chrome. New `Pages.java` data + `PagesJvmTest`
  183 checks; `PrivateTabs` titles for `/portfolio` and `/trade-manager`;
  `PrivateTabsActivity.tabCount`; MainActivity `Open Pages` button + help
  paragraph; manifest entry; `build.sh` 76 / 3.54; UA 3.54. Build OK
  (76 / 3.54, v2 + v3 signature); all 12 JVM tests pass;
  `widget-layout-test` OK. APK sha256
  `36529965e90918fc65a4d1dd877967830f4f6536e0588cea2516eb2d0f152996`;
  phone backups `.bak-v353` in both folders, copies match, installer
  opened 19:58 UTC. Not seen: the Pages screen on the phone. Not financial
  advice.
- 2026-12-27 ~19:40 UTC: **TRADE panel click-through fix (app v3.53, code
  75; server unchanged)**. User report: a tap on the chart outside the
  panel (to move candles from under the buttons) closed the panel and lost
  the order ticket. Fix in `AiDeskService`: in `MODE_TRADE` the overlay
  window now wraps only the panel (`WRAP_CONTENT` × `WRAP_CONTENT`,
  `FLAG_LAYOUT_IN_SCREEN | FLAG_NOT_TOUCH_MODAL`) at the card x / y instead
  of a full-screen transparent window; `positionCard()` moves the window
  when the card size or clamp changes; `onMenuOutsideTap()` never closes
  or cancels the trade panel. Touches outside the panel go to the chart or
  app below (scroll, tap), so the user can pan the chart while the ticket
  stays open. Touches inside the panel stay on the panel. Pair picker, arm
  confirm, confirm and result sheets also keep their state on an outside
  touch; close with the x chip. AI Desk / DASHBOARDS keep the dim and
  tap-outside-to-close. `build.sh` 75 / 3.53, `Api.USER_AGENT` 3.53; all
  11 JVM tests pass (`TradePanelJvmTest` 215 checks); `widget-layout-test`
  OK. APK 308,792 B, sha256
  `481d689796e16bcfacc92e8e272b80406b4e963a032814ad737345d5215766ee`.
  Backups `.bak-v352` in both phone folders; new APK matches on both;
  installer opened 19:38 UTC. Not seen: the update tap and click-through on
  the phone screen. Details in `alerts/README.md` (2026-12-27 ~19:40 UTC).
  Not financial advice.
- 2026-12-27 ~19:15 UTC: **AI Desk TRADE panel — manual market orders on
  the E8 SIM account live (server + app v3.52, code 74)**. User asked for a
  screen overlay trade panel for market orders, then picked the compact
  floating style (solid bid / spread / ask boxes, red SELL / green BUY,
  order details pod + keypad, confirm and result sheets; no outer card, no
  dim). Third row TRADE in the AI Desk menu. New `alerts/trade_panel.mjs`
  (KV `trade_panel`; arm / order / reconcile; one `e8_order_place` call max;
  `clientOrderId` duplicate checks; never auto-retries), `GET/POST
  /api/trade-panel` loopback only (`x-btmm-local: 1`, no page, no UI key),
  `e8Call` optional timeout + error classes, AI Desk tap `which:"trade"`.
  Gates: trading ON, kill switch ON, active SIM account from Trade Plan,
  ACTIVE, no breach, daily room >= 2.00%, watch-list Classic Markets pair,
  lots 0.01..5.00, fresh quote, SL/TP side checks, market open, account name
  match. App: `TradePanel.java`, `TradePanelOverlay.java`, `AiDeskService`
  `MODE_TRADE` (transparent root, 10 s poll with late-reply guard, prefs
  `trade_pair` / `trade_lots`), `AiDeskOverlay` third row, `Api` trade
  calls. `alerts/trade-panel-test.mjs` 162 PASS; all 11 JVM tests pass
  (`TradePanelJvmTest` 215 checks); APK 308,792 B sha256
  `43b380b5e6075137…f21044a1`. Phone live 19:12 UTC: server restarted,
  non-loopback GET 403, loopback view SIM-MXVC10Y1F1FC room 4.00% BTCUSD
  open with a live quote, arm ON/OFF 200 with 0 attempts (no order), AI Desk
  tap label `AI Desk menu · TRADE`. No pending orders, no cancel/close, no
  live accounts. Not seen: the phone screen (ticket, keypad, confirm,
  result), a real SIM fill. Details in `alerts/README.md` (2026-12-27
  ~19:15 UTC). Not financial advice.
- 2026-12-27 ~16:50 UTC: **Trade Manager 4 Lite (item 17) — Option C
  (order checklist + armed plans) live on `/trade-manager`**. New
  `alerts/trade_manager.mjs` + `alerts/trade_manager_page.mjs`; KV key
  `trade_manager`, watcher in block 6c4 of the 2-minute tick, `GET/POST
  /api/trade-manager`, test alert tool `tm`, web menu entry (Extra tools,
  cyan -> blue accent). Alerts only: no orders, no close buttons, no
  spread check, no new E8 calls, no app change.
  `alerts/trade-manager-test.mjs` 188 PASS; existing suites pass;
  `test-e2e.mjs` same 19 pre-existing failures as a baseline copy. Phone
  deployed 16:50 UTC (7 files, sha256 match, `node --check` OK, server +
  alert client restarted, test alert `tm` pushed). Live data today:
  balance $199,124.78, 5 watch pairs (market closed), 0 plans. Shots:
  `shots/preview_trade_manager_page_phone_full.png` (+ `_phone_ticket`,
  `_phone_empty`, `_phone_done`, `_wide`). Details in `alerts/README.md`
  (2026-12-27 16:50 UTC) and `TODO.md` item 17. Not financial advice.
- 2026-12-27 ~16:10 UTC: **Trade Manager 4 Lite (item 17) — user picked
  Option C (checklist + armed plans); design spec written, not built**.
  User: "option c". No answers yet on the open points, so the spec uses
  my calls: plan typed by hand (prices, lots by hand), rule values typed
  per plan (defaults break-even +15 pips, trail from +20 pips, 10-pip
  steps), trigger on the live price (fresh tick; BUY bid / SELL ask; else
  last 1-minute close), web page only first. Spec:
  `docs/superpowers/specs/2026-12-27-trade-manager-design.md`: new page
  `/trade-manager` (Extra tools, cyan -> blue accent), 6-row order
  checklist, ticket form, armed plans with an SL -> TP price track and
  next alert line, phone alert card; new KV key `trade_manager`, watcher
  in the 2-minute tick, test alert tool `tm`, alerts only (no orders).
  Waiting for "go". Details in `alerts/README.md` (2026-12-27 16:10 UTC)
  and `TODO.md` item 17. Not financial advice.
- 2026-12-27 ~06:15 UTC: **Trade Manager 4 Lite (item 17) — three layout
  markups (preview only, not built)**. User: "Let's start on number
  three: Trade Manager 4 Lite (item 17). Draw the layout markups first,
  then I'll pick." From Trade Manager 4 Lite (MT4 utility, product
  21108): TP / SL / entry lines, break even, trailing stop, order
  buttons. BTMMHACK sends no orders, so only the read-only parts are
  drawn. New `btmm_desk/tools/mock_trade_manager_options.py` (drawing
  only) -> `shots/preview_trade_manager_options.png` (1,150 x 3,141; 3
  phone panels at 393 dp + "what can be copied" / "data and limits" /
  "open points" / "if I were picking" boxes): **A On-chart panel**
  (recommended: chart lines entry / stop / target / BE trigger, 3
  tiles, lots / risk / R:R strip, next alert line + 3 stop-move
  switches), **B Ticket + alert ladder** (ticket fields, risk / reward,
  Arm plan, 5-alert ladder Target -> Stop), **C Checklist + armed
  plans** (6-check order checklist, armed plan price track SL -> TP).
  Example plan GBPUSD H1 (balance $199,125 live 05:25 UTC): BUY
  1.26800, SL 1.26600, TP 1.27200, 0.20 lots, BE +15 pips, trail from
  +20 pips. NOT copied: order placement, close buttons, max spread (E8
  read only). No app, server or phone change. Waiting for the user:
  pick A, B, C or a mix + open points (typed plan; lots; rule values;
  live price or closed candles; web page only or also widget lines).
  Details in `alerts/README.md` (2026-12-27 06:15 UTC) and `TODO.md`
  item 17. Not financial advice.
- 2026-12-27 ~05:24 UTC: **Trade Portfolio Dashboard (item 16) — Option B
  (calendar heatmap) live on `/portfolio`**. New page + `/portfolio`
  route + web menu entry (Extra tools), no app or server data change,
  no new E8 calls. Closed P&L calendar (4 ET weeks, tap a day), 3 tiles,
  open trades heatmap, currency exposure from open lots, journal line.
  `alerts/portfolio-test.mjs` 69 PASS; phone deployed 05:24 UTC. Live
  data today: balance $199,125, 0 open, 0 closed, 0 journal (empty
  states). Details in `alerts/README.md` (2026-12-27 05:24 UTC) and
  `TODO.md` item 16. Not financial advice.
- 2026-12-27 ~05:04 UTC: **Trade Portfolio Dashboard (item 16) — user
  picked Option B (calendar heatmap); design spec written, not built**.
  User: "ill pick b. keep it on a new page. yes exposure is okay. web
  menu". New page `/portfolio` on the web menu only (no app change);
  data from the existing `/api/trade-plan` sync + `/api/pattern/trades`
  journal; exposure rule as drafted; spec at
  `docs/superpowers/specs/2026-12-27-trade-portfolio-dashboard-design.md`.
  Waiting for "go". Details in `alerts/README.md` (2026-12-27 05:04 UTC)
  and `TODO.md` item 16. Not financial advice.
- 2026-12-27 ~04:33 UTC: **Trade Portfolio Dashboard (item 16) — three
  layout markups (preview only, not built)**. User: "let's start with
  number two". From the Trade Portfolio Dashboard MT4 utility (product
  132081): closed trade history by day and week, open trades, currency
  exposure, a heatmap of open trades. New
  `btmm_desk/tools/mock_trade_portfolio_options.py` (drawing only) ->
  `shots/preview_trade_portfolio_options.png` (1,150 x 3,202; 3 phone
  panels at 393 dp + "live today" / "data and limits" / "open points" /
  "if I were picking" boxes): **A One scroll** (recommended: 4 tiles, day
  + week closed P&L bars, open trade rows with P&L heat chips, currency
  exposure bars, journal line), **B Calendar heatmap** (closed P&L
  calendar weeks x days, open trade heat tiles, exposure bars), **C
  Three tabs** (Closed | Open | Exposure with the last closed trades
  list). Live data 04:20 UTC: account SIM-MXVC10Y1F1FC, balance and
  equity $199,125, 0 open, 0 closed, journal 0 — the drawings use
  example trades marked EXAMPLE. Data would come from the existing E8
  read-only sync on /trade-plan + the /pattern journal; no close buttons
  (no trade API), no "D" outline (no entry price). No app, server or
  phone change. Waiting for the user: pick A, B, C or a mix + open
  points (new page /portfolio suggested; exposure rule; Mon-Sun ET
  weeks; web menu only or also the app panel). Details in
  `alerts/README.md` (2026-12-27 04:33 UTC) and `TODO.md` item 16. Not
  financial advice.
- 2026-12-27 ~03:50 UTC: **Peak Formations page (/tracker) — Option B
  (scoreboard + day log) built and live**. User picked B ("option b").
  Page CSS + page script only in `alerts/adr_tracker.mjs`; `/api/tracker`
  stays v3, no worker logic, widget or app change. This week (ET): 3
  cycle tiles (peaks, level reaches, Level III + ADR), band-touch bars
  split up (cyan) / down (blue) with 0-touch bands folded into one dim
  line ("No band touches this week." when all are 0), and paper results
  as one tap-for-more row per group (2H best + / worst -, tap = EOD, 1D,
  3D, Back to open; empty groups hidden). Events: filter chips (All, ADR
  touch, Peak, Cycle level, Level III + ADR; counts from the log rows),
  ET day headers with counts, compact rows (time, symbol badge once,
  type badge, one sentence, "Paper R: ..."), tap = full text. The old
  wide week tables and `table.wk` are removed. `alerts/tracker-test.mjs`
  adds 15 page checks (inline scripts parse, DOM stub render, tiles,
  bars, hidden empty groups, chips, ET day groups, filter, keep-open on
  the 20 s refresh); all 84 checks pass. Phone 03:47-03:50 UTC:
  `adr_tracker.mjs` sha256 `9ebca538…4e39c0` (backup `.bak-optionb`),
  restarted (pid 22355), `/health` ok, served `/tracker` HTML hash
  matches local, `/api/tracker` ok v3 38 events 0 errors. Browser check
  on a local snapshot of live data at 393 px and 1280 px: no overflow,
  chips / day groups / taps / filter seen working. Not seen on the phone
  screen yet. Details in `alerts/README.md` (2026-12-27 03:52 UTC). Not
  financial advice.
- 2026-12-26 ~21:38 UTC: **Peak Formations page — four layout markups
  (preview only, not built)**. User 20:05 UTC: "we can do better at
  organizing is the located more presentable give me four markups of what
  we can do" + two phone screenshots of `/tracker` (the This week (ET)
  panel with the paper results table cut on the right and values wrapped;
  Events and paper log with long cards that repeat "BTCUSD (BTCUSD)").
  New `btmm_desk/tools/mock_peak_formations_options.py` (drawing only, live
  `/api/tracker` numbers from the phone ~20:15 UTC) ->
  `shots/preview_peak_formations_options.png` (1,150 x 4,148; NOW + 4
  options on 393 dp phone crops + "what changes" / "open points" /
  "suggested path"): **A Fit & tidy** (same page and order: 5-column band
  table, cycle chips, one line for 3x ADR by pair, paper results as cards
  with 2H / EOD / 1D / 3D across and "best +" / "worst -" rows, clean
  event cards with symbol + type badges and paper chips), **B Scoreboard
  + day log** (week tiles + band bars, one paper row per group with tap
  for more, event filter chips + day headers, compact rows), **C Three
  tabs** (Pairs | This week | Events 38), **D At a glance + open on tap**
  (summary card, sections closed by default, 3 newest events + Show all
  38). No app, server or phone change. Waiting for the user: pick A, B, C,
  D or a mix + open points. Details in `alerts/README.md` (2026-12-26
  21:38 UTC) and `TODO.md`. Not financial advice.
- 2026-12-26 ~19:40 UTC: **Master Pattern box-count chip (app v3.51,
  code 73; server `master_pattern.mjs` keeps 6 boxes)**. User: a chip where
  each tap shows one more Master Pattern box, up to 6, and the 7th tap goes
  back to 1 = the first (oldest) box, "in the order of the oldest Master
  pattern building up to the most recent". New chip right of MP on every
  Pair Chart full card, label `MP 1` to `MP 6` (blue when MP is on, grey
  when off): each tap cycles 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 1. MP 1 = the
  oldest box only, MP 2 = the two oldest boxes, ... MP 6 = up to six boxes
  from the oldest to the newest; a chart with fewer boxes draws all it has.
  One global pref `chart_mp_count` (default 1) for all Pair Chart cards
  (full + mini). Master Pattern keeps the last 6 boxes (was 5) in
  `MasterPattern.java` and `alerts/master_pattern.mjs`; new pure helpers
  `MasterPattern.firstBoxes` / `nextBoxCount` / `boxCount`; full cards draw
  `firstBoxes(detect(...), n)` (orange tag and "sensitive level" label stay
  on the newest shown confirmed box), mini cards draw the first n boxes
  that touch the visible window. Texts: help paragraph `MASTER PATTERN BOX
  COUNT CHIP (v3.51)`, `ChartData.RULES`, `strings.xml`; build 73 / 3.51.
  Checks: `./build.sh` OK (badging 73 / 3.51), all 10 JVM tests pass
  (`MasterPatternJvmTest` + `sixBoxes()`: 6 kept, `firstBoxes` oldest
  first, `nextBoxCount` 6 -> 1), `master-pattern-test` all checks passed,
  `widget-layout-test` 21 layouts 0 bad. APK 280,120 B, sha256
  `b27324c5…347e48a5` in both phone folders. Server 19:38 UTC:
  `master_pattern.mjs` updated (sha256 `e202593d…7503c4b`, backup
  `master_pattern.mjs.bak-v351`), server restarted (pid 5758), `/health`
  ok, tick ok (alerts 57). Phone was on code 72 (user had installed
  v3.50); backups `BTMMAdrWidget-v3.50-code72.bak`, installer opened
  19:39 UTC; installed app still code 72 until you tap Update. Not seen on
  the phone yet: the install and the `MP n` chip. Details in
  `alerts/README.md` (2026-12-26 19:40 UTC) and `TODO.md` item 6. Not
  financial advice.
- 2026-12-26 ~19:19 UTC: **Mini Pair Chart cards draw candles (app
  v3.50, code 72; server unchanged)**. User: "the mini chart cards must
  show candles and it must be optimized". All four mini renderers (H1, M15,
  H8, M1) now draw candlesticks instead of the single close-price line: wick
  + body per candle, blue up / red down like the full cards. Optimized for
  the small card: only the newest candle slots that fit are drawn (target
  slot 2.6 dp, kept 12 to 48 candles: about 25 on a 1x1 card, 48 on a 2x2
  card), the price range uses the visible candles only, the gold band and
  the Master Pattern box are clipped to the visible window, the range is
  the visible tail only, and the candles use two reused paints with float
  rects (no Path, no RectF per candle, 1 px minimum body and wick). New
  pure helpers `ChartDraw.miniCandleSlots` / `miniFirstSlot`, new
  `test/MiniCandlesJvmTest.java`; help text `MINI CHART CANDLES (v3.50)`;
  build 72 / 3.50. Checks: `./build.sh` OK (badging 72 / 3.50), all 10 JVM
  tests pass, `widget-layout-test` 21 layouts 0 bad. APK 280,120 B, sha256
  `47345e53…ba6aaa1` in both phone folders. Phone was on code 71 (user had
  installed v3.49); backups `BTMMAdrWidget-v3.49-code71.bak`, installer
  opened 19:19 UTC; installed app still code 71 until you tap Update. Not
  seen on the phone yet: the install and the mini candles (H1 / M15 / H8 /
  M1). Details in `alerts/README.md` (2026-12-26 19:19 UTC) and `TODO.md`
  item 6. Not financial advice.
- 2026-12-26 ~18:55 UTC: **Market Reversal Alerts + Master Pattern
  everywhere live (app v3.49, code 71; phone server code v2.2)**. User
  picks (~18:15 UTC): Market Reversal option A (SHIFT + RE-TEST), watch-list
  pairs on H1 + M15 + H8, lookback 5 bars; Master Pattern mini card look M3
  (grey box + orange dot on the right edge at the sensitive level, no line,
  no text), Pattern Agent card P1 (new MP cell after RECORD), both MP alert
  kinds, and ONE global MP switch for all Pair Chart cards (`chart_mp_on`).
  App: `ChartDraw.renderMini(..., boxes, mp)` draws look M3 on the mini H1 /
  M15 / H8 / M1 cards; the MP chip on any full Pair Chart card now turns
  Master Pattern on / off for every Pair Chart card (old `chart_mp_<id>`
  keys ignored); Pattern Agent card gets the `MP` column (orange confirmed
  sensitive level on dark brown, grey `—` when none) from the same MP rules
  on the card pair + TF (last 72 closed candles); `MasterPattern.mpLevel`,
  `PatternData.tfSec` / `closed72`, new `MasterPatternJvmTest`; build 71 /
  3.49. Server: new `alerts/reversal_alerts.mjs` (type `rev`, state
  `st.revAlerts`) and `alerts/master_pattern.mjs` (type `mp`, state
  `st.mpAlerts`), worker blocks after the pair alerts, test-alert tools
  `rev` and `mp`, client + `/` page accept both types; both muted by alerts
  OFF / kill switch OFF only; new `reversal-alerts-test.mjs` 51 PASS,
  `master-pattern-test.mjs` 51 PASS, `phone-server-test.mjs` 90 PASS; all
  other server tests pass except two existing `test-e2e.mjs` checks (not
  from this change). Checks: `./build.sh` OK (71 / 3.49), all 9 JVM tests
  pass, `widget-layout-test` 21 layouts 0 bad. APK 280,120 B, sha256
  `1f5218c5…4e3121b5` in both phone folders, backups
  `BTMMAdrWidget-v3.48-code70.bak`, installer opened 18:56 UTC; installed
  app still code 70 until you tap Update. Server deployed 18:55 UTC: 6 files
  uploaded sha256 match, both services restarted, `/health` ok, state has
  `revAlerts` and `mpAlerts`, test alerts `rev` + `mp` pushed to the phone
  (alert client log shows all 4). Not seen on the phone yet: the install,
  the M3 mini-card drawing, the MP cell layout, the global MP chip, the
  test notifications in the shade. Specs:
  `docs/superpowers/specs/2026-12-26-market-reversal-alerts-design.md`,
  `docs/superpowers/specs/2026-12-26-master-pattern-everywhere-design.md`;
  details in `alerts/README.md` (2026-12-26 18:55 UTC), `TODO.md` items 6
  and 15. Not financial advice.
- 2026-12-26 ~17:32 UTC: **Market Reversal Alerts (item 15) — rule + 3
  options for the phone alerts (preview only, not built)**. User 17:15 UTC:
  "do the market reversal alerts" (item 2 of the "what's next" list). New
  `btmm_desk/tools/mock_market_reversal_options.py` (drawing only) ->
  `shots/preview_market_reversal_options.png` (1,352 x 2,071; drawing, not
  a phone screenshot): the rule on one sample GBP/USD H1 chart (61 bars) —
  a grey rectangle trails on the last down candle at each new high, a close
  below it = SHIFT SHORT (orange block), a return into the block + close
  below the break close = RE-TEST SHORT, then the mirror LONG case — and 3
  options: **A** SHIFT + RE-TEST (recommended, 2 notifications per
  reversal), **B** SHIFT only, **C** RE-TEST only. In all options: phone
  alert type `rev`, title `Market Reversal · GBPUSD H1`, watch-list pairs
  on H1 + M15 + H8, closed candles only, muted when alerts are OFF or the
  kill switch is OFF, test route `POST /api/test-alert {"tool":"rev"}`;
  server only (new `alerts/reversal_alerts.mjs`), no chart drawing on the
  cards. Spec:
  `docs/superpowers/specs/2026-12-26-market-reversal-alerts-design.md`;
  waiting for the pick (A, B or C) and the go. No app, server or phone
  change. Details in `alerts/README.md` (2026-12-26 17:32 UTC) and
  `TODO.md` item 15. Not financial advice.
- 2026-12-26 ~16:39 UTC: **Master Pattern on more cards + Master Pattern
  alerts — 3 + 3 options (preview only, not built)**. User picked item 3 of
  the "what's next" list (missing-list item 6): Master Pattern on the mini
  Pair Chart cards and the Pattern Agent card, plus Master Pattern alerts.
  New `btmm_desk/tools/mock_master_everywhere.py` (drawing only) ->
  `shots/preview_master_pattern_everywhere_options.png` (1,352 x 2,259;
  drawing, not a phone screenshot). Mini Pair Chart card (160 x 166 dp and
  1x1): **M1** grey box + orange sensitive line + right-edge dot
  (suggested), **M2** + leg dots, **M3** box + right-edge dot only; MP
  follows that widget's MP chip, no text. Pattern Agent card (table card,
  no chart since v3.24): **P1** new MP cell after RECORD (suggested), **P2**
  MP strip above NOTE, **P3** orange MP pill in the header; value from the
  same MP rules on the card's pair + time frame (last 72 closed candles).
  Alerts (new `alerts/master_pattern.mjs`, type `mp`): watch-list pairs on
  H1 + M15 + H8, closed candles only; box confirmed once per box + back at
  the sensitive level once per box after confirmation; muted when alerts
  are OFF or the kill switch is OFF; test route `POST /api/test-alert
  {"tool":"mp"}`; no arrows. Spec:
  `docs/superpowers/specs/2026-12-26-master-pattern-everywhere-design.md`;
  waiting for the picks (M, P, alert kinds) and the go. No app, server or
  phone change. Details in `alerts/README.md` (2026-12-26 16:39 UTC) and
  `TODO.md` item 6. Not financial advice.
- 2026-12-26 ~14:47 UTC: **Overlay DASHBOARDS panel — Option B grouped
  tiles live (app v3.48, code 70; server unchanged)**. User picked Option B
  from the 12:54 UTC preview. The 8 dashed rows with paths are replaced by
  2 columns of 54 dp tiles in 3 groups with small labels: TRADING (High Low
  Alerts, Peak Formations, Pattern Agent, Trade Plan), BRIEFING (News
  Releases, Asia Report), RECORDS & TOOLS (Box Record, Overlay widgets).
  Each tile has a 24 dp colored badge (2-letter code HL / PF / PA / TP / NR
  / AR / BR; white 4-square icon for Overlay widgets) and the page name at
  10 sp; no paths, no dots, no chevrons. Header right text is `8 tools`.
  Same 8 destinations, tap = open as before, BACK, live strip, disclaimer,
  button, 2-row menu and AI Desk panel unchanged. Card is about 250 x 393
  dp (was 499 dp, 44 % of the screen instead of 56 %). Pure helpers in
  `AiDesk` (`DASH_IDS`, `DASH_CODES`, `DASH_GROUP_NAMES`, `DASH_GROUPS`,
  `dash*`), panel in `AiDeskOverlay.buildDashPanel` + `dashTile`, help
  paragraph `DASHBOARDS PANEL (v3.48)`. Tests: all 8 JVM tests pass
  (`AiDeskJvmTest` +35 checks), `widget-layout-test` 21 layouts 0 bad.
  APK sha256 `260b5282…3a06fe3` in both phone folders, backups
  `BTMMAdrWidget-v3.47-code69.bak`, installer opened 14:47 UTC; installed
  app still code 69 until you tap Update. Not seen on the phone yet. Spec:
  `docs/superpowers/specs/2026-12-26-overlay-dash-grouped-tiles-design.md`;
  details in `alerts/README.md` (2026-12-26 14:47 UTC) and `TODO.md` item
  22. Not financial advice.
- 2026-12-26 ~12:54 UTC: **Overlay DASHBOARDS panel — layout examples
  (preview only, not built)**. User 12:45 UTC: "the layout needs to be well
  better organized please demonstrate some examples on what you can do" +
  a screenshot of the v3.47 DASHBOARDS panel (8 tall rows with a dot +
  path, about 250 x 499 dp, 56% of the screen). New
  `btmm_desk/tools/mock_overlay_layout_options.py` (drawing only) ->
  `shots/preview_overlay_dashboard_layouts.png` (1,090 x 2,494): NOW + 3
  options on 300 dp screen crops — A 2-column tile grid (colored 2-letter
  code badge + name, no paths; 250 x 339 dp), B grouped tiles with
  TRADING / BRIEFING / RECORDS & TOOLS labels (250 x 393 dp), C LAST
  OPENED quick row + 3-column grid (250 x 353 dp; saves the last page in
  prefs `desk_last_page`). Same 8 destinations, dark navy style, live
  strip, disclaimer; plain Android layouts; no app, server or phone
  change. Waiting for the user: pick A, B, C or a mix + open points (card
  width, code badges vs drawn icons, group names, keep LAST OPENED).
  Details in `alerts/README.md` (2026-12-26 ~12:54 UTC) and `TODO.md`
  item 22. Not financial advice.
- 2026-12-26 ~11:02 UTC: **widget pages open in the app's Private tabs folder
instead of Chrome; app v3.47 (code 69) APK on the phone — tap Update**.
Chrome does not let other apps open Incognito tabs or create Chrome tab
groups (checked in Chromium source: the incognito extra is ignored from
other apps, tab group intents are internal), so the app keeps its own private
browser: `PrivateTabsActivity` (singleTask, no recents entry) with a WebView
and a folder list of tabs (one tab per URL). Every widget tap (`OpenActivity`),
overlay card tap, AI Desk page / ASK / CHART tile (`AiDeskService.openUrl`) and
alert notification tap now opens there, so no Chrome tab is added. Top bar
`Tabs · N` shows the folder list (tap a row = open, `✕` = close one tab);
`Clear all` (top bar, red) deletes the whole folder in one tap and clears
cookies, cache, history, localStorage and form data; the next page tap
starts the folder again. Folder list (URL + title) is saved in prefs
`ptabs_json` and removed when empty; logs `ptabs open/nav/close/clear`. Pure
model `PrivateTabs` (MAX_TABS 50, addOrFocus, retarget merge, JSON); new
`PrivateTabsJvmTest` 114 checks; all 8 JVM tests pass; `widget-layout-test`
21 layouts 0 bad, 7 widget infos 0 bad. `OpenActivity.pending` no longer
clears the task. `MainActivity` button `Open private tabs (folder)` + help
text. Server unchanged. APK 271,850 bytes, sha256
`f8620b67d5367ae3ed6f3045ff8e75e86ce0bff6b35576ca9f266662a2b3bf86`, backups
`BTMMAdrWidget-v3.46-code68.bak` (phone was on code 68), installer opened
11:02 UTC; installed app still code 68 until the user taps Update. Not seen
yet: the install, the private tabs screen, the folder list, Clear all, the
WebView pages. Spec:
`docs/superpowers/specs/2026-12-26-private-tabs-folder-design.md`; details in
`TODO.md` item 21. Not financial advice.
- 2026-12-26 ~10:30 UTC: **every widget resizes down to a 2x2 square; overlay
tabs drag to a trash bin; app v3.46 (code 68) APK on the phone — tap
Update**. 3x ADR dashboard, 2 Page Dashboard (peaks), Trade Plan and Kill
Switch now have minResize 40 x 40 dp plus a mini card (`widget_adr_mini`,
`widget_dash_mini`, `widget_trade_plan_mini`, `widget_kill_switch_mini` and
row layouts) shown below their old full-card minimum; Pair Chart, News and
Pattern Agent already went to 1x1. Future widgets: the rule (minResize <=
110 dp both ways, resizeMode horizontal|vertical, `widget_X_mini.xml` beside
`widget_X.xml`) is checked by `alerts/widget-layout-test.mjs` (21 layouts 0
bad; 7 widget infos 0 bad). Overlay: while a tab is dragged a red trash bin
shows at the bottom center; drop the tab on it to delete it at once (same
as Delete in the dashboard, `deleteSlot`); `WidgetOverlay.trashBox` /
`trashHit`, `WidgetOverlayService` trash view + logs `ov.trash show` /
`drop`. Tests: 7 JVM tests pass (KillSwitch 109, Dash/TradePlan/WidgetOverlay
checks added). Server unchanged. APK 263,658 bytes, sha256
`d803a95b…c4b198771` (full `d803a95b2a386f64705fee36aa0ab4dc3679d279808c38358368535c4b198771`), backups
`BTMMAdrWidget-v3.45-code67.bak` (phone was on code 67), installer opened
10:30 UTC; installed app still code 67 until the user taps Update. Not seen
yet: the 2x2 mini cards on the screen, the trash bin during a real drag.
Spec: `docs/superpowers/specs/2026-12-26-widget-2x2-and-overlay-trash-design.md`;
details in `TODO.md` item 20. Not financial advice.
- 2026-12-26 ~10:08 UTC: **High/Low Break widget removed from the app;
  app v3.45 (code 67) APK on the phone — tap Update**. Deleted
  `HlWidgetProvider.java`, `HlData.java`, `HlChartDraw.java`,
  `res/xml/hl_widget_info.xml`, the manifest receiver and the
  `hl_widget_label` / `hl_widget_desc` strings. Floating overlay kind `hl`
  removed (4 kinds now: Pair Chart, Pattern Agent, News Releases, Trade
  Plan; an old saved `hl` tab reads as Pair Chart). Removed `Api.currentHl`,
  HL hooks in `ChartWidgetProvider` / `ChartConfigActivity` /
  `AdrStatusService` / `BootReceiver` / `OverlayDashboardActivity` /
  `WidgetOverlayService`, the `hl5` / `hlFrom` fields in the saved chart
  copy (`ChartData`), and the HL status line + help text in `MainActivity`.
  Server unchanged (`/api/charts` still serves `hl5` / `hlFrom`). Tests: 7
  JVM tests pass (`WidgetOverlayJvmTest` updated for 4 kinds),
  `widget-layout-test` 14 files 0 bad. APK 250,802 bytes, sha256
  `ac0a8874…e36627`, backups `BTMMAdrWidget-v3.44-code66.bak`, installer
  opened 10:08 UTC; installed app still code 65 until the user taps Update.
  On update Android removes the home-screen High/Low Break widget. Spec:
  `docs/superpowers/specs/2026-12-26-remove-hl-break-widget-design.md`;
  details in `TODO.md` item 19. Not financial advice.
- 2026-12-26 ~09:56 UTC: **OFF / ON kill-switch widget built and deployed
  (server live on the phone, app v3.44 code 66 APK on the phone — tap
  Update, then add the Kill Switch widget 4×2)**. New
  `alerts/kill_switch.mjs` + `GET/POST /api/kill-switch` (POST loopback
  only, home screen widget only); OFF snapshots the alert switch mix,
  turns the 3 alert switches off, stops a running local model job, pauses
  Pattern Agent scans / weekly review / grading, AI Desk 2-min line + ASK,
  Asia report AI job; every manual AI tap answers 409 "Kill switch is OFF:
  turn it ON on the home screen widget."; ON puts the snapshot back. Pages
  `/pattern` and `/desk` show an OFF banner and disable their AI buttons;
  home switch cards disabled. Live check on the phone: OFF -> 409 gates ->
  ON restored 3/3, KV + log lines correct. Tests: `kill-switch-test.mjs`
  103, all existing server suites, `KillSwitchJvmTest` 98, 6 JVM tests,
  `widget-layout-test` 14 files 0 bad. APK sha256 `a215659e…552d94a`,
  backups `BTMMAdrWidget-v3.43-code65.bak`, installer opened. Not seen yet:
  the card on the home screen, a real widget tap. Spec + build log:
  `docs/superpowers/specs/2026-12-26-kill-switch-widget-design.md`; details
  in `TODO.md` item 14. Not financial advice.
- 2026-12-26 ~09:40 UTC: **OFF / ON kill-switch widget — option B picked;
  spec written (not built yet)**. User picks 09:15 UTC: white status card
  B (4×2); ON puts back what was on before OFF; two taps on the widget for
  OFF (5 s confirm), ON is one tap; OFF also pauses the AI Desk 2-minute
  line, the weekly coach review and the daily Asia report AI job; manual
  AI taps (ANALYZE, ASK, Scan enabled now, Replay) are blocked while OFF;
  home screen widget only. Spec:
  `docs/superpowers/specs/2026-12-26-kill-switch-widget-design.md` — new
  `alerts/kill_switch.mjs` + `GET/POST /api/kill-switch`, gates in
  worker / pattern_agent / ai_desk / asia_report / local_ai, page banners;
  app v3.44 (code 66) new Kill Switch widget (provider, layout, drawables,
  `KillSwitch` helper, JVM test). No app, server or phone change yet.
  Details in `TODO.md` item 14. Not financial advice.
- 2026-12-26 ~09:00 UTC: **OFF / ON kill-switch widget: 3 look options
  (drawing only, TODO item 14)** — user picked item 14 as the next build:
  one home screen widget with two large buttons side by side, OFF (red)
  and ON (green). Preview
  `shots/preview_kill_switch_widget_options.png` (generator
  `btmm_desk/tools/mock_kill_switch_options.py`): each look is shown ON
  and after tapping OFF on a fake home screen: A dark control bar 4×1
  (250×76 dp), B white status card 4×2 (250×132 dp) with status rows
  (alerts, Pattern autos, local AI), C two big round buttons 2×2
  (164×164 dp). Draft OFF: the 3 alert switches off (check keeps
  running, phone quiet), Pattern Agent auto scans paused + slow local auto
  off, a running local AI job stopped; one shared state; no orders can be
  closed (no trade API). Nothing built; waiting for your pick (A/B/C) and
  the open points in `TODO.md` item 14. Not financial advice.
- 2026-12-26 ~03:15 UTC: **Web pages: 6-step flow, info icons, bot stop
  loss 27-30 pips (max 40)** — user: a beginner is overwhelmed -> hide the
  explanations behind an eye / info icon; arrange the pages as step 1 to
  the final step to find a trade setup; Box and AI Desk are extra tools;
  bot stop loss 27-30 pips, highest 40. All 8 pages: "What this means" is
  a pill button under the sub line and section legends / notes are round
  info buttons next to headings; text opens in one popup (backdrop or
  Escape closes). Steps: 1 News `/news` -> 2 Asia Report `/asia` -> 3 High
  Low `/` -> 4 Tracker `/tracker` -> 5 Pattern Agent `/pattern` -> 6 Trade
  Plan `/trade-plan`; Extra tools: Box `/box`, AI Desk `/desk`. Each page
  has a "Step N of 6" (or "Extra tool") chip and a next-step card;
  sidebar / Menu has two groups (numbered steps + extra tools); home has
  a 6-step map. `pattern_agent.mjs`: brief `slMinPips 27 / slBestMaxPips
  30 / slMaxPips 40`, both prompts demand a stop 27-30 pips from live (max
  40, wider -> bias NONE, overrides shape stop words), and the answer
  check rejects stops under 27 or over 40 (one retry, no clamp). All
  tests pass; phone files uploaded (backups `.bak-info`), server restarted
  03:14:34 UTC -> pid 16924; all 8 pages + APIs HTTP 200. Popups not seen
  on the phone yet; no live AI scan yet (`pattern_bot.pairs` empty).
  Details in `alerts/README.md` (2026-12-26 03:14 UTC). Not financial
  advice.
- 2026-12-26 ~02:25 UTC: **Web pages redesign live** — all 8 server pages
  (/, /tracker, /asia, /box, /news, /pattern, /trade-plan, /desk) now share
  one dark violet theme from the user's design photos and one app shell:
  sidebar with icons + 8 links on wide screens, top bar with a Menu button
  on phones. Each page has its own accent colour (Home violet->pink,
  Tracker blue->cyan, Asia teal->green, Box Sweeps fuchsia->orange, News
  sky->indigo, Pattern pink->amber, Trade Plan green->lime, AI Desk
  violet->cyan). New `alerts/ui_theme.mjs` (theme, shell, ring/tile/bar
  helpers); each page has a 4-tile stat row (ring charts for %), plain
  English at 8th grade level, a "What this means" card and "Research only.
  No orders. Not financial advice." No API, data or route change; app
  unchanged. All page tests pass (widget-chips-test.mjs has 4 old failures
  not from this change). Phone files uploaded (backups `.bak-webred`),
  server restarted 02:24:50 UTC -> pid 26708; all 8 pages HTTP 200.
  Look not seen on the phone yet. Details in `alerts/README.md` (2026-12-26
  02:25 UTC). Not financial advice.
- 2026-12-26 ~01:30 UTC: **Bulk add tabs + AI Desk button look live (app
  v3.43, code 65)** — user: adding tabs one by one is troublesome → bulk
  selection; and the AI Desk overlay button should show the BTMM logo in
  white, say "BTMM Desk", plus a very small slow radar / breathing dot.
  Both designs got "go for both" → one build. Bulk add (Overlay
  widgets > Add widget > Pair Chart / High/Low Break / Pattern Agent):
  type buttons with ✓, pair list with ✓ selection (12-pair watch-list
  limit enforced, "N selected · M tabs free · K of 12 pairs"), Done — add
  N tabs → `WidgetOverlay.bulkPlan` (picked order, free slots, watch-list
  budget, skips counted) → one tab per pair on `lastTabSide` (right edge
  when none), defaults Chart H1 / HL H1 / Pattern M15, size 2x; Diag
  `ov.dash: bulk kind=<k> added=<n> skipped=<m> slots=...`; news /
  trade plan unchanged. AI Desk button: BTMM logo in white (new
  `ic_desk_logo_white.xml`, no badge), text "BTMM" / "Desk", tiny white
  dot (1.6 dp) at the top-left corner with a faint ring growing 1.6 ->
  5.5 dp and fading, dot alpha 0.62 <-> 1.0, cycle 6 s, redraw every
  40 ms while attached; same gradient, size, dock, dim, tap, drag. App
  only; server unchanged. Build ok; all 6 JVM tests pass (new bulkPlan
  cases). APK 245,468 B, sha256 `c53aec23aba4586…`; backups `.bak-v342`;
  copies match; installer opened 01:30 UTC. Runtime and look not seen on
  the phone yet. Details in `alerts/README.md` (2026-12-26 ~01:30 UTC).
  Not financial advice.
- 2026-12-26 ~01:04 UTC: **Overlay card content + tab switch fix live
  (app v3.42, code 64)** — user: drag "was perfect", but "when I go to
  touch another tab it cancels out that tab or like it closes that pair".
  Log on v3.41: placeholder card for slot 0 drags and stays (`ov.drop:
  slot=0 ...` ×5), but `ov.rv: req slot=0` never led to `ov.rv: slot=0` /
  `ov.apply` (silent failure on the Intent/RemoteViews path); 00:54:08
  add slot=1 worked (`ov.rv: slot=1`, `ov.apply: slot=1 ok`); 00:54:14
  slot 0 again placeholder; 00:54:20 `ov.dash: del slot=1`, `del slot=0`
  (no overlay tab on now). Also: the card's full-screen dim sits above
  the older tab windows, so tapping another tab closed the card. Now:
  `deliver` posts the RV straight to the running service (`inst.main` →
  `onRv`), Intent only as fallback, silent paths log `ov.rv skip|FAIL|null`;
  `CardRoot.onTouchEvent` + `tabAt`: dim tap on a tab opens that tab's
  card, elsewhere closes. App only; server unchanged. Build ok; all 6 JVM
  tests pass. APK 241,291 B, sha256 `593e19ef92fcf30…`; backups
  `.bak-v341`; copies match; installer opened 01:04 UTC. Runtime not seen
  on the phone yet. Adding a tab does not resize or minimize other cards
  (each tab keeps its spot and 1x/2x/3x size; only the edge tabs rearrange
  to fit). Details in `alerts/README.md` (2026-12-26 ~01:04 UTC). Not
  financial advice.
- 2026-12-26 ~00:49 UTC: **Floating card drag + card content fix live
  (app v3.41, code 63)** — user sent a YouTube short (recorded on v3.38:
  card jumps back to its tab edge) + "when I drag it and it doesn't stay
  anywhere". Log on v3.40: AI Desk menu card is back (`desk.open: cat
  kids=1 525x416@450,849` at 19:37:51 ET ✓), `ov.open: slot=0 rv=no` at
  19:37:53 ET and nothing after: boot render of slot 0 came before the
  overlay service ran → RV dropped; `renderAll` skips unchanged signature
  → card stuck on the built "Loading ..." placeholder, which also could
  not be dragged. Now: `requestSlotRender` forces one slot's widget card
  (chart/hl/pattern `renderOne`, news/tradeplan `renderAll`) when the
  opened slot has no RV; built placeholder is draggable + its refresh
  forces the render; RV updates during a drag are deferred (`rvPending`)
  and applied after the drop; CANCEL during a drag saves the spot; Diag
  `ov.rv req|pending`, `ov.drop slot=<s> x,y dp=dx,dy`, `ov.drop
  cancel`. App only; server unchanged. Build ok; all 6 JVM tests pass. APK
  237,195 B, sha256 `80274da44d467fd2…`; backups `.bak-v340`; copies
  match; installer opened 00:49 UTC. Runtime not seen on the phone yet.
  Details in `alerts/README.md` (2026-12-26 ~00:49 UTC). Not financial
  advice.
- 2026-12-26 ~00:12 UTC: **AI Desk menu blank fix live (app v3.40, code
  62; brings v3.39 too)** — user 23:43 UTC: "the AI desk widget I mean
  screen overlay still shows a black gray area again"; asked with options
  the user picked "only a dark see-through screen; no AI DESK / DASHBOARDS
  card" (phone still on v3.38). Tap log: since the v3.38 install every AI
  Desk use is `button` → `close` 1 s later, 10 times; before the install
  the menu worked. APK bytecode diff v3.37 vs v3.38: the AI Desk menu code
  is unchanged (only `onPage` / `buildDashPanel` / `isAppPage` differ) →
  top suspect: the menu view was reused and re-added to the WindowManager
  across opens. Now: fresh `MenuRoot` + `cardHolder` on every open,
  `closeMenu` nulls both, a built-in fallback card if the menu card fails
  or is empty, Diag `desk.open`, `desk.laid BAD`, `desk.card FAIL|EMPTY`,
  `desk.menu FAIL`, `desk.pos FAIL`; `Diag` MAX 60 → 300 lines per app
  process (the log was blind: 60 reached 23:44:35 UTC). App only; server
  unchanged. Build ok; all 6 JVM tests pass. APK 237,195 B, sha256
  `ed3e052451f91be…`; old staged APK saved as `.bak-v339`; copies match;
  installer opened 00:12 UTC. Runtime not seen on the phone yet. Details
  in `alerts/README.md` (2026-12-26 ~00:12 UTC). Not financial advice.
- 2026-12-25 ~23:34 UTC: **Free-floating card, auto-fit tabs, 1x/2x/3x
  size live (app v3.39)** — the card now stays where you drop it and
  remembers its spot per tab (`ov_cx{i}`, `ov_cy{i}`); close by dim tap,
  Back, or drag onto the tab; Edit gets **Reset card position** and
  **Size: 1x small / 2x medium (today) / 3x large** (`ov_scale{i}`, card
  widths 260 / 320 / screen − 16 dp); tabs with no dragged position fit
  their edge (`fitY`: 72 dp stack, then touching, then even spread;
  about 12 per edge). App only; server unchanged. Build ok;
  `WidgetOverlayJvmTest` (+60 checks) and the 5 other JVM tests pass. APK
  237,195 B, sha256 `134c4f5e6ca5d1f4…`; old APK backed up as `.bak-v338`;
  copies match; installer opened 23:34 UTC. Runtime not seen on the phone
  yet. Details in `alerts/README.md` (2026-12-25 ~23:34 UTC). Not
  financial advice.
- 2026-12-25 ~23:26 UTC: **Free-floating card + auto-fit tabs + 1x/2x/3x
  size (v3.39) — design only, waiting for go** (user 23:20 UTC: the card
  snaps back after a drag / opens at a fixed spot; more pairs should
  auto-adjust to the screen size; want a 3x / 2x / 1x size scale). Plan:
  card stays where dropped and its spot is saved per tab (`ov_cx{i}`,
  `ov_cy{i}`), close by dim tap / Back / drag onto the tab, Edit gets
  "Reset card position"; auto tabs fit the edge (`fitY`: 72 dp stack, then
  touching, then even spread); per-tab size `ov_scale{i}` 1x small / 2x
  medium (today) / 3x large, set in dashboard Edit. App only; no server
  change. Note: the phone log shows the tab was switched to Pair Chart
  with no pair at 18:16 ET, so no tab is on the screen until a pair is
  picked. Spec:
  `docs/superpowers/specs/2026-12-25-free-floating-card-sizes-design.md`.
  Built 23:34 UTC (see the v3.39 bullet above). Not financial advice.
- 2026-12-25 ~23:06 UTC: **Overlay widget dashboard live (app v3.38)** —
  new in-app screen "Overlay widgets" (`OverlayDashboardActivity`): list
  of the floating tabs with **Edit** (kind, pair, edge) and **Delete**
  (one tap, frees the slot and its settings), **＋ Add widget** (kind →
  pair picker as today); cap raised 6 → **24 tabs** (ids 990001..990024),
  new tabs stack under the tabs on their edge; the MainActivity "Floating
  widget" card is now the state line + one "Open overlay widget
  dashboard" button; the AI Desk DASHBOARDS panel has an "Overlay
  widgets" row that opens the screen; `forgetSlot` fixes hide → show
  staying on "Loading ...". App only; server unchanged. Build ok;
  `WidgetOverlayJvmTest`, `AiDeskJvmTest` (+2 checks) and the 4 other JVM
  tests pass. APK 233,099 B, sha256 `cf00c4fe3daf0cc0…`; old APK backed up
  as `.bak-v337`; copies match; installer opened 23:06 UTC. Runtime not
  seen on the phone yet. Details in `alerts/README.md` (2026-12-25 ~23:06
  UTC). Not financial advice.
- 2026-12-25 ~22:52 UTC: **Overlay widget dashboard (v3.38) — design
  only, waiting for go** (user request 22:45 UTC: "dedicated widget
  dashboard for the overlay" because adding and deleting tabs is hard and
  the cap is six). Plan: new in-app screen `OverlayDashboardActivity`
  with the list of overlay tabs, **Add widget** (kind → pair picker),
  **Edit** (kind / pair / left-right edge) and **Delete** (one tap), cap
  raised 6 → 24 tabs, tab position auto-stacks on its edge; the
  MainActivity "Floating widget" card gets one button "Open overlay
  widget dashboard"; the AI Desk DASHBOARDS panel gets an "Overlay
  widgets" row that opens the screen; fix for hide → show stale render
  (`forgetSlot`). App only; no server change. Spec:
  `docs/superpowers/specs/2026-12-25-overlay-widget-dashboard-design.md`.
  Built 23:06 UTC (see the v3.38 bullet above). Not financial advice.
- 2026-12-25 ~22:38 UTC: **Floating widget v3.37 — up to 6 tabs + card
  fixes** (user feedback ~22:16 UTC: tapping the tab showed only a gray
  box; wants multiple chart tabs). App only; server unchanged. Slots
  0..5 = virtual ids 990001..990006 (slot 0 keeps the v3.36 keys; new
  ov_sel, ov_on1..); per-slot prefs and RemoteViews; one edge tab per
  active slot (own side / y); `Tab: N of 6` / `Add another tab` / Show /
  Hide this tab in the "Floating widget" card; kind switch copies the
  pair; all active slot pairs join the watch lists. The card now shows
  built-in cards ("Loading ...", "Pick a pair ...", "Widget card failed
  to draw ... Tap to retry") instead of an empty dim; Diag lines
  `ov.show`, `ov.rv`, `ov.open`, `ov.apply ok/FAIL`, `ov.fail`.
  `WidgetOverlayJvmTest` (+24 checks) and the 5 other JVM tests pass. APK
  229,003 B, sha256 `02ce926c66da997e…`; old APK backed up as
  `.bak-v336`; both phone copies match; installer opened 22:38 UTC.
  Runtime not seen on the phone yet. Details in `alerts/README.md`
  (2026-12-25 ~22:38 UTC). Not financial advice.
- 2026-12-25 ~22:11 UTC: **Floating widget overlay live (app v3.36)** —
  edge tab + slide-out widget card (go 22:05 UTC; user pick 21:52 UTC
  "option one"). App only; server unchanged. New `WidgetOverlay.java`
  (pure helpers, virtual widget id 990001, 5 kinds) and
  `WidgetOverlayService.java` (specialUse FGS, notification 44, white
  28 x 56 dp edge tab with the AI Desk drag/dock handling, focusable
  card window with 25 % dim, Back / outside tap / drag-back close,
  applies the widget RemoteViews); provider hooks in Chart, High/Low
  Break, Pattern Agent, News, Trade Plan (renderAll adds the id, render
  loop hands RemoteViews to the overlay, sizeDp, Pattern startScan,
  overlay pair in the watch lists); ChartConfigActivity overlay kind;
  AdrStatusService stays on while the overlay is on; MainActivity
  "Floating widget" card (kind cycle, pair picker, Show / Hide) +
  BootReceiver; help paragraph; manifest service. `WidgetOverlayJvmTest`
  (64 checks) and the 5 other JVM tests pass. APK 224,907 B, sha256
  `1d81a787770d749c…`; old APK backed up as `.bak-v335`; both phone
  copies match; installer opened 22:11 UTC. Runtime not seen on the phone
  yet (tab, card, chips, drag-back). Details in `alerts/README.md`
  (2026-12-25 ~22:11 UTC). Not financial advice.
- 2026-12-25 ~21:55 UTC: **Floating widget overlay — option 1 picked; spec
  written (not built)**. User ask ~21:45 UTC: widgets can't slide to the
  edge (the launcher owns the home screen), so float the widget card in an
  overlay (like the AI Desk button) and hide it at the edge. Preview
  drawing (3 options): `shots/preview_widget_overlay_options.png`, not a
  phone screenshot. User pick 21:52 UTC: "option one" = edge tab +
  slide-out card. Spec:
  `docs/superpowers/specs/2026-12-25-floating-widget-overlay-design.md`:
  app v3.36 (code 58), no server change; all 5 card widgets, one floating
  widget at a time, virtual widget id 990001 reusing the widget
  RemoteViews and prefs keys, the overlay pair joins the phone server
  watch list, new "Floating widget" card in the app. Nothing built; no
  app, server or phone change. Details in `alerts/README.md` (2026-12-25
  ~21:55 UTC). Not financial advice.
- 2026-12-25 ~21:30 UTC: **AI Desk button v3.35 — edge panel drag** (user
  ask after using v3.34: drag the button to the side like an edge panel
  handle). App only: press and drag at once (no long-press wait), dock
  flush on the nearest edge (no gap), square corners at the edge / round
  inside, gesture exclusion rect so the back gesture does not take the
  handle, vibration at drag start and dock; tap still opens the menu.
  Files `AiDesk.java`, `AiDeskOverlay.java`, `AiDeskService.java`,
  `MainActivity.java` help, `build.sh` 57 / 3.35, `Api.java` UA 3.35,
  `AiDeskJvmTest` (5 new checks; all JVM tests pass). APK 212,619 B,
  sha256 `c09fa7ca1c8a21af…`; old APK backed up as `.bak-v334`; installer
  opened on the phone 21:30 UTC. Details in `alerts/README.md` (2026-12-25
  ~21:30 UTC). Not financial advice.
- 2026-12-25 ~21:04 UTC: **AI Desk overlay build 1 live (server + app
  v3.34)**. Go 20:55 UTC ("go"). Server: new `alerts/ai_desk.mjs` (tap
  log `ai_desk_taps` last 2,000, feed `ai_desk`, tick line on big changes:
  one per 10 min, max 60 desk calls/day, shared 400/day Gemini cap, Auto
  -> local backup; ASK with 15/hour), `alerts/desk_page.mjs` (`/desk`
  chat page), `alerts/desk-test.mjs` (125 PASS); routes `GET /desk`,
  `GET /api/desk/state`, `POST /api/desk/tap`, `POST /api/desk/ask`;
  ticker step `maybeDeskTick`. Live on the phone 21:03 UTC (desk seeded:
  30 alerts, 3 signals, asia 2026-12-25). App v3.34 (versionCode 56,
  212,619 B, sha256 `22732f4f46b17e1e…`): `AiDesk.java`,
  `AiDeskOverlay.java`, `AiDeskService.java` (Option B overlay pill,
  Option 2 menu: AI DESK / DASHBOARDS, 7 pages, live strip), MainActivity
  "AI Desk button" card + overlay permission, BootReceiver, manifest
  `SYSTEM_ALERT_WINDOW` + `specialUse` service; `AiDeskJvmTest` and the
  other JVM tests pass; APK copied to the phone, installer opened 21:04
  UTC. Waiting for the user: tap Update, open the app, "Show AI Desk
  button", allow "Display over other apps". Build 2 next: SCREEN, CAMERA
  / GALLERY / FILE, VOICE, LIVE. Details in `alerts/README.md`
  (2026-12-25 ~21:04 UTC). Not financial advice.
- 2026-12-28 ~18:50 UTC: **NSDQ 247utc bot stopped; Asia range TYP demo
  bot live (strategy `asiatyp`)**. User scrapped the 247utc bot as
  unprofitable and asked for a bot on the step-2 Asia report section
  (type 1, type 2, type 3 setups). `sv down btmmhack-nsdqbot` (flat, 0
  trades today). New `btmm_desk/scripts/asia_typ_demo_bot.py`: Asia box
  00:00-07:00 UTC (>= 68 of 84 five-minute bars), closed 5m bars 07:00-20:00
  UTC, weekdays, SHORT only, one trade per symbol per UTC day, first
  signal wins, watchlist DOW / NSDQ / SP / BTCUSD / XAUUSD. TYP1 = single
  sweep of the Asia high, TYP2 = cluster at the high (SL = sweep / cluster
  high + 10 % of range, TP = Asia low); TYP3 = fall to the low zone, M
  bounce at the mid, close below the low (SL = bounce high + 10 %,
  TP = low - 50 %). Entry at the signal close, SL/TP attached, time exit
  48 bars or 20:00 UTC. 6-month test (1m walk, spread cost): 401 trades,
  34.9 % wins, +0.062 R/trade, +24.7 R, PF 1.10, train -0.032 / test
  +0.179; TYP1 +0.091, TYP2 +0.034, **TYP3 -0.134**; cost x3 negative.
  **Thin edge; TYP3 lost money; SIM forward test only.** Same guards as
  the old bot (0.10 % risk, caps 0.25 % / $500 / 1.00 lot, 5 trades per
  day, room, daily loss, market open, no position / working order on the
  symbol, trip wire 3 losses, lock, save before place, one E8 write, no
  retry, `--arm`). The manual BTCUSD positions are never touched (BTCUSD
  entries are skipped while they are open). Checks: `--selftest` PASS 85
  (workspace + phone), `--check` OK, `--canary --arm` OK (BUY 0.01 DOW
  filled 50532.13, closed flat, -$0.0925), `btmmhack-asiabot` started
  18:42:53 UTC, bar 18:40 processed at 18:45:05 UTC. Spec:
  `docs/superpowers/specs/2026-12-28-asia-typ-bot-design.md`; study
  `btmm_desk/out/asia_typ_report.md`. Not seen: a live asiatyp signal and
  trade. Not financial advice.
- 2026-12-28 ~19:35 UTC: **market maker model (MMXM "type 1") video study,
  BTCUSD + NSDQ - research only, no bot**. Three videos studied (Steel NQ
  MMXM cycle; Traders Reality market maker inventory; ETM FX BTMM traps +
  SMC London cycle); transcripts in `btmm_desk/out/mm_model/`. Mechanical
  test of sweep -> break of structure -> FVG/OB entry on 5m: no edge at
  desk costs (BTCUSD -0.08..-0.17R; NSDQ -0.07..+0.02R; gross about flat;
  0 of 54 parameter combos positive on both symbols). ETM London cycle too
  rare (3-5 trades in 6 months). One weak post-hoc slice (NSDQ shorts, FVG,
  1R: +0.083R, n=156). Same AMD story as the Steve Mauro PDF; PDF tests
  already negative on clean data. Report: `btmm_desk/out/mm_model/report.md`.
  Not financial advice.
- 2026-12-28 ~23:00 UTC: **MM Cycle Guide (guide tool only, no bot, no
  orders)**. Self-contained page `btmm_desk/out/mm_cycle_guide/index.html`
  from `btmm_desk/scripts/mm_cycle_guide.mjs` + `mm_cycle_guide_page.html`:
  5m candles + Asia box + PDH/PDL and ADR rails, numbered line-schematic
  overlay (accumulation -> manipulation/raid -> shift -> RTO ->
  distribution -> T1/T2), replay slider, guide panel (crowd belief vs MM
  intent, checklist, levels), next-session playbook schematic (projected
  box from last close +/- 0.225 x ADR), Template 101. 40-day E8 1m data
  (read-only); full cycle is rare (1 each on BTCUSD 40 days, NSDQ 27 valid
  days) and had no edge at desk costs. Latest read: BTCUSD trap failed,
  NSDQ breakout (no trap). Report `btmm_desk/out/mm_cycle_guide/guide_report.md`.
  Not financial advice.
- 2026-12-29 ~00:46 UTC: **Pair Chart MM chip (app v3.58, code 80)**.
  The Pair Chart full card now has a violet `MM` chip at the far right of
  the bottom panel (after `MP`, `MP n` and `BOX`). A tap opens the live MM
  Cycle Guide (https://mm-cycle-guide-hdcmn3.freebuff.site/) in the app's
  private tabs folder. Mini cards have no chip; the guide, phone server and
  bot are unchanged. APK built (sha256 `45a35a28…a5c5ed`), staged on the
  phone; install pending. See `alerts/README.md`.
- 2026-12-29 ~01:22 UTC: **MM Cycle Guide BACKTEST tab + phone server
  marks (app v3.59, code 81)**. The guide page now has a `GUIDE` /
  `BACKTEST` tab switch. The Backtest tab replays the same chart and lets
  you mark `ENTER LONG`, `ENTER SHORT` and `EXIT & SAVE` at the replay bar;
  each mark stores the entry/exit time and price, points, and what the
  guide said at entry (`RULE AGREED` or `RULE MISSED`). Marks save on the
  phone server at `/api/mm-backtest` (KV key `mm_backtest`, loopback only)
  for Pattern Agent and future bots, with a JSON export box. New files
  `alerts/mm_backtest.mjs`, `alerts/mm_guide_page.mjs` (generated) and
  `alerts/mm-backtest-test.mjs` (95 checks pass). Delete is a 2-tap button
  (`DELETE?`) because the app WebView does not show native dialogs. The
  Pair Chart `MM` chip
  now opens `http://127.0.0.1:8787/mm-guide` on the phone server; APK
  sha256 `a68f7ec5…3ff154` staged on the phone (install pending; installed
  app is code 80 until the Update tap). Public guide page redeployed to
  the same freebuff.site URL with the Backtest tab (browser-only marks
  there; no API). No bot, order or position change. See
  `alerts/README.md` and `btmm_desk/README.md`. Not financial advice.
- 2026-12-29 ~02:15 UTC: **MM Cycle Guide now uses 15-minute bars only**.
  User ask: "change it from the 5 minute chart to the 15 minute chart
  solely". The engine, Asia box, raid/shift/RTO/targets, chart candles,
  guide text, report and Backtest tab now use closed 15m bars (BAR 900 s)
  resampled from the same 40-day E8 1m cache; no 5m chart or rule is left.
  Asia box needs 23 of 28 15m bars; the raid window is 4 bars (up to 60
  min); previous-day and ADR minimums are scaled to 15m by time; a day has
  up to 96 bars (fixed an off-by-one that counted the next day's 00:00
  bucket). 15m base rates in the cache: BTCUSD 1 full cycle in 40 valid
  sessions, NSDQ 1 in 27; latest session (28 Dec) is BREAKOUT, NO TRAP on
  both. Page sizes: `index.html` 360,321 B sha256 `25f5443b…24c648`;
  `alerts/mm_guide_page.mjs` 379,914 B sha256 `1e0ef514…56f4c7db`. Tests:
  `alerts/mm-backtest-test.mjs` 96 checks pass; guide `--selftest` 27
  pass. Cloud browser at 408x693: header `E8 1m → 15m`, 15m candles and
  tooltip, no horizontal overflow; Backtest mark on BTCUSD 24 Dec short
  08:15 -> 09:15 saved `RULE AGREED` (4 bars, 60 min), reload kept it, 2-tap
  delete removed it. Phone server (`/mm-guide` 200, 360,321 B, sha256
  match, pid 2920) and public site (production recheck 200, sha256 match,
  published) redeployed. Not seen: the 15m page on the phone itself.
  Android app unchanged (v3.59 APK staged; installed app code 80 until
  Update). No bot, order, position or Pattern Agent change. See
  `alerts/README.md` and `btmm_desk/README.md`. Not financial advice.
- 2026-12-29 ~02:50 UTC: **MM Playbook home-screen widget** (app v3.60 /
  versionCode 82), user ask "can we use this as a widget" with the NEXT
  SESSION PLAYBOOK - SCHEMATIC PROJECTION panel. New widget shows the 15m
  MM Cycle Guide next-session projection for one picked symbol (BTCUSD or
  NSDQ): NEXT SESSION PLAYBOOK header with blue symbol chip, next-session
  date + last close + ADR(14), dark schematic (ASIA / LONDON / NY bands,
  gold projected box, dashed pink bear and green bull cycle paths, T1/T2,
  PDH/PDL, ADR rails, left price axis, bottom UTC time axis, right callout
  column for BOX H/L, PDH, PDL, BULL/BEAR T1, ADR +/-1x), footer data time
  and tap hint; small sizes use a mini card (MM / PLAYBOOK + symbol chip
  and compact schematic); tap opens `/mm-guide` in the app's private tabs
  folder. Server: `mm_cycle_guide.mjs` writes `alerts/mm_playbook_data.mjs`
  (1,602 B, sha256 `c98d377f…3c31cc15`); `worker.mjs` serves
  `GET /api/mm-playbook` (1419 B on the phone: ok, 15m, barSec 900,
  BTCUSD + NSDQ). Phone server restarted (pid 20546); `/mm-guide` 200
  360,321 B sha256 `3abc81e6…06696e55` (regenerated page, only generatedAt
  changed; public site was not redeployed). APK 374,649 B sha256
  `e609f18b…9108235f` staged in both phone folders with v3.59 backups
  (`.bak-v359`) and installer requested; installed app stays code 80 until
  the user taps Update. Checks: guide selftest 27 pass;
  `alerts/mm-backtest-test.mjs` 104 pass; widget-layout 23 layouts / 8 info
  files, 0 bad; all 14 JVM tests pass (`MmPlaybookJvmTest` 90 checks). Not
  seen: the new widget or its picker on the phone (no emulator); schematic
  layout checked only with a desktop mock of the same drawing data. No
  bot, order, position, E8 balance or Pattern Agent change. Not financial
  advice.
- 2026-12-29 ~03:10 UTC: **MM Playbook picker: full E8 catalog** (app
  v3.61 / versionCode 83), user ask "adjust the pair selection to show all
  pairs like default because it's just showing two pairs". Picker
  `MmPlaybookConfigActivity` now uses the same source as the Pair Chart
  picker: saved catalog or 12-pair watchlist at once, then `Api.fetchCatalog`
  to `ChartData.catalogFromPayload` grouped Forex (28), Indices (6),
  Commodities (4), Crypto (33) = 71 rows, no 12-pair limit, no server
  `widget-pairs` sync. Data: `mm_cycle_guide.mjs` now builds the playbook
  for every catalog pair. New cache `btmm_desk/data/mm_playbook_days.json`
  (214,478 B) holds compact daily summaries of E8 15m bars (26 days,
  open/high/low/close/bars + Asia 00:00-07:00 bars/high/low) for the 69
  non-guide pairs; `e8_catalog.json` (6,524 B) is the 71-pair catalog copy.
  `--fetch-playbook` refreshes the cache; BTCUSD and NSDQ still use the
  40-day 1m guide `next` (values unchanged: BTCUSD boxH 49208.2, NSDQ bear
  T1 27443.7). `buildNext` now rounds by the symbol's decimals (FX 5/3,
  indices/commodities 2, crypto by price size 2-6; BTCUSD/NSDQ stay 1)
  instead of 1 decimal; `MmPlaybook.java` parses and formats 0-6 decimals;
  right callout labels use font 6.6u and shrink to fit the column.
  Payload `alerts/mm_playbook_data.mjs` 36,488 B sha256
  `e0196f69…439a96f4`, 70 of 71 pairs. ASX is skipped for now: its latest
  valid Asia box is 23 Dec (next session 24 Dec is stale; 28 Dec had only 5
  Asia bars), so the picker lists ASX but the widget shows the no-data
  card; after the next valid Asia session it returns with the rest. Phone
  server: uploaded `mm_playbook_data.mjs` and regenerated
  `mm_guide_page.mjs` (sha256 `518de2bf…03b84898`; local `index.html`
  360,321 B sha256 `2d94ca11…c86c594a`, only generatedAt changed),
  `node --check` OK, `sv restart btmmhack-server` OK (pid 32117); loopback
  `/api/mm-playbook` 200 36,305 B ok true 15m barSec 900 70 pairs, EURUSD
  boxH 1.06876, USDJPY decimals 3, DOGEUSD decimals 6; `/api/catalog` 200
  6,697 B 71 items; `/mm-guide` 200 360,321 B sha256 matches local.
  Public site not redeployed. APK 374,649 B sha256 `3ee24d9e…9dfe1dc2`
  staged in both phone folders with `.bak-v360` backups and installer
  requested; installed app stays code 80 until the user taps Update.
  Checks: guide selftest 27 pass; `alerts/mm-backtest-test.mjs` 114 pass;
  widget-layout 23 layouts / 8 info files, 0 bad; all 14 JVM tests pass
  (`MmPlaybookJvmTest` 112 checks, incl. the live 70-pair payload). Not
  seen: the picker or any non-BTC/NSDQ widget card on the phone (no
  emulator); the new labels are at most 17 characters and fit the callout
  column by string width, but the FX/crypto cards were not viewed. No bot,
  order, position, E8 balance or Pattern Agent change. Not financial
  advice.
- 2026-12-29 ~03:25 UTC: **Pair Chart time frame slide; blue chip removed**
  (app v3.62 / versionCode 84). User ask: reimagine the chips, start with
  the time frames so the chip can go and the thumb slides up / down for a
  quicker time frame change. Full Pair Chart card: the blue `M15 ▾` chip
  is gone from `widget_chart.xml`; `w_date` is now a blue time frame + span
  line (`H1 · 2 weeks`, `M15 · 48 hours`, `H8 · 2 months`, `M1 · 2 hours`;
  on floating overlay cards it starts with `↕`). Floating overlay Pair
  Chart cards (`WidgetOverlayService`, full and mini): a vertical slide on
  the card body below the top 24 dp strip changes the time frame one step:
  slide up = next (H1 -> M15 -> H8 -> M1 -> H1), slide down = previous;
  one step per slide, haptic tick, diag line `ov.tf`. A sideways slide on
  the chart still drags the card; the top strip drags it vertically. New
  pure helpers `WidgetOverlay.tfSwipeStart` / `tfSwipeDir` (18 dp step,
  mostly vertical) and `ChartData.prevTf` / `stepTf`; `ChartWidgetProvider
  .stepTf` saves the frame and redraws. Home-screen widgets cannot get
  slide gestures: their blue time frame line is a tap button (same
  ACTION_TF cycle as the old chip). Help text in MainActivity,
  `chart_widget_desc` and layout comments updated; the TF chip-size slider
  still scales the blue line. APK 378,745 B sha256
  `3bfed149…fa8cf6ff` staged in both phone folders with `.bak-v361`
  backups and installer requested; installed app stays code 80 until the
  user taps Update. Checks: `./build.sh` OK (badging 84 / 3.62);
  widget-layout 23 layouts / 8 info files, 0 bad; all 14 JVM tests pass
  (`WidgetOverlayJvmTest` +22 checks: swipe math, time frame order both
  ways); `alerts/mm-backtest-test.mjs` 114 pass. Not seen: the new header
  line or the slide on the phone (no emulator). Server, bots, orders,
  positions, MM Playbook and Pattern Agent unchanged. Not financial
  advice.
- 2026-12-29 ~03:55 UTC: **Pattern Agent removed; MM Cycle Guide replaces it**
  (app v3.63 / versionCode 85, server v2.4). Removed the Pattern Agent
  widget, floating card kind, `/pattern` page (now 302 to `/mm-guide`),
  step 5, AI Desk tile and bot/alerts ticker call. MM Cycle Guide widget
  and `/mm-guide` page take their place; old `pattern` overlay kinds and
  `pat_pair_*` pairs migrate to MM (`mm`, `mmw_sym_*`). MM widget pairs
  sync to the phone server automatically (`POST /api/mm-widget-pairs`, KV
  `mm_widget_pairs`, no 12-pair cap). APK 344,867 B sha256
  `7986df3d…d8701e2fe` staged in both phone folders with `.bak-v362`
  backups; installer requested. Server files uploaded with `.bak-v363`
  backups and restarted; `/pattern` 302 `/mm-guide`, `/mm-guide` 200,
  `/api/mm-widget-pairs` GET/POST 200, `/api/mm-playbook` 200, no pattern
  scan in the ticker. Not seen: the new widget card, picker sync or AI
  Desk tile on the phone. Not financial advice.
- 2026-12-29 ~04:20 UTC: **Pair Chart zoom buttons and black chart
  scroller** (app v3.64 / versionCode 86). Added the black box with a
  dashed grip line on the right edge of the Pair Chart (the scroller) and
  the black `+` / `−` zoom pill at the bottom of the panel (Candles
  cards; Renko, Range and P&F keep the pips stepper). `+` / `−` zoom the
  price scale in five steps (auto fit, then 1.4x to 4x); panning at auto
  fit zooms in one step first. On floating overlay cards, drag the black
  scroller to pan the zoomed price window (tap = step up); on
  home-screen cards, tap the upper / lower half of the black box to pan
  up / down. Zoom and pan reset on time frame or pair change. Mini cards
  are unchanged. APK 349,118 B sha256 `eca28641…db68a7d9` staged in both
  phone folders with `.bak-v363` backups; installer requested. Checks:
  build 86 / 3.64 OK, 14 JVM tests pass (`ChartViewJvmTest` new),
  widget-layout 21 layouts / 7 info files 0 bad. Not seen: the black
  scroller, zoom pill or pan behavior on the phone (no emulator). No
  server, bot, order, position or MM Cycle Guide change. Not financial
  advice.
- 2026-12-29 ~04:30 UTC: **Pair Chart scroller now changes the time
  frame; zoom / stepper taps fixed** (app v3.65 / versionCode 87). User
  feedback on v3.64: the `+` / `−` buttons did nothing, and the black
  scroller is for time frames, not price pan. Root cause of the dead
  taps: the link parser read the LAST path segment as the widget id, so
  `btmmchart://zoom/<id>/<dir>` (and the old `btmmchart://size/<id>/<dir>`)
  acted on widget 1 or a bad id. New pure `ChartLinks` reads the FIRST
  segment as the id and the second as the direction; JVM test covers it.
  The black scroller now changes time frames: on floating overlay cards
  slide up = next (`H1 -> M15 -> H8 -> M1 -> H1`), slide down = previous,
  tap = next; on home-screen cards tap the upper half = next, lower half
  = previous. Price pan / scroll is removed; `+` / `−` zoom the price
  scale only and reset on time frame or pair change. APK 349,118 B
  sha256 `e8af805f…3743de13` staged in both phone folders with
  `.bak-v364` backups; installer requested. Checks: build 87 / 3.65 OK,
  15 JVM tests pass (new `ChartLinksJvmTest`), widget-layout 21 layouts /
  7 info files 0 bad. Not seen: the scroller or zoom taps on the phone
  (no emulator). Home-screen widget taps depend on the launcher; if the
  launcher drops widget taps, the app cannot change that. No server, bot,
  order or position change. Not financial advice.
- 2026-12-29 ~04:40 UTC: **Widget webcard theme** (app v3.66 /
  versionCode 88). All seven home-screen widgets, their mini cards and the
  floating cards now follow the web page cards: deep violet page frame
  (`#0D0B18`), violet card (`#18142B`) with a 1 dp `#2C2547` line, near-white
  `#F1EEFF` text, soft violet `#A79FC8` / `#8E86AC` secondary text. Pill
  chips use violet to pink gradients for the main actions (SYNC, active MP /
  BOX, MM), blue to cyan for chart / tracker chips, amber with dark text
  for ladder / value chips, and dark violet for off chips. Chart cards draw
  on a dark violet plot: blue up candles, rose down candles, cyan live dot,
  amber range boxes, violet grid; Renko, Range and P&F use the same blue /
  rose. MM Playbook bitmap and layout, ADR / Dashboard / News / Trade Plan /
  Kill Switch cards recoloured; Kill Switch ON/OFF pills and badges use
  dark green / red tints with mint / rose text. APK 353,669 B sha256
  `5b42e2b2…bcbb5b8` staged in both phone folders with `.bak-v365`
  backups; installer requested. Checks: build 88 / 3.66 OK, 15 JVM tests
  pass, widget-layout 21 layouts / 7 info files 0 bad. Not seen: the new
  look on the phone home screen (no emulator); home-screen taps still
  depend on the launcher. No server, bot, order or position change. Not
  financial advice.
- 2026-12-29 ~04:45 UTC: **Blue time frame chip is back** (app v3.67 /
  versionCode 89). User ask: bring back the blue chip button for the time
  frame changer as well. Every Pair Chart full card has the blue pill chip
  in the header showing the time frame with a small down arrow (for example
  `M15 ▾`). Tap the chip to cycle H1 -> M15 -> H8 -> M1 -> H1; the soft
  violet span text sits next to it. The chip tap works on home-screen and
  floating cards; the black scroller and the chart vertical slide still
  change the time frame too. The time frame chip-size slider scales the chip
  and span text. APK 353,669 B sha256 `f49f6d48…67235354c` staged in both
  phone folders with `.bak-v366` backups; installer requested. Checks:
  build 89 / 3.67 OK, 15 JVM tests pass, widget-layout 21 layouts / 7 info
  files 0 bad. Not seen: the chip on the phone (no emulator). No server,
  bot, order or position change. Not financial advice.
- 2026-12-29 ~04:55 UTC: **Pair Chart + / - true zoom** (app v3.68 /
  versionCode 90). User ask: the + and - buttons do not really zoom in, they
  only stretch the chart horizontally; try scaling instead. The zoom now
  cuts the visible time window too (true two-axis zoom): zoom in shows only
  the newest 1 / 1.4 / 2 / 2.9 / 4 of the candles (M1, M15, H1, H8) or
  bricks / bars / columns (Renko, Range, P&F), rightmost at the newest data,
  together with the narrower price range, so each candle gets wider and
  taller. `-` steps out and auto fit (zoom 0) shows the full window and full
  price range again, as before. M1 / M15 shift the window start and shrink
  the right extension slots; H1 / H8 trim the oldest slots and the week /
  month gap; M1 boxes outside the zoomed window no longer set the price
  range or draw. New pure helper `ChartView.visibleCount` (clamps to at
  least 8 slots, 6 for Renko / Range / P&F). Also fixed the M1 `30 MIN` box
  tag plate to the dark plot colour. Help paragraph and
  `chart_widget_desc` updated. APK 353,669 B sha256
  `09d8c077…37eee033` staged in both phone folders with `.bak-v367`
  backups; installer requested. Checks: build 90 / 3.68 OK, 15 JVM tests
  pass (`visibleCount` checks added), widget-layout 21 layouts / 7 info
  files 0 bad. Not seen: the zoom on the phone (no emulator). No server,
  bot, order or position change. Not financial advice.
- 2026-12-29 ~05:10 UTC: **Global white / dark theme chip** (app v3.69 /
  versionCode 91). User ask: add another chip next to the blue time frame chip
  to change the theme for all widgets to white or dark. Every Pair Chart full
  card now has a `w_theme` chip beside the blue time frame chip (shows DARK or
  WHITE). One tap flips the saved global pref `widget_theme_white` and redraws
  all seven widgets (home screen and floating overlay cards) at once: 3x ADR,
  2 Page Dashboard, Pair Chart, News Releases, Trade Plan, Kill Switch and MM
  Cycle Guide. Dark theme is the current violet webcard theme (unchanged).
  White theme adds light drawables (`*_light`) and overrides set in
  `WidgetTheme`: white cards / frames, soft violet panels, dark ink text,
  dark text on light off / step / zoom / scroller chips, light table cells,
  readable green / red on Kill Switch, and dark-ink labels on light chart and
  MM Cycle Guide plots (blue / rose candles, cyan live dot, amber boxes stay).
  Neutral dark row cells of the ADR / Dashboard / News / Trade Plan tables
  become light cells; coloured state badges keep their colours. Theme is saved
  across restarts; zoom, time frame, boxes, MP and other per-widget prefs are
  unchanged. Help paragraph and `chart_widget_desc` updated. APK 371,433 B
  sha256 `c69edf29…e4ce43c` staged in both phone folders with `.bak-v368`
  backups; installer requested. Checks: build 91 / 3.69 OK, 15 JVM tests
  pass, widget-layout 21 layouts / 7 info files 0 bad. Not seen: the white
  theme and the chip on the phone (no emulator). No server, bot, order or
  position change. Not financial advice.
- 2026-12-29 ~17:20 UTC: **Speed and battery pass** (app v3.70 /
  versionCode 92; phone server v2.5, deployed 18:26 UTC). User pick: optimize
  speed and battery of the app, widgets and phone server, keep behavior the
  same. App v3.70: `AdrStatusService` stops its 30 s timer while the phone
  screen is off and runs again at once on screen on (dynamic receiver for
  `ACTION_SCREEN_ON` / `ACTION_SCREEN_OFF`); fast data (tracker/status,
  alerts, charts, kill switch) stays every 30 s, slow data (news, trade
  plan, chip sizes) runs every 90 s and MM Playbook every 5 min, with a full
  fetch on first tick, SYNC tap, new widget or `ACTION_REFRESH`. New
  `WidgetRenderCache` keeps in-memory render signatures for 3x ADR, 2 Page
  Dashboard, News (1-minute bucket for the countdown), Trade Plan and MM
  Playbook, so unchanged widgets are not rebuilt; overlay `forgetSlot` covers
  News, Trade Plan and MM Playbook, and `requestSlotRender` drops the
  signature first. `Api.fetch` no longer writes `kTry` on success, writes
  `kOk` at most once a minute, skips saving an unchanged payload, and now
  records HTTP / `ok:false` errors with `kTry` + `kErr`. `AiDeskService`
  stops the live strip (15 s) and TRADE (10 s) polls while the screen is off
  and restarts them on screen on. `worker.mjs` serializes the fixed MM
  Playbook JSON once; `phone_server.mjs` adds a KV version counter and caches
  the six read-only widget GET replies (`/api/status`, `/api/tracker`,
  `/api/charts`, `/api/news`, `/api/trade-plan`, `/api/chip-settings`) until
  the next KV write. Help paragraph (`SPEED AND BATTERY (v3.70)`) and
  `chart_widget_desc` updated; `Api.USER_AGENT` 3.70. Checks: build 92 /
  3.70 OK, 15 JVM tests pass, widget-layout 21 layouts / 7 info files 0 bad,
  node tests pass (`test`, `phone-server-test`, `trade-plan-test`,
  `trade-panel-test`, `kill-switch-test`, `chart-test`, `mm-backtest-test`,
  `desk-test`), plus a server cache round trip (repeated `/api/status`
  cached; KV write cleared it). Review cleanups: removed a repeated condition
  in `Api.fetch`; fixed `Api.USER_AGENT` from 3.69 to 3.70; moved the
  `MM_PLAYBOOK_JSON` constant after the imports; the server cache hit path
  writes status 200 and stores no status field. APK 375,529 B sha256
  `558486d74f3174b7d3483500838287716b8ea59da48c703c05d1b04b7ddc4ddc`,
  staged in both phone folders with `.bak-v369` backups on 2026-12-29
  18:26 UTC (hash match), installer opened; the user tapped Update and the
  phone shows versionCode 92 at 18:29 UTC. Phone server v2.5 deployed:
  `phone_server.mjs` sha256
  `5d188463bb6b15681c1c24b547b7853556985430ed0701998339ed0cbaebd35b`
  and `worker.mjs` sha256
  `8e270aaa614725edd8ef45e9980db16c2dfd80744b5c695514ad6d40b602a539`
  uploaded with `.bak-v24` backups, service restarted (pid 25076), `/health`
  v2.5, first two ticks ok, `/api/mm-playbook` + `/api/status` +
  `/api/tracker` + `/api/charts` 200, three `/api/status` replies had the
  same sha256 (cache hit). Not seen: the widgets after Update; the
  screen-off pause and the battery use were not measured on the phone (no
  emulator); no bot/order/position change. Not financial advice.
- 2026-12-29 18:58 UTC: **Dark theme switch fix** (app v3.71 / versionCode
  93). User report: after the theme chip switches a widget from WHITE to
  DARK, the chart turns dark but the white frame, card, header, panel and
  borders stay. Cause: the launcher re-applies a new RemoteViews to the same
  view tree when the layout id is the same, and `WidgetTheme.apply` returned
  early in dark mode, so the white backgrounds and ink text from the white
  theme were not reset. Fix: `WidgetTheme.apply` now sets the backgrounds
  and text colours for BOTH themes (dark drawables and the dark XML palette
  on DARK, the v3.69 light drawables and ink palette on WHITE) in all 15
  layout branches; new `DARK_*` palette constants in `WidgetTheme`. Help
  paragraph `WIDGET THEME FIX (v3.71)` and `chart_widget_desc` updated;
  `Api.USER_AGENT` 3.71; `build.sh` 93 / 3.71. Checks: build 93 / 3.71 OK,
  widget-layout 21 layouts / 7 info files 0 bad. APK 375,529 B sha256
  `7bdd31458d281d4d41cc3da82aabd8000130846c20354ce895b10c2af9c8d92c`,
  staged in both phone folders at 18:58 UTC with `.bak-v370` backups of the
  old APK (sha256 `558486d7…ddc4ddc`), hash match, installer opened. Not
  seen: the dark widgets after the Update tap; the phone still showed
  versionCode 92 at 18:59 UTC (Update not tapped yet). No server, bot, order or position change. Not
  financial advice.
- 2026-12-30 14:02 UTC: **Hide / Show overlay tabs (app v3.83 /
  versionCode 105)** (app only, no server change). User: "just like how
  there's a button to hide overlay there should be a button to hide the
  rest of the tabs also". New `WidgetOverlay.K_HIDDEN` (`ov_hidden`) and
  pure helpers `tabShown(on, ready, hidden)`,
  `tabsToggleLabel(hidden)` ("HIDE TABS" / "SHOW TABS") and
  `hiddenNote(hidden)`; new `WidgetOverlayService.isHidden`, `hideTabs`
  (sets the flag, sends `ACTION_HIDE_TABS`: removes every tab and the
  open card, keeps the slots on with their pairs, edges, heights, card
  places and sizes; the service stays on and its notification says the
  tabs are hidden) and `showTabs` (clears the flag, starts the service
  with `ACTION_SHOW`, the tabs return in the same places); `ensureRunning`
  and `refreshTabsNow` do nothing while hidden; `show(slot)` (add / edit
  a tab) clears the flag; `syncTabs` hides all tabs while the flag is set;
  the foreground notification text follows the hidden state.
  `MainActivity`: new buttons "Show overlay tabs" / "Hide overlay tabs"
  in the Overlay widgets section (like Show / Hide AI Desk button), status
  line ` · HIDDEN (opens again with this app)`, opening the app clears the
  flag and starts the tabs again. `AiDeskOverlay.buildCategory`: new 4th
  menu row HIDE TABS / SHOW TABS (`AiDeskService.onToggleOverlayTabs`,
  logs `desk.tabs hide/show`, the menu stays open and flips the label).
  `OverlayDashboardActivity` list state shows the hidden note. Help: new
  "Hide all tabs (v3.83)" paragraph, floating widgets and AI Desk menu
  text updated. `build.sh` 105 / 3.83, `Api.USER_AGENT` 3.83.
  - Checks: `WidgetOverlayJvmTest` PASS (new hidden key, `tabShown`,
    `tabsToggleLabel`, `hiddenNote` checks), widget-layout 25 / 8 0 bad,
    build 105 / 3.83 OK. APK 421,439 B sha256
    `970e02387bd5d12f2c0a8eb0e93faafd2c00afe4da21c7f74db666afc47d4999`.
    Staged in both phone folders at 14:09 UTC with `.bak-v382` backups,
    hash match, `termux-open` exit 0, notification `btmm-update-383` sent.
    The release workflow is not on the remote yet. Not seen on the phone
    yet: the install, the new buttons and the AI Desk row. No bot, order
    or position change. Not financial advice.
- 2026-12-30 04:27 UTC: **Trade Plan Risk % control in the page Controls**
  (server + page only, no app change). User: "there should be a wave to
  where you can adjust the risk percentage just like how you can change the
  take profit targets in a specific area where it says controls within the
  trade plan web page". `trade_plan.mjs`: `RISK_PCT_DEFAULT` 0.5,
  `RISK_PCT_MIN` 0.01, `RISK_PCT_MAX` 100, `normRiskPct` (0.01..100, 4 dp);
  `ladderFor` / `progressOf` take the step fraction; state `riskPct`
  (default 0.5); settings accepts `{ riskPct }`; view adds `riskPct` and
  `plan.stepPct = riskPct / 100` (the ladder targets, profits, lots, steps
  and the widget CHANGE cell follow it; base and log stay). Page Controls
  card: `Risk %` input (`riskPct`) + `Save risk` button (`saveRisk`), note
  line; Plan card adds a `Risk % per step` cell; info text updated.
  `worker.mjs`: settings bad-body text mentions `{ riskPct }`. Tests:
  trade-plan-test all pass, phone-server-test, portfolio-test,
  widget-layout-test (25 / 8, 0 bad). Deployed `trade_plan.mjs` +
  `worker.mjs` to the phone (`.bak-v382` backups, hash match, `sv restart`
  pid 2240, health ok v2.7, tick ok). Live `GET /api/trade-plan`: `riskPct`
  0.5, `plan.stepPct` 0.005, step 1 target 200120.4038, step 1, liveStep 1;
  live page HTML has the Risk % input and Save risk button; `POST
  /api/trade-plan/settings {riskPct:0.5}` 200 ok, `{riskPct:0}` 400. Not
  seen: the page in a browser. No bot, order or position change. Not
  financial advice.
- 2026-12-30 03:50 UTC: **Trade Plan progress look + live equity (app v3.82 /
  versionCode 104)** + faster E8 equity refresh on the phone server (no new
  route). User: "The previews look good. Build the look and the live equity
  sync together now: the page ladder rows, the Trade Plan widget full and mini
  cards, and the faster E8 equity refresh." Server: `LIVE_EQUITY_EVERY_SEC =
  30`, `LIVE_EQUITY_TIMEOUT_MS = 8000`, exported `progressOf(ladder, base,
  value)`; new `refreshLiveEquity(env, now, e8Call, opts)` does one read-only
  `e8_account_info` call for the active account at most every 30 s (gate on
  `acc.eqTryAt` / `acc.eqAt`, `opts.force` bypasses it, a failed try also
  waits 30 s) and updates `snap.balance`, `snap.equity`, `snap.openPnl =
  equity - balance`, `snap.eqAt`, `acc.eqAt`, `acc.eqErr`; the ladder base,
  targets and `syncAt` never change. View adds `equity`, `livePnl`, `liveStep`,
  `liveComplete`, `liveFrac`, `livePct`, `liveRemaining`, `liveSteps`,
  `closedFrac`, `closedSteps`; `auto` adds `eqAt`, `eqErr`, `liveEverySec`.
  `worker.mjs` `GET /api/trade-plan` calls `refreshLiveEquity` before the
  view; `phone_server.mjs` drops `/api/trade-plan` from `GET_CACHE_PATHS`.
  Page: grid ladder rows with a solid blue fill (closed balance), light wave
  fill (live equity), wavy right edge, 3 px accent bar and filled blue check
  on done rows, outlined check + FLOATING chip on floating rows, live wave +
  `◀` marker + LIVE nn% chip on the current row, dim future rows, sweep /
  check pop on a completed step, two-layer top bar, blue LIVE pill, live line
  and live equity / P&L tiles. App: `TradePlan.java` live fields, compact
  keys (`eq, lp, bse, lst, lcp, lfr, lpc`, `au[5..6]`), row / bar / pill
  helpers; `TradePlanWidgetProvider.applyRow` for full and mini rows
  (ClipDrawable fills via `setImageLevel`, `tp_chk_done` / `tp_chk_float`
  badges, marker, dim future rows, window centred on the live step); full
  card live strip (`BAL · EQ · P&L`, STEP chip, LIVE chip) + two-layer
  `ProgressBar` (`tp_live_bar`); 6 new drawables; rewritten row layouts;
  `WidgetTheme` white-theme ink for the live line; `AdrStatusService`
  fetches the trade plan every 30 s tick instead of the 90 s slow path;
  `build.sh` 104 / 3.82, `Api.USER_AGENT` 3.82, Help Trade Plan section +
  v3.82 bullet.
  - Checks: `node alerts/trade-plan-test.mjs` all passed (new `progressOf`,
    view live fields, `refreshLiveEquity` throttle / force / failure / no key /
    no account, worker GET live refresh: 1 call then 0 within 30 s, failure
    keeps the view + `eqErr`), widget-layout 25 / 8 0 bad,
    `TradePlanJvmTest` ALL PASS (live compact round trip, "BAL $507,900 · EQ
    $513,650 +$5,750", "LIVE 6 · 40%", row states, fills, bar 0.185 / 0.318,
    mini rows 5-6, live DONE, old payload fallback), `phone-server-test`,
    `trade-manager-test`, `portfolio-test`, `trade-panel-test` pass, build
    104 / 3.82 OK. Previews `shots/preview_trade_plan_ladder.png` and
    `shots/preview_trade_plan_widget.png` (viewed). Server files uploaded with
    `.bak-v381` backups, `sv restart btmmhack-server` (final pid 22939),
    live `GET /api/trade-plan` shows linked SIM, balance 199293.68, equity
    197604.58 then 197724.58 (live refresh moves), livePnl -1689.1 then
    -1569.1, `eqAt` set, `liveEverySec` 30. APK v3.82
    421,439 B sha256
    `a2bb9b12c827609ad8dc6f3acb55cc194700ced665e7effb265ac3bb9bf7805d`,
    staged in both phone folders (`.bak-v381` backups), hash match,
    `termux-open` exit 0, notification `btmm-update-382` sent. Not seen: the
    live page in a browser; the widget cards on the phone (not installed yet).
    No bot, order or position change. Not financial advice.
- 2026-12-30 01:00 UTC: **E8 SIM order dots on the Pair Chart cards (app v3.81 /
  versionCode 103)** + new phone server route `GET /api/chart-orders` (read
  only). User: "can we get order placement dots not horizontal lines just stop
  loss and take profit and order fill Mark dots on the widget charts". Picks:
  all E8 SIM orders (bot + manual); right edge dots only; open orders now +
  filled today (ET). Server: `chartOrdersView(env, now, opts)` in
  `alerts/trade_panel.mjs` -> `pairs: { SYMBOL: [{k: "o"|"s"|"t", p}] }`
  (open position entry prices, working orders PENDING + VALIDATED, filled
  orders from 00:00 ET; positions + working orders share the 15 s trade panel
  caches, filled orders read only on a cache miss, pages of 100 up to 3;
  view cached 60 s; `etDayStartSec`), worker route loopback only
  (`x-btmm-local: 1`), 403 without it, 405 for non-GET; caches cleared on
  trade panel writes. App: new `ChartOrders.java` (+ `ChartOrdersJvmTest`
  20 checks), `Api.fetchChartOrders` (kind 12, prefs `chart_ord_*`),
  `AdrStatusService.tick` call, `ChartWidgetProvider` threads the pair dots
  through `signature(...)`, `buildViews` / `buildMini` and adds `ord=<n>` to
  `chart.ok<id>`; `ChartDraw.drawOrderDots` draws the dots at the right edge
  (full cards at `plotR`, mini at `pad + plotW`) after the live dot, on all
  chart types: blue = order / fill, red = stop loss, green = take profit,
  thin background ring, dots outside the visible price range skipped, dots
  that sit close together pushed apart in price order (gap 2r + 0.5 dp) so
  all stay visible. `build.sh` 103 / 3.81, `Api.USER_AGENT` 3.81, Help
  bullet + v3.81 note.
  - Data facts (live E8 SIM, 00:50 UTC = Dec 29 19:50 ET): DOW dots = orders
    50353.11, 50447.28, 50462.76 + TP fill 50393.08 (bot TP limit 50395.32
    filled at 50393.08), no SL dot: E8 REJECTED the SL 50500 / TP 47990.44 of
    the manual DOW sell 2 ("Position closed manually") and the bot SL 50596.62
    ("OCO: position fully closed"). BTCUSD order 47880.97. 14 stale working
    SL / TP orders from 2026-12-20 on altcoins (not in the watch list) show
    as dots only when such a pair card exists. Rejected orders are not drawn.
  - Checks: `node alerts/trade-panel-test.mjs` ALL PASS (new chart orders
    checks incl. route 403 / 405), build 103 / 3.81 OK, `ChartOrdersJvmTest`
    20, `OpenPositionsJvmTest` 48, `MarketReversalJvmTest` 31, `BoxJvmTest`,
    `MiniCandlesJvmTest`, `TradePanelJvmTest` 360, widget-layout 25 / 8.
    Preview `btmm_desk/tools/mock_widget_order_dots.py` ->
    `shots/preview_pair_chart_order_dots.png` (viewed). Server files uploaded
    with `.bak-v381` backups, `sv restart btmmhack-server` (pid 8648), live
    `GET /api/chart-orders` on the phone shows the DOW / BTCUSD dots. APK
    v3.81 412,798 B sha256
    `7cb66b03229472425d36f265fbec4ac15a519d078678e08f18f164193a08257b`,
    staged in both phone folders 00:57 UTC with `.bak-v380` backups (v3.80
    sha `9eefd347...`), hash match, `termux-open` exit 0, notification
    `btmm-update-381` sent. Phone log after install: v3.81 client entries
    `chart.ok… ord=4` (DOW H1 / H8 / M15 / M1) and `ord=1` (BTCUSD at 990005),
    so the app reads `/api/chart-orders` and passes the dots to the draw. Not
    seen: the drawn dots on a real card (no screenshot). No bot, order or
    position change. Not financial advice.
- 2026-12-29 23:43 UTC: **MR chip rework (app v3.80 / versionCode 102) + v3.79
  fix** (no server change). User: "I think you misunderstood my request because
  you code it up the wrong chip and logic.. since we built a market reversals
  indicator I want that indicator on the chart with a button to toggle off and
  on just like the other indicators chips". Asked two questions; user picks:
  drawing = **current setup only**; chip = **like BOX (1 tap = this card only,
  2 quick taps = all Pair Chart cards)**.
  - v3.79 (code 101, staged 23:25 UTC, skipped): `ChartDraw.renderM15` had no
    Market Reversal block (v3.78 added it to H1, H8, M1 and the mini renderers
    only) -> added the M15 block; `panelFit` + `applyScale` shrink the bottom
    panel chips when the row is wider than the card at a 150 % system font
    (RobotoFlex Bold: 240.7 vs 232.7 dp on the 252x233 card, 304.1 vs 294.3 dp
    on the 320x310 card; MM clipped before); diagnostics `chart.rx` (every
    CHART_* broadcast), `chart.mr` (switch state), `mr=` and `rev=`
    (`ChartDraw.lastRev`) in `chart.ok<id>`.
  - v3.80: `ChartDraw.drawReversal` draws the current setup only: the newest
    trailing rectangle (only when it is newer than the last shift), the last
    SHIFT block when it is open or re-tested (amber fill + outline + dashed
    break close), the SHIFT triangle and the yellow RE-TEST dot; old runs and
    failed / expired blocks are not drawn. `ChartWidgetProvider`: MR chip like
    BOX: new pref prefix `chart_mr_card_<id>`, `mrAllOn` (`chart_mr_on`,
    default off, all-cards choice, mini cards follow it), `mrOn` /
    `setMrCard` / `setMrAll` / `everyCardMrOn`, `mrTap` + `flushMrTap` with
    the BoxRule 350 ms double-tap wait, `chart.mr` logs `single` / `double`,
    `K_MR_CARD` removed in onDeleted; `mr` per card in `renderIds`; Help text
    + v3.80 note; `build.sh` 102 / 3.80, `Api.USER_AGENT` 3.80.
  - Checks: build 101 / 3.79 and 102 / 3.80 OK (v2 + v3 signed), widget-layout
    25 / 8 0 bad, `MarketReversalJvmTest` 31 checks pass, `BoxJvmTest` pass,
    dex has `chart_mr_card_`, `single id=`, `double id=`, 3.80, `setMinWidth`,
    `chart.rx`; `renderM15` calls `MarketReversal.detect`. Offline
    `MarketReversal.detect` on the phone `/api/charts` copy: 7-13 blocks per
    pair and TF; with the current-setup rule 13 of 16 pair / TF cells draw a
    live block and / or the trailing rectangle now (US30 H1, NAS100 H1,
    NAS100 M1: last block failed -> nothing). Preview redrawn:
    `btmm_desk/tools/mock_widget_mr_chip.py` ->
    `shots/preview_pair_chart_mr_chip.png` (viewed). APK v3.80 408,702 B
    sha256 `9eefd347e5771b2ee40894b5370489b1dfe67b6afa4e417bfe196bc0bcb30e2b`,
    staged in both phone folders 23:43 UTC with `.bak-v379` backups (v3.79
    sha `cd7ae01a...`; v3.78 `.bak-v378` `1a4e8cd5...`), hash match,
    `termux-open` exit 0, notification sent (`btmm-update-380`). Not seen on
    the phone: code 102 installed, the MR chip single / double tap, the
    drawing on a card. No bot, order or position change. Not financial advice.
- 2026-12-29 22:38 UTC: **MR chip: Market Reversal indicator on the Pair
  Chart cards** (app v3.78 / versionCode 100; no server change). User asked:
  "can you turn this to a indicator control by a chip for the charts
  widgets". New `MarketReversal.java` (pure Java, same rule as
  `alerts/reversal_alerts.mjs` `simulate`: LOOKBACK 5, PAUSE 1, MAX_BARS 20,
  closed candles only `t + tfSec <= now`, trailing rectangle runs, SHIFT
  blocks with break close and re-test bar, failed / expired; indices into the
  caller candle list). `ChartDraw` (v3.78): new `mr` parameter down the full
  and mini render overloads (old overloads keep `mr=false`), new
  `C_REV_*` colours in both themes, `drawReversal` / `drawMiniReversal` /
  `drawMiniReversalSlots`: grey dashed trailing rectangle (newest run
  brighter), amber SHIFT block (shift bar to last watched bar or re-test
  bar) with dashed break-close line, red triangle above the SHIFT SHORT
  candle / blue triangle below the SHIFT LONG candle, yellow RE-TEST dot.
  Drawn on the Candles charts of all four time frames (H1, M15, H8, M1; the
  zoom trims the visible bars); Renko / Range / P&F ignore it.
  `ChartWidgetProvider`: `ACTION_MR` (`com.btmmhack.adrwidget.CHART_MR`),
  prefs key `chart_mr_on`, `mrOf` / `setMr` (global, default off, clears
  `LAST_SIG`), handled like MP (`Haptic.tick`, toggle, `renderAll`; overlay
  cards join `renderAll`), `mr` in `signature`, `buildViews` / `buildMini`
  and the `ChartDraw.render` / `renderMini` calls. `widget_chart.xml`: new
  `w_mr` chip ("MR") between `w_mpn` and `w_box`, blue `chip_accent_bg` on /
  grey `chip_off_bg` off, PendingIntent request code `id * 10 + 17`; the
  chip is hidden on Renko / Range / P&F cards (like the zoom pill), so the
  stepper row does not overflow. `HelpContent`: MR chip bullet + v3.78 note;
  `build.sh` 100 / 3.78, `Api.USER_AGENT` 3.78. Checks: build 100 / 3.78 OK
  (apksigner v2 + v3), widget-layout 25 layouts / 8 info 0 bad,
  `MarketReversalJvmTest` 31 checks pass (sample 61-bar story: SHIFT SHORT
  bar 28 -> RE-TEST 35, SHIFT LONG bar 47 -> RE-TEST 52, 15 rectangle runs,
  forming bar excluded, failed shift, 1-bar pause, expiry after 20 bars,
  SHIFT LONG mirror, `tfSeconds`, empty input). Preview drawing (not a phone
  screenshot): `btmm_desk/tools/mock_widget_mr_chip.py` ->
  `shots/preview_pair_chart_mr_chip.png` (dark MR on, white MR on, dark MR
  off). APK 408,702 B sha256
  `1a4e8cd5efae4fc5cedf0c31d48ee8db5b2e8ee1b155f0c599819e8fb4f879e4`,
  staged in both phone folders with `.bak-v377` backups (v3.77 sha
  `d1a5d3e7…`), hash match, `termux-open` exit 0, update notification sent
  (`btmm-update-378`). Phone had versionCode 99 installed before staging.
  Not seen on the phone: code 100 installed, the MR chip and the indicator
  on a real Pair Chart card (no emulator). No bot, order or position change.
  Not financial advice.
- 2026-12-29 21:56 UTC: **Market Reversals dashboard widget** (app v3.77 /
  versionCode 99; phone server v2.7). User asked for a Market Reversals
  dashboard widget after the lock card work. Server: `reversal_alerts.mjs`
  adds `reversalCell` (one pair + time frame from the existing `simulate`
  rule on closed candles only) and `reversalDashboard` (one row per watch-list
  pair, cells H1 / M15 / H8, newest `rev` alert for the footer); cell states
  `shift` (open block, zone + break close, bars since the shift), `retest`
  (newest block re-tested within 20 bars, `showBars` option), `up` / `down`
  leg with the trailing rectangle when it sits on the last closed bar and
  `distPips` from the close to the break edge, else `none`. New read-only
  route `GET /api/reversals` in `worker.mjs` (saved state only, no E8 call,
  no state write; `alertsOff` true when the kill switch is off or all 3 pair
  switch groups are off); `phone_server.mjs` caches the route and bumps
  `SERVER_VERSION` 2.7. Android: new `Reversals.java` (payload v1 parser,
  cells UP / DOWN with pips, SHIFT S / L, RE-TEST S / L, -, colors, mini
  primary cell, LIVE / STALE / OFF / NO DATA / ERROR states, footer line) and
  `ReversalsWidgetProvider.java` (4x4 default, min 2x2, full matrix + mini
  SYMBOL | STATE | TF card, SYNC, tap opens `/`, theme + render cache); new
  layouts `widget_reversals*.xml`, `res/xml/reversals_widget_info.xml`,
  receiver in the manifest, string label "Market Reversals"; `Api`
  (`fetchReversals`, kind 11, keys `rev_*`, `REVERSALS_URL`), 30 s tick and
  render, boot redraw, `WidgetTheme` apply / refreshAll, help section and
  v3.77 note, MainActivity "Eight live, resizable widgets", `build.sh` 99 /
  3.77, `Api.USER_AGENT` 3.77. Checks: `reversal-alerts-test` 6 new blocks
  (cell states on the sample bars, failed shift, trend leg, windows, M15,
  dashboard rows + last, `/api/reversals` on / off / kill / empty) pass;
  phone-server-test and kill-switch-test pass; build 99 / 3.77 OK
  (apksigner v2 + v3); widget-layout 25 layouts / 8 info files 0 bad;
  `ReversalsJvmTest` 58 checks pass. Phone server v2.7 deployed 21:51 UTC:
  `reversal_alerts.mjs`, `worker.mjs`, `phone_server.mjs` uploaded with
  `.bak-v377` backups, sha256 match, `node --check` ok, `sv restart` pid
  7353, `/health` v2.7 tick ok; live `/api/reversals` 200: 4 watch-list
  pairs (DOW, NSDQ, SP, BTCUSD) with live cells (for example SPX H1 RE-TEST
  SHORT, H8 RE-TEST SHORT, BTCUSD H8 SHIFT LONG) and the newest rev alert
  (SPX M15 SHIFT SHORT), second reply same sha256 (cache hit), `alertsOff`
  false. APK 404,606 B sha256
  `d1a5d3e74f787b9f37390db62d7e7335dc3e536c92395b1c754cbea05c2029ac`,
  staged in both phone folders 21:52 UTC with `.bak-v376` backups (old sha
  `a5269bf3…`), hash match, `termux-open` exit 0; phone had versionCode 98
  installed before staging. Not seen on the phone: code 99 installed, the
  Market Reversals widget added on the home screen, its full and mini cards
  and SYNC / tap (no emulator). No bot, order or position change. Not
  financial advice.
- 2026-12-29 21:30 UTC: **Lock screen card customization** (app v3.76 /
  versionCode 98). User asked for a transparent card at the top left of the
  lock screen with a full range of general customization settings. New
  `LockCardStyle.java`: lock card look and position in app prefs (`lc_*`
  keys): 9 anchors (`lc_pos`, default TL = top left) + X / Y offset
  (`lc_dx`, `lc_dy`, 8 dp steps, ±320 dp, clamped at the screen edge), width
  140-340 dp (default 232), text size 80-140 % (default 100), corner radius
  0-32 dp (default 16), border on/off (default off), text shadow on/off
  (default on), background opacity 0-100 % (default 0 = transparent) with
  dark / light tone, text color white (default) / dark, accent dot color
  green / blue / gold / pink, dim screen behind card on/off (default off),
  show dot / show open trade P/L / show tap hint (all on by default).
  `compactView` builds the small card (transparent, white text with shadow,
  bright P/L colors; top left below the status bar by default); `params`
  applies anchor gravity, base margins and offsets; `summary` gives the
  Overlay widgets look line. `LockCardActivity` now uses `LockCardStyle` for
  the small card and root scrim (transparent by default); the full Pair
  Chart card on tap is unchanged. New `LockCardSettingsActivity` (manifest
  `exported=false`): dark settings screen with a live preview on a
  wallpaper-like box, on / off button, status lines, 3 x 3 anchor grid,
  steppers (offsets, width, text size, radius, background opacity), toggles
  and cycles (border, shadow, background tone, text color, accent dot, dim,
  show dot / P/L / hint), Reset position, Reset all look settings, Done; saves
  at once and keeps the scroll position. `OverlayDashboardActivity` lock card
  is now "Lock screen card (v3.76)", shows the look line and has a "Customize
  lock card" button. `LockCardTest` notification text now says "Lock screen
  card" (channel id and prefs unchanged). `HelpContent` has the "Lock screen
  card (v3.76)" section and version note; `build.sh` 98 / 3.76;
  `Api.USER_AGENT` 3.76. Checks: build 98 / 3.76 OK; manifest xmltree has
  `LockCardSettingsActivity` and `LockCardActivity` (`showWhenLocked=true`,
  `turnScreenOn=false`); widget-layout 21 layouts / 7 info 0 bad; APK
  391,913 B sha256
  `a5269bf31b62ae2978f6c9c3ed70845cceab8c9a78258d45cc34e298884e4703`;
  staged in both phone folders 21:30 UTC with `.bak-v375` backups (old sha
  `94b4a29b…`), hash match, installer opened (exit 0); phone showed
  versionCode 97 installed before staging. Not seen on the phone: code 98
  installed, the transparent top-left card, the Customize screen and its
  preview, and the lock screen card with the new look (no emulator). Test
  only; no server, bot, order or position change. Not financial advice.
- 2026-12-29 (after 20:32 UTC): **Lock screen test works on the phone.**
  User tested app v3.75 (code 97) on the phone and said it works: the small
  Pair Chart card shows over the lock screen and opens the full card. Phone
  check: `com.btmmhack.adrwidget versionCode:97`, Android 17. The test toggle
  in Overlay widgets stays as it is (still labeled test). Test only; no bot,
  order or position change. Not financial advice.
- 2026-12-29 20:32 UTC: **Lock screen test** (app v3.75 / versionCode 97;
  TEST, not a finished feature). User asked if the floating screen tabs can be
  on the lock screen. They cannot: Android hides "Display over other apps"
  windows on the lock screen. User agreed to test a lock screen card instead.
  New `LockCardTest.java`: test pref `lock_card_on`, `chartSlot` (first
  active Pair Chart floating tab), `fsiAllowed` (`canUseFullScreenIntent` on
  Android 14+), notification channel `lock_card` (id 45, high, silent).
  `AdrStatusService` screen receiver calls `LockCardTest.onScreenOn`; 350 ms
  later, when the keyguard is locked, it posts a full-screen intent
  notification pointing to `LockCardActivity` (cancelled on screen off and
  when the activity opens). New `LockCardActivity` (`showWhenLocked`,
  `turnScreenOn=false`, translucent, `USE_FULL_SCREEN_INTENT` in the
  manifest): small white 232 dp card with green dot, pair + time frame, live
  open trade P/L when there is one (same `OpenPositions` colors) and "Pair
  Chart · tap to open"; tap it for the full Pair Chart card (the slot's real
  RemoteViews at its card size; chips work). Tap the chart body / Back =
  small card again; tap outside, Back on the small card, unlock or screen
  off = close. `WidgetOverlayService.latestRv(slot)` added;
  `LockCardActivity` rebuilds the slot card with `requestSlotRender` when it
  has no RemoteViews yet. `OverlayDashboardActivity` list has a "Lock screen
  test (v3.75)" card: status line (full-screen notifications allowed / app
  notifications on / Last status), Turn on / off button, Allow full-screen
  notifications button (`ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT`).
  `HelpContent` has the "Lock screen test (v3.75)" section and version note.
  `build.sh` 97 / 3.75; `Api.USER_AGENT` 3.75. Checks: build 97 / 3.75 OK;
  manifest has `USE_FULL_SCREEN_INTENT` and `LockCardActivity`
  (`showWhenLocked=true`); widget-layout 21 layouts / 7 info 0 bad; APK
  383,721 B sha256
  `94b4a29bfce61cd21cdddb7a63a646856ef346c479aaa8f5f0f6146168722e6f`;
  staged in both phone folders 20:32 UTC with `.bak-v374` backups (old sha
  `38876814…`), hash match, installer opened. Phone showed versionCode 96
  installed before staging. Not seen: code 97 installed, the test card in
  Overlay widgets, the full-screen permission grant, and the lock screen
  card over the lock screen (no emulator). If the system does not start the
  card from the full-screen intent, the notification tap is the fallback to
  test, and the Last line in the test card shows what happened. Test only;
  no bot, order or position change. Not financial advice.
- 2026-12-29 19:52 UTC: **Open trade P/L on the floating screen tabs**
  (app v3.74 / versionCode 96). User approved the mockup
  (`shots/tab_pnl_mockup.png`). `WidgetOverlayService.refreshTab` now checks
  `Api.currentOpenPositions(this).find(pair)` for pair tabs (Pair Chart and
  MM Cycle Guide) and gives the tab a P/L line only for that pair; other
  pairs, NEWS and PLAN tabs keep the old look. `TabView` draws three lines
  when a P/L exists: pair (7.2 sp bold), time frame (5.6 sp) and the colored
  P/L (bold 6.4 sp, shrunk down to fit the 28 x 56 dp tab width; green
  `#059669` profit, red `#DC2626` loss, grey flat). New
  `WidgetOverlayService.refreshTabLabels` redraws the tab labels on the main
  thread; `AdrStatusService.tick` calls it after the 30 s
  `Api.fetchOpenPositions`. New `OpenPositions.tabText`. The widget P/L code
  stays removed (home-screen cards are unchanged from v3.72 except the new
  main screen/help). `build.sh` 96 / 3.74; `Api.USER_AGENT` 3.74;
  `HelpContent` has "Open trade P/L on the tab" in Floating widgets and the
  v3.74 note. Checks: build 96 / 3.74 OK; widget-layout 21 layouts / 7 info
  0 bad; `OpenPositionsJvmTest` 48 checks pass. APK 375,529 B sha256
  `38876814fe344bbed2a4fdef2e527f8cd126901f72d6be038de407586769c579`,
  staged in both phone folders at 19:52 UTC with `.bak-v373` backups (old
  sha `ebfb2a64…600ba36`, the v3.73 widget P/L build), hash match, installer
  opened. Phone showed versionCode 95 when staging; phone server v2.6 and
  `GET /api/open-positions` live (unchanged). Not seen: versionCode 96
  installed and the P/L line on the floating tabs on the phone (no emulator).
  No bot, order or position change. Not financial advice.
- 2026-12-29 19:37 UTC: **Revert of the widget P/L + tab P/L proposal.** User
  said the P/L must sit on the floating screen tabs (edge tabs such as DOW /
  M15), not on the home-screen widgets. The widget P/L code is removed again
  from `ChartWidgetProvider`, `MmPlaybookWidgetProvider`, `widget_chart.xml`,
  `widget_mm_playbook.xml` and `WidgetTheme.apply`; the HelpContent widget P/L
  text is removed. The phone server v2.6 route `/api/open-positions`,
  `OpenPositions.java`, `Api.fetchOpenPositions` and the 30 s tick stay (the
  tabs will use them). Proposal mockup made: `shots/tab_pnl_mockup.png`
  (script `shots/make_tab_pnl_mockup.py`): the 28 x 56 dp edge tab keeps the
  dot, pair and time frame and adds a third line with the colored live P/L
  (`-$660.30` red, `+$125.40` green, auto-fit to the tab width); tabs without
  an open trade stay as they are. Phone has versionCode 95 installed (the
  widget P/L build); no new APK built or staged yet. Waiting for the user OK
  on the mockup before the tab code and the v3.74 build.
- 2026-12-29 19:27 UTC: **Open trade P/L on the pair widgets** (app v3.73 /
  versionCode 95; phone server v2.6). User ask: show the profit and loss of a
  trade on the widget of that pair (for example the US 30 card while in a US
  30 trade), for every pair with an open trade. New phone server route
  `GET /api/open-positions` (worker.mjs + trade_panel.mjs `openPositionsView`,
  loopback only, read only): one `e8_positions_list` call for the active SIM
  account, cached 15 s and shared with the trade panel view; returns symbol,
  side, lots, entryPrice, markPrice and the E8 live `pnl`. App: new
  `OpenPositions.java` (parse, symbol aliases like US 30 -> DOW / NAS100 ->
  NSDQ, money and lots text, profit/loss tone and colour, hedge netting, redraw
  key); `Api.fetchOpenPositions` runs in every 30 s widget tick
  (`AdrStatusService`); `ChartWidgetProvider` shows a colored line under the
  Pair Chart header: `TRADE SELL 2 · P/L -$710.30` (full card) and `P/L
  -$710.30` in place of the pips change on the mini card, at any mini height;
  `MmPlaybookWidgetProvider` shows the same line on the MM Cycle Guide full card
  and the P/L in place of the PLAYBOOK title on the mini card. New `w_pnl`
  TextView in `widget_chart.xml` and `widget_mm_playbook.xml`, styled for both
  themes in `WidgetTheme.apply`; P/L changes are part of the redraw signature.
  `build.sh` 95 / 3.73; `Api.USER_AGENT` 3.73; `HelpContent` has an Open trade
  P/L section for Pair Chart and MM Cycle Guide plus the v3.73 note. Phone
  server v2.6 deployed 19:26 UTC: `trade_panel.mjs`, `worker.mjs`,
  `phone_server.mjs` uploaded with `.bak-v25` backups (sha256 match), `sv
  restart btmmhack-server` (pid 29414), `/health` v2.6. Live checks on the
  phone: `/api/open-positions` returns the open DOW SELL 2 position (pnl moved
  from -710.30 to -660.30 as price moved), `/api/trade-panel` and `/api/charts`
  200. Checks: build 95 / 3.73 OK; widget-layout 21 layouts / 7 info 0 bad;
  `OpenPositionsJvmTest` 45 checks pass; `trade-panel-test` 324 PASS (new
  open-positions view and route cases); `phone-server-test` all pass. APK
  375,529 B sha256
  `ebfb2a64b4e90c7ce976af2cf78ee8dc352af40ac36d80628e04afdb7600ba36`,
  staged in both phone folders at 19:27 UTC with `.bak-v372` backups (old sha
  `c3818020…a164522`), hash match, installer opened. Phone showed app
  versionCode 94 when staging. Not seen: versionCode 95 installed, the P/L
  line on the widgets and the mini card P/L on the phone (no emulator). No
  bot, order or position change. Not financial advice.
- 2026-12-29 19:11 UTC: **Main screen and help restyle** (app v3.72 /
  versionCode 94). User ask: make the main app screen more presentable like
  the web cards, and organize the help text into readable paragraphs.
  `MainActivity` now uses the web card look (deep violet page `#0D0B18`,
  violet cards `#18142B` with `#2C2547` line, violet to pink pill buttons,
  small uppercase section titles: Status, Live updates, AI Desk button,
  Overlay widgets, Pages, Help). Buttons keep the same labels and actions;
  status, AI Desk and overlay cards sit in rounded cards. New
  `HelpContent.java` holds the structured help, and `MainActivity.addHelp`
  builds one titled card per topic with short paragraphs, sub-headings and
  pink bullet lists (Quick start, each widget, floating widgets, AI Desk,
  trade panel, settings, pages and private tabs, chip sizes, and short
  version notes). `build.sh` 94 / 3.72; `Api.USER_AGENT` 3.72. Checks:
  build 94 / 3.72 OK; widget-layout 21 layouts / 7 info files 0 bad. APK
  375,529 B sha256
  `c3818020933602002cf4427a0a32b7feb66062715c1dddf7d3cf9b7b9a164522`,
  staged in both phone folders at 19:11 UTC with `.bak-v371` backups (old
  sha `7bdd3145…c8d92c`), hash match, installer opened. The phone showed app
  versionCode 93 when staging (the v3.71 Update was tapped); versionCode 94
  and the new screen/help were not seen on the phone. No server, bot, order
  or position change. Not financial advice.
- Full change logs: `alerts/README.md`, `btmm_desk/README.md`,
  `termux-link/README.md`, `btmm_desk/desk_state.json`.

## License and disclaimer

No license file yet: all rights reserved by the owner. This project is a research and logging tool
plus a manual market-order ticket on the E8 SIM account (AI Desk TRADE
panel; orders only after the user taps confirm, trading switch ON and kill
switch ON). It places no live account orders; the Asia range TYP demo bot
(and the stopped NSDQ bot) place orders on the E8 SIM demo account only.
It is not financial advice.
