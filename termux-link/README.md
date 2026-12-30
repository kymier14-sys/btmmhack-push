# BTMMHACK link (termux-link)

Permanent SSH link between this workspace (the "work machine") and Termux on
the Android phone (`kymiers-s23`). Project name: **BTMMHACK**.

## How it works (Tailscale)

Both sides are in the same Tailscale network (tailnet `kymier14@`):

| Node | Tailscale IP | Runs |
| --- | --- | --- |
| `btmmhack-workspace` | 100.76.254.105 | `tailscaled --tun=userspace-networking` + SSH client |
| `kymiers-s23` (phone) | 100.76.87.66 | Tailscale Android app + Termux `sshd` service on port 8022 |

The workspace reaches the tailnet through tailscaled's local SOCKS5 proxy
(`127.0.0.1:1055`), because a NIC-level TUN device is not available here.
`vm/tailscale-proxy.py` is the SSH `ProxyCommand` for that. The traffic goes
through Tailscale's relay (DERP) because the sandbox blocks UDP.

The address is fixed. No public URL exists anymore.

## Phone side

- `termux-services` (runit) supervises services; `runsvdir` is started by the
  boot script `~/.termux/boot/btmmhack.sh` (and by the Termux profile hook).
- `sshd` service: `sshd -D -e`, listens on all interfaces (including `tun0`),
  port 8022. Logs: `$PREFIX/var/log/sv/sshd/current`.
- `termux-wake-lock` keeps Android from freezing Termux. Set Termux battery to
  "Unrestricted" in Android settings.
- `btmmhack-alertclient` service (termux-services): runs
  `~/btmmhack-alerts/termux-client.mjs` (from `alerts/termux-client.mjs`). It
  polls the alert Worker and posts Android notifications through Termux:API,
  so alerts arrive with the browser closed. Installer:
  `phone/install-alert-client.sh`. Installed and running since 2026-12-22
  11:23 UTC (service pid 31434 under runsvdir; `termux-api` 0.60.1).
  The Worker was updated 2026-12-22 12:52 UTC: weekly high/low levels now
  roll up 15m E8 candles (not daily). The 12-pair selection and alert list
  were kept.
  **Updated 2026-12-22 14:29 UTC:** the phone client now renders tracker alerts
  (`type: "tracker"`) from `a.title` / `a.body`; old weekly alerts keep the old
  text builder. The old client showed the two earlier tracker alerts as
  "touched last week LOW". Service restarted (pid 10779, one copy, heartbeat
  `alerts=14 new=0 seen=14 lastRun=1797949583`); old file kept as
  `~/btmmhack-alerts/termux-client.mjs.bak-2026-12-22-v1`. A one-line import
  test on the phone printed the tracker title/body correctly. No live tracker
  alert has been notified yet.
  **Updated 2026-12-22 23:09 UTC:** the client now honors the dashboard
  alerts ON/OFF switch. If `/api/status` reports `alertsOff: true` it sends no
  notification and marks the current alerts as seen; alerts recorded while OFF
  (`muted: true`) are skipped too, so turning alerts back ON sends no old
  notifications. Old file kept as
  `~/btmmhack-alerts/termux-client.mjs.bak-2026-12-22-v2`; sha256
  `7ea34c73...`; service restarted (pid 27409). Live check: phone log line
  `alerts are OFF on the dashboard: 34 alert(s) on server, no notifications`
  while OFF; back ON `--once` returned `notified:0 muted:0`.
- **2026-12-28 (Asia range TYP bot; NSDQ 247utc bot stopped):** the NSDQ
  `247utc` demo bot service `btmmhack-nsdqbot` was stopped with `sv down`
  (state flat, 0 trades today, no order open; files stay in
  `~/btmmhack-bot`). New service `btmmhack-asiabot`
  (`$PREFIX/var/service/btmmhack-asiabot/run`: `exec python3
  "$HOME/btmmhack-bot/scripts/asia_typ_demo_bot.py" --arm >>
  "$HOME/btmmhack-bot/out/asia_bot_stdout.log" 2>&1`, log service with
  `svlogger`, runs at boot through runsvdir, no `finish` file) runs the
  Asia range TYP demo bot (`~/btmmhack-bot/scripts/asia_typ_demo_bot.py` =
  `btmm_desk/scripts/asia_typ_demo_bot.py`, data
  `~/btmmhack-bot/data/asia_5m_6m.json`, E8 key from
  `~/btmmhack-server/env`, state/log under `~/btmmhack-bot`). Log:
  `$PREFIX/var/log/sv/btmmhack-asiabot/current` and
  `~/btmmhack-bot/out/asia_bot.log`; starts at 18:42:53 UTC. `sv` from the
  ssh shell needs `SVDIR=$PREFIX/var/service`. It trades only the E8 SIM
  demo account and leaves the manual BTCUSD positions alone.
- **Cancelled 2026-12-23 (Pair Chart notification rebuild):** the NSDQ demo
  bot project is cancelled. Removed from the phone at 20:10 UTC:
  `btmmhack-nsdqbot`, `btmmhack-botstatus` (service dirs and their log dirs),
  `~/btmmhack-bot` and `~/btmmhack-server/bot.db`. The text below is history.
- `btmmhack-nsdqbot` service (termux-services): the NSDQ demo bot (strategy
  `0800_30m --arm`) from `~/btmmhack-bot` (script copy of
  `btmm_desk/scripts/nsdq_demo_bot.py`, E8 key in `e8_api_key` mode 600, state
  and log under the same folder). Moved from the cloud workspace 2026-12-22
  11:33 UTC. Needs `pip install tzdata` for the New York clock. A clean exit
  (trip wire) writes a `down` file and waits for `sv up`; other exits wait
  20 s before restart. Log: `$PREFIX/var/log/sv/btmmhack-nsdqbot/current`.
  **Updated 2026-12-22 22:35 UTC:** the armed bot now polls the alert Worker
  for a close-only flatten command (from the widget FLATTEN cell) with the
  key in `~/btmmhack-bot/bot_publish_key`; it closes the NSDQ position with
  `e8_position_close` and cancels working NSDQ orders with `e8_order_cancel`
  on the SIM demo account only, and records its own trade as `FLATTEN`. Old
  script kept as `~/btmmhack-bot/scripts/nsdq_demo_bot.py.bak-2026-12-22-v1`;
  service restarted 22:35:49 UTC (pid 5983); live flat test
  `FLATTEN OK command fl-1797978970-602c: already flat`.
- `btmmhack-botstatus` service (termux-services): runs
  `~/btmmhack-bot/scripts/bot_status_publisher.py --strategy 0800_30m
  --interval 10` (source `alerts/bot_status_publisher.py`). Read only: it
  reads the bot state file, log tail, trade CSV and `sv status`, then POSTs
  the status to the alert Worker every 10 s with the key in
  `~/btmmhack-bot/bot_publish_key` (mode 600). Installer:
  `phone/install-bot-status.sh`. Installed 2026-12-22 15:57 UTC (pid 6829
  after a 16:03 UTC restart). Status page:
  https://btmmhack-alerts.btmmhack.workers.dev/bot ; Android widget APK (v1.4,
  resizable 4x3 table in the G-Labs Market Maker Dashboard look, FLATTEN cell
  with confirm dialog, company logo in the title cell and as the app icon):
  `~/storage/downloads/BTMMBotWidget.apk` (same file in
  `~/btmmhack-widget/BTMMBotWidget.apk`, sha256
  `a8bf06f3ff6a77cc6dfcf1536864c84e8ddf58d42604417e376b96e45050d826`;
  the user updated it: installed `base.apk` hash matches, versionCode 5). A
  second app, `BTMM 3x ADR`, shows the /tracker Market Maker all-pairs table on
  the home screen (v1.3: repeated rows fixed with `removeAllViews`, company
  logo in the title cell and as the app icon): APK v1.3
  `~/storage/downloads/BTMMAdrWidget.apk` (same file in
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk`, sha256
  `bfb245ae34679390f76698c23f6731bda8e4af8771ed10d254a27b1e73636d2b`;
  the user updated it: installed `base.apk` hash matches, versionCode 4; the
  table display, SYNC tap and resizing were not seen; Start live updates,
  battery setting and widget setup need the user's taps). Since v1.4 (2026-12-23
  02:13 UTC) the same app also has a second widget, **3 Page Dashboard**
  (`DashWidgetProvider`): pages 1 ALERTS (`/`), 2 TRACKER (`/tracker`), 3 DEMO
  BOT (`/bot`); blue `‹` `›` cells in the top bar change the page, pink SYNC
  refreshes, tap opens the page shown. APK v1.4 sha256
  `2e4169a4561beca35f5d15594993b8cf4b015586f7c67254feea8648fb037cba`
  (58,586 bytes) in the same two places, installer opened 02:13 UTC, phone
  still on versionCode 4 until the user taps Update; widget display, arrows,
  SYNC and resize not seen. v1.5 (2026-12-23 02:21 UTC) adds tactile feedback:
  the `‹` `›` arrows, SYNC and the table tap give one short vibration
  (`Haptic.java`, `OpenActivity.java`, `VIBRATE` permission); APK sha256
  `725019362ba1f5804aeec12a8fa6e608fb5c67c80c2afb2e6e684208ae95b349`
  (58,586 bytes) in the same two places, installer opened 02:21 UTC, phone was
  on versionCode 5; the vibration itself was not felt or seen. v1.6 (2026-12-23
  02:45 UTC) adds a third widget, **Pair Chart** (`ChartWidgetProvider` +
  pair picker `ChartConfigActivity`): one widget per watchlist pair, D1
  candles from the new Worker endpoint `/api/charts` with the Asia range
  (00:00–07:00 UTC) as a gold band and AH / AL lines, live last price from
  `/api/tracker`, tap opens `/tracker`, SYNC and tap vibrate. APK sha256
  `41be7c3821c979fbaf5d97d6e4144b2a8f69370b0c850fb68deb17095af8168a`
  (75,277 bytes) in the same two places, installer opened 02:45 UTC; the user
  tapped Update, `pm` shows versionCode 7 at 02:46 UTC; the chart display, pair
  picker and taps were not seen. v1.7 (2026-12-23 03:10 UTC) changes the Pair
  Chart look to the FxBlue card style: white card, logo + pair name + `M5` +
  session date + state chip + pink SYNC, mini chart of today's Asia session
  (00:00-07:00 UTC, to the London open) in M5 candles merged from the 1-minute
  candles the Worker already fetches, gold dashed Asia box (high/low) that
  grows during the session and covers the full width after 07:00 UTC, live
  price line, footer with Asia high/low/pips; `/api/charts` v2. APK sha256
  `69538d344e53050511ce5f63f6bbba45e1fa8f485c59ce5dd703deb2e3c11346`
  (75,353 bytes) in the same two places, installer opened 03:11 UTC; the user
  tapped Update, `pm` shows versionCode 8 at 03:12 UTC and the installed APK
  hash matches (`69538d34…`). The card look, box and live line were not seen
  on the phone. v1.8 (2026-12-23 03:32 UTC) adds the News Releases widget
  (4th widget): high-priority economic releases from the ShowMyTrades
  calendar through the Worker (`/api/news`, page `/news`), `NEXT` countdown
  line, two blue toggles (HIGH / HIGH+MED, TODAY / 24H / WEEK), upcoming
  releases only. APK sha256
  `06fb9dc87a74256fba71b332bc1b030aa723fe9518232a439d80e5e30486ee9f`
  (83,767 bytes) in the same two places, installer opened 03:32 UTC; phone was
  on versionCode 8; the widget was not seen on the phone. v1.9 (2026-12-23
  03:46 UTC) makes the News Releases widget resizable down to 1x1 cell
  (`minResize` 40 x 40 dp) and adds a mini card below 162 x 174 dp (NEWS +
  state chip, currency + UTC time, `in 10h 02m`, title when tall, the two
  blue toggles; tap = /news). APK sha256
  `1ef12e6cce49be252a1124e6fbe495846b47bc01e9c7ae81e51c1582ec39ce55`
  (87,940 bytes, versionCode 10) in the same two places, installer opened
  03:46 UTC; phone was on versionCode 8. v2.0 (2026-12-23 04:04 UTC) removes
  the candle limit of the Pair Chart: today's M5 candles run from 00:00 UTC
  to the newest candle (up to 288), the gold box stays 00:00-07:00 UTC, and
  the axis spans the day; Worker `/api/charts` has `buckets` 288 and
  `asiaBuckets` 84 (wire stays v2). APK sha256
  `a7bb272eca2eed0b4de264ad4038a890e0765213dea5fac36dc5de4094a89d65`
  (87,940 bytes, versionCode 11) in the same two places, installer opened
  04:04 UTC; phone had versionCode 10 (v1.9 installed). v2.1 (2026-12-23
  04:25 UTC) makes the Pair Chart resizable down to 1x1 cell (`minResize`
  40 x 40 dp) with a mini card below 162 x 174 dp (pair name + state chip,
  live price, session change in pips when tall, tiny close-line chart with
  the gold Asia band; tap = /tracker). APK sha256
  `c531e1187bb527465a81d7c42226995b5f2962393be05f990069e4f0d2ba527d`
  (92,114 bytes, versionCode 12) in the same two places, installer opened
  04:25 UTC; phone had versionCode 11 (v2.0 installed, hash `a7bb272e...`).
- `btmmhack-server` service (termux-services): the BTMMHACK phone server
  (`~/btmmhack-server/scripts/phone_server.mjs` + the unchanged worker modules
  worker.mjs, adr_tracker.mjs, bot_status.mjs, pair_chart.mjs,
  news_calendar.mjs, ui_fx.mjs, box_alert.mjs, asia_report.mjs; 9 modules). It replaced the Cloudflare Worker on 2026-12-23 04:41 UTC
  because of the Cloudflare usage alert limits. Node 24 on the phone; HTTP on
  `0.0.0.0:8787` (`http://127.0.0.1:8787` on the phone, pages `/`, `/tracker`,
  `/bot`, `/news`, `/asia`, `/box`, API `/api/*`, plus `/health`; from the VM use the tailnet
  address `http://100.76.87.66:8787` through the tailscaled SOCKS5 proxy
  `127.0.0.1:1055`). Data: `~/btmmhack-server/kv.json` (state, catalog,
  alerts_off; migrated from KV at 04:40 UTC, 103,081 B), `~/btmmhack-server/bot.db`
  (SQLite, bot status + flatten command), `~/btmmhack-server/env` (mode 600:
  E8_API_KEY, NTFY_TOPIC, UI_KEY, BOT_KEY, FLATTEN_KEY, GEMINI_API_KEY for the
  daily Asia report AI review), log
  `~/btmmhack-server/server.log` (one `tick ok` line per 2 minutes). The tick
  runs 4 s after start and then at even UTC minutes. Installer:
  `phone/install-phone-server.sh`; upload script: `vm/upload-phone-server.sh`
  (uploads modules + env, optional kv.json). Installed 04:41 UTC, restarted
  04:42:02 UTC (pid 8072) with the fixed tick summary. Phone-side clients now
  call `127.0.0.1:8787`: `termux-client.mjs` v1.1 (service restarted 04:42:52,
  heartbeat alerts=34 new=0), `bot_status_publisher.py` (restarted 04:42:53),
  `nsdq_demo_bot.py` (restarted by `sv restart` 04:42:52; TERM exit + finish
  20 s -> BOT START 04:43:16, pid 8483, ARMED DEMO flat; flatten test
  `fl-1798001009-qyx7` -> `FLATTEN OK ... already flat` 04:43:38). Old files
  kept as `*.bak-2026-12-23-v1` next to each. Phone app v2.2 (versionCode 13)
  calls `http://127.0.0.1:8787` and allows cleartext for localhost only;
  installer opened 04:43:59 UTC, phone was on versionCode 12 then. Cloudflare:
  cron schedule removed 04:41:27 UTC; the Worker script stays deployed but
  idle (frozen state last written 04:42:23 UTC)   until the app update is confirmed. Updated 06:44 UTC (v1.2, pid 26103; pid
  29205 after the 06:51 UTC restart with the calibrated AI bias guide): box
  sweep alert (push text = symbol + timeframe only), daily Asia bias report at
  03:30 America/Chicago (rule score + Gemini review, page `/asia`, KV
  `asia_report`), `GEMINI_API_KEY` in the phone env, alert client v1.2 (pid
  26112; type `box` and `asia` titles). Upload: 9 modules. 09:21 UTC: v1.3 (pid
  9698): box live paper record + `/box` page (box push click opens `/box`),
  Asia report end-of-day grade at 15:00 America/Chicago, push only on
  SELL/WATCH (`BTMM_ASIA_PUSH=always` pushes every day), scaled anomaly
  threshold, partial-data flag, failure push after two failed tries, weekend
  skip, AI brief context (1h/2h, week levels, ADR, cycle) and 14-day scorecard.
- Disabled on purpose (`down` file set): `btmmhack-bridge` (WebSocket to TCP)
  and `btmmhack-tunnel` (cloudflared quick tunnel). They were the old public
  route. Turn them on again only as a fallback: `sv up $SVDIR/btmmhack-tunnel`
  and `sv up $SVDIR/btmmhack-bridge` (the old quick-tunnel logs stay under
  `$PREFIX/var/log/sv/`).

## Workspace side

The SSH key pair is `~/.ssh/termux_link` (private) and `~/.ssh/termux_link.pub`
(public, embedded in `phone/setup.sh`). Login is key-only.

Tailscale is installed at `~/.local/tailscale/` (binary + state). The state
keeps this node's identity, so a restart rejoins the tailnet without a key.

In a new chat session, run:

```sh
# 1. start tailscaled and check the link
bash termux-link/vm/tailscale-up.sh

# 2. run a command on the phone
sh termux-link/vm/connect.sh u0_a349 'uname -a'

# or open an interactive shell (default user is u0_a349)
sh termux-link/vm/connect.sh
```

Secrets (Freebuff, Project settings → Secrets):

- `btmmhack_workspace`: Tailscale auth key (used only if the workspace is
  logged out; `TAILSCALE_AUTHKEY` holds a wrong/old API token and is unused).
- `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_API_EMAIL`: Cloudflare Global API Key
  and email. Valid, but on hold: the account has no domain, and a named tunnel
  needs one.

## Fallback: WebSocket + Cloudflare quick tunnel

If Tailscale is not usable, the old route still exists in files:

- `phone/bridge.mjs`, services `btmmhack-bridge` / `btmmhack-tunnel`,
  `vm/connect-ws.sh`.
- `sh termux-link/vm/connect-ws.sh wss://<name>.trycloudflare.com u0_a349`
- The quick-tunnel address changes at every cloudflared start.

## GitHub upload (2026-12-23 05:05 UTC)

- Repo: https://github.com/kymier14-sys/btmmhack (**private**, branch `main`),
  created 05:03 UTC. On `main`: `.gitignore` and `README.md` only.
- The GitHub app tools send a file's content inside the chat call, so the
  full project (sources, docs, `shots/`, reports; about 6-8 MB) cannot go
  through them. Full push needs `GITHUB_TOKEN` in Freebuff (Settings ->
  Project settings -> Secrets): fine-grained token for `btmmhack` with
  Contents read and write (or a classic token with `repo` scope).
- Never upload: `alerts/*-key.txt`, `alerts/ntfy-topic.txt`, `keystore.pass`,
  `*.jks`, `build/`, `dist/`, `btmm_desk/data/`, `btmm_desk/out/*.csv`,
  logs, `.gemini-advice.txt` (all in `.gitignore`).


## Eastern Time everywhere (2026-12-23 ~14:45 UTC)

User: "please change everything to Eastern standard time and I mean
everything". All times now use `America/New_York` (ET).

- **Phone server v1.4 (pid 21512):** 7 changed modules uploaded
  (`phone_server.mjs`, `worker.mjs`, `box_alert.mjs`, `asia_report.mjs`,
  `adr_tracker.mjs`, `news_calendar.mjs`, `bot_status.mjs`; backups
  `*.bak-et`), 2 bot scripts uploaded to `~/btmmhack-bot/scripts/` (backups
  `*.bak-et`). Server log lines are now `YYYY-MM-DD HH:MM:SS ET`
  (`2026-12-23 09:27:06 ET tick ok (timer)`). Asia report 03:30 ET (08:30 UTC
  in winter, 07:30 UTC in summer), grade 15:00 ET (20:00 UTC in winter).
  Pages `/`, `/asia`, `/box`, `/news`, `/tracker`, `/bot`: 0 "UTC", 0
  "Chicago / CST / CDT". `/api/bot` live: `lastBarEt` "2026-12-23 09:20 ET",
  `windowLabel` "Box 08:00-09:00 ET · Entries 09:00-15:00 ET", `nextChange`
  "Next interval 09:30 ET"; bot ARMED DEMO, flat; alert client heartbeat ok.
- **Data:** `kv.json` migrated (backup `kv.json.bak-et`): `asia_report.tz`
  -> `America/New_York`, `localTime` "04:30", 12 rows `lastEt`; in `state`
  24 stored `time` fields and 2 `weekday` fields recomputed in ET.
- **Termux:** `export TZ="America/New_York"` added to `~/.bashrc`,
  `~/.profile`, `~/.termux/boot/btmmhack.sh` and the sv run scripts of
  `btmmhack-server`, `btmmhack-alertclient`, `btmmhack-botstatus`,
  `btmmhack-nsdqbot` (backups `run.bak-et`); services restarted. An
  interactive Termux shell and the services use ET
  (`TZ=America/New_York date` -> `Wed Dec 23 09:27:59 EST 2026`). The
  Android system time zone is still `America/Chicago`: `settings put global
  time_zone America/New_York` fails with SecurityException. The user must set
  Settings > Date & time > Time zone > Eastern (New York); the phone clock
  and the time shown by other apps follow it.
- **Android app v2.4 (versionCode 15):** `android/btmm-adr-widget/dist/BTMMAdrWidget.apk`,
  100,531 bytes, sha256
  `fffd711fc6a57be86ad5d1ec7f6c8a67902d5a5aa5d5fbb2ee062798e752f510`,
  apksigner v2+v3. All five widgets format clock times in ET with the `ET`
  label: 3x ADR Dashboard (run time "HH:mm ET", footer "Run HH:MM ET · 3x
  today"), 3 Page Dashboard, Bot Status (activity and labels "HH:MM ET"),
  Pair Chart (time axis and footer "Asia HH:mm-HH:mm ET", rules text),
  News Releases (release times "HH:mm ET", NEXT line, TODAY window on the ET
  day). Help texts, the forecast/chart rules, widget descriptions and the
  chart layout placeholder now say ET. `build.sh` builds versionCode 15 /
  versionName 2.4. Copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0 (installer opened). The user must tap Update. Not seen: the widgets
  after Update, the chart axis/footer on the phone.
- **Checks:** JS tests pass (box 48, asia-report 95, phone-server 78, test,
  test-e2e, tracker 69, chart 126, news 130/130, bot 52); `node --check` and
  `py_compile` pass on the phone copies. Not checked: live scheduled 03:30 ET
  run (first 08:30 UTC), 15:00 ET grade run (first 20:00 UTC), a live alert
  push with ET text. Research only. Not financial advice.


## Blank alert cards fixed + glow outline moved to the widgets (2026-12-23 ~15:00 UTC)

- **Why the alert cards looked blank:** box sweep alerts hold only symbol +
  timeframe ("NSDQ 5m") as `title` and `body` (push text rule), and the home
  page list printed only that title. `worker.mjs` now adds the sweep detail to
  the box cards on the page (swept / box low-high / closed back at); the push
  text and the Termux notification stay "NSDQ 5m". Weekly high/low alerts have
  no `title`/`body`; the page builds their text (not blank).
- **Glow outline:** removed from the web pages (`ui_fx.mjs`: button press look
  stays; no `.fx-frame` / `.fx-laser` / `.fx-beam`). It is on the Android
  home screen widgets now: app v2.5, versionCode 16, 104,627 B, sha256
  `d991d840d48e6e34a52609c42c57c75139ba3a5c26626059c7a7c85459482457`.
  All 7 widget layouts are wrapped in a `FrameLayout` with a transparent
  `w_glow` ImageView on top; `Glow.java` draws the frames (blue comet
  clockwise 7 s, gold counterclockwise 9 s, halo, white-hot head) and
  `AdrStatusService` sends 8 frames per second while the screen is on.
  APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0 (installer opened). The user must tap Update. Not seen: the glow on
  the phone screen, the widgets after Update, the tap targets.
- **Server:** `worker.mjs`, `ui_fx.mjs`, `box_alert.mjs` uploaded (backups
  `*.bak-fx`), server restarted 14:55 UTC (pid 6902, v1.4). Pages have no
  `fx-frame` / `fx-beam` / `fx-laser`, press fx present; home page shows the
  box sweep numbers. Tests pass (phone-server 80, box, asia-report, test,
  test-e2e, tracker, chart 126, news 130/130, bot). Not financial advice.

## Pair Chart H1 + last week box (2026-12-23 ~18:00 UTC)

- Phone server v1.4 (pid 29471 after the 17:53 UTC restart): `/api/charts` v3
  serves H1 candles of last week + this week and the last-week box (new
  `st.h1charts`; old M5 `st.charts` stays for box alerts + Asia report).
  Uploaded `pair_chart.mjs`, `worker.mjs`, `phone_server.mjs` (backups
  `*.bak-h1`). Ticks ok, `h1Charts` 12, errors 0; 12 pairs, all boxes equal
  the `/api/status` levels. Details in `alerts/README.md`.
- App **v2.6** (versionCode 17, 108,723 B, sha256
  `c7aa095394ee95fb4efb4f3ebd215abe3f99a766466489a881c67b7ea46641f1`): H1
  last-week box card as in the approved mockups; mini card with the 2-week
  close line and gold band. APK copied to `~/storage/downloads/BTMMAdrWidget.apk`
  and `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. The user must tap Update; the old v2.5 app shows STALE until then.
  Not seen: the card on the phone screen, the update tap. Research only.
  Not financial advice.

## Widget glow: logo colors, 50 % smaller, 25 % slower (2026-12-23 ~18:10 UTC)

- App **v2.7** (versionCode 18, 108,723 B, sha256
  `99873ff89da89d2a4779ade1ac9df239e91f8ae9e6d236457f3cb85e4f801d88`):
  `Glow.java` uses the two logo colors (blue `#2BA9E0`, orange `#F15A24`),
  the comets are 50 % smaller and 25 % slower (blue 8.75 s, orange 11.25 s
  per lap). Includes the v2.6 H1 card. Preview:
  `shots/preview_widget_glow_logo_2026-12-23.png`.
- APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. The user must tap Update. Not seen: the glow on the phone screen.
  Research UI only. Not financial advice.


## Pair Chart time frame button: H1 + M15 Asia range (2026-12-23 ~18:35 UTC)

- Phone server v1.4 (pid 12980 after the 18:18 UTC restart): `/api/charts` v4
  serves both Pair Chart cards: H1 last-week box (unchanged fields) plus M15
  Asia range card (`m15` 15-minute candles of today, `asiaH` / `asiaL`,
  `day`, `closed`, `sessUpdatedAt`; top-level `v:4, m15:900,
  asia:{from:0, to:25200}`). Uploaded `pair_chart.mjs`, `worker.mjs`
  (backups `*.bak-tf`). Tick ok, `charts` 12, `h1Charts` 12, errors 0;
  `/api/charts` 12 symbols, 74 M15 rows each, errors []. Details in
  `alerts/README.md`.
- App **v2.8** (versionCode 19, 112,819 B, sha256 `0837dbd9afffb3a366a8987a420ea0217a81047ed6a62812262f2a5dfca3b513`):
  the H1 tag on the Pair Chart card is now a blue time frame button (`H1`
  / `M15` with a down arrow, own tap action like SYNC). A tap changes that
  widget between the H1 last-week box card and the M15 Asia range card
  (15-minute candles of today, gold Asia range box 00:00-07:00 UTC, ASIA
  tag, live last price). Each widget keeps its own time frame. Mini card
  follows it. Includes the v2.7 logo-color glow.
- APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. The user must tap Update; the old v2.7 app shows STALE until then.
  Not seen: the M15 card and the time frame tap on the phone screen.
  Research UI only. Not financial advice.


## Pair Chart H8 last-month box (2026-12-23 ~18:45 UTC)

- Phone server v1.4 (pid 20377 after the 18:36 UTC restart): `/api/charts` v5
  serves three Pair Chart cards: H1 last-week box (unchanged), M15 Asia range
  (unchanged) and H8 last-month box (new): `monthStart`, `h8` 8-hour candles
  of last month + this month (00:00 / 08:00 / 16:00 UTC, built from E8
  60-minute candles), `h8BoxH` / `h8BoxL` last month's high / low,
  `h8UpdatedAt`; top-level `v:5, h8:28800, monthStart, monthFrom`. New state
  `st.h8charts` (two 60m fetches per pair once per UTC day). Uploaded
  `pair_chart.mjs`, `worker.mjs`, `phone_server.mjs` (backups `*.bak-h8`).
  Ticks ok, `h8Charts` 12, errors 0; `/api/charts` 12 symbols, 122 H8 rows
  each (BTCUSD 159), boxes match raw E8 November data. Details in
  `alerts/README.md`.
- App **v2.9** (versionCode 20, 116,915 B, sha256 `8a6e6b42b719f204bfa0e360593f26c83f88b9bf1e8580bad71c5a2dfa36ad4f`):
  the blue time frame chip now cycles H1 -> M15 -> H8 (each widget keeps its
  own time frame). H8 card = 8-hour candles of last month + this month, gold
  box around last month's high and low (LAST MONTH tag), chip "2 months",
  footer "Last month Nov 2026 ET . H . L . pips". Includes the v2.8 M15 card
  and the v2.7 logo-color glow.
- APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (hash matches), `termux-open`
  exit 0. The user must tap Update; the old v2.8 app shows STALE until then.
  Not seen: the H8 card and the chip cycle on the phone screen. Research UI
  only. Not financial advice.

## Pair Chart notifications + NSDQ demo bot cancelled (2026-12-23 ~19:57 UTC)

- User request (approved design): cancel the NSDQ demo bot project; the one
  notification service is rebuilt on the three Pair Chart cards (leg A on
  touch, 25-pip sweep, leg B on return; M15 starts at 07:00 UTC). Design doc:
  `docs/superpowers/specs/2026-12-23-notifications-design.md`.
- Workspace: `alerts/pair_alerts.mjs` (new engine), `alerts/worker.mjs`
  (no ntfy push, `st.alerts` = Pair Chart alerts only, `POST /api/run` needs
  `x-ui-key`, bot routes removed), `alerts/phone_server.mjs` v2.0 (no D1, no
  push, no bot routes, env `E8_API_KEY`, `UI_KEY`, optional `GEMINI_API_KEY`),
  `alerts/termux-client.mjs` v1.3 (Pair Chart leg A / leg B, leg B updates
  the leg A notification), `alerts/asia_report.mjs` (record only with a push
  function). `vm/upload-phone-server.sh` and `phone/install-phone-server.sh`
  now upload 9 modules with `pair_alerts.mjs`, no `bot_status.mjs`, no
  `bot.db`, env with 3 keys. `phone/install-bot-status.sh` removed.
- Bot parts on the phone to remove: services `btmmhack-nsdqbot`,
  `btmmhack-botstatus` (service folders under `$PREFIX/var/service`),
  `~/btmmhack-bot`, `~/btmmhack-server/bot.db`. The bot was flat
  (`openTrade: None`, last log `FLATTEN OK ... already flat`), so no FLATTEN
  is needed. The old keys `NTFY_TOPIC`, `BOT_KEY`, `FLATTEN_KEY` are stripped
  from `~/btmmhack-server/env` in place (values never printed).
- App v3.0 (versionCode 21): four widgets, 2 Page Dashboard (pages 1 ALERTS
  `/`, 2 TRACKER `/tracker`; footer Page 1/2, 2/2), no Bot Status widget, no
  FLATTEN cell/activity, no flatten key in `build.sh`. sha256
  `00b17e973f686b67c211b99019b58dce65997ed8969666d84c2e7047fdfd12cf`,
  100,387 B.
- **Phone live at 20:16 UTC**: the phone came back on Tailscale at ~20:08
  UTC. Backups: `kv.json.bak-notify`, `scripts/*.mjs.bak-notify`,
  `env.bak-notify` (mode 600), `termux-client.mjs.bak-notify`. Uploaded
  `worker.mjs`, `phone_server.mjs`, `pair_alerts.mjs`, `asia_report.mjs`
  (scripts) and `termux-client.mjs`; `env` now has 3 keys (`E8_API_KEY`,
  `UI_KEY`, `GEMINI_API_KEY`), no value printed. `sv down` on the two bot
  services, runsv 6727 + svlogd 6728 killed, service dirs `btmmhack-nsdqbot`
  and `btmmhack-botstatus` removed (the nsdqbot supervise dir needed a second
  pass), log dirs removed, `~/btmmhack-bot` and `~/btmmhack-server/bot.db`
  removed; no bot process left; bot was flat (`openTrade: None`, 0 trades
  today), no FLATTEN needed. `btmmhack-server` restarted (pid 22370, then
  pid 23854 at 20:14 UTC after the write-lock fix), `btmmhack-alertclient`
  restarted (pid 22381, v1.3). Service dirs now: alertclient, bridge
  (disabled), server, tunnel (disabled), cloudflared, ssh-agent, sshd.
- Live checks: `/health` ok v2.0; `/api/status` alerts 0, selected 12; `/bot`,
  `/api/bot`, `/api/bot/flatten`, `/api/bot/publish`, `/api/bot/command` all
  404; `POST /api/run` and `/api/test-alert` without a key 403; `/api/charts`
  v5, 12 symbols, errors 0; pages 200. First tick 20:10:23 UTC (3,452 ms):
  `pairAlerts` v1 bootstrapped, 72 edges (H1 / M15 / H8, 24 each, all read
  from the current price), 12 symbol cursors.
- Lost-update race found live: the first test alert (20:12 UTC) was wiped by
  the tick that was running at the same time. `phone_server.mjs` now runs
  `runTick`, `/api/test-alert`, all POST routes and the Asia report / grade
  in one write queue (`withStateLock`); GET stays immediate. Uploaded the fix
  at 20:14 UTC; `phone-server-test.mjs` adds a slow-tick + test-alert case.
- Notification test (live, 20:14:46 ET): `all` -> `test-TEST-H1-HIGH-A-1798056885`
  and `-B-...`; alert client log: leg A at 20:14:50, leg B at 20:14:52
  (`Pair Chart · TEST H1`), both in `seen.json`, leg B `notifyId` = leg A id;
  tick at 20:16:03 UTC kept `alerts: 2`, errors 0. Not seen: a real E8 touch
  alert and the notification on the phone screen.
- APK v3.0 (100,387 B, sha256 `00b17e97...d12cf`) copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
  match; `termux-open` exit 0. The user must tap Update; the new app screens
  were not seen. Not financial advice.
- Pair Chart M5 + M1 cards (wire v6, 21:01 UTC restart): uploaded
  `pair_chart.mjs`, `worker.mjs`, `phone_server.mjs` (backups
  `*.bak-m5m1`, sha256 match), `sv restart btmmhack-server` -> pid 6231.
  Tick 21:02:03 UTC (8,447 ms): `shortCharts` 12, errors 0 (first run: 24
  short-chart history calls, resolution 5 + 1 for 12 pairs). Tick 21:04:03
  UTC (3,447 ms, normal path): `shortCharts` 12, errors 0; `/api/charts` v6
  (306,297 bytes): `m5` 24 buckets + box on the last 12, `m1` 120 candles
  + 3 boxes, window slid with the new minute. `kv.json` 540K.
- APK v3.1 (108,579 B, sha256 `21d81cd7...dcd6f`, versionCode 22 /
  versionName 3.1) copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
  match; `termux-open` exit 0. The user must tap Update; the M5 / M1 cards
  were not seen on the phone screen. Not financial advice.
- **Dashboard pairs follow the Pair Chart widgets (2026-12-23 21:30 UTC):**
  design `docs/superpowers/specs/2026-12-23-widget-pairs-design.md`
  (approved). `phone_server.mjs` sets `x-btmm-local: 1` for loopback
  connections only (incoming value removed) and adds `widgetPairs` to the
  tick summary; `worker.mjs` adds `POST /api/widget-pairs` and
  `widgetPairs` in `/api/catalog`. Backups `worker.mjs.bak-widgetpairs`,
  `phone_server.mjs.bak-widgetpairs`; both uploads hash match; server
  restarted 21:24 UTC (pid 15207); ticks 21:24:49 UTC (3,461 ms) and
  21:26:03 UTC (3,629 ms) ok: `widgetPairs` 0, selected 12, alerts 3,
  errors 0. Checks: POST from the tailnet without key -> 403; loopback POST
  `{"pairs":[]}` -> 200 `applied` false, selected kept, `kv.json`
  `widgetPairs: []`; `/api/catalog` 4 groups (71 pairs), `widgetPairs: []`.
- APK v3.2 (112,675 B, sha256 `f14be10a...0cd6`, versionCode 23 /
  versionName 3.2) copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
  match; `termux-open` exit 0. The user must tap Update and open the app so
  the widget pairs sync to the server. Not seen: the full E8 picker and the
  synced pairs on the phone. Not financial advice.
- **M5 card removed, M1 card only (2026-12-23 21:45 UTC):** design
  `docs/superpowers/specs/2026-12-23-m1-only-short-card-design.md`
  (approved). `pair_chart.mjs` + `worker.mjs` uploaded (hash match 07673db1...aae3
  and e7c7c9fd...35bc; backups `*.bak-m1only`); `/api/charts` v7, `st.shortcharts`
  v2. The v3.2 app had already synced the home screen widgets: 6 pairs
  (widgetPairs GBPUSD, GBPJPY, DOW, NSDQ, SP, BTCUSD; selected GBPJPY first).
  Server restarted 21:42 UTC (pid 20015); ticks 21:42:20 UTC (3,553 ms, 6
  resolution-1 backfill calls) and 21:44:01 UTC (1,773 ms, normal path) ok:
  selected 6, shortCharts 6, widgetPairs 6, errors 0; `/api/charts` v7
  152,396 bytes, 6 symbols with 120 1-minute candles + 2 boxes each, no m5
  keys; `kv.json` 322K.
- APK v3.3 (108,579 B, sha256 `f62e44e9...4654`, versionCode 24 /
  versionName 3.3) copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
  match; `termux-open` exit 0. The user must tap Update; an old M5 widget will
  show the M1 card (not seen on the phone screen). Not financial advice.
- **Widget glow at the screen frame rate (2026-12-23 22:00 UTC):** design
  `docs/superpowers/specs/2026-12-23-glow-vsync-design.md` (approved).
  Android only; server unchanged (last tick 21:58:02 UTC ok, selected 6,
  errors 0). `Glow.java` frame timer at the display refresh rate (60 Hz:
  16.67 ms, 120 Hz: 8.33 ms, re-read every 2 s), cached static layer + sprite
  comets, light glow-only RemoteViews per frame, full widget RemoteViews
  every 1 s. App v3.4 (versionCode 25, 112,675 B, sha256 `3ba8592b...7e4a`)
  copied to both phone paths (hash match), `termux-open` exit 0. The user
  must tap Update; the app shows "Glow outline: target N Hz · sent M fps".
  Not seen: the glow motion and the launcher's drawn frame rate. Not
  financial advice.
- **Glow outline removed completely (2026-12-23 22:05 UTC):** design
  `docs/superpowers/specs/2026-12-23-remove-glow-design.md` (user: "just
  remove it all together"; no replacement animation). Android only; server
  and web page unchanged. `Glow.java` deleted, `w_glow` ImageView out of the
  six widget layouts, `Glow.attach` / `Glow.start` / `Glow.stop` and the app
  "Glow outline" line removed. App v3.5 (versionCode 26, 104,483 B, sha256
  `095edbfc...6c49`) copied to both phone paths (hash match), `termux-open`
  exit 0. The user must tap Update; widgets without the glow not seen on the
  phone screen. Not financial advice.
- **Trade Plan widget + automatic E8 trade log (2026-12-23 23:26 UTC):**
  design `docs/superpowers/specs/2026-12-23-trade-plan-widget-design.md`
  (approved). Server files: `trade_plan.mjs` (new), `worker.mjs`,
  `phone_server.mjs` in `~/btmmhack-server/scripts/` (backups
  `*.bak-tradeplan`; uploads hash match: trade_plan 2e7017bd...0a87, worker
  cf76b281...6815, phone_server be07eb4a...bf0d). `sv restart` 23:26 UTC
  -> pid 13174; `sv status` run. Live shapes of the E8 read tools checked on
  the phone first (`node ~/e8-shapes.mjs`, values masked): accounts use
  `accountId` + `accountNumber`, orders carry `amount`, `realizedPnl`,
  `matchedAt`; SETTLED is empty, FILLED holds every order. Live checks:
  `/health` 200 ok; `/trade-plan` 200 (17,849 B); main page link present;
  tick 18:26:56 ET ok, log line "trade plan sync ok (5 E8 calls, step 1/17, 0
  closed, 0 open)"; tick 18:28:02 ET 2,415 ms with `tradePlan` in the tick
  log; loopback POST `/api/trade-plan/sync` 200 (4 E8 calls, 1,057 ms),
  base 199,124.78 (balance at link), step 1/17, next target 200,120.40, need
  995.62, lots 1.991248 / 0.2655 / 0.39825; second sync -> skipped "too
  soon"; `GET /api/trade-plan/sync` 405; loopback calls count as local
  (`x-btmm-local: 1`, same as `/api/widget-pairs`), the 403 path is covered
  by the unit test. APK v3.6 (121,025 B, sha256 `6b829cf8...6531`,
  versionCode 27 / versionName 3.6) copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
  match; `termux-open` sent. The user must tap Update and add the Trade Plan
  widget. Not seen: the widget and its taps on the phone screen, a closed
  trade in the log, position fields while a trade is open. Not financial
  advice.
- **Trade Plan title follows the account balance; bigger buttons (2026-12-23
  23:41 UTC):** `scripts/trade_plan.mjs` uploaded (hash match
  a17545a3...35f6, backup `trade_plan.mjs.bak-title`); `sv restart` 23:40 UTC
  -> pid 23791; `GET /api/trade-plan` -> `plan.title` "PROP FUNDING",
  `plan.sub` "$199,125" (the ladder base balance; empty when no account is
  linked); `/trade-plan` 200 (17,915 B). App v3.7 (121,025 B, sha256
  `00580088...9450`, versionCode 28 / versionName 3.7): Trade Plan account
  chip 20 % bigger, Pair Chart time frame button about 8 % bigger, title
  fallback "PROP FUNDING". APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk`
  and `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both
  hashes match; `termux-open` sent. The user must tap Update. Not seen: the
  new title and the bigger buttons on the phone screen. Not financial
  advice.
- **Trade Plan widget: exact mirror of the sheet block (2026-12-24 00:00
  UTC):** `scripts/trade_plan.mjs` uploaded (hash match fccd877b...9a69,
  backup `trade_plan.mjs.bak-mirror`); `sv restart` 00:00 UTC -> pid 9001;
  `GET /api/trade-plan` -> title "PROP FUNDING TRADE PLAN", sub "$199,125",
  tpLabels [Forex, Index, N/A], 17 rows, step 1, row 1 200120.4038 /
  995.623899 / 1.991247799 / 0.2654997065 / 0.3982495598, marks 1MONTH /
  2MONTH; `/trade-plan` 200; sync log ok (4 E8 calls, step 1/17). App v3.8
  (121,107 B, sha256 `bbd7151b...f9a6`, versionCode 29 / versionName 3.8):
  mirror widget (sheet title, DEPOSIT / CHANGE cells, blue TP row with the
  sheet labels, 17 sheet rows with sheet precision, current row blue, done
  dim; 4x6 default shows all 17 rows; smaller sizes show the rows around
  the current step). APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk`
  and `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both
  hashes match; `termux-open` sent. The user must tap Update. Not seen: the
  mirror widget on the phone screen, the row window, the taps. Not financial
  advice.
- 2026-12-24 00:26 UTC: **M1-only change reverted** (server wire v6:
  `pair_chart.mjs` = backup `a33042b6...f21b`, M5 card + M1 card again;
  phone backup `pair_chart.mjs.bak-m1rev`; `sv restart` 00:25 UTC, pid
  19247; live `/api/charts` v6: 6 pairs, M5 18-24 buckets, M1 86-120
  candles, errors []; `/trade-plan` 200; `/api/trade-plan` ok) and
  **Trade Plan widget polish** (JSON null -> blank month, no "sync error:
  null" line, 1 dp horizontal row lines). App v3.9 (versionCode 30,
  121,107 B, sha256 `03836f9a...a738`). APK copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.8 kept as `.bak-v38`) and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both
  hashes match; `termux-open` sent. The user must tap Update. Not seen:
  the widgets on the phone screen, the M5 card, the chip cycle, taps. Not
  financial advice.
- 2026-12-24 00:55 UTC: **M15 Asia range card and M1 1-minute card rebuilt**
  (no server change; `/api/charts` stays v6). M15: fixed 96-slot UTC-day
  axis (15-minute slots), gold Asia box = 00:00-07:00 UTC (28 slots) with
  the Asia high/low so far, ET labels 19:00 / 3 h / 19:00, ASIA tag on a
  white plate. M1: new `renderM1`, 120 one-minute slots + 5 ext slots, gold
  30-minute boxes HH:00-HH:30 UTC with 30 MIN tags, dashed H/L extension
  lines, right-axis H/L, hour grid, ET labels. Time frame prefs now store
  labels; old int 3 or 4 reads as M1 (the 1-minute widget shows the M1 card
  again). App v3.10 (versionCode 31, 125,203 B, sha256 `ad77ef4d...a09b`).
  APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.9 kept as
  `.bak-v39`) and `~/storage/downloads/BTMMAdrWidget.apk` in two separate
  calls; both hashes match; `termux-open` sent. The user must tap Update.
  Not seen: the rebuilt cards on the phone, the pref migration, taps. Not
  financial advice.
- 2026-12-24 01:15 UTC: **News Releases widget: Eastern Standard Time made
  explicit + Eastern Time day fix** (app v3.11, versionCode 32, 125,203 B,
  sha256 `53f12326...9396`; phone server `news_calendar.mjs` sha256
  `fb394e2b...2ec4`, backup `.bak-today`, `sv restart` pid 19928, `/news`
  200, `/api/news` ok 19 events). Release times were already ET; rows, NEXT
  line, footer and mini time now carry "EST"/"EDT" (`zoneLabel`,
  `whenLabelZ`). Fixed `NewsData.dayStart` / TODAY window (19:00-24:00 ET
  used the next ET day: no day names, TODAY a day too long) and the /news
  page TODAY end (23:00-24:00 ET slip). JVM probes on live data with device
  TZ Chicago; tests pass: news-test 130, test-e2e, phone-server-test,
  chart-test 282. APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk`
  (v3.10 kept as `.bak-v310`) and `~/storage/downloads/BTMMAdrWidget.apk` in
  two separate calls; both hashes match; `termux-open` sent. The user must
  tap Update. Not seen: the news widget on the phone after Update. Not
  financial advice.
- 2026-12-24 01:20 UTC: **M15 card rebuilt as a 2-hour 15-minute chart with
  the Asia range box where it falls in the window** (not a daily chart; no
  server change). 8 fifteen-minute slots + 5 extension slots (13 columns),
  box = the part of 00:00-07:00 UTC inside the 2-hour window, dashed H/L
  lines 5 slots right, gold H/L on the right, ASIA tag, hour grid, ET labels
  window start / hours / window end, live price line; span chip "2 hours";
  mini with the same window and band. App v3.12 (versionCode 33, 125,203 B,
  sha256 `96976c7c...9f15`). Render harness PNGs checked (live + synthetic
  Asia-end and after-Asia cases + mini); tests pass: chart-test 282,
  test-e2e, phone-server-test, news-test 130. APK copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.11 kept as `.bak-v311`) and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both
  hashes match; `termux-open` sent. The user must tap Update. Not seen: the
  M15 card on the phone after Update. Not financial advice.
- 2026-12-24 01:36 UTC: M15 window preview mockups (no app change): one rolling
  15-minute chart ending at the newest candle with yesterday's closed Asia
  box and today's forming Asia box, 4 window sizes (24 h / 96 candles,
  30 h / 120, 36 h / 144, 48 h / 192) in `shots/preview_pair_m15_*_mock.png`
  + compare sheet `shots/preview_pair_m15_mock_compare.png`. Backup only;
  the card stays v3.12 (2 hours).
- 2026-12-24 01:52 UTC: **Pair Chart live price change on all cards**: dashed blue live
  price line removed (the blue dot stays); the live spread ("spread 0.6",
  ask - bid in pips) is shown under the live price; the LIVE chip breathes
  (two green glow drawables alternate on each rebuild). Server:
  `pair_chart.mjs` + `worker.mjs` uploaded (`~/btmmhack-server/scripts`,
  old files kept as `.bak-spread`, hashes match), `sv restart` (pid 14608);
  the tick reads E8 terminal ticks (`/api/ticks`) into `st.ticks`; /api/charts
  adds `bid`, `ask`, `ticksAt`. App v3.13 (versionCode 34, 125,358 B, sha256
  `4d83f261...ddcf`). Render harness PNGs checked; tests pass: chart-test
  291, test-e2e, phone-server-test, news-test 130, tracker-test, box-test,
  pair-alerts-test, asia-report-test, test. APK copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.12 kept as `.bak-v312`) and
  `~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both
  hashes match; `termux-open` sent. The user must tap Update. Not seen: the
  new label, the spread line and the glowing LIVE chip on the phone after
  Update. Not financial advice.

- 2026-12-24 02:06 UTC: **M15 and M5 Pair Chart cards removed** (user asked
  to delete the 15 minute widget and the 5 minute widget). Phone server
  `scripts/pair_chart.mjs` (sha256 `514ff260...7e2f`) + `scripts/worker.mjs`
  (sha256 `da63d304...35d0`), old files kept as `.bak-v313`, `sv restart`
  (pid 21639); tick 02:05:11 UTC ok (3,187 ms). /api/charts is wire v7:
  122,616 bytes, 6 symbols, each h1 199, h8 123, m1 120 + 3 boxes, bid / ask
  fresh (GBPUSD 1.2777 / 1.27776), errors []; no m15 / m5 keys; shortcharts
  v2 (M1 only), kv.json 262,329 B. App v3.14 (versionCode 35, 117,166 B,
  sha256 `2ede07d9...05ca`): chip cycle H1 -> H8 -> M1, M15 / M5 code
  removed. APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.13
  kept as `.bak-v313`) and `~/storage/downloads/BTMMAdrWidget.apk` in two
  separate calls; both hashes match; `termux-open` sent. The user must tap
  Update. Not seen: the 3-frame chip cycle and the old M15 / M5 widgets on
  the phone after Update. Not financial advice.

### 2026-12-24 02:48 UTC: High/Low Break widget v1 (app v3.15, wire v8)

New widget **High/Low Break** (chart only, no alerts): 5-minute candles of
the previous + current high/low period (15m = 6, 1h = 24, 4h = 96 candles) + 5
empty slots (Line Offset 5), two solid black previous high/low lines from
slot 0 to 5 slots right of the newest candle with small bold "H" / "L"
labels, dotted period grid, ET labels, live price dot + price plate + spread
line, footer "Prev 1h H ... · L ... · ... pips". Blue chip cycles
15m -> H1 -> 4h (default H1), grey chip "5m"; mini card below 162 x 174 dp.
The monitored pairs follow the Pair Chart + High/Low Break widgets together.
Server (`scripts/pair_chart.mjs` sha256 `dc41dbda...94a5`, `scripts/worker.mjs`
sha256 `7cb3929d...41cf`, backups `.bak-v314`; service restarted): new rolling
5-minute buffer `st.hl5charts` v1 (12 h = 144 buckets per pair, merged from
the tick's 1-minute bars; one E8 "5" fetch on the first run of a pair and
after a gap > 7 min); `/api/charts` wire **v8** adds per symbol `hlFrom`
(previous 4h start), `hl5` (5-minute rows from hlFrom to now, max 96) and
`hl5UpdatedAt`. Live (tick 02:45:26 UTC): /api/charts v8, 143,124 bytes, 6
symbols (GBPJPY, GBPUSD, DOW, NSDQ, SP, XAUUSD), hlFrom 1798056000 (20:00
UTC), hl5 70-82 rows each, 5-minute aligned, bid / ask fresh, errors [];
`st.hl5charts` v1, 6 symbols, errors [], up to 144 buckets (11.92 h), kv.json
302,605 B. Tests: chart-test 307, test-e2e, phone-server-test, news-test 130,
tracker-test, box-test, pair-alerts-test, asia-report-test, test pass.
Harness PNGs `shots/preview_hl_break_widget_15m.png`, `_h1.png`, `_4h.png`.
App v3.15 (versionCode 36, 129,526 B, sha256 `99bd72c9...5812`): apksigner
v2 + v3 verified, badging 36 / 3.15. APK copied to
`~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.14 kept as `.bak-v314`) and
`~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
match; `termux-open` sent. The user must tap Update (the old app 3.14 shows
STALE on wire v8 until then). Not seen: the new widget card on the phone
after Update. Not financial advice.

### 2026-12-24 02:55 UTC: 90-minute vertical lines on the High/Low Break chart (app v3.16)

Second indicator from the user's other platform ("90-Min Vertical Lines (24h,
Anchor 7:00 NY)"); inputs screenshot: Anchor Hour (NY time) 9, Anchor Minute
0, Step 90 minutes, black, width 1, solid. Added to the High/Low Break chart
only. No server change (wire stays v8). `HlChartDraw.vlines(fromSec, toSec)`:
lines at 09:00 New York time and every 90 minutes around the clock (24 h = 16
steps: 09:00, 10:30, 12:00 ... 07:30 NY; DST aware). Full card: solid black
lines, width 1, behind the candles inside the candle window (no lines in the
5 extension slots); mini card: same lines behind the close line. VTest on the
desktop JVM: 4h window 15:00-23:00 ET -> 15:00, 16:30, 18:00, 19:30, 21:00,
22:30 ET; H1 20:00-22:00 ET -> 21:00; 15m 21:30-22:00 ET -> none; summer
09:00 EDT = 13:00 UTC; 48 h -> 32 lines. Harness PNGs
`shots/preview_hl_break_widget_15m.png`, `_h1.png`, `_4h.png` updated. App
v3.16 (versionCode 37, 129,526 B, sha256 `3aca4c50...9724`): apksigner v2 +
v3 verified, badging 37 / 3.16. APK copied to
`~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.15 kept as `.bak-v315`) and
`~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
match; `termux-open` sent. The user must tap Update. Not seen: the lines on
the widget card on the phone after Update. Not financial advice.


### 2026-12-24 03:55 UTC: Chart type panel + 100-200 objects + dense 12 h High/Low Break Candles (app v3.17, server hl5View)

User request: bottom chart-type panel on the High/Low Break and Pair Chart
full cards (blue type button, tap = next type; `◀ 25 ▶` pips stepper); chart
types Candles, Renko (wicks), Range Bars, Point & Figure built from the
candles the cards already have; about 100-200 objects; and the High/Low Break
Candles chart also shows about 100-200 five-minute candles. Preview
`shots/preview_chart_types_v317.png`; design
`docs/superpowers/specs/2026-12-24-chart-type-panel-design.md`.

Server (`~/btmmhack-server/scripts/pair_chart.mjs`, sha256
`be1f34de3ebcc285b2503ea659f6c74cdeb43c5398c88f7b7241a676b0f6eb85`, old
`dc41dbda...194a5` kept as `.bak-v317`, service restarted, listening on
`0.0.0.0:8787`; wire stays v8): `hl5View()` now sends the last 12 h of
5-minute rows `[floor(now / 300) * 300 - 143 * 300, now]` (at most 144 rows);
`hlFrom` unchanged; old app 3.15 / 3.16 still work. Live `/api/charts`: hl5
rows GBPJPY 144, GBPUSD 144, DOW 134, NSDQ 136, SP 134, XAUUSD 132, span
11.92 h. Tests: `chart-test.mjs` 307, `test-e2e.mjs`, `phone-server-test.mjs`
pass.

App v3.17 (versionCode 38, 141,955 B, sha256 `05c3860e...d8e`): `w_panel`
strip under `w_footer` on both full cards: blue `w_type` cycles Candles ->
Renko -> Range -> P&F (`ctype_<id>`); `◀ size ▶ pips` stepper on the ladder 1
... 10000 pips (`csize_<id>`, INVISIBLE on Candles); auto size = ladder value
with the object count nearest 150 (band 100-200); Renko / Range draw the
newest up to 200 objects, P&F the newest columns holding about 150 boxes
(max 64); no time axis on alt charts (HL: black H/L lines across the plot;
Pair H1 / H8: gold band across the full width + gold H/L values; M1: live
price only). High/Low Break Candles: newest 12 h = up to 144 five-minute
candles (newest at slot 143, + 5 offset slots), 3-hour dotted grid + ET
labels, 90-minute lines, H/L lines from `max(prevFrom, winFrom)`; mini card
same 12 h window. New files `ChartTypes.java`, `AltChartDraw.java`,
`res/drawable/panel_bg.xml`, `res/drawable/step_bg.xml`; `HlData`,
`HlChartDraw`, `ChartDraw`, both providers, `widget_chart.xml`, `build.sh`
(38 / 3.17), `Api` UA 3.17, `MainActivity` help, `ChartData.RULES`.
Desktop JVM `PanelTest` 28 / 28: NSDQ HL Renko 8 pips -> 140, Range 25 ->
159, P&F 8 -> 144; GBPUSD H1 Renko 5 -> 196, Range 20 -> 156, P&F 8 -> 117;
H8 125 / 161 / 128; M1 60 / 88 / 58. Renders:
`shots/preview_hl_break_candles_12h.png`, `_renko.png`, `_range.png`,
`_pnf.png`, `preview_pair_renko_h1.png`, `_range_h1.png`, `_pnf_h1.png`,
`shots/preview_chart_types_v317.png`. apksigner v2 + v3 verified, badging 38 /
3.17. APK copied to `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.16 kept as
`.bak-v316`) and `~/storage/downloads/BTMMAdrWidget.apk` in two separate
calls; both hashes match; `termux-open` sent. The user must tap Update. Not
seen: the panel, type cycle, stepper, dense Candles chart and alt charts on
the phone after Update. Not financial advice.

### 2026-12-24 04:50 UTC: M15 Asia range card back (app v3.18, server st.m15charts)

User request: bring the M15 "Asia range" card back as one 15-minute chart with
a good view; after-effect mockups first, user picked option C = 48 hours = 192
candles (`shots/preview_pair_m15_v317_compare.png`); design
`docs/superpowers/specs/2026-12-24-m15-asia-card-design.md`. Final previews (real
app-render bitmaps from the live `/api/charts`): `shots/preview_pair_m15_48h.png`,
`shots/preview_pair_m15_48h_gbpjpy.png`, `shots/preview_pair_m15_48h_renko.png`.

Server (`~/btmmhack-server/scripts/pair_chart.mjs` sha256
`5a5c75e3d7e31507542fb90e8eee0c1bb25f87266024365ca5f7fcc88ec7b46b`, old
`be1f34de...b0f6eb85` kept as `.bak-v317-m15`; `worker.mjs` sha256
`a84cab0af0e4dd1a83482fa00d7120b76b1ca22804d703a84b4e6e1666200bc4`, old
`7cb3929d...6341cf` kept as `.bak-m15`; service restarted, listening on
`0.0.0.0:8787`; wire stays v8): `st.m15charts` v1 = rolling 58 h buffer of
15-minute buckets (232) per monitored pair; `refreshM15Charts` = full E8
`resolution:"15"` fetch (from = now - 58 h, to = now) on the first run / after
a gap > 7 min, then the run's 1-minute bars merged into 15-minute buckets
(`mergeM15`); `m15View` = newest 192 buckets anchored at the newest saved row
(`m15From = newest - 191 * 900`); `buildChartsStatus` adds `m15: 900`,
per-symbol `m15` / `m15From` / `m15UpdatedAt`, and `st.m15charts` in the union /
`builtAt` / `errors`; `worker.mjs` step `6b2c`. Old app 3.17 ignores the new
fields. Live `/api/charts` (04:47 UTC): v8, `m15` 900, errors [], 7 pairs with
m15 rows 185-192 (GBPJPY 192, GBPUSD 192, DOW 186, NSDQ 191, SP 188, XAUUSD
185, AUDUSD 192), `m15From` 1797915600, last bucket 1798087500; h1 / h8 / m1 /
hl5 unchanged. Tests: `chart-test.mjs` 332, `test-e2e.mjs`,
`phone-server-test.mjs` pass.

App v3.18 (versionCode 39, 146,051 B, sha256 `09a79f6b...e712`): `TF_M15 = 3`,
`M15_SLOTS` 192, `ASIA_END_SEC` 7 h, chip cycle H1 -> M15 -> H8 -> M1 -> H1,
span "48 hours", footer "Asia 19:00-02:00 ET . H . L . pips" (today's box).
`ChartDraw.renderM15`: 192 candle slots + 5 extension slots, Asia boxes = UTC
day 00:00-07:00 (19:00-02:00 ET): forming box grows to the newest candle with
dashed gold H / L lines to the right edge and gold H / L on the right axis,
previous full box with H / L plates inside top-right / bottom-right, clipped
older box without values, ASIA plate above every box, dotted 6 h ET grid with
the ET date in bold at midnight (a 6-hour line on the left edge keeps its date
label), live dot + plate (moves left of today's box / tag when it would cover
the ASIA tag). `renderMiniM15` (close line + gold Asia bands + live dot);
`renderAlt` has no band on M15 (Renko / Range / P&F from the M15 candles).
Provider tf prefs "M15" (old ints 0 / 3 read as M15), signature includes the
M15 rows, no-data message; `MainActivity` help, `Api` UA 3.18, `build.sh` 39 /
3.18.

Desktop JVM `M15Draw` on the live rows: box numbers match the approved mockup:
GBPUSD previous 1.27970 / 1.27550, today 1.27799 / 1.27483, 31.6 pips; GBPJPY
previous 206.797 / 206.208, today 206.673 / 206.169, 50.4 pips. Pixels of the
GBPUSD render: live dot centre x 568.5 (plotR 569.25), box borders 233 / 313
(previous), 506 / 555 (forming), clipped box ends 39.6; zoom renders show the
moved live plate clear of the ASIA tag. `PanelTest` 28 / 28. Old server
payload: `hasData` false, footer "Asia 19:00-02:00 ET . no candles yet".
apksigner v2 + v3 verified, badging 39 / 3.18. APK copied to
`~/btmmhack-adr-widget/BTMMAdrWidget.apk` (v3.17 kept as `.bak-v317`) and
`~/storage/downloads/BTMMAdrWidget.apk` in two separate calls; both hashes
match; `termux-open` sent. The user must tap Update. Not seen: the M15 card,
chip cycle, alt types and mini card on the phone after Update. Not financial
advice.

### 2026-12-24 05:09 UTC: Widgets grey after v3.18 -> diagnostics build v3.19 + phone server client log

User report: 'no charts are loading' with a screenshot of three grey loading
placeholders on the home screen right after the v3.18 install. Server check:
`/api/charts` fine (v8, 8 pairs, m15 185-192 rows, errors []), tick ok; last app
call before the report: `POST /api/widget-pairs` 04:54:01 UTC (pairs 7 -> 8).

Phone server (`~/btmmhack-server/scripts/phone_server.mjs` sha256
`ac50a304bd67499a274a3768dc739b1690c8ff3ecd52f0281d818f763c6a6408`, old
`be07eb4a...4dbf0d` kept as `.bak-v318-clientlog`, restarted): new
`POST /api/client-log` (loopback only) writes one `client <text>` line into the
server log; selftest logged `client selftest from phone node`.

App v3.19 (versionCode 40, 150,147 B, sha256 `221cd39d...5708`): new `Diag.java`
(one-line stack + background POST to `/api/client-log`, deduped, max 60 per
process). `ChartWidgetProvider`: `onUpdate` / `onReceive` / `renderAll` catch
`Throwable` and report; `renderIds` reports `chart.data`, `chart.id<id>` and then
paints an error card ("Chart error" + exception class and message, tap = SYNC)
so a failed widget never stays on the launcher placeholder; `chart.ok<id>` after
each update (tf, type, pips, size dp, mini, state, m15 rows); `chart.draw<id>` on
the render catch. `HlWidgetProvider`: `hl.*` lines. Other providers: `*.onUpdate
n=` line. `AdrStatusService.tick` catches `Throwable` + `svc.tick`; `Api.fetch`
reports `api.fetch<kind>`. `BootReceiver` also handles `MY_PACKAGE_REPLACED`
(manifest) and redraws all widgets right after an app update. apksigner v2 + v3
verified, badging 40 / 3.19; APK copied to both phone paths (v3.18 kept as
`.bak-v318`), hashes match, `termux-open` sent. Waiting for the user to tap
Update; cause of the grey widgets not known yet (`grep 'client ' ~/btmmhack-server/server.log`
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
- Update 21:04 UTC (AI Desk overlay, build 1): spec 20:30 UTC
  (`docs/superpowers/specs/2026-12-25-ai-desk-overlay-design.md`), go
  20:55 UTC. Phone server: uploaded `phone_server.mjs` (backup
  `.bak-pre-desk`), new `ai_desk.mjs` and `desk_page.mjs` to
  `~/btmmhack-server/scripts/` (sha256 match, `node --check` ok),
  `sv restart btmmhack-server` 21:03 UTC (pid 7848); `/api/desk/state` ok
  (mode auto, 22 Gemini calls today, cap 400); `/desk` title ok; first look
  logged 21:03:42 UTC: `desk tick: first look, seen now: 30 alert(s), 3
  signal(s), asia 2026-12-25`. New routes: `GET /desk`, `GET
  /api/desk/state`, `POST /api/desk/tap`, `POST /api/desk/ask` (loopback or
  x-ui-key). App: v3.34 (versionCode 56), 212,619 B, sha256
  `22732f4f46b17e1e…`: `AiDesk.java`, `AiDeskOverlay.java`,
  `AiDeskService.java` (foreground service `specialUse`, channel
  `ai_desk`, notification 43), `MainActivity` "AI Desk button" card,
  `BootReceiver`, `Api` UA 3.34, manifest `SYSTEM_ALERT_WINDOW` +
  `FOREGROUND_SERVICE_SPECIAL_USE`, `build.sh` 56 / 3.34, `AiDeskJvmTest`.
  Old APK kept as `BTMMAdrWidget.apk.bak-v333` in both folders; new APK
  copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (sha256 matches local),
  `termux-open` installer opened 21:04 UTC. Not seen on the phone yet:
  the overlay button, menu, panels, page opens, live strip (the user must
  tap Update, open the app, tap "Show AI Desk button" and allow "Display
  over other apps"). Not financial advice.
- Update 21:30 UTC (AI Desk button v3.35 — edge panel drag): user ask
  after using v3.34 on the phone. App only; server unchanged (pid 7848).
  APK v3.35 (versionCode 57), 212,619 B, sha256 `c09fa7ca1c8a21af…`; old
  APK kept as `BTMMAdrWidget.apk.bak-v334` in both phone folders; new APK
  copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (sha256 matches local),
  `termux-open` installer opened 21:30 UTC. Not seen on the phone yet:
  the drag and the docked look (tap Update, then drag the button along
  the edge or across to the other edge). Not financial advice.
- Update 22:11 UTC (floating widget overlay, app v3.36): go 22:05 UTC.
  App only; server unchanged (pid 7848). APK v3.36 (versionCode 58),
  224,907 B, sha256 `1d81a787770d749c…`; old APK kept as
  `BTMMAdrWidget.apk.bak-v335` in both phone folders; new APK copied to
  `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (sha256 matches local),
  `termux-open` installer opened 22:11 UTC. Not seen on the phone yet:
  the edge tab, the slide-out card, chip taps, drag-back (tap Update,
  open the app, "Floating widget" card: pick kind + pair, tap "Show
  floating widget"). Not financial advice.
- Update 22:38 UTC (floating widget v3.37, versionCode 59): up to 6 tabs
  + card fixes (from user feedback ~22:16 UTC). App only; server
  unchanged (pid 7848). APK 229,003 B, sha256 `02ce926c66da997e…`; old
  APK kept as `BTMMAdrWidget.apk.bak-v336` in both phone folders; new
  APK copied to `~/storage/downloads/BTMMAdrWidget.apk` and
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` (sha256 matches local),
  `termux-open` installer opened 22:38 UTC. If the card still fails, the
  server log shows `client ov.rv` / `client ov.open slot= rv=` / `client
  ov.apply ... ok|FAIL` lines. Not financial advice.
- Update 23:06 UTC (overlay widget dashboard v3.38, versionCode 60): new
  in-app screen "Overlay widgets" (list + Add / Edit / Delete), cap
  6 → 24 tabs, MainActivity card button, AI Desk DASHBOARDS row; app
  only, server unchanged (pid 7848). APK 233,099 B, sha256
  `cf00c4fe3daf0cc0…`; old APK kept as `.bak-v337` in both phone folders;
  copies match; `termux-open` installer opened 23:06 UTC. Dashboard
  actions log `client ov.dash add|del|kind ...` in the server log. Not
  financial advice.
- Update 23:34 UTC (free-floating card + auto-fit tabs + 1x/2x/3x size,
  v3.39, versionCode 61): card stays where dropped (spot per tab
  `ov_cx{i}` / `ov_cy{i}`), drag onto the tab closes, Edit "Reset card
  position" + "Size: 1x / 2x / 3x", auto tabs fit their edge (`fitY`);
  app only, server unchanged (pid 7848). APK 237,195 B, sha256
  `134c4f5e6ca5d1f4…`; old APK kept as `.bak-v338` in both phone folders;
  copies match; `termux-open` installer opened 23:34 UTC. Dashboard
  actions log `client ov.dash scale|reset-pos ...` in the server log. Not
  financial advice.
- Update 00:12 UTC Dec 26 (AI Desk menu blank fix, v3.40, versionCode 62,
  also brings v3.39): fresh AI Desk menu window per open + fallback card +
  Diag desk.open / desk.laid / desk.card / desk.menu / desk.pos; Diag MAX
  60 → 300 lines per app process (the log was blind after 23:44:35 UTC);
  app only, server unchanged (pid 7848). APK 237,195 B, sha256
  `ed3e052451f91be…`; old staged v3.39 APK kept as `.bak-v339` in both
  phone folders; copies match; `termux-open` installer opened 00:12 UTC.
  If the AI Desk card still fails the server log now shows `client
  desk.open ...` / `client desk.laid BAD ...` / `client desk.card ...` /
  `client desk.menu FAIL ...` lines. Not financial advice.
- Update 00:49 UTC Dec 26 (floating card drag + card content fix, v3.41,
  versionCode 63): `requestSlotRender` forces the opened slot's widget
  card when the overlay has no RV for it (boot render dropped); built
  placeholder card is draggable + refresh forces the render; RV updates
  during a drag deferred (`rvPending`) and applied after the drop; CANCEL
  during drag saves the spot; Diag `ov.rv req slot=<s>` / `ov.rv pending
  slot=<s>` / `ov.drop slot=<s> <x>,<y> dp=<dx>,<dy>` / `ov.drop cancel`;
  app only, server unchanged (pid 7848). APK 237,195 B, sha256
  `80274da44d467fd2…`; backups `.bak-v340`; copies match; `termux-open`
  installer opened 00:49 UTC. A drop should log `client ov.drop slot=0
  ...`. Not financial advice.
- Update 01:04 UTC Dec 26 (overlay card content + tab switch fix, v3.42,
  versionCode 64): `deliver` posts the RemoteViews straight to the running
  service (`inst.main` → `onRv`; Intent only fallback) and logs `ov.rv
  skip slot=<s> run=<0|1> on=<0|1>` / `ov.rv null|FAIL`; dim tap on a tab
  opens (switches to) that tab's card, elsewhere closes (`CardRoot.
  onTouchEvent` + `tabAt`); app only, server unchanged (pid 7848). APK
  241,291 B, sha256 `593e19ef92fcf30…`; backups `.bak-v341`; copies match;
  `termux-open` installer opened 01:04 UTC. Opening a tab should log
  `client ov.rv: req slot=<s>` then `client ov.rv: slot=<s>` and   `client ov.apply: slot=<s> ok ...`. Not financial advice.
- Update 01:30 UTC Dec 26 (bulk add tabs + AI Desk button look, v3.43,
  versionCode 65): Overlay widgets > Add widget > pair kind opens **Bulk
  add tabs** (type buttons, pair list with ✓, Done); Diag `ov.dash: add
  slot=<s> kind=<k>` per new tab then `ov.dash: bulk kind=<k> added=<n>
  skipped=<m> slots=...`; AI Desk button: BTMM logo in white, "BTMM" /
  "Desk" text, tiny breathing dot + radar ring (6 s cycle, 40 ms redraws
  while attached); app only, server unchanged (pid 7848). APK 245,468 B,
  sha256 `c53aec23aba4586…`; backups `.bak-v342`; copies match;
  `termux-open` installer opened 01:30 UTC. Not financial advice.
- Update 02:25 UTC Dec 26 (web pages redesign, server pages only): new
  `ui_theme.mjs` + restyled page modules uploaded to
  `~/btmmhack-server/scripts` (backups `*.bak-webred`, sha256 matched).
  Restart needs SVDIR: `SVDIR=$PREFIX/var/service sv restart btmmhack-server`
  -> 02:24:50 UTC, pid 26708. Check on the phone: `curl -s
  http://127.0.0.1:8787/box | grep -c 'data-page="box"'` = 1, old
  `#0b1220` gone. All 8 pages HTTP 200, APIs 200. Not financial advice.
- Update 03:15 UTC Dec 26 (web steps + info icons + Pattern Agent stop
  loss 27-30 pips, max 40): 10 files uploaded to
  `~/btmmhack-server/scripts` (backups `*.bak-info`, sha256 matched):
  `ui_theme.mjs`, the 8 page modules, `pattern_agent.mjs`. Restart:
  `SVDIR=$PREFIX/var/service sv restart btmmhack-server` -> 03:14:34 UTC,
  pid 16924. Check on the phone: each page has a `stepchip` ("Step 1 of
  6" ... "Step 6 of 6", "Extra tool" on /box and /desk), `data-info`
  buttons and `openInfo`; all 8 pages + APIs HTTP 200; tick ok. Popups and
  the new flow not seen on the phone screen; no live AI scan yet
  (`pattern_bot.pairs` empty). Not financial advice.

## 2026-12-26 09:56 UTC — Kill-switch widget v3.44 (code 66): server live, APK on the phone

- Server (`~/btmmhack-server/scripts`, backups `*.bak-kill`, sha256 match):
  new `kill_switch.mjs`; changed `worker.mjs`, `pattern_agent.mjs`,
  `ai_desk.mjs`, `local_ai.mjs`, `asia_report.mjs`, `phone_server.mjs`,
  `pattern_page.mjs`, `desk_page.mjs`, `high_low_page.mjs`. Restart with
  `SVDIR=$PREFIX/var/service sv restart btmmhack-server` (pid 23637).
- Live check on the phone (Saturday, market closed): `GET /api/kill-switch`
  -> ON, alerts 3/3, pairs 2, auto true. `POST /api/kill-switch
  {"off":true}` -> 200, off true, alerts 0/3, paused true; `/api/status`
  killOff true, killAt set, alertsOff true, switches all false;
  `/api/pattern/bot` + `/api/desk/state` carry `kill`; `/api/alert-switches`,
  `/api/pattern/analyze`, `/api/pattern/run`, `/api/desk/ask` -> 409 `Kill
  switch is OFF: turn it ON on the home screen widget.`; `/pattern`,
  `/desk` HTML carry the OFF banner; KV `kill_switch` snapshot saved. `POST
  {"off":false}` -> alerts 3/3 restored, `alerts_off {off:false,at:0}`,
  kill doc cleared (`onAt` set); `/api/status` killOff false. Log:
  `kill switch: OFF (alerts 3/3 -> 0/3, snapshot saved, local job stopped)`
  then `kill switch: ON (alerts restored 3/3)`. No AI call while OFF.
- Tests: `alerts/kill-switch-test.mjs` 103/103; existing server suites all
  pass; `alerts/widget-layout-test.mjs` 14 files 0 bad tags;
  `KillSwitchJvmTest` 98/98 and 6 existing JVM tests pass.
- App: `dist/BTMMAdrWidget.apk` 263,162 bytes, sha256
  `a215659e1a3f335eb1e2e43c82a39d8aa010725bd52b0f90defd8995a552d94a`,
  versionCode 66 / 3.44. Backups `BTMMAdrWidget-v3.43-code65.bak` in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/`; new APK copied to
  both (hash match); `termux-open` installer opened 09:56 UTC (rc 0).
  `cmd package list` still shows versionCode 65 until the user taps
  Update.
- On the phone: tap Update, then add the Kill Switch widget (4x2) to the
  home screen. A drop should log `client kill.onUpdate` and
  `client kill.ok<id>: ON 250x132` (or another size). Check: one OFF tap
  shows "Tap OFF again to stop" for 5 s; two OFF taps turn everything OFF
  (rows OFF / PAUSED / stopped); ON one tap restores. Not seen yet: the
  card on the screen, a real widget tap. Not financial advice.

## 2026-12-26 10:08 UTC — High/Low Break widget removed: app v3.45 (code 67), installer open

- User (09:59 UTC): "get rid of the high and low brake widget as well as
  send the update prompt to update the app". App only; server unchanged.
- App: deleted `HlWidgetProvider.java`, `HlData.java`, `HlChartDraw.java`,
  `res/xml/hl_widget_info.xml`, manifest receiver, strings
  `hl_widget_label` / `hl_widget_desc`; overlay kind `hl` removed (4 kinds:
  Pair Chart, Pattern Agent, News Releases, Trade Plan; old saved `hl`
  reads as chart); `Api.currentHl`, `ChartData` compact `hl5` / `hlFrom`,
  HL hooks (`ChartWidgetProvider`, `ChartConfigActivity`,
  `AdrStatusService`, `BootReceiver`, `WidgetOverlayService`,
  `OverlayDashboardActivity`) and `MainActivity` HL status / help text
  removed. `build.sh` defaults 67 / 3.45; `Api.USER_AGENT` 3.45.
- Tests: all 7 JVM tests pass (`WidgetOverlayJvmTest` updated for 4 kinds);
  `alerts/widget-layout-test.mjs` 14 files 0 bad tags.
- APK `dist/BTMMAdrWidget.apk` 250,802 bytes, sha256
  `ac0a8874b13e93603f0727722d791b362c05b2defa64292b03d7e2dd48e36627`,
  badging 67 / 3.45 (includes the v3.44 Kill Switch widget: installed app
  was code 65).
- Phone 10:08 UTC: backups `BTMMAdrWidget-v3.44-code66.bak` in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/`; new APK uploaded to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and copied to
  `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match both);
  `termux-open ~/btmmhack-adr-widget/BTMMAdrWidget.apk` rc 0 (update
  prompt sent). `cmd package list` still shows versionCode 65 until the
  user taps Update.
- On the phone after Update: Android removes the home-screen High/Low
  Break widget (id 311); the overlay has no HL tab (5 tabs, all Pair
  Chart); the dashboard shows 4 kind buttons. Not seen yet: the install,
  the home screen, the dashboard. Not financial advice.

## 2026-12-26 10:30 UTC — 2x2 widgets for every widget + overlay tab trash bin: app v3.46 (code 68), installer open

- User (10:09 UTC): shrink widgets down to a 2x2 square, including the peaks
  dashboard and the prop firm trading plan, also for future widgets; and a
  trash bin at the bottom of the screen while dragging an overlay tab.
- Widgets: `minResizeWidth` / `minResizeHeight` 40 dp and
  `resizeMode="horizontal|vertical"` on `adr_widget_info.xml`,
  `dash_widget_info.xml`, `trade_plan_widget_info.xml`,
  `kill_switch_widget_info.xml`. New mini cards shown below the old
  full-card minimum: `widget_adr_mini.xml` + `widget_adr_mini_row.xml`,
  `widget_dash_mini.xml` + `widget_dash_mini_row.xml`,
  `widget_trade_plan_mini.xml` + `widget_trade_plan_mini_row.xml`,
  `widget_kill_switch_mini.xml`; `buildMiniViews` in the four providers;
  `sizeDp` in Adr and Dash providers; helpers `KillSwitch.isMini/miniScale`,
  `TradePlan.isMini/miniScale/miniRows`, `Tracker.widgetIsMini/
  widgetMiniScale`, `Dash.isMini/miniScale/groupCell`.
- Future widgets: `alerts/widget-layout-test.mjs` checks every
  `*_widget_info.xml` (minResize <= 110 dp, horizontal|vertical) and that
  `widget_X_mini.xml` exists beside the `initialLayout` layout.
- Overlay trash: `WidgetOverlay.trashBox` / `trashHit`,
  `WidgetOverlayService` `TrashView` + `showTrash/hideTrash/updateTrashHot`,
  drop calls `deleteSlot`; logs `ov.trash show` / `ov.trash drop slot=N
  kind=...`; MainActivity help text notes the bin.
- `build.sh` 68 / 3.46; `Api.USER_AGENT` 3.46. APK `dist/BTMMAdrWidget.apk`
  263,658 bytes, sha256
  `d803a95b2a386f64705fee36aa0ab4dc3679d279808c38358368535c4b198771`,
  badging 68 / 3.46.
- Tests: 7 JVM tests pass (`KillSwitchJvmTest` 109 checks); `widget-layout-test`
  21 layouts 0 bad tags, 7 widget infos 0 bad. Server unchanged.
- Phone 10:30 UTC: phone was on code 67. Backups
  `BTMMAdrWidget-v3.45-code67.bak` in `~/btmmhack-adr-widget/` and
  `~/storage/downloads/`; new APK in both (sha256 match); `termux-open
  ~/btmmhack-adr-widget/BTMMAdrWidget.apk` rc 0 (update prompt sent).
  `cmd package list` still shows versionCode 67 until the user taps Update.
- After Update: drag any widget corner to 2x2 (mini card); drag a floating
  tab and drop it on the red bin at the bottom to delete it. Not seen yet:
  the install, the 2x2 cards, the bin in a real drag. Not financial advice.

## 2026-12-26 11:02 UTC — widget pages open in the app's Private tabs folder, not Chrome: app v3.47 (code 69), installer open

- User (10:55 UTC): widget taps open a new Chrome tab every time; wants
  Incognito tabs in one tab group in Chrome, collect in one place, bulk
  delete, folder created again after delete. Chrome for Android ignores the
  incognito intent extra from other apps and keeps tab group intents internal
  (Chromium IntentHandler, issue 511826446). App-only fix: an in-app private
  folder.
- `PrivateTabsActivity.java` (new): singleTask, excludeFromRecents; top bar
  `Tabs · N` / title / `Clear all`; folder view = tab list (title, path,
  `✕` close one, tap row open, empty card); page view = WebView (JS, DOM
  storage on; cookies refused; http/https only; JS confirm kept). Clears
  cookies, cache, history, WebStorage, form data on Clear all / last tab
  closed / destroy. Folder list in prefs `ptabs_json`; empty folder removes
  the key so the next tap creates the folder again. Logs `ptabs
  open/nav/close/clear`.
- `PrivateTabs.java` (new, pure): accept, path, pathLabel, defaultTitle,
  cleanTitle, addOrFocus (one tab per URL), retarget + merge, remove, clear,
  setTitle, JSON, MAX_TABS 50. Test `PrivateTabsJvmTest` 114 checks.
- `OpenActivity` (removed CLEAR_TASK; starts PrivateTabsActivity, browser
  fallback), `AiDeskService.openUrl`, `MainActivity` (`Open 3x ADR dashboard`
  + new `Open private tabs (folder)` button), `AndroidManifest.xml`
  (`PrivateTabsActivity`), help text.
- `build.sh` 69 / 3.47; `Api.USER_AGENT` 3.47. APK 271,850 bytes, sha256
  `f8620b67d5367ae3ed6f3045ff8e75e86ce0bff6b35576ca9f266662a2b3bf86`,
  badging 69 / 3.47.
- Tests: 8 JVM tests pass (new PrivateTabsJvmTest 114 checks);
  `widget-layout-test` 21 layouts 0 bad, 7 widget infos 0 bad. Server
  unchanged.
- Phone 11:02 UTC: phone was on code 68 (installed). Backups
  `BTMMAdrWidget-v3.46-code68.bak` in `~/btmmhack-adr-widget/` and
  `~/storage/downloads/`; new APK in both (sha256 match); `termux-open
  ~/btmmhack-adr-widget/BTMMAdrWidget.apk` rc 0 (update prompt sent).
  `cmd package list` still shows versionCode 68 until the user taps Update.
- After Update: tap a widget — the page opens in the app (no new Chrome tab).
  Top bar `Tabs · N` shows the folder; `Clear all` deletes it; the next tap
  starts it again. Not seen yet: the install, the private tabs screen, the
  folder, Clear all. Not financial advice.

## 2026-12-26 16:39 UTC — Master Pattern on more cards + alerts: 3 + 3 options (preview only, not built)

- User (~16:20 UTC): item 3 of the "what's next" list = missing-list item 6:
  Master Pattern on the mini Pair Chart cards and the Pattern Agent cards,
  plus Master Pattern alerts. Drawing only: no app, server or phone change.
- `btmm_desk/tools/mock_master_everywhere.py` ->
  `shots/preview_master_pattern_everywhere_options.png` (1,352 x 2,259,
  293,437 B, sha256 `627391d1…d070be`; PIL drawing, not a phone screenshot).
- Mini Pair Chart card (MP on; follows that widget's MP chip): M1 grey box
  + orange sensitive line + right-edge dot (suggested), M2 + leg dots, M3
  box + right-edge dot only; no text, no price tag.
- Pattern Agent card (table card since v3.24; no chart): P1 new MP cell
  after RECORD (suggested), P2 MP strip between the table and NOTE, P3
  orange MP pill in the header strip; value from the same MP rules on the
  card's pair + time frame (last 72 closed candles).
- Alerts (new `alerts/master_pattern.mjs`, type `mp`, phone alert): closed
  candles of the watch-list pairs on H1 + M15 + H8; box confirmed once per
  box + back at the sensitive level once per box after confirmation;
  muted when alerts are OFF or the kill switch is OFF; test route
  `POST /api/test-alert {"tool":"mp"}`; no arrows. Spec:
  `docs/superpowers/specs/2026-12-26-master-pattern-everywhere-design.md`.
- Waiting for you: pick M1 / M2 / M3, P1 / P2 / P3, both alert kinds or
  only box confirmed. Then app v3.49 (code 71) + server alerts. Not
  financial advice.

## 2026-12-26 17:32 UTC — Market Reversal Alerts (item 15): rule + 3 options for the phone alerts (preview only, not built)

- User 17:15 UTC: "do the market reversal alerts". Drawing only: no app,
  server or phone change.
- `btmm_desk/tools/mock_market_reversal_options.py` ->
  `shots/preview_market_reversal_options.png` (1,352 x 2,071, 289,432 B,
  sha256 `ae6d9629…f0148d`; PIL drawing, not a phone screenshot).
- Rule (closed candles only): rectangle on the last opposite-colour candle
  trails price as new highs / lows form; a close back through it = SHIFT
  alert (block); price returns into the block and closes beyond the break
  close = RE-TEST alert. Sample GBP/USD H1 chart with SHIFT SHORT, RE-TEST
  SHORT, SHIFT LONG, RE-TEST LONG.
- Options: A SHIFT + RE-TEST (recommended), B SHIFT only, C RE-TEST only.
  In all: new `alerts/reversal_alerts.mjs`, phone alert type `rev`, title
  `Market Reversal · GBPUSD H1`, watch-list pairs on H1 + M15 + H8, muted
  when alerts are OFF or the kill switch is OFF, test route
  `POST /api/test-alert {"tool":"rev"}`; server only (termux-client copy on
  the phone updated + restarted), no chart drawing on the cards.
- Waiting for you: pick A / B / C. Spec
  `docs/superpowers/specs/2026-12-26-market-reversal-alerts-design.md`.
  Not financial advice.

## 2026-12-26 18:55 UTC — Market Reversal Alerts + Master Pattern everywhere: server live, app v3.49 (code 71), installer open

- Picks (~18:15 UTC): Market Reversal A (SHIFT + RE-TEST, H1 + M15 + H8,
  lookback 5); Master Pattern M3 mini card, P1 MP cell, both alert kinds,
  one global MP switch (`chart_mp_on`) for all Pair Chart cards.
- Server 18:55 UTC: new `reversal_alerts.mjs` + `master_pattern.mjs`,
  `worker.mjs` (blocks 6c2 / 6c3), `phone_server.mjs` (test-alert tools
  `rev`, `mp`), `high_low_page.mjs`, `termux-client.mjs`. Backups
  `*.bak-v349` (`~/btmmhack-server/scripts/`, `~/btmmhack-alerts/`).
  Uploaded 6 files, sha256 match, `node --check` ok; restarted
  `btmmhack-server` (pid 9379) + `btmmhack-alertclient` (pid 9389).
  `/health` ok (v2.2, tick ok 12.8 s, alerts 53). State has `revAlerts`
  and `mpAlerts`. Test alerts 18:55:34 UTC: `rev` -> `test-TEST-H1-S/R-…`,
  `mp` -> `test-TEST-H1-C/L-…`; alert client log shows all 4 pushed
  (`Market Reversal · TEST H1`, `Master Pattern · TEST H1`); `seen.json`
  has the 4 ids. Shade not seen from Termux.
- App v3.49 (code 71), 280,120 B, sha256 `1f5218c5…4e3121b5`: M3 mini-card
  drawing, global MP switch, Pattern Agent MP cell; build OK, all 9 JVM
  tests pass, widget-layout 21 layouts 0 bad. Phone was code 70; backups
  `BTMMAdrWidget-v3.48-code70.bak` in both folders; new APK sha match
  both; `termux-open` rc 0 18:56 UTC; installed app still code 70 until
  the user taps Update.
- Not seen yet: the install, the M3 mini-card drawing, the MP cell, the
  global MP chip, the test notifications. Not financial advice.

## 2026-12-26 19:19 UTC — Mini Pair Chart cards draw candles: app v3.50 (code 72), installer open

- User: "the mini chart cards must show candles and it must be optimized".
  App only; server unchanged.
- App v3.50 (code 72), 280,120 B, sha256 `47345e53…ba6aaa1`: the four mini
  renderers draw candles (wick + body, blue up / red down), newest candle
  slots only (2.6 dp per slot, 12 to 48 candles: 1x1 -> 25, 2x2 -> 48),
  visible range only, gold band + MP box clipped to the visible window, two
  reused paints, float rects only. New `MiniCandlesJvmTest`; build OK
  (badging 72 / 3.50); all 10 JVM tests pass; widget-layout 21 files 0 bad.
- Phone 19:19 UTC: the user had installed v3.49 (code 71). Backups
  `BTMMAdrWidget-v3.49-code71.bak` (sha256 `1f5218c5…4e3121b5`) in both
  folders; new APK sha match both; `termux-open` rc 0; installed app still
  code 71 until the user taps Update.
- Not seen yet: the install, the mini candles (H1 / M15 / H8 / M1). Not
  financial advice.

## 2026-12-26 19:40 UTC — Master Pattern box-count chip: app v3.51 (code 73), server master_pattern.mjs 6 boxes, installer open

- User (~19:25 UTC): chip that cycles how many Master Pattern boxes are
  shown, 1..6, the 7th tap back to 1 (oldest box first).
- App v3.51 (code 73), 280,120 B, sha256 `b27324c5…347e48a5`: new `MP n`
  chip right of MP on the Pair Chart full card (1 -> 2 -> ... -> 6 -> 1
  boxes, oldest box first, one global pref `chart_mp_count`, all Pair Chart
  full + mini cards); `MasterPattern.MAX_BOXES` 6; new helpers `firstBoxes`
  / `nextBoxCount` / `boxCount`; `ChartDraw` `mpBoxes` argument for the full
  and mini renderers; `MasterPatternJvmTest` sixBoxes checks; build OK
  (badging 73 / 3.51); all 10 JVM tests pass; `master-pattern-test` and
  widget-layout pass.
- Server 19:38 UTC: `~/btmmhack-server/scripts/master_pattern.mjs` updated
  to `MP_MAX_BOXES` 6 (sha256 `e202593d…7503c4b`, backup
  `master_pattern.mjs.bak-v351`), `sv restart btmmhack-server` (pid 5758),
  `/health` ok (v2.2, tick ok, stateAlerts 57), alert client pid 9389 still
  running.
- Phone 19:39 UTC: the user had installed v3.50 (code 72). Backups
  `BTMMAdrWidget-v3.50-code72.bak` (sha256 `47345e53…ba6aaa1`) in both
  folders; new APK sha match both; `termux-open` rc 0; installed app still
  code 72 until the user taps Update.
- Not seen yet: the install, the MP n chip. Not financial advice.

## 2026-12-26 21:38 UTC — Peak Formations page (/tracker): four layout markups (preview only, not built)

- User 20:05 UTC: "we can do better at organizing is the located more
  presentable give me four markups of what we can do" + two phone
  screenshots of `/tracker` (This week (ET) panel: paper results table cut
  off at 3D MFE/MAE, values wrapped; Events and paper log: 38 long cards
  repeating "BTCUSD (BTCUSD)").
- `btmm_desk/tools/mock_peak_formations_options.py` (sha256
  `1891997d…a6e2350a`) -> `shots/preview_peak_formations_options.png`
  (1,150 x 4,148, 644,221 B, sha256 `94dcdc54…072f6bd0`; PIL drawing, not
  a phone screenshot; live `/api/tracker` numbers of ~20:15 UTC: week
  start 12-19 19:00 ET, band touches 3x..0.5x 0/0/0/1/4/15, peaks 2 /
  level reaches 9 / Level III + ADR 1, 38 live events).
- NOW + 4 options: A Fit & tidy (same page and order: 5-column band
  table, cycle chips, one-line 3x ADR by pair, paper result cards with
  "best +" / "worst -" rows for 2H EOD 1D 3D, symbol + type badges and
  paper chips on events), B Scoreboard + day log (week tiles, band bars,
  one paper row per group with tap for more, event filter chips, day
  headers, compact rows), C Three tabs (Pairs | This week | Events 38),
  D At a glance + open on tap (summary card, "This week details" closed,
  3 newest events + Show all 38). Notes: what changes in all 4, open
  points, suggested path (A first, then B additions).
- No app, server or phone change. Waiting for the user: pick A, B, C, D
  or a mix. Not financial advice.

## 2026-12-27 03:52 UTC — Peak Formations page (/tracker): Option B (scoreboard + day log) live

- User picked Option B ("option b") from the 2026-12-26 21:38 UTC
  markups. `alerts/adr_tracker.mjs` page CSS + page script only; no API,
  worker logic, app or widget change (`/api/tracker` stays v3).
- Phone 03:47-03:50 UTC: tailscale up (new session); backup
  `~/btmmhack-server/scripts/adr_tracker.mjs.bak-optionb` (old sha256
  `dbe56d7a…607216`); uploaded `adr_tracker.mjs` sha256
  `9ebca538…4e39c0` (matches local), `node --check` OK; `SVDIR=$PREFIX/
  var/service sv restart btmmhack-server` (pid 22005, then pid 22355
  after the last small edit); `/health` ok (v2.2, stateLastRun
  1798343317, stateAlerts 64, selected 7); served `/tracker` HTML sha256
  `3e84f66e…25730a7` matches local; `/api/tracker` ok v3, 38 events (32
  live + 6 boot), 0 errors, fatal null; server.log "listening on
  http://0.0.0.0:8787 (worker code v2.2)".
- Local preview: temporary stub server on port 3000 in the workspace (not
  part of the repo) serving the page + a live `/api/tracker` snapshot of
  03:49 UTC; shown in the Browser panel. Browser check at 393 px and
  1280 px: no overflow in the new parts (Market Maker table still scrolls
  in its own box), chips, day groups (FRI DEC 25 2, THU DEC 24 7, WED
  DEC 23 13, TUE DEC 22 16 = 38 rows), paper row tap (EOD / 1D / 3D +
  Back to open), event row tap (full text), filter, 20 s refresh keep
  open; console empty. Shots `shots/tracker_option_b_live_*.png` (live
  snapshot) and `shots/tracker_option_b_stub_*.png` (sample data).
- Not seen: the page on the phone screen itself. Not financial advice.

## 2026-12-27 04:33 UTC — Trade Portfolio Dashboard (item 16): three layout markups (preview only, not built)

- User 04:25 UTC: "let's start with number two" (TODO item 16, Trade
  Portfolio Dashboard, MT4 utility product 132081).
- Phone read 04:20 UTC (tailscale up, connect.sh curl loopback; no
  change): `/api/trade-plan` active account SIM-MXVC10Y1F1FC (ACTIVE),
  balance and equity $199,125, 0 open positions, 0 closed orders, last
  sync ok (calls 4); `/api/pattern/trades` 0 trades.
- `btmm_desk/tools/mock_trade_portfolio_options.py` (sha256
  `f6604296…35acfd`) -> `shots/preview_trade_portfolio_options.png`
  (1,150 x 3,202, 502,521 B, sha256 `907b3748…daefcb`; PIL drawing, not
  a phone screenshot, example numbers marked EXAMPLE): A One scroll
  (recommended), B Calendar heatmap, C Three tabs (Closed | Open |
  Exposure), plus live-today, data-and-limits, open-points and pick
  boxes.
- No app, server or phone change. Waiting for the user: pick A, B, C or
  a mix + open points (where it lives: new page /portfolio suggested;
  exposure rule; Mon-Sun ET weeks; web menu only or also the app panel).
  Not financial advice.

## 2026-12-27 05:04 UTC — Trade Portfolio Dashboard (item 16): user picked B; design spec (not built)

- User 05:04 UTC: "ill pick b. keep it on a new page. yes exposure is okay.
  web menu" -> Option B calendar heatmap, new page `/portfolio`, exposure
  rule as drafted, web menu only (no app change, no phone change).
- Design spec:
  `docs/superpowers/specs/2026-12-27-trade-portfolio-dashboard-design.md`
  (page layout, data from `/api/trade-plan` + `/api/pattern/trades`, new
  `alerts/portfolio_page.mjs` + route in `worker.mjs`, `ui_theme.mjs`
  EXTRAS + accent, tests, deploy plan).
- Not built. Waiting for the user's "go". Not financial advice.

## 2026-12-27 05:24 UTC — Trade Portfolio Dashboard (item 16): Option B live on /portfolio

- User "go" ~05:15 UTC after the 05:04 UTC spec. New
  `alerts/portfolio_page.mjs` (sha256 `59a1b4bd…f2482c`), `/portfolio`
  route in `alerts/worker.mjs` (sha256 `e72fb168…0892a8`), "Portfolio"
  in `alerts/ui_theme.mjs` (sha256 `cb48b1e2…4f7b33`) Extra tools + `pie`
  icon + amber -> rose accent. No app change, no server data change.
- Tests: new `alerts/portfolio-test.mjs` 69 PASS; trade-plan-test,
  phone-server-test, pattern-test, desk-test, tracker-test, box-test,
  kill-switch-test, news-test pass; test-e2e 18 failures, same list
  without the change (real-clock chart/alert checks; checked in a copy).
- Preview: temp stub port 3000 (example data): shots
  `shots/preview_portfolio_page_phone.png` (393 px),
  `preview_portfolio_page_day.png` (day list open), `_360.png`,
  `_wide.png` (1280 px); no overflow, console empty, day tap works, wide
  menu shows Extra tools -> Portfolio (active). Live snapshot 05:25 UTC:
  `preview_portfolio_page_live_empty.png` (empty states).
- Phone 05:20-05:25 UTC: backups `worker.mjs.bak-portfolio` (old sha
  `9592b8f6…e45ad59`), `ui_theme.mjs.bak-portfolio` (old sha
  `4ca90c1d…39d1f2e`); uploaded `portfolio_page.mjs` (new), `worker.mjs`,
  `ui_theme.mjs`; sha256 match local; `node --check` OK;
  `SVDIR=$PREFIX/var/service sv restart btmmhack-server` (pid 4746,
  00:24:54 ET = 05:24:54 UTC); `/health` ok v2.2; `GET /portfolio` 200
  sha256 `bc88008c…e42ed` = local page (54,183 B); menu link on `/` and
  `/trade-plan`; `/api/trade-plan` + `/api/pattern/trades` ok (0 open, 0
  closed, 0 journal; balance $199,124.78, account SIM-MXVC10Y1F1FC
  ACTIVE); log listening, no errors.
- Not seen: the page in the phone's own browser. Not financial advice.

## 2026-12-27 06:15 UTC — Trade Manager 4 Lite (item 17): three layout markups (preview only, not built)

- User ~05:40 UTC: "Let's start on number three: Trade Manager 4 Lite
  (item 17). Draw the layout markups first, then I'll pick." (TODO item
  17, MT4 utility product 21108).
- `btmm_desk/tools/mock_trade_manager_options.py` (sha256
  `27a28c59…7ba251`) -> `shots/preview_trade_manager_options.png`
  (1,150 x 3,141, 537,645 B, sha256 `c0664786…6688ac`; PIL drawing, not
  a phone screenshot): A On-chart panel (recommended), B Ticket + alert
  ladder, C Checklist + armed plans, plus what-can-be-copied,
  data-and-limits, open-points and pick boxes. Example plan GBPUSD H1
  (BUY 1.26800, SL 1.26600, TP 1.27200, 0.20 lots; BE +15 pips; trail
  from +20 pips); balance $199,125 (live 05:25 UTC).
- No app, server or phone change. E8 is read only: orders, close
  buttons and max spread are not copied. Waiting for the user: pick A,
  B, C or a mix + open points. Not financial advice.

## 2026-12-27 16:10 UTC — Trade Manager 4 Lite (item 17): user picked Option C; design spec (not built)

- User 16:00 UTC: "option c" -> Option C Checklist + armed plans. Open
  points unanswered: spec uses my calls (plan typed by hand, prices +
  lots by hand; rule values typed per plan, defaults +15 / +20 / +10
  pips; live price trigger; web page only first, no app change).
- Design spec: `docs/superpowers/specs/2026-12-27-trade-manager-design.md`
  (new page `/trade-manager` in the web menu Extra tools; order checklist
  6 rows; ticket form; armed plans price track + next alert line; phone
  alert card; new KV key `trade_manager`; watcher in the 2-minute tick;
  alerts only, no orders).
- Not built. Waiting for the user's "go". Not financial advice.

## 2026-12-27 16:50 UTC — Trade Manager 4 Lite (item 17): Option C live on the phone

- Backups in `~/btmmhack-server/scripts/`: `worker.mjs.bak-trademanager`,
  `ui_theme.mjs.bak-trademanager`, `phone_server.mjs.bak-trademanager`,
  `high_low_page.mjs.bak-trademanager`; in `~/btmmhack-alerts/`:
  `termux-client.mjs.bak-trademanager`.
- Uploaded (new): `trade_manager.mjs`, `trade_manager_page.mjs`;
  uploaded (changed): `worker.mjs`, `ui_theme.mjs`, `phone_server.mjs`,
  `high_low_page.mjs`, `~/btmmhack-alerts/termux-client.mjs`. All 7
  sha256 match the local files; `node --check` OK on the phone.
- `SVDIR=$PREFIX/var/service sv restart btmmhack-server` and
  `sv restart btmmhack-alertclient` at 16:50 UTC; server log "listening
  on http://0.0.0.0:8787 (worker code v2.2)", tick ok, no errors.
- Live checks 16:50-16:51 UTC: `GET /trade-manager` 200 with
  `data-page="trade-manager"` and `id="ticketCard"`; `/` and the page
  have `href="/trade-manager"`; `GET /api/trade-manager` ok v1 (linked,
  balance $199,124.78, 5 watch pairs, 0 plans); `POST /api/test-alert
  {"tool":"tm"}` -> `test-TEST-TM-be-1798390227`; alert client log
  16:50:39 UTC: `ALERT test-TEST-TM-be-1798390227 | Trade Manager · TEST
  | Break-even hit: price +15 pips (1.26950). Move SL to entry 1.26800.`
- Not seen: the page in the phone's own browser (open Menu -> Trade
  Manager or 127.0.0.1:8787/trade-manager on the phone). Not financial
  advice.

## 2026-12-27 19:15 UTC — AI Desk TRADE panel live (server + app v3.52)

- Server: backups `worker.mjs.bak-tradepanel`, `ai_desk.mjs.bak-tradepanel`
  in `~/btmmhack-server/scripts/`; uploaded new `trade_panel.mjs` and
  changed `worker.mjs`, `ai_desk.mjs`; `node --check` OK; `SVDIR=$PREFIX/var/service
  sv restart btmmhack-server` 19:12 UTC (listening on http://0.0.0.0:8787,
  worker code v2.2). First live check hit an E8 401 on the limits call:
  the worker route passed raw `e8Call` without `env`; wrapped it
  (`tpE8 = (tool, args, callOpts) => e8Call(env, tool, args, callOpts)`),
  re-uploaded `worker.mjs`, restarted, rechecked OK.
- Live checks 19:12-19:13 UTC: non-loopback GET from the VM through the
  tailnet with spoofed `x-btmm-local: 1` and `x-ui-key` -> 403
  `Forbidden: only the trade panel on this phone can use this route.`;
  loopback `GET /api/trade-panel` -> ok v1, account SIM-MXVC10Y1F1FC SIM
  ACTIVE balance / equity 199,124.78, limits daily room 4.00% total room
  5.56% breached false 0 positions; watch DOW / NSDQ / SP / XAUUSD closed
  (`Opens Mon 01:05 EET`), BTCUSD open live bid 50,083.11 / ask 50,149.85;
  enabled false, reason `Trading is OFF. Tap OFF to turn it on.`,
  attempts []. `POST arm ON` -> 200 enabled true; `POST arm OFF` -> 200
  enabled false; attempts 0 (no order placed). `POST /api/desk/tap
  {k:"cat",which:"trade"}` -> 200 label `AI Desk menu · TRADE`;
  `/api/desk/state` lastTap matches.
- App: v3.52, versionCode 74, 308,792 B, sha256
  `43b380b5e60751370545cc8bc506266724f28b195a64303467b27256f21044a1`,
  v2 + v3 signature verified. Backups `BTMMAdrWidget.apk.bak-v351` in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/`; new APK copied to
  both, sha256 match; `termux-open` installer sent 19:15 UTC. Installed
  app is still the old version until the user taps Update.
- Tests: `alerts/trade-panel-test.mjs` 162 PASS; existing server suites
  pass; all 11 JVM tests pass (new `TradePanelJvmTest` 215 checks); APK
  badging 74 / 3.52.
- Not seen: the Update tap, the TRADE row / ticket / pod / keypad /
  picker / confirm / result sheets on the phone screen, a real SIM fill.
  No order was placed. Not financial advice.

## 2026-12-27 19:40 UTC — TRADE panel click-through fix (app v3.53, code 75)

- User report: a tap on the chart outside the trade panel closed the panel
  and lost the order ticket. App fix only (`AiDeskService`): in trade mode
  the overlay window wraps only the panel (`WRAP_CONTENT` x `WRAP_CONTENT`,
  `FLAG_LAYOUT_IN_SCREEN | FLAG_NOT_TOUCH_MODAL`) at the card x / y;
  `positionCard()` moves the window when the card size or clamp changes;
  outside touches go to the chart or app below and the panel / ticket stay
  open. `onMenuOutsideTap()` never closes or cancels the trade panel. AI
  Desk / DASHBOARDS keep the dim and outside-tap close. Server unchanged
  (no server restart).
- Build: v3.53 / code 75, `Api.USER_AGENT` 3.53, `build.sh` 75 / 3.53;
  APK 308,792 B, sha256
  `481d689796e16bcfacc92e8e272b80406b4e963a032814ad737345d5215766ee`,
  v2 + v3 signature verified. All 11 JVM tests pass; `widget-layout-test`
  21 layouts 0 bad.
- Phone: old APK backed up as `BTMMAdrWidget.apk.bak-v352` in
  `~/btmmhack-adr-widget/` and `~/storage/downloads/`; new APK copied to
  both, sha256 match `481d6897…15766ee`; `termux-open` installer sent
  19:38 UTC (rc 0). Installed app is still v3.52 until the user taps
  Update.
- Not seen: the Update tap, click-through on the phone screen. No order
  placed. Not financial advice.

## 2026-12-27 20:00 UTC — Pages screen in the app (TODO item 12, app v3.54, code 76)

- App only; server unchanged (no restart). User said "let's do item 12";
  choice = a Pages screen inside the current app, not a second app. New
  native `PagesActivity` ("Pages") from the new `Open Pages` button in
  MainActivity: top bar Back + `Tabs · N`; intro card; "Trade setup · 6
  steps" (1 News Releases `/news`, 2 Asia Report `/asia`, 3 High Low
  Alerts `/`, 4 Peak Formations `/tracker`, 5 Pattern Agent `/pattern`,
  6 Trade Plan `/trade-plan`); "Extra tools" (Box Sweeps `/box`, AI Desk
  `/desk`, Portfolio `/portfolio`, Trade Manager `/trade-manager`). Each
  row: badge, name, one short line, path, chevron. Tap opens the page in
  the private tabs folder (`PrivateTabsActivity`), not Chrome.
- New `Pages.java` + `PagesJvmTest` 183 checks; `PrivateTabs.defaultTitle`
  now names `/portfolio` and `/trade-manager`; `PrivateTabsActivity.tabCount`;
  manifest entry `PagesActivity` (`exported=false`, label `Pages`);
  MainActivity help paragraph `PAGES SCREEN (v3.54)`; `build.sh` 76 / 3.54;
  `Api.USER_AGENT` 3.54. Design:
  `docs/superpowers/specs/2026-12-27-pages-screen-design.md`.
- Build: v3.54 / code 76, APK 308,792 B, sha256
  `36529965e90918fc65a4d1dd877967830f4f6536e0588cea2516eb2d0f152996`,
  v2 + v3 signature verified. All 12 JVM tests pass; `widget-layout-test`
  21 layouts 0 bad.
- Phone: backups `BTMMAdrWidget.apk.bak-v353` in `~/btmmhack-adr-widget/`
  and `~/storage/downloads/`; new APK copied to both, sha256 match
  `36529965…d152996`; `termux-open` installer sent 19:58 UTC (rc 0).
  Installed app is still v3.53 until the user taps Update.
- Not seen: the Pages screen on the phone. No order placed. Not financial
  advice.

## 2026-12-27 22:20 UTC — High Low: 6-step link block removed (web only; server restart)

- User: no links to other pages (the app tabs and the Pages screen already
  select pages). Removed the "Find a trade setup in 6 steps" block from
  `/`: `stepsBlock("home")` in `alerts/high_low_page.mjs`, and
  `stepsBlock` / `stepsHelpHtml` + `.steps` / `.stepgrid` / `.stepcard`
  CSS in `alerts/ui_theme.mjs`. "Step 3 of 6" chip, bottom next-step
  card and Menu / sidebar links stay. No app change, no order.
- Tests: `node --check` ok; `test.mjs`, `portfolio-test`,
  `trade-manager-test`, `phone-server-test`, `desk-test`, `news-test`,
  `asia-report-test`, `tracker-test`, `box-test`, `trade-plan-test` pass.
- Phone 22:20 UTC: backups `ui_theme.mjs.bak-stepblock` +
  `high_low_page.mjs.bak-stepblock`; uploaded both (sha256 match,
  `node --check` ok); `sv restart btmmhack-server` pid 20903; live `/`
  200 = local render with the block gone; all 10 pages 200. Not seen on
  the phone screen. Not financial advice.

## 2026-12-28 04:15 UTC — AI Desk Build 2 live (server v2.3, app v3.55, code 77)

- User: build all six Build 2 inputs; every first choice (A) is default and
  a real Settings screen changes the app. Settings: Answer card (A) vs
  `/desk` page (B); Default question + Change (A) vs default only (B); LIVE
  Phone speech + Google TTS (A) vs Gemini Live API voice (B); Tap vibration
  On (A) vs Off (B). Opened from MainActivity `Open Settings` and the AI
  Desk panel `SETTINGS` pill.
- App: all six tiles live (`screen`, `camera`, `gallery`, `file`, `voice`,
  `live` tap keys); `DeskCaptureActivity` + `DeskPreviewActivity` (max
  1280 px JPEG, 6 MB files, default question + CHANGE, CANCEL / SEND,
  answer card or `/desk`), `DeskLiveActivity` (Google speech + TTS or
  microphone PCM16 16 kHz -> `/api/desk/live` -> AudioTrack PCM 24 kHz),
  `DeskFileProvider`, `DeskSettings`, `SettingsActivity`; manifest
  `RECORD_AUDIO`, `FOREGROUND_SERVICE_MEDIA_PROJECTION`, service type
  `specialUse|mediaProjection`, translucent activities + provider; build
  77 / 3.55, UA 3.55.
- Server v2.3: `/api/desk/ask` attachments (Gemini only, 6 MB, images/PDF
  inline_data, text/CSV 100k chars, default questions, no bytes stored or
  logged), `/api/desk/live` Gemini Live WebSocket route, 10 MB desk body
  limit (413 JSON), tap keys + desk page copy; `pattern_agent.askGemini`
  optional `extraParts`.
- Checks: `desk-test`, `phone-server-test`, `pattern-test`,
  `widget-layout-test` pass; all 13 JVM tests pass (new
  `DeskSettingsJvmTest`). Build OK, v2 + v3 signed, APK 341,560 B sha256
  `065ebbd9f9bd71d02fbbcf225a0cdb0b95b0291183a17d1dd81f8a4d82d4ac84`.
- Phone 04:15 UTC: backups `*.bak-desk2` for `ai_desk.mjs`,
  `pattern_agent.mjs`, `phone_server.mjs`, `desk_page.mjs`; uploaded 4
  files, sha256 match, `node --check` ok; `sv restart btmmhack-server` pid
  29127; `/health` ok v2.3, `/api/desk/state` ok, `/desk` 200, GET
  `/api/desk/live` 405, empty live/ask POST 400 JSON with no model call.
  APK backup `.bak-v354`, new APK in both phone paths sha256 match,
  `termux-open` rc 0. Design:
  `docs/superpowers/specs/2026-12-27-ai-desk-build2-design.md`.
- Not seen: Update tap, Settings screen, six input flows, preview/answer
  cards, `/desk` page mode, LIVE A/B, real Gemini Live call, phone screen
  capture. No order placed. Not financial advice.

## 2026-12-28 04:40 UTC — AI Desk Build 2 review fixes (app v3.56, code 78; server v2.3)

- Fresh-eyes review fixes: Gemini Live setup sends
  `generationConfig.responseModalities:["AUDIO"]`; capture activity saves
  state and `configChanges`; desk Capture/Preview/Live activities use
  task affinity `com.btmmhack.adrwidget.desk` so translucent cards sit over
  the app in use; LIVE mode A falls back to ANSWER with TAP TO TALK when
  Google TTS fails; question setting applies to SCREEN/CAMERA/GALLERY/FILE
  while VOICE keeps CHANGE; file read/base64 off the UI thread; 10 MB desk
  body limit only for loopback or valid `x-ui-key`; 24 h temp cleanup and
  partial JPEG cleanup; `DeskFileProvider` `query` + open mode; dead-code
  and import cleanup. Build 78 / 3.56, UA 3.56.
- Checks: `desk-test` (new non-loopback live 300 KB without key -> 413,
  with key -> 200), `phone-server-test`, `pattern-test`,
  `widget-layout-test`, all 13 JVM tests pass; build OK, v2 + v3 signed,
  APK 341,560 B sha256
  `e6b370ae32c9c8f53a49dd29e8a855e6ae0d7115e4b6eecffcb33ca7bde6f18b`.
- Phone 04:40 UTC: backups `.bak-desk2fix` for `ai_desk.mjs` and
  `phone_server.mjs`; uploaded both, sha256 match, `node --check` ok;
  `sv restart btmmhack-server` pid 11330; `/health` ok v2.3; `/desk` 200;
  GET `/api/desk/live` 405; empty live POST 400 JSON. Phone had app code
  77 installed; backup `.bak-v355`; new APK in both phone paths sha256
  match; `termux-open` rc 0 04:38 UTC.
- Not seen: code 78 install, Settings, six tools, LIVE A/B, real Gemini
  Live call, phone screen capture and task placement. Not financial
  advice.

## 2026-12-28 07:54 UTC — TRADE panel Build 2 + Floating overlay Build 2 live (server v2.4, app v3.57, code 79)

- User picked scope 2A (TRADE panel Build 2) and 3A (Floating overlay
  Build 2) and asked to work on items 1, 2 and 3 together (AI Desk phone
  test, TRADE panel, Floating overlay). Specs:
  `docs/superpowers/specs/2026-12-28-trade-panel-build2-design.md`,
  `docs/superpowers/specs/2026-12-28-overlay-build2-design.md`.
- TRADE panel Build 2: ticket type chips MARKET / LIMIT / STOP + PRICE
  chip; LIMIT / STOP SL / TP checks and confirm / math use the order
  price; ORDERS pod (working entries + SL / TP orders, CANCEL per row);
  POSITIONS pod (P/L per row, CLOSE, CLOSE ALL); action confirm / sending
  / result sheets with CHECK ORDER on unknown; closing cancels the
  `sl-` / `tp-` orders; server `cancel`, `close`, `close_all` actions,
  `orderType` / `price` on `order`, view `working` / `positions` /
  `actions` (15 s cache), KV `actions[]` audit, shared busy lock; no
  modify tool exists in E8, so no SL / TP change; netting account, so no
  partial close.
- Floating overlay Build 2: 4th card size Mini (150 x 160 dp, existing
  mini card layouts), `normalizeScale` 0..3 (bad -> 2), `nextScale` cycle
  Mini -> 1x -> 2x -> 3x, `scaleName(0)` = Mini; `cardSizePx` width floor
  120 dp. Swipe a tab toward the screen center (mostly sideways, 24 dp+)
  to open its card; first move mostly vertical keeps the drag / trash /
  dock behavior; Edit > Edge switches the tab edge.
- Build: v3.57 / code 79, `Api.USER_AGENT` 3.57, `build.sh` 79 / 3.57;
  APK 357,944 B, sha256
  `28d026a04097e847ad049c1e1fd88948b3de9d7bba37b644d435368b1a54d3f1`,
  v2 + v3 signature verified. MainActivity help adds the TRADE panel
  build 2 and overlay Mini / swipe paragraphs. Checks: `trade-panel-test`
  314 PASS, all 17 server test files pass, all 13 JVM tests pass
  (`TradePanelJvmTest` 360 checks, `WidgetOverlayJvmTest` PASS).
- Phone 07:53 UTC: backups `trade_panel.mjs.bak-trade2`,
  `phone_server.mjs.bak-trade2`; uploaded both (sha256 match,
  `1d689fde…0c12f` and `74fc4699…4e18`), `node --check` ok; `sv restart
  btmmhack-server` pid 22775; `/health` ok v2.4; live loopback
  `GET /api/trade-panel` ok: enabled true, 17 working orders (BTCUSD SL
  STOP 50400 VALIDATED; 8 other symbols SL / TP PENDING), 1 position
  (BTCUSD SELL 0.20, entry 50128.71, mark 47856.04, +454.53), 0 actions,
  no errors. Phone had app code 78 installed (v3.56); APK backups
  `.bak-v356` in both phone folders; new APK copied to
  `~/btmmhack-adr-widget/BTMMAdrWidget.apk` and
  `~/storage/downloads/BTMMAdrWidget.apk` (sha256 match);
  `termux-open` rc 0.
- AI Desk Build 2 phone test: log 01:42-01:45 ET shows 4 desk asks (incl.
  `Read this screen...` with a 124138 B screen picture) that returned
  Gemini answers, no WARN / ERROR lines; user said "worked so far". No
  new desk tap since 01:46 ET.
- Not seen: the Update tap, new trade screens (type chips, PRICE keypad,
  ORDERS, POSITIONS, action sheets), Mini cards, swipe-to-open, dark
  horizontal-drag replacement on the phone screen; no order, cancel or
  close placed by the assistant. Not financial advice.

## 2026-12-28 ~17:10 UTC — NSDQ demo bot rebuilt (247utc, 24/7, no 100 filter)

- User: "take away the timing window that's supposed to trade at 9:00 a.m.
  and take away the 100 level as well so I can trade 24/7 with less
  restrictions". The old bot was cancelled and removed 2026-12-23. Four
  tested rule versions were shown; the user picked "24/7, no 100 filter (as
  asked)". Warning shown: the live rule lost 1,372 trades / -5,006.7 pts /
  PF 0.77 over 6 months (tested rule 1,352 trades / -4,532.3 pts / PF
  0.79); E8 SIM demo forward test only.
- New `btmm_desk/scripts/nsdq_demo_bot.py` (rebuilt from scratch, one
  strategy `247utc`, E8 SIM demo `SIM-MXVC10Y1F1FC` hard-coded): 90-minute
  UTC boxes, prior clean box High/Low, first closed 5m breakout in the next
  box (slots 0..16), SL 80 / TP 20, time exit at box close, same risk
  guards and trip wire, `--arm` needed. Spec:
  `docs/superpowers/specs/2026-12-28-nsdq-bot-247-design.md`.
- Phone 17:06-17:08 UTC: uploaded script (86,109 B, sha256 `422f382c…ad66f`)
  and `data/nsdq_5m_6m.json` to `~/btmmhack-bot` (sha256 match); phone
  `--selftest` PASS (84 checks; tested 1,352 / -4,532.3 / PF 0.79 and live
  1,372 / -5,006.7 / PF 0.77 match); `--check` CHECK OK at 17:06:55 UTC
  (ACTIVE, $199,408.41, equity $199,115.84, daily room 4.00 pp, total room
  5.56 pp, 0 NSDQ positions, 0 working orders, market open); `--canary
  --arm` CANARY OK at 17:07:10 UTC (BUY 0.01 NSDQ market, order 62d9ebdb
  FILLED 27816.24, closed flat, P&L -$0.0485, 0 protectives left).
  Service `btmmhack-nsdqbot` created
  (`$PREFIX/var/service/btmmhack-nsdqbot/run`: `--strategy 247utc --arm`,
  stdout `~/btmmhack-bot/out/bot_stdout.log`, svlogger
  `$PREFIX/var/log/sv/btmmhack-nsdqbot/current`), started 17:07:49 UTC. Log
  `~/btmmhack-bot/out/nsdq_bot.log`: `BOT START strategy=247utc
  mode=ARMED DEMO account=SIM-MXVC10Y1F1FC (2c8a3632) risk=0.10% sl=80
  tp=20 boxes=90m UTC no window no 100 filter`. Key read from
  `~/btmmhack-server/env`. **Loop fix 17:14:56 UTC:** the first build slept
  to the next 5m boundary after the first pass and did not process the bar
  that had just closed; the flat wait now processes the last closed bar
  3 s after its close and otherwise sleeps to the next close + 3 s. Fixed
  script sha256 `12758d25…761c` (matches workspace), selftest 84 pass,
  `sv restart` pid 25151. Live 17:20:23 UTC: service running 328 s; state
  `lastBarT` 17:05 -> 17:10 -> 17:15 at 17:15:03 and 17:20:03 UTC,
  `lastScanBox` 333051 (16:30-18:00 box), `mode=armed`, flat, not
  disabled, no signal yet. No app or phone server change.
- Not seen: a live 247utc signal and trade on the phone yet. Not financial
  advice.
